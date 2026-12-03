import React, { useState, useEffect } from 'react';
import { Building2, Users, UserPlus, ShieldCheck, Trash2, Check, Copy, AlertCircle, Plus } from 'lucide-react';
import { useAuth, OrgRole } from '../lib/AuthContext';
import { api } from '../lib/api';

export const OrganizationCenter: React.FC = () => {
  const { activeOrg, createOrganization, refreshOrganizations } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [orgName, setOrgName] = useState(activeOrg?.name || '');
  const [newOrgName, setNewOrgName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'OPERATOR' | 'VIEWER'>('OPERATOR');
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canManageOrg = activeOrg?.role === 'OWNER' || activeOrg?.role === 'ADMIN';

  const loadMembers = async () => {
    if (!activeOrg) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.listOrgMembers();
      setMembers(data.members || []);
      setInvitations(data.invitations || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load organization members');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setOrgName(activeOrg?.name || '');
    loadMembers();
  }, [activeOrg?.id]);

  const handleRenameOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setErrorMsg(null);
    try {
      await api.updateCurrentOrg(orgName.trim());
      await refreshOrganizations();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update organization');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setErrorMsg(null);
    setGeneratedToken(null);
    try {
      const res = await api.inviteOrgMember(inviteEmail.trim(), inviteRole);
      setGeneratedToken(res.invitation?.token || null);
      setInviteEmail('');
      await loadMembers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create invitation');
    }
  };

  const handleRoleChange = async (userId: string, role: OrgRole) => {
    setErrorMsg(null);
    try {
      await api.updateOrgMemberRole(userId, role);
      await loadMembers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update member role');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    setErrorMsg(null);
    try {
      await api.removeOrgMember(userId);
      await loadMembers();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove member');
    }
  };

  const handleCreateNewOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setErrorMsg(null);
    try {
      await createOrganization(newOrgName.trim());
      setNewOrgName('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create organization');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
              Organization & Team RBAC
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold">
              Role: {activeOrg?.role}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage tenant workspace settings, role-based access control, and secure single-use team invitations.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Current Organization Settings */}
        <form onSubmit={handleRenameOrg} className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-heading">
            <Building2 className="w-4 h-4 text-cyan-400" />
            <span>Active Workspace</span>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            <label className="text-slate-400">Organization Name</label>
            <input
              type="text"
              value={orgName}
              disabled={!canManageOrg}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50"
            />
          </div>
          {canManageOrg && (
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 transition"
            >
              Save Workspace Name
            </button>
          )}
        </form>

        {/* Create New Organization */}
        <form onSubmit={handleCreateNewOrg} className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-heading">
            <Plus className="w-4 h-4 text-teal-400" />
            <span>Create Additional Organization</span>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            <label className="text-slate-400">New Organization Name</label>
            <input
              type="text"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="e.g. Horizon Realty Hyderabad"
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={!newOrgName.trim()}
            className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white font-bold text-xs disabled:opacity-40 transition"
          >
            Create & Switch Workspace
          </button>
        </form>
      </div>

      {/* Invite Member */}
      {canManageOrg && (
        <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-heading">
            <UserPlus className="w-4 h-4 text-cyan-400" />
            <span>Invite Team Member</span>
          </div>
          <form onSubmit={handleInvite} className="flex flex-wrap gap-3 text-xs font-mono">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.in"
              className="flex-1 min-w-[220px] bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as any)}
              className="bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
            >
              {activeOrg?.role === 'OWNER' && <option value="ADMIN">ADMIN</option>}
              <option value="OPERATOR">OPERATOR</option>
              <option value="VIEWER">VIEWER</option>
            </select>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold text-xs font-heading"
            >
              Generate Invite Token
            </button>
          </form>

          {generatedToken && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center justify-between gap-2">
              <span className="truncate">Single-use Invite Token: <strong>{generatedToken}</strong></span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(generatedToken);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 inline-flex items-center gap-1 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Members List */}
      <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden">
        <div className="p-4 bg-[#06080F] border-b border-white/[0.07] flex items-center justify-between text-xs font-mono text-slate-400">
          <span className="flex items-center gap-2 font-bold text-white">
            <Users className="w-4 h-4 text-cyan-400" />
            Workspace Members ({members.length})
          </span>
          <span className="flex items-center gap-1 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" /> RBAC Enforced
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs font-mono text-slate-400">Loading members...</div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {members.map((m) => (
              <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <div>
                  <div className="font-bold text-white">{m.email || m.user_id}</div>
                  <div className="text-[10px] text-slate-500">User ID: {m.user_id}</div>
                </div>
                <div className="flex items-center gap-2">
                  {canManageOrg ? (
                    <select
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.user_id, e.target.value as OrgRole)}
                      className="bg-[#06080F] border border-white/[0.1] rounded-lg px-2.5 py-1 text-xs text-cyan-300"
                    >
                      {activeOrg?.role === 'OWNER' && <option value="OWNER">OWNER</option>}
                      <option value="ADMIN">ADMIN</option>
                      <option value="OPERATOR">OPERATOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] text-cyan-300">{m.role}</span>
                  )}

                  {canManageOrg && (
                    <button
                      onClick={() => handleRemoveMember(m.user_id)}
                      className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20"
                      title="Remove Member"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {invitations.length > 0 && (
          <div className="p-4 bg-[#06080F]/60 border-t border-white/[0.06] text-[11px] font-mono text-slate-400">
            Pending / Recent Invitations: {invitations.length}
          </div>
        )}
      </div>
    </div>
  );
};
