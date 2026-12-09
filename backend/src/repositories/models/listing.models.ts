import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type ListingCategory = 'SMARTPHONES' | 'LAPTOPS' | 'ELECTRONICS';
export type ListingCondition = 'BRAND_NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR';
export type ListingStatus =
  | 'DRAFT'
  | 'PENDING_CHECK'
  | 'REJECTED'
  | 'FLAGGED_REVIEW'
  | 'ACTIVE'
  | 'SOLD'
  | 'EXPIRED'
  | 'DELETED_BY_SELLER'
  | 'REMOVED_BY_ADMIN'
  | 'HIDDEN_SUSPENSION';

export interface IListing extends Document {
  seller_id: Types.ObjectId;
  category: ListingCategory;
  title: string;
  description: string;
  price_bdt: number;
  negotiable: boolean;
  condition: ListingCondition;
  specs: Record<string, unknown>;
  city: string;
  area: string;
  photos: { url: string; thumb_url: string; r2_key: string; phash: string }[];
  status: ListingStatus;
  slot_held: boolean;
  hidden_reason: 'SUSPENSION' | 'TAKEOVER_CHECK' | null;
  reject_reason: string | null;
  reject_retries: number;
  has_chats: boolean;
  edited_after_chat: boolean;
  sold_at: Date | null;
  sold_to_user_id: Types.ObjectId | null;
  sale_source: 'SELLER' | 'BUYER_CONFIRMED' | null;
  sale_prompt_sent_at: Date | null;
  published_at: Date | null;
  expires_at: Date | null;
  view_count: number;
  created_at: Date;
  updated_at: Date;
}

const ListingSchema = new Schema<IListing>(
  {
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, enum: ['SMARTPHONES', 'LAPTOPS', 'ELECTRONICS'], required: true },
    title: { type: String, required: true, minlength: 10, maxlength: 80 },
    description: { type: String, required: true, minlength: 20, maxlength: 1500 },
    price_bdt: { type: Number, required: true, min: 100, max: 5_000_000 },
    negotiable: { type: Boolean, default: true, required: true },
    condition: { type: String, enum: ['BRAND_NEW', 'LIKE_NEW', 'GOOD', 'FAIR'], required: true },
    specs: { type: Schema.Types.Mixed, default: {} },
    city: { type: String, required: true },
    area: { type: String, required: true },
    photos: {
      type: [
        new Schema(
          {
            url: { type: String, required: true },
            thumb_url: { type: String, required: true },
            r2_key: { type: String, required: true },
            phash: { type: String, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    status: {
      type: String,
      enum: [
        'DRAFT',
        'PENDING_CHECK',
        'REJECTED',
        'FLAGGED_REVIEW',
        'ACTIVE',
        'SOLD',
        'EXPIRED',
        'DELETED_BY_SELLER',
        'REMOVED_BY_ADMIN',
        'HIDDEN_SUSPENSION',
      ],
      default: 'PENDING_CHECK',
      required: true,
    },
    slot_held: { type: Boolean, default: true, required: true },
    hidden_reason: { type: String, enum: ['SUSPENSION', 'TAKEOVER_CHECK', null], default: null },
    reject_reason: { type: String, default: null },
    reject_retries: { type: Number, default: 0, min: 0, max: 2 },
    has_chats: { type: Boolean, default: false },
    edited_after_chat: { type: Boolean, default: false },
    sold_at: { type: Date, default: null },
    sold_to_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    sale_source: { type: String, enum: ['SELLER', 'BUYER_CONFIRMED', null], default: null },
    sale_prompt_sent_at: { type: Date, default: null },
    published_at: { type: Date, default: null },
    expires_at: { type: Date, default: null },
    view_count: { type: Number, default: 0 },
  },
  { collection: 'listings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

ListingSchema.index({ status: 1, category: 1, city: 1, price_bdt: 1, published_at: -1 });
ListingSchema.index({ status: 1, expires_at: 1 });
ListingSchema.index({ seller_id: 1, status: 1, created_at: -1 });

export const ListingModel = mongoose.model<IListing>('Listing', ListingSchema);

export interface IListingRevision extends Document {
  listing_id: Types.ObjectId;
  editor_id: Types.ObjectId;
  changed_fields: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: Date;
}

const ListingRevisionSchema = new Schema<IListingRevision>(
  {
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    editor_id: { type: Schema.Types.ObjectId, required: true },
    changed_fields: { type: [String], default: [] },
    before: { type: Schema.Types.Mixed, default: {} },
    after: { type: Schema.Types.Mixed, default: {} },
  },
  { collection: 'listing_revisions', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const ListingRevisionModel = mongoose.model<IListingRevision>('ListingRevision', ListingRevisionSchema);

export interface IListingImei extends Document {
  imei_hash: string;
  imei_last4: string;
  listing_id: Types.ObjectId;
  seller_id: Types.ObjectId;
  is_active: boolean;
  created_at: Date;
}

const ListingImeiSchema = new Schema<IListingImei>(
  {
    imei_hash: { type: String, required: true },
    imei_last4: { type: String, required: true },
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    is_active: { type: Boolean, default: true, required: true },
  },
  { collection: 'listing_imei', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

ListingImeiSchema.index(
  { imei_hash: 1 },
  { unique: true, partialFilterExpression: { is_active: true }, name: 'imei_active_uidx' },
);

export const ListingImeiModel = mongoose.model<IListingImei>('ListingImei', ListingImeiSchema);

export interface IStolenImeiReport extends Document {
  imei_hash: string;
  reporter_id: Types.ObjectId;
  case_ref: string | null;
  status: 'ACTIVE' | 'CLEARED';
  created_at: Date;
}

const StolenImeiReportSchema = new Schema<IStolenImeiReport>(
  {
    imei_hash: { type: String, required: true, index: true },
    reporter_id: { type: Schema.Types.ObjectId, required: true },
    case_ref: { type: String, default: null },
    status: { type: String, enum: ['ACTIVE', 'CLEARED'], default: 'ACTIVE', required: true },
  },
  { collection: 'stolen_imei_reports', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const StolenImeiReportModel = mongoose.model<IStolenImeiReport>('StolenImeiReport', StolenImeiReportSchema);

export interface IPhotoHash extends Document {
  phash: string;
  phash_prefix: string;
  listing_id: Types.ObjectId;
  seller_id: Types.ObjectId;
  created_at: Date;
}

const PhotoHashSchema = new Schema<IPhotoHash>(
  {
    phash: { type: String, required: true, index: true },
    phash_prefix: { type: String, required: true, index: true },
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { collection: 'photo_hashes', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const PhotoHashModel = mongoose.model<IPhotoHash>('PhotoHash', PhotoHashSchema);

export interface ILocation extends Document {
  city: string;
  area: string;
  active: boolean;
}

const LocationSchema = new Schema<ILocation>(
  {
    city: { type: String, required: true },
    area: { type: String, required: true },
    active: { type: Boolean, default: true, required: true },
  },
  { collection: 'locations' },
);

LocationSchema.index({ city: 1, area: 1 }, { unique: true });

export const LocationModel = mongoose.model<ILocation>('Location', LocationSchema);
