import crypto from 'crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import { v4 as uuidv4 } from 'uuid';
import { getAppConfig, invalidateAppConfigCache } from '../config/appConfig.js';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';
import { decryptField } from '../infrastructure/crypto/fieldCrypto.js';
import { assertListingTransition } from '../domain/state-machines/listingStateMachine.js';
import { kycS3Storage } from '../infrastructure/storage/KycS3StorageAdapter.js';
import type { AdminRole, SessionCacheRecord } from '../middlewares/auth.mw.js';
import { assertFourEyes, assertSegregationOfDuties } from '../middlewares/rbac.mw.js';
import { AuditLogModel, OutboxEventModel } from '../repositories/models/audit.models.js';
import { SellerFeeCreditModel, SellerFeeInvoiceModel } from '../repositories/models/billing.models.js';
import { ChatThreadModel } from '../repositories/models/chat.models.js';
import { AdminUserModel, AppConfigModel, SessionModel, UserModel } from '../repositories/models/identity.models.js';
import {
  BannedNidHashModel,
  KycAttemptModel,
  KycSubmissionModel,
  NidDisputeModel,
} from '../repositories/models/kyc.models.js';
import { ListingImeiModel, ListingModel } from '../repositories/models/listing.models.js';
import {
  AppealModel,
  EnforcementProposalModel,
  FraudSignalModel,
  LegalRequestModel,
  ModerationCaseModel,
  StrikeModel,
} from '../repositories/models/moderation.models.js';
import { withTransaction } from '../repositories/transaction.js';

function mapAdminRole(dbRole: 'SUPPORT_ADMIN' | 'SUPER_ADMIN'): AdminRole {
  return dbRole === 'SUPER_ADMIN' ? 'ADMIN_SUPER' : 'ADMIN_MODERATOR';
}

export class AdminService {
  public async login(input: { email: string; password: string; totpCode: string; ipAddress?: string }) {
    const admin = await AdminUserModel.findOne({ email: input.email.toLowerCase().trim() });
    if (!admin || admin.status !== 'ACTIVE') {
      throw Errors.unauthorized('Invalid admin credentials');
    }
    if (admin.locked_until && admin.locked_until.getTime() > Date.now()) {
      throw Errors.forbidden('Admin account is temporarily locked');
    }

    const pwOk = await argon2.verify(admin.password_hash, input.password);
    const totpOk = authenticator.check(input.totpCode, decryptField(admin.totp_secret_encrypted));
    if (!pwOk || !totpOk) {
      admin.failed_login_count += 1;
      if (admin.failed_login_count >= 5) {
        admin.locked_until = new Date(Date.now() + 15 * 60 * 1000);
      }
      await admin.save();
      throw Errors.unauthorized('Invalid admin credentials or TOTP code');
    }

    admin.failed_login_count = 0;
    admin.locked_until = null;
    await admin.save();

    const mappedRole = mapAdminRole(admin.role);
    const expiresAt = new Date(Date.now() + 8 * 3600 * 1000);
    const sess = await SessionModel.create({
      user_id: admin._id,
      actor_type: 'ADMIN',
      refresh_hash: crypto.createHash('sha256').update(uuidv4()).digest('hex'),
      family_id: uuidv4(),
      scope: 'FULL',
      expires_at: expiresAt,
      last_used_at: new Date(),
    });

    const sessionId = String(sess._id);
    const token = jwt.sign(
      { sub: String(admin._id), sid: sessionId, actorType: 'ADMIN', role: mappedRole },
      env.ADMIN_JWT_SECRET,
      { expiresIn: '8h' },
    );

    const cache: SessionCacheRecord = {
      actorType: 'ADMIN',
      actorId: String(admin._id),
      revoked: false,
      expiresAt: expiresAt.getTime(),
      adminRole: mappedRole,
    };
    await getRedis()
      .set(`sess:${sessionId}`, JSON.stringify(cache), 'EX', 8 * 3600)
      .catch(() => {});

    await AuditLogModel.create({
      timestamp_utc: new Date(),
      admin_id: admin._id,
      admin_role: mappedRole,
      action_type: 'ADMIN_LOGIN_SUCCESS',
      target_type: 'ADMIN',
      target_id: String(admin._id),
      ip_address: input.ipAddress ?? null,
    });

    return {
      accessToken: token,
      sessionId,
      admin: { _id: admin._id, email: admin.email, full_name: admin.full_name, role: mappedRole },
    };
  }

