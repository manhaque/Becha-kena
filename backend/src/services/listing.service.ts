import { v4 as uuidv4 } from 'uuid';
import { getAppConfig } from '../config/appConfig.js';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';
import { assertListingTransition } from '../domain/state-machines/listingStateMachine.js';
import { kmsHmacService } from '../infrastructure/kms/KmsHmacService.js';
import { imageSanitizer } from '../infrastructure/media/ImageSanitizer.js';
import { r2Storage } from '../infrastructure/storage/R2StorageAdapter.js';
import { OutboxEventModel } from '../repositories/models/audit.models.js';
import { SellerFeeInvoiceModel } from '../repositories/models/billing.models.js';
import { ChatThreadModel } from '../repositories/models/chat.models.js';
import { UserModel } from '../repositories/models/identity.models.js';
import {
  ListingImeiModel,
  ListingModel,
  ListingRevisionModel,
  LocationModel,
  PhotoHashModel,
  StolenImeiReportModel,
  type ListingCategory,
  type ListingCondition,
} from '../repositories/models/listing.models.js';
import { FraudSignalModel } from '../repositories/models/moderation.models.js';
import { withTransaction } from '../repositories/transaction.js';

export class ListingService {
  public async getLocations() {
    const redis = getRedis();
    try {
      const cached = await redis.get('locations:active:v1');
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore
    }
    const rows = await LocationModel.find({ active: true }).sort({ city: 1, area: 1 }).lean();
    try {
      await redis.set('locations:active:v1', JSON.stringify(rows), 'EX', 3600);
    } catch {
      // ignore
    }
    return rows;
  }

