import { getVoiceAgents, upsertVoiceAgent, getLeads as sbGetLeads, insertLead as sbInsertLead, getCallSessions as sbGetCallSessions } from './supabase';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:3001';
const WS_BASE_URL = (import.meta as any).env?.VITE_WS_URL || 'ws://localhost:3001';

let authToken = '';
let activeOrgId = '';

export function setApiAuthContext(token: string, orgId: string) {
  authToken = token || '';
  activeOrgId = orgId || '';
}

function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  if (activeOrgId) headers['x-organization-id'] = activeOrgId;
  return headers;
}

function apiFetch(url: string, init: RequestInit = {}) {
  const existingHeaders = (init.headers as Record<string, string>) || {};
  return fetch(url, {
    ...init,
    headers: getAuthHeaders(existingHeaders),
  });
}

// Unified Full-Stack API Client (Authenticated & Tenant-Scoped)
export const api = {
  // 0. Organizations & RBAC
  async listOrganizations() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load organizations');
    return data.organizations || [];
  },

  async createOrganization(name: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to create organization');
    return data;
  },

  async updateCurrentOrg(name: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/current`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update organization');
    return data;
  },

  async listOrgMembers() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/current/members`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load members');
    return data;
  },

  async inviteOrgMember(email: string, role: 'ADMIN' | 'OPERATOR' | 'VIEWER') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/current/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to invite member');
    return data;
  },

  async acceptOrganizationInvitation(token: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to accept invitation');
    return data;
  },

  async updateOrgMemberRole(userId: string, role: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/current/members/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update member role');
    return data;
  },

  async removeOrgMember(userId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/orgs/current/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to remove member');
    return data;
  },

  // 1. Health Check
  async getHealth() {
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'offline', mode: 'browser-local' };
  },

  // 2. Agents
  async getAgents() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/agents`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.agents)) return data.agents;
      }
    } catch {}
    const sbAgents = await getVoiceAgents();
    return sbAgents || [];
  },

  async saveAgent(agent: any) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agent),
      });
      if (res.ok) {
        const data = await res.json();
        return data.agent;
      }
    } catch {}
    return await upsertVoiceAgent(agent);
  },

  // 3. Leads (Tenant-Scoped)
  async getLeads(status?: string) {
    try {
      const url = status && status !== 'all'
        ? `${API_BASE_URL}/api/v1/leads?status=${encodeURIComponent(status)}`
        : `${API_BASE_URL}/api/v1/leads`;
      const res = await apiFetch(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.leads)) return data.leads;
      }
    } catch {}
    const sb = await sbGetLeads();
    return sb || [];
  },

  async ingestLead(lead: { name: string; phone: string; property?: string; budget?: string; source?: string }) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead),
      });
      if (res.ok) {
        const data = await res.json();
        return data.lead;
      }
    } catch {}
    return await sbInsertLead(lead);
  },

  async uploadLeadBatch(items: any[]) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/leads/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'error', inserted: 0 };
  },

  async deleteLead(id: string) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/leads/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'deleted', id };
  },

  async clearAllLeads() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/leads`, { method: 'DELETE' });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'cleared' };
  },

  // 4. Calls
  async triggerCall(payload: { leadId?: string; leadName?: string; agentId?: string; toNumber: string }) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/calls/trigger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return await res.json();
    } catch {}
    return {
      status: 'call_dispatched',
      sessionId: `CALL_${Date.now()}`,
      destination: payload.toNumber,
    };
  },

  async endCall(sessionId: string, details: {
    durationSeconds: number;
    fullTranscript: any[];
    outcome: string;
    sentimentScore: number;
    recordingUrl?: string;
  }) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/calls/${encodeURIComponent(sessionId)}/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'finalized' };
  },

  async getCalls() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/calls`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.calls)) return data.calls;
      }
    } catch {}
    const sbCalls = await sbGetCallSessions();
    return sbCalls || [];
  },

  async getCallAnalytics() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/calls/analytics`);
      if (res.ok) return await res.json();
    } catch {}
    return {
      kpis: {
        totalCalls: 0,
        connectRatePct: 0,
        avgSpeedToLeadSec: 0,
        bookedAppointments: 0,
        avgCallDurationSec: 0,
        totalCallingMinutes: 0,
        totalSpendInr: 0,
        estimatedHumanSalarySavedInr: 0,
      },
    };
  },

  // 5. Billing & Wallet
  async getWallet() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/wallet`);
      if (res.ok) return await res.json();
    } catch {}
    return { balanceInr: 0.0, minutesAvailable: { standardVoice: 0, regionalVoice: 0 } };
  },

  async createRazorpayOrder(amount: number, packId: string) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, packId }),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { orderId: `order_${Date.now()}`, amount, packId };
  },

  async verifyPayment(orderId: string, paymentId: string, amount: number) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/razorpay/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, amount }),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'verified', newBalanceInr: amount };
  },

  async getTransactions() {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/transactions`);
      if (res.ok) {
        const data = await res.json();
        return data.transactions;
      }
    } catch {}
    return [];
  },

  // 6. WhatsApp VIP Pass Dispatch
  async dispatchWhatsApp(payload: { leadPhone: string; passType: string; visitDate: string; property?: string }) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/whatsapp/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return await res.json();
    } catch {}
    return { status: 'sent', recipient: payload.leadPhone };
  },

  // 7. Settings & Provider API Keys
  async getSettings() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/settings`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load settings');
    return data;
  },

  async saveSettings(settings: any) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to save settings');
    return data;
  },

  async testProvider(provider: string, key?: string, secret?: string) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/settings/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, key, secret }),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'API gateway unreachable' };
    }
  },

  // 7b. Bulk Campaigns
  async getCampaigns(status?: string) {
    const url = status && status !== 'all'
      ? `${API_BASE_URL}/api/v1/campaigns?status=${encodeURIComponent(status)}`
      : `${API_BASE_URL}/api/v1/campaigns`;
    const res = await apiFetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to fetch campaigns');
    return data.campaigns || [];
  },

  async createCampaign(payload: {
    name: string;
    agent: string;
    status?: 'running' | 'paused' | 'completed' | 'scheduled';
    totalLeads?: number;
    concurrency?: number;
    traiCompliant?: boolean;
    dncScrubbing?: boolean;
  }) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to create campaign');
    return data.campaign;
  },

  async updateCampaign(id: string, updates: Record<string, any>) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/campaigns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update campaign');
    return data.campaign;
  },

  async deleteCampaign(id: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/campaigns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to delete campaign');
    return data;
  },

  // 7c. Real PSTN Telephony & DNC Compliance
  async getTelephonyProviders() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/telephony/providers`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to fetch telephony providers');
    return data.providers || [];
  },

  async initiateTelephonyCall(payload: {
    leadId: string;
    agentId: string;
    campaignId?: string;
    provider?: 'exotel' | 'twilio';
    idempotencyKey?: string;
  }) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/telephony/calls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to initiate PSTN call');
    return data;
  },

  async addDncSuppression(phone: string, reason = 'opt_out') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/telephony/dnc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to add DNC suppression');
    return data;
  },

  async enqueueCampaign(campaignId: string, leadIds: string[]) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/campaigns/${encodeURIComponent(campaignId)}/enqueue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leadIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to enqueue campaign leads');
    return data;
  },

  async cancelCampaign(campaignId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/campaigns/${encodeURIComponent(campaignId)}/cancel`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to cancel campaign');
    return data;
  },

  // 7d. Knowledge Base & Hybrid RAG
  async listKnowledgeBases() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load knowledge bases');
    return data.knowledgeBases || [];
  },

  async createKnowledgeBase(name: string, description = '') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to create knowledge base');
    return data.knowledgeBase;
  },

  async deleteKnowledgeBase(id: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to delete knowledge base');
    return data;
  },

  async listKnowledgeSources(kbId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load sources');
    return data.sources || [];
  },

  async listKnowledgeJobs(kbId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/jobs`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load jobs');
    return data.jobs || [];
  },

  async uploadKnowledgeFile(kbId: string, payload: { filename: string; mimeType?: string; contentBase64: string }) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to upload document');
    return data;
  },

  async importKnowledgeUrl(kbId: string, url: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to import URL');
    return data;
  },

  async addKnowledgeText(kbId: string, name: string, content: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, content, sourceType: 'text' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to add text');
    return data;
  },

  async reprocessKnowledgeSource(kbId: string, sourceId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources/${encodeURIComponent(sourceId)}/reprocess`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to reprocess source');
    return data;
  },

  async deleteKnowledgeSource(kbId: string, sourceId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/sources/${encodeURIComponent(sourceId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to delete source');
    return data;
  },

  async searchKnowledgeBase(kbId: string, query: string, topK = 4) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/knowledge-bases/${encodeURIComponent(kbId)}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, topK }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Search failed');
    return data;
  },

  async getAgentKnowledgeBases(agentId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/agents/${encodeURIComponent(agentId)}/knowledge-bases`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load agent knowledge bases');
    return data.knowledgeBases || [];
  },

  async attachAgentKnowledgeBase(agentId: string, knowledgeBaseId: string, groundingMode: 'strict' | 'balanced' = 'strict') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/agents/${encodeURIComponent(agentId)}/knowledge-bases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ knowledgeBaseId, groundingMode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to attach knowledge base');
    return data.knowledgeBases || [];
  },

  async detachAgentKnowledgeBase(agentId: string, kbId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/agents/${encodeURIComponent(agentId)}/knowledge-bases/${encodeURIComponent(kbId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to detach knowledge base');
    return data;
  },

  // 8. Dynamic Voice & Conversational Intelligence
  async getVoiceHealth() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/voice/health`);
      return await res.json();
    } catch {
      return { status: 'unavailable', voiceEngineAvailable: false };
    }
  },

  async synthesizeSpeech(
    payload: { text: string; language?: string; provider?: string; speed?: number },
    signal?: AbortSignal
  ) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/voice/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) {
      let msg = 'Voice synthesis failed';
      try {
        const err = await res.json();
        if (err?.error) msg = err.error;
      } catch {}
      throw new Error(msg);
    }
    const blob = await res.blob();
    return {
      blob,
      provider: res.headers.get('x-tts-provider') || undefined,
      language: res.headers.get('x-tts-language') || undefined,
      fallbackUsed: res.headers.get('x-tts-fallback-used') === 'true',
      latencyMs: res.headers.get('x-tts-latency-ms') ? Number(res.headers.get('x-tts-latency-ms')) : undefined,
    };
  },

  async getVoiceResponse(message: string, agent: any, history: any[], callerContext?: { customerId?: string; callerPhone?: string; leadId?: string }) {
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/v1/voice/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, agent, history, ...(callerContext || {}) }),
      });
      if (res.ok) return await res.json();
    } catch {}
    return null;
  },

  // 8b. Customer Memory & Conversation Intelligence
  async resolveCustomerMemoryProfile(input: { leadId?: string; phone?: string; displayName?: string; persistentMemoryConsent?: boolean }) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/customers/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to resolve customer profile');
    return data;
  },

  async getCustomerMemoryProfile(customerId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/customers/${encodeURIComponent(customerId)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load customer memory');
    return data;
  },

  async setCustomerConsent(customerId: string, consentType: string, status: 'granted' | 'denied' | 'withdrawn', source = 'dashboard_ui') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/customers/${encodeURIComponent(customerId)}/consents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentType, status, source }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update consent');
    return data;
  },

  async withdrawCustomerMemoryConsent(customerId: string, reason = 'dashboard_withdrawal') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/customers/${encodeURIComponent(customerId)}/consents/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to withdraw consent');
    return data;
  },

  async correctCustomerMemory(memoryId: string, content: string, reason = 'operator_correction') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/memories/${encodeURIComponent(memoryId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, evidenceStatus: 'user_corrected', reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update memory');
    return data;
  },

  async deleteCustomerMemory(memoryId: string, reason = 'operator_deletion') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/memories/${encodeURIComponent(memoryId)}?reason=${encodeURIComponent(reason)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to delete memory');
    return data;
  },

  async updateCustomerAction(actionId: string, status: 'pending' | 'in_progress' | 'completed' | 'cancelled') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/memory/actions/${encodeURIComponent(actionId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update action');
    return data;
  },

  // 8c. Calendar Scheduling & Appointments (Batch 7)
  async listCalendarConnections() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/connections`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load calendar connections');
    return data.connections || [];
  },

  async startCalendarOAuth(provider: 'google' | 'calcom', enableBookingWrite = true) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/oauth/${provider}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enableBookingWrite }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Failed to start ${provider} OAuth`);
    return data;
  },

  async disconnectCalendarConnection(connectionId: string) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/connections/${encodeURIComponent(connectionId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to disconnect calendar');
    return data;
  },

  async getSchedulingPolicy() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/policy`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load scheduling policy');
    return data.policy;
  },

  async updateSchedulingPolicy(policy: Record<string, any>) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/policy`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policy),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update scheduling policy');
    return data.policy;
  },

  async checkSchedulingAvailability(params: { startDate: string; endDate: string; timezone?: string; durationMinutes?: number; connectionId?: string }) {
    const qs = new URLSearchParams({
      startDate: params.startDate,
      endDate: params.endDate,
      ...(params.timezone ? { timezone: params.timezone } : {}),
      ...(params.durationMinutes ? { durationMinutes: String(params.durationMinutes) } : {}),
      ...(params.connectionId ? { connectionId: params.connectionId } : {}),
    });
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/availability?${qs.toString()}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load availability');
    return data;
  },

  async listAppointments() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/appointments`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load appointments');
    return data.appointments || [];
  },

  async bookAppointment(payload: Record<string, any>) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to book appointment');
    return data;
  },

  async cancelAppointment(appointmentId: string, reason = 'cancelled_by_operator') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/appointments/${encodeURIComponent(appointmentId)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to cancel appointment');
    return data;
  },

  async updateAppointmentStatus(appointmentId: string, status: 'completed' | 'no_show') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/scheduling/appointments/${encodeURIComponent(appointmentId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to update status');
    return data;
  },

  // 8d. SaaS Subscriptions, Plans, Usage & Invoices (Batch 8)
  async getBillingPlans() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/plans`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load plans');
    return data.plans || [];
  },

  async getBillingSubscription() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/subscription`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load subscription');
    return data;
  },

  async getBillingInvoices() {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/invoices`);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to load invoices');
    return data;
  },

  async initiatePlanCheckout(planCode: string, mode: 'subscription' | 'order' = 'subscription') {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/checkout/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planCode, mode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to initiate checkout');
    return data;
  },

  async cancelBillingSubscription(cancelAtPeriodEnd = true) {
    const res = await apiFetch(`${API_BASE_URL}/api/v1/billing/subscription/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cancelAtPeriodEnd }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to cancel subscription');
    return data;
  },

  // 9. Authenticated WebSocket Telemetry Stream Connection
  connectTelemetry(onEvent: (event: any) => void): () => void {
    if (!authToken || !activeOrgId) return () => {};
    try {
      const ws = new WebSocket(
        `${WS_BASE_URL}/ws/telemetry?token=${encodeURIComponent(authToken)}&orgId=${encodeURIComponent(activeOrgId)}`
      );
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          onEvent(data);
        } catch {}
      };
      return () => {
        try { ws.close(); } catch {}
      };
    } catch {
      return () => {};
    }
  },
};
