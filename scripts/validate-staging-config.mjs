#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const envFileArgIdx = args.indexOf('--env-file');
const targetEnvFile = envFileArgIdx !== -1 && args[envFileArgIdx + 1]
  ? path.resolve(ROOT, args[envFileArgIdx + 1])
  : null;

const results = [];
let hasFailure = false;

function record(id, status, detail) {
  results.push({ id, status, detail });
  if (status === 'FAIL') hasFailure = true;
}

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

function parseEnvKeys(content) {
  const map = new Map();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    map.set(key, val);
  }
  return map;
}

// 1. Check required files exist
const composeBase = readText('docker-compose.yml');
const composeStaging = readText('docker-compose.staging.yml');
const webDockerfile = readText('apps/web/Dockerfile');
const apiDockerfile = readText('apps/api-gateway/Dockerfile');
const envExample = readText('.env.staging.example');
const caddyfile = readText('deploy/caddy/Caddyfile.staging');

if (!composeBase || !composeStaging || !webDockerfile || !apiDockerfile || !envExample || !caddyfile) {
  record('FILES-01', 'FAIL', 'One or more required staging configuration files are missing.');
} else {
  record('FILES-01', 'PASS', 'All required staging configuration files exist.');
}

// 2. Frontend Vite build arguments & secret safety
if (webDockerfile && composeBase && composeStaging) {
  const viteVars = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_API_BASE_URL', 'VITE_WS_URL'];
  const missingInDockerfile = viteVars.filter(
    (v) => !webDockerfile.includes(`ARG ${v}`) || !webDockerfile.includes(`ENV ${v}=`)
  );
  const missingInCompose = viteVars.filter(
    (v) => !composeBase.includes(`${v}:`) || !composeStaging.includes(`${v}:`)
  );
  const forbiddenViteSecrets = /VITE_[A-Z0-9_]*(SECRET|SERVICE_ROLE|PRIVATE|TOKEN|PASSWORD)/i.test(
    `${webDockerfile}\n${composeBase}\n${composeStaging}\n${envExample || ''}`
  );

  if (missingInDockerfile.length || missingInCompose.length || forbiddenViteSecrets) {
    record(
      'VITE-01',
      'FAIL',
      `Frontend build args issue. missingInDockerfile=${missingInDockerfile.join(',') || 'none'} missingInCompose=${missingInCompose.join(',') || 'none'} forbiddenViteSecrets=${forbiddenViteSecrets}`
    );
  } else {
    record('VITE-01', 'PASS', 'All 4 VITE_* build args wired in Dockerfile and Compose; no server secrets exposed.');
  }
}

// 3. Required environment variable definitions (never print values!)
const requiredTemplateVars = [
  'NODE_ENV', 'PORT', 'DB_PATH', 'VOICE_ENGINE_URL', 'CORS_ORIGINS', 'PUBLIC_API_URL',
  'CREDENTIALS_ENCRYPTION_KEY', 'METRICS_TOKEN', 'ENFORCE_TRAI_HOURS',
  'SUPABASE_URL', 'SUPABASE_JWT_SECRET', 'SUPABASE_SERVICE_ROLE_KEY',
  'OPENAI_API_KEY', 'SARVAM_API_KEY',
  'META_APP_SECRET', 'META_WEBHOOK_VERIFY_TOKEN',
  'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI',
  'CALCOM_CLIENT_ID', 'CALCOM_CLIENT_SECRET', 'CALCOM_REDIRECT_URI', 'CALCOM_WEBHOOK_SECRET',
  'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_API_BASE_URL', 'VITE_WS_URL',
];

if (envExample) {
  const templateMap = parseEnvKeys(envExample);
  const missingTemplate = requiredTemplateVars.filter((k) => !templateMap.has(k));
  if (missingTemplate.length > 0) {
    record('ENV-TEMPLATE-01', 'FAIL', `Missing keys in .env.staging.example: ${missingTemplate.join(', ')}`);
  } else {
    record('ENV-TEMPLATE-01', 'PASS', `All ${requiredTemplateVars.length} expected keys documented in .env.staging.example.`);
  }
}

