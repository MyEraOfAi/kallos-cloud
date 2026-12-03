# Batch 2 — Python Voice Engine Forensic Audit

**Target Service:** `apps/voice-engine/voice_engine.py` (FastAPI, Python 3.11, Port 8000)
**Audit Date:** 2026-12-03

---

## 1. Existing Endpoints & Initialization
- **App:** `FastAPI(title="KallOS Autonomous AI Voice Engine Core")` with wildcard CORS (`allow_origins=["*"]`).
- **`GET /health`:** Reports service status and basic provider readiness (`edge_neural_tts`, `openai_llm`, `sarvam_tts`).
  - *Bug found:* Checks `len(SARVAM_API_KEY) > 10`, which falsely reports `"configured"` when `.env` contains the placeholder `"your_sarvam_key_here"` (length 20).
- **`POST /api/tts`:** Accepts untyped `payload: dict` (`text`, `voice`), maps `voice` to `lang_code` (`hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `en-IN`), and attempts:
  1. Sarvam AI `bulbul:v1` (`https://api.sarvam.ai/text-to-speech`, returns `audio/wav`).
  2. OpenAI `tts-1` (`https://api.openai.com/v1/audio/speech`, returns `audio/mp3`).
  3. Google Translate TTS HTTP (`https://translate.google.com/translate_tts`, returns `audio/mp3`).
     - *Bug found:* Interpolates `{httpx.URL(text)}` into URL string instead of passing `params={...}` for proper URL encoding.
  4. `edge_tts.Communicate` (`audio/mp3`), which previously hit 403 handshake failures in some environments.
- **`POST /api/v1/voice/respond`:** Calls OpenAI `gpt-4o-mini` if valid `sk-` key exists, else `IntelligentAgentResponder` heuristic closer.
- **`WS /ws/call/{agent_id}`:** WebSocket endpoint for `interrupt`, `user_transcript`, and `media` events (uses `edge_tts` directly).

## 2. Gaps Identified for Batch 2
1. **Validation & Contract:** No empty-text rejection, no max text length check, no language/provider validation, no `speed` parameter, no `request_id` / timing headers.
2. **Provider Abstraction & Fallback:** Provider logic is inline in `/api/tts` without isolated provider classes, explicit `provider` preference, or bounded fallback rules.
3. **Placeholder Key Detection:** Placeholder keys (`your_...`) trigger failed external HTTP calls on every request, adding 5s timeout latency.
4. **Voice Capability Registry:** Only an informal `VOICE_MAP` dict exists; no structured capability registry or `GET /api/voices` endpoint.
5. **Node Gateway Proxy:** Browser currently does not route TTS through `apps/api-gateway`; `LiveCallMonitor.tsx` plays static `/audio/*.mp3` files instead of dynamic TTS.
6. **Tests:** Zero automated Python tests exist in `apps/voice-engine`.
