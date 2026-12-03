# Real-Time PSTN Audio Pipeline

## 1. Codec & Transport Mapping
- **Twilio Media Streams (`/ws/telephony/media/twilio`):** Receives 8kHz G.711 mu-law base64 frames (`event: "media"`), decodes via `mulawBufferToPcm16()`, and resamples to 16kHz PCM16 via `resamplePcm16(buf, 8000, 16000)`. Outbound audio converts back via `pcm16BufferToMulaw()`.
- **Exotel Voicebot / AgentStream (`/ws/telephony/media/exotel`):** Receives 16-bit linear PCM (`audio/l16`), resamples 8kHz -> 16kHz when needed.
- **Bounded Buffering & Cleanup:** `BoundedAudioBuffer` caps buffered audio at 160 KB (dropping oldest frames on overflow) and clears buffers on `stop`, `close`, or idle timeout (`30s`).
- **Barge-In Interruption:** RMS energy VAD (`computePcm16Rms`) detects caller speech above threshold while AI audio is active, clears buffered audio, and emits `{ event: "clear", streamSid }`.

## 2. Explicit Scope Note
- Transport framing, codec conversion, bounded buffering, and barge-in signaling are implemented and unit-tested in `apps/api-gateway/tests/batch4.test.mjs`.
- Live end-to-end PSTN audio exchange requires configuring real Exotel/Twilio credentials, a public `wss://` endpoint, and a streaming STT key (`DEEPGRAM_API_KEY`).
