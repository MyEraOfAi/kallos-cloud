# Batch 2 — Implementation Report

**Objective:** Replace static MP3 playback in `LiveCallMonitor.tsx` with dynamic AI speech synthesis routed through the Node API gateway to the Python FastAPI voice engine.

## Summary of Changes
- **Python Voice Engine (`apps/voice-engine/tts_providers.py`, `voice_engine.py`):**
  - Isolated provider handlers (`sarvam`, `openai`, `google`, `edge`) with bounded fallback, timeouts, and placeholder-key rejection (`is_real_key`).
  - Added central `VOICE_REGISTRY` + `GET /api/voices` and standardized `POST /api/tts` with `TTSRequest` validation and `X-TTS-Provider`, `X-TTS-Fallback-Used`, `X-TTS-Latency-Ms`, `X-Request-Id` headers.
- **Node API Gateway (`apps/api-gateway/src/routes/voice.ts`):**
  - Added `POST /api/v1/voice/tts`, `GET /api/v1/voice/health`, and `GET /api/v1/voice/voices` proxying to internal `VOICE_ENGINE_URL` (no SSRF, per-IP rate limiting, 12s timeout, audio MIME validation, sanitized errors).
  - Connected `/api/v1/voice/respond` to encrypted `openaiApiKey` in SQLite.
- **Frontend (`apps/web/src/lib/voiceAudio.ts`, `api.ts`, `LiveCallMonitor.tsx`):**
  - Added `VoiceAudioManager.speakDynamic()` with `AbortController` cancellation, stale-response sequence guard, duplicate-request prevention, pause/resume/stop, and `URL.revokeObjectURL` cleanup.
  - Updated `LiveCallMonitor.tsx` to synthesize greetings and replies dynamically via `/api/v1/voice/tts` with loading/speaking/paused/error states and manual text input.

## Test & Build Evidence
- **Python (`apps/voice-engine`):** `python -m unittest discover -s tests -v` -> **6/6 passed** in `0.767s` (including real live Google TTS synthesis `test_real_google_tts_synthesis`; Sarvam & OpenAI live synthesis skipped/mocked because real API keys are not yet configured in `.env`).
- **Node (`apps/api-gateway`):** `npm test` -> **6/6 passed** in `577.8ms` (Batch 1 + Batch 2).
- **Frontend (`apps/web`):** `voiceAudio.test.mjs` -> **1/1 passed**; `npm run build` (`tsc -b && vite build`) -> **0 errors** in `5.27s`.

## Known Limitations (For Batch 3+)
- Voice endpoints are not yet authenticated per-tenant (deferred to Batch 3: Supabase Auth + RLS).
- Browser `SpeechRecognition` is dependent on Chromium Web Speech API; PSTN telephony audio streaming is deferred to Batch 4.
