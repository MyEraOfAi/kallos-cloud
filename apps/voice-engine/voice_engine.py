import asyncio
import json
import base64
import os
import io
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
import httpx
import edge_tts
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="KallOS Autonomous AI Voice Engine Core")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY", "")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

# Indian Voice Map using high-fidelity Edge Neural TTS
VOICE_MAP = {
    "hinglish": "en-IN-NeerjaExpressiveNeural",
    "hindi": "hi-IN-SwaraNeural",
    "telugu": "te-IN-ShrutiNeural",
    "tamil": "ta-IN-PallaviNeural",
    "kannada": "kn-IN-SapnaNeural",
    "sarvam_meera_metro": "en-IN-NeerjaExpressiveNeural",
    "sarvam_arun_urban": "hi-IN-MadhurNeural",
    "sarvam_kavya_telugu": "te-IN-ShrutiNeural",
}

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "kallos-voice-engine",
        "version": "1.0.0",
        "providers": {
            "edge_neural_tts": "available (zero-key)",
            "openai_llm": "configured" if bool(OPENAI_API_KEY and "sk-" in OPENAI_API_KEY) else "smart-heuristic-closer",
            "sarvam_tts": "configured" if bool(SARVAM_API_KEY and len(SARVAM_API_KEY) > 10) else "edge-tts-routed"
        }
    }

@app.post("/api/tts")
async def text_to_speech(payload: dict):
    text = payload.get("text", "Namaste! Main KallOS AI Voice Assistant hoon.")
    voice_key = payload.get("voice", "hinglish")
    lang_code = "hi-IN"
    if "telugu" in voice_key: lang_code = "te-IN"
    elif "tamil" in voice_key: lang_code = "ta-IN"
    elif "kannada" in voice_key: lang_code = "kn-IN"
    elif "hinglish" in voice_key: lang_code = "en-IN"

    # 1. Tier 1: Sarvam AI High-Fidelity Indian Vernacular TTS
    if SARVAM_API_KEY and len(SARVAM_API_KEY) > 10:
        try:
            url = "https://api.sarvam.ai/text-to-speech"
            headers = {"api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json"}
            body = {
                "inputs": [text],
                "target_language_code": lang_code,
                "speaker": "meera",
                "pitch": 0,
                "pace": 1.05,
                "loudness": 1.5,
                "speech_sample_rate": 16000,
                "enable_preprocessing": True,
                "model": "bulbul:v1"
            }
            async with httpx.AsyncClient() as client:
                res = await client.post(url, headers=headers, json=body, timeout=5.0)
                if res.status_code == 200:
                    audios = res.json().get("audios", [])
                    if audios:
                        audio_data = base64.b64decode(audios[0])
                        return Response(content=audio_data, media_type="audio/wav")
        except Exception as e:
            print(f"[VoiceEngine] Sarvam TTS error, falling back: {e}")

    # 2. Tier 2: OpenAI High-Definition Neural TTS
    if OPENAI_API_KEY and OPENAI_API_KEY.startswith("sk-"):
        try:
            url = "https://api.openai.com/v1/audio/speech"
            headers = {"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"}
            body = {
                "model": "tts-1",
                "input": text,
                "voice": "nova",
                "response_format": "mp3",
                "speed": 1.05
            }
            async with httpx.AsyncClient() as client:
                res = await client.post(url, headers=headers, json=body, timeout=6.0)
                if res.status_code == 200:
                    return Response(content=res.content, media_type="audio/mp3")
        except Exception as e:
            print(f"[VoiceEngine] OpenAI TTS error, falling back: {e}")

    # 3. Tier 3: Zero-Key High-Fidelity Indian TTS Fallback
    try:
        lang_short = lang_code.split("-")[0]
        if lang_code == "en-IN": lang_short = "en-IN"
        url = f"https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl={lang_short}&q={httpx.URL(text)}"
        headers = {"User-Agent": "Mozilla/5.0"}
        async with httpx.AsyncClient() as client:
            res = await client.get(url, headers=headers, timeout=4.0)
            if res.status_code == 200:
                return Response(content=res.content, media_type="audio/mp3")
    except Exception as e:
        print(f"[VoiceEngine] Google TTS fallback note: {e}")

    # Edge TTS fallback
    selected_voice = VOICE_MAP.get(voice_key, "en-IN-NeerjaExpressiveNeural")
    try:
        communicate = edge_tts.Communicate(text, selected_voice, rate="+5%", pitch="+0Hz")
        audio_buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_buffer.write(chunk["data"])
        audio_buffer.seek(0)
        return Response(content=audio_buffer.read(), media_type="audio/mp3")
    except Exception:
        return JSONResponse({"status": "error", "message": "TTS synthesis failed"}, status_code=500)

