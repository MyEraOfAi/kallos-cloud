# Deployment Architecture

## 1. Service Topology
- **`web` (React 18 + Vite static bundle served by Nginx):** Stateless SPA on port `80`/`443`.
- **`api-gateway` (Node.js 24 + Express + WS):** Single-writer instance on port `3001` with persistent volume mounted at `/app/data` for SQLite (`kallos.db` + WAL) and encrypted backups.
- **`voice-engine` (Python 3.12 + FastAPI):** Internal TTS/voice synthesis service on port `8000` (not exposed directly to public internet; accessed by `api-gateway` over private Docker network).

## 2. SQLite Single-Writer Constraint
- Do **not** scale `api-gateway` to multiple replicas sharing or duplicating local SQLite files.
- Use `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
- Encrypted backups (`backupService.ts`) must be synced to external object storage (S3/GCS/R2) off-host.
- When multi-region or multi-replica writes are required, migrate `api-gateway` persistence to managed PostgreSQL (Supabase/RDS) using the existing `db/schema.sql` foundation.
