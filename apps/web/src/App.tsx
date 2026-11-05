import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { LiveCallMonitor } from './components/LiveCallMonitor';
import { MarketingLanding } from './components/MarketingLanding';
import { AgentStudio } from './components/AgentStudio';
import { LeadCenter } from './components/LeadCenter';
import { CallLogs } from './components/CallLogs';
import { BillingModal } from './components/BillingModal';
import { Globe } from 'lucide-react';

export function App() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('dashboard');
  const [currentTab, setCurrentTab] = useState<string>('billing');

  // If in public marketing view, show the full-width flagship website
  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-[#08090d] text-slate-100 flex font-sans antialiased">
      {/* Persistent Modern Sidebar */}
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
      <div className="flex-1 flex flex-col max-h-screen overflow-hidden">
        {/* Sleek Top Breadcrumb Bar */}
        <header className="h-14 border-b border-white/[0.06] bg-[#0c0e14]/80 backdrop-blur-md px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Console</span>
            <span className="text-slate-600">/</span>
            <span className="text-white font-semibold capitalize">{currentTab.replace('_', ' ')}</span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-900 border border-white/[0.06] text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Bangalore Carrier Node (ap-south-1)</span>
            </div>

            <button
              onClick={() => setViewMode('public')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition font-medium"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span>View Marketing Site</span>
            </button>
          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
          {currentTab === 'cockpit' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <header className="border-b border-white/[0.08] pb-4">
                <h1 className="text-2xl font-bold tracking-tight">Live Call Cockpit</h1>
                <p className="text-xs text-slate-400">Real-time voice telemetry, active audio streams & supervisor controls</p>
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
