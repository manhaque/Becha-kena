import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';

interface CachedResponse {
  hash: string;
  statusCode: number;
  body: unknown;
}

function hashPayload(body: unknown): string {
  const serialized = JSON.stringify(body ?? {});
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

export function requireIdempotencyKey(required = true) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = req.header('idempotency-key');
    if (!key) {
      if (required) {
        next(Errors.validation('Idempotency-Key header is required'));
        return;
      }
      next();
      return;
    }

    const actor = req.auth?.userId ?? req.auth?.adminId ?? req.ip ?? 'anon';
    const redisKey = `idem:${req.method}:${req.baseUrl}${req.path}:${actor}:${key}`;
    const payloadHash = hashPayload(req.body);

    try {
      const redis = getRedis();
      const existingRaw = await redis.get(redisKey);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as CachedResponse;
        if (existing.hash !== payloadHash) {
          next(Errors.idempotencyConflict());
          return;
        }
        res.setHeader('X-Idempotent-Replay', 'true');
        res.status(existing.statusCode).json(existing.body);
        return;
      }

      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 500) {
          const entry: CachedResponse = {
            hash: payloadHash,
            statusCode: res.statusCode,
            body,
          };
          void redis.set(redisKey, JSON.stringify(entry), 'EX', 86400).catch(() => {});
        }
        return origJson(body);
      }) as Response['json'];

      next();
    } catch {
      next();
    }
  };
}
