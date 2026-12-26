import { v4 as uuidv4 } from 'uuid';
import { getAppConfig } from '../config/appConfig.js';
import { Errors } from '../domain/errors/AppError.js';
import { encryptField } from '../infrastructure/crypto/fieldCrypto.js';
import { kmsHmacService } from '../infrastructure/kms/KmsHmacService.js';
import { manualKycProvider } from '../infrastructure/kyc/ManualReviewProvider.js';
import { porichoyKycProvider } from '../infrastructure/kyc/PorichoyKycProvider.js';
import { imageSanitizer } from '../infrastructure/media/ImageSanitizer.js';
import { kycS3Storage } from '../infrastructure/storage/KycS3StorageAdapter.js';
import { AuditLogModel, OutboxEventModel } from '../repositories/models/audit.models.js';
import { UserModel } from '../repositories/models/identity.models.js';
import {
  BannedNidHashModel,
  KycAttemptModel,
  KycSubmissionModel,
  NidDisputeModel,
} from '../repositories/models/kyc.models.js';
import { FraudSignalModel } from '../repositories/models/moderation.models.js';
import { withTransaction } from '../repositories/transaction.js';

const NID_REGEX = /^(?:\d{10}|\d{13}|\d{17})$/;

export class KycService {
  /**
   * Porichoy NID + Face Match KYC flow with automatic approval on MATCH,
   * automatic rejection on MISMATCH, and Manual Admin Review fallback if Porichoy is unclear/unavailable.
   */
  public async submitKyc(input: {
    userId: string;
    nidNumber: string;
    submissionType: 'NEW' | 'RESUBMIT' | 'STEP_UP' | 'MIGRATION' | 'DISPUTE';
    typedFullName: string;
    typedDob: string;
    selfieBuffer: Buffer;
    deviceId?: string;
    ipAddress?: string;
  }) {
    if (!NID_REGEX.test(input.nidNumber.trim())) {
      throw Errors.validation('NID number must be 10, 13, or 17 digits');
    }

    const user = await UserModel.findById(input.userId).lean();
    if (!user) throw Errors.notFound('User not found');

    if (user.status === 'VERIFIED' && input.submissionType === 'NEW') {
      throw Errors.conflict('Account is already KYC verified');
    }

    const openSub = await KycSubmissionModel.findOne({ user_id: input.userId, is_open: true }).lean();
    if (openSub) {
      throw Errors.conflict('An open KYC submission already exists');
    }

    const { hash: nidHash, keyVersion } = await kmsHmacService.hashNid(input.nidNumber);

    const banned = await BannedNidHashModel.findOne({ nid_hash: nidHash }).lean();
    if (banned) {
      await FraudSignalModel.create({
        type: 'BANNED_NID_REREG',
        subject_id: user._id,
        score: 95,
        metadata: { nid_hash: nidHash },
      });
      throw Errors.nidBanned();
    }

    if (input.submissionType === 'NEW' || input.submissionType === 'RESUBMIT') {
      const duplicateUser = await UserModel.findOne({ nid_hash: nidHash, nid_active: true }).lean();
      if (duplicateUser && String(duplicateUser._id) !== input.userId) {
        throw Errors.nidAlreadyRegistered();
      }
    }

    // Sanitize selfie image & upload to private AWS S3 (SSE-KMS) bucket
    const selfieClean = await imageSanitizer.sanitizeKycImage(input.selfieBuffer);
    const subPrefix = `kyc/${input.userId}/${uuidv4()}`;
    const selfieKey = await kycS3Storage.uploadKycObject(`${subPrefix}/selfie.jpg`, selfieClean, 'image/jpeg');

    const typedEncrypted = encryptField(
      JSON.stringify({ fullName: input.typedFullName, dob: input.typedDob, ts: Date.now() }),
    );

    // Call Porichoy NID + Face Match API
    const porichoy = await porichoyKycProvider.verifyNidWithFace({
      nidNumber: input.nidNumber,
      fullName: input.typedFullName,
      dob: input.typedDob,
      selfieBase64: selfieClean.toString('base64'),
    });

    const cfg = await getAppConfig();
    const now = new Date();

    const submission = await withTransaction(async (session) => {
      if (porichoy.outcome === 'MATCH') {
        if (input.submissionType === 'STEP_UP' || input.submissionType === 'MIGRATION') {
          if (user.nid_hash && user.nid_hash !== nidHash) {
            throw Errors.conflict('Step-up NID hash mismatch');
          }
          await UserModel.updateOne(
            { _id: input.userId },
            { $pull: { risk_flags: 'POSSIBLE_TAKEOVER' } },
            { session },
          );
        } else {
          await UserModel.updateOne(
            { _id: input.userId },
            {
              $set: {
                status: 'VERIFIED',
                nid_hash: nidHash,
                nid_hash_key_v: keyVersion,
                nid_active: true,
                verified_first_name: porichoy.verifiedFirstName ?? null,
                verified_at: now,
              },
              $inc: { lifetime_kyc_attempts: 1 },
            },
            { session },
          );
        }

        const [created] = await KycSubmissionModel.create(
          [
            {
              user_id: input.userId,
              submission_type: input.submissionType,
              status: 'APPROVED',
              is_open: false,
              verification_method: 'PORICHOY',
              porichoy_tx_id: porichoy.txId ?? null,
              porichoy_status: porichoy.rawStatus ?? 'MATCH',
              nid_hash: nidHash,
              nid_hash_key_v: keyVersion,
              nid_last4: input.nidNumber.trim().slice(-4),
              selfie_key: selfieKey,
              typed_fields_encrypted: typedEncrypted,
              decision_at: now,
              retention_purge_at: new Date(now.getTime() + cfg.kyc_retention_days_approved * 86400 * 1000),
            },
          ],
          { session },
        );

        await KycAttemptModel.create(
          [
            {
              user_id: input.userId,
              submission_id: created._id,
              device_id: input.deviceId ?? null,
              ip_address: input.ipAddress ?? null,
              outcome: 'APPROVED',
            },
          ],
          { session },
        );

        await AuditLogModel.create(
          [
            {
              timestamp_utc: now,
              action_type: 'KYC_PORICHOY_APPROVED',
              target_type: 'KYC_SUBMISSION',
              target_id: String(created._id),
              metadata: { porichoyTxId: porichoy.txId ?? null },
            },
          ],
          { session },
        );

        await OutboxEventModel.create(
          [
            {
              event_id: uuidv4(),
              event_type: 'KYC_APPROVED',
              payload: { userId: input.userId, submissionId: String(created._id), notificationType: 'N-03' },
            },
          ],
          { session },
        );

        return created;
      }

      if (porichoy.outcome === 'MISMATCH') {
        await UserModel.updateOne({ _id: input.userId }, { $inc: { lifetime_kyc_attempts: 1 } }, { session });

        const [created] = await KycSubmissionModel.create(
          [
            {
              user_id: input.userId,
              submission_type: input.submissionType,
              status: 'REJECTED',
              is_open: false,
              verification_method: 'PORICHOY',
              porichoy_tx_id: porichoy.txId ?? null,
              porichoy_status: porichoy.rawStatus ?? 'NO_MATCH',
              nid_hash: nidHash,
              nid_hash_key_v: keyVersion,
              nid_last4: input.nidNumber.trim().slice(-4),
              selfie_key: selfieKey,
              typed_fields_encrypted: typedEncrypted,
              decision_at: now,
              reject_reason: porichoy.reason ?? 'PORICHOY_MISMATCH',
              retention_purge_at: new Date(now.getTime() + cfg.kyc_retention_days_rejected * 86400 * 1000),
            },
          ],
          { session },
        );

        await KycAttemptModel.create(
          [
            {
              user_id: input.userId,
              submission_id: created._id,
              device_id: input.deviceId ?? null,
              ip_address: input.ipAddress ?? null,
              outcome: 'REJECTED',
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
                userId: input.userId,
                submissionId: String(created._id),
                reason: created.reject_reason,
                notificationType: 'N-04',
              },
            },
          ],
          { session },
        );

        return created;
      }

      // UNCLEAR_OR_UNAVAILABLE -> fallback to manual admin review queue
      const [created] = await KycSubmissionModel.create(
        [
          {
            user_id: input.userId,
            submission_type: input.submissionType,
            status: 'PENDING',
            is_open: true,
            verification_method: 'MANUAL_FALLBACK',
            porichoy_tx_id: porichoy.txId ?? null,
            porichoy_status: porichoy.rawStatus ?? 'UNAVAILABLE',
            nid_hash: nidHash,
            nid_hash_key_v: keyVersion,
            nid_last4: input.nidNumber.trim().slice(-4),
            selfie_key: selfieKey,
            typed_fields_encrypted: typedEncrypted,
          },
        ],
        { session },
      );

      await KycAttemptModel.create(
        [
          {
            user_id: input.userId,
            submission_id: created._id,
            device_id: input.deviceId ?? null,
            ip_address: input.ipAddress ?? null,
            outcome: 'SUBMITTED',
          },
        ],
        { session },
      );

      if (user.status === 'UNVERIFIED') {
        await UserModel.updateOne(
          { _id: input.userId },
          { $set: { status: 'KYC_PENDING_MANUAL' }, $inc: { lifetime_kyc_attempts: 1 } },
          { session },
        );
      } else {
        await UserModel.updateOne({ _id: input.userId }, { $inc: { lifetime_kyc_attempts: 1 } }, { session });
      }

      await OutboxEventModel.create(
        [
          {
            event_id: uuidv4(),
            event_type: 'KYC_SUBMITTED',
            payload: { userId: input.userId, submissionId: String(created._id), notificationType: 'N-02' },
          },
        ],
        { session },
      );

      return created;
    });

