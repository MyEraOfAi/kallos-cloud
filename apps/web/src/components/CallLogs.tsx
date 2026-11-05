import { useState } from 'react';
import { Play, Pause } from 'lucide-react';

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
  const [calls] = useState<CallRecord[]>([
    {
      id: 'CALL-8891',
      leadName: 'Rahul Sharma',
      phone: '+91 98765 43210',
      agentName: 'Priya (Real Estate Closer)',
      duration: '1m 42s',
      date: 'Today, 2:45 PM',
      direction: 'outbound',
      sentiment: 'High Intent',
      sentimentScore: 0.88,
      cost: '₹ 8.50',
      transcript: [
        { role: 'agent', text: 'Namaste Rahul ji! Main Priya baat kar rahi hoon Banjara Hills Heights se.', time: '0:02' },
        { role: 'user', text: 'Haanji boliye. Main actually 3BHK ke bare me puchh raha tha.', time: '0:07' },
        { role: 'agent', text: 'Ji bilkul sir! Hamare pass 2200 sq.ft ke east-facing apartments available hain. Budget 1.4 Cr approx hai. Kya yeh aapke requirement me fit hota hai?', time: '0:14' },
        { role: 'user', text: 'Haan budget theek hai. Site visit kab kar sakte hain?', time: '0:22' },
        { role: 'agent', text: 'Saturday 11 AM ya Sunday 3 PM, dono me se aapke liye kaunsa convenient hoga sir?', time: '0:29' },
        { role: 'user', text: 'Saturday 11 AM confirm kar do.', time: '0:35' },
        { role: 'agent', text: 'Done sir! Maine location pin aur visit pass aapke WhatsApp par bhej diya hai. Saturday milte hain!', time: '0:41' }
      ]
    },
    {
      id: 'CALL-8892',
      leadName: 'Suresh Reddy',
      phone: '+91 99887 76655',
      agentName: 'Priya (Real Estate Closer)',
      duration: '2m 10s',
      date: 'Today, 1:15 PM',
      direction: 'outbound',
      sentiment: 'Warm',
      sentimentScore: 0.72,
      cost: '₹ 11.20',
      transcript: [
        { role: 'agent', text: 'Namaskaram Suresh garu! Gated community flat inquiry gurinchi call chestunnanu.', time: '0:03' },
        { role: 'user', text: 'Avunandi, bank loan tie-up unda?', time: '0:10' },
        { role: 'agent', text: 'HDFC, SBI mariyu ICICI tho direct approvals unnayandi. 80% loan possible.', time: '0:18' }
      ]
    }
  ]);

  const [activeCall, setActiveCall] = useState<CallRecord>(calls[0]);
  const [isPlaying, setIsPlaying] = useState(false);

  return (
    <div className="text-white max-w-6xl mx-auto space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-bold tracking-tight">Call History & Recordings</h2>
        <p className="text-xs text-slate-400">Complete dual-channel audio records, transcripts, and sentiment logs</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Call List */}
        <div className="space-y-3">
          {calls.map((call) => (
            <div
              key={call.id}
              onClick={() => {
                setActiveCall(call);
                setIsPlaying(false);
              }}
              className={`p-4 rounded-2xl border transition cursor-pointer ${
                activeCall.id === call.id
                  ? 'bg-emerald-950/40 border-emerald-500/60 shadow-lg shadow-emerald-950/40'
                  : 'bg-[#10141f] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-sm text-white">{call.leadName}</span>
                <span className="text-[10px] font-bold text-emerald-400 bg-slate-950 px-2 py-0.5 rounded-full border border-slate-800">
                  {call.duration}
                </span>
              </div>
              <div className="text-xs text-slate-400 font-mono mb-2">{call.phone}</div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                <span>{call.date}</span>
                <span className="text-emerald-400 font-semibold">{call.cost}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Transcript & Player View */}
        <div className="md:col-span-2 bg-[#10141f] border border-slate-800 rounded-3xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-lg">{activeCall.leadName}</h3>
                <span className="text-xs bg-emerald-950 text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-800 font-semibold">
                  {activeCall.sentiment} ({(activeCall.sentimentScore * 100).toFixed(0)}%)
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">{activeCall.phone} • Agent: {activeCall.agentName}</p>
            </div>

            {/* Simulated Audio Player */}
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition shadow-lg shadow-emerald-500/20"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause Audio' : 'Play Dual-Channel WAV'}
            </button>
          </div>

          {/* Transcript bubbles */}
          <div className="space-y-3 max-h-96 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-800">
            {activeCall.transcript.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'agent' ? 'items-start' : 'items-end'}`}
              >
                <div className="text-[10px] text-slate-500 mb-1">
                  {msg.role === 'agent' ? '🤖 AI Employee' : '👤 Prospect'} • {msg.time}
                </div>
                <div
                  className={`p-3.5 rounded-2xl max-w-md text-xs leading-relaxed ${
                    msg.role === 'agent'
                      ? 'bg-slate-900 text-slate-200 border border-slate-800 rounded-tl-none'
                      : 'bg-emerald-950/50 text-emerald-100 border border-emerald-700/40 rounded-tr-none'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Storage: Stored encrypted in Cloudflare R2</span>
            <span className="font-mono text-emerald-400">DLT ID: TRAI-TEL-2026-X9</span>
          </div>
        </div>
      </div>
    </div>
  );
};
