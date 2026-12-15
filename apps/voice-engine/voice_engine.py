import base64
import io
import json
import os
import uuid
from typing import Optional

import edge_tts
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from tts_providers import (
    VOICE_REGISTRY,
    TTSAllProvidersFailedError,
    TTSValidationError,
    get_provider_readiness,
    is_real_key,
    synthesize_speech,
)

load_dotenv()

app = FastAPI(title="KallOS Autonomous AI Voice Engine Core")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


class TTSRequest(BaseModel):
    text: str
    language: Optional[str] = None
    voice: Optional[str] = None
    provider: str = "auto"
    speed: float = Field(default=1.05, ge=0.5, le=2.0)
    allow_fallback: bool = True
    request_id: Optional[str] = None


@app.get("/health")
async def health_check():
    readiness = get_provider_readiness()
    return {
        "status": "healthy",
        "service": "kallos-voice-engine",
        "version": "1.1.0",
        "providers": {
            "sarvam_tts": "configured" if readiness["sarvam"]["configured"] else "unconfigured",
            "openai_tts": "configured" if readiness["openai"]["configured"] else "unconfigured",
            "openai_llm": "configured" if is_real_key(os.getenv("OPENAI_API_KEY", ""), prefix="sk-") else "smart-heuristic-closer",
            "google_tts": "available (zero-key)",
            "edge_neural_tts": "available (zero-key)",
        },
        "supported_languages": [k for k, v in VOICE_REGISTRY.items() if v["available"]],
    }


@app.get("/api/voices")
async def list_voices():
    return {
        "voices": [
            {
                "language_key": k,
                "language": v["language"],
                "language_code": v["language_code"],
                "voice_id": v["voice_id"],
                "available": v["available"],
                "config_requirements": v["config_requirements"],
            }
            for k, v in VOICE_REGISTRY.items()
        ],
        "providers": get_provider_readiness(),
    }


@app.post("/api/tts")
async def text_to_speech(payload: TTSRequest):
    req_id = payload.request_id or str(uuid.uuid4())
    try:
        result = await synthesize_speech(
            text=payload.text,
            language=payload.language,
            voice=payload.voice,
            provider=payload.provider,
            speed=payload.speed,
            allow_fallback=payload.allow_fallback,
        )
        return Response(
            content=result.audio_bytes,
            media_type=result.media_type,
            headers={
                "X-TTS-Provider": result.provider,
                "X-TTS-Language": result.language_code,
                "X-TTS-Fallback-Used": str(result.fallback_used).lower(),
                "X-TTS-Latency-Ms": str(result.latency_ms),
                "X-Request-Id": req_id,
            },
        )
    except TTSValidationError as exc:
        return JSONResponse(
            status_code=400,
            content={"error": str(exc), "code": "VALIDATION_ERROR", "request_id": req_id},
        )
    except TTSAllProvidersFailedError as exc:
        return JSONResponse(
            status_code=502,
            content={
                "error": "TTS synthesis failed across configured providers",
                "code": "TTS_PROVIDER_FAILURE",
                "attempts": exc.errors,
                "request_id": req_id,
            },
        )


class IntelligentAgentResponder:
    """Conversational reasoning engine with fallback when OpenAI key is absent."""

    @staticmethod
    async def respond(conversation_history: list, user_message: str, agent_config: dict) -> str:
        api_key = os.getenv("OPENAI_API_KEY", "")
        if is_real_key(api_key, prefix="sk-"):
            try:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
                messages = [{"role": "system", "content": agent_config.get("system_prompt", "You are an AI sales closer.")}] + conversation_history
                body = {
                    "model": "gpt-4o-mini",
                    "messages": messages,
                    "max_tokens": 90,
                    "temperature": 0.5,
                }
                async with httpx.AsyncClient() as client:
                    res = await client.post(url, headers=headers, json=body, timeout=5.0)
                    if res.status_code == 200:
                        return res.json()["choices"][0]["message"]["content"].strip()
            except Exception as e:
                print(f"OpenAI error, falling back to local heuristic: {e}")

        u = user_message.lower()
        lang = agent_config.get("language", "hinglish")

        if any(w in u for w in ["price", "cost", "rate", "kitna", "budget", "amount", "rupaye"]):
            if "telugu" in lang:
                return "Gated community units 85 Lakhs nundi start avutayi andi. Meeru direct site visit plan cheyochha?"
            elif "hindi" in lang:
                return "Hamare apartments 1.35 Crore all-inclusive se start hote hain. Saturday 11 AM walkthrough finalize karein?"
            else:
                return "The corner 3BHK units start from 1.35 Cr all-inclusive with private terrace access. Would Saturday at 11:30 AM work for an in-person walkthrough?"

        elif any(w in u for w in ["yes", "ha", "haan", "sure", "theek", "okay", "saturday", "sunday", "avunu", "kandippa"]):
            if "telugu" in lang:
                return "Chala santosham andi! Weekend visit pass mariyu location pin nenu mee WhatsApp ki pampistunnanu. Dhanyavadalu!"
            elif "hindi" in lang:
                return "Bahut badiya! Maine Saturday 11 AM ka slot book kar diya hai aur location pass aapke WhatsApp par bhej diya hai. Shubh din!"
            else:
                return "Perfect! I have confirmed your appointment for Saturday 11:30 AM and dispatched the digital gate pass to your WhatsApp. Looking forward to hosting you!"

        elif any(w in u for w in ["no", "busy", "later", "baad", "time nahi", "vaddu"]):
            if "telugu" in lang:
                return "Sare andi, mee time ki dhanyavadalu. Ee brochures mee WhatsApp lo share chesamu, meere chuskondi."
            elif "hindi" in lang:
                return "Koi baat nahi sir, main samajh sakti hoon. Main property brochure aapke WhatsApp par bhej rahi hoon jab time mile tab dekhiyega."
            else:
                return "Completely understand! I have dropped the complete brochure and pricing sheets on your WhatsApp so you can review at your convenience. Have a great day!"

        else:
            if "telugu" in lang:
                return "Nenu Fortune Heights nundi Kavya ni. 2BHK and 3BHK luxury flats gurinchi mee query ki sambandhinchi help cheyagalanu."
            elif "hindi" in lang:
                return "Main Priya bol rahi hoon Whitefield Residences se. Hamare 3BHK flats ki complete details share karne ke liye call kiya hai."
            else:
                return "I'm Priya from Horizon Residences Whitefield. We have brand new 3BHK corner units available. Would you like to schedule a quick walkthrough this weekend?"


