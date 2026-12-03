import React from 'react';
import { Mic, LayoutDashboard, Users, History, CreditCard, Globe, ChevronRight, Zap, Sparkles, Megaphone, Network, Key, Building2, BookOpen, Calendar } from 'lucide-react';
import { motion } from 'framer-motion';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
}

const nav = [
  { id: 'cockpit', icon: LayoutDashboard, label: 'Live Cockpit', badge: 'Active' },
  { id: 'agents', icon: Mic, label: 'Agent Studio' },
  { id: 'knowledge', icon: BookOpen, label: 'Knowledge Base' },
  { id: 'leads', icon: Users, label: 'Lead Center' },
  { id: 'appointments', icon: Calendar, label: 'Appointments' },
  { id: 'campaigns', icon: Megaphone, label: 'Bulk Campaigns' },
  { id: 'integrations', icon: Network, label: 'Integrations' },
  { id: 'history', icon: History, label: 'Call History' },
  { id: 'billing', icon: CreditCard, label: 'Wallet & Billing' },
  { id: 'org', icon: Building2, label: 'Organization & Team' },
  { id: 'settings', icon: Key, label: 'API Keys & Telecom' },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-64 min-h-screen bg-[#070A12]/95 backdrop-blur-2xl border-r border-white/[0.07] flex flex-col justify-between p-4 shrink-0 font-sans z-30 select-none">
      <div className="space-y-6">
        {/* Workspace Brand Header */}
        <div className="p-2.5 flex items-center justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 via-iris-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Zap className="w-4 h-4 text-white fill-white" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-[#070A12] shadow-sm animate-pulse" />
            </div>
            <div>
              <div className="font-extrabold text-sm tracking-tight text-white font-heading flex items-center gap-1.5">
                KallOS <span className="text-[10px] text-cyan-400 font-mono tracking-widest uppercase font-bold">Cloud</span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono tracking-tight flex items-center gap-1">
                <span>Enterprise</span>
                <span className="text-slate-600">·</span>
                <span className="text-cyan-400 font-medium">Telecom Mesh</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5 relative">
          <div className="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
            Platform Engine
          </div>

          {nav.map(item => {
            const Icon = item.icon;
            const isActive = item.id === currentTab;
            return (
              <motion.button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors group ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.03]'
                }`}
              >
                {/* Active Highlight Pill with Layout Animation */}
                {isActive && (
                  <motion.div
                    layoutId="sidebarActivePill"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-cyan-500/15 via-iris-500/10 to-transparent border border-cyan-500/30 shadow-[0_0_20px_-3px_rgba(6,182,212,0.15)]"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                )}

                <div className="relative z-10 flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  <span className={isActive ? 'font-semibold text-white' : ''}>{item.label}</span>
                </div>

                {item.badge && (
                  <span className="relative z-10 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 font-mono">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {item.badge}
                  </span>
                )}
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Dock */}
      <div className="space-y-3 pt-6 border-t border-white/[0.06]">
        {/* Switch back to public site button */}
        <motion.button
          onClick={() => onSelectTab('landing')}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/[0.03] transition border border-transparent hover:border-white/[0.06] group"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition" />
            <span className="font-medium">Public Showcase</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 transition" />
        </motion.button>

        {/* Compact Wallet Pill */}
        <motion.div
          onClick={() => onSelectTab('billing')}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="p-3.5 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] hover:border-cyan-500/35 cursor-pointer transition-all duration-300 group relative overflow-hidden shadow-lg"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
          
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Calling Balance
            </span>
            <span className="text-[10px] font-mono font-semibold text-cyan-400 group-hover:underline flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5" /> Top Up
            </span>
          </div>
          <div className="font-bold text-lg text-white font-mono tracking-tight flex items-baseline gap-1 tabular-nums">
            <span>₹ 12,450</span>
            <span className="text-[10px] text-slate-400 font-sans font-normal">INR</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1 font-mono tabular-nums">⚡ 2,490 call mins available</div>
        </motion.div>
      </div>
    </aside>
  );
};
