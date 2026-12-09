import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { Errors } from '../../domain/errors/AppError.js';
import { authenticate, requireActiveUser } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { kycService } from '../../services/kyc.service.js';

export const kycRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const kycBodySchema = z.object({
  nid_number: z.string().min(10).max(17),
  submission_type: z.enum(['NEW', 'RESUBMIT', 'STEP_UP', 'MIGRATION', 'DISPUTE']).default('NEW'),
  typed_full_name: z.string().min(2).max(100),
  typed_dob: z.string().min(4).max(30),
  challenge_code: z.string().length(4).default('1234'),
});

kycRouter.post(
  '/submissions',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  upload.fields([
    { name: 'front', maxCount: 1 },
    { name: 'back', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const body = kycBodySchema.parse(req.body);
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const front = files?.front?.[0];
      const back = files?.back?.[0];
      const video = files?.video?.[0];
      if (!front || !back || !video) {
        throw Errors.validation('front, back, and video files are required');
      }

      const result = await kycService.submitKyc({
        userId: req.auth!.userId!,
        nidNumber: body.nid_number,
        submissionType: body.submission_type,
        typedFullName: body.typed_full_name,
        typedDob: body.typed_dob,
        challengeCode: body.challenge_code,
        frontBuffer: front.buffer,
        backBuffer: back.buffer,
        selfieOrVideoBuffer: video.buffer,
        deviceId: req.auth!.deviceId,
        ipAddress: req.ip,
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

kycRouter.get('/submissions/latest', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const submission = await kycService.getLatestSubmission(req.auth!.userId!);
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
});

kycRouter.post(
  '/disputes',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  upload.array('evidence', 3),
  async (req, res, next) => {
    try {
      const { nid_number } = z.object({ nid_number: z.string().min(10).max(17) }).parse(req.body);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const result = await kycService.submitDispute({
        userId: req.auth!.userId!,
        nidNumber: nid_number,
        evidenceBuffers: files.map((f) => f.buffer),
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

kycRouter.get('/disputes/latest', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const dispute = await kycService.getLatestDispute(req.auth!.userId!);
    res.status(200).json({ dispute });
  } catch (err) {
    next(err);
  }
});
