import { getRedis } from './redis.js';

export interface AppConfigData {
  flat_fee_bdt: number;
  vat_percent: number;
  listing_ttl_days: number;
  max_active_listings: number;
  sold_undo_hours: number;
  kyc_retention_days_approved: number;
  kyc_retention_days_rejected: number;
  min_supported_app_version: string;
  deprecated_versions: string[];
  sunset_date?: string;
  fee_grace_days: number;
}

export const DEFAULT_APP_CONFIG: AppConfigData = {
  flat_fee_bdt: 100,
  vat_percent: 0,
  listing_ttl_days: 30,
  max_active_listings: 5,
  sold_undo_hours: 24,
  kyc_retention_days_approved: 90,
  kyc_retention_days_rejected: 30,
  min_supported_app_version: '1.0.0',
  deprecated_versions: [],
  fee_grace_days: 7,
};

let memoryCache: { data: AppConfigData; expiresAt: number } | null = null;
let dbLoader: (() => Promise<AppConfigData | null>) | null = null;

export function registerAppConfigLoader(loader: () => Promise<AppConfigData | null>): void {
  dbLoader = loader;
}

export async function getAppConfig(): Promise<AppConfigData> {
  if (memoryCache && memoryCache.expiresAt > Date.now()) {
    return memoryCache.data;
  }

  try {
    const redis = getRedis();
    const cached = await redis.get('app_config:v1');
    if (cached) {
      const data = JSON.parse(cached) as AppConfigData;
      memoryCache = { data, expiresAt: Date.now() + 30_000 };
      return data;
    }
  } catch {
    // Fall back to DB/default if Redis unavailable
  }

  if (dbLoader) {
    try {
      const fromDb = await dbLoader();
      if (fromDb) {
        memoryCache = { data: fromDb, expiresAt: Date.now() + 30_000 };
        try {
          await getRedis().set('app_config:v1', JSON.stringify(fromDb), 'EX', 300);
        } catch {
          // ignore
        }
        return fromDb;
      }
    } catch {
      // ignore
    }
  }

  return DEFAULT_APP_CONFIG;
}

export async function invalidateAppConfigCache(): Promise<void> {
  memoryCache = null;
  try {
    await getRedis().del('app_config:v1');
  } catch {
    // ignore
  }
}
