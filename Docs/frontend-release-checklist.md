# Becha-Kena — Frontend Release Checklist

- [ ] `frontend/web/.env` sets `NEXT_PUBLIC_API_BASE_URL=https://api.bechakena.com/api/v1` and `NEXT_PUBLIC_SOCKET_URL=https://api.bechakena.com`.
- [ ] `frontend/admin/.env` sets `NEXT_PUBLIC_API_BASE_URL=https://api.bechakena.com/api/v1`.
- [ ] Backend `WEB_ORIGIN` and `ADMIN_ORIGIN` match deployed domains (CORS + Socket.IO).
- [ ] Production cookies (`bk_session`, `bk_refresh`, `bk_admin_session`) use `Secure` and `HttpOnly`.
- [ ] Admin portal (`admin.bechakena.com`) is behind Cloudflare Access / IP allowlist and serves `X-Robots-Tag: noindex, nofollow`.
- [ ] Direct browser-to-Express uploads verified for both Porichoy KYC selfie (`/kyc/submissions`) and Listing photos (`/listings`).
- [ ] All mock flags (`KMS_MOCK`, `STORAGE_MOCK`, `SMS_MOCK`, `PORICHOY_MOCK`, `PAYMENT_MOCK`, `FCM_MOCK`) set to `false` in production backend.
- [ ] `npm run typecheck` and `npm run build` pass in both `frontend/web/` and `frontend/admin/`.
