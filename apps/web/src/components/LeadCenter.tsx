import { useState, useEffect } from 'react';
import { UploadCloud, CheckCircle2, Clock, AlertCircle, Phone, Zap, Play } from 'lucide-react';
import { api } from '../lib/api';
import { motion } from 'framer-motion';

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
  const [leads, setLeads] = useState<Lead[]>([
    {
      id: 'L-101',
      name: 'Rahul Sharma',
      phone: '+91 98765 43210',
      source: 'Meta Ads (FB/IG Webhook)',
      property: '3BHK Whitefield Premium',
      budget: '₹ 1.35 Cr',
      status: 'meeting_booked',
      time: '2 mins ago'
    },
    {
      id: 'L-102',
      name: 'Suresh Reddy',
      phone: '+91 99887 76655',
      source: '99acres Portal Lead',
      property: '2BHK Gachibowli Gated',
      budget: '₹ 85 Lakhs',
      status: 'called_interested',
      time: '14 mins ago'
    },
    {
      id: 'L-103',
      name: 'Pooja Verma',
      phone: '+91 98112 23344',
      source: 'Google Ads Search Form',
      property: 'Luxury Villa Kokapet',
      budget: '₹ 2.5 Cr',
      status: 'pending',
      time: 'Just now'
    },
    {
      id: 'L-104',
      name: 'Ankit Gupta',
      phone: '+91 97654 32109',
      source: 'Housing.com API',
      property: 'Commercial Office Space',
      budget: '₹ 3.0 Cr',
      status: 'unreachable',
      time: '1 hr ago'
    }
  ]);

  const [isUploading, setIsUploading] = useState(false);
  const [callingLeadId, setCallingLeadId] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'pending' | 'meeting_booked' | 'called_interested'>('all');
  const [isQueueDialing, setIsQueueDialing] = useState(false);

  const handleDialQueue = async () => {
    setIsQueueDialing(true);
    const pending = leads.filter(l => l.status === 'pending');
    for (const l of pending) {
      await api.triggerCall({ leadId: l.id, toNumber: l.phone, agentId: 'priya' });
    }
    setTimeout(() => {
      setLeads(prev => prev.map(l => l.status === 'pending' ? { ...l, status: 'meeting_booked' } : l));
      setIsQueueDialing(false);
    }, 2500);
  };

  useEffect(() => {
    async function loadLeads() {
      const dbLeads = await api.getLeads();
      if (dbLeads && dbLeads.length > 0) {
        const mapped = dbLeads.map((l: any) => ({
          id: l.id,
          name: l.first_name || l.name || 'Enquiry Lead',
          phone: l.phone_number || l.phone,
          source: l.lead_source || l.source || 'Inbound Webhook',
          property: l.custom_variables?.property || l.property || 'Real Estate Enquiry',
          budget: l.custom_variables?.budget || l.budget || 'Flexible',
          status: (l.status || 'pending') as any,
          time: l.created_at ? new Date(l.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (l.time || 'Just now')
        }));
        setLeads(mapped);
      }
    }
    loadLeads();
  }, []);

  const handleSimulateUpload = async () => {
    setIsUploading(true);
    const newLead = {
      name: 'Deepak Patel',
      phone: '+91 98223 34455',
      source: 'CSV Batch Pipeline',
      property: '3BHK Financial District',
      budget: '₹ 1.8 Cr'
    };
    await api.ingestLead(newLead);
    const formattedLead: Lead = {
      id: `L-${Date.now().toString().slice(-3)}`,
      ...newLead,
      status: 'pending',
      time: 'Just now'
    };
    setLeads(prev => [formattedLead, ...prev]);
    setIsUploading(false);
  };

  const handleTriggerInstantCall = async (leadId: string) => {
    setCallingLeadId(leadId);
    const targetLead = leads.find(l => l.id === leadId);
    try {
      await api.triggerCall({
        leadId,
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
    }, 2000);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">Lead Center & Queue</h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              CRM Sync Active
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
            Real-time inbound lead ingestion via Meta Webhooks, 99acres & CSV batch pipelines with sub-18s instant dialing.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleDialQueue}
            disabled={isQueueDialing}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition shadow-md shadow-emerald-500/20 font-heading disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" />
            <span>{isQueueDialing ? 'Dialing Active Queue...' : 'Auto-Dial Pending (<18s)'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSimulateUpload}
            disabled={isUploading}
            className="px-4 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] text-white border border-white/[0.08] font-semibold text-xs flex items-center gap-2 transition hover:border-cyan-500/35 font-heading"
          >
            <UploadCloud className="w-4 h-4 text-cyan-400" />
            <span>{isUploading ? 'Ingesting Leads...' : 'Upload Lead CSV'}</span>
          </motion.button>
        </div>
      </div>

      {/* Webhook & Ingestion Pipeline Status Banner */}
      <div className="rounded-2xl bg-[#090D18] border border-white/[0.07] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-white font-heading">Live Webhook Catch URL</div>
            <div className="text-xs text-cyan-400 font-mono mt-0.5">http://localhost:3001/api/v1/leads/webhook</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400 bg-white/[0.03] px-3.5 py-1.5 rounded-full border border-white/[0.07]">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Meta Ads Webhook Listening</span>
        </div>
      </div>

      {/* Filters & Queue Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-1.5 bg-[#0A0D18] p-1 rounded-xl border border-white/[0.08]">
          {(['all', 'pending', 'meeting_booked', 'called_interested'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setSelectedFilter(tab)}
              className={`px-3 py-1.5 rounded-lg capitalize transition ${
                selectedFilter === tab
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Leads' : tab === 'pending' ? 'Pending Queue (<18s)' : tab === 'meeting_booked' ? 'Walkthrough Booked' : 'Warm Leads'}
            </button>
          ))}
        </div>

        <span className="text-slate-500 text-[11px]">
          Showing {leads.filter(l => selectedFilter === 'all' || l.status === selectedFilter).length} leads
        </span>
      </div>

      {/* Leads Table */}
      <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#06080F] border-b border-white/[0.07] text-slate-400 uppercase font-mono tracking-wider text-[10px]">
              <tr>
                <th className="py-4 px-6">Prospect Name</th>
                <th className="py-4 px-6">Phone & Ingestion Channel</th>
                <th className="py-4 px-6">Requirement & Budget</th>
                <th className="py-4 px-6">Call Outcome</th>
                <th className="py-4 px-6 text-right">Telephony Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-slate-200">
              {leads.filter(l => selectedFilter === 'all' || l.status === selectedFilter).map((lead) => (
                <tr key={lead.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-4 px-6">
                    <div className="font-bold text-white text-sm font-heading">{lead.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{lead.time}</div>
                  </td>
                  <td className="py-4 px-6 font-mono">
                    <div className="text-slate-200 tabular-nums">{lead.phone}</div>
                    <div className="text-[10px] text-cyan-400/80">{lead.source}</div>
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
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-semibold">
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
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleTriggerInstantCall(lead.id)}
                      disabled={callingLeadId === lead.id}
                      className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 hover:from-cyan-400 hover:to-teal-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition shadow-sm font-heading"
                    >
                      <Phone className="w-3 h-3 fill-slate-950" />
                      <span>{callingLeadId === lead.id ? 'Connecting...' : 'Call with AI'}</span>
                    </motion.button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
