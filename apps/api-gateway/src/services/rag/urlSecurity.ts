import dns from 'dns/promises';
import net from 'net';

export class SsrfBlockedError extends Error {
  status = 403;
  code = 'SSRF_BLOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  if (cleaned.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleaned.slice(7));
  }

  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fe80:')) return true; // link-local
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // ULA
    if (cleaned.startsWith('ff')) return true; // multicast
    return false;
  }

  return true; // Unknown IP format -> block
}

export type DnsLookupFn = (hostname: string) => Promise<{ address: string }[]>;

export async function validateSafePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = (h) => dns.lookup(h, { all: true })
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfBlockedError('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError('Only http and https URLs are permitted');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new SsrfBlockedError('Local and internal hostnames are forbidden');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new SsrfBlockedError('Private or reserved IP addresses are forbidden');
    }
    return parsed;
  }

  let records: { address: string }[];
  try {
    records = await dnsLookup(host);
  } catch {
    throw new SsrfBlockedError('Unable to resolve target hostname');
  }

  if (!records || records.length === 0) {
    throw new SsrfBlockedError('Target hostname resolved to no addresses');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new SsrfBlockedError(`Resolved IP ${rec.address} is private or reserved`);
    }
  }

  return parsed;
}

export async function fetchSafePublicUrl(
  rawUrl: string,
  options: {
    dnsLookup?: DnsLookupFn;
    fetchFn?: typeof fetch;
    maxRedirects?: number;
    maxBytes?: number;
    timeoutMs?: number;
  } = {}
): Promise<{ finalUrl: string; contentType: string; body: string }> {
  const maxRedirects = options.maxRedirects ?? 3;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024; // 2 MB
  const timeoutMs = options.timeoutMs ?? 5000;
  const fetchFn = options.fetchFn || fetch;

  let currentUrl = (await validateSafePublicUrl(rawUrl, options.dnsLookup)).toString();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetchFn(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': 'KallOS-KnowledgeBot/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new SsrfBlockedError('Redirect response missing Location header');
      }
      if (hop === maxRedirects) {
        throw new SsrfBlockedError('Too many redirects');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = (await validateSafePublicUrl(nextUrl, options.dnsLookup)).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`URL returned HTTP ${res.status}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error(`Response exceeds maximum size of ${maxBytes} bytes`);
    }

    const contentType = (res.headers.get('content-type') || 'text/plain').toLowerCase();
    return {
      finalUrl: currentUrl,
      contentType,
      body: buf.toString('utf8'),
    };
  }

  throw new SsrfBlockedError('Exceeded maximum redirect hops');
}
