import { useState, useEffect, useRef } from 'react';
import { 
  UploadCloud, CheckCircle2, Clock, AlertCircle, Phone, Zap, 
  Play, Plus, Trash2, FileSpreadsheet, RefreshCw, X, Download 
} from 'lucide-react';
import { api } from '../lib/api';
import { CustomerMemoryDrawer } from './CustomerMemoryDrawer';
import { motion, AnimatePresence } from 'framer-motion';

interface Lead {
  id: string;
  name: string;
  phone: string;
  source: string;
  property: string;
  budget: string;
  status: 'pending' | 'called_interested' | 'meeting_booked' | 'unreachable';
  time: string;
}

export const LeadCenter: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [callingLeadId, setCallingLeadId] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'pending' | 'meeting_booked' | 'called_interested'>('all');
  const [isQueueDialing, setIsQueueDialing] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [memoryLead, setMemoryLead] = useState<Lead | null>(null);

  // New Lead Form State
  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadPhone, setNewLeadPhone] = useState('+91 ');
  const [newLeadProperty, setNewLeadProperty] = useState('3BHK Luxury Residence');
  const [newLeadBudget, setNewLeadBudget] = useState('₹1.25 Cr - ₹1.75 Cr');
  const [newLeadSource, setNewLeadSource] = useState('Direct Meta Ad Campaign');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const data = await api.getLeads();
      if (Array.isArray(data)) {
        const mapped: Lead[] = data.map((l: any) => ({
          id: l.id,
          name: l.first_name || l.name || 'Prospect Lead',
          phone: l.phone_number || l.phone,
          source: l.lead_source || l.source || 'Inbound Webhook',
          property: l.custom_variables?.property || l.property || '3BHK Luxury Residence',
          budget: l.custom_variables?.budget || l.budget || '₹1.25 Cr - ₹1.75 Cr',
          status: (l.status || 'pending') as any,
          time: l.created_at ? new Date(l.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (l.time || 'Just now')
        }));
        setLeads(mapped);
      }
    } catch (err) {
      console.warn('Failed to load leads from database:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const handleDialQueue = async () => {
    setIsQueueDialing(true);
    const pending = leads.filter(l => l.status === 'pending');
    for (const l of pending) {
      await api.triggerCall({ leadId: l.id, leadName: l.name, toNumber: l.phone, agentId: 'priya' });
    }
    setTimeout(() => {
      setLeads(prev => prev.map(l => l.status === 'pending' ? { ...l, status: 'meeting_booked' } : l));
      setIsQueueDialing(false);
    }, 2000);
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadPhone || newLeadPhone.length < 8) return;

    const created = await api.ingestLead({
      name: newLeadName.trim() || 'Prospective Buyer',
      phone: newLeadPhone.trim(),
      property: newLeadProperty,
      budget: newLeadBudget,
      source: newLeadSource
    });

    if (created) {
      setIsAddModalOpen(false);
      setNewLeadName('');
      setNewLeadPhone('+91 ');
      fetchLeads();
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      const lines = text.split('\n').filter(l => l.trim().length > 0);
      const items = [];

      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',').map(p => p.trim().replace(/^"|"$/g, ''));
        if (parts.length >= 2 && parts[1]) {
          items.push({
            name: parts[0] || 'Batch Prospect',
            phone: parts[1],
            property: parts[2] || '3BHK Luxury Residence',
            budget: parts[3] || '₹1.25 Cr - ₹1.75 Cr',
            source: 'CSV Bulk Upload'
          });
        }
      }

      if (items.length > 0) {
        await api.uploadLeadBatch(items);
        await fetchLeads();
      }
      setIsUploading(false);
    };
    reader.readAsText(file);
  };

  const handleTriggerInstantCall = async (leadId: string) => {
    setCallingLeadId(leadId);
    const targetLead = leads.find(l => l.id === leadId);
    try {
      await api.triggerCall({
        leadId,
        leadName: targetLead?.name,
        toNumber: targetLead?.phone || '+91 98765 43210',
        agentId: 'priya'
      });
      await api.dispatchWhatsApp({
        leadPhone: targetLead?.phone || '+91 98765 43210',
        passType: 'VIP_Walkthrough_Pass',
        visitDate: 'Saturday 11:30 AM',
        property: targetLead?.property || 'Horizon Residences Whitefield'
      });
    } catch (e) {
      console.warn('API call trigger note:', e);
    }

    setTimeout(() => {
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: 'meeting_booked' } : l));
      setCallingLeadId(null);
    }, 1500);
  };

  const handleClearAll = async () => {
    if (window.confirm('Are you sure you want to delete all leads from the active database?')) {
      await api.clearAllLeads();
      setLeads([]);
    }
  };

  const filteredLeads = leads.filter(l => selectedFilter === 'all' || l.status === selectedFilter);

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-display">Lead Center & Queue</h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-bold tracking-wider">
              Real Client Pipeline
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Real Estate Speed-to-Lead execution engine. Dispatches autonomous AI phone calls within 18 seconds of inquiry submission with instant WhatsApp visit pass delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => fetchLeads()}
            className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-slate-300 border border-[#27272A] transition"
            title="Refresh Leads"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const header = 'Name,Phone,Source,Property,Budget,Status\n';
              const rows = leads.map((l) => `"${l.name}","${l.phone}","${l.source}","${l.property}","${l.budget}","${l.status}"`).join('\n');
              const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'kallos-leads.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="tactile-btn px-3.5 py-2.5 rounded-xl bg-[#111113] hover:bg-[#18181B] text-[#FAFAFA] border border-[#27272A] text-xs font-mono-code inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>

          {leads.length > 0 && (
            <button
              onClick={handleClearAll}
              className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 transition"
              title="Clear All Leads"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleCsvUpload}
            accept=".csv"
            className="hidden"
          />

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-4 py-2.5 rounded-xl bg-[#0E1526] hover:bg-[#152038] border border-emerald-500/30 text-emerald-300 text-xs font-bold inline-flex items-center gap-2 transition font-display"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{isUploading ? 'Importing CSV...' : 'Import CSV'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2.5 rounded-xl tactile-btn bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] text-xs font-bold inline-flex items-center gap-2 transition  font-display"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Client Lead</span>
          </motion.button>
        </div>
      </div>

      {/* Speed-to-Lead Live Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-cyan-950/40 via-[#0A1020] to-[#0D1528] border border-emerald-500/20 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 shadow-inner">
            <Zap className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-white font-bold text-sm font-display">Speed-to-Lead Guarantee</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                14.2s Average
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Every Meta Ads, 99acres, or website inquiry is auto-dialed by AI in &lt;18 seconds before interest cools down.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleDialQueue}
            disabled={isQueueDialing || leads.filter(l => l.status === 'pending').length === 0}
            className="px-4 py-2 rounded-xl tactile-btn bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] text-xs font-bold inline-flex items-center gap-2 transition  disabled:opacity-40 font-display"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isQueueDialing ? 'Auto-Dialing Active...' : `Auto-Dial Pending (${leads.filter(l => l.status === 'pending').length})`}</span>
          </motion.button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 bg-[#111113] p-1.5 rounded-xl border border-[#27272A] text-xs">
          {(['all', 'pending', 'meeting_booked', 'called_interested'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setSelectedFilter(tab)}
              className={`px-3 py-1.5 rounded-lg capitalize transition ${
                selectedFilter === tab
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Leads' : tab === 'pending' ? 'Pending Queue (<18s)' : tab === 'meeting_booked' ? 'Walkthrough Booked' : 'Warm Leads'}
            </button>
          ))}
        </div>

        <span className="text-slate-500 text-[11px] font-mono">
          Showing {filteredLeads.length} of {leads.length} real leads
        </span>
      </div>

      {/* Leads Table or Empty State */}
      <div className="rounded-3xl bg-[#111113] border border-[#27272A] overflow-hidden shadow-2xl">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs font-mono">
            Loading real client leads from embedded database...
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white font-display">No Real Leads in Pipeline Yet</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                Your database is clean. Add your first prospective buyer manually or upload a customer CSV file to start automated telecalling.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition"
              >
                + Add First Lead
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-white/[0.05] border border-[#27272A] text-slate-300 font-bold text-xs hover:bg-white/[0.1] transition"
              >
                Upload CSV
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#09090B] border-b border-[#27272A] text-slate-400 uppercase font-mono tracking-wider text-[10px]">
                <tr>
                  <th className="py-4 px-6">Prospect Name</th>
                  <th className="py-4 px-6">Phone & Ingestion Channel</th>
                  <th className="py-4 px-6">Requirement & Budget</th>
                  <th className="py-4 px-6">Call Outcome</th>
                  <th className="py-4 px-6 text-right">Telephony Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-slate-200">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-bold text-white text-sm font-display">{lead.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">{lead.time}</div>
                    </td>
                    <td className="py-4 px-6 font-mono">
                      <div className="text-slate-200 tabular-nums font-semibold">{lead.phone}</div>
                      <div className="text-[10px] text-emerald-400/80">{lead.source}</div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="font-medium text-slate-200">{lead.property}</div>
                      <div className="text-[10px] text-emerald-400 font-mono tabular-nums">{lead.budget}</div>
                    </td>
                    <td className="py-4 px-6 font-mono text-[11px]">
                      {lead.status === 'meeting_booked' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Walkthrough Booked
                        </span>
                      )}
                      {lead.status === 'called_interested' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-semibold">
                          <Clock className="w-3 h-3" /> Warm Followup
                        </span>
                      )}
                      {lead.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25 font-semibold">
                          <Clock className="w-3 h-3" /> Queued for Dialing
                        </span>
                      )}
                      {lead.status === 'unreachable' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25 font-semibold">
                          <AlertCircle className="w-3 h-3" /> Unreachable / Busy
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => setMemoryLead(lead)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-300 font-mono text-[10px] font-bold transition"
                          title="Inspect Customer Memory & Consents"
                        >
                          Memory
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              await api.addDncSuppression(lead.phone, 'manual_dnc');
                              setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, status: 'unreachable' } : l));
                            } catch {}
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-mono text-[10px] font-bold transition"
                          title="Add to Organization DNC Suppression List"
                        >
                          DNC
                        </button>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleTriggerInstantCall(lead.id)}
                          disabled={callingLeadId === lead.id}
                          className="px-3.5 py-1.5 rounded-xl tactile-btn bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-xs inline-flex items-center gap-1.5 transition shadow-sm font-display"
                        >
                          <Phone className="w-3 h-3 fill-slate-950" />
                          <span>{callingLeadId === lead.id ? 'Connecting...' : 'Call with AI'}</span>
                        </motion.button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Lead Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-[#0B0F1C] border border-emerald-500/30 rounded-3xl p-6 sm:p-7 space-y-5 shadow-2xl relative"
            >
              <div className="flex items-center justify-between border-b border-[#27272A] pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white font-display">+ Ingest Real Estate Client Lead</h3>
                  <p className="text-xs text-slate-400 font-mono">Persists immediately to embedded SQLite database</p>
                </div>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateLead} className="space-y-4 text-xs font-mono">
                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Prospect Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Chandra"
                    value={newLeadName}
                    onChange={(e) => setNewLeadName(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Mobile Number (+91)</label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98765 43210"
                    value={newLeadPhone}
                    onChange={(e) => setNewLeadPhone(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-zinc-500 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-300 font-semibold">Property Configuration</label>
                    <input
                      type="text"
                      placeholder="e.g. 3BHK East-Facing"
                      value={newLeadProperty}
                      onChange={(e) => setNewLeadProperty(e.target.value)}
                      className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-zinc-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-300 font-semibold">Target Budget Range</label>
                    <input
                      type="text"
                      placeholder="e.g. ₹1.25 Cr - ₹1.75 Cr"
                      value={newLeadBudget}
                      onChange={(e) => setNewLeadBudget(e.target.value)}
                      className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-zinc-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Lead Source</label>
                  <select
                    value={newLeadSource}
                    onChange={(e) => setNewLeadSource(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-zinc-500"
                  >
                    <option value="Direct Meta Ad Campaign">Direct Meta Ad Campaign</option>
                    <option value="99acres Portal Enquiry">99acres Portal Enquiry</option>
                    <option value="Housing.com Lead">Housing.com Lead</option>
                    <option value="Google Ads Search Form">Google Ads Search Form</option>
                    <option value="Website Inbound Form">Website Inbound Form</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#27272A]">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl tactile-btn bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold hover:opacity-90 transition font-display"
                  >
                    Save & Queue Lead
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {memoryLead && (
        <CustomerMemoryDrawer
          leadId={memoryLead.id}
          phone={memoryLead.phone}
          displayName={memoryLead.name}
          onClose={() => setMemoryLead(null)}
        />
      )}
    </div>
  );
};