  public async searchListings(query: {
    q?: string;
    category?: ListingCategory;
    condition?: ListingCondition;
    city?: string;
    area?: string;
    minPrice?: number;
    maxPrice?: number;
    sort?: 'newest' | 'price_asc' | 'price_desc';
    page?: number;
    limit?: number;
  }) {
    const filter: Record<string, unknown> = {
      status: 'ACTIVE',
      expires_at: { $gt: new Date() },
    };
    if (query.category) filter.category = query.category;
    if (query.condition) filter.condition = query.condition;
    if (query.city) filter.city = query.city;
    if (query.area) filter.area = query.area;
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      filter.price_bdt = {
        ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
      };
    }
    if (query.q && query.q.trim()) {
      const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ];
    }

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const sortSpec: Record<string, 1 | -1> =
      query.sort === 'price_asc'
        ? { price_bdt: 1, published_at: -1 }
        : query.sort === 'price_desc'
          ? { price_bdt: -1, published_at: -1 }
          : { published_at: -1 };

    const [items, total] = await Promise.all([
      ListingModel.find(filter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('seller_id', 'display_name verified_first_name status verified_at')
        .lean(),
      ListingModel.countDocuments(filter),
    ]);

    return { items, page, limit, total };
  }

  public async getPublicListingById(listingId: string) {
    const listing = await ListingModel.findOne({ _id: listingId, status: 'ACTIVE', expires_at: { $gt: new Date() } })
      .populate('seller_id', 'display_name verified_first_name status verified_at')
      .lean();
    if (!listing) throw Errors.notFound('Listing not found');
    return listing;
  }

  public async getSellerListings(sellerId: string, status?: string) {
    const filter: Record<string, unknown> = { seller_id: sellerId };
    if (status) filter.status = status;
    return ListingModel.find(filter).sort({ created_at: -1 }).lean();
  }

  public async getSellerListingById(sellerId: string, listingId: string) {
    const listing = await ListingModel.findById(listingId).lean();
    if (!listing) throw Errors.notFound('Listing not found');
    if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();
    return listing;
  }

  /**
   * Transaction T1: Create & submit listing with atomic 5-slot cap, IMEI check, and photo sanitization.
   */
  public async createListing(input: {
    sellerId: string;
    category: ListingCategory;
    title: string;
    description: string;
    priceBdt: number;
    negotiable: boolean;
    condition: ListingCondition;
    specs: Record<string, unknown>;
    city: string;
    area: string;
    imei?: string;
    photoBuffers: Buffer[];
  }) {
    if (input.photoBuffers.length < 2 || input.photoBuffers.length > 6) {
      throw Errors.validation('Listings require between 2 and 6 photos');
    }

    const overdue = await SellerFeeInvoiceModel.findOne({ seller_id: input.sellerId, status: 'OVERDUE' }).lean();
    if (overdue) {
      throw Errors.forbidden('Please pay your overdue seller fee invoice before posting new listings');
    }

    let imeiHash: string | null = null;
    let imeiLast4: string | null = null;
    if (input.imei && input.imei.trim()) {
      const cleanImei = input.imei.trim();
      const hashed = await kmsHmacService.hashImei(cleanImei);
      imeiHash = hashed.hash;
      imeiLast4 = cleanImei.slice(-4);

      const stolen = await StolenImeiReportModel.findOne({ imei_hash: imeiHash, status: 'ACTIVE' }).lean();
      if (stolen) {
        await FraudSignalModel.create({
          type: 'STOLEN_IMEI_MATCH',
          subject_id: input.sellerId,
          score: 95,
          metadata: { imei_hash: imeiHash },
        });
        throw Errors.imeiBlockedStolen();
      }
    }

    const sanitizedPhotos = await Promise.all(
      input.photoBuffers.map((buf) => imageSanitizer.sanitizeListingPhoto(buf)),
    );

    const listingUuid = uuidv4();
    const uploadedPhotos = await Promise.all(
      sanitizedPhotos.map(async (img, idx) => {
        const key = `listings/${listingUuid}/${idx}_${uuidv4()}.webp`;
        const thumbKey = `listings/${listingUuid}/${idx}_${uuidv4()}_thumb.webp`;
        const [url, thumbUrl] = await Promise.all([
          r2Storage.uploadPublicObject(key, img.buffer, img.mime),
          r2Storage.uploadPublicObject(thumbKey, img.thumbBuffer, img.mime),
        ]);
        return {
          url,
          thumb_url: thumbUrl,
          r2_key: key,
          phash: img.phash,
          phash_prefix: img.phashPrefix,
        };
      }),
    );

    const cfg = await getAppConfig();

    const listing = await withTransaction(async (session) => {
      const slotGuard = await UserModel.findOneAndUpdate(
        {
          _id: input.sellerId,
          status: 'VERIFIED',
          active_slot_count: { $lt: cfg.max_active_listings },
        },
        { $inc: { active_slot_count: 1 } },
        { new: true, session },
      );

      if (!slotGuard) {
        const user = await UserModel.findById(input.sellerId).session(session).lean();
        if (user?.status === 'SUSPENDED') throw Errors.userSuspended();
        if (user?.status === 'BANNED') throw Errors.userBanned();
        if (!user || user.status !== 'VERIFIED') throw Errors.kycRequired();
        throw Errors.listingLimitReached();
      }

      const [created] = await ListingModel.create(
        [
          {
            seller_id: input.sellerId,
            category: input.category,
            title: input.title,
            description: input.description,
            price_bdt: input.priceBdt,
            negotiable: input.negotiable,
            condition: input.condition,
            specs: {
              ...input.specs,
              ...(imeiLast4 ? { imei_last4: imeiLast4 } : {}),
            },
            city: input.city,
            area: input.area,
            photos: uploadedPhotos.map(({ url, thumb_url, r2_key, phash }) => ({ url, thumb_url, r2_key, phash })),
            status: 'PENDING_CHECK',
            slot_held: true,
          },
        ],
        { session },
      );

      await ListingRevisionModel.create(
        [
          {
            listing_id: created._id,
            editor_id: input.sellerId,
            changed_fields: ['initial_create'],
            before: {},
            after: { title: created.title, price_bdt: created.price_bdt },
          },
        ],
        { session },
      );

      if (imeiHash && imeiLast4) {
        await ListingImeiModel.create(
          [
            {
              imei_hash: imeiHash,
              imei_last4: imeiLast4,
              listing_id: created._id,
              seller_id: input.sellerId,
              is_active: true,
            },
          ],
          { session },
        );
      }

      await PhotoHashModel.insertMany(
        uploadedPhotos.map((p) => ({
          phash: p.phash,
          phash_prefix: p.phash_prefix,
          listing_id: created._id,
          seller_id: input.sellerId,
        })),
        { session },
      );

      await OutboxEventModel.create(
        [
          {
            event_id: uuidv4(),
            event_type: 'LISTING_AUTO_CHECK_REQUESTED',
            payload: { listingId: String(created._id), sellerId: input.sellerId },
          },
        ],
        { session },
      );

      return created;
    });

    return listing;
  }

  public async updateListing(
    sellerId: string,
    listingId: string,
    patch: { title?: string; description?: string; price_bdt?: number; negotiable?: boolean },
  ) {
    const listing = await ListingModel.findById(listingId);
    if (!listing) throw Errors.notFound('Listing not found');
    if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();

    if (!['ACTIVE', 'REJECTED', 'PENDING_CHECK'].includes(listing.status)) {
      throw Errors.invalidStateTransition('Listing cannot be edited in its current status');
    }

    const before: Record<string, unknown> = {
      title: listing.title,
      description: listing.description,
      price_bdt: listing.price_bdt,
      negotiable: listing.negotiable,
    };

    if (patch.title !== undefined) listing.title = patch.title;
    if (patch.description !== undefined) listing.description = patch.description;
    if (patch.price_bdt !== undefined) listing.price_bdt = patch.price_bdt;
    if (patch.negotiable !== undefined) listing.negotiable = patch.negotiable;

    if (listing.has_chats) {
      listing.edited_after_chat = true;
    }

    await listing.save();

    await ListingRevisionModel.create({
      listing_id: listing._id,
      editor_id: sellerId,
      changed_fields: Object.keys(patch),
      before,
      after: patch,
    });

    return listing;
  }

  /**
   * Transaction T10: Seller deletes listing.
   */
  public async deleteListing(sellerId: string, listingId: string): Promise<void> {
    await withTransaction(async (session) => {
      const listing = await ListingModel.findById(listingId).session(session);
      if (!listing) throw Errors.notFound('Listing not found');
      if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();

      assertListingTransition(listing.status, 'DELETED_BY_SELLER');
      const wasHeld = listing.slot_held;
      listing.status = 'DELETED_BY_SELLER';
      listing.slot_held = false;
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
        { $addToSet: { lock_flags: 'LISTING_CLOSED:DELETED_BY_SELLER' } },
        { session },
      );
    });
  }

  /**
   * Transaction T11: Renew expired listing back to ACTIVE.
   */
  public async renewListing(sellerId: string, listingId: string) {
    const cfg = await getAppConfig();

    return withTransaction(async (session) => {
      const listing = await ListingModel.findById(listingId).session(session);
      if (!listing) throw Errors.notFound('Listing not found');
      if (String(listing.seller_id) !== sellerId) throw Errors.forbidden();

      assertListingTransition(listing.status, 'ACTIVE');
      if (listing.status !== 'EXPIRED') {
        throw Errors.invalidStateTransition('Only EXPIRED listings can be renewed');
      }

      const slotGuard = await UserModel.findOneAndUpdate(
        { _id: sellerId, status: 'VERIFIED', active_slot_count: { $lt: cfg.max_active_listings } },
        { $inc: { active_slot_count: 1 } },
        { new: true, session },
      );
      if (!slotGuard) throw Errors.listingLimitReached();

      const now = new Date();
      listing.status = 'ACTIVE';
      listing.slot_held = true;
      listing.published_at = now;
      listing.expires_at = new Date(now.getTime() + cfg.listing_ttl_days * 86400 * 1000);
      await listing.save({ session });

      await ListingImeiModel.updateMany({ listing_id: listing._id }, { $set: { is_active: true } }, { session });
      await ChatThreadModel.updateMany(
        { listing_id: listing._id },
        { $pull: { lock_flags: 'LISTING_CLOSED:EXPIRED' } },
        { session },
      );

      return listing;
    });
  }
}

export const listingService = new ListingService();
