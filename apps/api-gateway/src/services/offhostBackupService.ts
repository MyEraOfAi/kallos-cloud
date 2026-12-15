import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import { createEncryptedBackup, restoreEncryptedBackup, BackupManifest } from './backupService.js';

export interface OffhostStorageConfig {
  mode: 's3' | 'supabase';
  bucket: string;
  endpoint?: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  supabaseUrl?: string;
  supabaseServiceKey?: string;
}

export function resolveOffhostStorageConfig(): OffhostStorageConfig | null {
  const s3Bucket = (process.env.S3_BACKUP_BUCKET || process.env.R2_BUCKET || '').trim();
  const s3Endpoint = (process.env.S3_BACKUP_ENDPOINT || process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
  const s3Key = (process.env.S3_BACKUP_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID || '').trim();
  const s3Secret = (process.env.S3_BACKUP_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const s3Region = (process.env.S3_BACKUP_REGION || 'auto').trim();

  if (s3Bucket && s3Endpoint && s3Key && s3Secret) {
    return {
      mode: 's3',
      bucket: s3Bucket,
      endpoint: s3Endpoint,
      region: s3Region,
      accessKeyId: s3Key,
      secretAccessKey: s3Secret,
    };
  }

  const supaUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supaKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const supaBucket = (process.env.SUPABASE_BACKUP_BUCKET || 'kallos-staging-backups').trim();
  if (supaUrl && supaKey && supaBucket && !supaUrl.includes('your-project')) {
    return {
      mode: 'supabase',
      bucket: supaBucket,
      supabaseUrl: supaUrl,
      supabaseServiceKey: supaKey,
    };
  }

  return null;
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function s3Request(
  cfg: OffhostStorageConfig,
  method: 'PUT' | 'GET',
  objectKey: string,
  body?: Buffer,
  contentType = 'application/octet-stream'
): Promise<Response> {
  const endpointUrl = new URL(cfg.endpoint!);
  const host = endpointUrl.host;
  const cleanKey = objectKey.replace(/^\/+/, '');
  const canonicalUri = `/${cfg.bucket}/${cleanKey}`;
  const fullUrl = `${cfg.endpoint}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = cfg.region || 'auto';
  const payloadHash = sha256Hex(body || Buffer.alloc(0));

  const headers: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (method === 'PUT') {
    headers['content-type'] = contentType;
  }

  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${cfg.secretAccessKey!}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId!}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(fullUrl, {
    method,
    headers: {
      ...headers,
      Authorization: authHeader,
    },
    body: method === 'PUT' && body ? new Uint8Array(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
}

async function putObject(cfg: OffhostStorageConfig, key: string, data: Buffer, contentType: string): Promise<void> {
  if (cfg.mode === 's3') {
    const res = await s3Request(cfg, 'PUT', key, data, contentType);
    if (!res.ok) {
      throw new Error(`S3/R2 upload failed for ${key}: HTTP ${res.status}`);
    }
    return;
  }

  const url = `${cfg.supabaseUrl}/storage/v1/object/${cfg.bucket}/${key.replace(/^\/+/, '')}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: cfg.supabaseServiceKey!,
      Authorization: `Bearer ${cfg.supabaseServiceKey!}`,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: new Uint8Array(data),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Supabase Storage upload failed for ${key}: HTTP ${res.status}`);
  }
}

async function getObject(cfg: OffhostStorageConfig, key: string): Promise<Buffer | null> {
  if (cfg.mode === 's3') {
    const res = await s3Request(cfg, 'GET', key);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3/R2 download failed for ${key}: HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  const url = `${cfg.supabaseUrl}/storage/v1/object/${cfg.bucket}/${key.replace(/^\/+/, '')}?t=${Date.now()}`;
  const res = await fetch(url, {
    headers: {
      apikey: cfg.supabaseServiceKey!,
      Authorization: `Bearer ${cfg.supabaseServiceKey!}`,
      'Cache-Control': 'no-cache',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Supabase Storage download failed for ${key}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function uploadEncryptedBackupOffhost(
  sourceDb: DatabaseSync,
  options: { encryptionKey?: string } = {}
): Promise<{ mode: 's3' | 'supabase'; bucket: string; manifest: BackupManifest }> {
  const cfg = resolveOffhostStorageConfig();
  if (!cfg) {
    throw new Error('Off-host backup storage is not configured (set S3_BACKUP_* / R2_* or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kallos-offhost-up-'));
  try {
    const { archivePath, manifestPath, manifest } = createEncryptedBackup(sourceDb, tmpDir, {
      encryptionKey: options.encryptionKey,
    });
    const archiveBuf = fs.readFileSync(archivePath);
    const manifestBuf = fs.readFileSync(manifestPath);

    await putObject(cfg, `sqlite/${manifest.backupId}.enc`, archiveBuf, 'application/octet-stream');
    await putObject(cfg, `sqlite/${manifest.backupId}.manifest.json`, manifestBuf, 'application/json');
    await putObject(
      cfg,
      'sqlite/latest.json',
      Buffer.from(JSON.stringify({ backupId: manifest.backupId, updatedAt: new Date().toISOString() }), 'utf8'),
      'application/json'
    );

    return { mode: cfg.mode, bucket: cfg.bucket, manifest };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function verifyOffhostBackupRestore(
  encryptionKey?: string
): Promise<{
  mode: 's3' | 'supabase';
  bucket: string;
  backupId: string;
  restored: boolean;
  integrityOk: boolean;
  fkViolations: number;
  schemaVersion: number;
}> {
  const cfg = resolveOffhostStorageConfig();
  if (!cfg) {
    throw new Error('Off-host backup storage is not configured.');
  }

  const latestBuf = await getObject(cfg, 'sqlite/latest.json');
  if (!latestBuf) {
    throw new Error('No sqlite/latest.json pointer found in off-host backup bucket.');
  }
  const latest = JSON.parse(latestBuf.toString('utf8')) as { backupId: string };
  const archiveBuf = await getObject(cfg, `sqlite/${latest.backupId}.enc`);
  const manifestBuf = await getObject(cfg, `sqlite/${latest.backupId}.manifest.json`);
  if (!archiveBuf || !manifestBuf) {
    throw new Error(`Backup artifacts missing for ${latest.backupId}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kallos-offhost-verify-'));
  try {
    const archivePath = path.join(tmpDir, `${latest.backupId}.enc`);
    const manifestPath = path.join(tmpDir, `${latest.backupId}.manifest.json`);
    const restoredDbPath = path.join(tmpDir, 'restored.sqlite');
    fs.writeFileSync(archivePath, archiveBuf);
    fs.writeFileSync(manifestPath, manifestBuf);

    const check = restoreEncryptedBackup(archivePath, manifestPath, restoredDbPath, encryptionKey);
    return {
      mode: cfg.mode,
      bucket: cfg.bucket,
      backupId: latest.backupId,
      ...check,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function autoRestoreFromOffhostIfEmpty(
  dbPath: string,
  isDbEmpty: () => boolean,
  closeCurrentDb: () => void
): Promise<boolean> {
  if (process.env.AUTO_RESTORE_FROM_OFFHOST !== 'true') {
    return false;
  }
  const cfg = resolveOffhostStorageConfig();
  if (!cfg) {
    return false;
  }
  if (!isDbEmpty()) {
    return false;
  }

  const latestBuf = await getObject(cfg, 'sqlite/latest.json');
  if (!latestBuf) {
    return false;
  }
  const latest = JSON.parse(latestBuf.toString('utf8')) as { backupId: string };
  const archiveBuf = await getObject(cfg, `sqlite/${latest.backupId}.enc`);
  const manifestBuf = await getObject(cfg, `sqlite/${latest.backupId}.manifest.json`);
  if (!archiveBuf || !manifestBuf) {
    return false;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kallos-boot-restore-'));
  try {
    const archivePath = path.join(tmpDir, `${latest.backupId}.enc`);
    const manifestPath = path.join(tmpDir, `${latest.backupId}.manifest.json`);
    const stagedDbPath = path.join(tmpDir, 'staged.sqlite');
    fs.writeFileSync(archivePath, archiveBuf);
    fs.writeFileSync(manifestPath, manifestBuf);

    // Decrypt and verify integrity into a staged temp file BEFORE closing the active DB
    const result = restoreEncryptedBackup(archivePath, manifestPath, stagedDbPath);
    if (!result.integrityOk) {
      throw new Error('Staged off-host backup failed integrity_check');
    }

    closeCurrentDb();
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${dbPath}${suffix}`)) {
        fs.unlinkSync(`${dbPath}${suffix}`);
      }
    }
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.copyFileSync(stagedDbPath, dbPath);
    console.log(`[OffhostRestore] Restored ${latest.backupId} from ${cfg.mode}:${cfg.bucket} (integrityOk=${result.integrityOk}, schemaVersion=${result.schemaVersion})`);
    return true;
  } catch (err: any) {
    console.warn(`[OffhostRestore] Skipped auto-restore: ${err?.message || err}`);
    return false;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
