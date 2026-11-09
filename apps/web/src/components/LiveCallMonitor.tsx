import React, { useState, useEffect, useRef } from 'react';
import { Mic, PhoneOff, UserCheck, Radio, Volume2, ShieldAlert, Activity, PhoneCall, VolumeX, CheckCircle2, MessageSquare, Sliders } from 'lucide-react';
import { TranscriptEntry } from '../types';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import { voiceAudio } from '../lib/voiceAudio';
import { motion, AnimatePresence } from 'framer-motion';

const INITIAL_TRANSCRIPTS: TranscriptEntry[] = [
  { role: 'agent', text: 'Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aapne 3BHK premium apartment ke liye enquiry submit ki thi?', timestamp: '10:02:11' },
  { role: 'user', text: 'Haanji, actually mujhe east-facing 3BHK units ke all-inclusive price janne the.', timestamp: '10:02:16' },
  { role: 'agent', text: 'Bilkul Rahul ji! Hamare east-facing 3BHK corner units 1.35 Crore se shuru hote hain with private deck and double car parking. Kya aap Saturday ko 11:30 AM physical site walkthrough ke liye free hain?', timestamp: '10:02:22' },
];

export const LiveCallMonitor: React.FC = () => {
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>(INITIAL_TRANSCRIPTS);
  const [sentiment, setSentiment] = useState<number>(0.92);
  const [isWhispering, setIsWhispering] = useState<boolean>(false);
  const [isBargedIn, setIsBargedIn] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isCallActive, setIsCallActive] = useState<boolean>(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [activeSessionId, setActiveSessionId] = useState<string>('CALL_ACTIVE_1');
  const [targetName, setTargetName] = useState<string>('Rahul Sharma');
  const [targetPhone, setTargetPhone] = useState<string>('+91 98765 43210');
  const [selectedAgentName, setSelectedAgentName] = useState<string>('Priya');
  const [selectedDialect, setSelectedDialect] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPassDispatched, setIsPassDispatched] = useState<boolean>(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto-scroll transcript terminal
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Duration timer when call is live
  useEffect(() => {
    let timer: any;
    if (isCallActive) {
      timer = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isCallActive]);

  // Helper to synthesize agent's speech using studio-grade neural voice clips
  const speakAsAgent = (audioPath: string) => {
    if (isMuted) return;
    setIsAiSpeaking(true);
    voiceAudio.playAudio(audioPath, () => {
      setIsAiSpeaking(false);
    });
  };

  // Start Real-Time Spoken Phone Call via Microphone & Backend Trunk
  const handleStartCall = async () => {
    setIsCallActive(true);
    setCallDuration(1);
    setIsPassDispatched(false);
    
    // Play telecom ringback tone
    voiceAudio.startRinging();

    try {
      const resp = await api.triggerCall({
        toNumber: targetPhone,
        agentId: selectedAgentName.toLowerCase()
      });
      if (resp?.sessionId) setActiveSessionId(resp.sessionId);
    } catch (e) {}

    const audioMap: Record<string, { audio: string; text: string }> = {
      hinglish: {
        audio: '/audio/agent_priya_intro.mp3',
        text: `Namaste ${targetName.split(' ')[0]} ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aap abhi do minute baat kar sakte hain?`
      },
      telugu: {
        audio: '/audio/telugu_demo.mp3',
        text: `Namaskaram ${targetName.split(' ')[0]} garu! Nenu Kavya ni, Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada?`
      },
      hindi: {
        audio: '/audio/hindi_demo.mp3',
        text: `Namaste ${targetName.split(' ')[0]} ji! Main Vikram bol raha hoon Apex Capital se. Aapke loan documentation ke regarding call kiya hai.`
      },
      tamil: {
        audio: '/audio/tamil_demo.mp3',
        text: `Vanakkam ${targetName.split(' ')[0]} sir! Naan Ananya pesuren Vertex Motors-la irundhu. EV SUV test drive slot confirm pannikkalaama?`
      },
      kannada: {
        audio: '/audio/kannada_demo.mp3',
        text: `Namaskara ${targetName.split(' ')[0]} avare! Sneha illi, MedLife Clinic indha call maadta iddeve. Doctor consultation confirm maadalu call maadidvi.`
      }
    };

    const scenario = audioMap[selectedDialect] || audioMap.hinglish;

    // Simulate 1.6s ring before pick up
    setTimeout(async () => {
      await voiceAudio.playPickup();

      const initialEntry: TranscriptEntry = {
        role: 'agent',
        text: scenario.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setTranscripts([initialEntry]);
      speakAsAgent(scenario.audio);
    }, 1600);

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-IN';

      recognition.onresult = (event: any) => {
        const lastResult = event.results[event.results.length - 1];
        if (lastResult.isFinal) {
          const spokenText = lastResult[0].transcript.trim();
          if (spokenText) {
            handleUserSpoke(spokenText);
          }
        }
      };

      recognition.onerror = (err: any) => {
        console.warn('Speech recognition warning:', err);
      };

      try {
        recognition.start();
        recognitionRef.current = recognition;
      } catch (e) {
        console.warn('Speech recognition start error:', e);
      }
    }
  };

  // Handle User Speech & Generate AI Agent Response
  const handleUserSpoke = (userText: string) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const userEntry: TranscriptEntry = { role: 'user', text: userText, timestamp: time };

    let agentReply = "Hamare 3BHK corner apartments 1.35 Crore all-inclusive se start hote hain with double parking. Kya Saturday 11:30 AM walkthrough finalize karein?";
    let audioFile = '/audio/agent_priya_pricing.mp3';
    const u = userText.toLowerCase();

    if (u.includes('price') || u.includes('cost') || u.includes('budget') || u.includes('kitna') || u.includes('rate')) {
      agentReply = "Hamare 3BHK corner apartments 1.35 Crore all-inclusive se start hote hain with double parking. Kya Saturday 11:30 AM walkthrough finalize karein?";
      audioFile = '/audio/agent_priya_pricing.mp3';
      setSentiment(0.92);
    } else if (u.includes('yes') || u.includes('sure') || u.includes('saturday') || u.includes('okay') || u.includes('haan')) {
      agentReply = "Bahut badhiya! Maine Saturday 11:30 AM ka VIP slot book kar diya hai aur digital pass aapke WhatsApp par bhej diya hai. Dhanyavaad!";
      audioFile = '/audio/agent_priya_confirm.mp3';
      setSentiment(0.99);
      setIsPassDispatched(true);
      // Dispatch WhatsApp pass via API
      api.dispatchWhatsApp({
        leadPhone: targetPhone,
        passType: 'VIP_Walkthrough_Pass',
        visitDate: 'Saturday 11:30 AM',
        property: 'Horizon Residences Whitefield'
      });
    } else if (u.includes('no') || u.includes('busy') || u.includes('later')) {
      agentReply = "Koi baat nahi sir, main samajh sakti hoon. Maine property brochure aur pricing sheet aapke WhatsApp par bhej di hai. Have a wonderful day!";
      audioFile = '/audio/agent_priya_busy.mp3';
      setSentiment(0.60);
    }

    const agentEntry: TranscriptEntry = {
      role: 'agent',
      text: agentReply,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };

    setTranscripts(prev => [...prev, userEntry, agentEntry]);
    speakAsAgent(audioFile);
  };

  // Hang Up and Save Call Record to Supabase & API Gateway
  const handleHangUp = async () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    voiceAudio.stopAll();
    setIsCallActive(false);
    setIsAiSpeaking(false);

    const outcome = sentiment > 0.8 ? 'booked_appointment' : 'follow_up_requested';
    
    // Finalize session via Backend API
    try {
      await api.endCall(activeSessionId, {
        durationSeconds: callDuration,
        fullTranscript: transcripts,
        outcome,
        sentimentScore: sentiment
      });
    } catch (e) {}

    // Save session to live Supabase database directly
    if (supabase) {
      try {
        await supabase.from('call_sessions').insert({
          direction: 'outbound',
          from_number: '+91 80 4567 8901',
          to_number: '+91 98765 43210',
          duration_seconds: callDuration,
          full_transcript: transcripts,
          outcome,
          sentiment_score: sentiment,
          cost_inr: (callDuration / 60) * 5.0
        });
      } catch (err) {
        console.warn('Could not save to Supabase:', err);
      }
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 font-sans">
      {/* Dial Setup & Target Configuration Bar */}
      <div className="p-4 rounded-2xl bg-[#0A0D18] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Outbound Target:
          </span>
          <input
            type="text"
            value={targetName}
            disabled={isCallActive}
            onChange={(e) => setTargetName(e.target.value)}
            placeholder="Lead Name"
            className="bg-white/[0.04] border border-white/[0.1] rounded-xl px-3 py-1.5 text-white w-32 focus:outline-none focus:border-cyan-400"
          />
          <input
            type="text"
            value={targetPhone}
            disabled={isCallActive}
            onChange={(e) => setTargetPhone(e.target.value)}
            placeholder="+91 Mobile Number"
            className="bg-white/[0.04] border border-white/[0.1] rounded-xl px-3 py-1.5 text-cyan-300 w-40 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-[10px] uppercase">Dialect:</span>
          <select
            value={selectedDialect}
            disabled={isCallActive}
            onChange={(e: any) => {
              setSelectedDialect(e.target.value);
              const names: Record<string, string> = {
                hinglish: 'Priya',
                telugu: 'Kavya',
                hindi: 'Vikram',
                tamil: 'Ananya',
                kannada: 'Sneha'
              };
              setSelectedAgentName(names[e.target.value] || 'Priya');
            }}
            className="bg-[#070A14] border border-white/[0.1] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-cyan-400"
          >
            <option value="hinglish">Priya (Hinglish Closer)</option>
            <option value="telugu">Kavya (Telugu Specialist)</option>
            <option value="hindi">Vikram (Urban Hindi)</option>
            <option value="tamil">Ananya (Chennai Tamil)</option>
            <option value="kannada">Sneha (Bengaluru Kannada)</option>
          </select>
        </div>
      </div>

      {/* Live Telephony Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0C101C] via-[#090D18] to-[#070A14] border border-white/[0.08] p-6 shadow-2xl relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/[0.05] rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`relative w-12 h-12 rounded-2xl flex items-center justify-center border shadow-lg transition-all ${
              isCallActive 
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                : 'bg-white/[0.03] border-white/[0.07] text-slate-500'
            }`}>
              <Radio className={`w-6 h-6 ${isCallActive ? 'animate-pulse text-emerald-400' : 'text-slate-500'}`} />
              {isCallActive && (
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-[#090D18] animate-ping" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-extrabold text-white tracking-tight font-heading">{targetName}</h2>
                <span className="font-mono text-xs text-cyan-300 bg-cyan-500/10 px-2.5 py-0.5 rounded-full border border-cyan-500/25 font-medium tabular-nums">
                  {targetPhone}
                </span>
                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border font-mono ${
                  isCallActive 
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' 
                    : 'bg-white/[0.04] text-slate-400 border-white/[0.08]'
                }`}>
                  {isCallActive ? 'Connected (Live Voice)' : 'Standby'}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                <span>Agent: <strong className="text-slate-200">{selectedAgentName} ({selectedDialect})</strong></span>
                <span className="text-slate-600">·</span>
                <span className="text-cyan-400/90 font-mono text-[11px]">Regional Accent</span>
                <span className="text-slate-600">·</span>
                <span className="font-mono text-slate-300 tabular-nums">Duration: {callDuration}s</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.07]">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1 font-mono">
                <Activity className="w-3 h-3 text-cyan-400" /> Buyer Intent Radar
              </span>
              <div className="text-base font-extrabold text-emerald-400 font-mono tracking-tight flex items-center gap-1.5 mt-0.5 tabular-nums">
                <span>{(sentiment * 100).toFixed(0)}%</span>
                <span className="text-xs font-sans text-slate-300 font-normal">
                  {sentiment > 0.8 ? '· High Intent' : '· Warm Followup'}
                </span>
              </div>
            </div>

            {/* Audio Waveform Equalizer */}
            <div className="flex items-end gap-1 h-8 px-2 py-1 bg-black/40 rounded-xl border border-white/[0.06]">
              <span className={`w-1 bg-cyan-400 rounded-full ${isAiSpeaking ? 'eq-bar-1' : 'h-1'}`} />
              <span className={`w-1 bg-teal-300 rounded-full ${isAiSpeaking ? 'eq-bar-2' : 'h-2'}`} />
              <span className={`w-1 bg-iris-400 rounded-full ${isAiSpeaking ? 'eq-bar-3' : 'h-1'}`} />
              <span className={`w-1 bg-cyan-300 rounded-full ${isAiSpeaking ? 'eq-bar-4' : 'h-3'}`} />
              <span className={`w-1 bg-emerald-400 rounded-full ${isAiSpeaking ? 'eq-bar-5' : 'h-1'}`} />
            </div>
          </div>
        </div>
      </div>

      {/* Transcript Console Terminal */}
      <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 shadow-2xl relative overflow-hidden flex flex-col justify-between h-[380px]">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.06] text-xs">
          <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] flex items-center gap-2 font-mono">
            <Volume2 className="w-4 h-4 text-cyan-400" /> Full-Duplex Neural Audio Stream
          </span>
          <span className="text-slate-400 font-mono text-[11px] flex items-center gap-1.5">
            {isAiSpeaking ? (
              <span className="text-cyan-300 flex items-center gap-1 font-semibold">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" /> Agent Speaking
              </span>
            ) : isCallActive ? (
              <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" /> Listening to Mic...
              </span>
            ) : (
              'Session Standby'
            )}
          </span>
        </div>

        <div className="space-y-4 overflow-y-auto pr-2 py-4 flex-1 scrollbar-thin">
          <AnimatePresence>
            {transcripts.map((msg, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={`flex ${msg.role === 'agent' ? 'justify-start' : 'justify-end'}`}
              >
                <div className={`max-w-[75%] flex flex-col ${msg.role === 'agent' ? 'items-start' : 'items-end'}`}>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mb-1 font-mono">
                    <span>{msg.role === 'agent' ? 'AI Voice Agent (Priya)' : 'Lead (Rahul Sharma)'}</span>
                    <span className="text-slate-600">·</span>
                    <span className="tabular-nums">{msg.timestamp}</span>
                  </div>

                  <div className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'agent'
                      ? 'bg-[#10162A] text-slate-100 border border-cyan-500/25 rounded-tl-none shadow-md'
                      : 'bg-[#06080F] text-slate-200 border border-white/[0.08] rounded-tr-none'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Interactive In-Call Test Responses & WhatsApp Pass Notification */}
      {isCallActive && (
        <div className="p-4 rounded-2xl bg-[#080B14] border border-cyan-500/25 space-y-3">
          <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between">
            <span>Click to test agent objection handling or speak into microphone:</span>
            <span className="text-cyan-400 font-bold">Natural Voice Audio Active</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              onClick={() => handleUserSpoke("Corner 3BHK flats ka price kitna hai all-inclusive?")}
              className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-200 text-left font-mono hover:border-cyan-400 transition"
            >
              "3BHK Price kitna hai?"
            </button>
            <button
              onClick={() => handleUserSpoke("Haan Saturday 11:30 AM walkthrough slot finalize kar dijiye.")}
              className="p-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-xs text-cyan-300 text-left font-mono transition"
            >
              "Saturday 11:30 AM confirm"
            </button>
            <button
              onClick={() => handleUserSpoke("Main abhi meeting mein hoon, baad mein brochure dekhunga.")}
              className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-300 text-left font-mono hover:border-slate-500 transition"
            >
              "Abhi busy hoon, baad mein"
            </button>
          </div>
        </div>
      )}

      {isPassDispatched && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>WhatsApp VIP Gate Pass & Location Pin Dispatched to {targetPhone}</span>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        </motion.div>
      )}

      {/* Control Actions Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Toggle Call Button */}
        {!isCallActive ? (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleStartCall}
            className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/25 font-heading"
          >
            <PhoneCall className="w-4 h-4 fill-slate-950" />
            <span>Start Live Audio Call</span>
          </motion.button>
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleHangUp}
            className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 font-heading"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Hang Up & Save Call</span>
          </motion.button>
        )}

        {/* Whisper Coach Button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsWhispering(!isWhispering)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border font-heading ${
            isWhispering
              ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg shadow-cyan-500/25'
              : 'bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-cyan-500/30'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span>{isWhispering ? 'Whispering Active' : 'Whisper to Agent'}</span>
        </motion.button>

        {/* Barge-In Takeover Button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsBargedIn(!isBargedIn)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border font-heading ${
            isBargedIn
              ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/25 animate-pulse'
              : 'bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-rose-500/30'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{isBargedIn ? 'Human Takeover (Active)' : 'Barge-In Takeover'}</span>
        </motion.button>

        {/* Audio Mute/Listen Toggle */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsMuted(!isMuted)}
          className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-white/[0.15] font-heading"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-slate-400" />}
          <span>{isMuted ? 'Unmute Audio' : 'Mute Audio Feed'}</span>
        </motion.button>
      </div>

      {isWhispering && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-200 text-xs flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            <strong>Whisper Coach Mode:</strong> Your microphone input is routed exclusively to the agent's internal reasoning loop. The customer cannot hear your voice.
          </span>
        </motion.div>
      )}
    </div>
  );
};
