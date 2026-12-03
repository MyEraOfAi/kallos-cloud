import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import { db, getAgentById, getCampaignById, getOrgWallet } from './db.js';
import { TelephonyRegistry, defaultTelephonyRegistry } from './telephony/registry.js';
import type { TelephonyProviderName } from './telephony/types.js';
import {
  isPhoneSuppressed,
  isWithinCallingHoursIST,
  createTelephonyCallRecord,
  markCallInitiated,
  markCallFailed,
} from './callLifecycle.js';

export function enqueueCampaignLeads(
  orgId: string,
  campaignId: string,
  leadIds: string[],
  agentId: string | null,
  targetDb: DatabaseSync = db
): { enqueued: number; suppressed: number } {
  let enqueued = 0;
  let suppressed = 0;

  targetDb.exec('BEGIN IMMEDIATE');
  try {
    for (const leadId of leadIds) {
      const lead = targetDb
        .prepare('SELECT id, phone_number FROM leads WHERE id = ? AND organization_id = ?')
        .get(leadId, orgId) as { id: string; phone_number: string } | undefined;
      if (!lead) continue;

      const isDnc = isPhoneSuppressed(orgId, lead.phone_number, targetDb);
      const status = isDnc ? 'suppressed' : 'queued';
      const res = targetDb
        .prepare(
          `INSERT OR IGNORE INTO campaign_jobs (id, organization_id, campaign_id, lead_id, agent_id, status)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(`job_${crypto.randomUUID()}`, orgId, campaignId, lead.id, agentId, status);

      if (Number(res.changes) > 0) {
        if (isDnc) suppressed += 1;
        else enqueued += 1;
      }
    }
    targetDb.exec('COMMIT');
  } catch (err) {
    targetDb.exec('ROLLBACK');
    throw err;
  }

  return { enqueued, suppressed };
}

export function cancelCampaignJobs(orgId: string, campaignId: string, targetDb: DatabaseSync = db): number {
  const res = targetDb
    .prepare(
      `UPDATE campaign_jobs
       SET status = 'cancelled', updated_at = datetime('now')
       WHERE organization_id = ? AND campaign_id = ? AND status IN ('queued', 'processing')`
    )
    .run(orgId, campaignId);
  targetDb
    .prepare("UPDATE campaigns SET status = 'paused', updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
    .run(campaignId, orgId);
  return Number(res.changes);
}

export async function processCampaignTick(
  orgId: string,
  campaignId: string,
  options: {
    targetDb?: DatabaseSync;
    registry?: TelephonyRegistry;
    provider?: TelephonyProviderName;
    publicBaseUrl?: string;
    enforceCallingHours?: boolean;
  } = {}
): Promise<{ processed: number; failed: number; suppressed: number; skippedReason?: string }> {
  const targetDb = options.targetDb || db;
  const registry = options.registry || defaultTelephonyRegistry;

  const campaign = getCampaignById(orgId, campaignId, targetDb);
  if (!campaign) return { processed: 0, failed: 0, suppressed: 0, skippedReason: 'campaign_not_found' };
  if (campaign.status !== 'running') {
    return { processed: 0, failed: 0, suppressed: 0, skippedReason: `campaign_${campaign.status}` };
  }

  const enforceHours = options.enforceCallingHours ?? process.env.ENFORCE_TRAI_HOURS === 'true';
  if (!isWithinCallingHoursIST(new Date(), enforceHours)) {
    return { processed: 0, failed: 0, suppressed: 0, skippedReason: 'outside_calling_hours' };
  }

  const wallet = getOrgWallet(orgId, targetDb);
  if (wallet.balance_inr <= 0) {
    return { processed: 0, failed: 0, suppressed: 0, skippedReason: 'insufficient_balance' };
  }

  const creds = registry.getOrgCredentials(orgId, options.provider, targetDb);
  if (!creds.accountSid || !creds.authToken || !creds.callerId) {
    return { processed: 0, failed: 0, suppressed: 0, skippedReason: 'provider_not_configured' };
  }

  const jobs = targetDb
    .prepare(
      `SELECT j.*, l.phone_number, l.first_name
       FROM campaign_jobs j
       INNER JOIN leads l ON l.id = j.lead_id AND l.organization_id = j.organization_id
       WHERE j.organization_id = ? AND j.campaign_id = ?
         AND j.status = 'queued' AND j.attempts < j.max_attempts
       ORDER BY j.created_at ASC
       LIMIT ?`
    )
    .all(orgId, campaignId, Math.max(1, campaign.concurrency)) as any[];

  let processed = 0;
  let failed = 0;
  let suppressed = 0;

  const baseUrl = (options.publicBaseUrl || process.env.PUBLIC_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
  const wsBase = baseUrl.replace(/^http/, 'ws');
  const adapter = registry.getProvider(creds.provider);

  for (const job of jobs) {
    // Re-check campaign status in case cancelled mid-tick
    const freshCamp = getCampaignById(orgId, campaignId, targetDb);
    if (!freshCamp || freshCamp.status !== 'running') break;

    if (isPhoneSuppressed(orgId, job.phone_number, targetDb)) {
      targetDb
        .prepare("UPDATE campaign_jobs SET status = 'suppressed', updated_at = datetime('now') WHERE id = ?")
        .run(job.id);
      suppressed += 1;
      continue;
    }

    const agentId = job.agent_id || campaign.agent_id;
    const agent = agentId ? getAgentById(orgId, agentId, targetDb) : null;
    if (!agent) {
      targetDb
        .prepare("UPDATE campaign_jobs SET status = 'failed', last_error = 'No valid agent assigned', updated_at = datetime('now') WHERE id = ?")
        .run(job.id);
      failed += 1;
      continue;
    }

    const attemptNum = job.attempts + 1;
    targetDb
      .prepare("UPDATE campaign_jobs SET status = 'processing', attempts = ?, updated_at = datetime('now') WHERE id = ?")
      .run(attemptNum, job.id);

    const { call, deduplicated } = createTelephonyCallRecord(
      orgId,
      {
        leadId: job.lead_id,
        leadName: job.first_name || 'Prospect',
        agentId: agentId!,
        campaignId,
        provider: creds.provider,
        toNumber: job.phone_number,
        fromNumber: creds.callerId,
        idempotencyKey: `job:${job.id}:attempt:${attemptNum}`,
      },
      targetDb
    );

    if (deduplicated) {
      processed += 1;
      continue;
    }

    try {
      const initiated = await adapter.initiateCall(creds, {
        internalCallId: (call as any).id,
        toNumber: job.phone_number,
        fromNumber: creds.callerId,
        statusCallbackUrl: `${baseUrl}/api/v1/webhooks/${creds.provider}`,
        mediaStreamUrl: `${wsBase}/ws/telephony/media/${creds.provider}`,
        record: true,
      });

      markCallInitiated(orgId, (call as any).id, initiated.providerCallId, initiated.status, initiated.raw || {}, targetDb);
      targetDb
        .prepare("UPDATE campaign_jobs SET status = 'completed', updated_at = datetime('now') WHERE id = ?")
        .run(job.id);
      targetDb
        .prepare("UPDATE campaigns SET completed_leads = completed_leads + 1, updated_at = datetime('now') WHERE id = ?")
        .run(campaignId);
      processed += 1;
    } catch (err: any) {
      markCallFailed(orgId, (call as any).id, err?.message || 'Provider error', targetDb);
      const nextStatus = attemptNum >= job.max_attempts ? 'failed' : 'queued';
      targetDb
        .prepare("UPDATE campaign_jobs SET status = ?, last_error = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextStatus, err?.message || 'Provider error', job.id);
      failed += 1;
    }
  }

  // Mark campaign completed if no queued/processing jobs remain
  const remaining = targetDb
    .prepare(
      "SELECT count(*) as cnt FROM campaign_jobs WHERE organization_id = ? AND campaign_id = ? AND status IN ('queued', 'processing')"
    )
    .get(orgId, campaignId) as { cnt: number };
  if (remaining.cnt === 0 && jobs.length > 0) {
    targetDb
      .prepare("UPDATE campaigns SET status = 'completed', updated_at = datetime('now') WHERE id = ? AND organization_id = ?")
      .run(campaignId, orgId);
  }

  return { processed, failed, suppressed };
}
