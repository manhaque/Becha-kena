import { Router } from 'express';
import { z } from 'zod';
import { Errors } from '../../domain/errors/AppError.js';
import { authenticate } from '../../middlewares/auth.mw.js';
import { generateCsrfToken } from '../../middlewares/csrf.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { RateLimitPresets } from '../../middlewares/rateLimit.mw.js';
import { authService } from '../../services/auth.service.js';

export const authRouter = Router();

const bdPhoneSchema = z.string().regex(/^\+8801[3-9]\d{8}$/, 'Invalid Bangladesh phone number');

const otpRequestSchema = z.object({
  phone: bdPhoneSchema,
  purpose: z.enum(['LOGIN', 'STEP_UP', 'PHONE_CHANGE']).default('LOGIN'),
});

const otpVerifySchema = z.object({
  phone: bdPhoneSchema,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  platform: z.enum(['WEB', 'ANDROID', 'IOS']).default('WEB'),
  displayName: z.string().min(3).max(30).optional(),
  consents: z
    .array(
      z.object({
        docType: z.enum(['TERMS', 'PRIVACY', 'KYC_BIOMETRIC']),
        version: z.string().min(1),
      }),
    )
    .optional(),
});

authRouter.post(
  '/otp/request',
  RateLimitPresets.otpIp,
  RateLimitPresets.otpPhone,
  async (req, res, next) => {
    try {
      const body = otpRequestSchema.parse(req.body);
      const result = await authService.requestOtp(body.phone, body.purpose);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/otp/verify', requireIdempotencyKey(false), async (req, res, next) => {
  try {
    const body = otpVerifySchema.parse(req.body);
    const fingerprint = req.header('x-device-fingerprint') ?? 'unknown-device';
    const result = await authService.verifyOtpAndLogin({
      phone: body.phone,
      otp: body.otp,
      deviceFingerprint: fingerprint,
      platform: body.platform,
      displayName: body.displayName,
      ipAddress: req.ip,
      consents: body.consents,
    });

    if (result.needsConsent) {
      res.status(200).json({ needsConsent: true });
      return;
    }

    if (result.accessToken && result.sessionId) {
      res.cookie('bk_session', result.accessToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 15 * 60 * 1000,
      });
      res.setHeader('X-CSRF-Token', generateCsrfToken(result.sessionId));
      if (result.refreshToken) {
        res.cookie('bk_refresh', result.refreshToken, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/api/v1/auth',
          maxAge: 30 * 24 * 3600 * 1000,
        });
      }
    }

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/csrf', authenticate('USER'), (req, res) => {
  res.status(200).json({ csrfToken: generateCsrfToken(req.auth!.sessionId) });
});

authRouter.post('/token/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z
      .object({ refreshToken: z.string().min(1).optional() })
      .parse(req.body ?? {});
    const presented = refreshToken ?? (req.cookies?.bk_refresh as string | undefined);
    if (!presented) throw Errors.unauthorized('Refresh token required');
    const tokens = await authService.refreshSession(presented);
    res.cookie('bk_session', tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('bk_refresh', tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
      maxAge: 30 * 24 * 3600 * 1000,
    });
    res.status(200).json(tokens);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate('USER'), async (req, res, next) => {
  try {
    await authService.logout(req.auth!.sessionId);
    res.clearCookie('bk_session');
    res.clearCookie('bk_refresh', { path: '/api/v1/auth' });
    res.status(200).json({ loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout-all', authenticate('USER'), async (req, res, next) => {
  try {
    await authService.logoutAll(req.auth!.userId!);
    res.clearCookie('bk_session');
    res.status(200).json({ loggedOutAll: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/sessions', authenticate('USER'), async (req, res, next) => {
  try {
    const sessions = await authService.listSessions(req.auth!.userId!);
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/sessions/:sessionId', authenticate('USER'), async (req, res, next) => {
  try {
    await authService.revokeSession(req.auth!.userId!, String(req.params.sessionId));
    res.status(200).json({ revoked: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/step-up/verify', authenticate('USER'), async (req, res, next) => {
  try {
    const { otp } = z.object({ otp: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const result = await authService.verifyStepUp(req.auth!.userId!, req.auth!.sessionId, otp);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
