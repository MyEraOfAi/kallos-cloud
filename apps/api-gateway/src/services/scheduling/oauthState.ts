import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../db.js';
import { encryptSecret, decryptSecret } from '../crypto.js';
import type { CalendarProviderName, OAuthTokenSet } from './types.js';

export interface OAuthStatePayload {
  orgId: string;
  provider: CalendarProviderName;
  userId: string;
  redirectUri: string;
  enableBookingWrite: boolean;
  codeVerifier?: string;
  nonce: string;
  exp: number;
}

const consumedNonces = new Set<string>();

function getStateSecret(): Buffer {
  const raw = (process.env.CREDENTIALS_ENCRYPTION_KEY || process.env.SUPABASE_JWT_SECRET || '').trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CREDENTIALS_ENCRYPTION_KEY or SUPABASE_JWT_SECRET is required in production for OAuth state signing.');
    }
    return crypto.createHash('sha256').update('dev-oauth-state-fallback', 'utf8').digest();
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function createSignedOAuthState(input: {
  orgId: string;
  provider: CalendarProviderName;
  userId: string;
  redirectUri: string;
  enableBookingWrite: boolean;
  codeVerifier?: string;
}): string {
  const payload: OAuthStatePayload = {
    ...input,
    nonce: crypto.randomUUID(),
    exp: Date.now() + 10 * 60_000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getStateSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAndConsumeOAuthState(stateToken: string): OAuthStatePayload {
  const parts = String(stateToken || '').split('.');
  if (parts.length !== 2) {
    throw new Error('Invalid OAuth state format');
  }
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', getStateSecret()).update(encoded).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new Error('OAuth state signature mismatch');
  }
  const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OAuthStatePayload;
  if (!payload.exp || Date.now() > payload.exp) {
    throw new Error('OAuth state expired');
  }
  if (consumedNonces.has(payload.nonce)) {
    throw new Error('OAuth state already consumed (replay detected)');
  }
  consumedNonces.add(payload.nonce);
  return payload;
}

export function storeCalendarConnection(
  orgId: string,
  provider: CalendarProviderName,
  tokens: OAuthTokenSet,
  target: { selectedCalendarId?: string; selectedCalendarName?: string } = {},
  targetDb: DatabaseSync = db
) {
  const id = `cal_${crypto.randomUUID()}`;
  const encAccess = JSON.stringify(encryptSecret(tokens.accessToken));
  const encRefresh = tokens.refreshToken ? JSON.stringify(encryptSecret(tokens.refreshToken)) : null;

  targetDb
    .prepare(
      `INSERT INTO calendar_connections
       (id, organization_id, provider, account_label, provider_account_id, selected_calendar_id, selected_calendar_name,
        scopes_json, encrypted_access_token, encrypted_refresh_token, token_expires_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'connected')`
    )
    .run(
      id,
      orgId,
      provider,
      tokens.accountLabel || `${provider} account`,
      tokens.providerAccountId || null,
      target.selectedCalendarId || null,
      target.selectedCalendarName || null,
      JSON.stringify(tokens.scopes || []),
      encAccess,
      encRefresh,
      tokens.expiresAt || null
    );

  return sanitizeConnectionRow(
    targetDb.prepare('SELECT * FROM calendar_connections WHERE id = ?').get(id) as Record<string, any>
  );
}

export function sanitizeConnectionRow(row: Record<string, any>) {
  if (!row) return null;
  let scopes: string[] = [];
  try {
    scopes = JSON.parse(row.scopes_json || '[]');
  } catch {
    scopes = [];
  }
  return {
    id: row.id,
    organizationId: row.organization_id,
    provider: row.provider,
    accountLabel: row.account_label,
    providerAccountId: row.provider_account_id,
    selectedCalendarId: row.selected_calendar_id,
    selectedCalendarName: row.selected_calendar_name,
    scopes,
    tokenExpiresAt: row.token_expires_at,
    status: row.status,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getDecryptedConnectionTokens(
  orgId: string,
  connectionId: string,
  targetDb: DatabaseSync = db
): { accessToken: string; refreshToken: string | null; expiresAt: string | null; scopes: string[] } | null {
  const row = targetDb
    .prepare(
      `SELECT encrypted_access_token, encrypted_refresh_token, token_expires_at, scopes_json, status
       FROM calendar_connections
       WHERE id = ? AND organization_id = ?`
    )
    .get(connectionId, orgId) as
    | {
        encrypted_access_token: string;
        encrypted_refresh_token: string | null;
        token_expires_at: string | null;
        scopes_json: string;
        status: string;
      }
    | undefined;

  if (!row || row.status === 'disconnected' || row.status === 'revoked') return null;

  const accessToken = decryptSecret(JSON.parse(row.encrypted_access_token));
  const refreshToken = row.encrypted_refresh_token ? decryptSecret(JSON.parse(row.encrypted_refresh_token)) : null;
  let scopes: string[] = [];
  try {
    scopes = JSON.parse(row.scopes_json || '[]');
  } catch {
    scopes = [];
  }
  return { accessToken, refreshToken, expiresAt: row.token_expires_at, scopes };
}

export function updateConnectionTokens(
  orgId: string,
  connectionId: string,
  tokens: OAuthTokenSet,
  targetDb: DatabaseSync = db
) {
  const encAccess = JSON.stringify(encryptSecret(tokens.accessToken));
  const encRefresh = tokens.refreshToken ? JSON.stringify(encryptSecret(tokens.refreshToken)) : null;

  targetDb
    .prepare(
      `UPDATE calendar_connections
       SET encrypted_access_token = ?,
           encrypted_refresh_token = COALESCE(?, encrypted_refresh_token),
           token_expires_at = ?,
           status = 'connected',
           last_error = NULL,
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(encAccess, encRefresh, tokens.expiresAt || null, connectionId, orgId);
}

export function disconnectCalendarConnection(
  orgId: string,
  connectionId: string,
  targetDb: DatabaseSync = db
): boolean {
  const res = targetDb
    .prepare(
      `UPDATE calendar_connections
       SET status = 'disconnected',
           encrypted_access_token = '{}',
           encrypted_refresh_token = NULL,
           updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`
    )
    .run(connectionId, orgId);
  return Number(res.changes) > 0;
}
