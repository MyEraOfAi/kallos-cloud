# Calendar Provider Architecture

## 1. Unified Provider Interface
All calendar backends implement `CalendarProviderAdapter`:
- `buildAuthUrl(params)` -> OAuth authorization URL with CSRF `state` and optional PKCE `code_challenge`.
- `exchangeCode(code, redirectUri, codeVerifier?)` -> `{ accessToken, refreshToken, expiresAt, scopes, accountEmail }`.
- `refreshToken(refreshToken)` -> `{ accessToken, refreshToken?, expiresAt }`.
- `listTargets(accessToken)` -> Google Calendars or Cal.com Event Types.
- `getBusyIntervals(accessToken, targetId, startUtc, endUtc)` -> `BusyInterval[]`.
- `createBooking(accessToken, input)` -> `{ providerBookingId, providerEventId?, status, joinUrl?, raw }`.
- `rescheduleBooking(accessToken, providerBookingId, startUtc, endUtc, timezone)` -> `{ status, raw }`.
- `cancelBooking(accessToken, providerBookingId, reason)` -> `{ status }`.

## 2. Scope Discipline
- **Google Calendar:** Supports `https://www.googleapis.com/auth/calendar.readonly` for availability-only connections and `https://www.googleapis.com/auth/calendar.events` when booking is enabled. Booking creation checks granted scopes before calling Google Events API.
- **Cal.com:** Uses OAuth 2.0 + PKCE (`S256`) and respects granted scopes (`READ_BOOKING`, `WRITE_BOOKING`, `READ_PROFILE`).
