import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { AppConfigModel } from '../repositories/models/identity.models.js';

const INITIAL_CONFIG: Record<string, unknown> = {
  flat_fee_bdt: 100,
  vat_percent: 0,
  max_active_slots: 5,
  listing_ttl_days: 30,
  sold_undo_hours: 24,
  kyc_rejection_cap_30d: 3,
  kyc_rejection_cap_lifetime: 6,
  kyc_retention_days_approved: 90,
  kyc_retention_days_rejected: 30,
  min_supported_app_version: '1.0.0',
  deprecated_versions: [],
  fee_grace_days: 7,
  invoice_seq: 1000,
};

export async function seedAppConfig(): Promise<void> {
  for (const [key, value] of Object.entries(INITIAL_CONFIG)) {
    await AppConfigModel.updateOne(
      { key },
      { $setOnInsert: { key, value, updated_at: new Date() } },
      { upsert: true },
    );
  }
  logger.info('Seeded app_config');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  connectDatabase()
    .then(() => seedAppConfig())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, 'seedConfig failed');
      process.exit(1);
    });
}
