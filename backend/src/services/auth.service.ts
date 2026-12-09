import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';
import { smsService } from '../infrastructure/sms/SmsService.js';
import type { SessionCacheRecord } from '../middlewares/auth.mw.js';
import {
  ConsentModel,
  DeviceModel,
  SessionModel,
  UserModel,
  type IUser,
} from '../repositories/models/identity.models.js';
import { withTransaction } from '../repositories/transaction.js';

export type OtpPurpose = 'LOGIN' | 'STEP_UP' | 'PHONE_CHANGE';

interface OtpCacheEntry {
  hash: string;
  attempts: number;
  purpose: OtpPurpose;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ sub: userId, sid: sessionId, actorType: 'USER' }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

function signRefreshToken(userId: string, sessionId: string, familyId: string): string {
  return jwt.sign({ sub: userId, sid: sessionId, fid: familyId, actorType: 'USER' }, env.JWT_REFRESH_SECRET, {
    expiresIn: '30d',
    jwtid: uuidv4(),
  });
}

export async function loadSessionFallback(sessionId: string): Promise<SessionCacheRecord | null> {
  const sess = await SessionModel.findById(sessionId).lean();
  if (!sess) return null;
  if (sess.actor_type === 'ADMIN') {
    return {
      actorType: 'ADMIN',
      actorId: String(sess.user_id),
      revoked: Boolean(sess.revoked_at),
      expiresAt: sess.expires_at.getTime(),
    };
  }
  const user = await UserModel.findById(sess.user_id).lean();
  return {
    actorType: 'USER',
    actorId: String(sess.user_id),
    deviceId: sess.device_id ?? undefined,
    revoked: Boolean(sess.revoked_at) || !user || user.status === 'DELETED',
    expiresAt: sess.expires_at.getTime(),
    kycStatus: user?.status === 'VERIFIED' ? 'VERIFIED' : user?.status,
    userStatus: user?.status,
    stepUpUntil: sess.step_up_until ? sess.step_up_until.getTime() : undefined,
  };
}

export class AuthService {
  public async requestOtp(phone: string, purpose: OtpPurpose): Promise<{ sent: true; expiresInSeconds: number }> {
    const existing = await UserModel.findOne({ phone_number: phone, phone_active: true }).lean();
    if (existing?.status === 'BANNED') {
      throw Errors.userBanned();
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const entry: OtpCacheEntry = {
      hash: hashToken(`${phone}:${purpose}:${code}`),
      attempts: 0,
      purpose,
    };

    const redis = getRedis();
    await redis.set(`otp:${purpose}:${phone}`, JSON.stringify(entry), 'EX', 300);

    await smsService.sendOtpSync(phone, code, purpose);
    return { sent: true, expiresInSeconds: 300 };
  }

  private async verifyOtpCode(phone: string, purpose: OtpPurpose, code: string, consume = true): Promise<void> {
    const redis = getRedis();
    const key = `otp:${purpose}:${phone}`;
    const raw = await redis.get(key);
    if (!raw) {
      throw Errors.otpExpired();
    }

    const entry = JSON.parse(raw) as OtpCacheEntry;
    const expected = hashToken(`${phone}:${purpose}:${code}`);
    const a = Buffer.from(entry.hash);
    const b = Buffer.from(expected);
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!match) {
      entry.attempts += 1;
      if (entry.attempts >= 5) {
        await redis.del(key);
        throw Errors.invalidOtp('Too many failed OTP attempts; please request a new code');
      }
      const ttl = Math.max(1, await redis.ttl(key));
      await redis.set(key, JSON.stringify(entry), 'EX', ttl);
      throw Errors.invalidOtp('Invalid OTP code', { remainingAttempts: 5 - entry.attempts });
    }

    if (consume) await redis.del(key);
  }

