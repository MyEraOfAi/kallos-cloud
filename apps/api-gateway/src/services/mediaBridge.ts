import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';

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

export interface MediaBridgeOptions {
  bargeInRmsThreshold?: number;
  idleTimeoutMs?: number;
  onSpeechDetected?: (ctx: { provider: 'twilio' | 'exotel'; streamSid: string; pcm16: Buffer }) => void;
}

export function attachTelephonyMediaWebSocket(server: http.Server, options: MediaBridgeOptions = {}): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  const bargeInThreshold = options.bargeInRmsThreshold ?? 900;
  const idleTimeoutMs = options.idleTimeoutMs ?? 30_000;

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
    let isAiSpeaking = false;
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
        return;
      }

      if (msg.event === 'mark') {
        isAiSpeaking = true;
        return;
      }

      if (msg.event === 'media' && msg.media?.payload) {
        const rawBytes = Buffer.from(String(msg.media.payload), 'base64');
        const pcm8k = provider === 'twilio' ? mulawBufferToPcm16(rawBytes) : rawBytes;
        const pcm16k = resamplePcm16(pcm8k, 8000, 16000);
        inboundBuffer.push(pcm16k);

        const rms = computePcm16Rms(pcm8k);
        if (rms >= bargeInThreshold) {
          if (isAiSpeaking) {
            isAiSpeaking = false;
            inboundBuffer.clear();
            ws.send(JSON.stringify({ event: 'clear', streamSid }));
          }
          options.onSpeechDetected?.({ provider, streamSid, pcm16: pcm16k });
        }
        return;
      }

      if (msg.event === 'stop') {
        inboundBuffer.clear();
        clearTimeout(idleTimer);
        ws.close(1000, 'Stream stopped');
      }
    });

    ws.on('close', () => {
      inboundBuffer.clear();
      clearTimeout(idleTimer);
    });
  });

  return wss;
}
