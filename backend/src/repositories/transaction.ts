import mongoose, { type ClientSession } from 'mongoose';

const TRANSIENT_LABELS = ['TransientTransactionError', 'UnknownTransactionCommitResult'];

function isTransientError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeErr = err as { hasErrorLabel?: (label: string) => boolean; errorLabels?: string[] };
  if (typeof maybeErr.hasErrorLabel === 'function') {
    return TRANSIENT_LABELS.some((label) => maybeErr.hasErrorLabel!(label));
  }
  if (Array.isArray(maybeErr.errorLabels)) {
    return TRANSIENT_LABELS.some((label) => maybeErr.errorLabels!.includes(label));
  }
  return false;
}

export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>, maxRetries = 3): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        let result!: T;
        await session.withTransaction(
          async () => {
            result = await fn(session);
          },
          {
            readPreference: 'primary',
            readConcern: { level: 'snapshot' },
            writeConcern: { w: 'majority' },
          },
        );
        return result;
      } catch (err) {
        if (attempt < maxRetries && isTransientError(err)) {
          continue;
        }
        throw err;
      }
    }
  } finally {
    await session.endSession();
  }
}