  public async verifyOtpAndLogin(input: {
    phone: string;
    otp: string;
    deviceFingerprint: string;
    platform: 'WEB' | 'ANDROID' | 'IOS';
    displayName?: string;
    ipAddress?: string;
    consents?: { docType: 'TERMS' | 'PRIVACY' | 'KYC_BIOMETRIC'; version: string }[];
  }): Promise<{
    needsConsent?: boolean;
    accessToken?: string;
    refreshToken?: string;
    sessionId?: string;
    user?: Partial<IUser>;
  }> {
    // Do not burn the OTP when we still need the user's consent (otherwise they must request a new SMS)
    const existingUser = await UserModel.findOne({ phone_number: input.phone, phone_active: true })
      .select('_id')
      .lean();
    const needsConsent = !existingUser && (!input.consents || input.consents.length < 2);
    await this.verifyOtpCode(input.phone, 'LOGIN', input.otp, !needsConsent);
    if (needsConsent) return { needsConsent: true };

    let user = await UserModel.findOne({ phone_number: input.phone, phone_active: true });
    if (!user) {
      if (!input.consents || input.consents.length < 2) {
        return { needsConsent: true };
      }
      const created = await withTransaction(async (session) => {
        const [u] = await UserModel.create(
          [
            {
              phone_number: input.phone,
              phone_active: true,
              display_name: input.displayName?.trim() || `User_${input.phone.slice(-4)}`,
              role: 'USER',
              status: 'UNVERIFIED',
              active_slot_count: 0,
              last_login_at: new Date(),
              last_active_at: new Date(),
            },
          ],
          { session },
        );

        await ConsentModel.insertMany(
          input.consents!.map((c) => ({
            user_id: u._id,
            doc_type: c.docType,
            version: c.version,
            accepted_at_utc: new Date(),
            ip_address: input.ipAddress ?? null,
            device_id: input.deviceFingerprint,
          })),
          { session },
        );
        return u;
      });
      user = created;
    } else {
      if (user.status === 'BANNED') {
        throw Errors.userBanned();
      }
      user.last_login_at = new Date();
      user.last_active_at = new Date();
      await user.save();
    }

    await DeviceModel.updateOne(
      { user_id: user._id, fingerprint_hash: input.deviceFingerprint },
      {
        $set: { platform: input.platform, last_seen_at: new Date() },
        $setOnInsert: { first_seen_at: new Date(), trusted: false },
      },
      { upsert: true },
    );

    const familyId = uuidv4();
    const expiresAt = new Date(Date.now() + 30 * 86400 * 1000);
    const provisionalRefresh = uuidv4();

    const sess = await SessionModel.create({
      user_id: user._id,
      actor_type: 'USER',
      refresh_hash: hashToken(provisionalRefresh),
      family_id: familyId,
      device_id: input.deviceFingerprint,
      scope: user.status === 'SUSPENDED' ? 'SUSPENDED_READONLY' : 'FULL',
      expires_at: expiresAt,
      last_used_at: new Date(),
    });

    const sessionId = String(sess._id);
    const refreshToken = signRefreshToken(String(user._id), sessionId, familyId);
    sess.refresh_hash = hashToken(refreshToken);
    await sess.save();

    const accessToken = signAccessToken(String(user._id), sessionId);

    const cacheRecord: SessionCacheRecord = {
      actorType: 'USER',
      actorId: String(user._id),
      deviceId: input.deviceFingerprint,
      revoked: false,
      expiresAt: expiresAt.getTime(),
      kycStatus: user.status === 'VERIFIED' ? 'VERIFIED' : user.status,
      userStatus: user.status,
    };
    await getRedis()
      .set(`sess:${sessionId}`, JSON.stringify(cacheRecord), 'EX', 30 * 86400)
      .catch(() => {});

    return {
      accessToken,
      refreshToken,
      sessionId,
      user: {
        _id: user._id,
        display_name: user.display_name,
        verified_first_name: user.verified_first_name,
        status: user.status,
        active_slot_count: user.active_slot_count,
      },
    };
  }

