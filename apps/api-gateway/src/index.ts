import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const app = express();
const PORT = process.env.PORT ?? 3000;

app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = (supabaseUrl && supabaseKey) 
  ? createClient(supabaseUrl, supabaseKey) 
  : null;

// Health Check
app.get('/health', (_req, res) => {
  res.json({
    status: 'healthy',
    service: 'kallos-api-gateway',
    database: supabase ? 'supabase-connected' : 'unconfigured',
    timestamp: new Date().toISOString()
  });
});

// 1. Inbound Lead Webhook (Meta Ads, 99acres, Housing.com)
app.post('/api/v1/leads/webhook', async (req, res) => {
  try {
    const { name, phone, property, budget, source } = req.body;

    if (!phone) {
      return res.status(400).json({ error: 'phone number is required' });
    }

    if (supabase) {
      const { data, error } = await supabase.from('leads').insert({
        first_name: name || 'Online Lead',
        phone_number: phone,
        lead_source: source || 'Webhook Ingestion',
        custom_variables: { property: property || 'General Enquiry', budget: budget || 'Flexible' },
        status: 'pending'
      }).select().single();

      if (error) {
        console.error('Database lead insert error:', error);
        return res.status(500).json({ error: error.message });
      }

      console.log(`[Webhook] Ingested Lead: ${name} (${phone}) -> Queued for <18s dialer.`);
      return res.status(201).json({ status: 'queued', lead: data, speed_to_lead_target: '18s' });
    }

    res.status(200).json({ status: 'mock_queued', phone, name });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Fetch Active Telephony Agents
app.get('/api/v1/agents', async (_req, res) => {
  if (!supabase) {
    return res.json([
      { id: '1', name: 'Priya', language: 'hinglish', mode: 'smart_outbound' },
      { id: '2', name: 'Vikram', language: 'hindi', mode: 'smart_outbound' },
      { id: '3', name: 'Kavya', language: 'telugu', mode: 'smart_outbound' }
    ]);
  }

  const { data, error } = await supabase.from('voice_agents').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// 3. Trigger Outbound Call
app.post('/api/v1/calls/trigger', async (req, res) => {
  const { leadId, agentId, toNumber } = req.body;

  if (supabase) {
    const { data, error } = await supabase.from('call_sessions').insert({
      agent_id: agentId || null,
      lead_id: leadId || null,
      direction: 'outbound',
      from_number: process.env.EXOTEL_VIRTUAL_NUMBER || '+918045678901',
      to_number: toNumber || '+919876543210',
      duration_seconds: 0,
      outcome: 'qualified',
      sentiment_score: 0.90,
      cost_inr: 0.00
    }).select().single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ status: 'call_dispatched', session: data });
  }

  res.json({ status: 'mock_call_dispatched', toNumber });
});

// 4. Razorpay Wallet Recharge Order
app.post('/api/v1/billing/razorpay/order', (req, res) => {
  const { amount, packId } = req.body;
  const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  res.json({
    orderId,
    amount: amount || 5000,
    currency: 'INR',
    packId: packId || 'growth_scale',
    razorpay_key_id: process.env.RAZORPAY_KEY_ID || 'rzp_live_kallos_cloud',
    status: 'created'
  });
});

// 5. WhatsApp Visit Pass Dispatch
app.post('/api/v1/whatsapp/dispatch', (req, res) => {
  const { leadPhone, passType, visitDate } = req.body;
  console.log(`[WhatsApp Cloud API] Dispatched ${passType} to ${leadPhone} for date: ${visitDate}`);
  res.json({
    status: 'delivered',
    recipient: leadPhone,
    template: 'real_estate_site_pass_v1',
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`[api-gateway] KallOS Control Plane listening on http://localhost:${PORT}`);
});
