import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { LiveCallMonitor } from './components/LiveCallMonitor';
import { MarketingLanding } from './components/MarketingLanding';
import { AgentStudio } from './components/AgentStudio';
import { LeadCenter } from './components/LeadCenter';
import { CallLogs } from './components/CallLogs';
import { BillingModal } from './components/BillingModal';
import { CampaignsManager } from './components/CampaignsManager';
import { IntegrationsHub } from './components/IntegrationsHub';
import { SettingsCenter } from './components/SettingsCenter';
import { Globe, Database, Radio } from 'lucide-react';
import { isSupabaseConfigured } from './lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';

export function App() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [currentTab, setCurrentTab] = useState<string>('cockpit');

  // If in public marketing view, show the full-width flagship website
  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 flex font-sans antialiased selection:bg-cyan-500/25 selection:text-cyan-200">
      {/* Persistent Cyber Luxury Sidebar */}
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
      <div className="flex-1 flex flex-col max-h-screen overflow-hidden bg-gradient-to-br from-[#06080F] via-[#090D18] to-[#070A14]">
        {/* Sleek Top Breadcrumb & Status Bar */}
        <header className="h-14 border-b border-white/[0.06] bg-[#070A14]/85 backdrop-blur-xl px-6 flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2.5 text-xs font-mono">
            <span className="text-slate-500 font-medium">Console</span>
            <span className="text-slate-700">/</span>
            <span className="text-white font-bold capitalize tracking-tight flex items-center gap-1.5 font-heading text-sm">
              {currentTab.replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.07] font-mono text-[11px]">
              <Database className={`w-3.5 h-3.5 ${isSupabaseConfigured ? 'text-emerald-400' : 'text-cyan-400'}`} />
              <span className={isSupabaseConfigured ? 'text-emerald-300' : 'text-slate-400'}>
                {isSupabaseConfigured ? 'PostgreSQL: Live (Supabase)' : 'Database: Local Sandbox'}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.07] text-slate-400 font-mono text-[11px]">
              <Radio className="w-3 h-3 text-cyan-400 animate-pulse" />
              <span>Bangalore Carrier Node (ap-south-1)</span>
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setViewMode('public')}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-slate-400 hover:text-cyan-300 hover:bg-white/[0.04] transition font-medium border border-transparent hover:border-white/[0.08]"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400" />
              <span>Marketing Site</span>
            </motion.button>
          </div>
        </header>

        {/* Content Body with Fluid Tab Switch Animation */}
        <main className="flex-1 p-6 sm:p-8 overflow-y-auto scrollbar-thin">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {currentTab === 'cockpit' && (
                <div className="max-w-5xl mx-auto space-y-6">
                  <header className="border-b border-white/[0.07] pb-4">
                    <div className="flex items-center gap-3">
                      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
                        Live Call Cockpit
                      </h1>
                      <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
                        Realtime Telemetry
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 max-w-xl">
                      Real-time voice telemetry, active neural audio streams & supervisor whisper/barge-in controls
                    </p>
                  </header>
                  <LiveCallMonitor />
                </div>
              )}
              {currentTab === 'agents' && <AgentStudio />}
              {currentTab === 'leads' && <LeadCenter />}
              {currentTab === 'campaigns' && <CampaignsManager />}
              {currentTab === 'integrations' && <IntegrationsHub />}
              {currentTab === 'history' && <CallLogs />}
              {currentTab === 'billing' && <BillingModal />}
              {currentTab === 'settings' && <SettingsCenter />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default App;
