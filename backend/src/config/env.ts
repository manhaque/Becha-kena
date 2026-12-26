import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/bechakena?replicaSet=rs0'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production'),
  ADMIN_JWT_SECRET: z.string().min(16).default('dev-admin-secret-change-in-production'),
  CSRF_SECRET: z.string().min(16).default('dev-csrf-secret-change-in-production'),
  FIELD_ENCRYPTION_KEY: z.string().min(16).default('dev-field-encryption-key-change-in-production'),

  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  ADMIN_ORIGIN: z.string().default('http://localhost:3001'),
  API_PUBLIC_URL: z.string().default('http://localhost:4000'),

  KMS_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  KMS_MOCK_SECRET: z.string().default('dev-hmac-pepper-change-in-production'),
  GCP_KMS_KEY_RESOURCE: z.string().default(''),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_ACCESS_KEY_ID: z.string().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().default(''),
  AWS_S3_KYC_BUCKET: z.string().default('becha-kyc-docs-dev'),
  AWS_S3_KMS_KEY_ID: z.string().default(''),

  STORAGE_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  R2_ACCOUNT_ID: z.string().default(''),
  R2_ACCESS_KEY_ID: z.string().default(''),
  R2_SECRET_ACCESS_KEY: z.string().default(''),
  R2_BUCKET: z.string().default('bechakena-listings-dev'),
  R2_PUBLIC_BASE_URL: z.string().default('https://cdn.bechakena.com'),

  SMS_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  SMS_PRIMARY_URL: z.string().default('https://sms-primary.invalid/v1/send'),
  SMS_PRIMARY_API_KEY: z.string().default(''),
  SMS_FALLBACK_URL: z.string().default('https://sms-fallback.invalid/v1/send'),
  SMS_FALLBACK_API_KEY: z.string().default(''),

  FCM_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),

  PORICHOY_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  PORICHOY_API_URL: z.string().default('https://api.porichoybd.com/api/v2/verifications/autofill'),
  PORICHOY_API_KEY: z.string().default(''),
  PORICHOY_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),

  PAYMENT_MOCK: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  SSLCOMMERZ_STORE_ID: z.string().default(''),
  SSLCOMMERZ_STORE_PASSWD: z.string().default(''),
  BKASH_APP_KEY: z.string().default(''),
  BKASH_APP_SECRET: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production') {
  const secrets = [
    env.JWT_ACCESS_SECRET,
    env.JWT_REFRESH_SECRET,
    env.ADMIN_JWT_SECRET,
    env.CSRF_SECRET,
    env.FIELD_ENCRYPTION_KEY,
    env.KMS_MOCK_SECRET,
  ];
  if (secrets.some((s) => s.startsWith('dev-'))) {
    throw new Error('Development default secrets cannot be used in production');
  }
  if (env.KMS_MOCK || env.STORAGE_MOCK || env.SMS_MOCK || env.PAYMENT_MOCK) {
    throw new Error('Mock adapters cannot be enabled in production');
  }
}
