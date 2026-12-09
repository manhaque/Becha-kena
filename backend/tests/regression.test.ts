import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { getRedis, setRedisClient } from '../src/config/redis.js';
import { generateCsrfToken } from '../src/middlewares/csrf.mw.js';
import { ChatThreadModel } from '../src/repositories/models/chat.models.js';
import { SessionModel, UserModel } from '../src/repositories/models/identity.models.js';
import { ListingModel } from '../src/repositories/models/listing.models.js';
import { AppealModel } from '../src/repositories/models/moderation.models.js';
import { seedAppConfig } from '../src/scripts/seedConfig.js';
import { syncAllIndexes } from '../src/scripts/syncIndexes.js';
import { adminService } from '../src/services/admin.service.js';
import { listingService } from '../src/services/listing.service.js';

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

async function makeUser(status: 'UNVERIFIED' | 'VERIFIED' | 'SUSPENDED' = 'VERIFIED') {
  phoneSeq += 1;
  return UserModel.create({
    phone_number: `+88018${String(1000000 + phoneSeq)}`,
    phone_active: true,
    display_name: `User ${phoneSeq}`,
    status,
    nid_active: false,
    verified_at: status === 'VERIFIED' ? new Date() : null,
  });
}

async function makeSession(userId: string): Promise<{ token: string; sessionId: string }> {
  const expires = new Date(Date.now() + 3600_000);
  const sess = await SessionModel.create({
    user_id: userId,
    actor_type: 'USER',
    refresh_hash: `h_${userId}_${Math.random()}`,
    family_id: `f_${userId}`,
    device_id: 'test-device',
    expires_at: expires,
  });
  const sessionId = String(sess._id);
  const token = jwt.sign({ sub: userId, sid: sessionId, actorType: 'USER' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  await getRedis().set(
    `sess:${sessionId}`,
    JSON.stringify({
      actorType: 'USER',
      actorId: userId,
      deviceId: 'test-device',
      revoked: false,
      expiresAt: expires.getTime(),
      // deliberately stale: proves the API uses the live user status, not the cached one
      userStatus: 'UNVERIFIED',
      kycStatus: 'UNVERIFIED',
    }),
  );
  return { token, sessionId };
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

describe('Regression tests for audited bugs', () => {
  it('uses live user status: KYC approval / suspension apply immediately despite a stale session cache', async () => {
    const user = await makeUser('UNVERIFIED');
    const { token } = await makeSession(String(user._id));
    const fakeListingId = new mongoose.Types.ObjectId().toString();
    const call = () =>
      request(app)
        .post(`/api/v1/listings/${fakeListingId}/threads`)
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', `k-${Math.random()}`)
        .send({});

    expect((await call()).body.error.code).toBe('KYC_REQUIRED');

    await UserModel.updateOne({ _id: user._id }, { $set: { status: 'VERIFIED' } });
    const verified = await call();
    expect(verified.status).toBe(404); // passed the KYC gate, listing simply does not exist

    await UserModel.updateOne({ _id: user._id }, { $set: { status: 'SUSPENDED' } });
    const suspended = await request(app).get('/api/v1/chats').set('Authorization', `Bearer ${token}`);
    expect(suspended.status).toBe(403);
    expect(suspended.body.error.code).toBe('USER_SUSPENDED');
  });

  it('enforces CSRF for cookie sessions (previously every cookie request was rejected)', async () => {
    const user = await makeUser('VERIFIED');
    const other = await makeUser('VERIFIED');
    const { token, sessionId } = await makeSession(String(user._id));
    const body = { blocked_user_id: String(other._id) };

    const noCsrf = await request(app)
      .post('/api/v1/account/blocks')
      .set('Cookie', `bk_session=${token}`)
      .set('Idempotency-Key', 'csrf-1')
      .send(body);
    expect(noCsrf.status).toBe(403);

    const withCsrf = await request(app)
      .post('/api/v1/account/blocks')
      .set('Cookie', `bk_session=${token}`)
      .set('X-CSRF-Token', generateCsrfToken(sessionId))
      .set('Idempotency-Key', 'csrf-2')
      .send(body);
    expect(withCsrf.status).toBe(201);
  });

  it('prevents IDOR: a third user cannot read someone else\'s chat messages', async () => {
    const seller = await makeUser('VERIFIED');
    const buyer = await makeUser('VERIFIED');
    const intruder = await makeUser('VERIFIED');
    const thread = await ChatThreadModel.create({
      listing_id: new mongoose.Types.ObjectId(),
      buyer_id: buyer._id,
      seller_id: seller._id,
      listing_snapshot: { title: 't', price_bdt: 1000, thumb_url: 'u', condition: 'GOOD' },
    });
    const { token } = await makeSession(String(intruder._id));
    const res = await request(app)
      .get(`/api/v1/chats/${thread._id}/messages`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('only EXPIRED listings can be renewed', async () => {
    const seller = await makeUser('VERIFIED');
    const listing = await ListingModel.create({
      seller_id: seller._id,
      category: 'LAPTOPS',
      title: 'Dell XPS 13 9310 i7 16GB',
      description: 'Great laptop in perfect working condition.',
      price_bdt: 80000,
      condition: 'GOOD',
      city: 'Dhaka',
      area: 'Gulshan',
      status: 'ACTIVE',
      photos: [],
    });
    await expect(listingService.renewListing(String(seller._id), String(listing._id))).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });
  });

  it('Four-Eyes: the proposer cannot approve their own ban proposal', async () => {
    const target = await makeUser('VERIFIED');
    const adminId = new mongoose.Types.ObjectId().toString();
    const proposal = await adminService.proposeBan({
      proposerId: adminId,
      targetUserId: String(target._id),
      justification: 'Repeated fraud across multiple listings',
    });
    await expect(
      adminService.decideBanProposal({
        approverId: adminId,
        approverRole: 'ADMIN_MODERATOR',
        proposalId: String(proposal._id),
        decision: 'APPROVE',
      }),
    ).rejects.toMatchObject({ code: 'FOUR_EYES_VIOLATION' });
  });

  it('an upheld appeal never promotes an unverified account to VERIFIED', async () => {
    const user = await makeUser('UNVERIFIED');
    const appeal = await AppealModel.create({
      user_id: user._id,
      enforcement_type: 'FEE_INVOICE',
      enforcement_id: new mongoose.Types.ObjectId(),
      statement: 'The fee was charged by mistake, please review.',
    });
    await adminService.decideAppeal({
      reviewerAdminId: new mongoose.Types.ObjectId().toString(),
      reviewerRole: 'ADMIN_MODERATOR',
      appealId: String(appeal._id),
      decision: 'APPROVED',
      note: 'Approved after review',
    });
    const after = await UserModel.findById(user._id).lean();
    expect(after?.status).toBe('UNVERIFIED');
  });

  it('returns 400 (not 500) for malformed JSON bodies', async () => {
    const res = await request(app)
      .post('/api/v1/auth/otp/request')
      .set('Content-Type', 'application/json')
      .send('{"phone": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
