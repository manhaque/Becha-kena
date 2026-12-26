import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export interface PorichoyVerifyInput {
  nidNumber: string;
  fullName: string;
  dob: string;
  selfieBase64: string;
}

export interface PorichoyVerifyResult {
  outcome: 'MATCH' | 'MISMATCH' | 'UNCLEAR_OR_UNAVAILABLE';
  txId?: string;
  verifiedFirstName?: string;
  reason?: string;
  rawStatus?: string;
}

export class PorichoyKycProvider {
  public readonly providerName = 'PORICHOY';

  /**
   * Calls Porichoy NID + Face Match API.
   * Falls back cleanly to UNCLEAR_OR_UNAVAILABLE on network/timeout/5xx so admin queue handles it.
   */
  public async verifyNidWithFace(input: PorichoyVerifyInput): Promise<PorichoyVerifyResult> {
    if (env.PORICHOY_MOCK) {
      const upper = input.fullName.toUpperCase();
      if (upper.includes('MISMATCH')) {
        return {
          outcome: 'MISMATCH',
          txId: `porichoy_mock_${Date.now()}`,
          reason: 'PORICHOY_FACE_OR_DATA_MISMATCH',
          rawStatus: 'NO_MATCH',
        };
      }
      if (upper.includes('FALLBACK')) {
        return {
          outcome: 'UNCLEAR_OR_UNAVAILABLE',
          txId: `porichoy_mock_${Date.now()}`,
          reason: 'PORICHOY_UNCLEAR_MANUAL_FALLBACK',
          rawStatus: 'UNCLEAR',
        };
      }
      const firstName = input.fullName.trim().split(/\s+/)[0] || 'Verified';
      return {
        outcome: 'MATCH',
        txId: `porichoy_mock_${Date.now()}`,
        verifiedFirstName: firstName,
        rawStatus: 'MATCH',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.PORICHOY_TIMEOUT_MS);
    try {
      const res = await fetch(env.PORICHOY_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.PORICHOY_API_KEY,
        },
        body: JSON.stringify({
          national_id: input.nidNumber.trim(),
          person_fullname: input.fullName.trim(),
          person_dob: input.dob.trim(),
          person_photo: input.selfieBase64,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        logger.warn({ status: res.status }, 'Porichoy API non-2xx; falling back to manual review');
        return {
          outcome: 'UNCLEAR_OR_UNAVAILABLE',
          reason: `PORICHOY_HTTP_${res.status}`,
        };
      }

      const data = (await res.json()) as {
        passKyc?: boolean | string;
        transactionId?: string;
        voter?: { nameEn?: string };
        errorCode?: string;
      };

      if (data.passKyc === true || data.passKyc === 'yes') {
        const firstName = (data.voter?.nameEn ?? input.fullName).trim().split(/\s+/)[0] || 'Verified';
        return {
          outcome: 'MATCH',
          txId: data.transactionId,
          verifiedFirstName: firstName,
          rawStatus: 'MATCH',
        };
      }

      if (data.passKyc === false || data.passKyc === 'no') {
        return {
          outcome: 'MISMATCH',
          txId: data.transactionId,
          reason: data.errorCode ?? 'PORICHOY_MISMATCH',
          rawStatus: 'NO_MATCH',
        };
      }

      return {
        outcome: 'UNCLEAR_OR_UNAVAILABLE',
        txId: data.transactionId,
        reason: 'PORICHOY_UNCLEAR_RESPONSE',
      };
    } catch (err) {
      logger.warn({ err }, 'Porichoy API request failed; falling back to manual review');
      return {
        outcome: 'UNCLEAR_OR_UNAVAILABLE',
        reason: 'PORICHOY_UNAVAILABLE',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const porichoyKycProvider = new PorichoyKycProvider();
