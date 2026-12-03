import os
import sys
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from fastapi.testclient import TestClient
from tts_providers import ProviderError, is_real_key
from voice_engine import app


class VoiceEngineUnitTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_and_voices_endpoints(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "healthy")
        self.assertIn("hinglish", data["supported_languages"])
        self.assertNotIn("malayalam", data["supported_languages"])

        voices_res = self.client.get("/api/voices")
        self.assertEqual(voices_res.status_code, 200)
        voices = voices_res.json()["voices"]
        hinglish = next(v for v in voices if v["language_key"] == "hinglish")
        self.assertTrue(hinglish["available"])

    def test_placeholder_keys_not_treated_as_configured(self):
        self.assertFalse(is_real_key("your_sarvam_key_here"))
        self.assertFalse(is_real_key("sk-placeholder-key", prefix="sk-"))
        self.assertTrue(is_real_key("sk-proj-1234567890", prefix="sk-"))

    def test_tts_validation_errors(self):
        # Empty text
        r1 = self.client.post("/api/tts", json={"text": "   ", "language": "hinglish"})
        self.assertEqual(r1.status_code, 400)

        # Too long
        r2 = self.client.post("/api/tts", json={"text": "a" * 1001, "language": "hinglish"})
        self.assertEqual(r2.status_code, 400)

        # Unsupported language
        r3 = self.client.post("/api/tts", json={"text": "Hello", "language": "klingon"})
        self.assertEqual(r3.status_code, 400)

        # Planned / unverified language
        r4 = self.client.post("/api/tts", json={"text": "Hello", "language": "malayalam"})
        self.assertEqual(r4.status_code, 400)

        # Invalid provider
        r5 = self.client.post("/api/tts", json={"text": "Hello", "provider": "unknown_tts"})
        self.assertEqual(r5.status_code, 400)

    def test_provider_selection_and_fallback(self):
        fake_mp3 = b"ID3" + b"\x00" * 64
        with patch.dict(
            "tts_providers.PROVIDER_HANDLERS",
            {
                "sarvam": AsyncMock(side_effect=ProviderError("sarvam", "configuration_error", "missing")),
                "openai": AsyncMock(side_effect=ProviderError("openai", "timeout", "timed out")),
                "google": AsyncMock(return_value=(fake_mp3, "audio/mpeg")),
                "edge": AsyncMock(return_value=(fake_mp3, "audio/mpeg")),
            },
        ):
            res = self.client.post("/api/tts", json={"text": "Namaste Rahul ji", "language": "hinglish"})
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.headers["content-type"], "audio/mpeg")
            self.assertEqual(res.headers["x-tts-provider"], "google")
            self.assertEqual(res.headers["x-tts-fallback-used"], "true")
            self.assertEqual(res.content, fake_mp3)

    def test_all_providers_failed_returns_502(self):
        with patch.dict(
            "tts_providers.PROVIDER_HANDLERS",
            {
                "sarvam": AsyncMock(side_effect=ProviderError("sarvam", "upstream_error", "fail")),
                "openai": AsyncMock(side_effect=ProviderError("openai", "upstream_error", "fail")),
                "google": AsyncMock(side_effect=ProviderError("google", "upstream_error", "fail")),
                "edge": AsyncMock(side_effect=ProviderError("edge", "upstream_error", "fail")),
            },
        ):
            res = self.client.post("/api/tts", json={"text": "Namaste", "language": "hinglish"})
            self.assertEqual(res.status_code, 502)
            self.assertEqual(res.json()["code"], "TTS_PROVIDER_FAILURE")

    def test_real_google_tts_synthesis(self):
        # Integration test against actual Google TTS provider (zero-key)
        res = self.client.post(
            "/api/tts",
            json={"text": "Namaste Rahul ji, Saturday site visit confirm karein?", "language": "hinglish", "provider": "google", "allow_fallback": False},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers["content-type"], "audio/mpeg")
        self.assertEqual(res.headers["x-tts-provider"], "google")
        self.assertGreater(len(res.content), 1000)


if __name__ == "__main__":
    unittest.main()
