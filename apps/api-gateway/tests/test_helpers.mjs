import crypto from 'node:crypto';

export const TEST_JWT_SECRET = 'test-supabase-jwt-secret-must-be-at-least-32-chars';

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function signTestJwt(claims = {}, options = {}) {
  const header = { alg: options.alg || 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: claims.sub ?? 'user-1',
    email: claims.email ?? 'owner@org-a.in',
    aud: claims.aud ?? 'authenticated',
    iss: claims.iss ?? 'https://test.supabase.co/auth/v1',
    exp: claims.exp ?? now + 3600,
    ...claims,
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  if (header.alg === 'none') {
    return `${signingInput}.unsigned`;
  }
  const sig = crypto.createHmac('sha256', options.secret || TEST_JWT_SECRET).update(signingInput).digest();
  return `${signingInput}.${b64url(sig)}`;
}

export const TEST_JWT_OPTS = {
  jwtSecret: TEST_JWT_SECRET,
  supabaseUrl: 'https://test.supabase.co',
  audience: 'authenticated',
};
