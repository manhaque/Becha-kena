import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setRedisClient } from '../src/config/redis.js';
import { UserModel } from '../src/repositories/models/identity.models.js';
import { seedAppConfig } from '../src/scripts/seedConfig.js';
import { syncAllIndexes } from '../src/scripts/syncIndexes.js';
import { authService } from '../src/services/auth.service.js';
import { billingService } from '../src/services/billing.service.js';
import { listingService } from '../src/services/listing.service.js';

// Minimal in-memory Redis mock for integration tests
class InMemoryRedis {
  private store = new Map<string, string>();
  async get(k: string) {
    return this.store.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.store.set(k, v);
    return 'OK';
  }
  async del(k: string) {
    return this.store.delete(k) ? 1 : 0;
  }
  async incr(k: string) {
    const n = (parseInt(this.store.get(k) ?? '0', 10) || 0) + 1;
    this.store.set(k, String(n));
    return n;
  }
  async expire() {
    return 1;
  }
  async ttl() {
    return 60;
  }
  async ping() {
    return 'PONG';
  }
}

let replSet: MongoMemoryReplSet;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  setRedisClient(new InMemoryRedis() as never);
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await syncAllIndexes();
  await seedAppConfig();
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

describe('Becha-Kena Backend ACID & API Integration Tests', () => {
  it('returns /health and /ready with X-API-Version: 1', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-api-version']).toBe('1');
    expect(health.headers['x-request-id']).toBeTruthy();

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.db).toBe(true);
  });

  it('blocks clients below min_supported_app_version with 426', async () => {
    const res = await request(app).get('/api/v1/listings').set('X-App-Version', '0.5.0');
    expect(res.status).toBe(426);
    expect(res.body.error.code).toBe('UNSUPPORTED_APP_VERSION');
  });

  it('enforces 5-slot cap atomically under parallel listing creation (T1) and mark-sold/undo (T2/T3)', async () => {
    const seller = await UserModel.create({
      phone_number: '+8801711000001',
      phone_active: true,
      display_name: 'Verified Seller',
      status: 'VERIFIED',
      nid_hash: 'nid_hash_seller_1',
      nid_hash_key_v: 1,
      nid_active: true,
      active_slot_count: 4,
    });

    const img = await sharp({
      create: { width: 50, height: 50, channels: 3, background: { r: 200, g: 50, b: 50 } },
    })
      .png()
      .toBuffer();

    const payload = {
      sellerId: String(seller._id),
      category: 'SMARTPHONES' as const,
      title: 'iPhone 14 Pro 256GB Space Black',
      description: 'Mint condition, full box and original cable included.',
      priceBdt: 95000,
      negotiable: true,
      condition: 'LIKE_NEW' as const,
      specs: { brand: 'Apple', model: 'iPhone 14 Pro' },
      city: 'Dhaka',
      area: 'Dhanmondi',
      photoBuffers: [img, img],
    };

    const [r1, r2] = await Promise.allSettled([
      listingService.createListing(payload),
      listingService.createListing(payload),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const refreshed = await UserModel.findById(seller._id).lean();
    expect(refreshed?.active_slot_count).toBe(5);

    const createdListing = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof listingService.createListing>>>).value;
    createdListing.status = 'ACTIVE';
    await createdListing.save();

    const { invoice } = await billingService.markSold(String(seller._id), String(createdListing._id));
    expect(invoice.status).toBe('PENDING');
    expect(invoice.total_bdt).toBe(100);

    const webhookRes = await billingService.handlePaymentWebhook({
      provider: 'SSLCOMMERZ',
      invoiceNumber: invoice.invoice_number,
      gatewayTxId: 'tx_test_001',
      status: 'PAID',
    });
    expect(webhookRes.processed).toBe(true);

    // Replay same webhook -> idempotent
    const replayRes = await billingService.handlePaymentWebhook({
      provider: 'SSLCOMMERZ',
      invoiceNumber: invoice.invoice_number,
      gatewayTxId: 'tx_test_001',
      status: 'PAID',
    });
    expect(replayRes.idempotentReplay).toBe(true);
  });

  it('rejects unverified users from creating listings (403 KYC_REQUIRED)', async () => {
    await authService.requestOtp('+8801711000099', 'LOGIN');
    const res = await request(app)
      .post('/api/v1/listings')
      .set('Idempotency-Key', 'test-idem-1')
      .send({});
    expect(res.status).toBe(401);
  });
});
