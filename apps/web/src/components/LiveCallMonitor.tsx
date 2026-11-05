import React, { useState, useEffect, useRef } from 'react';
import { Mic, PhoneOff, UserCheck, Radio, Sparkles } from 'lucide-react';
import { TranscriptEntry, CallSession } from '../types';

const MOCK_TRANSCRIPTS: TranscriptEntry[] = [
  { role: 'agent', text: 'Namaste Rahul ji! Main Kavya bol rahi hoon Banjara Hills Heights se.', timestamp: '10:02:11' },
  { role: 'user', text: 'Haanji, actually mujhe 3BHK ke prices janne the.', timestamp: '10:02:16' },
  { role: 'agent', text: 'Ji bilkul! Humare yahan 3BHK 1.2 se 1.8 Crore tak aa jaate hain. Aapka budget kaunsa range mein hai?', timestamp: '10:02:22' },
];

const MOCK_CALL: CallSession = {
  id: 'call-1',
  leadName: 'Rahul Sharma',
  leadPhone: '+91 98765 43210',
  agentName: 'Kavya',
  language: 'Hinglish',
  sentiment: 0.85,
  status: 'live',
  durationSeconds: 32,
  createdAt: '2026-11-05T10:02:00Z',
};

const sentimentLabel = (s: number): { text: string; cls: string } => {
  if (s >= 0.7) return { text: 'High Intent', cls: 'text-emerald-400' };
  if (s >= 0.3) return { text: 'Moderate Interest', cls: 'text-amber-400' };
  return { text: 'Low Interest', cls: 'text-rose-400' };
};

export const LiveCallMonitor: React.FC = () => {
  const [transcripts] = useState<TranscriptEntry[]>(MOCK_TRANSCRIPTS);
  const [sentiment] = useState<number>(MOCK_CALL.sentiment);
  const [isWhispering, setIsWhispering] = useState<boolean>(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const label = sentimentLabel(sentiment);

  return (
    <div className="w-full max-w-5xl mx-auto p-4">
      {/* Active call banner */}
      <div className="flex items-center gap-3 mb-6 bg-purple-900/30 border border-purple-700/40 rounded-2xl px-5 py-4 backdrop-blur-sm">
        <div className="relative">
          <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
          <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full" />
        </div>
        <div className="flex-1">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-base">{MOCK_CALL.leadName}</span>
            <span className="text-xs text-purple-300/70">{MOCK_CALL.leadPhone}</span>
          </div>
          <div className="text-xs text-purple-400">
            Agent: <span className="text-purple-200">{MOCK_CALL.agentName}</span> · {MOCK_CALL.language} · Live for {MOCK_CALL.durationSeconds}s
          </div>
        </div>
        <div className="flex items-center gap-2 bg-purple-950/60 px-3 py-2 rounded-xl border border-purple-700/30">
          <Sparkles className="w-4 h-4 text-amber-400 flex-shrink-0" />
          <div className="text-right">
            <div className="text-[10px] text-purple-300 uppercase tracking-wider">Interest</div>
            <div className={`text-sm font-bold ${label.cls}`}>{(sentiment * 100).toFixed(0)}% · {label.text}</div>
          </div>
        </div>
      </div>

      {/* Transcript */}
      <div className="bg-[#120b22] border border-purple-900/40 rounded-2xl p-5 h-80 overflow-y-auto mb-4 scrollbar-thin shadow-2xl backdrop-blur-xl">
        <div className="space-y-4">
          {transcripts.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'agent' ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[78%] ${msg.role === 'agent' ? 'items-start' : 'items-end'} flex flex-col`}>
                <span className="text-[10px] text-purple-400 mb-1">
                  {msg.role === 'agent' ? '🤖 AI Employee' : '👤 Lead'} · {msg.timestamp}
                </span>
                <div
                  className={`p-3 rounded-2xl text-sm leading-relaxed border ${
                    msg.role === 'agent'
                      ? 'bg-purple-900/40 text-purple-100 rounded-tl-none border-purple-700/40'
                      : 'bg-emerald-950/50 text-emerald-100 rounded-tr-none border-emerald-700/40'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => setIsWhispering(v => !v)}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-medium transition ${
            isWhispering
              ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/25'
              : 'bg-purple-900/40 hover:bg-purple-800/60 text-purple-200 border border-purple-700/50'
          }`}
        >
          <Mic className="w-4 h-4" />
          {isWhispering ? 'Whispering…' : 'Whisper Coach'}
        </button>

        <button className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium transition shadow-lg shadow-purple-600/30">
          <UserCheck className="w-4 h-4" />
          Take Over Call (Barge-In)
        </button>

        <button className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-medium transition">
          <PhoneOff className="w-4 h-4" />
          Hang Up Call
        </button>
      </div>
    </div>
  );
};
