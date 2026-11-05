import React, { useState, useEffect, useRef } from 'react';
import { Mic, PhoneOff, UserCheck, Radio, Volume2, ShieldAlert, Activity } from 'lucide-react';
import { TranscriptEntry, CallSession } from '../types';

const MOCK_TRANSCRIPTS: TranscriptEntry[] = [
  { role: 'agent', text: 'Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aapne 3BHK premium apartment ke liye enquiry submit ki thi?', timestamp: '10:02:11' },
  { role: 'user', text: 'Haanji, actually mujhe east-facing 3BHK units ke all-inclusive price janne the.', timestamp: '10:02:16' },
  { role: 'agent', text: 'Bilkul Rahul ji! Hamare east-facing 3BHK corner units 1.35 Crore se shuru hote hain with private deck and double car parking. Kya aap Saturday ko 11:30 AM physical site walkthrough ke liye free hain?', timestamp: '10:02:22' },
  { role: 'user', text: 'Saturday 11:30 AM theek rahega. Kya aap location aur entry pass WhatsApp par bhej sakte hain?', timestamp: '10:02:29' },
  { role: 'agent', text: 'Maine turant aapke isi number par WhatsApp pass trigger kar diya hai. Hamare sales manager Mr. Verma wahan aapko assist karenge. Thank you!', timestamp: '10:02:35' },
];

const MOCK_CALL: CallSession = {
  id: 'CALL-IND-9024',
  leadName: 'Rahul Sharma',
  leadPhone: '+91 98765 43210',
  agentName: 'Priya (Real Estate Lead Closer)',
  language: 'Hinglish Metro',
  sentiment: 0.92,
  status: 'live',
  durationSeconds: 48,
  createdAt: '2026-11-05T10:02:00Z',
};

export const LiveCallMonitor: React.FC = () => {
  const [transcripts] = useState<TranscriptEntry[]>(MOCK_TRANSCRIPTS);
  const [sentiment] = useState<number>(MOCK_CALL.sentiment);
  const [isWhispering, setIsWhispering] = useState<boolean>(false);
  const [isBargedIn, setIsBargedIn] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 font-sans">
      {/* Live Active Telephony Stream Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#121520] via-[#0E1017] to-[#0A0C12] border border-white/[0.09] p-6 shadow-2xl relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/[0.06] rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Live Pulsing Beacon */}
            <div className="relative w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <Radio className="w-6 h-6 text-emerald-400 animate-pulse" />
              <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-[#0E1017] animate-ping" />
            </div>

            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-extrabold text-white tracking-tight">{MOCK_CALL.leadName}</h2>
                <span className="font-mono text-xs text-amber-400/90 bg-amber-400/10 px-2.5 py-0.5 rounded-full border border-amber-400/20 font-medium">
                  {MOCK_CALL.leadPhone}
                </span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Connected
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                <span>Agent: <strong className="text-slate-200">{MOCK_CALL.agentName}</strong></span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400/80">{MOCK_CALL.language}</span>
                <span className="text-slate-600">·</span>
                <span className="font-mono text-slate-300">Active {MOCK_CALL.durationSeconds}s</span>
              </div>
            </div>
          </div>

          {/* Real-time AI Sentiment Meter */}
          <div className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                <Activity className="w-3 h-3 text-amber-400" /> Intent Confidence
              </span>
              <div className="text-base font-extrabold text-emerald-400 font-mono tracking-tight flex items-center gap-1.5 mt-0.5">
                <span>{(sentiment * 100).toFixed(0)}%</span>
                <span className="text-xs font-sans text-slate-300">· High Buyer Intent</span>
              </div>
            </div>

            {/* Simulated Animated Equalizer Bars */}
            <div className="flex items-end gap-1 h-8 px-2 py-1 bg-black/40 rounded-xl border border-white/[0.06]">
              <span className="w-1 bg-amber-400 rounded-full eq-bar-1" />
              <span className="w-1 bg-amber-300 rounded-full eq-bar-2" />
              <span className="w-1 bg-amber-500 rounded-full eq-bar-3" />
              <span className="w-1 bg-amber-400 rounded-full eq-bar-4" />
              <span className="w-1 bg-amber-200 rounded-full eq-bar-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Live Audio Transcript Terminal */}
      <div className="rounded-3xl bg-[#0D0F16] border border-white/[0.08] p-6 shadow-2xl relative overflow-hidden flex flex-col justify-between h-[380px]">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.07] text-xs">
          <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-amber-400" /> Real-time Speech-to-Text Pipeline (Deepgram Nova-3 · 162ms)
          </span>
          <span className="text-slate-400 font-mono text-[11px]">Stream: RTP_G711_ULAW</span>
        </div>

        <div className="space-y-4 overflow-y-auto pr-2 py-4 flex-1 scrollbar-thin">
          {transcripts.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'agent' ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[75%] flex flex-col ${msg.role === 'agent' ? 'items-start' : 'items-end'}`}>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 mb-1 font-mono">
                  <span>{msg.role === 'agent' ? 'AI Voice Agent (Priya)' : 'Lead (Rahul Sharma)'}</span>
                  <span className="text-slate-600">·</span>
                  <span>{msg.timestamp}</span>
                </div>
                <div
                  className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed border transition-all ${
                    msg.role === 'agent'
                      ? 'bg-[#151926] text-slate-100 rounded-tl-none border-amber-500/25 shadow-sm'
                      : 'bg-emerald-950/40 text-emerald-100 rounded-tr-none border-emerald-500/30'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>End-to-end telemetry: Audio in → STT 162ms → LLM 210ms → TTS 118ms = 490ms total latency</span>
          <span className="text-emerald-400">Zero packet drop</span>
        </div>
      </div>

      {/* Supervisor Command Action Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Whisper Coach Button */}
        <button
          onClick={() => setIsWhispering(!isWhispering)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border ${
            isWhispering
              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/25'
              : 'bg-[#0E1017] hover:bg-[#151824] text-slate-300 border-white/[0.08] hover:border-amber-500/30'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span>{isWhispering ? 'Whispering to Agent (Active)' : 'Whisper to Agent'}</span>
        </button>

        {/* Barge-In Takeover Button */}
        <button
          onClick={() => setIsBargedIn(!isBargedIn)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border ${
            isBargedIn
              ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/25 animate-pulse'
              : 'bg-[#0E1017] hover:bg-[#151824] text-slate-300 border-white/[0.08] hover:border-rose-500/30'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{isBargedIn ? 'Human Controlling Call' : 'Barge-In Takeover'}</span>
        </button>

        {/* Audio Mute/Listen Toggle */}
        <button
          onClick={() => setIsMuted(!isMuted)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border bg-[#0E1017] hover:bg-[#151824] text-slate-300 border-white/[0.08] hover:border-white/[0.15]`}
        >
          <Volume2 className="w-4 h-4 text-slate-400" />
          <span>{isMuted ? 'Unmute Live Audio' : 'Mute Audio Feed'}</span>
        </button>

        {/* Terminate Call Button */}
        <button
          onClick={() => alert('Call disconnect signal dispatched to Exotel/carrier trunk.')}
          className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border-rose-800/40 hover:border-rose-600/50 shadow-sm"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Hang Up Call</span>
        </button>
      </div>

      {isWhispering && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>Whisper Mode Activated:</strong> Your microphone is streaming exclusively into the AI agent's internal reasoning context. The customer cannot hear your voice.
          </span>
        </div>
      )}
    </div>
  );
};
