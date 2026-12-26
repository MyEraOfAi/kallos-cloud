import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type { DatabaseSync } from 'node:sqlite';
import { db, initDatabase, openDatabase } from './services/db.js';
import { uploadEncryptedBackupOffhost, verifyOffhostBackupRestore, autoRestoreFromOffhostIfEmpty } from './services/offhostBackupService.js';
import { encryptSecret, decryptSecret } from './services/crypto.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { isSupabaseLive } from './services/supabase.js';
import { verifySupabaseJwt, JwtVerificationOptions } from './services/jwt.js';
import { getMembership } from './services/tenants.js';
import { createLeadsRouter } from './routes/leads.js';
import { createAgentsRouter } from './routes/agents.js';
import { createCallsRouter } from './routes/calls.js';
import { createBillingRouter } from './routes/billing.js';
import { createBillingWebhooksRouter } from './routes/billingWebhooks.js';
import { createWhatsappRouter } from './routes/whatsapp.js';
import { createTelephonyRouter } from './routes/telephony.js';
import { createWebhooksRouter } from './routes/webhooks.js';
import { createSettingsRouter } from './routes/settings.js';
import { createCampaignsRouter } from './routes/campaigns.js';
import { createVoiceRouter } from './routes/voice.js';
import { createOrgsRouter } from './routes/orgs.js';
import { createKnowledgeRouter } from './routes/knowledge.js';
import { createMemoryRouter } from './routes/memory.js';
import { createSchedulingRouter } from './routes/scheduling.js';
import { createSchedulingWebhooksRouter } from './routes/schedulingWebhooks.js';
import { attachTelephonyMediaWebSocket } from './services/mediaBridge.js';

dotenv.config();

