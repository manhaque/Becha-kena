import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/auth.mw.js';
import { generateCsrfToken } from '../../middlewares/csrf.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { RateLimitPresets } from '../../middlewares/rateLimit.mw.js';
import { requireAdminRole } from '../../middlewares/rbac.mw.js';
import { AppealModel, EnforcementProposalModel } from '../../repositories/models/moderation.models.js';
import { adminService } from '../../services/admin.service.js';

export const adminRouter = Router();

adminRouter.post('/auth/login', RateLimitPresets.adminLogin, async (req, res, next) => {
  try {
    const body = z
      .object({
        email: z.string().email(),
        password: z.string().min(8),
        totp_code: z.string().length(6),
      })
      .parse(req.body);

    const result = await adminService.login({
      email: body.email,
      password: body.password,
      totpCode: body.totp_code,
      ipAddress: req.ip,
    });

    res.cookie('bk_admin_session', result.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 3600 * 1000,
    });
    res.setHeader('X-CSRF-Token', generateCsrfToken(result.sessionId));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/kyc/queue', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const queue = await adminService.getKycQueue();
    res.status(200).json({ queue });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/kyc/:submissionId/claim', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), async (req, res, next) => {
  try {
    const submission = await adminService.claimKycSubmission(req.auth!.adminId!, String(req.params.submissionId));
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/kyc/:submissionId/media/:side', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), async (req, res, next) => {
  try {
    const side = z.enum(['selfie', 'front', 'back', 'video']).parse(req.params.side);
    const media = await adminService.getKycMedia(req.auth!.adminId!, req.auth!.adminRole!, String(req.params.submissionId), side);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(media);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/kyc/:submissionId/decision', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z
      .object({
        decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_RECAPTURE', 'FLAG_FORGERY']),
        verified_first_name: z.string().optional(),
        reject_reason: z.string().optional(),
      })
      .parse(req.body);
    const submission = await adminService.decideKyc({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      submissionId: String(req.params.submissionId),
      decision: body.decision,
      verifiedFirstName: body.verified_first_name,
      rejectReason: body.reject_reason,
    });
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/kyc/disputes/:disputeId/resolve', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const { decision } = z.object({ decision: z.enum(['RESOLVED_TRUE_OWNER', 'REJECTED']) }).parse(req.body);
    const dispute = await adminService.resolveDispute({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      disputeId: String(req.params.disputeId),
      decision,
    });
    res.status(200).json({ dispute });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/moderation/cases/:caseId/decision', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z
      .object({ decision: z.enum(['DISMISS', 'REMOVE_LISTING', 'ESCALATE']), listing_id: z.string().optional() })
      .parse(req.body);
    const modCase = await adminService.decideModerationCase({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      caseId: String(req.params.caseId),
      decision: body.decision,
      listingId: body.listing_id,
    });
    res.status(200).json({ case: modCase });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/auth/csrf', authenticate('ADMIN'), (req, res) => {
  res.status(200).json({ csrfToken: generateCsrfToken(req.auth!.sessionId) });
});

adminRouter.post('/auth/logout', authenticate('ADMIN'), async (req, res, next) => {
  try {
    await adminService.logout(req.auth!.sessionId);
    res.clearCookie('bk_admin_session');
    res.status(200).json({ loggedOut: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/kyc/disputes', authenticate('ADMIN'), requireAdminRole('ADMIN_KYC_REVIEWER', 'ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const disputes = await adminService.listDisputes();
    res.status(200).json({ disputes });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/moderation/cases', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const cases = await adminService.listModerationCases();
    res.status(200).json({ cases });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/moderation/cases/:caseId/claim', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (req, res, next) => {
  try {
    const modCase = await adminService.claimModerationCase(req.auth!.adminId!, String(req.params.caseId));
    res.status(200).json({ case: modCase });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/users/:userId/strikes', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z.object({ case_id: z.string().min(1), reason_code: z.string().min(1) }).parse(req.body);
    const result = await adminService.issueStrike({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      userId: String(req.params.userId),
      caseId: body.case_id,
      reasonCode: body.reason_code,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/enforcement/ban-proposals', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const proposals = await EnforcementProposalModel.find({ status: 'PENDING' }).sort({ created_at: -1 }).lean();
    res.status(200).json({ proposals });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/enforcement/ban-proposals', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z
      .object({
        target_user_id: z.string().min(1),
        case_id: z.string().optional(),
        justification: z.string().min(10),
        type: z.enum(['PERMANENT_BAN', 'BAN_OVERTURN']).optional(),
      })
      .parse(req.body);
    const proposal = await adminService.proposeBan({
      proposerId: req.auth!.adminId!,
      targetUserId: body.target_user_id,
      caseId: body.case_id,
      justification: body.justification,
      type: body.type,
    });
    res.status(201).json({ proposal });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/enforcement/ban-proposals/:proposalId/decide', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const { decision } = z.object({ decision: z.enum(['APPROVE', 'REJECT']) }).parse(req.body);
    const proposal = await adminService.decideBanProposal({
      approverId: req.auth!.adminId!,
      approverRole: req.auth!.adminRole!,
      proposalId: String(req.params.proposalId),
      decision,
    });
    res.status(200).json({ proposal });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/appeals', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const appeals = await AppealModel.find({ status: { $in: ['OPEN', 'IN_REVIEW'] } }).sort({ filed_at: 1 }).lean();
    res.status(200).json({ appeals });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/appeals/:appealId/decide', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().min(5) }).parse(req.body);
    const appeal = await adminService.decideAppeal({
      reviewerAdminId: req.auth!.adminId!,
      reviewerRole: req.auth!.adminRole!,
      appealId: String(req.params.appealId),
      decision: body.decision,
      note: body.note,
    });
    res.status(200).json({ appeal });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/invoices/disputes', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const disputes = await adminService.listOpenInvoiceDisputes();
    res.status(200).json({ disputes });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/invoices/:invoiceId/dispute-decision', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const { decision } = z.object({ decision: z.enum(['WAIVED', 'UPHELD']) }).parse(req.body);
    const invoice = await adminService.decideInvoiceDispute({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      invoiceId: String(req.params.invoiceId),
      decision,
    });
    res.status(200).json({ invoice });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/fraud-signals', authenticate('ADMIN'), requireAdminRole('ADMIN_MODERATOR'), async (_req, res, next) => {
  try {
    const signals = await adminService.listFraudSignals();
    res.status(200).json({ signals });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', authenticate('ADMIN'), requireAdminRole('ADMIN_SUPER'), async (req, res, next) => {
  try {
    const limit = z.coerce.number().int().positive().max(200).default(50).parse(req.query.limit);
    const logs = await adminService.listAuditLogs(limit);
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/config', authenticate('ADMIN'), requireAdminRole('ADMIN_SUPER'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z.object({ key: z.string().min(1), value: z.unknown() }).parse(req.body);
    const updated = await adminService.updateAppConfig(req.auth!.adminId!, req.auth!.adminRole!, body.key, body.value);
    res.status(200).json({ config: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/legal-requests', authenticate('ADMIN'), requireAdminRole('ADMIN_SUPER'), requireIdempotencyKey(), async (req, res, next) => {
  try {
    const body = z
      .object({
        authority: z.string().min(1),
        case_ref: z.string().min(1),
        target_user_id: z.string().min(1),
        scope_fields: z.array(z.string()).min(1),
        legal_signoff_ref: z.string().min(1),
      })
      .parse(req.body);
    const legalRequest = await adminService.createLegalRequest({
      adminId: req.auth!.adminId!,
      adminRole: req.auth!.adminRole!,
      authority: body.authority,
      caseRef: body.case_ref,
      targetUserId: body.target_user_id,
      scopeFields: body.scope_fields,
      legalSignoffRef: body.legal_signoff_ref,
    });
    res.status(201).json({ legalRequest });
  } catch (err) {
    next(err);
  }
});
