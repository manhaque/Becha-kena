import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { closeAllQueues, getQueue, QUEUE_NAMES } from '../infrastructure/queue/queues.js';
import { startWorkers } from './workers.js';

async function main(): Promise<void> {
  await connectDatabase();

  const outboxQueue = getQueue(QUEUE_NAMES.OUTBOX);
  await outboxQueue.add('poll-outbox', {}, { repeat: { every: 5000 } });

  const expiryQueue = getQueue(QUEUE_NAMES.LISTING_EXPIRY);
  await expiryQueue.add('periodic-sweep', {}, { repeat: { every: 15 * 60 * 1000 } });

  const kycPurgeQueue = getQueue(QUEUE_NAMES.KYC_RETENTION_PURGE);
  await kycPurgeQueue.add('daily-purge', {}, { repeat: { every: 24 * 3600 * 1000 } });

  const workers = startWorkers();
  logger.info({ count: workers.length }, 'BullMQ workers started');

  const shutdown = async () => {
    await Promise.all(workers.map((w) => w.close()));
    await closeAllQueues();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ err }, 'Worker bootstrap failed');
  process.exit(1);
});
