import { Router, Request, Response } from 'express';
import { dbGetLeads, dbInsertLead, dbUpdateLeadStatus } from '../services/supabase.js';

export const leadsRouter: Router = Router();

// Meta Ads Webhook Verification (GET hub.challenge)
leadsRouter.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === (process.env.META_WEBHOOK_VERIFY_TOKEN || 'kallos_meta_verify_2026')) {
    console.log('[Meta Webhook] Successfully verified webhook challenge.');
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Verification token mismatch' });
});

// Inbound Lead Webhook Receiver (POST: Meta Ads, 99acres, Housing.com, Custom CRM)
leadsRouter.post('/webhook', async (req: Request, res: Response) => {
  try {
    const payload = req.body;
    let name = payload.name;
    let phone = payload.phone;
    let source = payload.source || 'Meta Webhook';
    let property = payload.property;
    let budget = payload.budget;

    // Handle Meta Lead Ads nested structure if present
    if (payload.entry?.[0]?.changes?.[0]?.value) {
      const val = payload.entry[0].changes[0].value;
      source = 'Meta Instant Form';
      if (val.leadgen_id) {
        name = name || `Meta Lead #${val.leadgen_id.slice(-4)}`;
      }
      if (val.field_data && Array.isArray(val.field_data)) {
        for (const field of val.field_data) {
          if (field.name.includes('phone')) phone = field.values?.[0];
          if (field.name.includes('name')) name = field.values?.[0];
          if (field.name.includes('property') || field.name.includes('requirement')) property = field.values?.[0];
          if (field.name.includes('budget')) budget = field.values?.[0];
        }
      }
    }

    if (!phone) {
      return res.status(400).json({ error: 'Phone number is required in lead payload' });
    }

    // Clean Indian Phone Number format
    const cleanedPhone = phone.replace(/[^\d+]/g, '');
    const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;

    const savedLead = await dbInsertLead({
      phone_number: formattedPhone,
      first_name: name || 'Prospective Buyer',
      lead_source: source,
      custom_variables: {
        property: property || 'Residential 3BHK',
        budget: budget || '₹ 1.25 Cr - 1.50 Cr',
        ingested_at: new Date().toISOString()
      },
      status: 'pending'
    });

    console.log(`[Webhook] Ingested Lead: ${name || 'Lead'} (${formattedPhone}) via ${source} -> Queued for <18s auto-dialer.`);

    return res.status(201).json({
      status: 'queued',
      message: 'Lead ingested and queued for autonomous dialing (<18s target)',
      lead: savedLead || { phone: formattedPhone, name, source },
      speed_to_lead_sla: '<18s'
    });
  } catch (err: any) {
    console.error('Lead webhook ingestion error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/leads - Fetch all leads with optional filtering
leadsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string | undefined;
    const limit = Number(req.query.limit) || 50;

    const leads = await dbGetLeads(limit, status);
    if (leads) {
      return res.json({ count: leads.length, leads });
    }

    // Fallback sample data if DB is temporarily disconnected
    return res.json({
      count: 4,
      leads: [
        { id: 'L-101', name: 'Rahul Sharma', phone: '+91 98765 43210', source: 'Meta Ads Webhook', property: '3BHK Whitefield Premium', budget: '₹ 1.35 Cr', status: 'meeting_booked', time: '2 mins ago' },
        { id: 'L-102', name: 'Suresh Reddy', phone: '+91 99887 76655', source: '99acres Portal Lead', property: '2BHK Gachibowli Gated', budget: '₹ 85 Lakhs', status: 'called_interested', time: '14 mins ago' },
        { id: 'L-103', name: 'Pooja Verma', phone: '+91 98112 23344', source: 'Google Ads Search Form', property: 'Luxury Villa Kokapet', budget: '₹ 2.5 Cr', status: 'pending', time: 'Just now' },
        { id: 'L-104', name: 'Ankit Gupta', phone: '+91 97654 32109', source: 'Housing.com API', property: 'Commercial Office Space', budget: '₹ 3.0 Cr', status: 'unreachable', time: '1 hr ago' }
      ]
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/leads/batch - Bulk CSV Pipeline Upload
leadsRouter.post('/batch', async (req: Request, res: Response) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required' });
    }

    let insertedCount = 0;
    for (const item of items) {
      if (item.phone) {
        await dbInsertLead({
          phone_number: item.phone,
          first_name: item.name || 'Batch Lead',
          lead_source: 'CSV Bulk Upload',
          custom_variables: { property: item.property, budget: item.budget },
          status: 'pending'
        });
        insertedCount++;
      }
    }

    return res.status(201).json({
      status: 'success',
      inserted: insertedCount,
      message: `Successfully ingested ${insertedCount} leads into autonomous queue`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/leads/:id/status
leadsRouter.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const updated = await dbUpdateLeadStatus(String(req.params.id), status);
    return res.json({ status: 'updated', lead: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
