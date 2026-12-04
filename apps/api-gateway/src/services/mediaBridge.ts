import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import type { DatabaseSync } from 'node:sqlite';
import { db } from './db.js';
import {
  DefaultVoiceOrchestrator,
  LlmOrchestrator,
  OpenAiWhisperSttProvider,
  SttProvider,
  TtsSynthesizer,
  VoiceEngineTtsSynthesizer,
} from './pstnAudioPipeline.js';

// ITU-T G.711 mu-law <-> 16-bit signed linear PCM conversion
const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

export function mulawToPcm16Sample(mulawByte: number): number {
  let m = (~mulawByte) & 0xff;
  const sign = m & 0x80;
  const exponent = (m >> 4) & 0x07;
  const mantissa = m & 0x0f;
  let sample = ((mantissa << 3) + MULAW_BIAS) << exponent;
  sample -= MULAW_BIAS;
  return sign !== 0 ? -sample : sample;
}

export function pcm16ToMulawSample(sample: number): number {
  let s = sample;
  let sign = 0;
  if (s < 0) {
    sign = 0x80;
    s = -s;
  }
  if (s > MULAW_CLIP) s = MULAW_CLIP;
  s += MULAW_BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {}
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return (~(sign | (exponent << 4) | mantissa)) & 0xff;
}

export function mulawBufferToPcm16(mulaw: Buffer): Buffer {
  const out = Buffer.allocUnsafe(mulaw.length * 2);
  for (let i = 0; i < mulaw.length; i++) {
    out.writeInt16LE(mulawToPcm16Sample(mulaw[i]), i * 2);
  }
  return out;
}

export function pcm16BufferToMulaw(pcm16: Buffer): Buffer {
  const sampleCount = Math.floor(pcm16.length / 2);
  const out = Buffer.allocUnsafe(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = pcm16ToMulawSample(pcm16.readInt16LE(i * 2));
  }
  return out;
}

export function resamplePcm16(pcm16: Buffer, fromRate: number, toRate: number): Buffer {
  if (fromRate === toRate) return pcm16;
  const inSamples = Math.floor(pcm16.length / 2);
  if (inSamples === 0) return Buffer.alloc(0);

  const ratio = fromRate / toRate;
  const outSamples = Math.max(1, Math.floor(inSamples / ratio));
  const out = Buffer.allocUnsafe(outSamples * 2);

  for (let i = 0; i < outSamples; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.min(Math.floor(srcIdx), inSamples - 1);
    const idx1 = Math.min(idx0 + 1, inSamples - 1);
    const frac = srcIdx - idx0;
    const s0 = pcm16.readInt16LE(idx0 * 2);
    const s1 = pcm16.readInt16LE(idx1 * 2);
    const interp = Math.round(s0 + (s1 - s0) * frac);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, interp)), i * 2);
  }
  return out;
}

export function computePcm16Rms(pcm16: Buffer): number {
  const samples = Math.floor(pcm16.length / 2);
  if (samples === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples; i++) {
    const s = pcm16.readInt16LE(i * 2);
    sumSq += s * s;
  }
  return Math.sqrt(sumSq / samples);
}

/**
 * Bounded circular-like buffer to prevent unbounded memory growth during PSTN streaming.
 */
export class BoundedAudioBuffer {
  private chunks: Buffer[] = [];
  private totalBytes = 0;
  private readonly maxBytes: number;

  constructor(maxBytes = 160_000) {
    this.maxBytes = maxBytes;
  }

  push(chunk: Buffer): void {
    if (chunk.length === 0) return;
    this.chunks.push(chunk);
    this.totalBytes += chunk.length;
    while (this.totalBytes > this.maxBytes && this.chunks.length > 0) {
      const dropped = this.chunks.shift()!;
      this.totalBytes -= dropped.length;
    }
  }

  drain(): Buffer {
    const merged = Buffer.concat(this.chunks);
    this.chunks = [];
    this.totalBytes = 0;
    return merged;
  }

  clear(): void {
    this.chunks = [];
    this.totalBytes = 0;
  }

  get size(): number {
    return this.totalBytes;
  }
}

export interface TurnTelemetry {
  provider: 'twilio' | 'exotel';
  orgId: string | null;
  callSessionId: string | null;
  sttMs: number;
  llmMs: number;
  ttsMs: number;
  totalMs: number;
}

