export type TelephonyProviderName = 'exotel' | 'twilio';

export type NormalizedCallStatus =
  | 'queued'
  | 'initiating'
  | 'ringing'
  | 'answered'
  | 'in_progress'
  | 'completed'
  | 'busy'
  | 'no_answer'
  | 'failed'
  | 'cancelled';

export interface TelephonyCredentials {
  provider: TelephonyProviderName;
  accountSid: string;
  authToken: string;
  callerId: string;
  subdomain?: string;
  webhookSecret?: string;
}

export interface InitiateCallRequest {
  internalCallId: string;
  toNumber: string;
  fromNumber: string;
  statusCallbackUrl: string;
  mediaStreamUrl: string;
  record?: boolean;
}

export interface InitiateCallResponse {
  providerCallId: string;
  status: NormalizedCallStatus;
  raw?: Record<string, any>;
}

export interface NormalizedWebhookEvent {
  eventKey: string;
  provider: TelephonyProviderName;
  providerCallId: string;
  status: NormalizedCallStatus;
  durationSeconds?: number;
  recordingUrl?: string;
  failureReason?: string;
  providerCost?: number;
  currency?: string;
  raw: Record<string, any>;
}

export interface TelephonyProvider {
  readonly name: TelephonyProviderName;
  validateCredentials(creds: TelephonyCredentials): Promise<{ valid: boolean; message: string }>;
  getAccountStatus(creds: TelephonyCredentials): Promise<{ active: boolean; details?: Record<string, any> }>;
  listPhoneNumbers(creds: TelephonyCredentials): Promise<string[]>;
  initiateCall(creds: TelephonyCredentials, req: InitiateCallRequest): Promise<InitiateCallResponse>;
  getCallStatus(creds: TelephonyCredentials, providerCallId: string): Promise<{ status: NormalizedCallStatus; durationSeconds?: number }>;
  terminateCall(creds: TelephonyCredentials, providerCallId: string): Promise<{ terminated: boolean }>;
  getCallDetails(creds: TelephonyCredentials, providerCallId: string): Promise<Record<string, any>>;
  verifyWebhook(creds: TelephonyCredentials, params: {
    headers: Record<string, string | string[] | undefined>;
    url: string;
    body: Record<string, any>;
    rawBody?: string;
  }): boolean;
  normalizeWebhookEvent(body: Record<string, any>): NormalizedWebhookEvent;
}
