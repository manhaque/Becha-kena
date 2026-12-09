import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';

export interface RateLimitOptions {
  keyPrefix: string;
  max: number;
  windowSeconds: number;
  keyGenerator?: (req: Request) => string;
}

export function rateLimit(opts: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const redis = getRedis();
      const identity = opts.keyGenerator ? opts.keyGenerator(req) : req.ip || 'unknown';
      const key = `rl:${opts.keyPrefix}:${identity}`;

      const current = await redis.incr(key);
      if (current === 1) {
        await redis.expire(key, opts.windowSeconds);
      }
      const ttl = await redis.ttl(key);
      const remaining = Math.max(0, opts.max - current);

      res.setHeader('X-RateLimit-Limit', String(opts.max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.max(0, ttl)));

      if (current > opts.max) {
        const retryAfter = Math.max(1, ttl);
        res.setHeader('Retry-After', String(retryAfter));
        next(Errors.rateLimitExceeded('Rate limit exceeded', { retryAfterSeconds: retryAfter }));
        return;
      }

      next();
    } catch {
      // Fail open if Redis rate limiter is briefly unreachable
      next();
    }
  };
}

export const RateLimitPresets = {
  otpPhone: rateLimit({
    keyPrefix: 'otp:phone',
    max: 3,
    windowSeconds: 900,
    keyGenerator: (req) => String((req.body as { phone?: string })?.phone ?? req.ip ?? 'unknown'),
  }),
  otpIp: rateLimit({
    keyPrefix: 'otp:ip',
    max: 10,
    windowSeconds: 3600,
  }),
  chatMessage: rateLimit({
    keyPrefix: 'chat:msg',
    max: 30,
    windowSeconds: 60,
    keyGenerator: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
  }),
  listingCreate: rateLimit({
    keyPrefix: 'listing:create',
    max: 5,
    windowSeconds: 86400,
    keyGenerator: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
  }),
  search: rateLimit({
    keyPrefix: 'search',
    max: 60,
    windowSeconds: 60,
  }),
  adminLogin: rateLimit({
    keyPrefix: 'admin:login',
    max: 5,
    windowSeconds: 900,
  }),
};
