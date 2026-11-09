import { Router, Request, Response } from 'express';
import { getLeads, insertLead, updateLeadStatus, deleteLead, clearAllLeads } from '../services/db.js';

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

    const savedLead = insertLead({
      name: name || 'Prospective Buyer',
      phone: formattedPhone,
      source,
      property: property || '3BHK Luxury Residence',
      budget: budget || '₹1.25 Cr - ₹1.75 Cr',
      status: 'pending'
    });

    console.log(`[Webhook] Ingested Real Lead: ${name || 'Lead'} (${formattedPhone}) via ${source} -> Queued for <18s auto-dialer.`);

    return res.status(201).json({
      status: 'queued',
      message: 'Lead ingested and queued for autonomous dialing (<18s target)',
      lead: savedLead,
      speed_to_lead_sla: '<18s'
    });
  } catch (err: any) {
    console.error('Lead webhook ingestion error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/leads - Fetch real client leads with optional status filter
leadsRouter.get('/', (req: Request, res: Response) => {
  try {
    const status = req.query.status as string | undefined;
    const limit = Number(req.query.limit) || 100;

    const leads = getLeads(status, limit);
    return res.json({ count: leads.length, leads });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/leads - Manual Lead Intake
leadsRouter.post('/', (req: Request, res: Response) => {
  try {
    const { name, phone, property, budget, source } = req.body;
    if (!phone) {
      return res.status(400).json({ error: 'Phone number is required' });
    }

    const cleanedPhone = phone.replace(/[^\d+]/g, '');
    const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;

    const lead = insertLead({
      name: name || 'Direct Prospect',
      phone: formattedPhone,
      source: source || 'Dashboard Manual Entry',
      property: property || '3BHK Luxury Residence',
      budget: budget || '₹1.25 Cr - ₹1.75 Cr',
      status: 'pending'
    });

    return res.status(201).json({ status: 'created', lead });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/leads/batch - Bulk CSV Pipeline Upload
leadsRouter.post('/batch', (req: Request, res: Response) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required' });
    }

    let insertedCount = 0;
    const insertedLeads = [];
    for (const item of items) {
      if (item.phone) {
        const cleanedPhone = String(item.phone).replace(/[^\d+]/g, '');
        const formattedPhone = cleanedPhone.startsWith('+') ? cleanedPhone : `+91${cleanedPhone.slice(-10)}`;
        const lead = insertLead({
          name: item.name || 'Batch Lead',
          phone: formattedPhone,
          source: item.source || 'CSV Bulk Upload',
          property: item.property || '3BHK Luxury Residence',
          budget: item.budget || '₹1.25 Cr - ₹1.75 Cr',
          status: 'pending'
        });
        insertedLeads.push(lead);
        insertedCount++;
      }
    }

    return res.status(201).json({
      status: 'success',
      inserted: insertedCount,
      leads: insertedLeads,
      message: `Successfully ingested ${insertedCount} real client leads into autonomous queue`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/leads/:id/status
leadsRouter.patch('/:id/status', (req: Request, res: Response) => {
  try {
    const { status, notes, visit_date } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const updated = updateLeadStatus(String(req.params.id), status, notes, visit_date);
    return res.json({ status: 'updated', lead: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/leads/:id
leadsRouter.delete('/:id', (req: Request, res: Response) => {
  try {
    deleteLead(String(req.params.id));
    return res.json({ status: 'deleted', id: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/leads - Clear all leads
leadsRouter.delete('/', (_req: Request, res: Response) => {
  try {
    clearAllLeads();
    return res.json({ status: 'cleared', message: 'All leads removed' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
