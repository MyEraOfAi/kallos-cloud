# KallOS Cloud — UI/UX, 3D WebGL & Motion Upgrade Implementation Plan

> **For agentic workers:** Use `writing-plans` + `impeccable` + `emil-design-eng` + `threejs-fundamentals` + `gsap-core` + `framer-motion`.

**Goal:** Transform KallOS Cloud's web frontend (`apps/web`) from a flat static template into an architectural, 3D-interactive, motion-choreographed AI voice platform that decisively outperforms `outpero.com` in visual craft, interactivity, typography, and product proof.

**Architecture:** Pair a custom Three.js WebGL interactive 3D Acoustic Neural Orb (`NeuralVoiceOrb3D.tsx`) with GSAP `ScrollTrigger` section choreography, Framer Motion spring-physics layout transitions, and Emil Kowalski tactile micro-interactions on top of a clean `#09090B` obsidian + `#111113` hairline-bordered design system.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Three.js (`three`), GSAP (`gsap` + `ScrollTrigger`), Framer Motion, Lucide React.

---

## 1. Competitive Gap Audit: KallOS Cloud vs. Outpero (`outpero.com`)

| Dimension | Outpero (`outpero.com`) | KallOS Cloud (Before) | KallOS Upgrade Solution |
| :--- | :--- | :--- | :--- |
| **Visual Depth & 3D** | Static light-mode page, `0` WebGL canvases | Flat `#111113` boxes, no spatial depth | Interactive **Three.js 3D Acoustic Neural Orb** reacting to mouse, speaking state, and mode |
| **Scroll Choreography** | Basic reveal | Plain static sections | **GSAP + ScrollTrigger** staggered bento reveals and smooth section entrances |
| **Typography & Rhythm** | `Geist` font, clear display hierarchy | Generic sans/mono sizing | `Plus Jakarta Sans` + `Space Grotesk` + `JetBrains Mono`, `clamp()` display scale, architectural dot-grid |
| **Hero Value & Modes** | Hero with `"Hear a call"` + 3 mode tabs (`Instant`, `Bulk`, `Inbound`) | Single textarea without mode preview | Split Hero with 3D Orb + **3-Mode Interactive Switcher** + `"Test Live Call"` & `"Hear Voice"` |
| **Indian Language Proof** | Native script pills (`हिन्दी`, `తెలుగు`, `தமிழ்`, `ಕನ್ನಡ`) | Lowercase English tabs | Native script pills (`Hinglish`, `తెలుగు Telugu`, `हिन्दी Hindi`, `தமிழ் Tamil`, `ಕನ್ನಡ Kannada`) |
| **Infrastructure Bento** | 4 visual micro-UI cards (`Numbers in 5 mins`, `Auto-retries`, `Compliance`) | 3 plain text cards | **6-card Bento Grid** with live micro-UI previews (`<18s` webhook, DLT guard, `AES-256-GCM`, WhatsApp/Cal.com) |
| **Developer API Proof** | Dedicated `"Build on Outpero with our API"` code showcase | Not shown on landing page | **Interactive API Showcase** (`cURL`, `Node.js`, `Python`) with 1-click Copy & real KallOS endpoints |
| **Pricing Completeness** | ₹5 / ₹6.8 / ₹3.5 Enterprise + ₹649/mo `+91` number | Only 2 cards (`₹5.00`, `₹6.80`) | Complete 3-tier + Dedicated `+91` Number (`₹649/mo`) & Enterprise (`₹3.50/min`) transparency |

---

## 2. Implementation Tasks

- [ ] **Task 1 (Dependencies & Design System):** Install `three`, `@types/three`, `gsap`. Update `apps/web/index.html` and `apps/web/src/index.css` with Google Fonts (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`), architectural dot-grid utility, and tactile button micro-interaction utilities (`active:scale-[0.97]`, `prefers-reduced-motion`).
- [ ] **Task 2 (3D Hero Component):** Create `apps/web/src/components/NeuralVoiceOrb3D.tsx` using `three` (icosahedron wireframe + inner glowing particle/vertex acoustic field, mouse parallax, reactive pulse when `isActive` / `isSpeaking`, `ResizeObserver` + `WebGL` fallback + `dispose()` cleanup on unmount).
- [ ] **Task 3 (Developer API Showcase Component):** Create `apps/web/src/components/ApiShowcase.tsx` with tabbed `cURL`, `Node.js`, and `Python` snippets for `/api/v1/calls`, `/api/v1/voice/tts`, and `/ws/telemetry`, plus copy-to-clipboard state feedback.
- [ ] **Task 4 (MarketingLanding Overhaul):** Upgrade `apps/web/src/components/MarketingLanding.tsx` with Split 3D Hero, 3-Mode Interactive Switcher, Native-Script Dialect Pills, GSAP ScrollTrigger reveals, 6-Card Infrastructure Bento, API Showcase, Comparison Matrix, ROI Calculator, and Complete Pricing.
- [ ] **Task 5 (Verification):** Run `node --test tests/voiceAudio.test.mjs`, `npm run build` (`tsc -b && vite build`), verify in Chrome (`localhost:5173`) that `<canvas>` renders cleanly with zero console errors, test modal/audio cancellation, commit & push `master`.
