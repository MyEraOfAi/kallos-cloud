import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { LiveCallMonitor } from './components/LiveCallMonitor';
import { MarketingLanding } from './components/MarketingLanding';
import { AgentStudio } from './components/AgentStudio';
import { LeadCenter } from './components/LeadCenter';
import { CallLogs } from './components/CallLogs';
import { BillingModal } from './components/BillingModal';
import { ArrowLeft } from 'lucide-react';

export function App() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [currentTab, setCurrentTab] = useState<string>('cockpit');

  // If in public marketing view, show the full-width flagship website
  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  // Otherwise, show the full authenticated app dashboard console
  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex">
      {/* Persistent Left Sidebar */}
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

      {/* Main Content Area */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto max-h-screen scrollbar-thin scrollbar-thumb-slate-800">
        <div className="flex items-center justify-between pb-6 mb-6 border-b border-slate-800">
          <button
            onClick={() => setViewMode('public')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-emerald-400 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Public Website
          </button>
          <div className="text-xs text-slate-400 font-mono">
            Environment: <span className="text-emerald-400">Production (ap-south-1)</span>
          </div>
        </div>

        {currentTab === 'cockpit' && (
          <div className="max-w-5xl mx-auto space-y-6">
            <header className="border-b border-slate-800 pb-4">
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
  );
}

export default App;