if (targetEnvFile) {
  if (!fs.existsSync(targetEnvFile)) {
    record('ENV-RUNTIME-01', 'FAIL', `Target env file not found: ${path.basename(targetEnvFile)}`);
  } else {
    const runtimeMap = parseEnvKeys(fs.readFileSync(targetEnvFile, 'utf8'));
    const requiredNonEmpty = [
      'CREDENTIALS_ENCRYPTION_KEY', 'SUPABASE_URL', 'SUPABASE_JWT_SECRET',
      'CORS_ORIGINS', 'PUBLIC_API_URL', 'VITE_API_BASE_URL', 'VITE_WS_URL',
    ];
    const emptyKeys = requiredNonEmpty.filter((k) => !(runtimeMap.get(k) || '').trim());
    if (emptyKeys.length > 0) {
      record('ENV-RUNTIME-01', 'FAIL', `Target env file has empty required keys (values hidden): ${emptyKeys.join(', ')}`);
    } else {
      record('ENV-RUNTIME-01', 'PASS', 'Target env file has all critical required keys populated (values redacted).');
    }
  }
} else {
  record('ENV-RUNTIME-01', 'INFO', 'No --env-file supplied; skipped live secret presence check (safe repo mode).');
}

// 4. Health checks & SQLite single-writer persistent volume
if (composeBase && composeStaging && apiDockerfile) {
  const hasSqliteVol = composeBase.includes('kallos_data:/app/data') && composeBase.includes('DB_PATH=/app/data/kallos.db');
  const hasSingleReplica = /replicas:\s*1/.test(composeStaging);
  const hasApiHealth = apiDockerfile.includes('/health/live') && composeStaging.includes('/health/ready');
  const hasVoiceHealth = composeStaging.includes('127.0.0.1:8000/health');
  if (hasSqliteVol && hasSingleReplica && hasApiHealth && hasVoiceHealth) {
    record('ARCH-01', 'PASS', 'SQLite persistent volume, single-writer replica=1, and API/voice-engine healthchecks verified.');
  } else {
    record('ARCH-01', 'FAIL', `Architecture check failed: sqliteVol=${hasSqliteVol} singleReplica=${hasSingleReplica} apiHealth=${hasApiHealth} voiceHealth=${hasVoiceHealth}`);
  }
}

// 5. Reverse proxy & port isolation
if (composeStaging && caddyfile) {
  const extractVoiceBlock = (yaml) => {
    const start = yaml.indexOf('voice-engine:');
    if (start === -1) return '';
    const nextSvc = yaml.indexOf('api-gateway:', start);
    return nextSvc === -1 ? yaml.slice(start) : yaml.slice(start, nextSvc);
  };
  const localOnlyPorts = composeStaging.includes('"127.0.0.1:3001:3001"') && composeStaging.includes('"127.0.0.1:8080:80"');
  const voiceNotPublished = !/\bports:/m.test(extractVoiceBlock(composeStaging)) && !/\bports:/m.test(extractVoiceBlock(composeBase || ''));
  const hasWsProxy = caddyfile.includes('/ws/telemetry*') && caddyfile.includes('Upgrade websocket');
  const hasForwardedHeaders = caddyfile.includes('X-Real-IP') && caddyfile.includes('X-Forwarded-For') && caddyfile.includes('X-Forwarded-Proto');
  const usesPlaceholderDomain = caddyfile.includes('example.com');
  if (localOnlyPorts && voiceNotPublished && hasWsProxy && hasForwardedHeaders && usesPlaceholderDomain) {
    record('PROXY-01', 'PASS', 'Caddy HTTPS/WSS proxy, forwarded headers, placeholder domain, and localhost-only ports verified.');
  } else {
    record('PROXY-01', 'FAIL', `Proxy check failed: localOnlyPorts=${localOnlyPorts} voiceNotPublished=${voiceNotPublished} wsProxy=${hasWsProxy} forwardedHeaders=${hasForwardedHeaders}`);
  }
}

// 6. Docker Compose config validation (if Docker is available)
try {
  execFileSync(
    'docker',
    ['compose', '--env-file', '.env.staging.example', '-f', 'docker-compose.yml', '-f', 'docker-compose.staging.yml', 'config', '--quiet'],
    { cwd: ROOT, stdio: 'pipe' }
  );
  record('DOCKER-01', 'PASS', 'docker compose config --quiet succeeded.');
} catch (err) {
  const msg = String(err?.message || err);
  if (err?.code === 'ENOENT' || /not recognized|cannot find the file/i.test(msg)) {
    record('DOCKER-01', 'BLOCKED', 'Docker CLI is unavailable in this environment; docker compose config could not run.');
  } else {
    record('DOCKER-01', 'FAIL', `docker compose config failed: ${msg.split(/\r?\n/)[0]}`);
  }
}

console.log('=== KallOS Staging Configuration Validation ===');
for (const r of results) {
  console.log(`[${r.status}] ${r.id}: ${r.detail}`);
}

if (hasFailure) {
  process.exit(1);
}
