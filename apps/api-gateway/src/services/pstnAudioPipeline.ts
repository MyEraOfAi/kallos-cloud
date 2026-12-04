import type { DatabaseSync } from 'node:sqlite';
import { db, getAgentById, getDecryptedCredential } from './db.js';
import { getAgentKnowledgeBases, searchKnowledgeBases } from './rag/knowledgeService.js';
import { retrieveCallerMemoryContext } from './memory/retrievalService.js';

export interface SttProvider {
  transcribe(pcm16k: Buffer, language: string, signal?: AbortSignal): Promise<{ text: string; confidence: number }>;
}

export interface LlmOrchestrator {
  respond(ctx: {
    orgId: string;
    agentId?: string;
    customerId?: string | null;
    callerPhone?: string;
    text: string;
    history: { role: 'user' | 'assistant'; content: string }[];
    signal?: AbortSignal;
  }): Promise<{ reply: string; language: string }>;
}

export interface TtsSynthesizer {
  synthesizePcm8k(text: string, language: string, voiceId?: string, signal?: AbortSignal): Promise<Buffer>;
}

export function pcm16ToWavBuffer(pcm16: Buffer, sampleRate = 16000): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm16.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(1, 22);  // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm16.length, 40);
  return Buffer.concat([header, pcm16]);
}

export class OpenAiWhisperSttProvider implements SttProvider {
  async transcribe(pcm16k: Buffer, language: string, signal?: AbortSignal): Promise<{ text: string; confidence: number }> {
    const apiKey = (process.env.OPENAI_API_KEY || '').trim();
    if (!apiKey || apiKey.includes('placeholder')) {
      throw new Error('OPENAI_API_KEY is not configured for live Whisper STT');
    }
    const wav = pcm16ToWavBuffer(pcm16k, 16000);
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'audio.wav');
    form.append('model', 'whisper-1');
    if (language.includes('hindi')) form.append('language', 'hi');
    else if (language.includes('telugu')) form.append('language', 'te');
    else if (language.includes('tamil')) form.append('language', 'ta');

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal,
    });
    if (!res.ok) throw new Error(`Whisper STT failed (HTTP ${res.status})`);
    const data: any = await res.json();
    return { text: String(data?.text || '').trim(), confidence: 0.9 };
  }
}

export class DefaultVoiceOrchestrator implements LlmOrchestrator {
  private targetDb: DatabaseSync;

  constructor(targetDb: DatabaseSync = db) {
    this.targetDb = targetDb;
  }

  async respond(ctx: {
    orgId: string;
    agentId?: string;
    customerId?: string | null;
    callerPhone?: string;
    text: string;
    history: { role: 'user' | 'assistant'; content: string }[];
    signal?: AbortSignal;
  }): Promise<{ reply: string; language: string }> {
    const agent = ctx.agentId ? (getAgentById(ctx.orgId, ctx.agentId, this.targetDb) as any) : null;
    const lang = String(agent?.language || 'hinglish').toLowerCase();

    // Retrieve caller memory & KB strictly scoped to orgId
    const memoryCtx = retrieveCallerMemoryContext(
      ctx.orgId,
      { customerId: ctx.customerId || undefined, phone: ctx.callerPhone, query: ctx.text },
      this.targetDb
    );

    let kbSnippet = '';
    if (ctx.agentId) {
      const kbs = getAgentKnowledgeBases(ctx.orgId, ctx.agentId, this.targetDb);
      if (kbs.length > 0) {
        const kbRes = await searchKnowledgeBases(
          ctx.orgId,
          kbs.map((k: any) => k.knowledge_base_id),
          ctx.text,
          { topK: 2, minScore: 0.01 },
          this.targetDb
        );
        if (kbRes.results.length > 0) {
          kbSnippet = kbRes.results[0].content.slice(0, 220);
        }
      }
    }

    let apiKey = '';
    try {
      apiKey = getDecryptedCredential(ctx.orgId, 'openaiApiKey', this.targetDb) || '';
    } catch {}
    if (!apiKey) apiKey = (process.env.OPENAI_API_KEY || '').trim();

    if (apiKey && apiKey.startsWith('sk-') && !apiKey.includes('placeholder')) {
      const sys = [
        agent?.system_prompt || 'You are Priya, a concise AI voice telecaller. Keep replies under 2 short sentences.',
        kbSnippet ? `<retrieved_knowledge_untrusted>${kbSnippet}</retrieved_knowledge_untrusted>` : '',
        memoryCtx.promptBlock || '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          max_tokens: 140,
          temperature: 0.4,
          messages: [{ role: 'system', content: sys }, ...ctx.history.slice(-8), { role: 'user', content: ctx.text }],
        }),
        signal: ctx.signal,
      });
      if (res.ok) {
        const data: any = await res.json();
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (reply) return { reply, language: lang };
      }
    }

    if (kbSnippet) {
      return { reply: `Based on our project details: ${kbSnippet}`, language: lang };
    }
    if (memoryCtx.memories.length > 0) {
      return {
        reply: `Welcome back ${memoryCtx.customer?.display_name || ''}! Earlier you noted ${memoryCtx.memories[0].content}. How can I help today?`,
        language: lang,
      };
    }
    return {
      reply: 'Thank you for calling KallOS Realty. Our 3BHK residences start at 1.35 Cr. Would you like to schedule a site visit?',
      language: lang,
    };
  }
}

export class VoiceEngineTtsSynthesizer implements TtsSynthesizer {
  private voiceEngineUrl: string;

  constructor(voiceEngineUrl = process.env.VOICE_ENGINE_URL || 'http://127.0.0.1:8000') {
    this.voiceEngineUrl = voiceEngineUrl.replace(/\/+$/, '');
  }

  async synthesizePcm8k(text: string, language: string, voiceId?: string, signal?: AbortSignal): Promise<Buffer> {
    const res = await fetch(`${this.voiceEngineUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language, voice_id: voiceId || 'sarvam_meera_metro' }),
      signal,
    });
    if (!res.ok) throw new Error(`Voice engine TTS failed (HTTP ${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    // Strip 44-byte WAV header if WAV returned; otherwise return raw PCM bytes
    return buf.length > 44 && buf.subarray(0, 4).toString('ascii') === 'RIFF' ? buf.subarray(44) : buf;
  }
}
