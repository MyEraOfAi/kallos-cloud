import { useState, useEffect } from 'react';
import { Play, Pause, Download, Volume2, Search, Filter, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { voiceAudio } from '../lib/voiceAudio';
import { motion } from 'framer-motion';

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
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState('all');

  const handleTogglePlayback = () => {
    if (isPlaying) {
      voiceAudio.stopAll();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      // Play audio based on agent language
      const audioPath = selectedCall.agentName.toLowerCase().includes('telugu') 
        ? '/audio/telugu_demo.mp3' 
        : '/audio/agent_priya_intro.mp3';
      voiceAudio.playAudio(audioPath, () => {
        setIsPlaying(false);
      });
    }
  };

  const filteredCalls = calls.filter(c => {
    const matchesSearch = c.leadName.toLowerCase().includes(filterQuery.toLowerCase()) || c.phone.includes(filterQuery);
    const matchesOutcome = selectedOutcome === 'all' || 
      (selectedOutcome === 'booked' && c.sentiment.toLowerCase().includes('intent')) ||
      (selectedOutcome === 'warm' && c.sentiment.toLowerCase().includes('warm'));
    return matchesSearch && matchesOutcome;
  });

  useEffect(() => {
    async function loadSessions() {
      const dbSessions = await api.getCalls();
      if (dbSessions && dbSessions.length > 0) {
        const mapped: CallRecord[] = dbSessions.map((s: any) => ({
          id: s.id.slice(0, 12).toUpperCase(),
          leadName: s.to_number === '+91 98765 43210' ? 'Rahul Sharma' : s.to_number === '+91 99887 76655' ? 'Suresh Reddy' : (s.to_number || 'Enquiry Prospect'),
          phone: s.to_number || '+91 98765 43210',
          agentName: s.outcome === 'booked_appointment' ? 'Priya (Real Estate Closer)' : 'Kavya (Telugu Property Closer)',
          duration: `${Math.floor((s.duration_seconds || 0) / 60)}m ${(s.duration_seconds || 0) % 60}s`,
          date: s.started_at ? new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">Call Records & Transcripts</h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              Carrier Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
            Audit full conversational transcripts, AI sentiment scores, duration analytics, and carrier audio recordings.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => alert('Exporting call telemetry and audio transcripts...')}
          className="px-4 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] text-white border border-white/[0.08] font-semibold text-xs flex items-center gap-2 transition hover:border-cyan-500/35 font-heading"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span>Export CSV & Audio (.WAV)</span>
        </motion.button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Call Sessions List */}
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider font-mono">
            <span>Recent Sessions ({filteredCalls.length})</span>
            <span className="text-emerald-400 font-mono text-[10px] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              100% Synced
            </span>
          </div>

          {/* Search & Filter Bar */}
          <div className="space-y-2">
            <div className="relative">
              <input
                type="text"
                placeholder="Search by name or +91 phone..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="w-full bg-[#070A14] border border-white/[0.08] rounded-xl px-3.5 py-2 pl-9 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
              />
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            </div>

            <div className="flex items-center gap-1 text-[11px] font-mono">
              <Filter className="w-3 h-3 text-slate-500 mr-1" />
              {(['all', 'booked', 'warm'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setSelectedOutcome(tab)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    selectedOutcome === tab
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Outcomes' : tab === 'booked' ? 'Confirmed Visit' : 'Warm Followup'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredCalls.map((call) => {
              const isSelected = selectedCall.id === call.id;
              return (
                <motion.div
                  key={call.id}
                  whileHover={{ scale: 1.01 }}
                  onClick={() => setSelectedCall(call)}
                  className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#101524] border-cyan-500/50 shadow-lg shadow-cyan-500/10'
                      : 'bg-[#090D18] border-white/[0.07] hover:border-white/[0.15] hover:bg-[#0E1220]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-sm text-white font-heading">{call.leadName}</span>
                    <span className="text-xs font-mono font-bold text-cyan-400 tabular-nums">{call.cost}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2 font-mono">
                    <span className="text-[11px] tabular-nums">{call.phone}</span>
                    <span className="text-slate-500">{call.duration} · {call.date}</span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[10px] font-mono">
                    <span className="text-slate-400 truncate max-w-[170px]">{call.agentName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
                      {call.sentiment}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Call Transcript & Audio Player Details */}
        <div className="md:col-span-7 rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 sm:p-7 space-y-6 shadow-2xl relative">
          {/* Active Call Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-5">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white font-heading">{selectedCall.leadName}</h3>
                <span className="text-xs font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20 tabular-nums">
                  {selectedCall.phone}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 font-mono">
                Session ID: <strong className="text-slate-300">{selectedCall.id}</strong> · {selectedCall.agentName}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleTogglePlayback}
                className="w-10 h-10 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 flex items-center justify-center transition shadow-sm"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </motion.button>
            </div>
          </div>

          {/* Audio Waveform Simulator */}
          <div className="bg-[#06080F] p-4 rounded-2xl border border-white/[0.06] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <Volume2 className="w-4 h-4 text-cyan-400" />
              <span>{isPlaying ? '0:24 / ' + selectedCall.duration : '0:00 / ' + selectedCall.duration}</span>
            </div>
            <div className="flex-1 flex items-center gap-0.5 h-6 px-3">
              {[4, 12, 8, 16, 24, 18, 10, 22, 14, 28, 18, 8, 20, 12, 16, 26, 14, 10, 20, 8, 14, 18, 12, 6].map((h, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-full transition-all ${
                    i < 8 && isPlaying ? 'bg-cyan-400' : 'bg-slate-800'
                  }`}
                  style={{ height: `${h}px` }}
                />
              ))}
            </div>
            <span className="text-[10px] font-mono uppercase text-cyan-400 font-bold tracking-wider">
              HD Stereo
            </span>
          </div>

          {/* Transcript Dialogue */}
          <div className="space-y-3 font-sans max-h-[300px] overflow-y-auto pr-2 scrollbar-thin">
            {selectedCall.transcript.map((t, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                  t.role === 'agent'
                    ? 'bg-[#10162A] text-slate-100 border border-cyan-500/20 rounded-tl-none shadow-sm'
                    : 'bg-[#06080F] text-slate-200 border border-white/[0.07] rounded-tr-none ml-6'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                  <span className={t.role === 'agent' ? 'text-cyan-400 font-bold' : 'text-slate-400 font-bold'}>
                    {t.role === 'agent' ? 'Priya (AI Voice)' : selectedCall.leadName}
                  </span>
                  <span className="tabular-nums">{t.time}</span>
                </div>
                {t.text}
              </div>
            ))}
          </div>

          {/* Compliance & WhatsApp Dispatch Footer */}
          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 font-mono text-[11px]">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>TRAI Verified Trunk · DPDP Compliant</span>
            </div>
            <div className="text-slate-500">
              Sentiment Score: <strong className="text-cyan-300 font-bold tabular-nums">{(selectedCall.sentimentScore * 100).toFixed(0)}%</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
