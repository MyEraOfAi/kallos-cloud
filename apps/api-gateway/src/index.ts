import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { initDatabase } from './services/db.js';
import { isSupabaseLive } from './services/supabase.js';
import { leadsRouter } from './routes/leads.js';
import { agentsRouter } from './routes/agents.js';
import { callsRouter } from './routes/calls.js';
import { billingRouter } from './routes/billing.js';
import { whatsappRouter } from './routes/whatsapp.js';
import { telephonyRouter } from './routes/telephony.js';
import { settingsRouter } from './routes/settings.js';
import { voiceRouter } from './routes/voice.js';

dotenv.config();

// Initialize Embedded Database for Real Client Data Persistence
initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Check Endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'healthy',
    service: 'kallos-api-gateway',
    version: '1.0.0',
    database: isSupabaseLive ? 'supabase-connected' : 'sandbox-local',
    carrierTrunk: process.env.EXOTEL_VIRTUAL_NUMBER || '+918045678901',
    timestamp: new Date().toISOString()
  });
});

// Mount Routes
app.use('/api/v1/leads', leadsRouter);
app.use('/api/v1/agents', agentsRouter);
app.use('/api/v1/calls', callsRouter);
app.use('/api/v1/billing', billingRouter);
app.use('/api/v1/whatsapp', whatsappRouter);
app.use('/api/v1/telephony', telephonyRouter);
app.use('/api/v1/settings', settingsRouter);
app.use('/api/v1/voice', voiceRouter);

// Create HTTP Server & Attach WebSocket for Live Telemetry
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/telemetry' });

const connectedClients = new Set<WebSocket>();

wss.on('connection', (ws: WebSocket) => {
  connectedClients.add(ws);
  console.log(`[WebSocket] Live telemetry dashboard connected. Total listeners: ${connectedClients.size}`);

  ws.send(JSON.stringify({
    type: 'CONNECTION_READY',
    message: 'Subscribed to real-time KallOS carrier telemetry stream',
    timestamp: new Date().toISOString()
  }));

  ws.on('close', () => {
    connectedClients.delete(ws);
    console.log(`[WebSocket] Telemetry dashboard disconnected. Total listeners: ${connectedClients.size}`);
  });
});

// Helper to broadcast live telemetry to any connected frontend cockpit
export function broadcastTelemetry(event: { type: string; payload: any }) {
  const data = JSON.stringify(event);
  for (const client of connectedClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 KallOS API Gateway running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket Telemetry listening on ws://localhost:${PORT}/ws/telemetry`);
  console.log(`🗄️ Database: ${isSupabaseLive ? 'PostgreSQL Mumbai (Supabase Live)' : 'Local Sandbox'}`);
  console.log(`=======================================================`);
});