  public async logout(sessionId: string): Promise<void> {
    await SessionModel.updateOne(
      { _id: sessionId, revoked_at: null },
      { $set: { revoked_at: new Date(), revoke_reason: 'ADMIN_LOGOUT' } },
    );
    await getRedis().del(`sess:${sessionId}`).catch(() => {});
  }

  public async getKycQueue() {
    return KycSubmissionModel.find({ is_open: true })
      .sort({ created_at: 1 })
      .select('_id user_id submission_type status nid_last4 flags claimed_by claim_expires_at created_at')
      .lean();
  }

  public async claimKycSubmission(adminId: string, submissionId: string) {
    const now = new Date();
    const claimed = await KycSubmissionModel.findOneAndUpdate(
      {
        _id: submissionId,
        is_open: true,
        $or: [{ claimed_by: null }, { claimed_by: adminId }, { claim_expires_at: { $lt: now } }],
      },
      {
        $set: {
          claimed_by: adminId,
          claim_expires_at: new Date(now.getTime() + 15 * 60 * 1000),
        },
      },
      { new: true },
    ).lean();

    if (!claimed) throw Errors.conflict('KYC submission is already claimed by another reviewer');
    return claimed;
  }

  public async getKycMedia(
    adminId: string,
    adminRole: string,
    submissionId: string,
    side: 'selfie' | 'front' | 'back' | 'video',
  ) {
    const sub = await KycSubmissionModel.findById(submissionId).lean();
    if (!sub) throw Errors.notFound('KYC submission not found');

    const key =
      side === 'selfie'
        ? (sub.selfie_key ?? sub.front_key)
        : side === 'front'
          ? sub.front_key
          : side === 'back'
            ? sub.back_key
            : sub.video_key;
    if (!key) throw Errors.notFound(`KYC ${side} media not available for this submission`);
    const signedUrl = await kycS3Storage.getSignedReadUrl(key, 60);

    await AuditLogModel.create({
      timestamp_utc: new Date(),
      admin_id: adminId,
      admin_role: adminRole,
      action_type: 'KYC_RECORD_VIEWED',
      target_type: 'KYC_SUBMISSION',
      target_id: submissionId,
      metadata: { side },
    });

    return { signedUrl, watermark: `${adminId}:${new Date().toISOString()}`, expiresInSeconds: 60 };
  }

