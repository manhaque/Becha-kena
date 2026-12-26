import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireActiveUser } from '../../middlewares/auth.mw.js';
import { notificationService } from '../../services/notification.service.js';

export const notificationRouter = Router();

notificationRouter.get(
  '/',
  authenticate('USER'),
  requireActiveUser({ allowSuspendedOrBanned: true }),
  async (req, res, next) => {
    try {
      const q = z
        .object({
          limit: z.coerce.number().int().positive().max(50).optional(),
          before: z.string().optional(),
        })
        .parse(req.query);
      const result = await notificationService.listNotifications(req.auth!.userId!, q);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

notificationRouter.post(
  '/read',
  authenticate('USER'),
  requireActiveUser({ allowSuspendedOrBanned: true }),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          ids: z.array(z.string().min(1)).optional(),
        })
        .parse(req.body ?? {});
      const result = await notificationService.markRead(req.auth!.userId!, body.ids);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);
