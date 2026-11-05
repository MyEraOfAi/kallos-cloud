import React from 'react';
import { Mic, LayoutDashboard, Users, History, CreditCard, Globe, ChevronRight } from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
}

const nav = [
  { id: 'cockpit', icon: LayoutDashboard, label: 'Live Cockpit', badge: 'Live' },
  { id: 'agents', icon: Mic, label: 'Agent Studio' },
  { id: 'leads', icon: Users, label: 'Lead Center' },
  { id: 'history', icon: History, label: 'Call Records' },
  { id: 'billing', icon: CreditCard, label: 'Wallet & Billing' },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-64 min-h-screen bg-[#0c0e14] border-r border-white/[0.07] flex flex-col justify-between p-4 shrink-0 font-sans">
      <div className="space-y-6">
        {/* Workspace Brand Header */}
        <div className="p-2 flex items-center justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <span className="font-extrabold text-slate-950 text-sm">K</span>
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
                KallOS Cloud
              </div>
              <div className="text-[10px] text-slate-400 font-mono">Workgroup · Pro Plan</div>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1">
          <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Console Navigation
          </div>

          {nav.map(item => {
            const Icon = item.icon;
            const isActive = item.id === currentTab;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#151926] text-white border border-amber-500/30 shadow-md shadow-amber-500/5'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </div>

                {item.badge && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Floating Area */}
      <div className="space-y-3 pt-6 border-t border-white/[0.06]">
        {/* Switch back to public site button */}
        <button
          onClick={() => onSelectTab('landing')}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-slate-900/60 transition border border-transparent hover:border-white/[0.06]"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <span>Public Website</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
        </button>

        {/* Compact Wallet Pill */}
        <div
          onClick={() => onSelectTab('billing')}
          className="p-3.5 rounded-xl bg-[#11141e] border border-white/[0.07] hover:border-amber-500/30 cursor-pointer transition"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Calling Balance
            </span>
            <span className="text-[10px] font-mono text-amber-400 hover:underline">Top Up</span>
          </div>
          <div className="font-bold text-base text-white font-mono">₹ 12,450</div>
          <div className="text-[10px] text-slate-400 mt-1">≈ 2,490 call mins available</div>
        </div>
      </div>
    </aside>
  );
};
