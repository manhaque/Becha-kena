import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { registerAppConfigLoader, type AppConfigData, DEFAULT_APP_CONFIG } from './config/appConfig.js';
import { pingDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pingRedis } from './config/redis.js';
import { Errors } from './domain/errors/AppError.js';
import { registerSessionFallbackLoader, registerUserStateLoader } from './middlewares/auth.mw.js';
import { errorMiddleware } from './middlewares/error.mw.js';
import { requestIdMiddleware } from './middlewares/requestId.mw.js';
import { versionMiddleware } from './middlewares/version.mw.js';
import { accountRouter } from './presentation/routes/account.routes.js';
import { adminRouter } from './presentation/routes/admin.routes.js';
import { authRouter } from './presentation/routes/auth.routes.js';
import { billingRouter } from './presentation/routes/billing.routes.js';
import { chatRouter } from './presentation/routes/chat.routes.js';
import { kycRouter } from './presentation/routes/kyc.routes.js';
import { listingsRouter } from './presentation/routes/listings.routes.js';
import { notificationRouter } from './presentation/routes/notification.routes.js';
import { safetyRouter } from './presentation/routes/safety.routes.js';
import { AppConfigModel, UserModel } from './repositories/models/identity.models.js';
import { accountService } from './services/account.service.js';
import { listingService } from './services/listing.service.js';
import { loadSessionFallback } from './services/auth.service.js';

export function createApp(): express.Express {
  const app = express();

  registerSessionFallbackLoader(loadSessionFallback);
  registerUserStateLoader(async (userId) => UserModel.findById(userId).select('status').lean());
  registerAppConfigLoader(async () => {
    const docs = await AppConfigModel.find().lean();
    if (docs.length === 0) return null;
    const map = new Map(docs.map((d) => [d.key, d.value]));
    return {
      ...DEFAULT_APP_CONFIG,
      flat_fee_bdt: Number(map.get('flat_fee_bdt') ?? DEFAULT_APP_CONFIG.flat_fee_bdt),
      vat_percent: Number(map.get('vat_percent') ?? DEFAULT_APP_CONFIG.vat_percent),
      listing_ttl_days: Number(map.get('listing_ttl_days') ?? DEFAULT_APP_CONFIG.listing_ttl_days),
      max_active_listings: Number(map.get('max_active_slots') ?? DEFAULT_APP_CONFIG.max_active_listings),
      min_supported_app_version: String(
        map.get('min_supported_app_version') ?? DEFAULT_APP_CONFIG.min_supported_app_version,
      ),
      deprecated_versions: (map.get('deprecated_versions') as string[]) ?? [],
    } satisfies AppConfigData;
  });

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: [env.WEB_ORIGIN, env.ADMIN_ORIGIN],
      credentials: true,
      exposedHeaders: ['X-CSRF-Token', 'X-Request-Id', 'X-API-Version', 'Retry-After', 'Deprecation', 'Sunset'],
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '2mb',
      // keep raw bytes so payment webhook signatures can be verified exactly
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(requestIdMiddleware);
  app.use(pinoHttp({ logger }));
  app.use(versionMiddleware);

  app.get(['/health', '/api/v1/health'], (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'becha-kena-api' });
  });

  app.get(['/ready', '/api/v1/ready'], async (_req, res) => {
    const [dbOk, redisOk] = await Promise.all([pingDatabase(), pingRedis()]);
    if (!dbOk || !redisOk) {
      res.status(503).json({ status: 'not_ready', db: dbOk, redis: redisOk });
      return;
    }
    res.status(200).json({ status: 'ready', db: true, redis: true });
  });

  app.get('/api/v1', (_req, res) => {
    res.status(200).json({ service: 'becha-kena-api', version: 'v1', status: 'ok' });
  });

  app.get('/api/v1/locations', async (_req, res, next) => {
    try {
      res.status(200).json({ locations: await listingService.getLocations() });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/users/:userId/public', async (req, res, next) => {
    try {
      const profile = await accountService.getPublicProfile(String(req.params.userId));
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/account', accountRouter);
  app.use('/api/v1/kyc', kycRouter);
  app.use('/api/v1/listings', listingsRouter);
  app.use('/api/v1/notifications', notificationRouter);
  app.use('/api/v1', billingRouter);
  app.use('/api/v1', chatRouter);
  app.use('/api/v1', safetyRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use((req, _res, next) => {
    next(Errors.notFound(`Route ${req.method} ${req.originalUrl} not found`));
  });

  app.use(errorMiddleware);

  return app;
}
