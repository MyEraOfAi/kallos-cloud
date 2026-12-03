export type CalendarProviderName = 'google' | 'calcom';

export interface CalendarTarget {
  id: string;
  name: string;
  timezone?: string;
  primary?: boolean;
}

export interface BusyInterval {
  startUtc: string;
  endUtc: string;
}

export interface OAuthTokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  scopes: string[];
  accountLabel?: string;
  providerAccountId?: string;
}

export interface ProviderCreateBookingInput {
  calendarOrEventTypeId: string;
  title: string;
  startUtc: string;
  endUtc: string;
  timezone: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface ProviderBookingResult {
  providerBookingId: string;
  providerEventId?: string;
  status: 'confirmed' | 'pending';
  joinUrl?: string;
  raw?: Record<string, unknown>;
}

export class CalendarProviderError extends Error {
  code: string;
  statusCode: number;
  retryable: boolean;
  provider: CalendarProviderName;

  constructor(provider: CalendarProviderName, code: string, message: string, statusCode = 502, retryable = false) {
    super(message);
    this.name = 'CalendarProviderError';
    this.provider = provider;
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export interface CalendarProviderAdapter {
  readonly provider: CalendarProviderName;
  buildAuthUrl(params: {
    state: string;
    redirectUri: string;
    enableBookingWrite: boolean;
    codeChallenge?: string;
  }): string;
  exchangeCode(params: {
    code: string;
    redirectUri: string;
    codeVerifier?: string;
  }): Promise<OAuthTokenSet>;
  refreshToken(refreshToken: string): Promise<OAuthTokenSet>;
  revokeToken?(token: string): Promise<void>;
  listTargets(accessToken: string): Promise<CalendarTarget[]>;
  getBusyIntervals(accessToken: string, targetId: string, startUtc: string, endUtc: string): Promise<BusyInterval[]>;
  createBooking(accessToken: string, input: ProviderCreateBookingInput): Promise<ProviderBookingResult>;
  rescheduleBooking(
    accessToken: string,
    targetId: string,
    providerBookingId: string,
    startUtc: string,
    endUtc: string,
    timezone: string
  ): Promise<ProviderBookingResult>;
  cancelBooking(accessToken: string, targetId: string, providerBookingId: string, reason?: string): Promise<void>;
}
