# KallOS Cloud — Staging Operator Runbook

**Baseline:** Branch `master` @ `20aa080`  
**Target Host:** AWS Mumbai (`ap-south-1`) `t3.large` (Ubuntu LTS, 50–80 GB `gp3` EBS)  
**Database Architecture:** Single-writer SQLite (`DB_PATH=/app/data/kallos.db`) on persistent Docker volume `kallos_data`

---

## 1. Deployment Verification (Batch 11 Remediated Configuration)

Configuration files in repository:
- Base Compose: `docker-compose.yml`
- Staging Override: `docker-compose.staging.yml`
- Safe Env Template: `.env.staging.example` (render to `/opt/kallos/.env.staging`, `chmod 600`)
- Host Reverse Proxy Template: `deploy/caddy/Caddyfile.staging` (install at `/etc/caddy/Caddyfile`)
- Validation Script: `scripts/validate-staging-config.mjs`

| Check | Status | Verified Behavior |
| :--- | :--- | :--- |
| **API Gateway Container** | Verified | `node:24-alpine`, compiles TS (`npm run build`), runs `node dist/index.js` on `127.0.0.1:3001`, `healthcheck` probes `/health/ready` in `docker-compose.staging.yml`. |
| **Voice Engine Container** | Verified | `python:3.12-slim`, runs `uvicorn voice_engine:app --host 0.0.0.0 --port 8000` (internal network only, `healthcheck` probes `127.0.0.1:8000/health`). |
| **Web Container** | Verified | `nginx:1.27-alpine` bound to `127.0.0.1:8080:80`; `apps/web/Dockerfile` and Compose wire `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`, `VITE_WS_URL` at build time. |
| **Persistent SQLite Volume** | Verified | `docker-compose.yml` mounts `kallos_data:/app/data` (`DB_PATH=/app/data/kallos.db`); `docker-compose.staging.yml` enforces `deploy.replicas: 1` (single-writer). |
| **TLS / WSS Reverse Proxy** | Verified | `deploy/caddy/Caddyfile.staging` provides HTTPS termination, `/ws/telemetry*` WebSocket upgrade, forwarded headers, and placeholder domain (`example.com`). |
| **Full Env Pass-Through** | Verified | `docker-compose.staging.yml` loads `.env.staging` via `env_file` for both `api-gateway` and `voice-engine` (all Batch 7–10 vars supported, zero hardcoded secrets). |

---

## 2. Host Reverse Proxy (TLS + WSS Termination)

Copy `deploy/caddy/Caddyfile.staging` to `/etc/caddy/Caddyfile` on the Ubuntu EC2 host and replace `example.com` with your real staging domain (after DNS A records point to the EC2 Elastic IP):

```bash
sudo cp /opt/kallos/deploy/caddy/Caddyfile.staging /etc/caddy/Caddyfile
# Edit /etc/caddy/Caddyfile to replace example.com with your domain
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

`docker-compose.staging.yml` binds ports strictly to `127.0.0.1:8080` (`web`) and `127.0.0.1:3001` (`api-gateway`), while `voice-engine` (`:8000`) has no host port mapping.

---

## 3. Pre-Flight Validation, Startup, Migrations (v1–v10), & Health Verification

1. **Pull Code & Render Secrets:**
   ```bash
   cd /opt/kallos
   git pull origin master
   # Fetch secret JSON from AWS Secrets Manager into /opt/kallos/.env.staging (chmod 600)
   ```
2. **Validate Staging Configuration (Before Startup):**
   ```bash
   node scripts/validate-staging-config.mjs --env-file .env.staging
   docker compose --env-file .env.staging -f docker-compose.yml -f docker-compose.staging.yml config --quiet
   ```
3. **Start Stack (Single-Writer SQLite):**
   ```bash
   docker compose --env-file .env.staging -f docker-compose.yml -f docker-compose.staging.yml up -d --build
   ```
3. **Verify Schema Migrations (v1–v10):**
   `api-gateway` automatically runs SQLite migrations (`v1`–`v10`) on boot when opening `DB_PATH=/app/data/kallos.db`. Verify migration logs:
   ```bash
   docker compose logs api-gateway | grep -iE "migration|schema|ready|listening"
   ```
4. **Verify Liveness, Readiness, & Authenticated Metrics:**
   ```bash
   # Liveness (200 OK)
   curl -fsS https://staging-api.<domain>/health/live

   # Readiness (200 OK; checks SQLite SELECT 1 AND CREDENTIALS_ENCRYPTION_KEY encrypt/decrypt probe)
   curl -fsS https://staging-api.<domain>/health/ready

   # Authenticated Metrics (401 without token; 200 OK with METRICS_TOKEN or Supabase JWT)
   curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" https://staging-api.<domain>/metrics
   ```
   - If `/health/ready` returns `503`, check `checks.database` and `checks.encryptionKey`. Missing/invalid `CREDENTIALS_ENCRYPTION_KEY` is the #1 cause of `503`.
5. **Verify Authenticated WebSocket (`/ws/telemetry`):**
   - Connect via `wss://staging-api.<domain>/ws/telemetry?token=<supabase-jwt>&orgId=<org-id>`.
   - Unauthenticated connections close with code `4001`; non-member `orgId` closes with `4003`; valid member receives `CONNECTION_READY`.

