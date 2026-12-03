import {
  BusyInterval,
  CalendarProviderAdapter,
  CalendarProviderError,
  CalendarTarget,
  OAuthTokenSet,
  ProviderBookingResult,
  ProviderCreateBookingInput,
} from '../types.js';

export class GoogleCalendarProvider implements CalendarProviderAdapter {
  readonly provider = 'google' as const;
  private fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  private getClientConfig() {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      throw new CalendarProviderError('google', 'MISSING_OAUTH_CONFIG', 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required', 503);
    }
    return { clientId, clientSecret };
  }

  buildAuthUrl(params: { state: string; redirectUri: string; enableBookingWrite: boolean }): string {
    const { clientId } = this.getClientConfig();
    const scopes = ['https://www.googleapis.com/auth/calendar.readonly'];
    if (params.enableBookingWrite) {
      scopes.push('https://www.googleapis.com/auth/calendar.events');
    }
    const qs = new URLSearchParams({
      client_id: clientId,
      redirect_uri: params.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state: params.state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`;
  }

  async exchangeCode(params: { code: string; redirectUri: string }): Promise<OAuthTokenSet> {
    const { clientId, clientSecret } = this.getClientConfig();
    const res = await this.fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'OAUTH_EXCHANGE_FAILED', data?.error_description || data?.error || 'Google token exchange failed', 400);
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString() : undefined,
      scopes: String(data.scope || '').split(/\s+/).filter(Boolean),
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenSet> {
    const { clientId, clientSecret } = this.getClientConfig();
    const res = await this.fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'TOKEN_REFRESH_FAILED', data?.error_description || 'Google token refresh failed', 401);
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresAt: data.expires_in ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString() : undefined,
      scopes: String(data.scope || '').split(/\s+/).filter(Boolean),
    };
  }

  async revokeToken(token: string): Promise<void> {
    await this.fetchImpl(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' });
  }

  async listTargets(accessToken: string): Promise<CalendarTarget[]> {
    const res = await this.fetchImpl('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'LIST_CALENDARS_FAILED', data?.error?.message || 'Failed to list Google calendars', res.status);
    }
    return (data.items || []).map((c: any) => ({
      id: c.id,
      name: c.summary || c.id,
      timezone: c.timeZone,
      primary: Boolean(c.primary),
    }));
  }

  async getBusyIntervals(accessToken: string, targetId: string, startUtc: string, endUtc: string): Promise<BusyInterval[]> {
    const res = await this.fetchImpl('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timeMin: startUtc,
        timeMax: endUtc,
        items: [{ id: targetId || 'primary' }],
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'FREEBUSY_FAILED', data?.error?.message || 'Google FreeBusy query failed', res.status, res.status >= 500);
    }
    const busy = data?.calendars?.[targetId || 'primary']?.busy || [];
    return busy.map((b: any) => ({ startUtc: b.start, endUtc: b.end }));
  }

  async createBooking(accessToken: string, input: ProviderCreateBookingInput): Promise<ProviderBookingResult> {
    const calId = encodeURIComponent(input.calendarOrEventTypeId || 'primary');
    const res = await this.fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: input.title,
        description: input.notes || `Booked via KallOS Cloud for ${input.customerName}`,
        start: { dateTime: input.startUtc, timeZone: input.timezone },
        end: { dateTime: input.endUtc, timeZone: input.timezone },
        attendees: input.customerEmail ? [{ email: input.customerEmail, displayName: input.customerName }] : undefined,
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'CREATE_EVENT_FAILED', data?.error?.message || 'Google Calendar event creation failed', res.status, res.status >= 500);
    }
    return {
      providerBookingId: data.id,
      providerEventId: data.id,
      status: 'confirmed',
      joinUrl: data.hangoutLink || data.htmlLink,
      raw: data,
    };
  }

  async rescheduleBooking(
    accessToken: string,
    targetId: string,
    providerBookingId: string,
    startUtc: string,
    endUtc: string,
    timezone: string
  ): Promise<ProviderBookingResult> {
    const calId = encodeURIComponent(targetId || 'primary');
    const res = await this.fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(providerBookingId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: { dateTime: startUtc, timeZone: timezone },
        end: { dateTime: endUtc, timeZone: timezone },
      }),
    });
    const data: any = await res.json();
    if (!res.ok) {
      throw new CalendarProviderError('google', 'RESCHEDULE_FAILED', data?.error?.message || 'Google Calendar reschedule failed', res.status, res.status >= 500);
    }
    return { providerBookingId: data.id || providerBookingId, providerEventId: data.id, status: 'confirmed', raw: data };
  }

  async cancelBooking(accessToken: string, targetId: string, providerBookingId: string): Promise<void> {
    const calId = encodeURIComponent(targetId || 'primary');
    const res = await this.fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(providerBookingId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok && res.status !== 404 && res.status !== 410) {
      throw new CalendarProviderError('google', 'CANCEL_FAILED', 'Google Calendar cancellation failed', res.status, res.status >= 500);
    }
  }
}
