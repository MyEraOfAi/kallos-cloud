# Performance & Load Testing

**Test Environment:** Local Node.js 24 (`node:sqlite` WAL) single-writer API Gateway (`batch9.test.mjs`)
**Scenario:** 50 concurrent authenticated API requests (`GET /api/v1/agents`, `GET /api/v1/billing/subscription`)

## Measured Results
- **Total Requests:** 50
- **Error Rate:** 0% (`0` errors)
- **p50 Latency:** `119.34 ms`
- **p95 Latency:** `119.62 ms`
- **p99 Latency:** `120.00 ms`
- **Throughput:** `392.4 req/s`
- **Memory RSS:** ~110 MB

## Capacity & Scaling Triggers
- SQLite single-writer instance is suitable for controlled pilot / staging traffic.
- Migrate to managed PostgreSQL when write concurrency exceeds single-node WAL throughput or when multi-replica API scaling is required.
