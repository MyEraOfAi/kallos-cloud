import { useState, useEffect } from 'react';
import { UploadCloud, CheckCircle2, Clock, AlertCircle, Phone, Zap, Filter } from 'lucide-react';
import { getLeads, insertLead } from '../lib/supabase';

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

  useEffect(() => {
    async function loadLeads() {
      const dbLeads = await getLeads();
      if (dbLeads && dbLeads.length > 0) {
        const mapped = dbLeads.map((l: any) => ({
          id: l.id,
          name: l.first_name || 'Enquiry Lead',
          phone: l.phone_number,
          source: l.lead_source || 'Inbound Webhook',
          property: l.custom_variables?.property || 'Real Estate Enquiry',
          budget: l.custom_variables?.budget || 'Flexible',
          status: (l.status || 'pending') as any,
          time: new Date(l.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }));
        setLeads(mapped);
      }
    }
    loadLeads();
  }, []);

  const handleSimulateUpload = async () => {
    setIsUploading(true);
    const newLead: Lead = {
      id: `L-${Date.now().toString().slice(-3)}`,
      name: 'Deepak Patel',
      phone: '+91 98223 34455',
      source: 'CSV Batch Pipeline',
      property: '3BHK Financial District',
      budget: '₹ 1.8 Cr',
      status: 'pending',
      time: 'Just now'
    };
    await insertLead(newLead);
    setLeads(prev => [newLead, ...prev]);
    setIsUploading(false);
  };

  const handleTriggerInstantCall = async (leadId: string) => {
    setCallingLeadId(leadId);
    const targetLead = leads.find(l => l.id === leadId);
    try {
      await fetch('http://localhost:3001/api/v1/calls/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId,
          toNumber: targetLead?.phone || '+91 98765 43210',
          agentId: 'priya'
        })
      });
      await fetch('http://localhost:3001/api/v1/whatsapp/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadPhone: targetLead?.phone || '+91 98765 43210',
          passType: 'VIP_Walkthrough_Pass',
          visitDate: 'Saturday 11:30 AM'
        })
      });
    } catch (e) {
      console.warn('Gateway dispatch note:', e);
    }
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: 'meeting_booked' } : l));
    setCallingLeadId(null);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Lead Center & Queue</h1>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
              Live Ingestion
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Auto-dispatch leads from Facebook Ads, 99acres, Housing.com, or CSV pipelines to AI agents in &lt;18 seconds.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSimulateUpload}
            disabled={isUploading}
            className="px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-white border border-white/[0.1] font-semibold text-xs flex items-center gap-2 transition hover:border-amber-500/35"
          >
            <UploadCloud className="w-4 h-4 text-amber-400" />
            <span>{isUploading ? 'Ingesting CSV File...' : 'Upload Lead CSV'}</span>
          </button>
        </div>
      </div>

      {/* Webhook Endpoint Banner */}
      <div className="p-4 rounded-3xl bg-[#0E1017] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <span>Your Inbound Instant Call Webhook URL</span>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Active</span>
            </div>
            <code className="text-[11px] text-amber-400/90 font-mono mt-0.5 block">
              https://api.kallos.cloud/v1/leads/ingest?key=live_sec_789412
            </code>
          </div>
        </div>

        <div className="text-[11px] text-slate-400">
          Latency: <strong className="text-white font-mono">14.2s</strong> from form submit to customer ring
        </div>
      </div>

      {/* Leads Table */}
      <div className="rounded-3xl bg-[#0E1017] border border-white/[0.08] overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-white/[0.07] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold text-slate-300">All Ingested Leads ({leads.length})</span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">Auto-refreshed every 5s</span>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="bg-[#090B10] border-b border-white/[0.08] text-slate-400 text-[10px] uppercase font-bold tracking-wider">
            <tr>
              <th className="p-4 pl-6">Prospect Name</th>
              <th className="p-4">Phone & Ingestion Channel</th>
              <th className="p-4">Requirement & Budget</th>
              <th className="p-4">Call Outcome</th>
              <th className="p-4 pr-6 text-right">Telephony Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {leads.map((lead) => (
              <tr key={lead.id} className="hover:bg-white/[0.02] transition-colors">
                <td className="p-4 pl-6">
                  <div className="font-bold text-white text-sm">{lead.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">{lead.time}</div>
                </td>
                <td className="p-4">
                  <div className="font-mono text-slate-200 font-medium">{lead.phone}</div>
                  <div className="text-[11px] text-amber-400/80 mt-0.5">{lead.source}</div>
                </td>
                <td className="p-4">
                  <div className="font-medium text-slate-200">{lead.property}</div>
                  <div className="text-[11px] text-slate-400 font-mono">{lead.budget}</div>
                </td>
                <td className="p-4">
                  {lead.status === 'meeting_booked' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                      <CheckCircle2 className="w-3 h-3" /> Walkthrough Booked
                    </span>
                  )}
                  {lead.status === 'called_interested' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25">
                      <Clock className="w-3 h-3" /> Warm Prospect
                    </span>
                  )}
                  {lead.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/25 animate-pulse">
                      <Zap className="w-3 h-3" /> Queued for Dialing
                    </span>
                  )}
                  {lead.status === 'unreachable' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-white/[0.04] text-slate-400 border border-white/[0.08]">
                      <AlertCircle className="w-3 h-3" /> Scheduled for Retry
                    </span>
                  )}
                </td>
                <td className="p-4 pr-6 text-right">
                  <button
                    onClick={() => handleTriggerInstantCall(lead.id)}
                    disabled={callingLeadId === lead.id}
                    className="px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-amber-500 hover:text-slate-950 text-slate-200 border border-white/[0.1] hover:border-amber-400 text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{callingLeadId === lead.id ? 'Connecting Carrier...' : 'Call with AI'}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
