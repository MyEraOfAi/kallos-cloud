import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type { DatabaseSync } from 'node:sqlite';
import { db, initDatabase } from './services/db.js';
import { isSupabaseLive } from './services/supabase.js';
import { leadsRouter } from './routes/leads.js';
import { agentsRouter } from './routes/agents.js';
import { callsRouter } from './routes/calls.js';
import { billingRouter } from './routes/billing.js';
import { whatsappRouter } from './routes/whatsapp.js';
import { telephonyRouter } from './routes/telephony.js';
import { createSettingsRouter } from './routes/settings.js';
import { createCampaignsRouter } from './routes/campaigns.js';
import { createVoiceRouter } from './routes/voice.js';

dotenv.config();

export function createApp(targetDb: DatabaseSync = db): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health Check Endpoint
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'kallos-api-gateway',
      version: '1.0.0',
      database: isSupabaseLive ? 'sqlite+supabase' : 'sqlite-embedded',
      carrierTrunk: process.env.EXOTEL_VIRTUAL_NUMBER || '+918045678901',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Routes
  app.use('/api/v1/leads', leadsRouter);
  app.use('/api/v1/agents', agentsRouter);
  app.use('/api/v1/calls', callsRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/whatsapp', whatsappRouter);
  app.use('/api/v1/telephony', telephonyRouter);
  app.use('/api/v1/settings', createSettingsRouter(targetDb));
  app.use('/api/v1/campaigns', createCampaignsRouter(targetDb));
  app.use('/api/v1/voice', createVoiceRouter({ targetDb }));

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

const connectedClients = new Set<WebSocket>();

// Helper to broadcast live telemetry to any connected frontend cockpit
export function broadcastTelemetry(event: { type: string; payload: any }) {
  const data = JSON.stringify(event);
  for (const client of connectedClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  initDatabase(db);
  const app = createApp(db);
  const PORT = Number(process.env.PORT) || 3001;

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/telemetry' });

  wss.on('connection', (ws: WebSocket) => {
    connectedClients.add(ws);
    console.log(`[WebSocket] Live telemetry dashboard connected. Total listeners: ${connectedClients.size}`);

    ws.send(JSON.stringify({
      type: 'CONNECTION_READY',
      message: 'Subscribed to real-time KallOS carrier telemetry stream',
      timestamp: new Date().toISOString(),
    }));

    ws.on('close', () => {
      connectedClients.delete(ws);
      console.log(`[WebSocket] Telemetry dashboard disconnected. Total listeners: ${connectedClients.size}`);
    });
  });

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`KallOS API Gateway running on http://localhost:${PORT}`);
    console.log(`WebSocket Telemetry listening on ws://localhost:${PORT}/ws/telemetry`);
    console.log(`Database: Embedded SQLite (WAL + Migrations)`);
    console.log(`=======================================================`);
  });
}
