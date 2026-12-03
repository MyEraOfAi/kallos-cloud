import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './db.js';

export interface BackupManifest {
  backupId: string;
  createdAt: string;
  schemaVersion: number;
  sha256Plaintext: string;
  sha256Encrypted: string;
  plaintextBytes: number;
  encryptedBytes: number;
  algorithm: 'aes-256-gcm';
}

function resolveKey(envKey?: string): Buffer {
  const raw = (envKey ?? process.env.CREDENTIALS_ENCRYPTION_KEY ?? '').trim();
  if (!raw) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY is required for encrypted database backups.');
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function createEncryptedBackup(
  sourceDb: DatabaseSync,
  backupDir: string,
  options: { encryptionKey?: string; keepCount?: number } = {}
): { archivePath: string; manifestPath: string; manifest: BackupManifest } {
  fs.mkdirSync(backupDir, { recursive: true });
  const key = resolveKey(options.encryptionKey);
  const backupId = `kallos-backup-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const tempSnap = path.join(backupDir, `${backupId}.sqlite.tmp`);
  const archivePath = path.join(backupDir, `${backupId}.enc`);
  const manifestPath = path.join(backupDir, `${backupId}.manifest.json`);

  // Safe atomic SQLite snapshot using VACUUM INTO
  const escaped = tempSnap.replace(/'/g, "''");
  sourceDb.exec(`VACUUM INTO '${escaped}';`);

  try {
    const plainBuf = fs.readFileSync(tempSnap);
    const sha256Plaintext = crypto.createHash('sha256').update(plainBuf).digest('hex');

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Wire format: [12-byte IV][16-byte AuthTag][Ciphertext]
    const archiveBuf = Buffer.concat([iv, authTag, encrypted]);
    fs.writeFileSync(archivePath, archiveBuf);
    const sha256Encrypted = crypto.createHash('sha256').update(archiveBuf).digest('hex');

    const verRow = sourceDb.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number } | undefined;
    const manifest: BackupManifest = {
      backupId,
      createdAt: new Date().toISOString(),
      schemaVersion: Number(verRow?.v || 0),
      sha256Plaintext,
      sha256Encrypted,
      plaintextBytes: plainBuf.length,
      encryptedBytes: archiveBuf.length,
      algorithm: 'aes-256-gcm',
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    if (options.keepCount && options.keepCount > 0) {
      rotateBackups(backupDir, options.keepCount);
    }

    return { archivePath, manifestPath, manifest };
  } finally {
    if (fs.existsSync(tempSnap)) fs.unlinkSync(tempSnap);
  }
}

export function restoreEncryptedBackup(
  archivePath: string,
  manifestPath: string,
  targetDbPath: string,
  encryptionKey?: string
): { restored: boolean; integrityOk: boolean; fkViolations: number; schemaVersion: number } {
  const key = resolveKey(encryptionKey);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
  const archiveBuf = fs.readFileSync(archivePath);

  const actualEncHash = crypto.createHash('sha256').update(archiveBuf).digest('hex');
  if (actualEncHash !== manifest.sha256Encrypted) {
    throw new Error('Encrypted backup archive failed SHA-256 integrity check');
  }

  const iv = archiveBuf.subarray(0, 12);
  const authTag = archiveBuf.subarray(12, 28);
  const ciphertext = archiveBuf.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const plainBuf = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

  const actualPlainHash = crypto.createHash('sha256').update(plainBuf).digest('hex');
  if (actualPlainHash !== manifest.sha256Plaintext) {
    throw new Error('Decrypted backup failed SHA-256 plaintext verification');
  }

  fs.mkdirSync(path.dirname(targetDbPath), { recursive: true });
  fs.writeFileSync(targetDbPath, plainBuf);

  const restoredDb = openDatabase(targetDbPath);
  try {
    const integrity = restoredDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    const fkRows = restoredDb.prepare('PRAGMA foreign_key_check').all();
    const verRow = restoredDb.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number } | undefined;
    return {
      restored: true,
      integrityOk: integrity?.integrity_check === 'ok',
      fkViolations: fkRows.length,
      schemaVersion: Number(verRow?.v || 0),
    };
  } finally {
    restoredDb.close();
  }
}

export function rotateBackups(backupDir: string, keepCount = 14) {
  const manifests = fs
    .readdirSync(backupDir)
    .filter((f) => f.endsWith('.manifest.json'))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  for (const old of manifests.slice(keepCount)) {
    const base = old.name.replace(/\.manifest\.json$/, '');
    const mPath = path.join(backupDir, `${base}.manifest.json`);
    const ePath = path.join(backupDir, `${base}.enc`);
    if (fs.existsSync(mPath)) fs.unlinkSync(mPath);
    if (fs.existsSync(ePath)) fs.unlinkSync(ePath);
  }
}


export interface OffHostBackupTarget {
  readonly targetName: string;
  upload(archivePath: string, manifestPath: string, manifest: BackupManifest): Promise<{ remoteArchiveUri: string; remoteManifestUri: string }>;
}

export async function syncBackupToOffHost(
  archivePath: string,
  manifestPath: string,
  manifest: BackupManifest,
  target: OffHostBackupTarget
): Promise<{ synced: boolean; remoteArchiveUri?: string; remoteManifestUri?: string; error?: string }> {
  try {
    const res = await target.upload(archivePath, manifestPath, manifest);
    return { synced: true, ...res };
  } catch (err: any) {
    return { synced: false, error: err?.message || 'Off-host backup upload failed' };
  }
}
