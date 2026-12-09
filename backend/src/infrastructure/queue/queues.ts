import { Queue, type ConnectionOptions } from 'bullmq';
import { env } from '../../config/env.js';

export const bullConnection: ConnectionOptions = {
  url: env.REDIS_URL,
  maxRetriesPerRequest: null,
};

export const QUEUE_NAMES = {
  OUTBOX: 'outbox-dispatcher',
  LISTING_AUTO_CHECK: 'listing-auto-check',
  LISTING_EXPIRY: 'listing-expiry',
  SUSPENSION_EXPIRY: 'suspension-expiry',
  SLA_WATCHDOG: 'sla-watchdog',
  KYC_RETENTION_PURGE: 'kyc-retention-purge',
  CHAT_KEYWORD_SCAN: 'chat-keyword-scan',
  PHASH_IOC_CHECK: 'phash-ioc-check',
  FEE_LIFECYCLE: 'fee-lifecycle',
  RECONCILIATION: 'reconciliation',
  BUYER_SALE_PROMPT: 'buyer-sale-prompt',
} as const;

const queueRegistry = new Map<string, Queue>();

export function getQueue(name: string): Queue {
  let q = queueRegistry.get(name);
  if (!q) {
    q = new Queue(name, { connection: bullConnection });
    queueRegistry.set(name, q);
  }
  return q;
}

export async function closeAllQueues(): Promise<void> {
  await Promise.all(Array.from(queueRegistry.values()).map((q) => q.close()));
  queueRegistry.clear();
}
