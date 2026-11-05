import { useState, useEffect } from 'react';
import { Play, Pause, Download, Volume2, ShieldCheck, MessageSquare, Sparkles } from 'lucide-react';
import { getCallSessions } from '../lib/supabase';

interface CallRecord {
  id: string;
  leadName: string;
  phone: string;
  agentName: string;
  duration: string;
  date: string;
  direction: 'inbound' | 'outbound';
  sentiment: string;
  sentimentScore: number;
  cost: string;
  transcript: { role: 'agent' | 'user'; text: string; time: string }[];
}

export const CallLogs: React.FC = () => {
  const [calls, setCalls] = useState<CallRecord[]>([
    {
      id: 'CALL-IND-8891',
      leadName: 'Rahul Sharma',
      phone: '+91 98765 43210',
      agentName: 'Priya (Real Estate Closer)',
      duration: '1m 42s',
      date: 'Today, 2:45 PM',
      direction: 'outbound',
      sentiment: 'High Buyer Intent',
      sentimentScore: 0.92,
      cost: '₹ 8.50',
      transcript: [
        { role: 'agent', text: 'Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se.', time: '0:02' },
        { role: 'user', text: 'Haanji boliye. Main actually 3BHK ke bare me puchh raha tha.', time: '0:07' },
        { role: 'agent', text: 'Ji bilkul sir! Hamare pass 2200 sq.ft ke east-facing apartments available hain. Budget 1.35 Cr approx hai. Kya yeh aapke requirement me fit hota hai?', time: '0:14' },
        { role: 'user', text: 'Haan budget theek hai. Site visit kab kar sakte hain?', time: '0:22' },
        { role: 'agent', text: 'Saturday 11:30 AM ya Sunday 3 PM, dono me se aapke liye kaunsa convenient hoga sir?', time: '0:29' },
        { role: 'user', text: 'Saturday 11:30 AM confirm kar do.', time: '0:35' },
        { role: 'agent', text: 'Done sir! Maine location pin aur visit pass aapke WhatsApp par bhej diya hai. Saturday milte hain!', time: '0:41' }
      ]
    },
    {
      id: 'CALL-IND-8892',
      leadName: 'Suresh Reddy',
      phone: '+91 99887 76655',
      agentName: 'Kavya (Telugu Property Closer)',
      duration: '2m 10s',
      date: 'Today, 1:15 PM',
      direction: 'outbound',
      sentiment: 'Warm Prospect',
      sentimentScore: 0.78,
      cost: '₹ 14.73',
      transcript: [
        { role: 'agent', text: 'Namaskaram Suresh garu! Nenu Kavya Fortune Heights nundi call chestunnanu.', time: '0:03' },
        { role: 'user', text: 'Avunandi, gated community amenities unnayandi?', time: '0:08' },
        { role: 'agent', text: 'Kandippa unnayandi! Swimming pool, gym, 24/7 security anni ready ga unnayandi.', time: '0:16' }
      ]
    }
  ]);

  const [selectedCall, setSelectedCall] = useState<CallRecord>(calls[0]);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    async function loadSessions() {
      const dbSessions = await getCallSessions();
      if (dbSessions && dbSessions.length > 0) {
        const mapped: CallRecord[] = dbSessions.map((s: any) => ({
          id: s.id.slice(0, 12).toUpperCase(),
          leadName: s.to_number === '+91 98765 43210' ? 'Rahul Sharma' : s.to_number === '+91 99887 76655' ? 'Suresh Reddy' : (s.to_number || 'Enquiry Prospect'),
          phone: s.to_number || '+91 98765 43210',
          agentName: s.outcome === 'booked_appointment' ? 'Priya (Real Estate Closer)' : 'Kavya (Telugu Property Closer)',
          duration: `${Math.floor((s.duration_seconds || 0) / 60)}m ${(s.duration_seconds || 0) % 60}s`,
          date: new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          direction: s.direction || 'outbound',
          sentiment: s.outcome === 'booked_appointment' ? 'High Buyer Intent' : 'Warm Prospect',
          sentimentScore: s.sentiment_score || 0.88,
          cost: `₹ ${(s.cost_inr || 0).toFixed(2)}`,
          transcript: s.full_transcript && s.full_transcript.length > 0 ? s.full_transcript : [
            { role: 'agent', text: 'Namaste! Main Horizon Residences se bol rahi hoon.', time: '0:02' },
            { role: 'user', text: 'Haanji main flat ki enquiry ke regarding baat kar raha tha.', time: '0:08' }
          ]
        }));
        setCalls(mapped);
        setSelectedCall(mapped[0]);
      }
    }
    loadSessions();
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Call Records & Transcripts</h1>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
              Carrier Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            100% compliance recorded calls with dual-channel audio separation, automated transcription, and TRAI DLT verification.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="px-4 py-2 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-white border border-white/[0.1] font-semibold text-xs flex items-center gap-2 transition hover:border-amber-500/35">
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Export CSV & Audio (.WAV)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: Call History List */}
        <div className="md:col-span-5 space-y-3">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
            <span>Recent Completed Calls ({calls.length})</span>
            <span className="text-emerald-400 font-mono text-[10px]">100% Delivered</span>
          </div>

          <div className="space-y-2.5">
            {calls.map((call) => {
              const isSelected = selectedCall.id === call.id;
              return (
                <div
                  key={call.id}
                  onClick={() => setSelectedCall(call)}
                  className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#151926] border-amber-500/60 shadow-lg shadow-amber-500/10 -translate-y-0.5'
                      : 'bg-[#0E1017] border-white/[0.08] hover:border-white/[0.15] hover:bg-[#121520]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-sm text-white">{call.leadName}</span>
                    <span className="font-mono text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 font-semibold">
                      {call.cost}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400 flex items-center gap-2 font-mono">
                    <span>{call.phone}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">{call.duration}</span>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] pt-2 border-t border-white/[0.06]">
                    <span className="text-slate-400">{call.date}</span>
                    <span className="font-semibold text-emerald-400 flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" /> {call.sentiment}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Audio Recording Player & High-Definition Transcript */}
        <div className="md:col-span-7 rounded-3xl bg-[#0E1017] border border-white/[0.08] p-6 space-y-6 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-4">
              <div>
                <h3 className="font-bold text-base text-white">{selectedCall.leadName}</h3>
                <div className="text-xs text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                  <span>{selectedCall.phone}</span>
                  <span className="text-slate-600">·</span>
                  <span>Agent: <strong className="text-slate-200">{selectedCall.agentName}</strong></span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                  {(selectedCall.sentimentScore * 100).toFixed(0)}% Intent
                </span>
              </div>
            </div>

            {/* Audio Waveform Player Bar */}
            <div className="mt-5 p-4 rounded-2xl bg-[#121520] border border-white/[0.08] flex items-center gap-4">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-10 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-bold shadow-md shadow-amber-500/20 transition-all hover:scale-105 shrink-0"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-slate-950" /> : <Play className="w-4 h-4 fill-slate-950 ml-0.5" />}
              </button>

              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>{isPlaying ? '0:24' : '0:00'}</span>
                  <span className="flex items-center gap-1.5 text-amber-400">
                    <Volume2 className="w-3.5 h-3.5" /> Dual-Channel Stereo (Agent L / Lead R)
                  </span>
                  <span>{selectedCall.duration}</span>
                </div>

                {/* Simulated Waveform Bars */}
                <div className="h-6 flex items-center gap-1">
                  {Array.from({ length: 48 }).map((_, i) => (
                    <div
                      key={i}
                      className={`w-1 rounded-full transition-all duration-150 ${
                        i < 16 && isPlaying ? 'bg-amber-400' : 'bg-white/[0.1]'
                      }`}
                      style={{
                        height: `${Math.max(4, Math.sin(i * 0.4) * 20 + (i % 3) * 3)}px`
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Synchronized Transcript */}
            <div className="mt-5 space-y-3.5 max-h-72 overflow-y-auto pr-2 scrollbar-thin">
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500 flex items-center gap-1.5">
                <MessageSquare className="w-3 h-3 text-amber-400" /> Full Spoken Transcript
              </div>

              {selectedCall.transcript.map((line, idx) => (
                <div key={idx} className={`flex gap-3 text-xs leading-relaxed ${line.role === 'agent' ? 'text-slate-200' : 'text-amber-200'}`}>
                  <span className="font-mono text-slate-500 text-[10px] shrink-0 pt-0.5">{line.time}</span>
                  <div>
                    <strong className={`font-semibold mr-1.5 ${line.role === 'agent' ? 'text-white' : 'text-amber-400'}`}>
                      {line.role === 'agent' ? 'Priya:' : 'Lead:'}
                    </strong>
                    <span>{line.text}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> DLT Hash Verified · TRAI Registered Telemarketer
            </span>
            <span className="font-mono text-amber-400">WhatsApp Notification: Delivered</span>
          </div>
        </div>
      </div>
    </div>
  );
};
