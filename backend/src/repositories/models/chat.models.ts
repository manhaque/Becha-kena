import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IChatThread extends Document {
  listing_id: Types.ObjectId;
  buyer_id: Types.ObjectId;
  seller_id: Types.ObjectId;
  lock_flags: string[];
  listing_snapshot: {
    title: string;
    price_bdt: number;
    thumb_url: string;
    condition: string;
  };
  two_sided: boolean;
  last_message_seq: number;
  last_message_at: Date;
  created_at: Date;
}

const ChatThreadSchema = new Schema<IChatThread>(
  {
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    buyer_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    lock_flags: { type: [String], default: [] },
    listing_snapshot: {
      type: new Schema(
        {
          title: { type: String, required: true },
          price_bdt: { type: Number, required: true },
          thumb_url: { type: String, required: true },
          condition: { type: String, required: true },
        },
        { _id: false },
      ),
      required: true,
    },
    two_sided: { type: Boolean, default: false, required: true },
    last_message_seq: { type: Number, default: 0, required: true },
    last_message_at: { type: Date, default: () => new Date(), required: true },
  },
  { collection: 'chat_threads', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

ChatThreadSchema.index({ listing_id: 1, buyer_id: 1 }, { unique: true });

export const ChatThreadModel = mongoose.model<IChatThread>('ChatThread', ChatThreadSchema);

export interface IMessage extends Document {
  thread_id: Types.ObjectId;
  seq: number;
  sender_id: Types.ObjectId;
  client_msg_id: string;
  body: string;
  read_at: Date | null;
  expire_at: Date | null;
  created_at: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    thread_id: { type: Schema.Types.ObjectId, ref: 'ChatThread', required: true },
    seq: { type: Number, required: true },
    sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    client_msg_id: { type: String, required: true },
    body: { type: String, required: true, minlength: 1, maxlength: 1000 },
    read_at: { type: Date, default: null },
    expire_at: { type: Date, default: null },
  },
  { collection: 'messages', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

MessageSchema.index({ thread_id: 1, seq: 1 }, { unique: true });
MessageSchema.index({ thread_id: 1, client_msg_id: 1 }, { unique: true });
MessageSchema.index({ expire_at: 1 }, { expireAfterSeconds: 0 });

export const MessageModel = mongoose.model<IMessage>('Message', MessageSchema);

export interface IBlock extends Document {
  blocker_id: Types.ObjectId;
  blocked_id: Types.ObjectId;
  created_at: Date;
}

const BlockSchema = new Schema<IBlock>(
  {
    blocker_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    blocked_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { collection: 'blocks', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

BlockSchema.index({ blocker_id: 1, blocked_id: 1 }, { unique: true });

export const BlockModel = mongoose.model<IBlock>('Block', BlockSchema);
