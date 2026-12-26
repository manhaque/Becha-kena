import path from 'node:path';
import { pathToFileURL } from 'node:url';
import argon2 from 'argon2';
import { authenticator } from 'otplib';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { encryptField } from '../infrastructure/crypto/fieldCrypto.js';
import { AdminUserModel } from '../repositories/models/identity.models.js';

export async function seedDefaultSuperAdmin(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'superadmin@bechakena.com';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeStrong!2026';
  const existing = await AdminUserModel.findOne({ email });
  if (existing) {
    logger.info({ email }, 'Super admin already exists');
    return;
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const totpSecret = authenticator.generateSecret();
  await AdminUserModel.create({
    email,
    full_name: 'Platform Super Admin',
    role: 'SUPER_ADMIN',
    password_hash: passwordHash,
    totp_secret_encrypted: encryptField(totpSecret),
    backup_codes_hash: [],
    status: 'ACTIVE',
  });
  logger.info({ email, totpSecret }, 'Seeded default SUPER_ADMIN');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  connectDatabase()
    .then(() => seedDefaultSuperAdmin())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, 'seedAdmin failed');
      process.exit(1);
    });
}