  /**
   * Transactions T4 (NEW), T5 (STEP_UP/MIGRATION), T6 (REJECT/RECAPTURE/FORGERY).
   */
  public async decideKyc(input: {
    adminId: string;
    adminRole: string;
    submissionId: string;
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_RECAPTURE' | 'FLAG_FORGERY';
    verifiedFirstName?: string;
    rejectReason?: string;
  }) {
    const cfg = await getAppConfig();

    return withTransaction(async (session) => {
      const sub = await KycSubmissionModel.findById(input.submissionId).session(session);
      if (!sub) throw Errors.notFound('KYC submission not found');
      if (!sub.is_open) throw Errors.invalidStateTransition('KYC submission is already closed');

      const now = new Date();
      sub.reviewer_id = input.adminId as never;
      sub.decision_at = now;

      if (input.decision === 'APPROVE') {
        if (sub.submission_type === 'STEP_UP' || sub.submission_type === 'MIGRATION') {
          // T5
          const user = await UserModel.findById(sub.user_id).session(session);
          if (!user) throw Errors.notFound('User not found');
          if (user.nid_hash && sub.nid_hash && user.nid_hash !== sub.nid_hash) {
            throw Errors.conflict('Step-up NID hash mismatch');
          }
          await UserModel.updateOne(
            { _id: sub.user_id },
            { $pull: { risk_flags: 'POSSIBLE_TAKEOVER' } },
            { session },
          );
        } else {
          // T4
          await UserModel.updateOne(
            { _id: sub.user_id },
            {
              $set: {
                status: 'VERIFIED',
                nid_hash: sub.nid_hash,
                nid_hash_key_v: sub.nid_hash_key_v,
                nid_active: true,
                verified_first_name: input.verifiedFirstName ?? null,
                verified_at: now,
              },
            },
            { session },
          );
        }

        sub.status = 'APPROVED';
        sub.is_open = false;
        sub.retention_purge_at = new Date(now.getTime() + cfg.kyc_retention_days_approved * 86400 * 1000);
        await sub.save({ session });

        await KycAttemptModel.create(
          [{ user_id: sub.user_id, submission_id: sub._id, outcome: 'APPROVED' }],
          { session },
        );

        await OutboxEventModel.create(
          [
            {
              event_id: uuidv4(),
              event_type: 'KYC_APPROVED',
              payload: { userId: String(sub.user_id), submissionId: String(sub._id), notificationType: 'N-03' },
            },
          ],
          { session },
        );
      } else {
        // T6
        sub.status = input.decision === 'REQUEST_RECAPTURE' ? 'RECAPTURE_REQUESTED' : 'REJECTED';
        sub.is_open = false;
        sub.reject_reason = input.rejectReason ?? input.decision;
        sub.retention_purge_at = new Date(now.getTime() + cfg.kyc_retention_days_rejected * 86400 * 1000);
        await sub.save({ session });

        await UserModel.updateOne(
          { _id: sub.user_id, status: 'KYC_PENDING_MANUAL' },
          { $set: { status: 'UNVERIFIED' } },
          { session },
        );

        await KycAttemptModel.create(
          [
            {
              user_id: sub.user_id,
              submission_id: sub._id,
              outcome:
                input.decision === 'FLAG_FORGERY'
                  ? 'FORGERY'
                  : input.decision === 'REQUEST_RECAPTURE'
                    ? 'RECAPTURE'
                    : 'REJECTED',
            },
          ],
          { session },
        );

        await OutboxEventModel.create(
          [
            {
              event_id: uuidv4(),
              event_type: 'KYC_REJECTED',
              payload: {
                userId: String(sub.user_id),
                submissionId: String(sub._id),
                reason: sub.reject_reason,
                notificationType: input.decision === 'REQUEST_RECAPTURE' ? 'N-05' : 'N-04',
              },
            },
          ],
          { session },
        );
      }

      await AuditLogModel.create(
        [
          {
            timestamp_utc: now,
            admin_id: input.adminId,
            admin_role: input.adminRole,
            action_type: input.decision === 'APPROVE' ? 'KYC_APPROVED' : 'KYC_REJECTED',
            target_type: 'KYC_SUBMISSION',
            target_id: String(sub._id),
            reason_code: input.rejectReason ?? null,
          },
        ],
        { session },
      );

      return sub;
    });
  }

  public async listModerationCases() {
    return ModerationCaseModel.find({ is_open: true }).sort({ priority_rank: 1, sla_deadline_at: 1 }).lean();
  }

  public async claimModerationCase(adminId: string, caseId: string) {
    const now = new Date();
    const c = await ModerationCaseModel.findOneAndUpdate(
      {
        _id: caseId,
        is_open: true,
        $or: [{ claimed_by: null }, { claimed_by: adminId }, { claim_expires_at: { $lt: now } }],
      },
      { $set: { claimed_by: adminId, claim_expires_at: new Date(now.getTime() + 15 * 60 * 1000), status: 'IN_REVIEW' } },
      { new: true },
    ).lean();
    if (!c) throw Errors.conflict('Moderation case already claimed');
    return c;
  }