  public async refreshSession(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    let decoded: { sub: string; sid: string; fid: string; actorType: string };
    try {
      decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as typeof decoded;
    } catch {
      throw Errors.unauthorized('Invalid refresh token');
    }

    const sess = await SessionModel.findById(decoded.sid);
    if (!sess || sess.revoked_at || sess.expires_at.getTime() <= Date.now()) {
      throw Errors.sessionRevoked();
    }

    const presentedHash = hashToken(refreshToken);
    if (sess.refresh_hash !== presentedHash) {
      // Refresh token reuse detected -> revoke entire family
      const familySessions = await SessionModel.find({ family_id: sess.family_id, revoked_at: null }).lean();
      await SessionModel.updateMany(
        { family_id: sess.family_id, revoked_at: null },
        { $set: { revoked_at: new Date(), revoke_reason: 'TOKEN_REUSE_DETECTED' } },
      );
      const redis = getRedis();
      await Promise.all(familySessions.map((s) => redis.del(`sess:${String(s._id)}`).catch(() => {})));
      throw Errors.sessionRevoked('Refresh token reuse detected');
    }

    const newRefresh = signRefreshToken(decoded.sub, decoded.sid, decoded.fid);
    sess.refresh_hash = hashToken(newRefresh);
    sess.last_used_at = new Date();
    await sess.save();

    const accessToken = signAccessToken(decoded.sub, decoded.sid);
    return { accessToken, refreshToken: newRefresh };
  }

  public async logout(sessionId: string): Promise<void> {
    await SessionModel.updateOne(
      { _id: sessionId, revoked_at: null },
      { $set: { revoked_at: new Date(), revoke_reason: 'USER_LOGOUT' } },
    );
    await getRedis().del(`sess:${sessionId}`).catch(() => {});
  }

  public async logoutAll(userId: string): Promise<void> {
    const active = await SessionModel.find({ user_id: userId, revoked_at: null }).lean();
    await SessionModel.updateMany(
      { user_id: userId, revoked_at: null },
      { $set: { revoked_at: new Date(), revoke_reason: 'LOGOUT_ALL' } },
    );
    const redis = getRedis();
    await Promise.all(active.map((s) => redis.del(`sess:${String(s._id)}`).catch(() => {})));
  }

  public async listSessions(userId: string) {
    return SessionModel.find({ user_id: userId, revoked_at: null, expires_at: { $gt: new Date() } })
      .select('_id device_id scope last_used_at created_at expires_at')
      .sort({ last_used_at: -1 })
      .lean();
  }

  public async revokeSession(userId: string, sessionId: string): Promise<void> {
    const res = await SessionModel.updateOne(
      { _id: sessionId, user_id: userId, revoked_at: null },
      { $set: { revoked_at: new Date(), revoke_reason: 'USER_REVOKED' } },
    );
    if (res.matchedCount === 0) throw Errors.notFound('Session not found');
    await getRedis().del(`sess:${sessionId}`).catch(() => {});
  }

  public async verifyStepUp(userId: string, sessionId: string, otp: string): Promise<{ stepUpUntil: number }> {
    const user = await UserModel.findById(userId).lean();
    if (!user) throw Errors.notFound('User not found');
    await this.verifyOtpCode(user.phone_number, 'STEP_UP', otp);

    const stepUpUntil = Date.now() + 15 * 60 * 1000;
    await SessionModel.updateOne({ _id: sessionId }, { $set: { step_up_until: new Date(stepUpUntil) } });

    const redis = getRedis();
    const raw = await redis.get(`sess:${sessionId}`);
    if (raw) {
      const rec = JSON.parse(raw) as SessionCacheRecord;
      rec.stepUpUntil = stepUpUntil;
      const ttl = Math.max(60, Math.floor((rec.expiresAt - Date.now()) / 1000));
      await redis.set(`sess:${sessionId}`, JSON.stringify(rec), 'EX', ttl).catch(() => {});
    }
    return { stepUpUntil };
  }
}

export const authService = new AuthService();
