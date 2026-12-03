# Database Operations

- **Engine:** Embedded SQLite via Node 24 `node:sqlite` (`PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`).
- **Migrations:** Versioned v1–v9 in `apps/api-gateway/src/services/migrations.ts`, wrapped in `BEGIN IMMEDIATE` / `COMMIT` transactions with automatic pre-migration `.bak-<ts>` snapshots.
- **Single-Writer Rule:** Only one `api-gateway` container/process may write to the SQLite database file at a time.