export function createApp(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): express.Express {
  const app = express();
  const metrics = {
    totalRequests: 0,
    totalErrors: 0,
    latencySumMs: 0,
    startedAt: Date.now(),
  };

  // Security headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
    next();
  });

  // Strict CORS allowlist in production; permissive in local dev/test
  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaultTrustedOrigins = new Set([
    'https://kallos-cloud.vercel.app',
    'https://web-opal-kappa-33.vercel.app',
    'https://miraculous-serenity-production-6666843a.up.railway.app',
  ]);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (
          !origin ||
          allowedOrigins.length === 0 ||
          allowedOrigins.includes(origin) ||
          defaultTrustedOrigins.has(origin) ||
          /^https:\/\/kallos-cloud-[a-z0-9-]+-myeraofai\.vercel\.app$/i.test(origin)
        ) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
    })
  );

  // Correlation ID + Structured JSON Logging + Metrics
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqId = String(req.headers['x-request-id'] || crypto.randomUUID());
    res.setHeader('x-request-id', reqId);
    (req as any).requestId = reqId;
    const start = performance.now();

    res.on('finish', () => {
      const durationMs = Number((performance.now() - start).toFixed(2));
      metrics.totalRequests += 1;
      metrics.latencySumMs += durationMs;
      if (res.statusCode >= 500) metrics.totalErrors += 1;
      if (process.env.NODE_ENV !== 'test') {
        console.log(
          JSON.stringify({
            ts: new Date().toISOString(),
            requestId: reqId,
            method: req.method,
            path: req.path,
            status: res.statusCode,
            durationMs,
            orgId: (req as any).orgId || null,
          })
        );
      }
    });
    next();
  });

  app.use(express.json({
    limit: '8mb',
    verify: (req: any, _res, buf) => { req.rawBody = buf.toString('utf8'); }
  }));
  app.use(express.urlencoded({
    extended: true,
    verify: (req: any, _res, buf) => { req.rawBody = buf.toString('utf8'); }
  }));

  // Distinct Liveness, Readiness, Metrics & Legacy Health Endpoints (never expose secrets)
  app.get('/health/live', (_req, res) => {
    res.json({ status: 'alive', service: 'kallos-api-gateway', uptimeSec: Math.floor((Date.now() - metrics.startedAt) / 1000) });
  });

  app.get('/health/ready', (_req, res) => {
    try {
      const row = targetDb.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
      const dbOk = row?.ok === 1;
      let encStatus: 'configured' | 'missing_or_invalid' = 'missing_or_invalid';
      try {
        const probe = encryptSecret('kallos-ready-probe');
        if (decryptSecret(probe) === 'kallos-ready-probe') {
          encStatus = 'configured';
        }
      } catch {
        encStatus = 'missing_or_invalid';
      }
      const ready = dbOk && encStatus === 'configured';
      return res.status(ready ? 200 : 503).json({
        status: ready ? 'ready' : 'not_ready',
        checks: {
          database: dbOk ? 'ok' : 'error',
          encryptionKey: encStatus,
        },
      });
    } catch {
      return res.status(503).json({ status: 'not_ready', checks: { database: 'error' } });
    }
  });

  const requireMetricsAuth = createAuthMiddleware(jwtOpts);
  const requireOpsAuth = (req: Request, res: Response, next: NextFunction) => {
    const metricsToken = (process.env.METRICS_TOKEN || '').trim();
    const authHeader = String(req.headers.authorization || '');
    if (metricsToken && authHeader.startsWith('Bearer ')) {
      const presented = authHeader.slice('Bearer '.length).trim();
      if (
        presented.length === metricsToken.length &&
        crypto.timingSafeEqual(Buffer.from(presented, 'utf8'), Buffer.from(metricsToken, 'utf8'))
      ) {
        return next();
      }
    }
    return requireMetricsAuth(req as any, res, next);
  };

  app.get('/metrics', requireOpsAuth, (_req, res) => {
    const avgLatencyMs = metrics.totalRequests > 0 ? Number((metrics.latencySumMs / metrics.totalRequests).toFixed(2)) : 0;
    res.json({
      uptimeSec: Math.floor((Date.now() - metrics.startedAt) / 1000),
      totalRequests: metrics.totalRequests,
      totalErrors: metrics.totalErrors,
      avgLatencyMs,
      memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    });
  });

  app.post('/api/v1/backups/offhost', requireOpsAuth, async (_req, res, next) => {
    try {
      const result = await uploadEncryptedBackupOffhost(targetDb);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/backups/verify-restore', requireOpsAuth, async (_req, res, next) => {
    try {
      const result = await verifyOffhostBackupRestore();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Public Health Check Endpoint (no secrets, no tenant data)
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'kallos-api-gateway',
      version: '1.1.0',
      database: isSupabaseLive ? 'sqlite+supabase-auth' : 'sqlite-embedded',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Tenant-Scoped & Protected Routes
  app.use('/api/v1/orgs', createOrgsRouter(targetDb, jwtOpts));
  app.use('/api/v1/leads', createLeadsRouter(targetDb, jwtOpts));
  app.use('/api/v1/agents', createAgentsRouter(targetDb, jwtOpts));
  app.use('/api/v1/calls', createCallsRouter(targetDb, jwtOpts));
  app.use('/api/v1/billing', createBillingRouter({ targetDb, jwtOpts }));
  app.use('/api/v1/billing-webhooks', createBillingWebhooksRouter({ targetDb }));
  app.use('/api/v1/whatsapp', createWhatsappRouter(targetDb, jwtOpts));
  app.use('/api/v1/telephony', createTelephonyRouter({ targetDb, jwtOpts }));
  app.use('/api/v1/webhooks', createWebhooksRouter({
    targetDb,
    onCallUpdated: (orgId, call) => broadcastTelemetry(orgId, { type: 'CALL_STATUS_UPDATED', payload: call }),
  }));
  app.use('/api/v1/settings', createSettingsRouter(targetDb, jwtOpts));
  app.use('/api/v1/campaigns', createCampaignsRouter(targetDb, jwtOpts));
  app.use('/api/v1/knowledge-bases', createKnowledgeRouter({ targetDb, jwtOpts }));
  app.use('/api/v1/memory', createMemoryRouter(targetDb, jwtOpts));
  app.use('/api/v1/scheduling', createSchedulingRouter({ targetDb, jwtOpts }));
  app.use('/api/v1/scheduling-webhooks', createSchedulingWebhooksRouter({ targetDb }));
  app.use('/api/v1/voice', createVoiceRouter({ targetDb, jwtOpts }));

  // 404 Handler for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Centralized Error Handler (never leaks stack traces or secret values)
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    const status = typeof err?.status === 'number' ? err.status : 500;
    const message = status < 500 ? err.message : 'Internal server error';
    console.error(`[API Error] ${status}:`, err?.message || err);
    return res.status(status).json({ error: message });
  });

  return app;
}

interface AuthenticatedSocketClient {
  ws: WebSocket;
  orgId: string;
  userId: string;
}

const connectedClients = new Set<AuthenticatedSocketClient>();

export function attachAuthenticatedWebSocket(
  server: http.Server,
  targetDb: DatabaseSync = db,
  jwtOpts: JwtVerificationOptions = {}
): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws/telemetry' });

  wss.on('connection', async (ws: WebSocket, req: http.IncomingMessage) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const queryToken = url.searchParams.get('token') || '';
      const authHeader = req.headers.authorization || '';
      const token = queryToken || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
      const orgId = url.searchParams.get('orgId') || '';

      if (!token || !orgId) {
        ws.close(4001, 'Authentication token and orgId are required');
        return;
      }

      const user = await verifySupabaseJwt(token, jwtOpts);
      const membership = getMembership(orgId, user.userId, targetDb);
      if (!membership) {
        ws.close(4003, 'Forbidden: not a member of this organization');
        return;
      }

      const client: AuthenticatedSocketClient = { ws, orgId, userId: user.userId };
      connectedClients.add(client);

      ws.send(JSON.stringify({
        type: 'CONNECTION_READY',
        organizationId: orgId,
        message: 'Subscribed to tenant-scoped KallOS telemetry stream',
        timestamp: new Date().toISOString(),
      }));

      ws.on('close', () => {
        connectedClients.delete(client);
      });
    } catch {
      ws.close(4001, 'Invalid or expired authentication token');
    }
  });

  return wss;
}

