import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { authenticate, requireActiveUser, requireKycVerified } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { RateLimitPresets } from '../../middlewares/rateLimit.mw.js';
import { billingService } from '../../services/billing.service.js';
import { listingService } from '../../services/listing.service.js';

export const listingsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

listingsRouter.get('/locations', async (_req, res, next) => {
  try {
    const locations = await listingService.getLocations();
    res.status(200).json({ locations });
  } catch (err) {
    next(err);
  }
});

listingsRouter.get('/', RateLimitPresets.search, async (req, res, next) => {
  try {
    const q = z
      .object({
        q: z.string().optional(),
        category: z.enum(['SMARTPHONES', 'LAPTOPS', 'ELECTRONICS']).optional(),
        condition: z.enum(['BRAND_NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).optional(),
        city: z.string().optional(),
        area: z.string().optional(),
        minPrice: z.coerce.number().int().nonnegative().optional(),
        maxPrice: z.coerce.number().int().nonnegative().optional(),
        sort: z.enum(['newest', 'price_asc', 'price_desc']).optional(),
        page: z.coerce.number().int().positive().optional(),
        limit: z.coerce.number().int().positive().max(50).optional(),
      })
      .parse(req.query);

    const result = await listingService.searchListings(q);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

listingsRouter.get('/mine', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const listings = await listingService.getSellerListings(req.auth!.userId!, status);
    res.status(200).json({ listings });
  } catch (err) {
    next(err);
  }
});

listingsRouter.get('/mine/:listingId', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const listing = await listingService.getSellerListingById(req.auth!.userId!, String(req.params.listingId));
    res.status(200).json({ listing });
  } catch (err) {
    next(err);
  }
});

listingsRouter.get('/:listingId', async (req, res, next) => {
  try {
    const listing = await listingService.getPublicListingById(String(req.params.listingId));
    res.status(200).json({ listing });
  } catch (err) {
    next(err);
  }
});

const createListingSchema = z.object({
  category: z.enum(['SMARTPHONES', 'LAPTOPS', 'ELECTRONICS']),
  title: z.string().min(10).max(80),
  description: z.string().min(20).max(1500),
  price_bdt: z.coerce.number().int().min(100).max(5_000_000),
  negotiable: z
    .union([z.boolean(), z.string().transform((v) => v === 'true')])
    .default(true),
  condition: z.enum(['BRAND_NEW', 'LIKE_NEW', 'GOOD', 'FAIR']),
  city: z.string().min(1),
  area: z.string().min(1),
  imei: z.string().optional(),
  specs: z
    .union([z.string(), z.record(z.unknown())])
    .transform((v, ctx) => {
      if (typeof v !== 'string') return v;
      try {
        return JSON.parse(v) as Record<string, unknown>;
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'specs must be valid JSON' });
        return z.NEVER;
      }
    })
    .default({}),
});

listingsRouter.post(
  '/',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  RateLimitPresets.listingCreate,
  requireIdempotencyKey(),
  upload.array('photos', 6),
  async (req, res, next) => {
    try {
      const body = createListingSchema.parse(req.body);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const listing = await listingService.createListing({
        sellerId: req.auth!.userId!,
        category: body.category,
        title: body.title,
        description: body.description,
        priceBdt: body.price_bdt,
        negotiable: body.negotiable,
        condition: body.condition,
        specs: body.specs,
        city: body.city,
        area: body.area,
        imei: body.imei,
        photoBuffers: files.map((f) => f.buffer),
      });
      res.status(201).json({ listing });
    } catch (err) {
      next(err);
    }
  },
);

listingsRouter.patch(
  '/:listingId',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const patch = z
        .object({
          title: z.string().min(10).max(80).optional(),
          description: z.string().min(20).max(1500).optional(),
          price_bdt: z.number().int().min(100).max(5_000_000).optional(),
          negotiable: z.boolean().optional(),
        })
        .parse(req.body);
      const listing = await listingService.updateListing(req.auth!.userId!, String(req.params.listingId), patch);
      res.status(200).json({ listing });
    } catch (err) {
      next(err);
    }
  },
);

listingsRouter.delete(
  '/:listingId',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      await listingService.deleteListing(req.auth!.userId!, String(req.params.listingId));
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  },
);

listingsRouter.post(
  '/:listingId/renew',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const listing = await listingService.renewListing(req.auth!.userId!, String(req.params.listingId));
      res.status(200).json({ listing });
    } catch (err) {
      next(err);
    }
  },
);

listingsRouter.post(
  '/:listingId/mark-sold',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const { buyer_id } = z.object({ buyer_id: z.string().optional() }).parse(req.body ?? {});
      const result = await billingService.markSold(req.auth!.userId!, String(req.params.listingId), buyer_id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

listingsRouter.post(
  '/:listingId/undo-sold',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const listing = await billingService.undoSold(req.auth!.userId!, String(req.params.listingId));
      res.status(200).json({ listing });
    } catch (err) {
      next(err);
    }
  },
);
