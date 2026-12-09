import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { deriveChatStatus } from '../src/domain/chat/deriveChatStatus.js';
import { AppError } from '../src/domain/errors/AppError.js';
import { assertListingTransition } from '../src/domain/state-machines/listingStateMachine.js';
import { kmsHmacService } from '../src/infrastructure/kms/KmsHmacService.js';
import { imageSanitizer } from '../src/infrastructure/media/ImageSanitizer.js';
import { assertFourEyes, assertSegregationOfDuties } from '../src/middlewares/rbac.mw.js';

describe('Domain & Infrastructure Unit Tests', () => {
  it('derives chat status with strict lock_flags precedence', () => {
    expect(deriveChatStatus([])).toBe('ACTIVE');
    expect(deriveChatStatus(['LISTING_CLOSED:SOLD'])).toBe('READ_ONLY_LISTING_CLOSED');
    expect(deriveChatStatus(['BLOCKED_BY_BUYER', 'LISTING_CLOSED:SOLD'])).toBe('BLOCKED');
    expect(deriveChatStatus(['PARTY_RESTRICTED', 'BLOCKED_BY_BUYER', 'LISTING_CLOSED:SOLD'])).toBe('LOCKED_MODERATION');
  });

  it('enforces valid and invalid listing state transitions', () => {
    expect(() => assertListingTransition('PENDING_CHECK', 'ACTIVE')).not.toThrow();
    expect(() => assertListingTransition('ACTIVE', 'SOLD')).not.toThrow();
    expect(() => assertListingTransition('SOLD', 'ACTIVE')).not.toThrow();
    expect(() => assertListingTransition('DELETED_BY_SELLER', 'ACTIVE')).toThrow(AppError);
  });

  it('enforces Four-Eyes and Segregation of Duties', () => {
    expect(() => assertFourEyes('admin1', 'admin1')).toThrow(AppError);
    expect(() => assertFourEyes('admin1', 'admin2')).not.toThrow();
    expect(() => assertSegregationOfDuties('admin1', 'admin1')).toThrow(AppError);
    expect(() => assertSegregationOfDuties('admin1', 'admin2')).not.toThrow();
  });

  it('computes deterministic HMAC hashes via KmsHmacService', async () => {
    const a = await kmsHmacService.hashNid('1234567890');
    const b = await kmsHmacService.hashNid('1234567890');
    const c = await kmsHmacService.hashNid('0987654321');
    expect(a.hash).toBe(b.hash);
    expect(a.hash).not.toBe(c.hash);
    expect(a.keyVersion).toBe(1);
  });

  it('sanitizes valid images, strips metadata, and rejects spoofed non-image files', async () => {
    const validPng = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 10, g: 120, b: 200 } },
    })
      .png()
      .toBuffer();

    const result = await imageSanitizer.sanitizeListingPhoto(validPng);
    expect(result.mime).toBe('image/webp');
    expect(result.phash).toHaveLength(16);
    expect(result.phashPrefix).toHaveLength(4);

    const fakeJpg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
    await expect(imageSanitizer.sanitizeListingPhoto(fakeJpg)).rejects.toThrow(AppError);
  });
});
