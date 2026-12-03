import {
  BusyInterval,
  CalendarProviderAdapter,
  CalendarProviderError,
  CalendarTarget,
  OAuthTokenSet,
  ProviderBookingResult,
  ProviderCreateBookingInput,
} from '../types.js';

const CALCOM_API_BASE = 'https://api.cal.com/v2';
const CALCOM_API_VERSION = '2024-08-13';

export class CalComProvider implements CalendarProviderAdapter {
  readonly provider = 'calcom' as const;
  private fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  private getClientConfig() {
    const clientId = (process.env.CALCOM_CLIENT_ID || '').trim();
    const clientSecret = (process.env.CALCOM_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      throw new CalendarProviderError('calcom', 'MISSING_OAUTH_CONFIG', 'CALCOM_CLIENT_ID and CALCOM_CLIENT_SECRET are required', 503);
    }
    return { clientId, clientSecret };
  }

  buildAuthUrl(params: { state: string; redirectUri: string; enableBookingWrite: boolean; codeChallenge?: string }): string {
    const { clientId } = this.getClientConfig();
    const scopes = ['READ_PROFILE', 'READ_BOOKING'];
    if (params.enableBookingWrite) {
      scopes.push('WRITE_BOOKING');
    }
    const qs = new URLSearchParams({
      client_id: clientId,
      redirect_uri: params.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state: params.state,
    });
    if (params.codeChallenge) {
      qs.set('code_challenge', params.codeChallenge);
      qs.set('code_challenge_method', 'S256');
    }
    return `https://app.cal.com/auth/oauth2/authorize?${qs.toString()}`;
  }

  async exchangeCode(params: { code: string; redirectUri: string; codeVerifier?: string }): Promise<OAuthTokenSet> {
    const { clientId, clientSecret } = this.getClientConfig();
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/auth/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: params.code,
        redirect_uri: params.redirectUri,
        code_verifier: params.codeVerifier,
        grant_type: 'authorization_code',
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'OAUTH_EXCHANGE_FAILED', data?.error?.message || 'Cal.com token exchange failed', 400);
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString() : undefined,
      scopes: Array.isArray(data.scope) ? data.scope : String(data.scope || '').split(/\s+/).filter(Boolean),
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenSet> {
    const { clientId, clientSecret } = this.getClientConfig();
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/auth/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'TOKEN_REFRESH_FAILED', 'Cal.com token refresh failed', 401);
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString() : undefined,
      scopes: Array.isArray(data.scope) ? data.scope : String(data.scope || '').split(/\s+/).filter(Boolean),
    };
  }

  async listTargets(accessToken: string): Promise<CalendarTarget[]> {
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/event-types`, {
      headers: { Authorization: `Bearer ${accessToken}`, 'cal-api-version': CALCOM_API_VERSION },
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'LIST_EVENT_TYPES_FAILED', data?.error?.message || 'Failed to fetch Cal.com event types', res.status);
    }
    const list = data?.data?.eventTypeGroups?.[0]?.eventTypes || data?.data || [];
    return list.map((et: any) => ({
      id: String(et.id),
      name: et.title || et.slug || String(et.id),
    }));
  }

  async getBusyIntervals(accessToken: string, _targetId: string, startUtc: string, endUtc: string): Promise<BusyInterval[]> {
    const qs = new URLSearchParams({ dateFrom: startUtc, dateTo: endUtc });
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/schedules/busy?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}`, 'cal-api-version': CALCOM_API_VERSION },
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'BUSY_QUERY_FAILED', data?.error?.message || 'Cal.com busy query failed', res.status, res.status >= 500);
    }
    return (data?.data || []).map((b: any) => ({ startUtc: b.start, endUtc: b.end }));
  }

  async createBooking(accessToken: string, input: ProviderCreateBookingInput): Promise<ProviderBookingResult> {
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/bookings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'cal-api-version': CALCOM_API_VERSION,
      },
      body: JSON.stringify({
        eventTypeId: Number(input.calendarOrEventTypeId) || input.calendarOrEventTypeId,
        start: input.startUtc,
        attendee: {
          name: input.customerName,
          email: input.customerEmail || 'guest@kallos.local',
          timeZone: input.timezone,
          phoneNumber: input.customerPhone,
        },
        metadata: { idempotencyKey: input.idempotencyKey },
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'CREATE_BOOKING_FAILED', data?.error?.message || 'Cal.com booking failed', res.status, res.status >= 500);
    }
    const booking = data?.data || data;
    return {
      providerBookingId: String(booking.uid || booking.id),
      providerEventId: String(booking.id || booking.uid),
      status: 'confirmed',
      joinUrl: booking.meetingUrl,
      raw: booking,
    };
  }

  async rescheduleBooking(
    accessToken: string,
    _targetId: string,
    providerBookingId: string,
    startUtc: string
  ): Promise<ProviderBookingResult> {
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/bookings/${encodeURIComponent(providerBookingId)}/reschedule`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'cal-api-version': CALCOM_API_VERSION,
      },
      body: JSON.stringify({ start: startUtc }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('calcom', 'RESCHEDULE_FAILED', data?.error?.message || 'Cal.com reschedule failed', res.status, res.status >= 500);
    }
    return { providerBookingId, status: 'confirmed', raw: data?.data || data };
  }

  async cancelBooking(accessToken: string, _targetId: string, providerBookingId: string, reason?: string): Promise<void> {
    const res = await this.fetchImpl(`${CALCOM_API_BASE}/bookings/${encodeURIComponent(providerBookingId)}/cancel`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'cal-api-version': CALCOM_API_VERSION,
      },
      body: JSON.stringify({ cancellationReason: reason || 'Cancelled by user' }),
    });
    if (!res.ok && res.status !== 404) {
      throw new CalendarProviderError('calcom', 'CANCEL_FAILED', 'Cal.com cancellation failed', res.status, res.status >= 500);
    }
  }
}
