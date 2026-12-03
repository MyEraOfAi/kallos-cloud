# Batch 3 — Repository & Supabase Security Audit

**Audit Date:** 2026-12-03
**Target:** `apps/api-gateway` (Express + SQLite + WebSocket), `apps/web` (React + Vite), `db/schema.sql` (Supabase PostgreSQL)

---

## 1. Current State & Findings
1. **Primary Application Database:** Embedded SQLite (`apps/api-gateway/data/kallos_production.sqlite`) is the active data store for `leads`, `call_sessions`, `voice_agents`, `campaigns`, `app_settings`, `encrypted_credentials`, `wallet`, and `transactions`.
2. **Authentication & Authorization:**
   - Zero authentication middleware exists on any Express route or WebSocket (`/ws/telemetry`).
   - Any unauthenticated caller can read/write leads, agents, campaigns, settings, wallet, and voice endpoints.
   - `apps/web` has no login, registration, password recovery, or `AuthProvider` / `ProtectedRoute`.
3. **Supabase Configuration:**
   - `apps/web/.env` sets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   - `apps/api-gateway/.env` currently sets `SUPABASE_SERVICE_ROLE_KEY=sb_publishable_...` (a publishable anon key, not a `service_role` key). No `SUPABASE_JWT_SECRET` is configured.
4. **Supabase PostgreSQL (`db/schema.sql`) RLS Gaps:**
   - `organizations` and `call_sessions` enable RLS with **no policies**.
   - `leads` and `phone_numbers` do **not** enable RLS at all.
   - No `organization_members` table exists; the single `voice_agents` policy relies on `jwt -> 'app_metadata' ->> 'org_id'` rather than database membership.
5. **SQLite Tenant Isolation Gaps:**
   - Tables have nullable `organization_id` columns (from Batch 1 prep), but queries do not filter by `organization_id`, and `app_settings` / `encrypted_credentials` / `wallet` use single-tenant primary keys (`key TEXT PRIMARY KEY`, `id='primary'`).
   - Existing legacy records have `organization_id IS NULL`.

## 2. Batch 3 Architecture Decision
- **Identity:** Supabase Auth (`@supabase/supabase-js`) in `apps/web` for registration, login, logout, session refresh, and password recovery.
- **Backend Verification:** Node API gateway verifies Bearer JWTs cryptographically (JWKS RS256/ES256 from Supabase `/.well-known/jwks.json` or `SUPABASE_JWT_SECRET` HS256), validating signature, `exp`, `iss`, `aud`, and `alg`. Never decodes without verifying.
- **Tenant & RBAC Store:** SQLite `organizations`, `organization_members` (`OWNER`, `ADMIN`, `OPERATOR`, `VIEWER`), `organization_invitations` (CSPRNG hashed single-use time-limited tokens), and `ownership_audit_logs`.
- **Legacy Data Safety:** Existing `organization_id IS NULL` records are quarantined and never auto-assigned to new users.
- **Note:** Supabase RLS protects Supabase PostgreSQL tables (`db/schema.sql`), **not** embedded SQLite tables; SQLite tenant isolation is enforced in the Node API gateway authorization layer and parameterized `WHERE organization_id = ?` queries.
