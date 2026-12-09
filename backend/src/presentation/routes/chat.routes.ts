import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireActiveUser, requireKycVerified } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { RateLimitPresets } from '../../middlewares/rateLimit.mw.js';
import { chatService } from '../../services/chat.service.js';

export const chatRouter = Router();

chatRouter.post(
  '/listings/:listingId/threads',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const result = await chatService.getOrCreateThread(req.auth!.userId!, String(req.params.listingId));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

chatRouter.get('/chats', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const threads = await chatService.listThreads(req.auth!.userId!);
    res.status(200).json({ threads });
  } catch (err) {
    next(err);
  }
});

chatRouter.get('/chats/:threadId/messages', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const q = z
      .object({
        afterSeq: z.coerce.number().int().nonnegative().optional(),
        beforeSeq: z.coerce.number().int().positive().optional(),
        limit: z.coerce.number().int().positive().max(100).optional(),
      })
      .parse(req.query);
    const result = await chatService.getMessages(req.auth!.userId!, String(req.params.threadId), q);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

chatRouter.post(
  '/chats/:threadId/messages',
  authenticate('USER'),
  requireActiveUser(),
  requireKycVerified,
  RateLimitPresets.chatMessage,
  async (req, res, next) => {
    try {
      const body = z
        .object({
          body: z.string().min(1).max(1000),
          client_msg_id: z.string().min(1),
        })
        .parse(req.body);
      const result = await chatService.sendMessage(
        req.auth!.userId!,
        String(req.params.threadId),
        body.body,
        body.client_msg_id,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

chatRouter.post('/chats/:threadId/read', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    await chatService.markRead(req.auth!.userId!, String(req.params.threadId));
    res.status(200).json({ read: true });
  } catch (err) {
    next(err);
  }
});