---

## 4. Off-Host S3 Backup & Restore Procedure

**Never copy a live SQLite file with plain `cp`** while `api-gateway` is writing. Always use SQLite's online `.backup` API.

### 4.1 Automated Daily Backup (Cron / systemd timer on EC2 host)
```bash
#!/usr/bin/env bash
set -euo pipefail
TS="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="/tmp/kallos-backup-$TS"
mkdir -p "$WORK"

# Consistent online SQLite snapshot from inside the running container (or host volume path)
docker compose -f /opt/kallos/docker-compose.yml exec -T api-gateway \
  node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('/app/data/kallos.db'); db.exec(\"VACUUM INTO '/tmp/kallos-$TS.db'\");"
docker cp "$(docker compose -f /opt/kallos/docker-compose.yml ps -q api-gateway):/tmp/kallos-$TS.db" "$WORK/kallos.db"
docker compose -f /opt/kallos/docker-compose.yml exec -T api-gateway rm -f "/tmp/kallos-$TS.db"

sqlite3 "$WORK/kallos.db" "PRAGMA integrity_check;" | grep -qx "ok"
gzip -c "$WORK/kallos.db" > "$WORK/kallos-$TS.db.gz"
aws s3 cp "$WORK/kallos-$TS.db.gz" "s3://kallos-staging-backups-<account-id>/sqlite/kallos-$TS.db.gz" --sse aws:kms --region ap-south-1
rm -rf "$WORK"
```

### 4.2 Restore Procedure (`INT-BKP-01` Verification)
```bash
# 1. Stop api-gateway to guarantee zero concurrent writers
docker compose -f /opt/kallos/docker-compose.yml stop api-gateway

# 2. Download & verify backup
aws s3 cp "s3://kallos-staging-backups-<account-id>/sqlite/<snapshot>.db.gz" /tmp/restore.db.gz --region ap-south-1
gunzip -f /tmp/restore.db.gz
sqlite3 /tmp/restore.db "PRAGMA integrity_check;"

# 3. Replace DB inside kallos_data volume (preserving existing file as .bak first)
VOL_PATH="$(docker volume inspect kallos_data --format '{{ .Mountpoint }}')"
cp "$VOL_PATH/kallos.db" "$VOL_PATH/kallos.db.pre-restore.bak"
cp /tmp/restore.db "$VOL_PATH/kallos.db"
rm -f "$VOL_PATH/kallos.db-wal" "$VOL_PATH/kallos.db-shm" /tmp/restore.db

# 4. Restart and verify readiness
docker compose -f /opt/kallos/docker-compose.yml start api-gateway
curl -fsS https://staging-api.<domain>/health/ready
```

---

## 5. Failure Recovery Playbook

| Symptom | First Check | Recovery Action |
| :--- | :--- | :--- |
| `/health/ready` returns `503` | `checks.encryptionKey` or `checks.database` | Fix `CREDENTIALS_ENCRYPTION_KEY` in `/opt/kallos/.env` or inspect `kallos_data` volume mount/permissions; recreate `api-gateway`. |
| `voice-engine` unreachable from gateway | `docker compose ps` & `docker compose logs voice-engine` | Verify `VOICE_ENGINE_URL=http://voice-engine:8000` and `OPENAI_API_KEY` / `SARVAM_API_KEY`; run `docker compose restart voice-engine`. |
| Browser fails API/WS calls | Inspect Network tab target URL | Rebuild `web` image with correct `VITE_API_BASE_URL` (`https://...`) and `VITE_WS_URL` (`wss://...`). |
| High EBS disk usage (>80%) | `df -h` & `docker system df` | Prune dangling images (`docker image prune -f`) and verify log rotation; never delete `kallos_data` volume. |
| SQLite `SQLITE_BUSY` | Check running container count | Ensure `api-gateway` has **exactly 1** running container replica (`docker ps`). |
