import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type KycSubmissionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'RECAPTURE_REQUESTED'
  | 'ESCALATED'
  | 'CANCELLED';

export interface IKycSubmission extends Document {
  user_id: Types.ObjectId;
  submission_type: 'NEW' | 'RESUBMIT' | 'STEP_UP' | 'MIGRATION' | 'DISPUTE';
  status: KycSubmissionStatus;
  is_open: boolean;
  nid_hash: string | null;
  nid_hash_key_v: number | null;
  nid_last4: string | null;
  verification_method: 'PORICHOY' | 'MANUAL_FALLBACK';
  porichoy_tx_id: string | null;
  porichoy_status: string | null;
  selfie_key: string | null;
  front_key: string | null;
  back_key: string | null;
  video_key: string | null;
  evidence_pack: {
    front_key: string;
    still_key: string;
    retained_until: Date | null;
  } | null;
  challenge_code: string;
  challenge_expires_at: Date;
  typed_fields_encrypted: string | null;
  admin_confirmed_fields_encrypted: string | null;
  fields_purged_at: Date | null;
  flags: ('DUPLICATE_NID' | 'BANNED_NID' | 'STEP_UP_HASH_MISMATCH')[];
  checklist: {
    card_genuine: boolean;
    card_matches_video: boolean;
    face_matches_card: boolean;
    code_spoken: boolean;
    fields_match: boolean;
    age_18_plus: boolean;
    year_prefix_valid: boolean;
  } | null;
  claimed_by: Types.ObjectId | null;
  claim_expires_at: Date | null;
  reviewer_id: Types.ObjectId | null;
  decision_at: Date | null;
  reject_reason: string | null;
  review_minutes: number | null;
  qa_sampled: boolean;
  qa_reviewer_id: Types.ObjectId | null;
  retention_purge_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const KycSubmissionSchema = new Schema<IKycSubmission>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    submission_type: {
      type: String,
      enum: ['NEW', 'RESUBMIT', 'STEP_UP', 'MIGRATION', 'DISPUTE'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'RECAPTURE_REQUESTED', 'ESCALATED', 'CANCELLED'],
      default: 'PENDING',
      required: true,
    },
    is_open: { type: Boolean, default: true, required: true },
    nid_hash: { type: String, default: null },
    nid_hash_key_v: { type: Number, default: null },
    nid_last4: { type: String, default: null },
    verification_method: { type: String, enum: ['PORICHOY', 'MANUAL_FALLBACK'], default: 'PORICHOY', required: true },
    porichoy_tx_id: { type: String, default: null },
    porichoy_status: { type: String, default: null },
    selfie_key: { type: String, default: null },
    front_key: { type: String, default: null },
    back_key: { type: String, default: null },
    video_key: { type: String, default: null },
    evidence_pack: {
      type: new Schema(
        {
          front_key: { type: String, required: true },
          still_key: { type: String, required: true },
          retained_until: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    challenge_code: { type: String, default: '0000' },
    challenge_expires_at: { type: Date, default: () => new Date(Date.now() + 24 * 3600 * 1000) },
    typed_fields_encrypted: { type: String, default: null },
    admin_confirmed_fields_encrypted: { type: String, default: null },
    fields_purged_at: { type: Date, default: null },
    flags: {
      type: [String],
      enum: ['DUPLICATE_NID', 'BANNED_NID', 'STEP_UP_HASH_MISMATCH'],
      default: [],
    },
    checklist: {
      type: new Schema(
        {
          card_genuine: Boolean,
          card_matches_video: Boolean,
          face_matches_card: Boolean,
          code_spoken: Boolean,
          fields_match: Boolean,
          age_18_plus: Boolean,
          year_prefix_valid: Boolean,
        },
        { _id: false },
      ),
      default: null,
    },
    claimed_by: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    claim_expires_at: { type: Date, default: null },
    reviewer_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    decision_at: { type: Date, default: null },
    reject_reason: { type: String, default: null },
    review_minutes: { type: Number, default: null },
    qa_sampled: { type: Boolean, default: false },
    qa_reviewer_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    retention_purge_at: { type: Date, default: null },
  },
  { collection: 'kyc_submissions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

KycSubmissionSchema.index(
  { user_id: 1, is_open: 1 },
  { unique: true, partialFilterExpression: { is_open: true }, name: 'kyc_user_open_uidx' },
);
KycSubmissionSchema.index({ status: 1, created_at: 1 });

export const KycSubmissionModel = mongoose.model<IKycSubmission>('KycSubmission', KycSubmissionSchema);

export interface IKycAttempt extends Document {
  user_id: Types.ObjectId;
  submission_id: Types.ObjectId;
  device_id: string | null;
  ip_address: string | null;
  outcome: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RECAPTURE' | 'FORGERY' | 'UNDERAGE';
  review_minutes: number | null;
  created_at: Date;
}

const KycAttemptSchema = new Schema<IKycAttempt>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    submission_id: { type: Schema.Types.ObjectId, ref: 'KycSubmission', required: true },
    device_id: { type: String, default: null },
    ip_address: { type: String, default: null },
    outcome: {
      type: String,
      enum: ['SUBMITTED', 'APPROVED', 'REJECTED', 'RECAPTURE', 'FORGERY', 'UNDERAGE'],
      required: true,
    },
    review_minutes: { type: Number, default: null },
  },
  { collection: 'kyc_attempts', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const KycAttemptModel = mongoose.model<IKycAttempt>('KycAttempt', KycAttemptSchema);

export interface IBannedNidHash extends Document {
  nid_hash: string;
  key_version: number;
  original_user_id: Types.ObjectId;
  proposal_id: Types.ObjectId;
  banned_by_admin_id: Types.ObjectId;
  approved_by_admin_id: Types.ObjectId;
  reason_code: string;
  created_at: Date;
}

const BannedNidHashSchema = new Schema<IBannedNidHash>(
  {
    nid_hash: { type: String, required: true, unique: true },
    key_version: { type: Number, required: true },
    original_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    proposal_id: { type: Schema.Types.ObjectId, required: true },
    banned_by_admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    approved_by_admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    reason_code: { type: String, required: true },
  },
  { collection: 'banned_nid_hashes', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const BannedNidHashModel = mongoose.model<IBannedNidHash>('BannedNidHash', BannedNidHashSchema);

export interface INidDispute extends Document {
  claimant_user_id: Types.ObjectId;
  submission_id: Types.ObjectId | null;
  nid_hash: string;
  evidence_keys: string[];
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED_TRUE_OWNER' | 'REJECTED';
  is_open: boolean;
  decided_by: Types.ObjectId | null;
  created_at: Date;
}

const NidDisputeSchema = new Schema<INidDispute>(
  {
    claimant_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    submission_id: { type: Schema.Types.ObjectId, ref: 'KycSubmission', default: null },
    nid_hash: { type: String, required: true },
    evidence_keys: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['OPEN', 'IN_REVIEW', 'RESOLVED_TRUE_OWNER', 'REJECTED'],
      default: 'OPEN',
      required: true,
    },
    is_open: { type: Boolean, default: true, required: true },
    decided_by: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
  },
  { collection: 'nid_disputes', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

NidDisputeSchema.index(
  { nid_hash: 1 },
  { unique: true, partialFilterExpression: { is_open: true }, name: 'nid_dispute_open_uidx' },
);

export const NidDisputeModel = mongoose.model<INidDispute>('NidDispute', NidDisputeSchema);
