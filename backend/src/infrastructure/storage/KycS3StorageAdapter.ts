import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';

export class KycS3StorageAdapter {
  private s3: S3Client | null = null;
  private mockStore = new Map<string, { data: Buffer; contentType: string }>();

  private getClient(): S3Client {
    if (!this.s3) {
      this.s3 = new S3Client({
        region: env.AWS_REGION,
        ...(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
          ? {
              credentials: {
                accessKeyId: env.AWS_ACCESS_KEY_ID,
                secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
              },
            }
          : {}),
      });
    }
    return this.s3;
  }

  public async uploadKycObject(key: string, body: Buffer, contentType: string): Promise<string> {
    if (env.STORAGE_MOCK) {
      this.mockStore.set(key, { data: body, contentType });
      return key;
    }

    await this.getClient().send(
      new PutObjectCommand({
        Bucket: env.AWS_S3_KYC_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'no-store',
        ServerSideEncryption: env.AWS_S3_KMS_KEY_ID ? 'aws:kms' : 'AES256',
        ...(env.AWS_S3_KMS_KEY_ID ? { SSEKMSKeyId: env.AWS_S3_KMS_KEY_ID } : {}),
      }),
    );
    return key;
  }

  public async getSignedReadUrl(key: string, ttlSeconds = 60): Promise<string> {
    if (env.STORAGE_MOCK) {
      return `mock-s3://signed/${encodeURIComponent(key)}?exp=${Date.now() + ttlSeconds * 1000}`;
    }

    const command = new GetObjectCommand({
      Bucket: env.AWS_S3_KYC_BUCKET,
      Key: key,
      ResponseCacheControl: 'no-store',
    });
    return getSignedUrl(this.getClient(), command, { expiresIn: ttlSeconds });
  }

  public async getObjectBuffer(key: string): Promise<{ data: Buffer; contentType: string } | null> {
    if (env.STORAGE_MOCK) {
      return this.mockStore.get(key) ?? null;
    }

    try {
      const res = await this.getClient().send(
        new GetObjectCommand({
          Bucket: env.AWS_S3_KYC_BUCKET,
          Key: key,
        }),
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        data: Buffer.from(bytes),
        contentType: res.ContentType ?? 'application/octet-stream',
      };
    } catch (err) {
      if ((err as { name?: string }).name === 'NoSuchKey') return null;
      throw err;
    }
  }

  public async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    if (env.STORAGE_MOCK) {
      for (const k of keys) this.mockStore.delete(k);
      return;
    }

    await this.getClient().send(
      new DeleteObjectsCommand({
        Bucket: env.AWS_S3_KYC_BUCKET,
        Delete: {
          Objects: keys.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    );
  }
}

export const kycS3Storage = new KycS3StorageAdapter();
