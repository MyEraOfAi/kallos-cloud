import { useState } from 'react';
import { 
  Megaphone, Plus, Play, Pause, CheckCircle2, 
  UploadCloud, ShieldCheck, BarChart3, Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Campaign {
  id: string;
  name: string;
  agent: string;
  status: 'running' | 'paused' | 'completed' | 'scheduled';
  totalLeads: number;
  completedLeads: number;
  qualifiedLeads: number;
  concurrency: number;
  createdAt: string;
  traiCompliant: boolean;
}

export const CampaignsManager = () => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([
    {
      id: 'camp-101',
      name: 'Bangalore East 3BHK Weekend Drive',
      agent: 'Priya (Metro Hinglish)',
      status: 'running',
      totalLeads: 1250,
      completedLeads: 842,
      qualifiedLeads: 268,
      concurrency: 20,
      createdAt: 'Today, 10:30 AM',
      traiCompliant: true
    },
    {
      id: 'camp-102',
      name: 'Hyderabad Pre-Approved SME Loans',
      agent: 'Kavya (Native Telugu)',
      status: 'scheduled',
      totalLeads: 3400,
      completedLeads: 0,
      qualifiedLeads: 0,
      concurrency: 40,
      createdAt: 'Tomorrow, 09:30 AM',
      traiCompliant: true
    },
    {
      id: 'camp-103',
      name: 'Delhi NCR EV SUV Test Drive Outreach',
      agent: 'Vikram (Urban Hindi)',
      status: 'completed',
      totalLeads: 850,
      completedLeads: 850,
      qualifiedLeads: 312,
      concurrency: 15,
      createdAt: 'Yesterday',
      traiCompliant: true
    }
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newCampaign, setNewCampaign] = useState({
    name: '',
    agent: 'Priya (Metro Hinglish)',
    concurrency: 25,
    dncScrubbing: true,
    traiGuards: true
  });

  const handleCreateCampaign = () => {
    if (!newCampaign.name) return;
    const created: Campaign = {
      id: `camp-${Date.now().toString().slice(-4)}`,
      name: newCampaign.name,
      agent: newCampaign.agent,
      status: 'running',
      totalLeads: 500,
      completedLeads: 12,
      qualifiedLeads: 4,
      concurrency: newCampaign.concurrency,
      createdAt: 'Just now',
      traiCompliant: true
    };
    setCampaigns([created, ...campaigns]);
    setIsModalOpen(false);
    setNewCampaign({
      name: '',
      agent: 'Priya (Metro Hinglish)',
      concurrency: 25,
      dncScrubbing: true,
      traiGuards: true
    });
  };

  const toggleCampaignStatus = (id: string) => {
    setCampaigns(prev => prev.map(c => {
      if (c.id === id) {
        return {
          ...c,
          status: c.status === 'running' ? 'paused' : 'running'
        };
      }
      return c;
    }));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
              Bulk Outbound Campaigns
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              High-Concurrency Engine
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Auto-dial thousands of contacts across parallel carrier lines. Enforces TRAI 9:00 AM - 8:00 PM IST calling hours with national DNC scrubbing.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-iris-500 text-white text-xs font-bold shadow-lg shadow-cyan-500/20 hover:opacity-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>New Bulk Campaign</span>
        </motion.button>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#0A0E1A]/80 border border-white/[0.06] space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Total Contacts Dialed</span>
            <Megaphone className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">5,492</div>
          <div className="text-[11px] text-emerald-400 font-mono flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> 99.4% Delivery Rate
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0E1A]/80 border border-white/[0.06] space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Active Parallel Trunks</span>
            <BarChart3 className="w-4 h-4 text-iris-400" />
          </div>
          <div className="text-2xl font-extrabold text-cyan-300 font-mono">20 Channels</div>
          <div className="text-[11px] text-slate-400 font-mono">Max capability: 100 concurrent</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0E1A]/80 border border-white/[0.06] space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Qualified Appointments</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-300 font-mono">580 Leads</div>
          <div className="text-[11px] text-slate-400 font-mono">34.8% Average conversion</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0E1A]/80 border border-white/[0.06] space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>TRAI DLT Compliance</span>
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">Active (100%)</div>
          <div className="text-[11px] text-cyan-400 font-mono">Auto DNC scrub + 9am-8pm window</div>
        </div>
      </div>

      {/* Campaigns List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1">
          <span>Active & Scheduled Batches ({campaigns.length})</span>
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span>Filter: All</span>
          </div>
        </div>

        <div className="space-y-3">
          {campaigns.map(camp => {
            const progress = Math.round((camp.completedLeads / (camp.totalLeads || 1)) * 100);
            return (
              <motion.div
                key={camp.id}
                layout
                className="p-5 rounded-2xl bg-[#0A0E1A]/90 border border-white/[0.07] hover:border-white/[0.12] transition space-y-4 shadow-xl"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-base text-white font-heading">{camp.name}</span>
                      <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-bold border ${
                        camp.status === 'running'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                          : camp.status === 'completed'
                          ? 'bg-slate-500/10 text-slate-400 border-slate-500/25'
                          : camp.status === 'scheduled'
                          ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                      }`}>
                        {camp.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
                      <span>Assigned Agent: <strong className="text-slate-200">{camp.agent}</strong></span>
                      <span>·</span>
                      <span>Concurrency: <strong className="text-cyan-400">{camp.concurrency} lines</strong></span>
                      <span>·</span>
                      <span>Created: {camp.createdAt}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    {camp.status !== 'completed' && (
                      <button
                        onClick={() => toggleCampaignStatus(camp.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                          camp.status === 'running'
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
                        }`}
                      >
                        {camp.status === 'running' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{camp.status === 'running' ? 'Pause Campaign' : 'Resume'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar & Stats */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">
                      Dispatched: <strong className="text-white">{camp.completedLeads.toLocaleString()}</strong> / {camp.totalLeads.toLocaleString()} contacts
                    </span>
                    <span className="text-cyan-400 font-bold">{progress}% Complete</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/[0.05] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                      className="h-full bg-gradient-to-r from-cyan-500 via-iris-500 to-indigo-500 rounded-full"
                    />
                  </div>
                </div>

                {/* Bottom Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.04] text-xs font-mono text-slate-400">
                  <div className="flex items-center gap-4">
                    <span className="text-emerald-400">
                      Qualified: <strong>{camp.qualifiedLeads}</strong> (WhatsApp pass delivered)
                    </span>
                    <span className="text-slate-500">·</span>
                    <span>TRAI Compliance: Verified</span>
                  </div>
                  <span className="text-[11px] text-slate-500">ID: {camp.id}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* New Campaign Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-lg bg-[#0C101F] border border-white/[0.1] rounded-2xl p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-cyan-400" />
                  <h3 className="font-extrabold text-base text-white font-heading">Configure Bulk Outbound Campaign</h3>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-500 hover:text-white text-xs font-mono"
                >
                  ✕ Close
                </button>
              </div>

              <div className="space-y-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Campaign Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Q4 Gated Community Re-Engagement"
                    value={newCampaign.name}
                    onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                    className="w-full bg-white/[0.04] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Assigned AI Telecaller Persona</label>
                  <select
                    value={newCampaign.agent}
                    onChange={(e) => setNewCampaign({ ...newCampaign, agent: e.target.value })}
                    className="w-full bg-[#0A0D18] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="Priya (Metro Hinglish)">Priya (Metro Hinglish - High-Intent Closer)</option>
                    <option value="Kavya (Native Telugu)">Kavya (Native Telugu - Real Estate Specialist)</option>
                    <option value="Vikram (Urban Hindi)">Vikram (Urban Hindi - BFSI Loan Advisor)</option>
                    <option value="Ananya (Chennai Tamil)">Ananya (Chennai Tamil - EV Automobile)</option>
                    <option value="Sneha (Bengaluru Kannada)">Sneha (Bengaluru Kannada - Healthcare)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-300 font-semibold">Parallel Trunk Concurrency</label>
                    <span className="text-cyan-400 font-bold">{newCampaign.concurrency} lines simultaneously</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={newCampaign.concurrency}
                    onChange={(e) => setNewCampaign({ ...newCampaign, concurrency: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                  <span className="text-[11px] text-slate-500 block">Dials up to {newCampaign.concurrency * 60} contacts per hour</span>
                </div>

                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-cyan-300 font-bold">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    <span>TRAI Compliance & DLT Safe-Calling</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                    All numbers are automatically scrubbed against the National Do-Not-Call (DNC) registry. Calls are strictly throttled between 9:00 AM and 8:00 PM IST to protect your telecom sender reputation.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-white/[0.15] text-center space-y-2">
                  <UploadCloud className="w-6 h-6 text-cyan-400 mx-auto" />
                  <div className="text-slate-300 font-semibold">Upload Contact Numbers CSV</div>
                  <div className="text-[10px] text-slate-500">Supports columns: phone, name, city, tag (Max 25,000 leads)</div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.07]">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateCampaign}
                  disabled={!newCampaign.name}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-iris-500 text-white font-bold text-xs shadow-lg shadow-cyan-500/25 disabled:opacity-40"
                >
                  Launch Batch Campaign
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
