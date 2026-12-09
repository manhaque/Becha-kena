import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IModerationCase extends Document {
  subject_user_id: Types.ObjectId;
  sub_items: { target_type: string; target_id: Types.ObjectId; report_count: number }[];
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  priority_rank: number;
  status: 'OPEN' | 'IN_REVIEW' | 'ESCALATED_SUPER_ADMIN' | 'ACTION_TAKEN' | 'DISMISSED';
  is_open: boolean;
  report_count: number;
  claimed_by: Types.ObjectId | null;
  claim_expires_at: Date | null;
  sla_deadline_at: Date;
  sla_warned_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const ModerationCaseSchema = new Schema<IModerationCase>(
  {
    subject_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sub_items: {
      type: [
        new Schema(
          {
            target_type: { type: String, required: true },
            target_id: { type: Schema.Types.ObjectId, required: true },
            report_count: { type: Number, default: 1 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    priority: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], default: 'MEDIUM', required: true },
    priority_rank: { type: Number, default: 2, min: 1, max: 3, required: true },
    status: {
      type: String,
      enum: ['OPEN', 'IN_REVIEW', 'ESCALATED_SUPER_ADMIN', 'ACTION_TAKEN', 'DISMISSED'],
      default: 'OPEN',
      required: true,
    },
    is_open: { type: Boolean, default: true, required: true },
    report_count: { type: Number, default: 1, required: true },
    claimed_by: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    claim_expires_at: { type: Date, default: null },
    sla_deadline_at: { type: Date, required: true },
    sla_warned_at: { type: Date, default: null },
  },
  { collection: 'moderation_cases', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

ModerationCaseSchema.index(
  { subject_user_id: 1, is_open: 1 },
  { unique: true, partialFilterExpression: { is_open: true }, name: 'mod_case_subject_open_uidx' },
);
ModerationCaseSchema.index({ is_open: 1, priority_rank: 1, sla_deadline_at: 1 });

export const ModerationCaseModel = mongoose.model<IModerationCase>('ModerationCase', ModerationCaseSchema);

export interface IReport extends Document {
  case_id: Types.ObjectId;
  reporter_id: Types.ObjectId;
  subject_user_id: Types.ObjectId;
  target_type: 'LISTING' | 'USER' | 'CHAT';
  target_id: Types.ObjectId;
  reason_code: string;
  note: string | null;
  bad_faith: boolean;
  created_at: Date;
}

const ReportSchema = new Schema<IReport>(
  {
    case_id: { type: Schema.Types.ObjectId, ref: 'ModerationCase', required: true, index: true },
    reporter_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    subject_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    target_type: { type: String, enum: ['LISTING', 'USER', 'CHAT'], required: true },
    target_id: { type: Schema.Types.ObjectId, required: true },
    reason_code: { type: String, required: true },
    note: { type: String, maxlength: 500, default: null },
    bad_faith: { type: Boolean, default: false, required: true },
  },
  { collection: 'reports', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

ReportSchema.index({ reporter_id: 1, target_type: 1, target_id: 1 }, { unique: true });

export const ReportModel = mongoose.model<IReport>('Report', ReportSchema);

export interface IStrike extends Document {
  user_id: Types.ObjectId;
  nid_hash: string | null;
  case_id: Types.ObjectId;
  reason_code: string;
  issued_by_admin_id: Types.ObjectId;
  voided_at: Date | null;
  expires_at: Date;
  created_at: Date;
}

const StrikeSchema = new Schema<IStrike>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    nid_hash: { type: String, default: null },
    case_id: { type: Schema.Types.ObjectId, ref: 'ModerationCase', required: true },
    reason_code: { type: String, required: true },
    issued_by_admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    voided_at: { type: Date, default: null },
    expires_at: { type: Date, required: true },
  },
  { collection: 'strikes', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const StrikeModel = mongoose.model<IStrike>('Strike', StrikeSchema);

export interface IEnforcementProposal extends Document {
  type: 'PERMANENT_BAN' | 'BAN_OVERTURN';
  target_user_id: Types.ObjectId;
  case_id: Types.ObjectId | null;
  proposer_id: Types.ObjectId;
  approver_id: Types.ObjectId | null;
  justification: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  expires_at: Date;
  created_at: Date;
}

const EnforcementProposalSchema = new Schema<IEnforcementProposal>(
  {
    type: { type: String, enum: ['PERMANENT_BAN', 'BAN_OVERTURN'], required: true },
    target_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    case_id: { type: Schema.Types.ObjectId, ref: 'ModerationCase', default: null },
    proposer_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    approver_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    justification: { type: String, required: true },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'], default: 'PENDING', required: true },
    expires_at: { type: Date, required: true },
  },
  { collection: 'enforcement_proposals', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const EnforcementProposalModel = mongoose.model<IEnforcementProposal>(
  'EnforcementProposal',
  EnforcementProposalSchema,
);

export interface IAppeal extends Document {
  user_id: Types.ObjectId;
  enforcement_type: 'SUSPENSION' | 'PERMANENT_BAN' | 'LISTING_REMOVAL' | 'FEE_INVOICE';
  enforcement_id: Types.ObjectId;
  issued_by_admin_id: Types.ObjectId | null;
  statement: string;
  evidence_keys: string[];
  status: 'OPEN' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewer_admin_id: Types.ObjectId | null;
  decision_note: string | null;
  filed_at: Date;
  decided_at: Date | null;
}

const AppealSchema = new Schema<IAppeal>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    enforcement_type: {
      type: String,
      enum: ['SUSPENSION', 'PERMANENT_BAN', 'LISTING_REMOVAL', 'FEE_INVOICE'],
      required: true,
    },
    enforcement_id: { type: Schema.Types.ObjectId, required: true },
    issued_by_admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    statement: { type: String, required: true, maxlength: 1000 },
    evidence_keys: { type: [String], default: [] },
    status: { type: String, enum: ['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED'], default: 'OPEN', required: true },
    reviewer_admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    decision_note: { type: String, default: null },
    filed_at: { type: Date, default: () => new Date(), required: true },
    decided_at: { type: Date, default: null },
  },
  { collection: 'appeals' },
);

export const AppealModel = mongoose.model<IAppeal>('Appeal', AppealSchema);

export interface IFraudSignal extends Document {
  type:
    | 'BANNED_NID_REREG'
    | 'SCAM_KEYWORD'
    | 'FEE_EVASION_SUSPECTED'
    | 'ADMIN_ANOMALY'
    | 'DEVICE_CLUSTER'
    | 'POSSIBLE_TAKEOVER'
    | 'STOLEN_IMEI_MATCH'
    | 'SLOT_DRIFT';
  subject_id: Types.ObjectId;
  score: number;
  metadata: Record<string, unknown>;
  resolved: boolean;
  created_at: Date;
}

const FraudSignalSchema = new Schema<IFraudSignal>(
  {
    type: {
      type: String,
      enum: [
        'BANNED_NID_REREG',
        'SCAM_KEYWORD',
        'FEE_EVASION_SUSPECTED',
        'ADMIN_ANOMALY',
        'DEVICE_CLUSTER',
        'POSSIBLE_TAKEOVER',
        'STOLEN_IMEI_MATCH',
        'SLOT_DRIFT',
      ],
      required: true,
    },
    subject_id: { type: Schema.Types.ObjectId, required: true, index: true },
    score: { type: Number, default: 50, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    resolved: { type: Boolean, default: false, required: true },
  },
  { collection: 'fraud_signals', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const FraudSignalModel = mongoose.model<IFraudSignal>('FraudSignal', FraudSignalSchema);

export interface ILegalRequest extends Document {
  authority: string;
  case_ref: string;
  target_user_id: Types.ObjectId;
  scope_fields: string[];
  approvals: { admin_id: Types.ObjectId; role: string; approved_at: Date }[];
  legal_signoff_ref: string;
  status: 'OPEN' | 'DISCLOSED' | 'REJECTED';
  disclosure_receipt: string | null;
  created_at: Date;
}

const LegalRequestSchema = new Schema<ILegalRequest>(
  {
    authority: { type: String, required: true },
    case_ref: { type: String, required: true },
    target_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    scope_fields: { type: [String], default: [] },
    approvals: {
      type: [
        new Schema(
          {
            admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true },
            role: { type: String, required: true },
            approved_at: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    legal_signoff_ref: { type: String, required: true },
    status: { type: String, enum: ['OPEN', 'DISCLOSED', 'REJECTED'], default: 'OPEN', required: true },
    disclosure_receipt: { type: String, default: null },
  },
  { collection: 'legal_requests', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const LegalRequestModel = mongoose.model<ILegalRequest>('LegalRequest', LegalRequestSchema);
