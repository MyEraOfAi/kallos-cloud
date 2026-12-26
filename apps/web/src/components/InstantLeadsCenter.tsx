import React, { useState } from 'react';
import { Zap, Webhook, ArrowRight, Activity, Clock, ListChecks, Plug } from 'lucide-react';

interface InstantLeadsCenterProps {
  onOpenIntegrations?: () => void;
}

export const InstantLeadsCenter: React.FC<InstantLeadsCenterProps> = ({ onOpenIntegrations }) => {
  const [subTab, setSubTab] = useState<'activity' | 'analytics' | 'queue' | 'sources'>('activity');

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <Zap className="w-5 h-5 text-emerald-400" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
              Instant leads
            </h1>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Every new Meta, Google, or website lead dialed in &lt; 18 seconds while they still remember you.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenIntegrations}
          className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] text-xs font-bold"
        >
          <Plug className="w-3.5 h-3.5" />
          <span>Connect a source</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#27272A] text-xs font-mono-code">
        {[
          { id: 'activity', label: 'Activity', icon: Activity },
          { id: 'analytics', label: 'Analytics', icon: Clock },
          { id: 'queue', label: 'Queue', icon: ListChecks },
          { id: 'sources', label: 'Sources', icon: Webhook },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 border-b-2 transition ${
                active
                  ? 'border-emerald-400 text-[#FAFAFA] font-semibold'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3-Step Instant Pipeline Card */}
      <div className="p-6 sm:p-8 rounded-2xl bg-[#111113] border border-[#27272A] space-y-6">
        <div className="space-y-1">
          <div className="text-[11px] font-mono-code uppercase tracking-wider text-emerald-400 font-semibold">
            Sub-18s Speed-to-Lead · Active Window 6 AM–10 PM IST
          </div>
          <h2 className="font-display text-xl font-bold text-[#FAFAFA]">
            A lead lands, the call is already dialing.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: '1',
              title: 'A lead arrives',
              desc: 'From Meta Lead Ads, Google Forms, Typeform, or your CRM webhook.',
            },
            {
              step: '2',
              title: 'Your AI employee calls',
              desc: 'Dials in < 18 seconds with automatic DND scrub and Sarvam bulbul:v3 voice.',
            },
            {
              step: '3',
              title: 'You see the result',
              desc: 'Transcript, qualification summary, and WhatsApp site pass dispatched instantly.',
            },
          ].map((item) => (
            <div key={item.step} className="p-5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2">
              <div className="w-6 h-6 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono-code font-bold flex items-center justify-center">
                {item.step}
              </div>
              <div className="font-display text-sm font-semibold text-[#FAFAFA]">{item.title}</div>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#27272A]">
          <div className="text-xs font-mono-code text-[#A1A1AA]">
            Viewing: <span className="text-[#FAFAFA] capitalize">{subTab}</span> · 0 queued leads
          </div>
          <button
            type="button"
            onClick={onOpenIntegrations}
            className="tactile-btn inline-flex items-center gap-1.5 text-xs font-mono-code text-emerald-400 hover:underline"
          >
            <span>Configure Webhook &amp; n8n Source</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
