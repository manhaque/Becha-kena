import crypto from 'crypto';
import { env } from '../../config/env.js';

export type PaymentProvider = 'SSLCOMMERZ' | 'BKASH';

export interface CheckoutSessionResult {
  provider: PaymentProvider;
  checkoutUrl: string;
  sessionRef: string;
}

export interface VerifiedWebhookPayload {
  invoiceNumber: string;
  gatewayTxId: string;
  amountBdt: number;
  status: 'PAID' | 'FAILED';
}

export class PaymentGatewayAdapter {
  public async createCheckoutSession(
    provider: PaymentProvider,
    invoice: { invoice_number: string; total_bdt: number; seller_id: string },
  ): Promise<CheckoutSessionResult> {
    const sessionRef = `sess_${provider.toLowerCase()}_${invoice.invoice_number}_${Date.now()}`;
    if (env.PAYMENT_MOCK) {
      return {
        provider,
        sessionRef,
        checkoutUrl: `${env.WEB_ORIGIN}/billing/mock-checkout?provider=${provider}&invoice=${invoice.invoice_number}&amount=${invoice.total_bdt}&ref=${sessionRef}`,
      };
    }

    // Production integration hooks for SSLCommerz / bKash Merchant Checkout API
    return {
      provider,
      sessionRef,
      checkoutUrl:
        provider === 'SSLCOMMERZ'
          ? `https://sandbox.sslcommerz.com/gwprocess/v4/api.php?ref=${sessionRef}`
          : `https://checkout.pay.bka.sh/v1.2.0-beta?ref=${sessionRef}`,
    };
  }

  public verifyWebhookSignature(
    provider: PaymentProvider,
    signatureHeader: string | undefined,
    rawBody: string,
  ): boolean {
    if (env.PAYMENT_MOCK) {
      return Boolean(signatureHeader);
    }
    const secret = provider === 'SSLCOMMERZ' ? env.SSLCOMMERZ_STORE_PASSWD : env.BKASH_APP_SECRET;
    if (!signatureHeader || !secret) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public async queryTransactionStatus(
    _provider: PaymentProvider,
    _gatewayTxId: string,
  ): Promise<{ paid: boolean; amountBdt: number }> {
    if (env.PAYMENT_MOCK) {
      return { paid: false, amountBdt: 0 };
    }
    return { paid: false, amountBdt: 0 };
  }
}

export const paymentGateway = new PaymentGatewayAdapter();