  /**
   * Transaction T9: Issue strike & auto-suspend if threshold reached.
   */
  public async issueStrike(input: {
    adminId: string;
    adminRole: string;
    userId: string;
    caseId: string;
    reasonCode: string;
  }) {
    return withTransaction(async (session) => {
      const user = await UserModel.findById(input.userId).session(session);
      if (!user) throw Errors.notFound('User not found');

      const now = new Date();
      const [strike] = await StrikeModel.create(
        [
          {
            user_id: user._id,
            nid_hash: user.nid_hash,
            case_id: input.caseId,
            reason_code: input.reasonCode,
            issued_by_admin_id: input.adminId,
            expires_at: new Date(now.getTime() + 365 * 86400 * 1000),
          },
        ],
        { session },
      );

      const activeStrikes = await StrikeModel.countDocuments({
        user_id: user._id,
        voided_at: null,
        expires_at: { $gt: now },
      }).session(session);

      let suspendedUntil: Date | null = null;
      if (activeStrikes >= 2) {
        const days = activeStrikes >= 3 ? 30 : 7;
        suspendedUntil = new Date(now.getTime() + days * 86400 * 1000);
        user.status = 'SUSPENDED';
        user.suspended_until = suspendedUntil;
        user.suspension_reason = input.reasonCode;
        await user.save({ session });

        await ListingModel.updateMany(
          { seller_id: user._id, status: 'ACTIVE' },
          { $set: { status: 'HIDDEN_SUSPENSION', hidden_reason: 'SUSPENSION' } },
          { session },
        );
      }

      await ModerationCaseModel.updateOne(
        { _id: input.caseId },
        { $set: { status: 'ACTION_TAKEN', is_open: false } },
        { session },
      );

      await AuditLogModel.create(
        [
          {
            timestamp_utc: now,
            admin_id: input.adminId,
            admin_role: input.adminRole,
            action_type: suspendedUntil ? 'USER_SUSPENDED' : 'STRIKE_ISSUED',
            target_type: 'USER',
            target_id: input.userId,
            reason_code: input.reasonCode,
          },
        ],
        { session },
      );

      return { strike, activeStrikes, suspendedUntil };
    });
  }

  public async proposeBan(input: {
    proposerId: string;
    targetUserId: string;
    caseId?: string;
    justification: string;
    type?: 'PERMANENT_BAN' | 'BAN_OVERTURN';
  }) {
    return EnforcementProposalModel.create({
      type: input.type ?? 'PERMANENT_BAN',
      target_user_id: input.targetUserId,
      case_id: input.caseId ?? null,
      proposer_id: input.proposerId,
      justification: input.justification,
      status: 'PENDING',
      expires_at: new Date(Date.now() + 24 * 3600 * 1000),
    });
  }

