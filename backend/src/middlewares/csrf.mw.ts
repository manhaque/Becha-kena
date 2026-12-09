import crypto from 'crypto';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { Errors } from '../domain/errors/AppError.js';

export function generateCsrfToken(sessionId: string): string {
  return crypto.createHmac('sha256', env.CSRF_SECRET).update(sessionId).digest('hex');
}

/**
 * Enforces CSRF for cookie-authenticated mutating requests.
 * Called from `authenticate()` once the session id is known (a global middleware
 * cannot do this because `req.auth` does not exist yet at that point).
 */
export function assertCsrf(req: Request, sessionId: string): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;

  const token = req.header('x-csrf-token');
  if (!token) throw Errors.forbidden('Missing CSRF token');

  const a = Buffer.from(token);
  const b = Buffer.from(generateCsrfToken(sessionId));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw Errors.forbidden('Invalid CSRF token');
  }
}
