import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { openDatabase, initDatabase } from '../dist/services/db.js';
import { createVoiceRouter } from '../dist/routes/voice.js';

async function startMockPythonEngine(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, url: `http://127.0.0.1:${addr.port}` };
}

async function startGatewayWithVoiceUrl(voiceEngineUrl, opts = {}) {
  const db = openDatabase(':memory:');
  initDatabase(db, ':memory:');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/voice', createVoiceRouter({ voiceEngineUrl, targetDb: db, ...opts }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, db, baseUrl: `http://127.0.0.1:${addr.port}` };
}

test('Node Voice Gateway: valid TTS pass-through, health, and validation', async () => {
  const fakeAudio = Buffer.from('ID3-FAKE-MP3-BYTES');
  const mockPy = await startMockPythonEngine((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy', providers: { google_tts: 'available' }, supported_languages: ['hinglish'] }));
      return;
    }
    if (req.url === '/api/tts') {
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'X-TTS-Provider': 'google',
        'X-TTS-Fallback-Used': 'false',
      });
      res.end(fakeAudio);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const gw = await startGatewayWithVoiceUrl(mockPy.url);
  try {
    const hRes = await fetch(`${gw.baseUrl}/api/v1/voice/health`);
    assert.equal(hRes.status, 200);
    const hJson = await hRes.json();
    assert.equal(hJson.voiceEngineAvailable, true);

    // Validation: empty text
    const badRes = await fetch(`${gw.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ', language: 'hinglish' }),
    });
    assert.equal(badRes.status, 400);

    // Validation: unsupported provider
    const badProv = await fetch(`${gw.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', provider: 'http://evil.internal' }),
    });
    assert.equal(badProv.status, 400);

    // Valid TTS synthesis
    const ttsRes = await fetch(`${gw.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Namaste Rahul ji', language: 'hinglish' }),
    });
    assert.equal(ttsRes.status, 200);
    assert.equal(ttsRes.headers.get('content-type'), 'audio/mpeg');
    assert.equal(ttsRes.headers.get('x-tts-provider'), 'google');
    const buf = Buffer.from(await ttsRes.arrayBuffer());
    assert.deepEqual(buf, fakeAudio);
  } finally {
    await new Promise((r) => gw.server.close(r));
    await new Promise((r) => mockPy.server.close(r));
    gw.db.close();
  }
});

test('Node Voice Gateway: handles malformed response, upstream failure, timeout, unavailable, and rate limit', async () => {
  // 1. Malformed content-type
  const mockMalformed = await startMockPythonEngine((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html>not audio</html>');
  });
  const gw1 = await startGatewayWithVoiceUrl(mockMalformed.url, { rateLimitMax: 2 });
  try {
    const r1 = await fetch(`${gw1.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(r1.status, 502);
    assert.equal((await r1.json()).code, 'INVALID_AUDIO_RESPONSE');

    // Second request ok for rate limit count
    await fetch(`${gw1.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });

    // Third request triggers 429 rate limit
    const r3 = await fetch(`${gw1.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(r3.status, 429);
  } finally {
    await new Promise((r) => gw1.server.close(r));
    await new Promise((r) => mockMalformed.server.close(r));
    gw1.db.close();
  }

  // 2. Timeout handling
  const mockSlow = await startMockPythonEngine((_req, _res) => {
    // Intentionally never respond
  });
  const gwSlow = await startGatewayWithVoiceUrl(mockSlow.url, { timeoutMs: 120 });
  try {
    const rTimeout = await fetch(`${gwSlow.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(rTimeout.status, 504);
    assert.equal((await rTimeout.json()).code, 'TTS_TIMEOUT');
  } finally {
    await new Promise((r) => gwSlow.server.close(r));
    await new Promise((r) => mockSlow.server.close(r));
    gwSlow.db.close();
  }

  // 3. Python service unavailable (closed port)
  const gwDown = await startGatewayWithVoiceUrl('http://127.0.0.1:59999');
  try {
    const rHealth = await fetch(`${gwDown.baseUrl}/api/v1/voice/health`);
    assert.equal(rHealth.status, 503);
    const rTts = await fetch(`${gwDown.baseUrl}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello' }),
    });
    assert.equal(rTts.status, 503);
    const errBody = await rTts.json();
    assert.equal(errBody.code, 'VOICE_ENGINE_UNAVAILABLE');
    assert.ok(!JSON.stringify(errBody).includes('59999'));
  } finally {
    await new Promise((r) => gwDown.server.close(r));
    gwDown.db.close();
  }
});