  /**
   * Transaction T7: Four-Eyes Permanent NID Ban approval.
   */
  public async decideBanProposal(input: {
    approverId: string;
    approverRole: string;
    proposalId: string;
    decision: 'APPROVE' | 'REJECT';
  }) {
    return withTransaction(async (session) => {
      const prop = await EnforcementProposalModel.findById(input.proposalId).session(session);
      if (!prop) throw Errors.notFound('Enforcement proposal not found');
      if (prop.status !== 'PENDING') throw Errors.invalidStateTransition('Proposal is no longer pending');

      assertFourEyes(String(prop.proposer_id), input.approverId);

      const now = new Date();
      prop.approver_id = input.approverId as never;
      prop.status = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await prop.save({ session });

      if (input.decision === 'APPROVE' && prop.type === 'PERMANENT_BAN') {
        const user = await UserModel.findById(prop.target_user_id).session(session);
        if (!user) throw Errors.notFound('Target user not found');

        if (user.nid_hash) {
          await BannedNidHashModel.updateOne(
            { nid_hash: user.nid_hash },
            {
              $setOnInsert: {
                nid_hash: user.nid_hash,
                key_version: user.nid_hash_key_v ?? 1,
                original_user_id: user._id,
                proposal_id: prop._id,
                banned_by_admin_id: prop.proposer_id,
                approved_by_admin_id: input.approverId,
                reason_code: 'PERMANENT_BAN',
              },
            },
            { upsert: true, session },
          );
        }

        user.status = 'BANNED';
        user.active_slot_count = 0;
        await user.save({ session });

        await ListingModel.updateMany(
          { seller_id: user._id, status: { $in: ['ACTIVE', 'PENDING_CHECK', 'FLAGGED_REVIEW', 'HIDDEN_SUSPENSION'] } },
          { $set: { status: 'REMOVED_BY_ADMIN', slot_held: false } },
          { session },
        );
        await ListingImeiModel.updateMany({ seller_id: user._id, is_active: true }, { $set: { is_active: false } }, { session });
        await SessionModel.updateMany(
          { user_id: user._id, revoked_at: null },
          { $set: { revoked_at: now, revoke_reason: 'PERMANENT_BAN' } },
          { session },
        );
        await ChatThreadModel.updateMany(
          { $or: [{ buyer_id: user._id }, { seller_id: user._id }] },
          { $addToSet: { lock_flags: 'PARTY_RESTRICTED' } },
          { session },
        );

        await AuditLogModel.create(
          [
            {
              timestamp_utc: now,
              admin_id: input.approverId,
              admin_role: input.approverRole,
              action_type: 'USER_NID_BANNED',
              target_type: 'USER',
              target_id: String(user._id),
              metadata: { proposalId: String(prop._id), proposerId: String(prop.proposer_id) },
            },
          ],
          { session },
        );
      }

      return prop;
    });
  }

  /**
   * Transaction T8: Appeal decision with Segregation of Duties.
   */
  public async decideAppeal(input: {
    reviewerAdminId: string;
    reviewerRole: string;
    appealId: string;
    decision: 'APPROVED' | 'REJECTED';
    note: string;
  }) {
    return withTransaction(async (session) => {
      const appeal = await AppealModel.findById(input.appealId).session(session);
      if (!appeal) throw Errors.notFound('Appeal not found');
      if (!['OPEN', 'IN_REVIEW'].includes(appeal.status)) {
        throw Errors.invalidStateTransition('Appeal already decided');
      }

      assertSegregationOfDuties(
        appeal.issued_by_admin_id ? String(appeal.issued_by_admin_id) : undefined,
        input.reviewerAdminId,
      );

      const now = new Date();
      appeal.status = input.decision;
      appeal.reviewer_admin_id = input.reviewerAdminId as never;
      appeal.decision_note = input.note;
      appeal.decided_at = now;
      await appeal.save({ session });

      if (input.decision === 'APPROVED') {
        const user = await UserModel.findById(appeal.user_id).session(session);
        if (user) {
          if (appeal.enforcement_type === 'PERMANENT_BAN' && user.nid_hash) {
            await BannedNidHashModel.deleteOne({ nid_hash: user.nid_hash }, { session });
          }
          if (user.status === 'SUSPENDED' || user.status === 'BANNED') {
            // never promote an unverified account to VERIFIED just because an appeal was upheld
            user.status = user.nid_active && user.verified_at ? 'VERIFIED' : 'UNVERIFIED';
            user.suspended_until = null;
            user.suspension_reason = null;
            await user.save({ session });
          }

          await ChatThreadModel.updateMany(
            { $or: [{ buyer_id: user._id }, { seller_id: user._id }] },
            { $pull: { lock_flags: 'PARTY_RESTRICTED' } },
            { session },
          );
        }
      }

      await AuditLogModel.create(
        [
          {
            timestamp_utc: now,
            admin_id: input.reviewerAdminId,
            admin_role: input.reviewerRole,
            action_type: 'APPEAL_DECIDED',
            target_type: 'APPEAL',
            target_id: String(appeal._id),
            metadata: { decision: input.decision },
          },
        ],
        { session },
      );

      return appeal;
    });
  }

