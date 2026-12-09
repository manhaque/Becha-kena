import crypto from 'crypto';
import { fileTypeFromBuffer } from 'file-type';
import { v4 as uuidv4 } from 'uuid';
import { Errors } from '../domain/errors/AppError.js';
import { encryptField } from '../infrastructure/crypto/fieldCrypto.js';
import { kmsHmacService } from '../infrastructure/kms/KmsHmacService.js';
import { manualKycProvider } from '../infrastructure/kyc/ManualReviewProvider.js';
import { imageSanitizer } from '../infrastructure/media/ImageSanitizer.js';
import { kycGcsStorage } from '../infrastructure/storage/KycGcsStorageAdapter.js';
import { OutboxEventModel } from '../repositories/models/audit.models.js';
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
  public async submitKyc(input: {
    userId: string;
    nidNumber: string;
    submissionType: 'NEW' | 'RESUBMIT' | 'STEP_UP' | 'MIGRATION' | 'DISPUTE';
    typedFullName: string;
    typedDob: string;
    challengeCode: string;
    frontBuffer: Buffer;
    backBuffer: Buffer;
    selfieOrVideoBuffer: Buffer;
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

    // validate the liveness video by magic bytes (previously any file type was stored verbatim)
    const videoType = await fileTypeFromBuffer(input.selfieOrVideoBuffer);
    if (!videoType || !['video/mp4', 'video/webm', 'video/quicktime'].includes(videoType.mime)) {
      throw Errors.unsupportedMediaType('Liveness video must be MP4, WebM or MOV');
    }
    if (input.selfieOrVideoBuffer.byteLength > 25 * 1024 * 1024) {
      throw Errors.payloadTooLarge('Liveness video exceeds 25MB limit');
    }

    // Sanitize & upload to private GCS CMEK bucket
    const [frontClean, backClean] = await Promise.all([
      imageSanitizer.sanitizeKycImage(input.frontBuffer),
      imageSanitizer.sanitizeKycImage(input.backBuffer),
    ]);

    const subPrefix = `kyc/${input.userId}/${uuidv4()}`;
    const [frontKey, backKey, videoKey] = await Promise.all([
      kycGcsStorage.uploadKycObject(`${subPrefix}/front.jpg`, frontClean, 'image/jpeg'),
      kycGcsStorage.uploadKycObject(`${subPrefix}/back.jpg`, backClean, 'image/jpeg'),
      kycGcsStorage.uploadKycObject(`${subPrefix}/video.${videoType.ext}`, input.selfieOrVideoBuffer, videoType.mime),
    ]);

    const typedEncrypted = encryptField(
      JSON.stringify({ fullName: input.typedFullName, dob: input.typedDob, ts: Date.now() }),
    );

    const submission = await withTransaction(async (session) => {
      const [created] = await KycSubmissionModel.create(
        [
          {
            user_id: input.userId,
            submission_type: input.submissionType,
            status: 'PENDING',
            is_open: true,
            nid_hash: nidHash,
            nid_hash_key_v: keyVersion,
            nid_last4: input.nidNumber.trim().slice(-4),
            front_key: frontKey,
            back_key: backKey,
            video_key: videoKey,
            challenge_code: input.challengeCode || String(crypto.randomInt(1000, 10000)),
            challenge_expires_at: new Date(Date.now() + 24 * 3600 * 1000),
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

    await manualKycProvider.submitForReview(submission);

    return {
      submissionId: String(submission._id),
      status: submission.status,
      submissionType: submission.submission_type,
      createdAt: submission.created_at,
    };
  }

  public async getLatestSubmission(userId: string) {
    const sub = await KycSubmissionModel.findOne({ user_id: userId })
      .sort({ created_at: -1 })
      .select('_id submission_type status nid_last4 reject_reason decision_at created_at updated_at')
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
        kycGcsStorage.uploadKycObject(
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
