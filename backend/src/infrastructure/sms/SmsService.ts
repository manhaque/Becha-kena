import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { Errors } from '../../domain/errors/AppError.js';

export interface ISmsProvider {
  name: string;
  send(phone: string, text: string, timeoutMs: number): Promise<void>;
}

class HttpSmsProvider implements ISmsProvider {
  constructor(
    public readonly name: string,
    private readonly apiKey: string,
    private readonly endpoint: string,
  ) {}

  async send(phone: string, text: string, timeoutMs: number): Promise<void> {
    if (env.SMS_MOCK) {
      logger.debug({ provider: this.name }, 'Mock SMS sent');
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({ to: phone, message: text }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`SMS provider ${this.name} HTTP ${res.status}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

export class SmsService {
  constructor(
    private readonly primary: ISmsProvider = new HttpSmsProvider(
      'bd-primary',
      env.SMS_PRIMARY_API_KEY,
      'https://sms-primary.invalid/v1/send',
    ),
    private readonly fallback: ISmsProvider = new HttpSmsProvider(
      'bd-fallback',
      env.SMS_FALLBACK_API_KEY,
      'https://sms-fallback.invalid/v1/send',
    ),
  ) {}

  /**
   * Synchronous OTP delivery (N-01) with automatic Primary -> Fallback failover.
   */
  public async sendOtpSync(phone: string, otpCode: string, purpose: string): Promise<string> {
    const text = `Your Becha-Kena ${purpose} verification code is ${otpCode}. Valid for 5 minutes.`;
    try {
      await this.primary.send(phone, text, 4000);
      return this.primary.name;
    } catch (primaryErr) {
      logger.warn({ err: primaryErr }, 'Primary SMS provider failed; failing over to fallback');
      try {
        await this.fallback.send(phone, text, 4000);
        return this.fallback.name;
      } catch (fallbackErr) {
        logger.error({ err: fallbackErr }, 'Both primary and fallback SMS providers failed');
        throw Errors.gatewayUnavailable('Unable to send OTP SMS right now');
      }
    }
  }

  public async sendTransactionalSms(phone: string, message: string): Promise<void> {
    try {
      await this.primary.send(phone, message, 5000);
    } catch {
      await this.fallback.send(phone, message, 5000);
    }
  }
}

export const smsService = new SmsService();
