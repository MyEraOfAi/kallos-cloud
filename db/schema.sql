-- Master Database Schema (Supabase PostgreSQL)
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types
CREATE TYPE agent_mode AS ENUM ('instant_inbound', 'smart_outbound', 'hybrid_receptionist', 'campaign_dialer');
CREATE TYPE call_outcome AS ENUM ('qualified', 'booked_appointment', 'follow_up_requested', 'voicemail', 'invalid_number', 'dnc_requested', 'escalated_human');
CREATE TYPE language_code AS ENUM ('hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'en-IN', 'mr-IN', 'hinglish');

-- 1. Organizations & Workspaces
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    wallet_balance NUMERIC(12, 4) DEFAULT 100.0000, -- Free 100 INR / credits
    dlt_entity_id TEXT, -- Regulatory compliance
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Voice Agents / "AI Employees"
CREATE TABLE IF NOT EXISTS voice_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    avatar_color TEXT DEFAULT '#8C66E4',
    mode agent_mode DEFAULT 'smart_outbound',
    primary_language language_code DEFAULT 'hinglish',
    supported_languages language_code[] DEFAULT ARRAY['hinglish', 'en-IN']::language_code[],
    system_prompt TEXT NOT NULL,
    first_message TEXT NOT NULL,
    voice_provider TEXT DEFAULT 'sarvam',
    voice_id TEXT NOT NULL,
    interruption_sensitivity NUMERIC(3, 2) DEFAULT 0.75,
    max_duration_seconds INT DEFAULT 600,
    webhook_url TEXT,
    tools_config JSONB DEFAULT '[]'::jsonb, -- Cal.com, WhatsApp, Payment QR trigger tools
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Telephony Numbers & SIP Trunks
CREATE TABLE IF NOT EXISTS phone_numbers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    e164_format TEXT UNIQUE NOT NULL, -- e.g. +918045678901
    provider TEXT NOT NULL, -- 'exotel', 'plivo', 'tatatele'
    dlt_registration_status TEXT DEFAULT 'approved',
    assigned_agent_id UUID REFERENCES voice_agents(id) ON DELETE SET NULL,
    monthly_rental_inr NUMERIC(8,2) DEFAULT 649.00,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Leads & Dynamic Variables (Pre-vars)
CREATE TABLE IF NOT EXISTS leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    custom_variables JSONB DEFAULT '{}'::jsonb, -- e.g. {"property": "3BHK Banjara Hills", "budget": "1.5 Cr"}
    lead_source TEXT DEFAULT 'meta_ads',
    status TEXT DEFAULT 'pending',
    retry_count INT DEFAULT 0,
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Call Sessions & Transcripts
CREATE TABLE IF NOT EXISTS call_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES voice_agents(id) ON DELETE SET NULL,
    lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    telephony_call_id TEXT UNIQUE,
    direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    from_number TEXT NOT NULL,
    to_number TEXT NOT NULL,
    duration_seconds INT DEFAULT 0,
    recording_url TEXT,
    full_transcript JSONB DEFAULT '[]'::jsonb, -- [{role: 'agent', content: '...', ts: 1.2}]
    extracted_data JSONB DEFAULT '{}'::jsonb, -- {"budget": "80L", "visit_date": "2026-11-05"}
    outcome call_outcome,
    sentiment_score NUMERIC(3, 2), -- -1.00 to 1.00
    cost_inr NUMERIC(8, 4) DEFAULT 0.0000,
    is_live BOOLEAN DEFAULT FALSE,
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

-- Row Level Security (RLS)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members access own data" ON voice_agents
    FOR ALL USING (org_id IN (
        SELECT (auth.jwt() -> 'app_metadata' ->> 'org_id')::uuid
    ));
