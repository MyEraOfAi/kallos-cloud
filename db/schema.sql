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

-- 1b. Organization Memberships & Invitations (Supabase PostgreSQL)
CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK (role IN ('OWNER', 'ADMIN', 'OPERATOR', 'VIEWER')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS organization_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'OPERATOR', 'VIEWER')),
    token_hash TEXT UNIQUE NOT NULL,
    invited_by UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Schema & Table Grants for Supabase PostgREST Roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- Row Level Security (RLS) for ALL Supabase PostgreSQL tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

-- Organizations: members can SELECT; authenticated users can INSERT (as owner); OWNER/ADMIN can UPDATE; OWNER can DELETE
CREATE POLICY "org_select_member" ON organizations FOR SELECT
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = organizations.id AND m.user_id = auth.uid()));
CREATE POLICY "org_insert_auth" ON organizations FOR INSERT
    WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "org_update_admin" ON organizations FOR UPDATE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = organizations.id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));
CREATE POLICY "org_delete_owner" ON organizations FOR DELETE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = organizations.id AND m.user_id = auth.uid() AND m.role = 'OWNER'));

-- RLS Helper Functions (SECURITY DEFINER to avoid recursive RLS on organization_members)
CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE org_id = target_org_id AND user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_org_admin(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE org_id = target_org_id AND user_id = auth.uid() AND role IN ('OWNER', 'ADMIN')
    );
$$;

-- Organization Members
CREATE POLICY "members_select_org" ON organization_members FOR SELECT
    USING (user_id = auth.uid() OR public.is_org_member(org_id));
CREATE POLICY "members_manage_admin" ON organization_members FOR ALL
    USING (public.is_org_admin(org_id))
    WITH CHECK (public.is_org_admin(org_id));

-- Organization Invitations
CREATE POLICY "invites_manage_admin" ON organization_invitations FOR ALL
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = organization_invitations.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')))
    WITH CHECK (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = organization_invitations.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));

-- Voice Agents
CREATE POLICY "agents_select_member" ON voice_agents FOR SELECT
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = voice_agents.org_id AND m.user_id = auth.uid()));
CREATE POLICY "agents_insert_admin" ON voice_agents FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = voice_agents.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));
CREATE POLICY "agents_update_admin" ON voice_agents FOR UPDATE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = voice_agents.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));
CREATE POLICY "agents_delete_admin" ON voice_agents FOR DELETE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = voice_agents.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));

-- Phone Numbers
CREATE POLICY "phones_select_member" ON phone_numbers FOR SELECT
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = phone_numbers.org_id AND m.user_id = auth.uid()));
CREATE POLICY "phones_manage_admin" ON phone_numbers FOR ALL
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = phone_numbers.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')))
    WITH CHECK (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = phone_numbers.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));

-- Leads
CREATE POLICY "leads_select_member" ON leads FOR SELECT
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = leads.org_id AND m.user_id = auth.uid()));
CREATE POLICY "leads_insert_operator" ON leads FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = leads.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN', 'OPERATOR')));
CREATE POLICY "leads_update_operator" ON leads FOR UPDATE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = leads.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN', 'OPERATOR')));
CREATE POLICY "leads_delete_admin" ON leads FOR DELETE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = leads.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));

-- Call Sessions
CREATE POLICY "calls_select_member" ON call_sessions FOR SELECT
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = call_sessions.org_id AND m.user_id = auth.uid()));
CREATE POLICY "calls_insert_operator" ON call_sessions FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = call_sessions.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN', 'OPERATOR')));
CREATE POLICY "calls_update_operator" ON call_sessions FOR UPDATE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = call_sessions.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN', 'OPERATOR')));
CREATE POLICY "calls_delete_admin" ON call_sessions FOR DELETE
    USING (EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = call_sessions.org_id AND m.user_id = auth.uid() AND m.role IN ('OWNER', 'ADMIN')));
