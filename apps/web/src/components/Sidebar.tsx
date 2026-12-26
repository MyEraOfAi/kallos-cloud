import React from 'react';
import {
  Mic,
  LayoutDashboard,
  Users,
  History,
  CreditCard,
  Globe,
  ChevronRight,
  Zap,
  Megaphone,
  Network,
  Key,
  Building2,
  BookOpen,
  Calendar,
  BarChart3,
  Phone,
} from 'lucide-react';
import { motion } from 'framer-motion';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
}

const navGroups = [
  {
    title: 'Operations',
    items: [
      { id: 'cockpit', icon: LayoutDashboard, label: 'Live Cockpit', badge: 'Live' },
      { id: 'agents', icon: Mic, label: 'Agent Studio' },
      { id: 'knowledge', icon: BookOpen, label: 'Knowledge Base' },
    ],
  },
  {
    title: 'Pipeline & Calling',
    items: [
      { id: 'leads', icon: Users, label: 'Lead Center' },
      { id: 'performance', icon: BarChart3, label: 'Performance' },
      { id: 'instant', icon: Zap, label: 'Instant Leads' },
      { id: 'appointments', icon: Calendar, label: 'Appointments' },
      { id: 'campaigns', icon: Megaphone, label: 'Bulk Campaigns' },
      { id: 'history', icon: History, label: 'Call History' },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { id: 'numbers', icon: Phone, label: 'Numbers & Channels' },
      { id: 'integrations', icon: Network, label: 'Integrations & MCP' },
      { id: 'billing', icon: CreditCard, label: 'Credits & Billing' },
      { id: 'org', icon: Building2, label: 'Organization' },
      { id: 'settings', icon: Key, label: 'API Keys & Telecom' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-64 min-h-screen bg-[#09090B] border-r border-[#27272A] flex flex-col justify-between p-4 shrink-0 font-sans z-30 select-none">
      <div className="space-y-6">
        {/* Workspace Brand Header */}
        <div className="px-2 flex items-center justify-between border-b border-[#27272A] pb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-8 h-8 rounded-xl bg-[#FAFAFA] flex items-center justify-center text-[#09090B]">
                <Zap className="w-4 h-4 fill-[#09090B]" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-[#09090B]" />
            </div>
            <div>
              <div className="font-display font-bold text-sm tracking-tight text-[#FAFAFA] flex items-center gap-1.5">
                KallOS{' '}
                <span className="text-[10px] text-[#A1A1AA] font-mono-code tracking-widest uppercase">
                  Cloud
                </span>
              </div>
              <div className="text-[10px] text-[#71717A] font-mono-code tracking-tight flex items-center gap-1.5">
                <span>Enterprise</span>
                <span>·</span>
                <span className="text-emerald-400">Sarvam Core</span>
              </div>
            </div>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="space-y-5 relative" aria-label="Workspace navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[#71717A] font-mono-code">
                {group.title}
              </div>

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === currentTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`tactile-btn relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                      isActive
                        ? 'text-[#FAFAFA]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#111113]'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="sidebarActivePill"
                        className="absolute inset-0 rounded-xl bg-[#18181B] border border-[#27272A]"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}

                    <div className="relative z-10 flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 transition-colors ${
                          isActive
                            ? 'text-emerald-400'
                            : 'text-[#71717A] group-hover:text-[#A1A1AA]'
                        }`}
                      />
                      <span className={isActive ? 'font-semibold text-[#FAFAFA]' : ''}>
                        {item.label}
                      </span>
                    </div>

                    {item.badge && (
                      <span className="relative z-10 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 flex items-center gap-1 font-mono-code">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Dock */}
      <div className="space-y-2.5 pt-4 border-t border-[#27272A]">
        <button
          type="button"
          onClick={() => onSelectTab('landing')}
          className="tactile-btn w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#111113] transition border border-transparent hover:border-[#27272A] group"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-3.5 h-3.5 text-[#71717A] group-hover:text-emerald-400 transition" />
            <span className="font-medium">Public Showcase</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-[#71717A] group-hover:text-[#FAFAFA] transition" />
        </button>

        {/* Compact Wallet Card */}
        <button
          type="button"
          onClick={() => onSelectTab('billing')}
          className="tactile-btn w-full text-left p-3.5 rounded-2xl bg-[#111113] border border-[#27272A] hover:border-zinc-600 transition-colors group"
        >
          <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mb-1">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Calling Credits
            </span>
            <span className="text-[10px] font-mono-code font-semibold text-emerald-400 group-hover:underline">
              Top Up →
            </span>
          </div>
          <div className="font-display font-bold text-lg text-[#FAFAFA] tracking-tight flex items-baseline gap-1 tabular-nums">
            <span>₹ 12,450</span>
            <span className="text-[10px] text-[#71717A] font-mono-code font-normal">INR</span>
          </div>
          <div className="text-[10px] text-[#71717A] mt-0.5 font-mono-code tabular-nums">
            30s block billing · 2,490 mins
          </div>
        </button>
      </div>
    </aside>
  );
};
