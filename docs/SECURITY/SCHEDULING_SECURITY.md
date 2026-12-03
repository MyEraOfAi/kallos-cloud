# Scheduling Security Architecture

- **OAuth CSRF & Replay Protection:** `createSignedOAuthState` binds `orgId`, `provider`, `userId`, `redirectUri`, `codeVerifier` (PKCE), a single-use `nonce`, and a 10-minute expiry via HMAC-SHA256.
- **Token Encryption:** `encrypted_access_token` and `encrypted_refresh_token` use AES-256-GCM (`encryptSecret`). Frontend responses use `sanitizeConnectionRow()` and never expose tokens.
- **Scope Enforcement:** `hasWriteScope()` checks granted OAuth scopes (`calendar.events` / `WRITE_BOOKING`) before creating bookings.
- **Webhook Authenticity:** Google push notifications validate `x-goog-channel-id` + `x-goog-channel-token`; Cal.com webhooks validate `x-cal-signature-256` HMAC-SHA256. Organization ownership is resolved strictly from verified local database records, never payload fields.
- **Voice Scheduling Safety:** `handleVoiceSchedulingIntent()` never auto-books or cancels without explicit confirmation and never leaks another customer's appointments.