export interface MediaBridgeOptions {
  targetDb?: DatabaseSync;
  bargeInRmsThreshold?: number;
  silenceEndpointFrames?: number;
  idleTimeoutMs?: number;
  sttProvider?: SttProvider;
  llmOrchestrator?: LlmOrchestrator;
  ttsSynthesizer?: TtsSynthesizer;
  onSpeechDetected?: (ctx: { provider: 'twilio' | 'exotel'; streamSid: string; pcm16: Buffer }) => void;
  onTurnTelemetry?: (telemetry: TurnTelemetry) => void;
}

function hasTranscriptionConsent(orgId: string | null, callerPhone: string | null, targetDb: DatabaseSync): boolean {
  if (!orgId || !callerPhone) return true; // Default allow unless explicitly denied/withdrawn
  try {
    const row = targetDb
      .prepare(
        `SELECT mc.consent_status FROM memory_consents mc
         JOIN customer_identifiers ci ON ci.customer_id = mc.customer_id AND ci.organization_id = mc.organization_id
         WHERE mc.organization_id = ? AND mc.consent_type = 'transcription' AND ci.masked_identifier LIKE ?
         ORDER BY mc.updated_at DESC LIMIT 1`
      )
      .get(orgId, `%${callerPhone.slice(-4)}`) as { consent_status: string } | undefined;
    if (row && (row.consent_status === 'denied' || row.consent_status === 'withdrawn')) {
      return false;
    }
  } catch {}
  return true;
}

