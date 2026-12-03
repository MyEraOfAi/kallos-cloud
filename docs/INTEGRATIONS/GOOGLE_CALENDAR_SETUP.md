# Google Calendar OAuth Setup Guide

1. Create a project in Google Cloud Console and enable **Google Calendar API**.
2. Configure OAuth Consent Screen and add scopes:
   - `https://www.googleapis.com/auth/calendar.readonly` (availability lookup)
   - `https://www.googleapis.com/auth/calendar.events` (optional, required for booking/rescheduling/cancellation)
3. Create an **OAuth 2.0 Client ID** (Web application) with Authorized Redirect URI:
   - `http://localhost:3001/api/v1/scheduling/oauth/google/callback` (or your production API URL)
4. Set environment variables in `apps/api-gateway/.env`:
   - `GOOGLE_CLIENT_ID=...`
   - `GOOGLE_CLIENT_SECRET=...`
   - `GOOGLE_REDIRECT_URI=...`
