import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_VERSION = 1;

export class MissingEncryptionKeyError extends Error {
  constructor() {
    super('CREDENTIALS_ENCRYPTION_KEY environment variable is required to encrypt or decrypt sensitive credentials.');
    this.name = 'MissingEncryptionKeyError';
  }
}

export interface EncryptedPayload {
  encryptedValue: string;
  iv: string;
  authTag: string;
  keyVersion: number;
}

/**
 * Derives a 32-byte AES-256 key from CREDENTIALS_ENCRYPTION_KEY.
 * Fails explicitly if the env var is missing or empty — never falls back to a hardcoded key or plaintext.
 */
function getEncryptionKey(envKey?: string): Buffer {
  const raw = (envKey ?? process.env.CREDENTIALS_ENCRYPTION_KEY ?? '').trim();
  if (!raw) {
    throw new MissingEncryptionKeyError();
  }
  // Support 64-char hex key directly, otherwise derive a 32-byte key via SHA-256
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function hasEncryptionKey(envKey?: string): boolean {
  const raw = (envKey ?? process.env.CREDENTIALS_ENCRYPTION_KEY ?? '').trim();
  return raw.length > 0;
}

/**
 * Encrypts a plaintext secret using AES-256-GCM with a random 12-byte IV.
 */
export function encryptSecret(plaintext: string, envKey?: string): EncryptedPayload {
  const key = getEncryptionKey(envKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedValue: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion: KEY_VERSION,
  };
}

/**
 * Decrypts an AES-256-GCM payload. Throws if key is missing or auth tag fails.
 */
export function decryptSecret(payload: Omit<EncryptedPayload, 'keyVersion'>, envKey?: string): string {
  const key = getEncryptionKey(envKey);
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.encryptedValue, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Produces a non-reversible masked preview (e.g., "sk-p•••••9a2f") for UI display.
 */
export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length < 8) return '••••••••';
  return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
}

/**
 * Checks whether an incoming string is a masked placeholder rather than a new secret.
 */
export function isMaskedPlaceholder(value: string): boolean {
  return value.includes('••••');
}
