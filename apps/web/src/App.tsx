import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { LiveCallMonitor } from './components/LiveCallMonitor';
import { MarketingLanding } from './components/MarketingLanding';
import { AgentStudio } from './components/AgentStudio';
import { LeadCenter } from './components/LeadCenter';
import { CallLogs } from './components/CallLogs';
import { BillingModal } from './components/BillingModal';
import { Globe, Database } from 'lucide-react';
import { isSupabaseConfigured } from './lib/supabase';

export function App() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('dashboard');
  const [currentTab, setCurrentTab] = useState<string>('billing');

  // If in public marketing view, show the full-width flagship website
  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-[#08090D] text-slate-100 flex font-sans antialiased selection:bg-amber-500/25 selection:text-amber-200">
      {/* Persistent Luxury Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'landing') {
            setViewMode('public');
          } else {
            setCurrentTab(tab);
          }
        }}
      />

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col max-h-screen overflow-hidden bg-gradient-to-br from-[#08090D] via-[#0B0D14] to-[#08090D]">
        {/* Sleek Top Breadcrumb & Status Bar */}
        <header className="h-14 border-b border-white/[0.07] bg-[#0A0C13]/85 backdrop-blur-xl px-6 flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="text-slate-500 font-medium">Console</span>
            <span className="text-slate-700">/</span>
            <span className="text-white font-bold capitalize tracking-tight flex items-center gap-1.5">
              {currentTab.replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] font-mono text-[11px]">
              <Database className={`w-3.5 h-3.5 ${isSupabaseConfigured ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className={isSupabaseConfigured ? 'text-emerald-300' : 'text-slate-400'}>
                {isSupabaseConfigured ? 'PostgreSQL: Live (Supabase)' : 'Database: Local Sandbox'}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] text-slate-400 font-mono text-[11px]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Bangalore Carrier Node (ap-south-1)</span>
            </div>

            <button
              onClick={() => setViewMode('public')}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-slate-400 hover:text-amber-300 hover:bg-white/[0.04] transition font-medium border border-transparent hover:border-white/[0.08]"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500 hover:text-amber-400" />
              <span>Marketing Site</span>
            </button>
          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto scrollbar-thin">
          {currentTab === 'cockpit' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <header className="border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Live Call Cockpit</h1>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
                    Realtime Telemetry
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Real-time voice telemetry, active audio streams & supervisor whisper/barge-in controls</p>
              </header>
              <LiveCallMonitor />
            </div>
          )}
          {currentTab === 'agents' && <AgentStudio />}
          {currentTab === 'leads' && <LeadCenter />}
          {currentTab === 'history' && <CallLogs />}
          {currentTab === 'billing' && <BillingModal />}
        </main>
      </div>
    </div>
  );
}

export default App;
