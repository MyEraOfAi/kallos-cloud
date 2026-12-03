import crypto from 'crypto';
import type {
  TelephonyProvider,
  TelephonyCredentials,
  InitiateCallRequest,
  InitiateCallResponse,
  NormalizedCallStatus,
  NormalizedWebhookEvent,
} from './types.js';

function normalizeExotelStatus(raw?: string): NormalizedCallStatus {
  const s = (raw || '').toLowerCase().trim();
  if (s === 'queued') return 'queued';
  if (s === 'ringing') return 'ringing';
  if (s === 'in-progress' || s === 'answered') return 'in_progress';
  if (s === 'completed') return 'completed';
  if (s === 'busy') return 'busy';
  if (s === 'no-answer' || s === 'no_answer') return 'no_answer';
  if (s === 'canceled' || s === 'cancelled') return 'cancelled';
  if (s === 'failed') return 'failed';
  return 'initiating';
}

export class ExotelProvider implements TelephonyProvider {
  readonly name = 'exotel' as const;
  private readonly baseUrlOverride?: string;

  constructor(baseUrlOverride?: string) {
    this.baseUrlOverride = baseUrlOverride;
  }

  private getBaseUrl(creds: TelephonyCredentials): string {
    if (this.baseUrlOverride) return this.baseUrlOverride.replace(/\/+$/, '');
    const subdomain = creds.subdomain || 'api.exotel.com';
    return `https://${subdomain}/v1/Accounts/${encodeURIComponent(creds.accountSid)}`;
  }

  private authHeader(creds: TelephonyCredentials): string {
    return 'Basic ' + Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
  }

  async validateCredentials(creds: TelephonyCredentials): Promise<{ valid: boolean; message: string }> {
    if (!creds.accountSid || !creds.authToken || !creds.callerId) {
      return { valid: false, message: 'Exotel SID, Token, and CallerId are required' };
    }
    try {
      const res = await fetch(`${this.getBaseUrl(creds)}/Calls.json?PageSize=1`, {
        headers: { Authorization: this.authHeader(creds) },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        return { valid: true, message: 'Connected to Exotel India Telephony API' };
      }
      return { valid: false, message: `Exotel authentication failed (HTTP ${res.status})` };
    } catch (err: any) {
      return { valid: false, message: err?.message || 'Exotel API unreachable' };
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
    const form = new URLSearchParams({
      From: req.fromNumber || creds.callerId,
      To: req.toNumber,
      CallerId: creds.callerId,
      Url: req.mediaStreamUrl,
      StatusCallback: req.statusCallbackUrl,
      'StatusCallbackEvents[0]': 'terminal',
      Record: req.record !== false ? 'true' : 'false',
      CustomField: req.internalCallId,
    });

    const res = await fetch(`${this.getBaseUrl(creds)}/Calls/connect.json`, {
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
      throw new Error(data?.RestException?.Message || `Exotel call initiation failed (HTTP ${res.status})`);
    }

    const callObj = data?.Call || data;
    const providerCallId = callObj?.Sid || callObj?.CallSid;
    if (!providerCallId) {
      throw new Error('Exotel response missing Call Sid');
    }

    return {
      providerCallId: String(providerCallId),
      status: normalizeExotelStatus(callObj?.Status || 'queued'),
      raw: data,
    };
  }

  async getCallStatus(creds: TelephonyCredentials, providerCallId: string) {
    const res = await fetch(`${this.getBaseUrl(creds)}/Calls/${encodeURIComponent(providerCallId)}.json`, {
      headers: { Authorization: this.authHeader(creds) },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      throw new Error(`Exotel status check failed (HTTP ${res.status})`);
    }
    const data: any = await res.json();
    const callObj = data?.Call || data;
    return {
      status: normalizeExotelStatus(callObj?.Status),
      durationSeconds: callObj?.Duration ? Number(callObj.Duration) : undefined,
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
    if (!res.ok) throw new Error(`Exotel getCallDetails failed (HTTP ${res.status})`);
    return (await res.json()) as Record<string, any>;
  }

  verifyWebhook(
    creds: TelephonyCredentials,
    params: { headers: Record<string, string | string[] | undefined>; url: string; body: Record<string, any>; rawBody?: string }
  ): boolean {
    const secret = creds.webhookSecret || creds.authToken;
    if (!secret) return false;
    const rawSig = params.headers['x-exotel-signature'];
    const sig = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    if (!sig) return false;

    const payload = params.rawBody ?? JSON.stringify(params.body || {});
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    const a = Buffer.from(sig.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  normalizeWebhookEvent(body: Record<string, any>): NormalizedWebhookEvent {
    const providerCallId = String(body.CallSid || body.Sid || '');
    const status = normalizeExotelStatus(body.Status || body.CallStatus);
    const duration = body.Duration ?? body.ConversationDuration ?? body.CallDuration;
    const cost = body.Price !== undefined ? Math.abs(Number(body.Price)) : undefined;

    return {
      eventKey: `exotel:${providerCallId}:${status}:${duration ?? ''}`,
      provider: 'exotel',
      providerCallId,
      status,
      durationSeconds: duration !== undefined ? Number(duration) : undefined,
      recordingUrl: body.RecordingUrl ? String(body.RecordingUrl) : undefined,
      failureReason: body.Reason || body.DetailedStatus || undefined,
      providerCost: Number.isFinite(cost) ? cost : undefined,
      currency: 'INR',
      raw: body,
    };
  }
}
