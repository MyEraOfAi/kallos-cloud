# Scheduling System Design

## 1. Overview
KallOS Cloud Batch 7 introduces organization-scoped calendar integrations (Google Calendar and Cal.com), timezone-aware availability intelligence, idempotent appointment booking, lifecycle state management, webhook reconciliation, and voice-agent scheduling tools.

## 2. Core Components
1. **Calendar Providers (`apps/api-gateway/src/services/scheduling/providers/`):**
   - `CalendarProvider` interface (`listCalendarsOrEventTypes`, `getFreeBusy`, `createBooking`, `rescheduleBooking`, `cancelBooking`, `refreshAccessToken`).
   - `GoogleCalendarProvider` (OAuth2 Authorization Code + `calendar.readonly` / `calendar.events` narrow scopes, FreeBusy + Events API).
   - `CalComProvider` (OAuth2 Authorization Code + PKCE, Cal.com API v2 event types, slots, bookings).
2. **OAuth State & Token Vault (`oauthState.ts`):**
   - Signed/HMAC-protected CSRF `state` with `organizationId`, `provider`, `nonce`, `codeVerifier` (PKCE), and 10-minute expiry.
   - Tokens encrypted at rest via Batch 1 `encryptSecret` (AES-256-GCM) and never returned to the frontend.
3. **Availability Intelligence (`availabilityService.ts`):**
   - Loads `scheduling_policies` (working hours, min notice, max horizon, before/after buffers, default timezone).
   - Queries provider FreeBusy + local `appointments` conflicts.
   - Normalizes all intervals into UTC internally and projects candidate slots into the requested IANA timezone using `Intl.DateTimeFormat` (DST-safe, leap-day safe, cross-midnight safe).
4. **Booking & Lifecycle Engine (`bookingService.ts`):**
   - Idempotent booking (`UNIQUE(organization_id, idempotency_key)`), immediate slot revalidation, `pending` local record before external API call, timeout reconciliation, and immutable `appointment_events`.
   - Integrates with Batch 6 `customer_actions` without overwriting historical evidence.
5. **Webhooks & Background Jobs (`routes/schedulingWebhooks.ts`, `schedulingWorker.ts`):**
   - Authenticated & deduplicated `scheduling_webhook_events` (Google watch channel tokens, Cal.com HMAC signatures).
   - Persistent `scheduling_jobs` for token refresh, webhook sync, reconciliation, and reminder scheduling.
