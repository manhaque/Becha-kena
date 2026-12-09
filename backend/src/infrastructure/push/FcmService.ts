import admin from 'firebase-admin';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { DeviceModel } from '../../repositories/models/identity.models.js';

export class FcmService {
  private initialized = false;

  private ensureInit(): boolean {
    if (env.FCM_MOCK) return false;
    if (!this.initialized && admin.apps.length === 0) {
      admin.initializeApp();
      this.initialized = true;
    }
    return true;
  }

  public async sendToUser(
    userId: string,
    payload: { title: string; body: string; deepLink?: string; data?: Record<string, string> },
  ): Promise<void> {
    const devices = await DeviceModel.find({ user_id: userId, fcm_token: { $ne: null } }).lean();
    const tokens = devices.map((d) => d.fcm_token).filter((t): t is string => Boolean(t));
    if (tokens.length === 0) return;

    if (!this.ensureInit()) {
      logger.debug({ userId, count: tokens.length, title: payload.title }, 'Mock FCM push sent');
      return;
    }

    const response = await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: {
        ...(payload.data ?? {}),
        ...(payload.deepLink ? { deep_link: payload.deepLink } : {}),
      },
    });

    const invalidTokens: string[] = [];
    response.responses.forEach((r, idx) => {
      if (!r.success && r.error?.code === 'messaging/registration-token-not-registered') {
        invalidTokens.push(tokens[idx]);
      }
    });

    if (invalidTokens.length > 0) {
      await DeviceModel.updateMany({ fcm_token: { $in: invalidTokens } }, { $set: { fcm_token: null } });
    }
  }
}

export const fcmService = new FcmService();
