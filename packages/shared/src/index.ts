// Shared types across monorepo
export interface CallSession {
  id: string;
  orgId: string;
  agentId: string;
  leadId: string | null;
  telephonyCallId: string | null;
  direction: 'inbound' | 'outbound';
  fromNumber: string;
  toNumber: string;
  durationSeconds: number;
  recordingUrl: string | null;
  fullTranscript: Array<{ role: string; content: string; ts: number }>;
  extractedData: Record<string, unknown>;
  outcome: CallOutcome | null;
  sentimentScore: number | null;
  costInr: number;
  isLive: boolean;
  startedAt: string;
  endedAt: string | null;
}

export type CallOutcome =
  | 'qualified'
  | 'booked_appointment'
  | 'follow_up_requested'
  | 'voicemail'
  | 'invalid_number'
  | 'dnc_requested'
  | 'escalated_human';

export type AgentMode =
  | 'instant_inbound'
  | 'smart_outbound'
  | 'hybrid_receptionist'
  | 'campaign_dialer';

export type LanguageCode =
  | 'hi-IN'
  | 'te-IN'
  | 'ta-IN'
  | 'kn-IN'
  | 'en-IN'
  | 'mr-IN'
  | 'hinglish';
