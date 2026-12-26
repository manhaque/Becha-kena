import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { getRedis, setRedisClient } from '../src/config/redis.js';
import { NotificationModel } from '../src/repositories/models/audit.models.js';
import { SaleConfirmationModel } from '../src/repositories/models/billing.models.js';
import { SessionModel, UserModel } from '../src/repositories/models/identity.models.js';
import { ListingModel } from '../src/repositories/models/listing.models.js';
import { seedAppConfig } from '../src/scripts/seedConfig.js';
import { syncAllIndexes } from '../src/scripts/syncIndexes.js';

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
let phoneSeq = 0;

async function makeUser(status: 'UNVERIFIED' | 'VERIFIED' = 'VERIFIED') {
  phoneSeq += 1;
  return UserModel.create({
    phone_number: `+88016${String(1000000 + phoneSeq)}`,
    phone_active: true,
    display_name: `F0 User ${phoneSeq}`,
    verified_first_name: status === 'VERIFIED' ? `First${phoneSeq}` : null,
    status,
    nid_active: false,
    verified_at: status === 'VERIFIED' ? new Date() : null,
  });
}

async function makeToken(userId: string) {
  const expires = new Date(Date.now() + 3600_000);
  const sess = await SessionModel.create({
    user_id: userId,
    actor_type: 'USER',
    refresh_hash: `f0_${userId}_${Math.random()}`,
    family_id: `f0f_${userId}`,
    device_id: 'f0-dev',
    expires_at: expires,
  });
  const sessionId = String(sess._id);
  const token = jwt.sign({ sub: userId, sid: sessionId, actorType: 'USER' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  await getRedis().set(
    `sess:${sessionId}`,
    JSON.stringify({
      actorType: 'USER',
      actorId: userId,
      deviceId: 'f0-dev',
      revoked: false,
      expiresAt: expires.getTime(),
      userStatus: 'VERIFIED',
      kycStatus: 'VERIFIED',
    }),
  );
  return token;
}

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

describe('Phase F0 Gap Read Endpoints', () => {
  it('lists notifications with cursor pagination and marks them read', async () => {
    const user = await makeUser('VERIFIED');
    const token = await makeToken(String(user._id));

    const n1 = await NotificationModel.create({ user_id: user._id, type: 'N-03', title: 'One', body: 'First' });
    await NotificationModel.create({ user_id: user._id, type: 'N-08', title: 'Two', body: 'Second' });

    const page1 = await request(app)
      .get('/api/v1/notifications?limit=1')
      .set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/v1/notifications?limit=1&before=${page1.body.nextCursor}`)
      .set('Authorization', `Bearer ${token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.items[0]._id).toBe(String(n1._id));

    const readOne = await request(app)
      .post('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${token}`)
      .send({ ids: [String(n1._id)] });
    expect(readOne.status).toBe(200);
    expect(readOne.body.updated).toBe(1);

    const readAll = await request(app)
      .post('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(readAll.status).toBe(200);
    expect(readAll.body.updated).toBe(1);
  });

  it('returns pending PROMPTED sale confirmations joined with listing and seller', async () => {
    const seller = await makeUser('VERIFIED');
    const buyer = await makeUser('VERIFIED');
    const token = await makeToken(String(buyer._id));

    const listing = await ListingModel.create({
      seller_id: seller._id,
      category: 'SMARTPHONES',
      title: 'Samsung S24 Ultra 512GB',
      description: 'Clean unit with box and receipt included.',
      price_bdt: 115000,
      condition: 'LIKE_NEW',
      city: 'Dhaka',
      area: 'Banani',
      status: 'SOLD',
      photos: [{ url: 'https://cdn.bechakena.com/a.webp', thumb_url: 'https://cdn.bechakena.com/t.webp', r2_key: 'k', phash: '0000' }],
    });

    await SaleConfirmationModel.create({
      listing_id: listing._id,
      buyer_id: buyer._id,
      seller_id: seller._id,
      status: 'PROMPTED',
    });

    const res = await request(app)
      .get('/api/v1/sale-confirmations/pending')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].listing.title).toBe('Samsung S24 Ultra 512GB');
    expect(res.body.items[0].listing.thumb_url).toBe('https://cdn.bechakena.com/t.webp');
    expect(res.body.items[0].seller.display_name).toBe(seller.display_name);
  });

  it('allows owner to view non-active listing via /listings/mine/:listingId and blocks other users (IDOR)', async () => {
    const owner = await makeUser('VERIFIED');
    const intruder = await makeUser('VERIFIED');
    const ownerToken = await makeToken(String(owner._id));
    const intruderToken = await makeToken(String(intruder._id));

    const pending = await ListingModel.create({
      seller_id: owner._id,
      category: 'LAPTOPS',
      title: 'MacBook Air M2 16GB RAM',
      description: 'Pending check listing owned by seller.',
      price_bdt: 120000,
      condition: 'GOOD',
      city: 'Dhaka',
      area: 'Uttara',
      status: 'PENDING_CHECK',
      photos: [],
    });

    const okRes = await request(app)
      .get(`/api/v1/listings/mine/${pending._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.listing.status).toBe('PENDING_CHECK');

    const idorRes = await request(app)
      .get(`/api/v1/listings/mine/${pending._id}`)
      .set('Authorization', `Bearer ${intruderToken}`);
    expect(idorRes.status).toBe(403);
  });

  it('exposes sanitized public user profile without phone or NID', async () => {
    const seller = await makeUser('VERIFIED');
    await ListingModel.create({
      seller_id: seller._id,
      category: 'ELECTRONICS',
      title: 'Sony WH-1000XM5 Headphones',
      description: 'Active listing counted in public profile.',
      price_bdt: 32000,
      condition: 'LIKE_NEW',
      city: 'Dhaka',
      area: 'Dhanmondi',
      status: 'ACTIVE',
      expires_at: new Date(Date.now() + 86400 * 1000),
      photos: [],
    });

    const res = await request(app).get(`/api/v1/users/${seller._id}/public`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      display_name: seller.display_name,
      verified_first_name: seller.verified_first_name,
      is_verified: true,
      active_listings_count: 1,
    });
    expect(res.body.phone_number).toBeUndefined();
    expect(res.body.nid_hash).toBeUndefined();
  });
});
