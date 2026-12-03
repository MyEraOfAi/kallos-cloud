# Voice Pipeline Architecture (Batch 2)

```
Browser (LiveCallMonitor.tsx + VoiceAudioManager)
   │  POST /api/v1/voice/tts  (text, language, provider, speed)
   │  GET  /api/v1/voice/health
   ▼
Node.js API Gateway (apps/api-gateway/src/routes/voice.ts)
   │  - Input validation (non-empty, <=1000 chars, whitelisted language/provider)
   │  - Per-IP rate limiting (60 req/min)
   │  - SSRF protection (internal VOICE_ENGINE_URL env var only)
   │  - Timeout (12s) + error sanitization
   ▼
Python FastAPI Voice Engine (apps/voice-engine/voice_engine.py + tts_providers.py)
   │  - Provider order: Sarvam AI (bulbul:v1) -> OpenAI (tts-1) -> Google TTS -> Edge TTS
   │  - Returns binary audio/mpeg or audio/wav + X-TTS-Provider, X-TTS-Latency-Ms, X-TTS-Fallback-Used
   ▼
Browser Buffered Playback (URL.createObjectURL + HTMLAudioElement)
   - AbortController cancellation, monotonic sequence guard, pause/resume/stop, URL cleanup
```

## Conversation Pipeline Distinction
- **Speech Recognition:** Browser `SpeechRecognition` (optional mic input) or manual text input / quick objection buttons. Note: Browser `SpeechRecognition` is Chrome/Edge-dependent and not a PSTN/SIP media stream.
- **LLM Response Generation:** `POST /api/v1/voice/respond` using encrypted `openaiApiKey` from SQLite (`gpt-4o-mini`) or deterministic Indian Real Estate heuristic closer when unconfigured.
- **Dynamic Text-to-Speech:** `POST /api/v1/voice/tts` -> FastAPI `/api/tts` -> buffered `Blob` playback.
- **Full-Duplex PSTN Voice:** Deferred to Batch 4 (Exotel/Twilio media streams).
