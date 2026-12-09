import crypto from 'crypto';
import { KeyManagementServiceClient } from '@google-cloud/kms';
import { env } from '../../config/env.js';

export interface HmacResult {
  hash: string;
  keyVersion: number;
}

export class KmsHmacService {
  private kmsClient: KeyManagementServiceClient | null = null;

  private getClient(): KeyManagementServiceClient {
    if (!this.kmsClient) {
      this.kmsClient = new KeyManagementServiceClient();
    }
    return this.kmsClient;
  }

  public async macSign(value: string, domainPrefix: 'NID' | 'IMEI' | 'PHONE'): Promise<HmacResult> {
    const normalized = `${domainPrefix}:${value.trim()}`;

    if (env.KMS_MOCK) {
      const hmac = crypto.createHmac('sha256', env.KMS_MOCK_SECRET).update(normalized).digest('hex');
      return { hash: hmac, keyVersion: 1 };
    }

    const client = this.getClient();
    const [response] = await client.macSign({
      name: env.GCP_KMS_KEY_RESOURCE,
      data: Buffer.from(normalized, 'utf8'),
    });

    if (!response.mac) {
      throw new Error('Cloud KMS MacSign returned empty mac');
    }

    const versionMatch = env.GCP_KMS_KEY_RESOURCE.match(/cryptoKeyVersions\/(\d+)/);
    const keyVersion = versionMatch ? parseInt(versionMatch[1], 10) : 1;

    return {
      hash: Buffer.from(response.mac as Uint8Array).toString('hex'),
      keyVersion,
    };
  }

  public async hashNid(nid: string): Promise<HmacResult> {
    return this.macSign(nid, 'NID');
  }

  public async hashImei(imei: string): Promise<HmacResult> {
    return this.macSign(imei, 'IMEI');
  }
}

export const kmsHmacService = new KmsHmacService();
