import crypto from 'crypto';

export interface VerifiedJwtUser {
  userId: string;
  email: string;
  role?: string;
  claims: Record<string, any>;
}

export interface JwtVerificationOptions {
  supabaseUrl?: string;
  jwtSecret?: string;
  audience?: string;
  jwksCache?: Map<string, any>;
  clockToleranceSec?: number;
}

export class JwtVerificationError extends Error {
  status: number;
  code: string;
  constructor(message: string, code = 'INVALID_TOKEN', status = 401) {
    super(message);
    this.name = 'JwtVerificationError';
    this.code = code;
    this.status = status;
  }
}

const ALLOWED_ALGS = new Set(['HS256', 'RS256', 'ES256']);
const globalJwksCache = new Map<string, { keys: any[]; fetchedAt: number }>();

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function fetchJwksKeys(supabaseUrl: string): Promise<any[]> {
  const cleanUrl = supabaseUrl.replace(/\/+$/, '');
  const cached = globalJwksCache.get(cleanUrl);
  if (cached && Date.now() - cached.fetchedAt < 300_000) {
    return cached.keys;
  }

  const res = await fetch(`${cleanUrl}/auth/v1/.well-known/jwks.json`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    throw new JwtVerificationError('Unable to fetch token signing keys', 'JWKS_UNAVAILABLE', 401);
  }
  const data: any = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  globalJwksCache.set(cleanUrl, { keys, fetchedAt: Date.now() });
  return keys;
}

export async function verifySupabaseJwt(
  token: string,
  options: JwtVerificationOptions = {}
): Promise<VerifiedJwtUser> {
  if (!token || typeof token !== 'string') {
    throw new JwtVerificationError('Missing bearer token', 'MISSING_TOKEN');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new JwtVerificationError('Malformed JWT', 'MALFORMED_TOKEN');
  }

  let header: any;
  let payload: any;
  try {
    header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8'));
  } catch {
    throw new JwtVerificationError('Malformed JWT encoding', 'MALFORMED_TOKEN');
  }

  const alg = String(header?.alg || '');
  if (!ALLOWED_ALGS.has(alg)) {
    throw new JwtVerificationError(`Unsupported JWT algorithm: ${alg || 'none'}`, 'UNSUPPORTED_ALG');
  }

  const signingInput = `${parts[0]}.${parts[1]}`;
  const signature = decodeBase64Url(parts[2]);

  const jwtSecret = options.jwtSecret ?? process.env.SUPABASE_JWT_SECRET ?? '';
  const supabaseUrl = (options.supabaseUrl ?? process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');

  if (alg === 'HS256') {
    if (!jwtSecret) {
      throw new JwtVerificationError('HS256 verification key not configured', 'VERIFICATION_KEY_MISSING');
    }
    const expected = crypto.createHmac('sha256', jwtSecret).update(signingInput).digest();
    if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) {
      throw new JwtVerificationError('Invalid token signature', 'INVALID_SIGNATURE');
    }
  } else {
    // Asymmetric RS256 or ES256 via JWKS
    let jwks: any[] = [];
    if (options.jwksCache && options.jwksCache.has('keys')) {
      jwks = options.jwksCache.get('keys');
    } else if (supabaseUrl) {
      jwks = await fetchJwksKeys(supabaseUrl);
    }

    const jwk = jwks.find((k) => !header.kid || k.kid === header.kid);
    if (!jwk) {
      throw new JwtVerificationError('Matching signing key not found', 'UNKNOWN_KID');
    }

    try {
      const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
      const verifyOpts = alg === 'ES256' ? { key: publicKey, dsaEncoding: 'ieee-p1363' as const } : publicKey;
      const valid = crypto.verify('sha256', Buffer.from(signingInput), verifyOpts, signature);
      if (!valid) {
        throw new JwtVerificationError('Invalid token signature', 'INVALID_SIGNATURE');
      }
    } catch (err) {
      if (err instanceof JwtVerificationError) throw err;
      throw new JwtVerificationError('Token signature verification failed', 'INVALID_SIGNATURE');
    }
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const tolerance = options.clockToleranceSec ?? 5;

  if (typeof payload.exp !== 'number') {
    throw new JwtVerificationError('Token missing exp claim', 'MISSING_EXP');
  }
  if (nowSec - tolerance >= payload.exp) {
    throw new JwtVerificationError('Token expired', 'TOKEN_EXPIRED');
  }
  if (typeof payload.nbf === 'number' && nowSec + tolerance < payload.nbf) {
    throw new JwtVerificationError('Token not yet valid', 'TOKEN_NOT_ACTIVE');
  }

  if (supabaseUrl) {
    const expectedIss = `${supabaseUrl}/auth/v1`;
    if (payload.iss !== expectedIss) {
      throw new JwtVerificationError('Invalid token issuer', 'INVALID_ISSUER');
    }
  }

  const expectedAud = options.audience ?? process.env.SUPABASE_JWT_AUDIENCE ?? 'authenticated';
  if (expectedAud) {
    const aud = payload.aud;
    const audMatch = Array.isArray(aud) ? aud.includes(expectedAud) : aud === expectedAud;
    if (!audMatch) {
      throw new JwtVerificationError('Invalid token audience', 'INVALID_AUDIENCE');
    }
  }

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new JwtVerificationError('Token missing subject', 'MISSING_SUB');
  }

  return {
    userId: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    role: typeof payload.role === 'string' ? payload.role : undefined,
    claims: payload,
  };
}
