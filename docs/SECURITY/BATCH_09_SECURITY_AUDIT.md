# Batch 9 Security Audit

## 1. Authentication & Authorization
- **JWT (`jwt.ts`):** Enforces algorithm allowlist (`HS256`, `RS256`, `ES256`), `exp`, `nbf`, `aud`, and `iss` validation. No `alg=none` accepted.
- **RBAC (`rbac.ts`, `auth.ts`):** Every `/api/v1/*` route (except `/health*`, `/voice/health`, `/voice/voices`, OAuth callbacks, and signed webhooks) requires `requireAuth` + `requireOrg` + `requirePermission`.
- **Cross-Tenant Isolation:** Verified across Batches 3–8 (`organizations`, `leads`, `agents`, `calls`, `campaigns`, `knowledge_bases`, `customers`/`memories`, `appointments`, `billing`).

## 2. Secrets & Encryption
- `CREDENTIALS_ENCRYPTION_KEY` is required for AES-256-GCM encryption (`crypto.ts`) and keyed HMAC caller fingerprinting (`identityService.ts`).
- `oauthState.ts` hardened in Batch 9 to disallow fallback secret in `NODE_ENV=production`.
- Frontend never receives raw provider tokens, API keys, or webhook secrets.

## 3. Webhook Security
- **Exotel / Twilio (`webhooks.ts`):** Provider-specific signature verification.
- **Google Calendar (`schedulingWebhooks.ts`):** `x-goog-channel-id` + `x-goog-channel-token` verification + deduplication.
- **Cal.com (`schedulingWebhooks.ts`):** `x-cal-signature-256` HMAC-SHA256 verification + deduplication.
- **Razorpay (`billingWebhooks.ts`):** Raw-body `x-razorpay-signature` HMAC-SHA256 verification + deduplication.