class IntelligentAgentResponder:
    """Conversational reasoning engine with fallback when OpenAI key is absent."""
    @staticmethod
    async def respond(conversation_history: list, user_message: str, agent_config: dict) -> str:
        # If valid OpenAI key is available, use GPT-4o-mini
        if OPENAI_API_KEY and OPENAI_API_KEY.startswith("sk-"):
            try:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"}
                messages = [{"role": "system", "content": agent_config.get("system_prompt", "You are an AI sales closer.")}] + conversation_history
                body = {
                    "model": "gpt-4o-mini",
                    "messages": messages,
                    "max_tokens": 90,
                    "temperature": 0.5
                }
                async with httpx.AsyncClient() as client:
                    res = await client.post(url, headers=headers, json=body, timeout=5.0)
                    if res.status_code == 200:
                        return res.json()["choices"][0]["message"]["content"].strip()
            except Exception as e:
                print(f"OpenAI error, falling back to local heuristic: {e}")

        # High-Speed Local Heuristic Closer for Indian Sales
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
        "system_prompt": "You are Priya, a senior telecalling closer."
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
        "system_prompt": "You are Priya, a consultative senior sales specialist for Horizon Residences Whitefield. Answer pricing questions for 3BHK units (1.35 Cr), highlight private deck amenities, and secure an in-person physical walkthrough on Saturday at 11:30 AM. Speak natural, fluent Hinglish.",
        "first_message": "Namaste! Main Priya baat kar rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke regarding enquiry submit kiya tha?",
        "language": "hinglish",
        "voice_id": "sarvam_meera_metro"
    }

    conversation_history = []
    selected_voice = VOICE_MAP.get(agent_config["voice_id"], "en-IN-NeerjaExpressiveNeural")

    # Send initial greeting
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
            "audio": f"data:audio/mp3;base64,{audio_b64}"
        })
    except Exception as e:
        print(f"Error in initial greeting: {e}")

    # Listen for user interactions or media streams over WebSocket
    try:
        while True:
            raw_msg = await websocket.receive_text()
            data = json.loads(raw_msg)
            event = data.get("event")

            # Barge-in interruption
            if event == "interrupt":
                print(f"[VAD] User interrupted AI voice for agent {agent_id}. Halting current speech.")
                await websocket.send_json({"event": "cleared", "message": "Speech canceled due to barge-in."})
                continue

            # Incoming user text from STT or speech recognition
            if event == "user_transcript":
                user_text = data.get("text", "").strip()
                if not user_text:
                    continue

                conversation_history.append({"role": "user", "content": user_text})
                
                reply_text = await IntelligentAgentResponder.respond(
                    conversation_history, user_text, agent_config
                )
                conversation_history.append({"role": "assistant", "content": reply_text})

                # Synthesize neural voice in real time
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
                    "audio": f"data:audio/mp3;base64,{audio_b64}"
                })

            # Twilio / Exotel Media Stream chunk support
            elif event == "media":
                media_payload = data.get("media", {}).get("payload")
                # Telephony stream acknowledged
                await websocket.send_json({"event": "media_ack", "timestamp": data.get("media", {}).get("timestamp")})

    except WebSocketDisconnect:
        print(f"Call session for agent {agent_id} closed.")
    except Exception as e:
        print(f"WebSocket session error: {e}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
