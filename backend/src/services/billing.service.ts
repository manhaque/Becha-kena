import { v4 as uuidv4 } from 'uuid';
import { getAppConfig } from '../config/appConfig.js';
import { Errors } from '../domain/errors/AppError.js';
import { assertListingTransition } from '../domain/state-machines/listingStateMachine.js';
import { paymentGateway, type PaymentProvider } from '../infrastructure/payment/PaymentGatewayAdapter.js';
import { AuditLogModel, OutboxEventModel } from '../repositories/models/audit.models.js';
import {
  SaleConfirmationModel,
  SellerFeeCreditModel,
  SellerFeeInvoiceModel,
} from '../repositories/models/billing.models.js';
import { ChatThreadModel } from '../repositories/models/chat.models.js';
import { AppConfigModel, UserModel } from '../repositories/models/identity.models.js';
import { ListingImeiModel, ListingModel } from '../repositories/models/listing.models.js';
import { withTransaction } from '../repositories/transaction.js';

export class BillingService {
  /**
   * Transaction T2: Mark listing SOLD + issue flat-fee invoice or consume FIFO credit.
   */
  public async markSold(sellerId: string, listingId: string, buyerId?: string) {
    const cfg = await getAppConfig();

    return withTransaction(async (session) => {
      const listing = await ListingModel.findById(listingId).session(session);
      if (!listing) throw Errors.notFound('Listing not found');
      if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();

      assertListingTransition(listing.status, 'SOLD');
      const now = new Date();
      const wasHeld = listing.slot_held;

      listing.status = 'SOLD';
      listing.slot_held = false;
      listing.sold_at = now;
      listing.sold_to_user_id = (buyerId as never) ?? null;
      listing.sale_source = 'SELLER';
      await listing.save({ session });

      if (wasHeld) {
        await UserModel.updateOne(
          { _id: sellerId, active_slot_count: { $gt: 0 } },
          { $inc: { active_slot_count: -1 } },
          { session },
        );
      }

      await ListingImeiModel.updateMany({ listing_id: listing._id, is_active: true }, { $set: { is_active: false } }, { session });
      await ChatThreadModel.updateMany(
        { listing_id: listing._id },
        { $addToSet: { lock_flags: 'LISTING_CLOSED:SOLD' } },
        { session },
      );

      // Check FIFO credit
      const availableCredit = await SellerFeeCreditModel.findOneAndUpdate(
        { seller_id: sellerId, status: 'AVAILABLE' },
        { $set: { status: 'APPLIED', applied_listing_id: listing._id } },
        { sort: { created_at: 1 }, new: true, session },
      );

      const seqDoc = await AppConfigModel.findOneAndUpdate(
        { key: 'invoice_seq' },
        { $inc: { value: 1 } },
        { upsert: true, new: true, session },
      );
      const seq = Number(seqDoc?.value ?? 1001);
      const invoiceNumber = `BK-${now.getUTCFullYear()}-${String(seq).padStart(6, '0')}`;

      const baseBdt = cfg.flat_fee_bdt;
      const vatBdt = Math.round((baseBdt * cfg.vat_percent) / 100);
      const totalBdt = baseBdt + vatBdt;

      const [invoice] = await SellerFeeInvoiceModel.create(
        [
          {
            invoice_number: invoiceNumber,
            seller_id: sellerId,
            listing_id: listing._id,
            base_bdt: baseBdt,
            vat_bdt: vatBdt,
            total_bdt: totalBdt,
            status: availableCredit ? 'PAID' : 'PENDING',
            is_live: true,
            sale_source: 'SELLER',
            credit_applied_id: availableCredit ? availableCredit._id : null,
            gateway_provider: availableCredit ? 'CREDIT' : null,
            paid_at: availableCredit ? now : null,
            due_at: new Date(now.getTime() + cfg.fee_grace_days * 86400 * 1000),
          },
        ],
        { session },
      );

      if (buyerId) {
        await SaleConfirmationModel.create(
          [
            {
              listing_id: listing._id,
              buyer_id: buyerId,
              seller_id: sellerId,
              status: 'PROMPTED',
              prompted_at: now,
            },
          ],
          { session },
        );
      }

      await OutboxEventModel.create(
        [
          {
            event_id: uuidv4(),
            event_type: 'FEE_INVOICE_ISSUED',
            payload: {
              userId: sellerId,
              invoiceId: String(invoice._id),
              listingId,
              notificationType: 'N-14',
            },
          },
        ],
        { session },
      );

      return { listing, invoice };
    });
  }

