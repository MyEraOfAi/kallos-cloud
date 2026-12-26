import React, { useState } from 'react';
import { BarChart3, Download, Filter, PhoneCall, CheckCircle2, Clock, TrendingUp } from 'lucide-react';

export const PerformanceCenter: React.FC = () => {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [minDuration, setMinDuration] = useState(0);

  const kpis = [
    { label: 'Calls', value: '0', sub: 'no prior period' },
    { label: 'Connect rate', value: '—', sub: '0 connected' },
    { label: 'Conversion', value: '—', sub: '0 qualified' },
    { label: 'Avg call length', value: '—', sub: '0 min total' },
    { label: 'Leads', value: '0', sub: '0 qualified' },
    { label: 'Success rate', value: '—', sub: 'clean calls' },
    { label: 'Credits used', value: '₹0', sub: '30s block billing' },
  ];

  const handleExportLeaderboard = () => {
    const csv = 'Employee,Calls,ConnectRate,Qualified,CreditsUsed\nPriya (Hinglish),0,0%,0,0\nKavya (Telugu),0,0%,0,0\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kallos-leaderboard-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
              Performance
            </h1>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-1">
            How your AI voice team is performing across connect rate, qualification, and IST calling hours.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportLeaderboard}
          className="tactile-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111113] border border-[#27272A] hover:border-zinc-500 text-xs font-mono-code text-[#FAFAFA]"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span>Export leaderboard</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111113] border border-[#27272A] text-xs font-mono-code">
          {[
            { id: '7d', label: 'Last 7 days' },
            { id: '30d', label: 'Last 30 days' },
            { id: '90d', label: 'Last 90 days' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id as '7d' | '30d' | '90d')}
              className={`tactile-btn px-3 py-1.5 rounded-lg transition ${
                range === opt.id ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111113] border border-[#27272A] text-xs font-mono-code text-[#A1A1AA] cursor-pointer">
          <input
            type="checkbox"
            checked={issuesOnly}
            onChange={(e) => setIssuesOnly(e.target.checked)}
            className="accent-emerald-500 rounded"
          />
          <span>Issues only</span>
        </label>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111113] border border-[#27272A] text-xs font-mono-code text-[#A1A1AA]">
          <Filter className="w-3 h-3" />
          <span>Min duration</span>
          <input
            type="number"
            min={0}
            value={minDuration}
            onChange={(e) => setMinDuration(Math.max(0, Number(e.target.value)))}
            className="w-12 bg-[#09090B] border border-[#27272A] rounded px-1.5 py-0.5 text-[#FAFAFA] text-center tabular-nums"
          />
          <span>s</span>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="p-4 rounded-2xl bg-[#111113] border border-[#27272A] space-y-1">
            <div className="text-[11px] text-[#A1A1AA] font-mono-code">{k.label}</div>
            <div className="font-display text-2xl font-bold text-[#FAFAFA] tabular-nums">{k.value}</div>
            <div className="text-[10px] text-[#71717A] font-mono-code">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Calls over time</h3>
              <p className="text-xs text-[#71717A] font-mono-code">India days (IST)</p>
            </div>
            <PhoneCall className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="h-36 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center justify-center text-xs font-mono-code text-[#71717A]">
            No call activity in this range yet.
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Conversion funnel</h3>
              <p className="text-xs text-[#71717A] font-mono-code">Dialed → Connected → Qualified</p>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="h-36 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center justify-center text-xs font-mono-code text-[#71717A]">
            Funnel populates automatically after your first live campaign.
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Busiest hours</h3>
              <p className="text-xs text-[#71717A] font-mono-code">India time (IST) pickup heatmap</p>
            </div>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="grid grid-cols-12 gap-1.5 pt-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="space-y-1.5 text-center">
                <div className="h-16 rounded-md bg-[#09090B] border border-[#27272A]" />
                <span className="text-[10px] font-mono-code text-[#71717A] tabular-nums">{9 + i}h</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Employee leaderboard</h3>
              <p className="text-xs text-[#71717A] font-mono-code">Calls, qualification &amp; spend</p>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="rounded-xl bg-[#09090B] border border-[#27272A] overflow-hidden text-xs font-mono-code">
            <div className="grid grid-cols-4 px-3 py-2 border-b border-[#27272A] text-[#71717A]">
              <span>Employee</span>
              <span className="text-right">Calls</span>
              <span className="text-right">Qualified</span>
              <span className="text-right">Credits</span>
            </div>
            {[
              { name: 'Priya (Hinglish)', calls: 0, qual: 0, credits: '₹0' },
              { name: 'Kavya (Telugu)', calls: 0, qual: 0, credits: '₹0' },
              { name: 'Vikram (Hindi)', calls: 0, qual: 0, credits: '₹0' },
            ].map((row) => (
              <div key={row.name} className="grid grid-cols-4 px-3 py-2.5 border-b last:border-b-0 border-[#27272A]/60 text-[#FAFAFA] tabular-nums">
                <span>{row.name}</span>
                <span className="text-right text-[#A1A1AA]">{row.calls}</span>
                <span className="text-right text-emerald-400">{row.qual}</span>
                <span className="text-right text-[#A1A1AA]">{row.credits}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
