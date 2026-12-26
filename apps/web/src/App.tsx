import { useEffect, useState } from 'react';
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
import { PerformanceCenter } from './components/PerformanceCenter';
import { InstantLeadsCenter } from './components/InstantLeadsCenter';
import { NumbersChannelsCenter } from './components/NumbersChannelsCenter';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { Globe, Building2, LogOut, Loader2, Plus, Search, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const WORKSPACE_COMMANDS = [
  { id: 'cockpit', label: 'Live Cockpit', group: 'Operations' },
  { id: 'agents', label: 'Agent Studio', group: 'Operations' },
  { id: 'knowledge', label: 'Knowledge Base', group: 'Operations' },
  { id: 'leads', label: 'Lead Center', group: 'Pipeline' },
  { id: 'performance', label: 'Performance', group: 'Pipeline' },
  { id: 'instant', label: 'Instant Leads', group: 'Pipeline' },
  { id: 'appointments', label: 'Appointments', group: 'Pipeline' },
  { id: 'campaigns', label: 'Bulk Campaigns', group: 'Pipeline' },
  { id: 'history', label: 'Call History', group: 'Pipeline' },
  { id: 'numbers', label: 'Numbers & Channels', group: 'Workspace' },
  { id: 'integrations', label: 'Integrations & MCP', group: 'Workspace' },
  { id: 'billing', label: 'Credits & Billing', group: 'Workspace' },
  { id: 'org', label: 'Organization', group: 'Workspace' },
  { id: 'settings', label: 'API Keys & Telecom', group: 'Workspace' },
];

function ConsoleApp() {
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [currentTab, setCurrentTab] = useState<string>('cockpit');
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && viewMode === 'dashboard') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, commandOpen]);

  const {
    user,
    loading,
    organizations,
    activeOrg,
    orgsLoading,
    isPasswordRecovery,
    clearPasswordRecovery,
    signOut,
    switchOrganization,
    createOrganization,
    acceptInvitation,
  } = useAuth();

  if (isPasswordRecovery) {
    return (
      <AuthPage
        initialMode="update_password"
        onRecoveryComplete={() => {
          clearPasswordRecovery();
          setViewMode('dashboard');
        }}
        onBackToMarketing={() => {
          clearPasswordRecovery();
          setViewMode('public');
        }}
      />
    );
  }

  if (viewMode === 'public') {
    return <MarketingLanding onOpenConsole={() => setViewMode('dashboard')} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] text-[#A1A1AA] flex items-center justify-center gap-2 font-mono-code text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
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
      <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex items-center justify-center p-4 font-sans bg-dot-grid">
        <div className="w-full max-w-md rounded-2xl bg-[#111113] border border-[#27272A] p-7 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#FAFAFA]">Create or Join Workspace</h2>
              <p className="text-xs text-[#A1A1AA] font-mono-code">Signed in as {user.email}</p>
            </div>
            <button
              onClick={() => signOut()}
              className="text-xs text-rose-400 hover:underline font-mono-code"
            >
              Sign out
            </button>
          </div>

          {onboardingError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono-code">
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
            className="space-y-3 text-xs font-mono-code"
          >
            <label className="text-[#FAFAFA] font-semibold block">New Organization Name</label>
            <input
              type="text"
              required
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. Horizon Residences Pvt Ltd"
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              className="tactile-btn w-full py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold inline-flex items-center justify-center gap-1.5 font-display"
            >
              <Plus className="w-4 h-4" />
              <span>Create Organization</span>
            </button>
          </form>

          <div className="border-t border-[#27272A] pt-4 space-y-2 text-xs font-mono-code">
            <label className="text-[#A1A1AA] block">Or paste an Invitation Token</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="Paste invite token..."
                className="flex-1 bg-[#09090B] border border-[#27272A] rounded-xl px-3 py-2 text-[#FAFAFA] focus:outline-none focus:border-zinc-500"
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
                className="tactile-btn px-4 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-[#FAFAFA] font-bold"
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
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex font-sans antialiased selection:bg-zinc-700 selection:text-[#FAFAFA]">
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

      <div className="flex-1 flex flex-col max-h-screen overflow-hidden bg-[#09090B]">
        {/* Top Breadcrumb, Quick Command Search (⌘K), Org Switcher & Auth Bar */}
        <header className="h-14 border-b border-[#27272A] bg-[#09090B]/95 backdrop-blur-xl px-6 flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-mono-code">
              <span className="text-[#71717A] font-medium">Console</span>
              <span className="text-[#3F3F46]">/</span>
              <span className="font-display text-[#FAFAFA] font-semibold capitalize tracking-tight text-sm">
                {WORKSPACE_COMMANDS.find((c) => c.id === currentTab)?.label || currentTab.replace('_', ' ')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => { setCommandQuery(''); setCommandOpen(true); }}
              className="tactile-btn hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#111113] border border-[#27272A] hover:border-zinc-600 text-[11px] font-mono-code text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              <Search className="w-3 h-3" />
              <span>Jump to...</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#09090B] border border-[#27272A] text-[10px] text-[#71717A]">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden lg:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111113] border border-[#27272A] font-mono-code text-[11px] text-[#A1A1AA] tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              0 on calls · 0.0/min
            </span>
            {activeOrg && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-[#111113] border border-[#27272A] font-mono-code text-[11px]">
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                <select
                  value={activeOrg.id}
                  onChange={(e) => switchOrganization(e.target.value)}
                  className="bg-transparent text-[#FAFAFA] font-semibold focus:outline-none cursor-pointer"
                >
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id} className="bg-[#111113] text-[#FAFAFA]">
                      {o.name} ({o.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={() => setViewMode('public')}
              className="tactile-btn hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#111113] transition font-medium border border-transparent hover:border-[#27272A]"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Site</span>
            </button>

            <button
              onClick={() => signOut()}
              className="tactile-btn flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[#A1A1AA] hover:text-rose-300 hover:bg-rose-500/10 transition font-mono-code text-[11px] border border-transparent hover:border-rose-500/20"
              title={`Signed in as ${user.email}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Keyed by activeOrg.id so switching organizations clears all stale component state immediately */}
        <main key={activeOrg?.id || 'no-org'} className="flex-1 p-6 sm:p-8 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {currentTab === 'cockpit' && <LiveCallMonitor />}
              {currentTab === 'agents' && <AgentStudio />}
              {currentTab === 'knowledge' && <KnowledgeBaseCenter />}
              {currentTab === 'leads' && <LeadCenter />}
              {currentTab === 'performance' && <PerformanceCenter />}
              {currentTab === 'instant' && <InstantLeadsCenter onOpenIntegrations={() => setCurrentTab('integrations')} />}
              {currentTab === 'appointments' && <AppointmentsCenter />}
              {currentTab === 'campaigns' && <CampaignsManager />}
              {currentTab === 'numbers' && <NumbersChannelsCenter />}
              {currentTab === 'integrations' && <IntegrationsHub />}
              {currentTab === 'history' && <CallLogs />}
              {currentTab === 'billing' && <BillingModal />}
              {currentTab === 'org' && <OrganizationCenter />}
              {currentTab === 'settings' && <SettingsCenter />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Workspace ⌘K Command Palette */}
      <AnimatePresence>
        {commandOpen && (
          <div
            onClick={() => setCommandOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-24 p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -8 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="w-full max-w-md rounded-2xl bg-[#111113] border border-[#27272A] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#27272A]">
                <Search className="w-4 h-4 text-[#71717A]" />
                <input
                  autoFocus
                  value={commandQuery}
                  onChange={(e) => setCommandQuery(e.target.value)}
                  placeholder="Jump to workspace section..."
                  className="flex-1 bg-transparent text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCommandOpen(false)}
                  className="text-[#71717A] hover:text-[#FAFAFA]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-2 max-h-72 overflow-y-auto space-y-1">
                {WORKSPACE_COMMANDS.filter((c) =>
                  c.label.toLowerCase().includes(commandQuery.trim().toLowerCase())
                ).map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      setCurrentTab(cmd.id);
                      setCommandOpen(false);
                    }}
                    className="tactile-btn w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-[#18181B] text-[#FAFAFA]"
                  >
                    <span className="font-medium">{cmd.label}</span>
                    <span className="font-mono-code text-[10px] text-[#71717A]">{cmd.group}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