export function broadcastTelemetry(orgId: string, event: { type: string; payload: any }) {
  const data = JSON.stringify(event);
  for (const client of connectedClients) {
    if (client.orgId === orgId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  (async () => {
    const targetDbPath = process.env.DB_PATH || path.resolve(path.dirname(__filename), '../data/kallos_production.sqlite');
    let activeDb: DatabaseSync = db;

    const restored = await autoRestoreFromOffhostIfEmpty(
      targetDbPath,
      () => {
        try {
          const row = activeDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='organizations'").get();
          if (!row) return true;
          const cnt = activeDb.prepare('SELECT COUNT(*) AS c FROM organizations').get() as { c: number } | undefined;
          return !cnt || cnt.c === 0;
        } catch {
          return true;
        }
      },
      () => {
        try { activeDb.close(); } catch {}
      }
    );

    if (restored) {
      activeDb = openDatabase(targetDbPath);
    }

    initDatabase(activeDb);
    const app = createApp(activeDb);
    const PORT = Number(process.env.PORT) || 3001;

    const server = http.createServer(app);
    attachAuthenticatedWebSocket(server, activeDb);
    attachTelephonyMediaWebSocket(server);

    server.listen(PORT, () => {
      console.log(`=======================================================`);
      console.log(`KallOS API Gateway running on http://localhost:${PORT}`);
      console.log(`WebSocket Telemetry (Authenticated) on ws://localhost:${PORT}/ws/telemetry`);
      console.log(`Database: Embedded SQLite (WAL + Tenant-Isolated)`);
      console.log(`=======================================================`);
    });
  })();
}
