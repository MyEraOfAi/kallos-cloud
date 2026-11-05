# ⚡ AI Voice Telecalling & Autonomous Agent Platform (100x Edition)

Monorepo implementation of the master blueprint (`master-rebuild-100x.md`) — an AI voice telecalling / autonomous voice-agent platform designed to outperform **Outpero**.

## Target Stack

| Layer | Choice | Notes |
| :--- | :--- | :--- |
| Real-time voice engine | **Python 3.11 + FastAPI + WebSocket** | Bidirectional audio streaming, VAD interruption, STT → LLM → TTS pipeline |
| Telephony bridge | **Node.js + Express** | Exotel / Plivo / Tata Tele SIP trunk webhook handler + outbound trigger |
| Dashboard | **React 18 + Vite + TypeScript + Tailwind + lucide-react** | Live call cockpit, agent builder, campaigns, analytics |
| WhatsApp omnichannel | Node tool layer | Meta WhatsApp Cloud API media drop mid-call |
| State & persistence | **Redis** (session memory, audio buffer) + **Supabase PostgreSQL** (CRM, agents, logs) |
| Deployment | Docker Compose (voice-engine, api-gateway, redis) |

## Monorepo Layout (pnpm workspaces)

```
apps/
  web/            # React + Vite + Tailwind dashboard (port 5173)
  api-gateway/    # Node + Express telephony/control plane (port 3000)
  voice-engine/   # FastAPI real-time voice orchestration core (port 8000)
packages/
  shared/         # Shared TS types & helpers (zigzag-pattern placeholder)
```

## Prerequisites

- Node 20+ (tested: Node 24), pnpm 9+
- Python 3.11+ (tested: 3.11.15)
- Redis 7 (for voice session memory / audio buffer)
- Docker (for Compose deployment) — optional locally

## Quick Start

```bash
pnpm install        # install all workspace packages
pnpm dev:web        # dashboard → http://localhost:5173
pnpm dev:api        # api-gateway → http://localhost:3000
pnpm dev:voice      # voice engine → http://localhost:8000 (needs .env keys)
```

All services run with CORS enabled for local development; see each app's `.env.example` for the required API keys (Deepgram, Sarvam AI, OpenAI, Exotel, Supabase, Meta WhatsApp).

## Roadmap (aligned to blueprint)

1. **Scaffold monorepo** ✅
2. **Database schema + migrations** (Supabase PostgreSQL, RLS) — `apps/api-gateway/prisma/`
3. **Voice engine pipeline** (STT → LLM → TTS streaming, barge-in) — `apps/voice-engine/`
4. **Telephony bridge + outbound dialer** — `apps/api-gateway/`
5. **Dashboard MVP** (call cockpit, agent builder, campaigns) — `apps/web/`
6. **WhatsApp omnichannel drop** — tool layer
7. **Docker Compose + production deploy** (AWS Mumbai `ap-south-1` for sub-500ms latency)
8. **DLT compliance** (Jio/Airtel registration for outbound)

## Why "100x" (vs Outpero baseline)

- < 480ms end-to-end latency via WebRTC/LiveKit + streaming chunked TTS
- Zero-shot emotion modulation, natural filler words, dynamic pauses
- Fluid Hinglish / Tanglish / Telugish real-time code-switching
- Autonomous AMD (answering machine detection) + IVR tree navigation
- Hybrid visual canvas + LLM prompt studio agent builder
- Live agent cockpit: real-time barge-in, whisper coaching, instant human takeover
- Instant parallel WhatsApp media drop during the live call
