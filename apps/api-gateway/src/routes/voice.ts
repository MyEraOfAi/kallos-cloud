import { Router, Request, Response } from 'express';
import https from 'https';

export const voiceRouter: Router = Router();

// POST /api/v1/voice/respond - Intelligent Conversational Engine
voiceRouter.post('/respond', async (req: Request, res: Response) => {
  const { message, agent, history } = req.body;
  const userText = (message || '').toLowerCase();
  const lang = (agent?.language || 'hinglish').toLowerCase();

  const openaiKey = process.env.OPENAI_API_KEY;

  // 1. If OpenAI Key is present, attempt GPT-4o-mini completion
  if (openaiKey && openaiKey.startsWith('sk-')) {
    try {
      const messages = [
        {
          role: 'system',
          content: agent?.system_prompt || 'You are Priya, a senior Indian telecalling sales closer. Be concise (max 2 sentences), natural, warm, and speak in Indian conversational cadence.'
        },
        ...(Array.isArray(history) ? history : []),
        { role: 'user', content: message }
      ];

      const completion = await callOpenAIChat(openaiKey, messages);
      if (completion) {
        return res.json({
          reply: completion,
          provider: 'openai-gpt-4o-mini',
          language: lang
        });
      }
    } catch (e) {
      console.warn('[VoiceRouter] OpenAI completion fallback triggered:', e);
    }
  }

  // 2. High-speed Indian Telecalling Closer Heuristic (Zero-latency fallback)
  let reply = "The corner 3BHK units start from 1.35 Cr all-inclusive with private terrace access. Would Saturday at 11:30 AM work for an in-person walkthrough?";

  if (userText.includes('price') || userText.includes('cost') || userText.includes('kitna') || userText.includes('rate') || userText.includes('budget')) {
    if (lang.includes('telugu')) {
      reply = "Gated community units 85 Lakhs nundi start avutayi andi. Meeru direct site visit plan cheyochha?";
    } else if (lang.includes('hindi')) {
      reply = "Hamare 3BHK apartments 1.35 Crore all-inclusive se start hote hain. Saturday 11:30 AM walkthrough finalize karein?";
    } else {
      reply = "Our corner 3BHK apartments start at 1.35 Crore all-inclusive with double parking. Shall we schedule a site walkthrough this Saturday?";
    }
  } else if (userText.includes('yes') || userText.includes('sure') || userText.includes('saturday') || userText.includes('haan') || userText.includes('theek')) {
    if (lang.includes('telugu')) {
      reply = "Chala santosham andi! Weekend visit pass mariyu location pin nenu mee WhatsApp ki pampistunnanu. Dhanyavadalu!";
    } else if (lang.includes('hindi')) {
      reply = "Bahut badhiya! Maine Saturday 11:30 AM ka slot reserve kar diya hai aur location gate pass aapke WhatsApp par bhej diya hai. Shubh din!";
    } else {
      reply = "Perfect! I have confirmed your appointment for Saturday 11:30 AM and dispatched the digital gate pass to your WhatsApp. Looking forward to hosting you!";
    }
  } else if (userText.includes('no') || userText.includes('busy') || userText.includes('later') || userText.includes('baad')) {
    if (lang.includes('telugu')) {
      reply = "Sare andi, mee time ki dhanyavadalu. Ee brochures mee WhatsApp lo share chesamu, meere chuskondi.";
    } else if (lang.includes('hindi')) {
      reply = "Koi baat nahi sir, main samajh sakti hoon. Maine property brochure aapke WhatsApp par bhej di hai, jab time mile tab dekhiyega.";
    } else {
      reply = "Completely understand! I have dropped the complete PDF brochure and pricing sheets on your WhatsApp so you can review at your convenience. Have a great day!";
    }
  }

  return res.json({
    reply,
    provider: 'kallos-heuristic-closer',
    language: lang
  });
});

function callOpenAIChat(apiKey: string, messages: any[]): Promise<string | null> {
  return new Promise((resolve) => {
    const payload = JSON.stringify({
      model: 'gpt-4o-mini',
      messages,
      max_tokens: 90,
      temperature: 0.6
    });

    const req = https.request(
      {
        hostname: 'api.openai.com',
        path: '/v1/chat/completions',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        },
        timeout: 5000
      },
      (res) => {
        let body = '';
        res.on('data', (d) => (body += d));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve(parsed.choices?.[0]?.message?.content?.trim() || null);
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });

    req.write(payload);
    req.end();
  });
}