  /**
   * Transaction T16: Fee-Invoice Dispute Decision.
   */
  public async decideInvoiceDispute(input: {
    adminId: string;
    adminRole: string;
    invoiceId: string;
    decision: 'WAIVED' | 'UPHELD';
  }) {
    return withTransaction(async (session) => {
      const invoice = await SellerFeeInvoiceModel.findById(input.invoiceId).session(session);
      if (!invoice) throw Errors.notFound('Invoice not found');

      if (invoice.dispute.status !== 'OPEN') {
        throw Errors.invalidStateTransition('Invoice has no open dispute');
      }
      invoice.dispute.status = input.decision;
      if (input.decision === 'WAIVED') {
        if (invoice.status === 'PAID') {
          await SellerFeeCreditModel.create(
            [
              {
                seller_id: invoice.seller_id,
                source_invoice_id: invoice._id,
                reason: 'DUPLICATE_PAYMENT',
                status: 'AVAILABLE',
              },
            ],
            { session },
          );
        } else {
          invoice.status = 'VOIDED';
          invoice.is_live = false;
        }
      }
      await invoice.save({ session });

      await AuditLogModel.create(
        [
          {
            timestamp_utc: new Date(),
            admin_id: input.adminId,
            admin_role: input.adminRole,
            action_type: 'INVOICE_DISPUTE_DECIDED',
            target_type: 'INVOICE',
            target_id: String(invoice._id),
            metadata: { decision: input.decision },
          },
        ],
        { session },
      );

      return invoice;
    });
  }

  public async resolveDispute(input: {
    adminId: string;
    adminRole: string;
    disputeId: string;
    decision: 'RESOLVED_TRUE_OWNER' | 'REJECTED';
  }) {
    return withTransaction(async (session) => {
      const dispute = await NidDisputeModel.findById(input.disputeId).session(session);
      if (!dispute) throw Errors.notFound('NID dispute not found');
      if (!dispute.is_open) throw Errors.invalidStateTransition('Dispute already resolved');

      dispute.status = input.decision;
      dispute.is_open = false;
      dispute.decided_by = input.adminId as never;
      await dispute.save({ session });

      if (input.decision === 'RESOLVED_TRUE_OWNER') {
        // unlink the NID from the account currently holding it; the true owner then re-submits KYC
        const holder = await UserModel.findOne({ nid_hash: dispute.nid_hash, nid_active: true }).session(session);
        if (holder) {
          holder.nid_active = false;
          holder.nid_hash = null;
          holder.nid_ref_encrypted = null;
          holder.status = 'UNVERIFIED';
          holder.active_slot_count = 0;
          await holder.save({ session });
          await ListingModel.updateMany(
            { seller_id: holder._id, slot_held: true },
            { $set: { status: 'REMOVED_BY_ADMIN', slot_held: false } },
            { session },
          );
          await ListingImeiModel.updateMany({ seller_id: holder._id, is_active: true }, { $set: { is_active: false } }, { session });
        }
      }

      await AuditLogModel.create(
        [
          {
            timestamp_utc: new Date(),
            admin_id: input.adminId,
            admin_role: input.adminRole,
            action_type: 'NID_DISPUTE_RESOLVED',
            target_type: 'NID_DISPUTE',
            target_id: String(dispute._id),
            metadata: { decision: input.decision },
          },
        ],
        { session },
      );
      return dispute;
    });
  }

