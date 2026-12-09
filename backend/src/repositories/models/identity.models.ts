import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type UserStatus = 'UNVERIFIED' | 'KYC_PENDING_MANUAL' | 'VERIFIED' | 'SUSPENDED' | 'BANNED' | 'DELETED';

export interface IUser extends Document {
  phone_number: string;
  phone_active: boolean;
  phone_released_at: Date | null;
  display_name: string;
  verified_first_name: string | null;
  role: 'USER';
  status: UserStatus;
  nid_hash: string | null;
  nid_hash_key_v: number | null;
  nid_active: boolean;
  nid_ref_encrypted: string | null;
  verified_at: Date | null;
  suspended_until: Date | null;
  suspension_reason: string | null;
  deleted_at: Date | null;
  active_slot_count: number;
  lifetime_kyc_attempts: number;
  trusted_device_ids: string[];
  risk_flags: ('POSSIBLE_TAKEOVER')[];
  last_login_at: Date | null;
  last_active_at: Date | null;
  pending_intent: {
    action: 'POST_AD' | 'MESSAGE_SELLER';
    listing_id?: Types.ObjectId | null;
    expires_at: Date;
  } | null;
  default_city: string | null;
  default_area: string | null;
  created_at: Date;
  updated_at: Date;
}

const UserSchema = new Schema<IUser>(
  {
    phone_number: { type: String, required: true },
    phone_active: { type: Boolean, required: true, default: true },
    phone_released_at: { type: Date, default: null },
    display_name: { type: String, required: true, minlength: 3, maxlength: 30 },
    verified_first_name: { type: String, default: null },
    role: { type: String, enum: ['USER'], default: 'USER', required: true },
    status: {
      type: String,
      enum: ['UNVERIFIED', 'KYC_PENDING_MANUAL', 'VERIFIED', 'SUSPENDED', 'BANNED', 'DELETED'],
      default: 'UNVERIFIED',
      required: true,
    },
    nid_hash: { type: String, default: null },
    nid_hash_key_v: { type: Number, default: null },
    nid_active: { type: Boolean, required: true, default: false },
    nid_ref_encrypted: { type: String, default: null },
    verified_at: { type: Date, default: null },
    suspended_until: { type: Date, default: null },
    suspension_reason: { type: String, default: null },
    deleted_at: { type: Date, default: null },
    active_slot_count: { type: Number, default: 0, min: 0, max: 5, required: true },
    lifetime_kyc_attempts: { type: Number, default: 0, min: 0, required: true },
    trusted_device_ids: { type: [String], default: [] },
    risk_flags: { type: [String], enum: ['POSSIBLE_TAKEOVER'], default: [] },
    last_login_at: { type: Date, default: null },
    last_active_at: { type: Date, default: null },
    pending_intent: {
      type: new Schema(
        {
          action: { type: String, enum: ['POST_AD', 'MESSAGE_SELLER'], required: true },
          listing_id: { type: Schema.Types.ObjectId, default: null },
          expires_at: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    default_city: { type: String, default: null },
    default_area: { type: String, default: null },
  },
  { collection: 'users', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

UserSchema.index({ phone_number: 1 }, { unique: true, partialFilterExpression: { phone_active: true }, name: 'phone_active_uidx' });
UserSchema.index({ nid_hash: 1 }, { unique: true, partialFilterExpression: { nid_active: true }, name: 'nid_active_uidx' });

export const UserModel = mongoose.model<IUser>('User', UserSchema);

export interface IAdminUser extends Document {
  email: string;
  full_name: string;
  role: 'SUPPORT_ADMIN' | 'SUPER_ADMIN';
  password_hash: string;
  totp_secret_encrypted: string;
  backup_codes_hash: string[];
  status: 'ACTIVE' | 'DEACTIVATED';
  linked_user_id: Types.ObjectId | null;
  failed_login_count: number;
  locked_until: Date | null;
  created_at: Date;
}

const AdminUserSchema = new Schema<IAdminUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    full_name: { type: String, required: true },
    role: { type: String, enum: ['SUPPORT_ADMIN', 'SUPER_ADMIN'], required: true },
    password_hash: { type: String, required: true },
    totp_secret_encrypted: { type: String, required: true },
    backup_codes_hash: { type: [String], default: [] },
    status: { type: String, enum: ['ACTIVE', 'DEACTIVATED'], default: 'ACTIVE', required: true },
    linked_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    failed_login_count: { type: Number, default: 0 },
    locked_until: { type: Date, default: null },
  },
  { collection: 'admin_users', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const AdminUserModel = mongoose.model<IAdminUser>('AdminUser', AdminUserSchema);

export interface IDevice extends Document {
  user_id: Types.ObjectId;
  fingerprint_hash: string;
  platform: 'WEB' | 'ANDROID' | 'IOS';
  fcm_token: string | null;
  trusted: boolean;
  first_seen_at: Date;
  last_seen_at: Date;
  ip_subnet_hash: string | null;
}

const DeviceSchema = new Schema<IDevice>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fingerprint_hash: { type: String, required: true },
    platform: { type: String, enum: ['WEB', 'ANDROID', 'IOS'], required: true },
    fcm_token: { type: String, default: null },
    trusted: { type: Boolean, default: false },
    first_seen_at: { type: Date, default: () => new Date(), required: true },
    last_seen_at: { type: Date, default: () => new Date(), required: true },
    ip_subnet_hash: { type: String, default: null },
  },
  { collection: 'devices' },
);

DeviceSchema.index({ user_id: 1, fingerprint_hash: 1 }, { unique: true });

export const DeviceModel = mongoose.model<IDevice>('Device', DeviceSchema);

export interface IConsent extends Document {
  user_id: Types.ObjectId;
  doc_type: 'TERMS' | 'PRIVACY' | 'KYC_BIOMETRIC';
  version: string;
  accepted_at_utc: Date;
  ip_address: string | null;
  device_id: string | null;
}

const ConsentSchema = new Schema<IConsent>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    doc_type: { type: String, enum: ['TERMS', 'PRIVACY', 'KYC_BIOMETRIC'], required: true },
    version: { type: String, required: true },
    accepted_at_utc: { type: Date, default: () => new Date(), required: true },
    ip_address: { type: String, default: null },
    device_id: { type: String, default: null },
  },
  { collection: 'consents' },
);

export const ConsentModel = mongoose.model<IConsent>('Consent', ConsentSchema);

export interface ISession extends Document {
  user_id: Types.ObjectId;
  actor_type: 'USER' | 'ADMIN';
  refresh_hash: string;
  family_id: string;
  device_id: string | null;
  scope: 'FULL' | 'STEPUP_PENDING' | 'SUSPENDED_READONLY' | 'APPEAL_ONLY';
  step_up_until: Date | null;
  revoked_at: Date | null;
  revoke_reason: string | null;
  expires_at: Date;
  last_used_at: Date;
  created_at: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    user_id: { type: Schema.Types.ObjectId, required: true, index: true },
    actor_type: { type: String, enum: ['USER', 'ADMIN'], default: 'USER', required: true },
    refresh_hash: { type: String, required: true, unique: true },
    family_id: { type: String, required: true, index: true },
    device_id: { type: String, default: null },
    scope: {
      type: String,
      enum: ['FULL', 'STEPUP_PENDING', 'SUSPENDED_READONLY', 'APPEAL_ONLY'],
      default: 'FULL',
      required: true,
    },
    step_up_until: { type: Date, default: null },
    revoked_at: { type: Date, default: null },
    revoke_reason: { type: String, default: null },
    expires_at: { type: Date, required: true },
    last_used_at: { type: Date, default: () => new Date(), required: true },
  },
  { collection: 'sessions', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

SessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = mongoose.model<ISession>('Session', SessionSchema);

export interface IAppConfig extends Document {
  key: string;
  value: unknown;
  updated_by: Types.ObjectId | null;
  updated_at: Date;
}

const AppConfigSchema = new Schema<IAppConfig>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
    updated_by: { type: Schema.Types.ObjectId, default: null },
    updated_at: { type: Date, default: () => new Date(), required: true },
  },
  { collection: 'app_config' },
);

export const AppConfigModel = mongoose.model<IAppConfig>('AppConfig', AppConfigSchema);
