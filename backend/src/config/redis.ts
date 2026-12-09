import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

class InMemoryDevRedis {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

  private readEntry(key: string) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.readEntry(key)?.value ?? null;
  }

  async set(key: string, value: string, mode?: string, ttlSeconds?: number): Promise<'OK'> {
    const expiresAt = mode === 'EX' && typeof ttlSeconds === 'number' ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const existing = this.readEntry(key);
    const next = (parseInt(existing?.value ?? '0', 10) || 0) + 1;
    this.store.set(key, { value: String(next), expiresAt: existing?.expiresAt ?? null });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const existing = this.readEntry(key);
    if (!existing) return 0;
    existing.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  async ttl(key: string): Promise<number> {
    const existing = this.readEntry(key);
    if (!existing) return -2;
    if (existing.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((existing.expiresAt - Date.now()) / 1000));
  }

  async ping(): Promise<'PONG'> {
    return 'PONG';
  }

  async quit(): Promise<'OK'> {
    this.store.clear();
    return 'OK';
  }
}

let redisClient: Redis | null = null;

export function getRedis(): Redis {
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: env.NODE_ENV === 'production' ? null : 1,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: env.NODE_ENV === 'production' ? undefined : () => null,
    });
    redisClient.on('error', (err) => {
      if (env.NODE_ENV === 'production') {
        logger.error({ err }, 'Redis client error');
      }
    });
  }
  return redisClient;
}

export async function connectRedis(): Promise<void> {
  const client = getRedis();
  try {
    await client.connect();
    logger.info('Connected to Redis');
  } catch (err) {
    if (env.NODE_ENV === 'development') {
      client.disconnect(false);
      redisClient = new InMemoryDevRedis() as unknown as Redis;
      logger.warn('Redis unavailable; using in-memory dev Redis fallback (set REDIS_URL or start Redis for persistence)');
      return;
    }
    throw err;
  }
}

export function setRedisClient(client: Redis): void {
  redisClient = client;
}

export async function pingRedis(): Promise<boolean> {
  try {
    const res = await getRedis().ping();
    return res === 'PONG';
  } catch {
    return false;
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
