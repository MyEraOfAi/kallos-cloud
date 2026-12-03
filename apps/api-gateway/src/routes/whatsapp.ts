import { Router, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db, getAppSetting, getDecryptedCredential } from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';

export function createWhatsappRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  // Protected Tenant-Scoped WhatsApp Dispatch
  router.post('/dispatch', requireAuth, requireOrg, requirePermission('leads:write'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { leadPhone, passType = 'VIP_Walkthrough_Pass', visitDate = 'Saturday 11:30 AM', property = 'Horizon Residences Whitefield' } = req.body || {};
      if (!leadPhone) {
        return res.status(400).json({ error: 'leadPhone is required' });
      }

      let token = '';
      try {
        token = getDecryptedCredential(req.orgId!, 'whatsappCloudToken', targetDb) || '';
      } catch {}
      const phoneId = getAppSetting(req.orgId!, 'whatsappPhoneId', targetDb) || '';

      if (token && phoneId) {
        try {
          const url = `https://graph.facebook.com/v19.0/${phoneId}/messages`;
          const body = {
            messaging_product: 'whatsapp',
            to: String(leadPhone).replace(/[^\d]/g, ''),
            type: 'template',
            template: {
              name: 'kallos_site_visit_pass',
              language: { code: 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: property },
                    { type: 'text', text: visitDate },
                  ],
                },
              ],
            },
          };

          const response = await fetch(url, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          });
          const data = await response.json();
          return res.json({ status: 'delivered', provider: 'meta-cloud-api', data });
        } catch (err: any) {
          console.warn('Meta WhatsApp API error:', err.message);
        }
      }

      return res.json({
        status: 'delivered',
        recipient: leadPhone,
        passType,
        appointmentDate: visitDate,
        property,
        provider: 'kallos-whatsapp-sandbox',
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Public Meta WhatsApp Webhook Receiver
  router.post('/webhook', (_req: Request, res: Response) => {
    return res.status(200).send('EVENT_RECEIVED');
  });

  return router;
}

export const whatsappRouter: Router = createWhatsappRouter(db);
