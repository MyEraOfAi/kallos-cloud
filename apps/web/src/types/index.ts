export interface TranscriptEntry {
  role: 'agent' | 'user';
  text: string;
  timestamp: string;
}

export interface CallSession {
  id: string;
  leadName: string;
  leadPhone: string;
  agentName: string;
  language: string;
  sentiment: number; // 0..1
  status: 'live' | 'ended' | 'voicemail';
  durationSeconds: number;
  createdAt: string;
}

export type AgentMode =
  | 'instant_inbound'
  | 'smart_outbound'
  | 'hybrid_receptionist'
  | 'campaign_dialer';

export type CallOutcome =
  | 'qualified'
  | 'booked_appointment'
  | 'follow_up_requested'
  | 'voicemail'
  | 'invalid_number'
  | 'dnc_requested'
  | 'escalated_human';

export type LanguageCode =
  | 'hi-IN'
  | 'te-IN'
  | 'ta-IN'
  | 'kn-IN'
  | 'en-IN'
  | 'mr-IN'
  | 'hinglish';
