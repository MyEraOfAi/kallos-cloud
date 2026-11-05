# KallOS Cloud — Autonomous AI Voice Telecalling Platform

Enterprise-grade autonomous AI telecalling and voice employee platform built for high-velocity Indian business workflows.

## 🌐 Live Production Deployment
- **Official Production URL:** [https://kallos-zeta.vercel.app](https://kallos-zeta.vercel.app)
- **Status:** Active & Hosted 24/7 on Vercel Global Edge Network
- **Cloud Database:** Supabase PostgreSQL (Mumbai `ap-south-1`)

## 🛠️ Tech Stack & Monorepo Architecture
- **Frontend (`apps/web`):** React 18, Vite, Tailwind CSS, Plus Jakarta Sans & JetBrains Mono, Web Audio API.
- **API Gateway (`apps/api-gateway`):** Node.js Express, TypeScript, Supabase Client, Webhook Ingestion (`/api/v1/leads/webhook`).
- **Voice Engine (`apps/voice-engine`):** Python 3.11, FastAPI, WebSocket streaming, Indian Neural Speech Synthesis.
- **Database (`db/schema.sql`):** Supabase PostgreSQL with Row-Level Security, Organizations, Voice Agents, Leads, Call Sessions.

## 🚀 Key Features
- **<18s Speed to Lead:** Catches webhooks from Meta Ads & 99acres and auto-dials leads instantly.
- **Multilingual Telecallers:** Priya (Hinglish Closer), Vikram (Hindi Loan Advisor), Kavya (Telugu Property Specialist).
- **Interactive Spoken Cockpit:** Real-time microphone input, live audio equalizers, and supervisor barge-in/whisper controls.
- **Unit Economics Billing:** Transparent ₹5.00/min standard and ₹6.80/min regional billing with live Razorpay order generation.
