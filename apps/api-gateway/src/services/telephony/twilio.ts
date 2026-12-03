import crypto from 'crypto';
import type {
  TelephonyProvider,
  TelephonyCredentials,
  InitiateCallRequest,
  InitiateCallResponse,
  NormalizedCallStatus,
  NormalizedWebhookEvent,
} from './types.js';

function normalizeTwilioStatus(raw?: string): NormalizedCallStatus {
  const s = (raw || '').toLowerCase().trim();
  if (s === 'queued') return 'queued';
  if (s === 'initiated') return 'initiating';
  if (s === 'ringing') return 'ringing';
  if (s === 'in-progress' || s === 'answered') return 'in_progress';
  if (s === 'completed') return 'completed';
  if (s === 'busy') return 'busy';
  if (s === 'no-answer') return 'no_answer';
  if (s === 'canceled' || s === 'cancelled') return 'cancelled';
  if (s === 'failed') return 'failed';
  return 'initiating';
}

export class TwilioProvider implements TelephonyProvider {
  readonly name = 'twilio' as const;
  private readonly baseUrlOverride?: string;

  constructor(baseUrlOverride?: string) {
    this.baseUrlOverride = baseUrlOverride;
  }

  private getBaseUrl(creds: TelephonyCredentials): string {
    if (this.baseUrlOverride) return this.baseUrlOverride.replace(/\/+$/, '');
    return `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}`;
  }

  private authHeader(creds: TelephonyCredentials): string {
    return 'Basic ' + Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
  }

  async validateCredentials(creds: TelephonyCredentials): Promise<{ valid: boolean; message: string }> {
    if (!creds.accountSid || !creds.authToken || !creds.callerId) {
      return { valid: false, message: 'Twilio Account SID, Auth Token, and Phone Number are required' };
    }
    try {
      const res = await fetch(`${this.getBaseUrl(creds)}.json`, {
        headers: { Authorization: this.authHeader(creds) },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        return { valid: true, message: 'Connected to Twilio Programmable Voice API' };
      }
      return { valid: false, message: `Twilio authentication failed (HTTP ${res.status})` };
    } catch (err: any) {
      return { valid: false, message: err?.message || 'Twilio API unreachable' };
    }
  }

  async getAccountStatus(creds: TelephonyCredentials) {
    const v = await this.validateCredentials(creds);
    return { active: v.valid, details: { message: v.message } };
  }

  async listPhoneNumbers(creds: TelephonyCredentials): Promise<string[]> {
    return creds.callerId ? [creds.callerId] : [];
  }

  async initiateCall(creds: TelephonyCredentials, req: InitiateCallRequest): Promise<InitiateCallResponse> {
    const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Connect><Stream url="${req.mediaStreamUrl}"><Parameter name="internalCallId" value="${req.internalCallId}" /></Stream></Connect></Response>`;
    const form = new URLSearchParams({
      To: req.toNumber,
      From: req.fromNumber || creds.callerId,
      Twiml: twiml,
      StatusCallback: req.statusCallbackUrl,
      StatusCallbackMethod: 'POST',
      Record: req.record !== false ? 'true' : 'false',
    });
    form.append('StatusCallbackEvent', 'initiated');
    form.append('StatusCallbackEvent', 'ringing');
    form.append('StatusCallbackEvent', 'answered');
    form.append('StatusCallbackEvent', 'completed');

    const res = await fetch(`${this.getBaseUrl(creds)}/Calls.json`, {
      method: 'POST',
      headers: {
        Authorization: this.authHeader(creds),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10000),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || `Twilio call initiation failed (HTTP ${res.status})`);
    }

    if (!data?.sid) {
      throw new Error('Twilio response missing Call sid');
    }

    return {
      providerCallId: String(data.sid),
      status: normalizeTwilioStatus(data.status || 'queued'),
      raw: data,
    };
  }

  async getCallStatus(creds: TelephonyCredentials, providerCallId: string) {
    const res = await fetch(`${this.getBaseUrl(creds)}/Calls/${encodeURIComponent(providerCallId)}.json`, {
      headers: { Authorization: this.authHeader(creds) },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      throw new Error(`Twilio status check failed (HTTP ${res.status})`);
    }
    const data: any = await res.json();
    return {
      status: normalizeTwilioStatus(data?.status),
      durationSeconds: data?.duration ? Number(data.duration) : undefined,
    };
  }

  async terminateCall(creds: TelephonyCredentials, providerCallId: string): Promise<{ terminated: boolean }> {
    const form = new URLSearchParams({ Status: 'completed' });
    const res = await fetch(`${this.getBaseUrl(creds)}/Calls/${encodeURIComponent(providerCallId)}.json`, {
      method: 'POST',
      headers: {
        Authorization: this.authHeader(creds),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(6000),
    });
    return { terminated: res.ok };
  }

  async getCallDetails(creds: TelephonyCredentials, providerCallId: string): Promise<Record<string, any>> {
    const res = await fetch(`${this.getBaseUrl(creds)}/Calls/${encodeURIComponent(providerCallId)}.json`, {
      headers: { Authorization: this.authHeader(creds) },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Twilio getCallDetails failed (HTTP ${res.status})`);
    return (await res.json()) as Record<string, any>;
  }

  verifyWebhook(
    creds: TelephonyCredentials,
    params: { headers: Record<string, string | string[] | undefined>; url: string; body: Record<string, any> }
  ): boolean {
    if (!creds.authToken) return false;
    const rawSig = params.headers['x-twilio-signature'];
    const sig = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    if (!sig) return false;

    const sortedKeys = Object.keys(params.body || {}).sort();
    let dataToSign = params.url;
    for (const k of sortedKeys) {
      dataToSign += k + String(params.body[k] ?? '');
    }

    const expected = crypto.createHmac('sha1', creds.authToken).update(dataToSign).digest('base64');
    const a = Buffer.from(sig.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  normalizeWebhookEvent(body: Record<string, any>): NormalizedWebhookEvent {
    const providerCallId = String(body.CallSid || '');
    const status = normalizeTwilioStatus(body.CallStatus);
    const duration = body.CallDuration ?? body.Duration;
    const cost = body.Price !== undefined ? Math.abs(Number(body.Price)) : undefined;

    return {
      eventKey: `twilio:${providerCallId}:${status}:${body.SequenceNumber ?? duration ?? ''}`,
      provider: 'twilio',
      providerCallId,
      status,
      durationSeconds: duration !== undefined ? Number(duration) : undefined,
      recordingUrl: body.RecordingUrl ? String(body.RecordingUrl) : undefined,
      failureReason: body.ErrorMessage || body.SipResponseCode || undefined,
      providerCost: Number.isFinite(cost) ? cost : undefined,
      currency: body.PriceUnit ? String(body.PriceUnit) : 'USD',
      raw: body,
    };
  }
}
