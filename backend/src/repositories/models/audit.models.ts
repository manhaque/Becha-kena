import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IAuditLog extends Document {
  timestamp_utc: Date;
  admin_id: Types.ObjectId | null;
  admin_role: string | null;
  action_type: string;
  target_type: string;
  target_id: string;
  reason_code: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    timestamp_utc: { type: Date, default: () => new Date(), required: true, index: true },
    admin_id: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null, index: true },
    admin_role: { type: String, default: null },
    action_type: { type: String, required: true, index: true },
    target_type: { type: String, required: true },
    target_id: { type: String, required: true },
    reason_code: { type: String, default: null },
    ip_address: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: 'audit_logs' },
);

// Append-only safeguard
AuditLogSchema.pre('updateOne', () => {
  throw new Error('audit_logs is append-only');
});
AuditLogSchema.pre('deleteOne', () => {
  throw new Error('audit_logs is append-only');
});

export const AuditLogModel = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);

export interface INotification extends Document {
  user_id: Types.ObjectId;
  type: string;
  title: string;
  body: string;
  deep_link: string | null;
  read_at: Date | null;
  created_at: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    deep_link: { type: String, default: null },
    read_at: { type: Date, default: null },
  },
  { collection: 'notifications', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

NotificationSchema.index({ created_at: 1 }, { expireAfterSeconds: 90 * 86400 });

export const NotificationModel = mongoose.model<INotification>('Notification', NotificationSchema);

export interface IOutboxEvent extends Document {
  event_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'DEAD_LETTER';
  attempts: number;
  processed_at: Date | null;
  created_at: Date;
}

const OutboxEventSchema = new Schema<IOutboxEvent>(
  {
    event_id: { type: String, required: true, unique: true },
    event_type: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'PROCESSED', 'DEAD_LETTER'],
      default: 'PENDING',
      required: true,
      index: true,
    },
    attempts: { type: Number, default: 0, required: true },
    processed_at: { type: Date, default: null },
  },
  { collection: 'outbox_events', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const OutboxEventModel = mongoose.model<IOutboxEvent>('OutboxEvent', OutboxEventSchema);
