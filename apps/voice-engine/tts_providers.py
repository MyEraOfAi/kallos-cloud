import base64
import io
import logging
import os
import time
from dataclasses import dataclass
from typing import Dict, List, Optional

import edge_tts
import httpx

logger = logging.getLogger("kallos.voice_engine")

MAX_TEXT_LENGTH = 1000
VALID_PROVIDERS = ("auto", "sarvam", "openai", "google", "edge")


def is_real_key(val: Optional[str], prefix: Optional[str] = None) -> bool:
    if not val:
        return False
    cleaned = val.strip()
    if not cleaned or cleaned.startswith("your_") or "placeholder" in cleaned.lower():
        return False
    if prefix and not cleaned.startswith(prefix):
        return False
    return len(cleaned) > 8


# Central Voice Capability Registry
# Note: Malayalam & Marathi are listed as planned (available=False) until synthesis is verified.
VOICE_REGISTRY: Dict[str, dict] = {
    "hinglish": {
        "language": "Hinglish (Metro India)",
        "language_code": "en-IN",
        "voice_id": "sarvam_meera_metro",
        "google_lang": "en-IN",
        "edge_voice": "en-IN-NeerjaExpressiveNeural",
        "sarvam_speaker": "meera",
        "openai_voice": "nova",
        "available": True,
        "config_requirements": "Zero-key via Google/Edge TTS; enhanced with SARVAM_API_KEY or OPENAI_API_KEY",
    },
    "hindi": {
        "language": "Hindi",
        "language_code": "hi-IN",
        "voice_id": "sarvam_arun_urban",
        "google_lang": "hi",
        "edge_voice": "hi-IN-SwaraNeural",
        "sarvam_speaker": "arun",
        "openai_voice": "onyx",
        "available": True,
        "config_requirements": "Zero-key via Google/Edge TTS; enhanced with SARVAM_API_KEY or OPENAI_API_KEY",
    },
    "telugu": {
        "language": "Telugu",
        "language_code": "te-IN",
        "voice_id": "sarvam_kavya_telugu",
        "google_lang": "te",
        "edge_voice": "te-IN-ShrutiNeural",
        "sarvam_speaker": "pavithra",
        "openai_voice": "nova",
        "available": True,
        "config_requirements": "Zero-key via Google/Edge TTS; enhanced with SARVAM_API_KEY",
    },
    "tamil": {
        "language": "Tamil",
        "language_code": "ta-IN",
        "voice_id": "sarvam_ananya_tamil",
        "google_lang": "ta",
        "edge_voice": "ta-IN-PallaviNeural",
        "sarvam_speaker": "meera",
        "openai_voice": "nova",
        "available": True,
        "config_requirements": "Zero-key via Google/Edge TTS; enhanced with SARVAM_API_KEY",
    },
    "kannada": {
        "language": "Kannada",
        "language_code": "kn-IN",
        "voice_id": "sarvam_sneha_kannada",
        "google_lang": "kn",
        "edge_voice": "kn-IN-SapnaNeural",
        "sarvam_speaker": "meera",
        "openai_voice": "nova",
        "available": True,
        "config_requirements": "Zero-key via Google/Edge TTS; enhanced with SARVAM_API_KEY",
    },
    "malayalam": {
        "language": "Malayalam",
        "language_code": "ml-IN",
        "voice_id": "sarvam_planned_malayalam",
        "google_lang": "ml",
        "edge_voice": "ml-IN-SobhanaNeural",
        "sarvam_speaker": "meera",
        "openai_voice": "nova",
        "available": False,
        "config_requirements": "Planned — requires synthesis verification before enabling",
    },
    "marathi": {
        "language": "Marathi",
        "language_code": "mr-IN",
        "voice_id": "sarvam_planned_marathi",
        "google_lang": "mr",
        "edge_voice": "mr-IN-AarohiNeural",
        "sarvam_speaker": "meera",
        "openai_voice": "nova",
        "available": False,
        "config_requirements": "Planned — requires synthesis verification before enabling",
    },
}

VOICE_ID_TO_LANG = {cfg["voice_id"]: lang for lang, cfg in VOICE_REGISTRY.items()}


class ProviderError(Exception):
    def __init__(self, provider: str, category: str, message: str):
        super().__init__(message)
        self.provider = provider
        self.category = category  # 'configuration_error' | 'timeout' | 'upstream_error'
        self.message = message


class TTSValidationError(ValueError):
    pass


