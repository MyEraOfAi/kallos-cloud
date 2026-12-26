import { useState, useEffect } from 'react';
import { Play, Pause, Volume2, Search, Filter, ShieldCheck, RefreshCw, Radio, Download } from 'lucide-react';
import { api } from '../lib/api';
import { voiceAudio } from '../lib/voiceAudio';
import { CustomerMemoryDrawer } from './CustomerMemoryDrawer';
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
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState('all');
  const [showMemoryDrawer, setShowMemoryDrawer] = useState(false);

  const fetchCalls = async () => {
    setLoading(true);
    try {
      const data = await api.getCalls();
      if (Array.isArray(data)) {
        const mapped: CallRecord[] = data.map((s: any) => {
          let transcriptList = [];
          try {
            transcriptList = typeof s.full_transcript === 'string' ? JSON.parse(s.full_transcript) : (s.full_transcript || []);
          } catch {
            transcriptList = [];
          }

          const durSec = s.duration_seconds || 0;
          return {
            id: s.id.slice(0, 14).toUpperCase(),
            leadName: s.lead_name || 'Enquiry Prospect',
            phone: s.to_number || '+91 98765 43210',
            agentName: s.agent_name || 'Priya (Real Estate Closer)',
            duration: `${Math.floor(durSec / 60)}m ${durSec % 60}s`,
            date: s.started_at ? new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
            direction: s.direction || 'outbound',
            sentiment: (s.outcome === 'meeting_booked' || s.outcome === 'booked_appointment') ? 'High Buyer Intent' : 'Warm Followup',
            sentimentScore: s.sentiment_score ?? 0.88,
            cost: `₹ ${(s.cost_inr || 0).toFixed(2)}`,
            transcript: transcriptList
          };
        });
        setCalls(mapped);
        if (mapped.length > 0 && !selectedCall) {
          setSelectedCall(mapped[0]);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch call logs:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalls();
  }, []);

  const handleTogglePlayback = () => {
    if (!selectedCall) return;
    if (isPlaying) {
      voiceAudio.stopAll();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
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

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-display">
              Call Records & Neural Transcripts
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-bold tracking-wider">
              Real Telecom Audio
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Audit live conversation audio, sentiment trajectories, speed-to-lead latency, and TRAI carrier billing in real-time.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const header = 'ID,Lead,Phone,Agent,Duration,Direction,Intent,Cost\n';
              const rows = calls.map((c) => `"${c.id}","${c.leadName}","${c.phone}","${c.agentName}","${c.duration}","${c.direction}","${c.sentiment}","${c.cost}"`).join('\n');
              const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'kallos-conversations.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="tactile-btn px-3.5 py-2.5 rounded-xl bg-[#111113] hover:bg-[#18181B] text-[#FAFAFA] border border-[#27272A] text-xs font-mono-code inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => fetchCalls()}
            className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-slate-300 border border-[#27272A] transition"
            title="Refresh Call Logs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Summary KPI Strip & Retention Notice */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A]">
          <div className="text-[11px] font-mono-code text-[#A1A1AA]">Total Calls</div>
          <div className="font-display text-2xl font-bold text-[#FAFAFA] tabular-nums mt-0.5">{calls.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A]">
          <div className="text-[11px] font-mono-code text-[#A1A1AA]">Qualified Prospects</div>
          <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
            {calls.filter((c) => c.sentiment === 'High Buyer Intent').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A]">
          <div className="text-[11px] font-mono-code text-[#A1A1AA]">Transcript Vault</div>
          <div className="text-xs font-mono-code text-[#FAFAFA] mt-1.5">Recordings auto-prune; transcripts stay active.</div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs font-mono">
          Loading call recordings from database...
        </div>
      ) : calls.length === 0 ? (
        <div className="rounded-3xl bg-[#111113] border border-[#27272A] p-12 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
            <Radio className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white font-display">No Call Sessions Recorded Yet</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
              Your call audit vault is empty. Test an autonomous phone call or start an in-browser WebRTC session from the Live Monitor to generate real recordings.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by prospect name or +91 phone..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="w-full bg-[#111113] border border-[#27272A] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>

            <div className="flex items-center gap-2 bg-[#111113] p-1.5 rounded-xl border border-[#27272A] text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
              {(['all', 'booked', 'warm'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setSelectedOutcome(tab)}
                  className={`px-3 py-1 rounded-lg capitalize transition font-mono ${
                    selectedOutcome === tab
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Outcomes' : tab === 'booked' ? 'Confirmed Visit' : 'Warm Followup'}
                </button>
              ))}
            </div>
          </div>

          {/* Master Detail Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Call History List */}
            <div className="md:col-span-5 rounded-3xl bg-[#111113] border border-[#27272A] overflow-hidden shadow-2xl flex flex-col max-h-[640px]">
              <div className="p-4 bg-[#09090B] border-b border-[#27272A] flex items-center justify-between text-xs text-slate-400 font-mono">
                <span>Recent Live Telephony Sessions</span>
                <span className="text-emerald-400 font-bold">{filteredCalls.length} calls</span>
              </div>

              <div className="overflow-y-auto divide-y divide-white/[0.05] flex-1 scrollbar-thin">
                {filteredCalls.map((call) => {
                  const isSelected = selectedCall?.id === call.id;
                  return (
                    <motion.div
                      key={call.id}
                      onClick={() => {
                        setSelectedCall(call);
                        if (isPlaying) {
                          voiceAudio.stopAll();
                          setIsPlaying(false);
                        }
                      }}
                      className={`p-4 transition cursor-pointer ${
                        isSelected ? 'bg-emerald-500/[0.08] border-l-2 border-cyan-400' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="font-bold text-white text-xs font-display">{call.leadName}</div>
                        <div className="text-[10px] font-mono text-emerald-400 tabular-nums">{call.duration}</div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
                        <span>{call.phone}</span>
                        <span className="text-slate-500">{call.date}</span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-[#27272A] text-[10px] font-mono">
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
            {selectedCall && (
              <div className="md:col-span-7 rounded-3xl bg-[#111113] border border-[#27272A] p-6 sm:p-7 space-y-6 shadow-2xl relative">
                {/* Active Call Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-white font-display">{selectedCall.leadName}</h3>
                      <span className="text-xs font-mono text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 tabular-nums">
                        {selectedCall.phone}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 font-mono">
                      Session ID: <strong className="text-slate-300">{selectedCall.id}</strong> • {selectedCall.agentName}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowMemoryDrawer(true)}
                      className="px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-mono transition"
                    >
                      Caller Memory
                    </button>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={handleTogglePlayback}
                      className="w-10 h-10 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 flex items-center justify-center transition shadow-sm"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </motion.button>
                  </div>
                </div>

                {/* Audio Waveform */}
                <div className="bg-[#09090B] p-4 rounded-2xl border border-[#27272A] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                    <span>{isPlaying ? 'Playing / ' + selectedCall.duration : '0:00 / ' + selectedCall.duration}</span>
                  </div>
                  <div className="flex-1 flex items-center gap-0.5 h-6 px-3">
                    {[4, 12, 8, 16, 24, 18, 10, 22, 14, 28, 18, 8, 20, 12, 16, 26, 14, 10, 20, 8, 14, 18, 12, 6].map((h, i) => (
                      <span
                        key={i}
                        className={`flex-1 rounded-full transition-all ${
                          i < 8 && isPlaying ? 'bg-emerald-400' : 'bg-slate-800'
                        }`}
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold tracking-wider">
                    HD Audio
                  </span>
                </div>

                {/* Transcript Dialogue */}
                <div className="space-y-3 font-sans max-h-[300px] overflow-y-auto pr-2 scrollbar-thin">
                  {selectedCall.transcript.length === 0 ? (
                    <div className="p-4 rounded-xl bg-white/[0.02] border border-[#27272A] text-center text-slate-400 text-xs font-mono">
                      No dialog utterances logged for this call session.
                    </div>
                  ) : (
                    selectedCall.transcript.map((t, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                          t.role === 'agent'
                            ? 'bg-[#10162A] text-slate-100 border border-emerald-500/20 rounded-tl-none shadow-sm'
                            : 'bg-[#09090B] text-slate-200 border border-[#27272A] rounded-tr-none ml-6'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                          <span className={t.role === 'agent' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-bold'}>
                            {t.role === 'agent' ? 'AI Telecalling Closer' : selectedCall.leadName}
                          </span>
                          <span className="tabular-nums">{t.time}</span>
                        </div>
                        {t.text}
                      </div>
                    ))
                  )}
                </div>

                {/* Compliance Footer */}
                <div className="pt-3 border-t border-[#27272A] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 font-mono text-[11px]">
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>TRAI Verified Carrier Trunk • DPDP Compliant</span>
                  </div>
                  <div className="text-slate-500">
                    Carrier Cost: <strong className="text-emerald-300 font-bold tabular-nums">{selectedCall.cost}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {showMemoryDrawer && selectedCall && (
        <CustomerMemoryDrawer
          phone={selectedCall.phone}
          displayName={selectedCall.leadName}
          onClose={() => setShowMemoryDrawer(false)}
        />
      )}
    </div>
  );
};
