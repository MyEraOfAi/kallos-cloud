import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabase: SupabaseClient | null = (supabaseUrl && supabaseKey)
  ? createClient(supabaseUrl, supabaseKey)
  : null;

export const isSupabaseLive = !!supabase;

// Helper Services for Database Persistence
export async function dbGetAgents() {
  if (!supabase) return null;
  const { data, error } = await supabase.from('voice_agents').select('*').order('created_at', { ascending: false });
  if (error) {
    console.error('dbGetAgents error:', error);
    return null;
  }
  return data;
}

export async function dbUpsertAgent(agent: any) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('voice_agents').upsert({
    id: agent.id && !agent.id.startsWith('temp_') ? agent.id : undefined,
    name: agent.name,
    mode: agent.mode || 'smart_outbound',
    primary_language: agent.language || 'hinglish',
    system_prompt: agent.system_prompt,
    first_message: agent.first_message,
    voice_id: agent.voice_id || 'sarvam_meera_metro',
  }).select().single();

  if (error) {
    console.error('dbUpsertAgent error:', error);
    throw error;
  }
  return data;
}

export async function dbGetLeads(limit = 50, status?: string) {
  if (!supabase) return null;
  let query = supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(limit);
  if (status) {
    query = query.eq('status', status);
  }
  const { data, error } = await query;
  if (error) {
    console.error('dbGetLeads error:', error);
    return null;
  }
  return data;
}

export async function dbInsertLead(lead: {
  phone_number: string;
  first_name?: string;
  lead_source?: string;
  custom_variables?: Record<string, any>;
  status?: string;
}) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('leads').insert({
    phone_number: lead.phone_number,
    first_name: lead.first_name || 'Prospect Lead',
    lead_source: lead.lead_source || 'Inbound Webhook',
    custom_variables: lead.custom_variables || {},
    status: lead.status || 'pending',
  }).select().single();

  if (error) {
    console.error('dbInsertLead error:', error);
    throw error;
  }
  return data;
}

export async function dbUpdateLeadStatus(leadId: string, status: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('leads').update({ status }).eq('id', leadId).select().single();
  if (error) {
    console.error('dbUpdateLeadStatus error:', error);
    return null;
  }
  return data;
}

export async function dbCreateCallSession(session: {
  agent_id?: string;
  lead_id?: string;
  direction: 'inbound' | 'outbound';
  from_number: string;
  to_number: string;
}) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('call_sessions').insert({
    agent_id: session.agent_id || null,
    lead_id: session.lead_id || null,
    direction: session.direction,
    from_number: session.from_number,
    to_number: session.to_number,
    is_live: true,
    duration_seconds: 0,
    cost_inr: 0,
    sentiment_score: 0.85
  }).select().single();

  if (error) {
    console.error('dbCreateCallSession error:', error);
    throw error;
  }
  return data;
}

export async function dbEndCallSession(sessionId: string, details: {
  duration_seconds: number;
  full_transcript: any[];
  outcome: string;
  sentiment_score: number;
  cost_inr: number;
}) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('call_sessions').update({
    is_live: false,
    duration_seconds: details.duration_seconds,
    full_transcript: details.full_transcript,
    outcome: details.outcome,
    sentiment_score: details.sentiment_score,
    cost_inr: details.cost_inr,
    ended_at: new Date().toISOString()
  }).eq('id', sessionId).select().single();

  if (error) {
    console.error('dbEndCallSession error:', error);
    return null;
  }
  return data;
}

export async function dbGetCallSessions(limit = 50) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('call_sessions').select('*').order('started_at', { ascending: false }).limit(limit);
  if (error) {
    console.error('dbGetCallSessions error:', error);
    return null;
  }
  return data;
}
