import { Router, Request, Response } from 'express';
import https from 'https';
import type { DatabaseSync } from 'node:sqlite';
import { db, getDecryptedCredential, getAgentById } from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';

const ALLOWED_LANGUAGES = new Set(['hinglish', 'hindi', 'telugu', 'tamil', 'kannada']);
const ALLOWED_PROVIDERS = new Set(['auto', 'sarvam', 'openai', 'google', 'edge']);
const ALLOWED_AUDIO_TYPES = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav']);
const MAX_TEXT_LENGTH = 1000;

export interface VoiceRouterOptions {
  voiceEngineUrl?: string;
  targetDb?: DatabaseSync;
  timeoutMs?: number;
  rateLimitMax?: number;
  jwtOpts?: JwtVerificationOptions;
}

export function createVoiceRouter(options: VoiceRouterOptions = {}): Router {
  const router: Router = Router();
  const voiceEngineUrl = (options.voiceEngineUrl || process.env.VOICE_ENGINE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const targetDb = options.targetDb || db;
  const timeoutMs = options.timeoutMs ?? 12000;
  const rateLimitMax = options.rateLimitMax ?? 60;

  const requireAuth = createAuthMiddleware(options.jwtOpts || {});
  const requireOrg = createOrgMiddleware(targetDb);

  // Per-organization + user rate limiter
  const rateWindows = new Map<string, { count: number; resetAt: number }>();

  function checkRateLimit(scopeKey: string): boolean {
    const now = Date.now();
    const entry = rateWindows.get(scopeKey);
    if (!entry || now > entry.resetAt) {
      rateWindows.set(scopeKey, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= rateLimitMax) {
      return false;
    }
    entry.count += 1;
    return true;
  }

  function getOrgOpenAiKey(orgId: string): string {
    try {
      const stored = getDecryptedCredential(orgId, 'openaiApiKey', targetDb);
      if (stored) return stored;
    } catch {
      // Ignore missing encryption key on read fallback
    }
    return process.env.OPENAI_API_KEY || '';
  }

  // Sanitized public health endpoint (no secrets, no tenant data)
  router.get('/health', async (_req: Request, res: Response) => {
    const start = Date.now();
    try {
      const upstream = await fetch(`${voiceEngineUrl}/health`, {
        signal: AbortSignal.timeout(Math.min(timeoutMs, 4000)),
      });
      if (!upstream.ok) {
        return res.status(503).json({
          status: 'degraded',
          voiceEngineAvailable: false,
          latencyMs: Date.now() - start,
          message: 'Voice synthesis service returned an error',
        });
      }
      const data: any = await upstream.json();
      return res.json({
        status: data?.status || 'healthy',
        voiceEngineAvailable: true,
        latencyMs: Date.now() - start,
        providers: data?.providers || {},
        supportedLanguages: data?.supported_languages || Array.from(ALLOWED_LANGUAGES),
      });
    } catch {
      return res.status(503).json({
        status: 'unavailable',
        voiceEngineAvailable: false,
        latencyMs: Date.now() - start,
        message: 'Voice synthesis service is currently unreachable',
      });
    }
  });

  // Sanitized public capability registry
  router.get('/voices', async (_req: Request, res: Response) => {
    try {
      const upstream = await fetch(`${voiceEngineUrl}/api/voices`, {
        signal: AbortSignal.timeout(Math.min(timeoutMs, 4000)),
      });
      if (!upstream.ok) {
        return res.status(502).json({ error: 'Unable to fetch voice registry' });
      }
      const data = await upstream.json();
      return res.json(data);
    } catch {
      return res.status(503).json({ error: 'Voice synthesis service is currently unreachable' });
    }
  });

  // Protected Tenant-Scoped TTS Synthesis
  router.post('/tts', requireAuth, requireOrg, requirePermission('voice:synthesize'), async (req: AuthenticatedRequest, res: Response) => {
    const scopeKey = `org:${req.orgId}:user:${req.user!.userId}`;
    if (!checkRateLimit(scopeKey)) {
      return res.status(429).json({ error: 'Organization rate limit exceeded. Please wait before requesting more audio.' });
    }

    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const language = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'hinglish';
    const provider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : 'auto';
    const speed = body.speed !== undefined ? Number(body.speed) : 1.05;
    const allowFallback = body.allowFallback !== false;

    if (typeof body.agentId === 'string' && body.agentId.trim()) {
      const ownedAgent = getAgentById(req.orgId!, body.agentId.trim(), targetDb);
      if (!ownedAgent) {
        return res.status(403).json({ error: 'Agent does not belong to this organization' });
      }
    }

    if (!text) {
      return res.status(400).json({ error: 'Text input must not be empty' });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters` });
    }
    if (!ALLOWED_LANGUAGES.has(language)) {
      return res.status(400).json({ error: `Unsupported language: ${language}` });
    }
    if (!ALLOWED_PROVIDERS.has(provider)) {
      return res.status(400).json({ error: `Unsupported provider: ${provider}` });
    }
    if (Number.isNaN(speed) || speed < 0.5 || speed > 2.0) {
      return res.status(400).json({ error: 'Speed must be between 0.5 and 2.0' });
    }

    const gatewayStart = Date.now();
    try {
      const upstream = await fetch(`${voiceEngineUrl}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          provider,
          speed,
          allow_fallback: allowFallback,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!upstream.ok) {
        let errCode = 'TTS_PROVIDER_FAILURE';
        let errMessage = 'Voice synthesis failed';
        try {
          const errJson: any = await upstream.json();
          if (errJson?.code) errCode = String(errJson.code);
          if (upstream.status === 400 && errJson?.error) errMessage = String(errJson.error);
        } catch {}
        const status = upstream.status === 400 ? 400 : 502;
        return res.status(status).json({ error: errMessage, code: errCode });
      }

      const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AUDIO_TYPES.has(contentType)) {
        return res.status(502).json({ error: 'Voice engine returned an invalid audio format', code: 'INVALID_AUDIO_RESPONSE' });
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (!arrayBuf || arrayBuf.byteLength === 0) {
        return res.status(502).json({ error: 'Voice engine returned empty audio', code: 'EMPTY_AUDIO_RESPONSE' });
      }

      const audioBuffer = Buffer.from(arrayBuf);
      const totalLatencyMs = Date.now() - gatewayStart;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(audioBuffer.length));
      res.setHeader('X-TTS-Provider', upstream.headers.get('x-tts-provider') || provider);
      res.setHeader('X-TTS-Fallback-Used', upstream.headers.get('x-tts-fallback-used') || 'false');
      res.setHeader('X-TTS-Latency-Ms', String(totalLatencyMs));
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(audioBuffer);
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        return res.status(504).json({ error: 'Voice synthesis request timed out', code: 'TTS_TIMEOUT' });
      }
      return res.status(503).json({ error: 'Voice synthesis service is currently unavailable', code: 'VOICE_ENGINE_UNAVAILABLE' });
    }
  });

  // Protected Tenant-Scoped Conversational Intelligence
  router.post('/respond', requireAuth, requireOrg, requirePermission('voice:respond'), async (req: AuthenticatedRequest, res: Response) => {
    const { message, agent, history } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    if (agent?.id && typeof agent.id === 'string') {
      const ownedAgent = getAgentById(req.orgId!, agent.id, targetDb);
      if (!ownedAgent) {
        return res.status(403).json({ error: 'Agent does not belong to this organization' });
      }
    }

    const userText = message.toLowerCase();
    const lang = (agent?.language || 'hinglish').toLowerCase();
    const openaiKey = getOrgOpenAiKey(req.orgId!);

    if (openaiKey && openaiKey.startsWith('sk-') && !openaiKey.includes('placeholder')) {
      try {
        const messages = [
          {
            role: 'system',
            content:
              agent?.system_prompt ||
              'You are Priya, a senior Indian telecalling sales closer. Be concise (max 2 sentences), natural, warm, and speak in Indian conversational cadence.',
          },
          ...(Array.isArray(history) ? history.slice(-10) : []),
          { role: 'user', content: message.trim() },
        ];

        const completion = await callOpenAIChat(openaiKey, messages);
        if (completion) {
          return res.json({
            reply: completion,
            provider: 'openai-gpt-4o-mini',
            language: lang,
          });
        }
      } catch {}
    }

    let reply =
      'The corner 3BHK units start from 1.35 Cr all-inclusive with private terrace access. Would Saturday at 11:30 AM work for an in-person walkthrough?';

    if (userText.includes('price') || userText.includes('cost') || userText.includes('kitna') || userText.includes('rate') || userText.includes('budget')) {
      if (lang.includes('telugu')) {
        reply = 'Gated community units 85 Lakhs nundi start avutayi andi. Meeru direct site visit plan cheyochha?';
      } else if (lang.includes('hindi')) {
        reply = 'Hamare 3BHK apartments 1.35 Crore all-inclusive se start hote hain. Saturday 11:30 AM walkthrough finalize karein?';
      } else {
        reply = 'Our corner 3BHK apartments start at 1.35 Crore all-inclusive with double parking. Shall we schedule a site walkthrough this Saturday?';
      }
    } else if (userText.includes('yes') || userText.includes('sure') || userText.includes('saturday') || userText.includes('haan') || userText.includes('theek') || userText.includes('confirm')) {
      if (lang.includes('telugu')) {
        reply = 'Chala santosham andi! Weekend visit pass mariyu location pin nenu mee WhatsApp ki pampistunnanu. Dhanyavadalu!';
      } else if (lang.includes('hindi')) {
        reply = 'Bahut badhiya! Maine Saturday 11:30 AM ka slot reserve kar diya hai aur location gate pass aapke WhatsApp par bhej diya hai. Shubh din!';
      } else {
        reply = 'Perfect! I have confirmed your appointment for Saturday 11:30 AM and dispatched the digital gate pass to your WhatsApp. Looking forward to hosting you!';
      }
    } else if (userText.includes('no') || userText.includes('busy') || userText.includes('later') || userText.includes('baad') || userText.includes('driving')) {
      if (lang.includes('telugu')) {
        reply = 'Sare andi, mee time ki dhanyavadalu. Ee brochures mee WhatsApp lo share chesamu, meere chuskondi.';
      } else if (lang.includes('hindi')) {
        reply = 'Koi baat nahi sir, main samajh sakti hoon. Maine property brochure aapke WhatsApp par bhej di hai, jab time mile tab dekhiyega.';
      } else {
        reply = 'Completely understand! I have dropped the complete PDF brochure and pricing sheets on your WhatsApp so you can review at your convenience. Have a great day!';
      }
    }

    return res.json({
      reply,
      provider: 'kallos-heuristic-closer',
      language: lang,
    });
  });

  return router;
}

export const voiceRouter: Router = createVoiceRouter();

function callOpenAIChat(apiKey: string, messages: any[]): Promise<string | null> {
  return new Promise((resolve) => {
    const payload = JSON.stringify({
      model: 'gpt-4o-mini',
      messages,
      max_tokens: 90,
      temperature: 0.6,
    });

    const req = https.request(
      {
        hostname: 'api.openai.com',
        path: '/v1/chat/completions',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 5000,
      },
      (res) => {
        let body = '';
        res.on('data', (d) => (body += d));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve(parsed.choices?.[0]?.message?.content?.trim() || null);
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });

    req.write(payload);
    req.end();
  });
}
