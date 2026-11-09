import { Router, Request, Response } from 'express';
import { getAgents, upsertAgent } from '../services/db.js';

export const agentsRouter: Router = Router();

// GET /api/v1/agents - Return persisted agents
agentsRouter.get('/', (_req: Request, res: Response) => {
  try {
    const agents = getAgents();
    return res.json({ count: agents.length, agents });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/agents - Upsert agent persona
agentsRouter.post('/', (req: Request, res: Response) => {
  try {
    const { id, name, role, mode, language, voice_id, system_prompt, first_message } = req.body;

    if (!name || !system_prompt || !first_message) {
      return res.status(400).json({ error: 'name, system_prompt, and first_message are required' });
    }

    const saved = upsertAgent({
      id,
      name,
      role: role || 'AI Telecalling Specialist',
      mode: mode || 'instant_lead',
      language: language || 'hinglish',
      voice_id: voice_id || 'sarvam_meera_metro',
      system_prompt,
      first_message
    });

    console.log(`[Agent Studio] Saved Real Agent: ${name} (${language})`);
    return res.status(200).json({ status: 'published', agent: saved });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