  /**
   * Transaction T3: 24h Undo Sold.
   */
  public async undoSold(sellerId: string, listingId: string) {
    const cfg = await getAppConfig();

    return withTransaction(async (session) => {
      const listing = await ListingModel.findById(listingId).session(session);
      if (!listing) throw Errors.notFound('Listing not found');
      if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();

      assertListingTransition(listing.status, 'ACTIVE');
      if (listing.status !== 'SOLD') {
        throw Errors.invalidStateTransition('Only SOLD listings can be undone');
      }
      if (!listing.sold_at) throw Errors.invalidStateTransition('Listing has no sold_at timestamp');

      const undoDeadline = listing.sold_at.getTime() + cfg.sold_undo_hours * 3600 * 1000;
      if (Date.now() > undoDeadline) {
        throw Errors.invalidStateTransition('24-hour undo-sold window has expired');
      }

      const slotGuard = await UserModel.findOneAndUpdate(
        { _id: sellerId, status: 'VERIFIED', active_slot_count: { $lt: cfg.max_active_listings } },
        { $inc: { active_slot_count: 1 } },
        { new: true, session },
      );
      if (!slotGuard) throw Errors.listingLimitReached();

      const invoice = await SellerFeeInvoiceModel.findOne({ listing_id: listing._id, is_live: true }).session(session);
      if (invoice) {
        if (invoice.status === 'PAID' && invoice.gateway_provider === 'CREDIT' && invoice.credit_applied_id) {
          // invoice was settled with a credit: give that credit back instead of burning it
          await SellerFeeCreditModel.updateOne(
            { _id: invoice.credit_applied_id },
            { $set: { status: 'AVAILABLE', applied_listing_id: null } },
            { session },
          );
        } else if (invoice.status === 'PAID') {
          await SellerFeeCreditModel.create(
            [
              {
                seller_id: sellerId,
                source_invoice_id: invoice._id,
                reason: 'UNDO_SOLD',
                status: 'AVAILABLE',
              },
            ],
            { session },
          );
        }
        invoice.status = 'VOIDED';
        invoice.is_live = false;
        await invoice.save({ session });
      }

      listing.status = 'ACTIVE';
      listing.slot_held = true;
      listing.sold_at = null;
      listing.sold_to_user_id = null;
      listing.sale_source = null;
      await listing.save({ session });

      await ListingImeiModel.updateMany({ listing_id: listing._id }, { $set: { is_active: true } }, { session });
      await ChatThreadModel.updateMany(
        { listing_id: listing._id },
        { $pull: { lock_flags: 'LISTING_CLOSED:SOLD' } },
        { session },
      );

      return listing;
    });
  }

  /**
   * Transaction T15: Buyer responds to sale confirmation prompt.
   */
  public async respondSaleConfirmation(buyerId: string, confirmationId: string, decision: 'CONFIRMED' | 'DECLINED') {
    return withTransaction(async (session) => {
      const conf = await SaleConfirmationModel.findById(confirmationId).session(session);
      if (!conf) throw Errors.notFound('Sale confirmation not found');
      if (String(conf.buyer_id) !== buyerId) throw Errors.forbidden();
      if (conf.status !== 'PROMPTED') throw Errors.invalidStateTransition('Already responded');

      conf.status = decision;
      conf.answered_at = new Date();
      await conf.save({ session });

      if (decision === 'CONFIRMED') {
        await ListingModel.updateOne(
          { _id: conf.listing_id, sale_source: null },
          { $set: { sale_source: 'BUYER_CONFIRMED' } },
          { session },
        );
      }
      return conf;
    });
  }

  public async listPendingSaleConfirmations(buyerId: string) {
    const rows = await SaleConfirmationModel.find({ buyer_id: buyerId, status: 'PROMPTED' })
      .sort({ prompted_at: -1 })
      .populate('listing_id', 'title photos price_bdt')
      .populate('seller_id', 'display_name')
      .lean();

    return rows.map((row) => {
      const listing = row.listing_id as unknown as {
        _id: unknown;
        title?: string;
        price_bdt?: number;
        photos?: { thumb_url?: string }[];
      } | null;
      const seller = row.seller_id as unknown as { _id: unknown; display_name?: string } | null;

      return {
        _id: row._id,
        status: row.status,
        prompted_at: row.prompted_at,
        listing: listing
          ? {
              _id: listing._id,
              title: listing.title ?? '',
              price_bdt: listing.price_bdt ?? 0,
              thumb_url: listing.photos?.[0]?.thumb_url ?? '',
            }
          : null,
        seller: seller ? { _id: seller._id, display_name: seller.display_name ?? '' } : null,
      };
    });
  }

