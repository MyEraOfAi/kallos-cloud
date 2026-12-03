# Cal.com OAuth & Webhook Setup Guide

1. In Cal.com Developer Settings, create an OAuth 2.0 Application (API v2, `cal-api-version: 2024-08-13`).
2. Configure Redirect URI:
   - `http://localhost:3001/api/v1/scheduling/oauth/calcom/callback`
3. Enable scopes `READ_PROFILE`, `READ_BOOKING`, and `WRITE_BOOKING` (when booking is enabled).
4. Configure Webhook URL `https://<your-api>/api/v1/scheduling-webhooks/calcom` for `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, and `BOOKING_CANCELLED`.
5. Set environment variables in `apps/api-gateway/.env`:
   - `CALCOM_CLIENT_ID=...`
   - `CALCOM_CLIENT_SECRET=...`
   - `CALCOM_REDIRECT_URI=...`
   - `CALCOM_WEBHOOK_SECRET=...`
