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
import { OrganizationCenter } from './components/OrganizationCenter';
import { KnowledgeBaseCenter } from './components/KnowledgeBaseCenter';
import { AppointmentsCenter } from './components/AppointmentsCenter';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { Globe, Building2, LogOut, Loader2, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

function ConsoleApp() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [currentTab, setCurrentTab] = useState<string>('cockpit');
  const [newOrgName, setNewOrgName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const {
    user,
    loading,
    organizations,
    activeOrg,
    orgsLoading,
    signOut,
    switchOrganization,
    createOrganization,
    acceptInvitation,
  } = useAuth();

  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06080F] text-slate-300 flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
        <span>Verifying authenticated session...</span>
      </div>
    );
  }

  // ProtectedRoute: require Supabase authentication before entering dashboard
  if (!user) {
    return <AuthPage onBackToMarketing={() => setViewMode('public')} />;
  }

  // Organization Onboarding if user has 0 memberships
  if (!orgsLoading && !activeOrg) {
    return (
      <div className="min-h-screen bg-[#06080F] text-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md rounded-3xl bg-[#090D18] border border-white/[0.08] p-7 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-white font-heading">Create or Join Workspace</h2>
              <p className="text-xs text-slate-400 font-mono">Signed in as {user.email}</p>
            </div>
            <button
              onClick={() => signOut()}
              className="text-xs text-rose-400 hover:underline font-mono"
            >
              Sign out
            </button>
          </div>

          {onboardingError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono">
              {onboardingError}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newOrgName.trim()) return;
              setOnboardingError(null);
              try {
                await createOrganization(newOrgName.trim());
              } catch (err: any) {
                setOnboardingError(err?.message || 'Failed to create workspace');
              }
            }}
            className="space-y-3 text-xs font-mono"
          >
            <label className="text-slate-300 font-semibold block">New Organization Name</label>
            <input
              type="text"
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. Horizon Residences Pvt Ltd"
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 font-heading"
            >
              <Plus className="w-4 h-4" />
              <span>Create Organization</span>
            </button>
          </form>

          <div className="border-t border-white/[0.07] pt-4 space-y-2 text-xs font-mono">
            <label className="text-slate-400 block">Or paste an Invitation Token</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="Paste invite token..."
                className="flex-1 bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!inviteToken.trim()) return;
                  setOnboardingError(null);
                  try {
                    await acceptInvitation(inviteToken.trim());
                  } catch (err: any) {
                    setOnboardingError(err?.message || 'Invalid invitation token');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white font-bold"
              >
                Join
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 flex font-sans antialiased selection:bg-cyan-500/25 selection:text-cyan-200">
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

      <div className="flex-1 flex flex-col max-h-screen overflow-hidden bg-gradient-to-br from-[#06080F] via-[#090D18] to-[#070A14]">
        {/* Top Breadcrumb, Org Switcher & Auth Bar */}
        <header className="h-14 border-b border-white/[0.06] bg-[#070A14]/85 backdrop-blur-xl px-6 flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2.5 text-xs font-mono">
            <span className="text-slate-500 font-medium">Console</span>
            <span className="text-slate-700">/</span>
            <span className="text-white font-bold capitalize tracking-tight flex items-center gap-1.5 font-heading text-sm">
              {currentTab.replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {activeOrg && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-white/[0.04] border border-white/[0.08] font-mono text-[11px]">
                <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                <select
                  value={activeOrg.id}
                  onChange={(e) => switchOrganization(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id} className="bg-[#090D18] text-white">
                      {o.name} ({o.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={() => setViewMode('public')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-slate-400 hover:text-cyan-300 hover:bg-white/[0.04] transition font-medium border border-transparent hover:border-white/[0.08]"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Site</span>
            </button>

            <button
              onClick={() => signOut()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition font-mono text-[11px] border border-transparent hover:border-rose-500/20"
              title={`Signed in as ${user.email}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Keyed by activeOrg.id so switching organizations clears all stale component state immediately */}
        <main key={activeOrg?.id || 'no-org'} className="flex-1 p-6 sm:p-8 overflow-y-auto scrollbar-thin">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {currentTab === 'cockpit' && <LiveCallMonitor />}
              {currentTab === 'agents' && <AgentStudio />}
              {currentTab === 'knowledge' && <KnowledgeBaseCenter />}
              {currentTab === 'leads' && <LeadCenter />}
              {currentTab === 'appointments' && <AppointmentsCenter />}
              {currentTab === 'campaigns' && <CampaignsManager />}
              {currentTab === 'integrations' && <IntegrationsHub />}
              {currentTab === 'history' && <CallLogs />}
              {currentTab === 'billing' && <BillingModal />}
              {currentTab === 'org' && <OrganizationCenter />}
              {currentTab === 'settings' && <SettingsCenter />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ConsoleApp />
    </AuthProvider>
  );
}
