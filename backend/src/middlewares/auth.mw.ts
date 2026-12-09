import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';
import { assertCsrf } from './csrf.mw.js';

export type AuthScope = 'user' | 'kyc_verified' | 'step_up' | 'admin';
export type AdminRole = 'ADMIN_SUPPORT' | 'ADMIN_KYC_REVIEWER' | 'ADMIN_MODERATOR' | 'ADMIN_SUPER';

export interface AuthContext {
  actorType: 'USER' | 'ADMIN';
  userId?: string;
  adminId?: string;
  sessionId: string;
  deviceId?: string;
  kycStatus?: string;
  userStatus?: string;
  adminRole?: AdminRole;
  stepUpUntil?: number;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export interface SessionCacheRecord {
  actorType: 'USER' | 'ADMIN';
  actorId: string;
  deviceId?: string;
  revoked: boolean;
  expiresAt: number;
  kycStatus?: string;
  userStatus?: string;
  adminRole?: AdminRole;
  stepUpUntil?: number;
}

type SessionFallbackLoader = (sessionId: string) => Promise<SessionCacheRecord | null>;
let sessionFallbackLoader: SessionFallbackLoader | null = null;

export function registerSessionFallbackLoader(loader: SessionFallbackLoader): void {
  sessionFallbackLoader = loader;
}

type UserStateLoader = (userId: string) => Promise<{ status: string } | null>;
let userStateLoader: UserStateLoader | null = null;

/** Live user status lookup so KYC approval / suspension / ban take effect immediately (not cached for 30 days). */
export function registerUserStateLoader(loader: UserStateLoader): void {
  userStateLoader = loader;
}

export function authenticate(actor: 'USER' | 'ADMIN' = 'USER') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const bearer = req.header('authorization');
      const rawToken = bearer?.startsWith('Bearer ')
        ? bearer.slice(7).trim()
        : actor === 'ADMIN'
          ? (req.cookies?.bk_admin_session as string | undefined)
          : (req.cookies?.bk_session as string | undefined);

      if (!rawToken) {
        next(Errors.unauthorized());
        return;
      }

      const secret = actor === 'ADMIN' ? env.ADMIN_JWT_SECRET : env.JWT_ACCESS_SECRET;
      let decoded: { sub: string; sid: string; actorType: 'USER' | 'ADMIN'; role?: AdminRole };
      try {
        decoded = jwt.verify(rawToken, secret) as typeof decoded;
      } catch {
        next(Errors.unauthorized('Invalid or expired token'));
        return;
      }

      if (decoded.actorType !== actor) {
        next(Errors.forbidden('Invalid actor token'));
        return;
      }

      const redis = getRedis();
      let cachedRaw: string | null = null;
      try {
        cachedRaw = await redis.get(`sess:${decoded.sid}`);
      } catch {
        // fallback below
      }

      let sessionData: SessionCacheRecord | null = cachedRaw ? (JSON.parse(cachedRaw) as SessionCacheRecord) : null;
      if (!sessionData && sessionFallbackLoader) {
        sessionData = await sessionFallbackLoader(decoded.sid);
        if (sessionData && !sessionData.revoked) {
          const ttl = Math.max(60, Math.floor((sessionData.expiresAt - Date.now()) / 1000));
          await redis.set(`sess:${decoded.sid}`, JSON.stringify(sessionData), 'EX', ttl).catch(() => {});
        }
      }

      if (!sessionData || sessionData.revoked || sessionData.expiresAt <= Date.now()) {
        next(Errors.sessionRevoked());
        return;
      }

      if (!bearer?.startsWith('Bearer ')) {
        assertCsrf(req, decoded.sid);
      }

      let freshStatus: string | undefined;
      if (actor === 'USER') {
        const state = userStateLoader ? await userStateLoader(decoded.sub) : null;
        if (userStateLoader && (!state || state.status === 'DELETED')) {
          next(Errors.sessionRevoked());
          return;
        }
        freshStatus = state?.status ?? sessionData.userStatus;
      }

      const reqFp = req.header('x-device-fingerprint');
      if (actor === 'USER' && sessionData.deviceId && reqFp && reqFp !== sessionData.deviceId) {
        next(Errors.unauthorized('Device fingerprint mismatch'));
        return;
      }

      req.auth = {
        actorType: actor,
        userId: actor === 'USER' ? decoded.sub : undefined,
        adminId: actor === 'ADMIN' ? decoded.sub : undefined,
        sessionId: decoded.sid,
        deviceId: sessionData.deviceId,
        kycStatus: freshStatus === 'VERIFIED' ? 'VERIFIED' : freshStatus,
        userStatus: freshStatus,
        adminRole: sessionData.adminRole ?? decoded.role,
        stepUpUntil: sessionData.stepUpUntil,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireActiveUser(options?: { allowSuspendedOrBanned?: boolean }) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || req.auth.actorType !== 'USER') {
      next(Errors.unauthorized());
      return;
    }

    if (!options?.allowSuspendedOrBanned) {
      if (req.auth.userStatus === 'BANNED') {
        next(Errors.userBanned());
        return;
      }
      if (req.auth.userStatus === 'SUSPENDED') {
        next(Errors.userSuspended());
        return;
      }
    }
    next();
  };
}

export function requireKycVerified(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.actorType !== 'USER') {
    next(Errors.unauthorized());
    return;
  }
  if (req.auth.kycStatus !== 'VERIFIED') {
    next(Errors.kycRequired());
    return;
  }
  next();
}

export function requireStepUp(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.actorType !== 'USER') {
    next(Errors.unauthorized());
    return;
  }
  if (!req.auth.stepUpUntil || req.auth.stepUpUntil <= Date.now()) {
    next(Errors.stepUpRequired());
    return;
  }
  next();
}
