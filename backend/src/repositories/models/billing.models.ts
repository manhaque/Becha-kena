import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ISellerFeeInvoice extends Document {
  invoice_number: string;
  seller_id: Types.ObjectId;
  listing_id: Types.ObjectId;
  base_bdt: number;
  vat_bdt: number;
  total_bdt: number;
  status: 'PENDING' | 'PAID' | 'VOIDED' | 'OVERDUE';
  is_live: boolean;
  sale_source: 'SELLER' | 'BUYER_CONFIRMED';
  credit_applied_id: Types.ObjectId | null;
  gateway_provider: 'SSLCOMMERZ' | 'BKASH' | 'CREDIT' | null;
  gateway_tx_id: string | null;
  last_reconciled_at: Date | null;
  dispute: {
    status: 'NONE' | 'OPEN' | 'WAIVED' | 'UPHELD';
    opened_at: Date | null;
    until: Date | null;
  };
  due_at: Date;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const SellerFeeInvoiceSchema = new Schema<ISellerFeeInvoice>(
  {
    invoice_number: { type: String, required: true, unique: true },
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    base_bdt: { type: Number, required: true },
    vat_bdt: { type: Number, required: true },
    total_bdt: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'PAID', 'VOIDED', 'OVERDUE'], default: 'PENDING', required: true },
    is_live: { type: Boolean, default: true, required: true },
    sale_source: { type: String, enum: ['SELLER', 'BUYER_CONFIRMED'], required: true },
    credit_applied_id: { type: Schema.Types.ObjectId, ref: 'SellerFeeCredit', default: null },
    gateway_provider: { type: String, enum: ['SSLCOMMERZ', 'BKASH', 'CREDIT', null], default: null },
    gateway_tx_id: { type: String, default: null },
    last_reconciled_at: { type: Date, default: null },
    dispute: {
      type: new Schema(
        {
          status: { type: String, enum: ['NONE', 'OPEN', 'WAIVED', 'UPHELD'], default: 'NONE' },
          opened_at: { type: Date, default: null },
          until: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: () => ({ status: 'NONE', opened_at: null, until: null }),
    },
    due_at: { type: Date, required: true },
    paid_at: { type: Date, default: null },
  },
  { collection: 'seller_fee_invoices', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

SellerFeeInvoiceSchema.index(
  { listing_id: 1 },
  { unique: true, partialFilterExpression: { is_live: true }, name: 'invoice_listing_live_uidx' },
);
SellerFeeInvoiceSchema.index(
  { gateway_tx_id: 1 },
  { unique: true, partialFilterExpression: { gateway_tx_id: { $type: 'string' } }, name: 'invoice_gateway_tx_uidx' },
);

export const SellerFeeInvoiceModel = mongoose.model<ISellerFeeInvoice>('SellerFeeInvoice', SellerFeeInvoiceSchema);

export interface ISellerFeeCredit extends Document {
  seller_id: Types.ObjectId;
  source_invoice_id: Types.ObjectId;
  reason: 'UNDO_SOLD' | 'DUPLICATE_PAYMENT';
  status: 'AVAILABLE' | 'APPLIED';
  applied_listing_id: Types.ObjectId | null;
  created_at: Date;
}

const SellerFeeCreditSchema = new Schema<ISellerFeeCredit>(
  {
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    source_invoice_id: { type: Schema.Types.ObjectId, ref: 'SellerFeeInvoice', required: true },
    reason: { type: String, enum: ['UNDO_SOLD', 'DUPLICATE_PAYMENT'], required: true },
    status: { type: String, enum: ['AVAILABLE', 'APPLIED'], default: 'AVAILABLE', required: true },
    applied_listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', default: null },
  },
  { collection: 'seller_fee_credits', timestamps: { createdAt: 'created_at', updatedAt: false } },
);

export const SellerFeeCreditModel = mongoose.model<ISellerFeeCredit>('SellerFeeCredit', SellerFeeCreditSchema);

export interface ISaleConfirmation extends Document {
  listing_id: Types.ObjectId;
  buyer_id: Types.ObjectId;
  seller_id: Types.ObjectId;
  status: 'PROMPTED' | 'CONFIRMED' | 'DECLINED' | 'EXPIRED' | 'DISPUTED' | 'VOIDED';
  prompted_at: Date;
  answered_at: Date | null;
  dispute_until: Date | null;
}

const SaleConfirmationSchema = new Schema<ISaleConfirmation>(
  {
    listing_id: { type: Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    buyer_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['PROMPTED', 'CONFIRMED', 'DECLINED', 'EXPIRED', 'DISPUTED', 'VOIDED'],
      default: 'PROMPTED',
      required: true,
    },
    prompted_at: { type: Date, default: () => new Date(), required: true },
    answered_at: { type: Date, default: null },
    dispute_until: { type: Date, default: null },
  },
  { collection: 'sale_confirmations' },
);

export const SaleConfirmationModel = mongoose.model<ISaleConfirmation>('SaleConfirmation', SaleConfirmationSchema);