    if (submission.status === 'PENDING') {
      await manualKycProvider.submitForReview(submission);
    }

    return {
      submissionId: String(submission._id),
      status: submission.status,
      verificationMethod: submission.verification_method,
      rejectReason: submission.reject_reason,
      submissionType: submission.submission_type,
      createdAt: submission.created_at,
    };
  }

  public async getLatestSubmission(userId: string) {
    const sub = await KycSubmissionModel.findOne({ user_id: userId })
      .sort({ created_at: -1 })
      .select('_id submission_type verification_method status nid_last4 reject_reason decision_at created_at updated_at')
      .lean();
    if (!sub) throw Errors.notFound('No KYC submission found');
    return sub;
  }

  public async submitDispute(input: { userId: string; nidNumber: string; evidenceBuffers: Buffer[] }) {
    if (!NID_REGEX.test(input.nidNumber.trim())) {
      throw Errors.validation('NID number must be 10, 13, or 17 digits');
    }
    const { hash: nidHash } = await kmsHmacService.hashNid(input.nidNumber);

    const cleanEvidence = await Promise.all(input.evidenceBuffers.map((b) => imageSanitizer.sanitizeKycImage(b)));
    const evidenceKeys = await Promise.all(
      cleanEvidence.map((buf, idx) =>
        kycS3Storage.uploadKycObject(
          `disputes/${input.userId}/${uuidv4()}_${idx}.jpg`,
          buf,
          'image/jpeg',
        ),
      ),
    );

    const dispute = await NidDisputeModel.create({
      claimant_user_id: input.userId,
      nid_hash: nidHash,
      evidence_keys: evidenceKeys,
      status: 'OPEN',
      is_open: true,
    });

    return {
      disputeId: String(dispute._id),
      status: dispute.status,
      createdAt: dispute.created_at,
    };
  }

  public async getLatestDispute(userId: string) {
    const dispute = await NidDisputeModel.findOne({ claimant_user_id: userId })
      .sort({ created_at: -1 })
      .select('_id status is_open created_at')
      .lean();
    if (!dispute) throw Errors.notFound('No NID dispute found');
    return dispute;
  }
}

export const kycService = new KycService();