@app.post("/api/v1/voice/respond")
async def generate_response(payload: dict):
    user_message = payload.get("message", "")
    agent_config = payload.get("agent", {
        "language": "hinglish",
        "system_prompt": "You are Priya, a senior telecalling closer.",
    })
    history = payload.get("history", [])

    reply = await IntelligentAgentResponder.respond(history, user_message, agent_config)
    return {"reply": reply, "language": agent_config.get("language")}


@app.websocket("/ws/call/{agent_id}")
async def voice_websocket_endpoint(websocket: WebSocket, agent_id: str):
    await websocket.accept()

    agent_config = {
        "id": agent_id,
        "name": "Priya",
        "system_prompt": "You are Priya, a consultative senior sales specialist for Horizon Residences Whitefield.",
        "first_message": "Namaste! Main Priya baat kar rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke regarding enquiry submit kiya tha?",
        "language": "hinglish",
        "voice_id": "sarvam_meera_metro",
    }

    conversation_history = []
    selected_voice = VOICE_REGISTRY["hinglish"]["edge_voice"]

    try:
        greeting_text = agent_config["first_message"]
        conversation_history.append({"role": "assistant", "content": greeting_text})

        communicate = edge_tts.Communicate(greeting_text, selected_voice, rate="+5%")
        audio_bytes = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_bytes.write(chunk["data"])

        audio_b64 = base64.b64encode(audio_bytes.getvalue()).decode("utf-8")
        await websocket.send_json({
            "event": "transcript",
            "role": "agent",
            "text": greeting_text,
            "audio": f"data:audio/mp3;base64,{audio_b64}",
        })
    except Exception as e:
        print(f"Error in initial greeting: {e}")

    try:
        while True:
            raw_msg = await websocket.receive_text()
            data = json.loads(raw_msg)
            event = data.get("event")

            if event == "interrupt":
                await websocket.send_json({"event": "cleared", "message": "Speech canceled due to barge-in."})
                continue

            if event == "user_transcript":
                user_text = data.get("text", "").strip()
                if not user_text:
                    continue

                conversation_history.append({"role": "user", "content": user_text})
                reply_text = await IntelligentAgentResponder.respond(
                    conversation_history, user_text, agent_config
                )
                conversation_history.append({"role": "assistant", "content": reply_text})

                communicate = edge_tts.Communicate(reply_text, selected_voice, rate="+5%")
                audio_bytes = io.BytesIO()
                async for chunk in communicate.stream():
                    if chunk["type"] == "audio":
                        audio_bytes.write(chunk["data"])

                audio_b64 = base64.b64encode(audio_bytes.getvalue()).decode("utf-8")
                await websocket.send_json({
                    "event": "transcript",
                    "role": "agent",
                    "text": reply_text,
                    "audio": f"data:audio/mp3;base64,{audio_b64}",
                })

            elif event == "media":
                await websocket.send_json({"event": "media_ack", "timestamp": data.get("media", {}).get("timestamp")})

    except WebSocketDisconnect:
        print(f"Call session for agent {agent_id} closed.")
    except Exception as e:
        print(f"WebSocket session error: {e}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
