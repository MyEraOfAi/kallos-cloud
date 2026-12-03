# Observability Architecture

- **Correlation IDs:** Every request receives/echoes `x-request-id` and emits structured JSON logs (`ts`, `requestId`, `method`, `path`, `status`, `durationMs`, `orgId`) without secrets or PII.
- **Health Probes:**
  - `GET /health/live`: Lightweight process liveness (never blocked by external providers).
  - `GET /health/ready`: Verifies SQLite connectivity (`SELECT 1`) and `CREDENTIALS_ENCRYPTION_KEY` presence (`503` if missing).
- **Metrics:** `GET /metrics` exposes `uptimeSec`, `totalRequests`, `totalErrors`, `avgLatencyMs`, and `memoryRssMb`.
