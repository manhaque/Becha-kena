import { Storage } from '@google-cloud/storage';
import { env } from '../../config/env.js';

export class KycGcsStorageAdapter {
  private storage: Storage | null = null;
  private mockStore = new Map<string, { data: Buffer; contentType: string }>();

  private getClient(): Storage {
    if (!this.storage) {
      this.storage = new Storage();
    }
    return this.storage;
  }

  public async uploadKycObject(key: string, body: Buffer, contentType: string): Promise<string> {
    if (env.STORAGE_MOCK) {
      this.mockStore.set(key, { data: body, contentType });
      return key;
    }

    const bucket = this.getClient().bucket(env.GCS_KYC_BUCKET);
    const file = bucket.file(key, {
      kmsKeyName: env.GCS_KMS_KEY_NAME || undefined,
    });

    await file.save(body, {
      resumable: false,
      contentType,
      metadata: {
        cacheControl: 'no-store',
      },
    });
    return key;
  }

  public async getSignedReadUrl(key: string, ttlSeconds = 60): Promise<string> {
    if (env.STORAGE_MOCK) {
      return `mock-gcs://signed/${encodeURIComponent(key)}?exp=${Date.now() + ttlSeconds * 1000}`;
    }

    const [url] = await this.getClient()
      .bucket(env.GCS_KYC_BUCKET)
      .file(key)
      .getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: Date.now() + ttlSeconds * 1000,
      });
    return url;
  }

  public async getObjectBuffer(key: string): Promise<{ data: Buffer; contentType: string } | null> {
    if (env.STORAGE_MOCK) {
      return this.mockStore.get(key) ?? null;
    }

    const file = this.getClient().bucket(env.GCS_KYC_BUCKET).file(key);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [metadata] = await file.getMetadata();
    const [data] = await file.download();
    return { data, contentType: metadata.contentType ?? 'application/octet-stream' };
  }

  public async deleteObjects(keys: string[]): Promise<void> {
    if (env.STORAGE_MOCK) {
      for (const k of keys) this.mockStore.delete(k);
      return;
    }
    const bucket = this.getClient().bucket(env.GCS_KYC_BUCKET);
    await Promise.all(keys.map((k) => bucket.file(k).delete({ ignoreNotFound: true })));
  }
}

export const kycGcsStorage = new KycGcsStorageAdapter();
