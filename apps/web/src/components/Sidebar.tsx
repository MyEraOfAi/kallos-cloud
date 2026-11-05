import React from 'react';
import { Mic, LayoutDashboard, Users, History, CreditCard, Globe, ChevronRight, Sparkles } from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
}

const nav = [
  { id: 'cockpit', icon: LayoutDashboard, label: 'Live Cockpit', badge: 'Active' },
  { id: 'agents', icon: Mic, label: 'Agent Studio' },
  { id: 'leads', icon: Users, label: 'Lead Center' },
  { id: 'history', icon: History, label: 'Call History' },
  { id: 'billing', icon: CreditCard, label: 'Wallet & Billing' },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-64 min-h-screen bg-[#0A0C13]/95 backdrop-blur-2xl border-r border-white/[0.08] flex flex-col justify-between p-4 shrink-0 font-sans z-30">
      <div className="space-y-6">
        {/* Workspace Brand Header */}
        <div className="p-2.5 flex items-center justify-between border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-200 flex items-center justify-center shadow-lg shadow-amber-500/25">
                <span className="font-extrabold text-slate-950 text-sm tracking-tight">K</span>
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-[#0A0C13] shadow-sm animate-pulse" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
                KallOS Cloud
              </div>
              <div className="text-[10px] text-slate-400 font-mono tracking-tight flex items-center gap-1">
                <span>Enterprise</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400/90 font-medium">Production</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5">
          <div className="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Platform Engine
          </div>

          {nav.map(item => {
            const Icon = item.icon;
            const isActive = item.id === currentTab;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 group ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent text-amber-200 border border-amber-500/35 shadow-sm shadow-amber-500/10'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-amber-400' : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>

                {item.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <span className="w-1 h-1 rounded-full bg-emerald-400 animate-ping" />
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Dock */}
      <div className="space-y-3 pt-6 border-t border-white/[0.07]">
        {/* Switch back to public site button */}
        <button
          onClick={() => onSelectTab('landing')}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/[0.04] transition border border-transparent hover:border-white/[0.06] group"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 transition" />
            <span className="font-medium">Public Showcase</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 transition" />
        </button>

        {/* Compact Wallet Pill */}
        <div
          onClick={() => onSelectTab('billing')}
          className="p-3.5 rounded-2xl bg-[#0F1118] border border-white/[0.08] hover:border-amber-500/35 cursor-pointer transition-all duration-200 group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl pointer-events-none" />
          
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Calling Balance
            </span>
            <span className="text-[10px] font-mono font-semibold text-amber-400 group-hover:underline flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5" /> Top Up
            </span>
          </div>
          <div className="font-bold text-lg text-white font-mono tracking-tight flex items-baseline gap-1">
            <span>₹ 12,450</span>
            <span className="text-[10px] text-slate-400 font-sans font-normal">INR</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1 font-mono">≈ 2,490 call mins available</div>
        </div>
      </div>
    </aside>
  );
};
