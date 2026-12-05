# KallOS Cloud — AWS Staging Provisioning Checklist

**Baseline:** Branch `master` @ `20aa080`  
**Target Environment:** AWS Mumbai (`ap-south-1`)  
**Monthly Budget Target:** ₹5,000 – ₹10,000 / month  
**Status:** **NOT YET PROVISIONED** (Project Owner action required; no AWS resources have been created by this audit).

---

## 1. Staging Topology & Cost Envelope

| Component | Recommended Spec (`ap-south-1`) | Purpose |
| :--- | :--- | :--- |
| **Compute (EC2)** | `t3.large` (2 vCPU, 8 GB RAM, x86_64) | Hosts `web`, `api-gateway`, `voice-engine`, and host-level TLS reverse proxy |
| **OS Image** | Ubuntu 24.04 LTS (or 22.04 LTS) x86_64 | Matches `node:24-alpine` / `python:3.12-slim` / Docker Engine support |
| **Root Volume (EBS)** | 50–80 GB `gp3` (encrypted at rest via KMS) | OS, Docker images/layers, `/var/lib/docker/volumes/kallos_data` SQLite DB & logs |
| **Database Mode** | Single-writer SQLite (`DB_PATH=/app/data/kallos.db`) | Mounted on persistent Docker volume `kallos_data` (1 container replica only) |
| **Backup Storage** | Private S3 bucket in `ap-south-1` | Off-host encrypted SQLite snapshots (`sqlite3 .backup` + SSE-S3 / SSE-KMS) |
| **Secrets** | AWS Secrets Manager (`ap-south-1`) | Stores staging secrets out-of-repo; synced to host `.env` via SSM/IAM |
| **Remote Access** | AWS Systems Manager (SSM) Session Manager | Zero-SSH-port administration (preferred over opening TCP/22) |
| **Monitoring & Cost** | CloudWatch Logs/Alarms + AWS Budgets | Instance/disk/status alarms + ₹5,000 / ₹8,000 / ₹10,000 billing alerts |

---

## 2. AWS Provisioning Checklist (Project Owner)

### 2.1 IAM & Access Control
- [ ] Create an EC2 Instance Profile IAM Role (`kallos-staging-ec2-role`) with **least-privilege** permissions:
  - `AmazonSSMManagedInstanceCore` (for SSM Session Manager without public SSH)
  - `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` scoped strictly to the staging backup bucket ARN
  - `secretsmanager:GetSecretValue` scoped strictly to `kallos/staging/*` secret ARNs
  - `cloudwatch:PutMetricData`, `logs:CreateLogGroup`, `logs:CreateLogStream`, `logs:PutLogEvents`
- [ ] Ensure IAM users/roles for operators enforce MFA.

### 2.2 VPC, Subnet & Security Group
- [ ] Launch EC2 in a VPC subnet in `ap-south-1` with an Elastic IP (or stable public IPv4) and DNS A record (e.g., `staging-api.<domain>` and `staging.<domain>`).
- [ ] Attach Security Group `kallos-staging-sg` with **strict inbound rules**:
  - Allow TCP `443` (`0.0.0.0/0`) — HTTPS & WSS (`wss://`) terminated at Nginx/Caddy reverse proxy
  - Allow TCP `80` (`0.0.0.0/0`) — HTTP ACME challenge & immediate 301 redirect to HTTPS
  - **Do NOT expose** TCP `3001` (`api-gateway`), TCP `8000` (`voice-engine`), or TCP `8080` publicly
  - **Do NOT open** TCP `22` (`0.0.0.0/0`); use AWS SSM Session Manager (or restrict TCP `22` to a single operator `/32` IP if temporarily needed)
- [ ] Outbound rules: allow HTTPS (`443`) to Supabase, OpenAI, Sarvam AI, Exotel/Twilio, Meta Graph API, Razorpay, Google OAuth, Cal.com, and AWS endpoints.