class TTSAllProvidersFailedError(RuntimeError):
    def __init__(self, errors: List[dict]):
        super().__init__("All configured TTS providers failed")
        self.errors = errors


@dataclass
class TTSResult:
    audio_bytes: bytes
    media_type: str
    provider: str
    language_code: str
    fallback_used: bool
    latency_ms: int
    attempts: List[dict]


def resolve_language_entry(language: Optional[str], voice: Optional[str]) -> tuple[str, dict]:
    if language:
        key = language.strip().lower()
        if key not in VOICE_REGISTRY:
            raise TTSValidationError(f"Unsupported language: {language}")
        entry = VOICE_REGISTRY[key]
        if not entry["available"]:
            raise TTSValidationError(f"Language '{language}' is not yet enabled for synthesis")
        return key, entry

    if voice:
        v_clean = voice.strip().lower()
        if v_clean in VOICE_REGISTRY:
            entry = VOICE_REGISTRY[v_clean]
            if not entry["available"]:
                raise TTSValidationError(f"Language '{v_clean}' is not yet enabled for synthesis")
            return v_clean, entry
        if v_clean in VOICE_ID_TO_LANG:
            lang_key = VOICE_ID_TO_LANG[v_clean]
            return lang_key, VOICE_REGISTRY[lang_key]
        raise TTSValidationError(f"Unsupported voice identifier: {voice}")

    return "hinglish", VOICE_REGISTRY["hinglish"]


async def synthesize_sarvam(text: str, entry: dict, speed: float, timeout_sec: float = 6.0) -> tuple[bytes, str]:
    api_key = os.getenv("SARVAM_API_KEY", "")
    if not is_real_key(api_key):
        raise ProviderError("sarvam", "configuration_error", "SARVAM_API_KEY is not configured")

    url = "https://api.sarvam.ai/text-to-speech"
    headers = {"api-subscription-key": api_key, "Content-Type": "application/json"}
    body = {
        "inputs": [text],
        "target_language_code": entry["language_code"],
        "speaker": entry["sarvam_speaker"],
        "pitch": 0,
        "pace": speed,
        "loudness": 1.5,
        "speech_sample_rate": 16000,
        "enable_preprocessing": True,
        "model": "bulbul:v1",
    }
    try:
        async with httpx.AsyncClient() as client:
            res = await client.post(url, headers=headers, json=body, timeout=timeout_sec)
            if res.status_code != 200:
                raise ProviderError("sarvam", "upstream_error", f"Sarvam returned HTTP {res.status_code}")
            audios = res.json().get("audios", [])
            if not audios:
                raise ProviderError("sarvam", "upstream_error", "Sarvam returned empty audio list")
            audio_bytes = base64.b64decode(audios[0])
            if not audio_bytes:
                raise ProviderError("sarvam", "upstream_error", "Sarvam returned empty audio bytes")
            return audio_bytes, "audio/wav"
    except httpx.TimeoutException:
        raise ProviderError("sarvam", "timeout", "Sarvam request timed out")
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError("sarvam", "upstream_error", f"Sarvam synthesis failed: {type(exc).__name__}")


async def synthesize_openai(text: str, entry: dict, speed: float, timeout_sec: float = 7.0) -> tuple[bytes, str]:
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not is_real_key(api_key, prefix="sk-"):
        raise ProviderError("openai", "configuration_error", "OPENAI_API_KEY is not configured")

    url = "https://api.openai.com/v1/audio/speech"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    body = {
        "model": "tts-1",
        "input": text,
        "voice": entry["openai_voice"],
        "response_format": "mp3",
        "speed": speed,
    }
    try:
        async with httpx.AsyncClient() as client:
            res = await client.post(url, headers=headers, json=body, timeout=timeout_sec)
            if res.status_code != 200:
                raise ProviderError("openai", "upstream_error", f"OpenAI returned HTTP {res.status_code}")
            if not res.content:
                raise ProviderError("openai", "upstream_error", "OpenAI returned empty audio bytes")
            return res.content, "audio/mpeg"
    except httpx.TimeoutException:
        raise ProviderError("openai", "timeout", "OpenAI TTS request timed out")
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError("openai", "upstream_error", f"OpenAI TTS synthesis failed: {type(exc).__name__}")


