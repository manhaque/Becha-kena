export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
  requestId: string;
  retryable: boolean;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly payload: ApiErrorPayload,
  ) {
    super(payload.message);
  }
}

function getDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'ssr-server';
  let fp = localStorage.getItem('bk_device_fp');
  if (!fp) {
    fp = crypto.randomUUID();
    localStorage.setItem('bk_device_fp', fp);
  }
  return fp;
}

function baseHeaders(): Headers {
  const headers = new Headers();
  headers.set('X-Request-Id', crypto.randomUUID());
  headers.set('X-App-Version', '1.0.0');
  headers.set('X-Device-Fingerprint', getDeviceFingerprint());
  return headers;
}

async function ensureCsrfToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const existing = sessionStorage.getItem('bk_csrf');
  if (existing) return existing;
  // token is lost on a new tab / reload while the cookie session is still valid -> re-fetch it
  const res = await fetch(`${API_BASE_URL}/auth/csrf`, { headers: baseHeaders(), credentials: 'include' });
  if (!res.ok) return null;
  const data = (await res.json()) as { csrfToken?: string };
  if (data.csrfToken) sessionStorage.setItem('bk_csrf', data.csrfToken);
  return data.csrfToken ?? null;
}

async function tryRefreshSession(): Promise<boolean> {
  const res = await fetch(`${API_BASE_URL}/auth/token/refresh`, {
    method: 'POST',
    headers: { ...Object.fromEntries(baseHeaders()), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: '{}',
  });
  return res.ok;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { idempotent?: boolean } = {},
  isRetry = false,
): Promise<T> {
  const headers = baseHeaders();
  new Headers(init.headers).forEach((v, k) => headers.set(k, v));

  const method = (init.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = await ensureCsrfToken();
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  if (init.idempotent) {
    headers.set('Idempotency-Key', crypto.randomUUID());
  }

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const nextCsrf = res.headers.get('X-CSRF-Token');
  if (nextCsrf && typeof window !== 'undefined') {
    sessionStorage.setItem('bk_csrf', nextCsrf);
  }

  const data = await res.json().catch(() => ({}));

  // access cookie lives 15 min: transparently rotate it with the refresh cookie and retry once
  if (
    res.status === 401 &&
    !isRetry &&
    typeof window !== 'undefined' &&
    !path.startsWith('/auth/') &&
    ['UNAUTHORIZED', 'SESSION_REVOKED'].includes(data?.error?.code) &&
    (await tryRefreshSession())
  ) {
    return apiFetch<T>(path, init, true);
  }

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      data.error ?? {
        code: 'INTERNAL_ERROR',
        message: 'Request failed',
        requestId: 'unknown',
        retryable: false,
      },
    );
  }

  return data as T;
}
