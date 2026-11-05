import { useState } from 'react';
import { UploadCloud, CheckCircle, Clock, AlertCircle, Phone } from 'lucide-react';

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
      source: 'Meta Ads (FB/IG)',
      property: '3BHK Banjara Hills',
      budget: '₹ 1.4 Cr',
      status: 'meeting_booked',
      time: '2 mins ago'
    },
    {
      id: 'L-102',
      name: 'Suresh Reddy',
      phone: '+91 99887 76655',
      source: '99acres Webhook',
      property: '2BHK Gachibowli',
      budget: '₹ 85 Lakhs',
      status: 'called_interested',
      time: '14 mins ago'
    },
    {
      id: 'L-103',
      name: 'Pooja Verma',
      phone: '+91 98112 23344',
      source: 'Google Ads Form',
      property: 'Villa Kokapet',
      budget: '₹ 2.5 Cr',
      status: 'pending',
      time: 'Just now'
    },
    {
      id: 'L-104',
      name: 'Ankit Gupta',
      phone: '+91 97654 32109',
      source: 'CSV Upload',
      property: 'Commercial Hitec City',
      budget: '₹ 3.0 Cr',
      status: 'unreachable',
      time: '1 hr ago'
    }
  ]);

  const [isUploading, setIsUploading] = useState(false);

  const handleSimulateUpload = () => {
    setIsUploading(true);
    setTimeout(() => {
      const newLead: Lead = {
        id: `L-${Date.now().toString().slice(-3)}`,
        name: 'Deepak Patel',
        phone: '+91 98223 34455',
        source: 'CSV Bulk Upload',
        property: '3BHK Financial District',
        budget: '₹ 1.8 Cr',
        status: 'pending',
        time: 'Just now'
      };
      setLeads([newLead, ...leads]);
      setIsUploading(false);
    }, 1200);
  };

  return (
    <div className="text-white max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Lead Center & Queue</h2>
          <p className="text-xs text-slate-400">Instant webhook ingestion and bulk campaign dial queue</p>
        </div>

        <button
          onClick={handleSimulateUpload}
          disabled={isUploading}
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition"
        >
          <UploadCloud className="w-4 h-4" />
          {isUploading ? 'Uploading CSV...' : 'Upload Lead CSV'}
        </button>
      </div>

      {/* Webhook Endpoint Banner */}
      <div className="p-4 rounded-2xl bg-[#10141f] border border-slate-800 flex items-center justify-between text-xs">
        <div>
          <span className="font-bold text-slate-300">Your Inbound Instant Calling Webhook URL:</span>
          <div className="font-mono text-emerald-400 mt-0.5">https://api.yourdomain.com/v1/webhooks/lead?api_key=live_sec_9f7a8...</div>
        </div>
        <div className="text-[10px] text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
          Latency: &lt;18s Auto-Dial
        </div>
      </div>

      {/* Lead List Table */}
      <div className="bg-[#10141f] border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase font-semibold text-[10px] tracking-wider">
            <tr>
              <th className="p-4">Contact</th>
              <th className="p-4">Source</th>
              <th className="p-4">Interest & Budget</th>
              <th className="p-4">Call Outcome</th>
              <th className="p-4">Received</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-sans">
            {leads.map((lead) => (
              <tr key={lead.id} className="hover:bg-slate-900/40 transition">
                <td className="p-4">
                  <div className="font-bold text-slate-200">{lead.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono">{lead.phone}</div>
                </td>
                <td className="p-4 text-slate-300">{lead.source}</td>
                <td className="p-4">
                  <div className="text-slate-200 font-medium">{lead.property}</div>
                  <div className="text-[11px] text-emerald-400 font-mono">{lead.budget}</div>
                </td>
                <td className="p-4">
                  {lead.status === 'meeting_booked' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                      <CheckCircle className="w-3 h-3" /> Site Visit Confirmed
                    </span>
                  )}
                  {lead.status === 'called_interested' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-cyan-950 text-cyan-400 border border-cyan-800">
                      <CheckCircle className="w-3 h-3" /> Interested (Details Sent)
                    </span>
                  )}
                  {lead.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-950 text-amber-400 border border-amber-800">
                      <Clock className="w-3 h-3 animate-spin" /> Calling In Queue...
                    </span>
                  )}
                  {lead.status === 'unreachable' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-950 text-rose-400 border border-rose-800">
                      <AlertCircle className="w-3 h-3" /> Busy / No Answer
                    </span>
                  )}
                </td>
                <td className="p-4 text-slate-400 text-[11px]">{lead.time}</td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => alert(`Triggering direct call to ${lead.name} (${lead.phone})`)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold inline-flex items-center gap-1 transition"
                  >
                    <Phone className="w-3 h-3" /> Redial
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
