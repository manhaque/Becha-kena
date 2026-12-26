import { Router } from 'express';
import { z } from 'zod';
import { Errors } from '../../domain/errors/AppError.js';
import { paymentGateway } from '../../infrastructure/payment/PaymentGatewayAdapter.js';
import { authenticate, requireActiveUser } from '../../middlewares/auth.mw.js';
import { requireIdempotencyKey } from '../../middlewares/idempotency.mw.js';
import { billingService } from '../../services/billing.service.js';

export const billingRouter = Router();

billingRouter.get('/seller/invoices', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const invoices = await billingService.listSellerInvoices(req.auth!.userId!);
    res.status(200).json({ invoices });
  } catch (err) {
    next(err);
  }
});

billingRouter.post(
  '/seller/invoices/:invoiceId/checkout',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const { provider } = z.object({ provider: z.enum(['SSLCOMMERZ', 'BKASH']) }).parse(req.body);
      const session = await billingService.initiateCheckout(req.auth!.userId!, String(req.params.invoiceId), provider);
      res.status(200).json(session);
    } catch (err) {
      next(err);
    }
  },
);

billingRouter.post(
  '/seller/invoices/:invoiceId/dispute',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const invoice = await billingService.disputeInvoice(req.auth!.userId!, String(req.params.invoiceId));
      res.status(200).json({ invoice });
    } catch (err) {
      next(err);
    }
  },
);

billingRouter.get('/sale-confirmations/pending', authenticate('USER'), requireActiveUser(), async (req, res, next) => {
  try {
    const items = await billingService.listPendingSaleConfirmations(req.auth!.userId!);
    res.status(200).json({ items });
  } catch (err) {
    next(err);
  }
});

billingRouter.post(
  '/sale-confirmations/:confirmationId/respond',
  authenticate('USER'),
  requireActiveUser(),
  requireIdempotencyKey(),
  async (req, res, next) => {
    try {
      const { decision } = z.object({ decision: z.enum(['CONFIRMED', 'DECLINED']) }).parse(req.body);
      const conf = await billingService.respondSaleConfirmation(
        req.auth!.userId!,
        String(req.params.confirmationId),
        decision,
      );
      res.status(200).json({ confirmation: conf });
    } catch (err) {
      next(err);
    }
  },
);

billingRouter.post('/webhooks/payments/:provider', async (req, res, next) => {
  try {
    const providerParam = String(req.params.provider).toUpperCase();
    if (providerParam !== 'SSLCOMMERZ' && providerParam !== 'BKASH') {
      throw Errors.validation('Unsupported payment provider');
    }

    const sig = req.header('x-webhook-signature');
    const rawBody = (req as typeof req & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    if (!paymentGateway.verifyWebhookSignature(providerParam, sig, rawBody)) {
      throw Errors.unauthorized('Invalid webhook signature');
    }

    const body = z
      .object({
        invoiceNumber: z.string().min(1),
        gatewayTxId: z.string().min(1),
        amountBdt: z.number().int().nonnegative(),
        status: z.enum(['PAID', 'FAILED']),
      })
      .parse(req.body);

    const result = await billingService.handlePaymentWebhook({
      provider: providerParam,
      invoiceNumber: body.invoiceNumber,
      gatewayTxId: body.gatewayTxId,
      amountBdt: body.amountBdt,
      status: body.status,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