### 2.3 EC2 Instance & EBS Volume
- [ ] Provision `t3.large` (Ubuntu LTS x86_64) in `ap-south-1` with `kallos-staging-ec2-role`.
- [ ] Attach **50–80 GB `gp3` EBS** root volume with **EBS Encryption enabled**.
- [ ] Enable **IMDSv2 required** (`HttpTokens=required`) on the EC2 instance metadata options.
- [ ] Verify SSM Agent is active (`aws ssm start-session --target <instance-id> --region ap-south-1`).

### 2.4 Host Packages (EC2 Setup)
- [ ] Install Docker Engine (`docker-ce`) and Docker Compose v2 plugin (`docker compose version`).
- [ ] Install AWS CLI v2, `sqlite3` CLI (for hot-backup verification), `jq`, and host reverse proxy (**Caddy** or **Nginx + Certbot**) for automatic Let's Encrypt TLS & WebSocket upgrade (`Upgrade` / `Connection` headers).
- [ ] Configure `logrotate` / Docker JSON-file log max-size (`10m`, `max-file: 3`) so logs cannot exhaust EBS disk space.

### 2.5 Private S3 Backup Bucket
- [ ] Create private S3 bucket `kallos-staging-backups-<account-id>` in `ap-south-1`:
  - **Block Public Access:** ALL 4 flags enabled
  - **Default Encryption:** SSE-S3 or SSE-KMS enabled
  - **Versioning:** Enabled
  - **Lifecycle Rule:** Expire non-current / daily staging snapshots after 30 days to control cost

### 2.6 AWS Secrets Manager
- [ ] Create secret `kallos/staging/env` in `ap-south-1` containing all required staging runtime secrets (see `docs/PRODUCTION/STAGING_ENVIRONMENT_VARIABLES.md`).
- [ ] Never commit `.env` or secret values to Git. Render `/opt/kallos/.env` on the EC2 host with `chmod 600` owned by root/deploy user.

### 2.7 CloudWatch & Billing Guardrails
- [ ] Create AWS Budget for ₹10,000/month with email/SNS alerts at **50% (₹5,000)**, **80% (₹8,000)**, and **100% (₹10,000)** actual & forecasted spend.
- [ ] Enable CloudWatch status check alarm (`StatusCheckFailed >= 1`) and CPU utilization / disk usage alarm (>80% EBS used).

---

## 3. Staging Deployment Blocker Classification

| Severity | Blocker | Impact | Owner |
| :--- | :--- | :--- | :--- |
| **P0** | AWS Mumbai infrastructure not yet provisioned (EC2, EBS, S3, Secrets Manager, DNS, TLS) | Cannot deploy or reach public HTTPS/WSS endpoints | Project Owner |
| **P0** | Reverse-proxy HTTPS/WSS termination is not bundled inside `docker-compose.yml` | Browsers & webhooks (Exotel, Meta, Razorpay, Google, Cal.com) require valid `https://` and `wss://` | Project Owner (host Caddy/Nginx) + Repo config review |
| **P0** | `apps/web/Dockerfile` builds Vite bundle without `VITE_*` build args wired in `docker-compose.yml` | Frontend container will fall back to default `localhost` URLs unless `VITE_API_BASE_URL`, `VITE_WS_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` are passed at image build time | Operator / Build Step |
| **P0** | `docker-compose.yml` `api-gateway` environment block omits newer Batch 7–10 env vars (`PUBLIC_API_URL`, `METRICS_TOKEN`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `RAZORPAY_*`, `GOOGLE_*`, `CALCOM_*`, `ENFORCE_TRAI_HOURS`, `SUPABASE_SERVICE_ROLE_KEY`) | Runtime integrations (webhooks, OAuth, `/metrics` bearer token, billing) require injecting host `.env` via `env_file` or Compose overrides | Operator / Compose Env |
| **P1** | Live external credentials & webhook callback URLs not yet verified (`INT-SUP-01`, `INT-TEL-01`, `INT-META-01`, `INT-CAL-01`, `INT-PAY-01`, `INT-BKP-01`) | Staging boots in fallback/unverified state until live keys & webhooks are tested post-deploy | Project Owner + Auditor |
| **P2** | Multi-instance horizontal scaling & distributed DB | Out of scope for single-node staging (`t3.large` single-writer SQLite); defer until post-pilot | Post-Pilot Architecture |
