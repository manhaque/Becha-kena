import crypto from 'crypto';
import { env } from '../../config/env.js';

const PREFIX = 'v1:';

function key(): Buffer {
  return crypto.createHash('sha256').update(env.FIELD_ENCRYPTION_KEY).digest();
}

/** AES-256-GCM application-level encryption for sensitive fields (TOTP secrets, typed KYC PII). */
export function encryptField(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

export function decryptField(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored; // legacy plaintext value
  const [ivB64, tagB64, ctB64] = stored.slice(PREFIX.length).split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
}
