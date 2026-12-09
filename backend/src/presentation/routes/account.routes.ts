import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireActiveUser, requireStepUp } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { accountService } from '../../services/account.service.js';

export const accountRouter = Router();

accountRouter.get('/me', authenticate('USER'), requireActiveUser({ allowSuspendedOrBanned: true }), async (req, res, next) => {
  try {
    const me = await accountService.getMe(req.auth!.userId!);
    res.status(200).json({ user: me });
  } catch (err) {
    next(err);
  }
});

accountRouter.patch('/me', authenticate('USER'), requireActiveUser(), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z
      .object({
        display_name: z.string().min(3).max(30).optional(),
        default_city: z.string().min(1).max(60).optional(),
        default_area: z.string().min(1).max(60).optional(),
      })
      .parse(req.body);
    const updated = await accountService.updateMe(req.auth!.userId!, body);
    res.status(200).json({ user: updated });
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/devices', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const body = z
      .object({
        fingerprint_hash: z.string().min(1),
        platform: z.enum(['WEB', 'ANDROID', 'IOS']),
        fcm_token: z.string().optional(),
      })
      .parse(req.body);
    const device = await accountService.registerDevice(req.auth!.userId!, body);
    res.status(200).json({ device });
  } catch (err) {
    next(err);
  }
});

accountRouter.delete('/devices/:deviceId', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    await accountService.removeDevice(req.auth!.userId!, String(req.params.deviceId));
    res.status(200).json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

accountRouter.get('/consents', authenticate('USER'), requireActiveUser({ allowSuspendedOrBanned: true }), async (req, res, next) => {
  try {
    const consents = await accountService.getConsents(req.auth!.userId!);
    res.status(200).json({ consents });
  } catch (err) {
    next(err);
  }
});

accountRouter.get('/blocks', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const blocks = await accountService.listBlocks(req.auth!.userId!);
    res.status(200).json({ blocks });
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/blocks', authenticate('USER'), requireActiveUser(), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const { blocked_user_id } = z.object({ blocked_user_id: z.string().min(1) }).parse(req.body);
    await accountService.blockUser(req.auth!.userId!, blocked_user_id);
    res.status(201).json({ blocked: true });
  } catch (err) {
    next(err);
  }
});

accountRouter.delete('/blocks/:blockedUserId', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    await accountService.unblockUser(req.auth!.userId!, String(req.params.blockedUserId));
    res.status(200).json({ unblocked: true });
  } catch (err) {
    next(err);
  }
});

accountRouter.delete(
  '/me',
  authenticate('USER'),
  requireActiveUser({ allowSuspendedOrBanned: true }),
  requireStepUp,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      await accountService.deleteAccount(req.auth!.userId!);
      res.clearCookie('bk_session');
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  },
);
