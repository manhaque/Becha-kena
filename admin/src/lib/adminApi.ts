export const ADMIN_API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

async function ensureCsrf(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const existing = sessionStorage.getItem('bk_admin_csrf');
  if (existing) return existing;
  const res = await fetch(`${ADMIN_API_BASE}/admin/auth/csrf`, { credentials: 'include' });
  if (!res.ok) return null;
  const data = (await res.json()) as { csrfToken?: string };
  if (data.csrfToken) sessionStorage.setItem('bk_admin_csrf', data.csrfToken);
  return data.csrfToken ?? null;
}

export async function adminFetch<T>(
  path: string,
  init: RequestInit & { idempotent?: boolean } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Request-Id', crypto.randomUUID());
  headers.set('X-App-Version', '1.0.0');

  const method = (init.method ?? 'GET').toUpperCase();
  const isLogin = path === '/admin/auth/login';
  if (method !== 'GET' && !isLogin) {
    const csrf = await ensureCsrf();
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }
  if (init.idempotent) headers.set('Idempotency-Key', crypto.randomUUID());
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${ADMIN_API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const nextCsrf = res.headers.get('X-CSRF-Token');
  if (nextCsrf && typeof window !== 'undefined') {
    sessionStorage.setItem('bk_admin_csrf', nextCsrf);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message ?? 'Admin API request failed');
  }
  return data as T;
}
