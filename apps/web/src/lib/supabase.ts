import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  supabaseUrl !== 'https://your-project.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// Service helpers for Voice Agents
export async function getVoiceAgents() {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('voice_agents')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('Supabase fetch agents error:', error);
    return null;
  }
  return data;
}

export async function upsertVoiceAgent(agent: any) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('voice_agents')
    .upsert({
      id: agent.id.length > 10 ? agent.id : undefined,
      name: agent.name,
      system_prompt: agent.system_prompt,
      first_message: agent.first_message,
      voice_id: agent.voice_id,
      primary_language: agent.language,
      mode: agent.mode === 'instant_lead' ? 'smart_outbound' : 'instant_inbound'
    })
    .select()
    .single();
  if (error) {
    console.warn('Supabase save agent error:', error);
    return null;
  }
  return data;
}

// Service helpers for Inbound Leads
export async function getLeads() {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('Supabase fetch leads error:', error);
    return null;
  }
  return data;
}

export async function insertLead(lead: any) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('leads')
    .insert({
      phone_number: lead.phone,
      first_name: lead.name,
      lead_source: lead.source,
      custom_variables: { property: lead.property, budget: lead.budget },
      status: lead.status
    })
    .select()
    .single();
  if (error) {
    console.warn('Supabase insert lead error:', error);
    return null;
  }
  return data;
}

// Service helpers for Call Records
export async function getCallSessions() {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('call_sessions')
    .select('*')
    .order('started_at', { ascending: false });
  if (error) {
    console.warn('Supabase fetch call sessions error:', error);
    return null;
  }
  return data;
}
