import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export class R2StorageAdapter {
  private s3: S3Client | null = null;
  private mockStore = new Map<string, Buffer>();

  private getClient(): S3Client {
    if (!this.s3) {
      this.s3 = new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
      });
    }
    return this.s3;
  }

  public async uploadPublicObject(key: string, body: Buffer, contentType = 'image/webp'): Promise<string> {
    if (env.STORAGE_MOCK) {
      this.mockStore.set(key, body);
      return `${env.R2_PUBLIC_BASE_URL}/${key}`;
    }

    await this.getClient().send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );

    return `${env.R2_PUBLIC_BASE_URL}/${key}`;
  }

  public async deleteObject(key: string): Promise<void> {
    if (env.STORAGE_MOCK) {
      this.mockStore.delete(key);
      return;
    }

    try {
      await this.getClient().send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET,
          Key: key,
        }),
      );
    } catch (err) {
      logger.warn({ err, key }, 'Failed to delete R2 object');
    }
  }
}

export const r2Storage = new R2StorageAdapter();