  public async decideModerationCase(input: {
    adminId: string;
    adminRole: string;
    caseId: string;
    decision: 'DISMISS' | 'REMOVE_LISTING' | 'ESCALATE';
    listingId?: string;
  }) {
    return withTransaction(async (session) => {
      const modCase = await ModerationCaseModel.findById(input.caseId).session(session);
      if (!modCase) throw Errors.notFound('Moderation case not found');
      if (!modCase.is_open) throw Errors.invalidStateTransition('Case already closed');

      if (input.decision === 'ESCALATE') {
        modCase.status = 'ESCALATED_SUPER_ADMIN';
      } else if (input.decision === 'DISMISS') {
        modCase.status = 'DISMISSED';
        modCase.is_open = false;
      } else {
        if (!input.listingId) throw Errors.validation('listingId is required to remove a listing');
        const listing = await ListingModel.findById(input.listingId).session(session);
        if (!listing || String(listing.seller_id) !== String(modCase.subject_user_id)) {
          throw Errors.notFound('Listing not found for this case');
        }
        assertListingTransition(listing.status, 'REMOVED_BY_ADMIN');
        const wasHeld = listing.slot_held;
        listing.status = 'REMOVED_BY_ADMIN';
        listing.slot_held = false;
        await listing.save({ session });
        if (wasHeld) {
          await UserModel.updateOne(
            { _id: listing.seller_id, active_slot_count: { $gt: 0 } },
            { $inc: { active_slot_count: -1 } },
            { session },
          );
        }
        await ListingImeiModel.updateMany({ listing_id: listing._id, is_active: true }, { $set: { is_active: false } }, { session });
        await ChatThreadModel.updateMany(
          { listing_id: listing._id },
          { $addToSet: { lock_flags: 'LISTING_CLOSED:REMOVED_BY_ADMIN' } },
          { session },
        );
        modCase.status = 'ACTION_TAKEN';
        modCase.is_open = false;
      }
      await modCase.save({ session });

      await AuditLogModel.create(
        [
          {
            timestamp_utc: new Date(),
            admin_id: input.adminId,
            admin_role: input.adminRole,
            action_type: 'MODERATION_CASE_DECIDED',
            target_type: 'MODERATION_CASE',
            target_id: String(modCase._id),
            metadata: { decision: input.decision, listingId: input.listingId ?? null },
          },
        ],
        { session },
      );
      return modCase;
    });
  }

  public async listAuditLogs(limit = 50) {
    return AuditLogModel.find().sort({ timestamp_utc: -1 }).limit(Math.min(200, limit)).lean();
  }

  public async updateAppConfig(adminId: string, adminRole: string, key: string, value: unknown) {
    const updated = await AppConfigModel.findOneAndUpdate(
      { key },
      { $set: { value, updated_by: adminId, updated_at: new Date() } },
      { upsert: true, new: true },
    ).lean();

    await invalidateAppConfigCache();

    await AuditLogModel.create({
      timestamp_utc: new Date(),
      admin_id: adminId,
      admin_role: adminRole,
      action_type: 'CONFIG_CHANGED',
      target_type: 'APP_CONFIG',
      target_id: key,
      metadata: { value },
    });

    return updated;
  }

  public async createLegalRequest(input: {
    adminId: string;
    adminRole: string;
    authority: string;
    caseRef: string;
    targetUserId: string;
    scopeFields: string[];
    legalSignoffRef: string;
  }) {
    const reqDoc = await LegalRequestModel.create({
      authority: input.authority,
      case_ref: input.caseRef,
      target_user_id: input.targetUserId,
      scope_fields: input.scopeFields,
      legal_signoff_ref: input.legalSignoffRef,
      approvals: [{ admin_id: input.adminId, role: input.adminRole, approved_at: new Date() }],
      status: 'OPEN',
    });

    await AuditLogModel.create({
      timestamp_utc: new Date(),
      admin_id: input.adminId,
      admin_role: input.adminRole,
      action_type: 'LEGAL_DISCLOSURE',
      target_type: 'LEGAL_REQUEST',
      target_id: String(reqDoc._id),
    });

    return reqDoc;
  }

  public async listDisputes() {
    return NidDisputeModel.find({ is_open: true }).sort({ created_at: 1 }).lean();
  }

  public async listOpenInvoiceDisputes() {
    return SellerFeeInvoiceModel.find({ 'dispute.status': 'OPEN' })
      .sort({ 'dispute.opened_at': 1 })
      .select('_id invoice_number seller_id listing_id total_bdt status dispute due_at')
      .lean();
  }

  public async listFraudSignals() {
    return FraudSignalModel.find({ resolved: false }).sort({ created_at: -1 }).limit(100).lean();
  }
}

export const adminService = new AdminService();
