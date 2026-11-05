import { Mic, LayoutDashboard, Users, History, CreditCard, Globe } from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
}

const nav = [
  { id: 'landing', icon: Globe, label: 'Marketing Website' },
  { id: 'cockpit', icon: LayoutDashboard, label: 'Live Cockpit' },
  { id: 'agents', icon: Mic, label: 'Agent Studio' },
  { id: 'leads', icon: Users, label: 'Lead Center' },
  { id: 'history', icon: History, label: 'Call History' },
  { id: 'billing', icon: CreditCard, label: 'Wallet & Billing' },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-60 min-h-screen bg-[#0a0d17] border-r border-slate-800 flex flex-col p-4 shrink-0">
      <div className="mb-8 px-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Mic className="w-4 h-4 text-slate-950 font-bold" />
          </div>
          <div>
            <div className="font-extrabold text-base tracking-tight text-white">KallOS</div>
            <div className="text-[10px] text-emerald-400 font-semibold tracking-wider uppercase">Voice Telecalling</div>
          </div>
        </div>
      </div>

      <nav className="space-y-1.5 flex-1">
        {nav.map(item => {
          const Icon = item.icon;
          const isActive = item.id === currentTab;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-md shadow-emerald-950/40'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Wallet Pill */}
      <div
        onClick={() => onSelectTab('billing')}
        className="mt-6 p-3.5 bg-slate-950/80 rounded-2xl border border-slate-800 hover:border-emerald-500/40 cursor-pointer transition"
      >
        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
          <span>Calling Balance</span>
          <span className="text-emerald-400 font-bold">Active</span>
        </div>
        <div className="font-extrabold text-base text-white font-mono">₹ 12,450</div>
        <div className="text-[10px] text-slate-400 mt-1">≈ 2,490 call mins available</div>
      </div>
    </aside>
  );
};
