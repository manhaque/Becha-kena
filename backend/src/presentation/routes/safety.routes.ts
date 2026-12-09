import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireActiveUser } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { reportAndAppealService } from '../../services/report.service.js';

export const safetyRouter = Router();

safetyRouter.post(
  '/reports',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          target_type: z.enum(['LISTING', 'USER', 'CHAT']),
          target_id: z.string().min(1),
          reason_code: z.string().min(1),
          note: z.string().max(500).optional(),
        })
        .parse(req.body);
      const result = await reportAndAppealService.submitReport({
        reporterId: req.auth!.userId!,
        targetType: body.target_type,
        targetId: body.target_id,
        reasonCode: body.reason_code,
        note: body.note,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

safetyRouter.get(
  '/appeals',
  authenticate('USER'),
  requireActiveUser({ allowSuspendedOrBanned: true }),
  async (req, res, next) => {
    try {
      const appeals = await reportAndAppealService.listMyAppeals(req.auth!.userId!);
      res.status(200).json({ appeals });
    } catch (err) {
      next(err);
    }
  },
);

safetyRouter.post(
  '/appeals',
  authenticate('USER'),
  requireActiveUser({ allowSuspendedOrBanned: true }),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          enforcement_type: z.enum(['SUSPENSION', 'PERMANENT_BAN', 'LISTING_REMOVAL', 'FEE_INVOICE']),
          enforcement_id: z.string().min(1),
          statement: z.string().min(10).max(1000),
          evidence_keys: z.array(z.string()).max(3).optional(),
        })
        .parse(req.body);
      const appeal = await reportAndAppealService.submitAppeal({
        userId: req.auth!.userId!,
        enforcementType: body.enforcement_type,
        enforcementId: body.enforcement_id,
        statement: body.statement,
        evidenceKeys: body.evidence_keys,
      });
      res.status(201).json({ appeal });
    } catch (err) {
      next(err);
    }
  },
);
