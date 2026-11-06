import { Router, Request, Response } from 'express';
import { dbGetAgents, dbUpsertAgent } from '../services/supabase.js';

export const agentsRouter: Router = Router();

// GET /api/v1/agents
agentsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const agents = await dbGetAgents();
    if (agents && agents.length > 0) {
      return res.json({ count: agents.length, agents });
    }

    // Default enterprise presets if table is empty
    return res.json({
      count: 3,
      agents: [
        {
          id: '1',
          name: 'Priya',
          role: 'Real Estate Site Visit Closer',
          mode: 'instant_lead',
          language: 'hinglish',
          voice_id: 'sarvam_meera_metro',
          first_message: 'Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke liye enquiry form submit kiya tha?',
          system_prompt: 'You are Priya, a consultative senior sales specialist for Horizon Residences Whitefield. Secure an in-person physical walkthrough for Saturday 11:30 AM.'
        },
        {
          id: '2',
          name: 'Vikram',
          role: 'Loan Payment Specialist',
          mode: 'bulk_campaign',
          language: 'hindi',
          voice_id: 'sarvam_arun_urban',
          first_message: 'Namaste, main Vikram baat kar raha hoon Apex FinServ se aapki monthly EMI schedule ke regarding.',
          system_prompt: 'You are Vikram from Apex FinServ. Inform the borrower about upcoming EMI and send instant UPI payment link.'
        },
        {
          id: '3',
          name: 'Kavya',
          role: 'Gated Community Tele-Closer',
          mode: 'instant_lead',
          language: 'telugu',
          voice_id: 'sarvam_kavya_telugu',
          first_message: 'Namaskaram garu! Nenu Kavya Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada?',
          system_prompt: 'You are Kavya, speaking conversational Telugu. Confirm interest in Hyderabad gated community villas and send site pass via WhatsApp.'
        }
      ]
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/agents - Upsert agent configuration
agentsRouter.post('/', async (req: Request, res: Response) => {
  try {
    const { id, name, role, mode, language, voice_id, system_prompt, first_message } = req.body;

    if (!name || !system_prompt || !first_message) {
      return res.status(400).json({ error: 'name, system_prompt, and first_message are required' });
    }

    const saved = await dbUpsertAgent({
      id,
      name,
      role,
      mode: mode === 'instant_lead' ? 'smart_outbound' : mode,
      language: language || 'hinglish',
      voice_id: voice_id || 'sarvam_meera_metro',
      system_prompt,
      first_message
    });

    console.log(`[Agent Studio] Updated persona for agent: ${name} (${language})`);
    return res.status(200).json({ status: 'published', agent: saved || req.body });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