export function attachTelephonyMediaWebSocket(server: http.Server, options: MediaBridgeOptions = {}): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const targetDb = options.targetDb || db;
  const bargeInThreshold = options.bargeInRmsThreshold ?? 900;
  const silenceEndpointFrames = options.silenceEndpointFrames ?? 3;
  const idleTimeoutMs = options.idleTimeoutMs ?? 30_000;
  const stt = options.sttProvider || new OpenAiWhisperSttProvider();
  const llm = options.llmOrchestrator || new DefaultVoiceOrchestrator(targetDb);
  const tts = options.ttsSynthesizer || new VoiceEngineTtsSynthesizer();

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/telephony/media/twilio' || pathname === '/ws/telephony/media/exotel') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        const provider = pathname.endsWith('twilio') ? 'twilio' : 'exotel';
        wss.emit('connection', ws, req, provider);
      });
    }
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, provider: 'twilio' | 'exotel') => {
    let streamSid = '';
    let orgId: string | null = null;
    let agentId: string | null = null;
    let callSessionId: string | null = null;
    let callerPhone: string | null = null;
    let isAiSpeaking = false;
    let isClosed = false;
    let speechFrames = 0;
    let silentFrames = 0;
    let activeAbort: AbortController | null = null;
    const history: { role: 'user' | 'assistant'; content: string }[] = [];
    const inboundBuffer = new BoundedAudioBuffer(160_000);

    let idleTimer = setTimeout(() => {
      ws.close(1000, 'Media stream idle timeout');
    }, idleTimeoutMs);

    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        ws.close(1000, 'Media stream idle timeout');
      }, idleTimeoutMs);
    };

    const cancelActiveTurn = () => {
      if (activeAbort) {
        activeAbort.abort();
        activeAbort = null;
      }
      if (isAiSpeaking) {
        isAiSpeaking = false;
        if (ws.readyState === WebSocket.OPEN && !isClosed) {
          ws.send(JSON.stringify({ event: 'clear', streamSid }));
        }
      }
    };

    const processAudioTurn = async () => {
      if (isClosed || inboundBuffer.size === 0) return;
      const pcm16k = inboundBuffer.drain();
      speechFrames = 0;
      silentFrames = 0;

      // Cancel any previous turn before starting new turn (prevents overlapping assistant responses)
      cancelActiveTurn();
      const abort = new AbortController();
      activeAbort = abort;
      const turnStart = performance.now();

      try {
        const tStt0 = performance.now();
        const sttRes = await stt.transcribe(pcm16k, 'hinglish', abort.signal);
        const sttMs = Math.round(performance.now() - tStt0);
        if (abort.signal.aborted || isClosed || !sttRes.text) return;

        const tLlm0 = performance.now();
        const llmRes = await llm.respond({
          orgId: orgId || 'default',
          agentId: agentId || undefined,
          callerPhone: callerPhone || undefined,
          text: sttRes.text,
          history,
          signal: abort.signal,
        });
        const llmMs = Math.round(performance.now() - tLlm0);
        if (abort.signal.aborted || isClosed || !llmRes.reply) return;

        if (hasTranscriptionConsent(orgId, callerPhone, targetDb)) {
          history.push({ role: 'user', content: sttRes.text });
          history.push({ role: 'assistant', content: llmRes.reply });
        }

        const tTts0 = performance.now();
        const pcm8kOut = await tts.synthesizePcm8k(llmRes.reply, llmRes.language, undefined, abort.signal);
        const ttsMs = Math.round(performance.now() - tTts0);
        if (abort.signal.aborted || isClosed || ws.readyState !== WebSocket.OPEN) return;

        const encoded = provider === 'twilio' ? pcm16BufferToMulaw(pcm8kOut) : pcm8kOut;
        const frameSize = provider === 'twilio' ? 160 : 320; // 20ms at 8kHz
        isAiSpeaking = true;

        for (let offset = 0; offset < encoded.length; offset += frameSize) {
          if (abort.signal.aborted || isClosed || ws.readyState !== WebSocket.OPEN) break;
          const chunk = encoded.subarray(offset, offset + frameSize);
          ws.send(
            JSON.stringify({
              event: 'media',
              streamSid,
              media: { payload: chunk.toString('base64') },
            })
          );
        }

        if (!abort.signal.aborted && !isClosed && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event: 'mark', streamSid, mark: { name: 'ai_turn_end' } }));
        }

        options.onTurnTelemetry?.({
          provider,
          orgId,
          callSessionId,
          sttMs,
          llmMs,
          ttsMs,
          totalMs: Math.round(performance.now() - turnStart),
        });
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !isClosed && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event: 'error', streamSid, message: 'Audio turn processing failed' }));
        }
      } finally {
        if (activeAbort === abort) activeAbort = null;
      }
    };

    ws.on('message', (raw) => {
      resetIdle();
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.event === 'start') {
        streamSid = String(msg.start?.streamSid || msg.streamSid || '');
        const params = msg.start?.customParameters || msg.customParameters || {};
        orgId = params.organizationId ? String(params.organizationId) : null;
        agentId = params.agentId ? String(params.agentId) : null;
        callSessionId = params.callSessionId ? String(params.callSessionId) : null;
        callerPhone = params.customerPhone ? String(params.customerPhone) : null;
        return;
      }

      if (msg.event === 'mark') {
        isAiSpeaking = msg.mark?.name !== 'ai_turn_end';
        return;
      }

      if (msg.event === 'media' && msg.media?.payload) {
        const rawBytes = Buffer.from(String(msg.media.payload), 'base64');
        const pcm8k = provider === 'twilio' ? mulawBufferToPcm16(rawBytes) : rawBytes;
        const pcm16k = resamplePcm16(pcm8k, 8000, 16000);
        inboundBuffer.push(pcm16k);

        const rms = computePcm16Rms(pcm8k);
        if (rms >= bargeInThreshold) {
          speechFrames += 1;
          silentFrames = 0;
          if (isAiSpeaking || activeAbort) {
            cancelActiveTurn();
            inboundBuffer.clear();
            inboundBuffer.push(pcm16k);
          }
          options.onSpeechDetected?.({ provider, streamSid, pcm16: pcm16k });
        } else if (speechFrames > 0) {
          silentFrames += 1;
          if (silentFrames >= silenceEndpointFrames) {
            void processAudioTurn();
          }
        }
        return;
      }

      if (msg.event === 'turn_end') {
        void processAudioTurn();
        return;
      }

      if (msg.event === 'stop') {
        isClosed = true;
        cancelActiveTurn();
        inboundBuffer.clear();
        clearTimeout(idleTimer);
        ws.close(1000, 'Stream stopped');
      }
    });

    ws.on('close', () => {
      isClosed = true;
      cancelActiveTurn();
      inboundBuffer.clear();
      clearTimeout(idleTimer);
    });
  });

  return wss;
}
