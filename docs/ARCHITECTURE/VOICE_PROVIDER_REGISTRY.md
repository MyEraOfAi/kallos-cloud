# Voice Provider & Language Capability Registry

Source of truth: [`apps/voice-engine/tts_providers.py`](file:///D:/TelMind/ai%20voice%20agnecy/apps/voice-engine/tts_providers.py) (`VOICE_REGISTRY`), exposed via `GET /api/voices` (and proxied at `GET /api/v1/voice/voices`).

| Language Key | Display Name | Code | Voice ID | Available | Configuration Requirements |
|---|---|---|---|---|---|
| `hinglish` | Hinglish (Metro India) | `en-IN` | `sarvam_meera_metro` | Yes | Zero-key via Google/Edge; enhanced with `SARVAM_API_KEY` or `OPENAI_API_KEY` |
| `hindi` | Hindi | `hi-IN` | `sarvam_arun_urban` | Yes | Zero-key via Google/Edge; enhanced with `SARVAM_API_KEY` or `OPENAI_API_KEY` |
| `telugu` | Telugu | `te-IN` | `sarvam_kavya_telugu` | Yes | Zero-key via Google/Edge; enhanced with `SARVAM_API_KEY` |
| `tamil` | Tamil | `ta-IN` | `sarvam_ananya_tamil` | Yes | Zero-key via Google/Edge; enhanced with `SARVAM_API_KEY` |
| `kannada` | Kannada | `kn-IN` | `sarvam_sneha_kannada` | Yes | Zero-key via Google/Edge; enhanced with `SARVAM_API_KEY` |
| `malayalam` | Malayalam | `ml-IN` | `sarvam_planned_malayalam` | No (Planned) | Requires synthesis verification before enabling |
| `marathi` | Marathi | `mr-IN` | `sarvam_planned_marathi` | No (Planned) | Requires synthesis verification before enabling |