async def synthesize_google(text: str, entry: dict, _speed: float, timeout_sec: float = 5.0) -> tuple[bytes, str]:
    url = "https://translate.google.com/translate_tts"
    params = {
        "ie": "UTF-8",
        "client": "tw-ob",
        "tl": entry["google_lang"],
        "q": text,
    }
    headers = {"User-Agent": "Mozilla/5.0"}
    try:
        async with httpx.AsyncClient() as client:
            res = await client.get(url, params=params, headers=headers, timeout=timeout_sec)
            if res.status_code != 200 or not res.content:
                raise ProviderError("google", "upstream_error", f"Google TTS returned HTTP {res.status_code}")
            return res.content, "audio/mpeg"
    except httpx.TimeoutException:
        raise ProviderError("google", "timeout", "Google TTS request timed out")
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError("google", "upstream_error", f"Google TTS failed: {type(exc).__name__}")


async def synthesize_edge(text: str, entry: dict, speed: float, _timeout_sec: float = 6.0) -> tuple[bytes, str]:
    rate_pct = 0 if abs(speed - 1.0) <= 0.06 else int(round((speed - 1.0) * 100))
    rate_str = f"+{rate_pct}%" if rate_pct >= 0 else f"{rate_pct}%"
    try:
        communicate = edge_tts.Communicate(text, entry["edge_voice"], rate=rate_str, pitch="+0Hz")
        audio_buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_buffer.write(chunk["data"])
        data = audio_buffer.getvalue()
        if not data:
            raise ProviderError("edge", "upstream_error", "Edge TTS produced empty audio")
        return data, "audio/mpeg"
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError("edge", "upstream_error", f"Edge TTS failed: {type(exc).__name__}")


PROVIDER_HANDLERS = {
    "sarvam": synthesize_sarvam,
    "openai": synthesize_openai,
    "google": synthesize_google,
    "edge": synthesize_edge,
}


def get_provider_readiness() -> dict:
    return {
        "sarvam": {
            "configured": is_real_key(os.getenv("SARVAM_API_KEY", "")),
            "requires_key": True,
        },
        "openai": {
            "configured": is_real_key(os.getenv("OPENAI_API_KEY", ""), prefix="sk-"),
            "requires_key": True,
        },
        "google": {
            "configured": True,
            "requires_key": False,
        },
        "edge": {
            "configured": True,
            "requires_key": False,
        },
    }


async def synthesize_speech(
    text: str,
    language: Optional[str] = None,
    voice: Optional[str] = None,
    provider: str = "auto",
    speed: float = 1.05,
    allow_fallback: bool = True,
) -> TTSResult:
    cleaned = (text or "").strip()
    if not cleaned:
        raise TTSValidationError("Text input must not be empty")
    if len(cleaned) > MAX_TEXT_LENGTH:
        raise TTSValidationError(f"Text exceeds maximum length of {MAX_TEXT_LENGTH} characters")

    prov = (provider or "auto").strip().lower()
    if prov not in VALID_PROVIDERS:
        raise TTSValidationError(f"Unsupported provider: {provider}")

    if not (0.5 <= speed <= 2.0):
        raise TTSValidationError("Speed must be between 0.5 and 2.0")

    _lang_key, entry = resolve_language_entry(language, voice)

    if prov == "auto":
        order = ["sarvam", "openai", "google", "edge"]
    elif allow_fallback:
        order = [prov] + [p for p in ("sarvam", "openai", "google", "edge") if p != prov]
    else:
        order = [prov]

    attempts: List[dict] = []
    started = time.perf_counter()

    for idx, p_name in enumerate(order):
        handler = PROVIDER_HANDLERS[p_name]
        p_start = time.perf_counter()
        try:
            audio_bytes, media_type = await handler(cleaned, entry, speed)
            total_ms = int((time.perf_counter() - started) * 1000)
            attempts.append({"provider": p_name, "status": "ok", "latency_ms": int((time.perf_counter() - p_start) * 1000)})
            logger.info("TTS synthesized provider=%s fallback=%s latency_ms=%d", p_name, idx > 0, total_ms)
            return TTSResult(
                audio_bytes=audio_bytes,
                media_type=media_type,
                provider=p_name,
                language_code=entry["language_code"],
                fallback_used=idx > 0,
                latency_ms=total_ms,
                attempts=attempts,
            )
        except ProviderError as err:
            attempts.append({
                "provider": p_name,
                "status": "failed",
                "category": err.category,
                "latency_ms": int((time.perf_counter() - p_start) * 1000),
            })
            logger.warning("TTS provider failed provider=%s category=%s", p_name, err.category)

    raise TTSAllProvidersFailedError(attempts)