  public async listSellerInvoices(sellerId: string) {
    return SellerFeeInvoiceModel.find({ seller_id: sellerId }).sort({ created_at: -1 }).lean();
  }

  public async initiateCheckout(sellerId: string, invoiceId: string, provider: PaymentProvider) {
    const invoice = await SellerFeeInvoiceModel.findById(invoiceId).lean();
    if (!invoice) throw Errors.notFound('Invoice not found');
    if (String(invoice.seller_id) !== sellerId) throw Errors.forbidden();
    if (!['PENDING', 'OVERDUE'].includes(invoice.status)) {
      throw Errors.invalidStateTransition('Invoice is not payable');
    }

    return paymentGateway.createCheckoutSession(provider, {
      invoice_number: invoice.invoice_number,
      total_bdt: invoice.total_bdt,
      seller_id: sellerId,
    });
  }

  public async disputeInvoice(sellerId: string, invoiceId: string) {
    const invoice = await SellerFeeInvoiceModel.findById(invoiceId);
    if (!invoice) throw Errors.notFound('Invoice not found');
    if (String(invoice.seller_id) !== sellerId) throw Errors.forbidden();
    if (invoice.dispute.status !== 'NONE') {
      throw Errors.conflict('Invoice already has a dispute');
    }

    const now = new Date();
    invoice.dispute = {
      status: 'OPEN',
      opened_at: now,
      until: new Date(now.getTime() + 7 * 86400 * 1000),
    };
    await invoice.save();
    return invoice;
  }

  /**
   * Transaction T12: Idempotent payment webhook handler.
   */
  public async handlePaymentWebhook(input: {
    provider: PaymentProvider;
    invoiceNumber: string;
    gatewayTxId: string;
    amountBdt?: number;
    status: 'PAID' | 'FAILED';
  }) {
    if (input.status !== 'PAID') {
      return { processed: true, status: 'IGNORED_NON_PAID' };
    }

    return withTransaction(async (session) => {
      const existingTx = await SellerFeeInvoiceModel.findOne({ gateway_tx_id: input.gatewayTxId }).session(session);
      if (existingTx) {
        return { processed: true, idempotentReplay: true, invoiceId: String(existingTx._id) };
      }

      const invoice = await SellerFeeInvoiceModel.findOne({ invoice_number: input.invoiceNumber }).session(session);
      if (!invoice) throw Errors.notFound('Invoice not found');

      if (input.amountBdt !== undefined && input.amountBdt !== invoice.total_bdt) {
        throw Errors.conflict('Paid amount does not match invoice total', {
          expected: invoice.total_bdt,
          received: input.amountBdt,
        });
      }

      if (invoice.status === 'VOIDED') {
        // Seller paid an invoice that was voided (e.g. undo-sold): keep the money as credit instead of losing it.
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
        return { processed: true, credited: true, invoiceId: String(invoice._id) };
      }

      if (invoice.status === 'PAID') {
        return { processed: true, idempotentReplay: true, invoiceId: String(invoice._id) };
      }

      invoice.status = 'PAID';
      invoice.gateway_provider = input.provider;
      invoice.gateway_tx_id = input.gatewayTxId;
      invoice.paid_at = new Date();
      await invoice.save({ session });

      await AuditLogModel.create(
        [
          {
            timestamp_utc: new Date(),
            action_type: 'FEE_INVOICE_PAID',
            target_type: 'INVOICE',
            target_id: String(invoice._id),
            metadata: { provider: input.provider, gatewayTxId: input.gatewayTxId },
          },
        ],
        { session },
      );

      await OutboxEventModel.create(
        [
          {
            event_id: uuidv4(),
            event_type: 'FEE_PAYMENT_RECEIPT',
            payload: { userId: String(invoice.seller_id), invoiceId: String(invoice._id), notificationType: 'N-15' },
          },
        ],
        { session },
      );

      return { processed: true, invoiceId: String(invoice._id) };
    });
  }
}

export const billingService = new BillingService();
