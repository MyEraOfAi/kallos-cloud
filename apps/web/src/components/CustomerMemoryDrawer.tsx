import React, { useEffect, useState } from 'react';
import { Brain, CheckCircle2, Edit3, ShieldAlert, ShieldCheck, Trash2, X, Clock, FileText } from 'lucide-react';
import { api } from '../lib/api';

interface CustomerMemoryDrawerProps {
  leadId?: string;
  phone?: string;
  displayName?: string;
  onClose: () => void;
}

export const CustomerMemoryDrawer: React.FC<CustomerMemoryDrawerProps> = ({
  leadId,
  phone,
  displayName,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const resolved = await api.resolveCustomerMemoryProfile({ leadId, phone, displayName });
      const data = await api.getCustomerMemoryProfile(resolved.customer.id);
      setProfile(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer memory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [leadId, phone, displayName]);

  const persistentConsent = profile?.consents?.find((c: any) => c.consent_type === 'persistent_memory');
  const isMemoryConsented = persistentConsent?.consent_status === 'granted' && profile?.customer?.memory_enabled === 1;

  const handleGrantConsent = async () => {
    if (!profile?.customer?.id) return;
    await api.setCustomerConsent(profile.customer.id, 'persistent_memory', 'granted', 'dashboard_ui');
    await loadProfile();
  };

  const handleWithdrawConsent = async () => {
    if (!profile?.customer?.id) return;
    await api.withdrawCustomerMemoryConsent(profile.customer.id, 'operator_privacy_withdrawal');
    await loadProfile();
  };

  const handleSaveEdit = async (memoryId: string) => {
    if (!editDraft.trim()) return;
    await api.correctCustomerMemory(memoryId, editDraft.trim());
    setEditingMemoryId(null);
    await loadProfile();
  };

  const handleDeleteMemory = async (memoryId: string) => {
    await api.deleteCustomerMemory(memoryId);
    await loadProfile();
  };

  const handleCompleteAction = async (actionId: string) => {
    await api.updateCustomerAction(actionId, 'completed');
    await loadProfile();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-[#090D18] border-l border-white/[0.08] h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
              <Brain className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white font-heading">Customer Memory & Intelligence</h3>
              <p className="text-xs text-slate-400 font-mono">
                {profile?.customer?.display_name || displayName || 'Caller'} • {profile?.customer?.primary_contact_reference || phone || 'No contact'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && <div className="text-xs font-mono text-slate-400 py-8 text-center">Loading organization-scoped caller memory...</div>}
        {error && <div className="text-xs font-mono text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">{error}</div>}

        {!loading && profile && (
          <>
            {/* Profile & Consent Header */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-[#06080F] border border-white/[0.06] space-y-1.5 text-xs font-mono">
                <div className="text-slate-400">Identity Status</div>
                <div className="flex items-center gap-2 text-white font-bold">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <span>{profile.customer.identity_status}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Interactions: {profile.customer.total_interactions} • Lang: {profile.customer.preferred_language}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#06080F] border border-white/[0.06] space-y-2 text-xs font-mono">
                <div className="text-slate-400">Persistent Memory Consent</div>
                <div className="flex items-center justify-between">
                  <span className={isMemoryConsented ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {isMemoryConsented ? 'GRANTED' : persistentConsent?.consent_status?.toUpperCase() || 'NOT GRANTED'}
                  </span>
                  {isMemoryConsented ? (
                    <button
                      onClick={handleWithdrawConsent}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px]"
                    >
                      Withdraw & Purge
                    </button>
                  ) : (
                    <button
                      onClick={handleGrantConsent}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px]"
                    >
                      Grant Consent
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Pending Follow-up Actions */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-heading flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Follow-Up Intelligence ({profile.actions?.length || 0})
              </h4>
              {profile.actions?.length === 0 ? (
                <div className="text-xs font-mono text-slate-500 bg-[#06080F] rounded-xl p-3 border border-white/[0.05]">
                  No pending or past follow-up commitments recorded.
                </div>
              ) : (
                <div className="space-y-2">
                  {profile.actions.map((act: any) => (
                    <div key={act.id} className="p-3 rounded-xl bg-[#06080F] border border-white/[0.06] flex items-center justify-between gap-3 text-xs font-mono">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[10px] mr-2">
                          {act.action_type}
                        </span>
                        <span className="text-slate-200">{act.action_description}</span>
                      </div>
                      {act.status !== 'completed' ? (
                        <button
                          onClick={() => handleCompleteAction(act.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-[11px] shrink-0"
                        >
                          Mark Done
                        </button>
                      ) : (
                        <span className="text-emerald-400 text-[11px] shrink-0 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Done
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Semantic Memory Records */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-heading flex items-center gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-cyan-400" />
                Verified Semantic Memories ({profile.memories?.length || 0})
              </h4>
              {profile.memories?.length === 0 ? (
                <div className="text-xs font-mono text-slate-500 bg-[#06080F] rounded-xl p-3 border border-white/[0.05]">
                  No semantic memories stored yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {profile.memories.map((mem: any) => (
                    <div key={mem.id} className="p-3.5 rounded-xl bg-[#06080F] border border-white/[0.06] space-y-2 text-xs font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[10px]">
                            {mem.memory_type}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] border ${
                            mem.evidence_status === 'explicit_statement' || mem.evidence_status === 'user_corrected'
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                          }`}>
                            {mem.evidence_status}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setExpandedEvidenceId(expandedEvidenceId === mem.id ? null : mem.id)}
                            className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-[10px]"
                          >
                            Evidence
                          </button>
                          <button
                            onClick={() => { setEditingMemoryId(mem.id); setEditDraft(mem.memory_content); }}
                            className="p-1 rounded hover:bg-white/[0.08] text-slate-400 hover:text-cyan-300"
                            title="Correct memory"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteMemory(mem.id)}
                            className="p-1 rounded hover:bg-rose-500/15 text-slate-400 hover:text-rose-400"
                            title="Delete memory"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {editingMemoryId === mem.id ? (
                        <div className="flex gap-2">
                          <input
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="flex-1 bg-[#090D18] border border-cyan-500/40 rounded-lg px-2.5 py-1.5 text-white text-xs"
                          />
                          <button onClick={() => handleSaveEdit(mem.id)} className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs">
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="text-slate-200">{mem.memory_content}</div>
                      )}

                      {expandedEvidenceId === mem.id && (
                        <div className="p-2.5 rounded-lg bg-[#090D18] border border-white/[0.05] text-[11px] text-slate-400">
                          Source Quote: "{mem.source_reference}" • Confidence: {Math.round(mem.confidence * 100)}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Episodic Conversation Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-heading flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                Conversation Timeline ({profile.summaries?.length || 0})
              </h4>
              {profile.summaries?.length === 0 ? (
                <div className="text-xs font-mono text-slate-500 bg-[#06080F] rounded-xl p-3 border border-white/[0.05]">
                  No completed call summaries yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {profile.summaries.map((s: any) => (
                    <div key={s.id} className="p-3 rounded-xl bg-[#06080F] border border-white/[0.06] text-xs font-mono space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Outcome: <strong className="text-slate-200">{s.call_outcome || 'completed'}</strong></span>
                        <span>{new Date(s.created_at).toLocaleString()}</span>
                      </div>
                      <div className="text-slate-200">{s.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
