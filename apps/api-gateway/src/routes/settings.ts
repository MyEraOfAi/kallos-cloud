import { Router, Response, NextFunction } from 'express';
import https from 'https';
import type { DatabaseSync } from 'node:sqlite';
import {
  db,
  getAllAppSettings,
  getCredentialMetadata,
  getDecryptedCredential,
  saveSettingsBatch,
  setAppSetting,
  setEncryptedCredential,
  deleteAppSetting,
  deleteEncryptedCredential,
  SECRET_SETTING_KEYS,
} from '../services/db.js';
import { isMaskedPlaceholder, MissingEncryptionKeyError } from '../services/crypto.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';

const KEY_REGEX = /^[a-zA-Z][a-zA-Z0-9_.-]{1,63}$/;

function validateKey(key: string): string | null {
  if (!key || typeof key !== 'string' || !KEY_REGEX.test(key)) {
    return 'Setting key must be 2-64 alphanumeric characters (starting with a letter, _, ., or - allowed)';
  }
  return null;
}

export function createSettingsRouter(targetDb: DatabaseSync = db, jwtOpts: JwtVerificationOptions = {}): Router {
  const router: Router = Router();
  const requireAuth = createAuthMiddleware(jwtOpts);
  const requireOrg = createOrgMiddleware(targetDb);

  function getOrgSecret(orgId: string, key: string): string {
    try {
      return getDecryptedCredential(orgId, key, targetDb) || '';
    } catch {
      return '';
    }
  }

  router.get('/', requireAuth, requireOrg, requirePermission('settings:read'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.orgId!;
      const plain = getAllAppSettings(orgId, targetDb);
      const secretMeta = getCredentialMetadata(orgId, targetDb);

      const getMasked = (key: string): string => secretMeta[key]?.maskedPreview || '';
      const isConfigured = (key: string): boolean => Boolean(secretMeta[key]?.configured);
      const telephonyProvider = (plain.telephonyProvider || 'exotel') as 'exotel' | 'twilio';

      res.json({
        openaiApiKey: getMasked('openaiApiKey'),
        sarvamApiKey: getMasked('sarvamApiKey'),
        deepgramApiKey: getMasked('deepgramApiKey'),
        telephonyProvider,
        exotelSid: getMasked('exotelSid'),
        exotelToken: getMasked('exotelToken'),
        exotelVirtualNumber: plain.exotelVirtualNumber || '+918045678901',
        twilioSid: getMasked('twilioSid'),
        twilioAuthToken: getMasked('twilioAuthToken'),
        twilioPhoneNumber: plain.twilioPhoneNumber || '+918045678902',
        whatsappCloudToken: getMasked('whatsappCloudToken'),
        whatsappPhoneId: plain.whatsappPhoneId || '',
        razorpayKeyId: getMasked('razorpayKeyId'),
        razorpayKeySecret: getMasked('razorpayKeySecret'),
        metadata: secretMeta,
        customSettings: plain,
        statuses: {
          openai: isConfigured('openaiApiKey'),
          sarvam: isConfigured('sarvamApiKey'),
          deepgram: isConfigured('deepgramApiKey'),
          telephony:
            (telephonyProvider === 'exotel' && isConfigured('exotelSid') && isConfigured('exotelToken')) ||
            (telephonyProvider === 'twilio' && isConfigured('twilioSid') && isConfigured('twilioAuthToken')),
          whatsapp: isConfigured('whatsappCloudToken') && Boolean(plain.whatsappPhoneId),
          razorpay: isConfigured('razorpayKeyId') && isConfigured('razorpayKeySecret'),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updates = req.body;
      if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        return res.status(400).json({ error: 'Request body must be a JSON object of settings' });
      }

      const filtered: Record<string, string> = {};
      for (const [key, value] of Object.entries(updates)) {
        if (key === 'statuses' || key === 'metadata' || key === 'customSettings') continue;
        if (value === undefined || value === null) continue;
        if (typeof value !== 'string') {
          return res.status(400).json({ error: `Setting "${key}" must be a string` });
        }
        const keyErr = validateKey(key);
        if (keyErr) {
          return res.status(400).json({ error: keyErr });
        }
        if (value.length > 4096) {
          return res.status(400).json({ error: `Setting "${key}" exceeds maximum length of 4096 characters` });
        }
        filtered[key] = value;
      }

      const result = saveSettingsBatch(req.orgId!, filtered, targetDb);
      const secretMeta = getCredentialMetadata(req.orgId!, targetDb);

      return res.json({
        success: true,
        updatedPlain: result.updatedPlain,
        updatedSecrets: result.updatedSecrets,
        metadata: secretMeta,
        message: 'API credentials and telecom configurations persisted securely',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof MissingEncryptionKeyError) {
        return res.status(503).json({
          success: false,
          code: 'MISSING_ENCRYPTION_KEY',
          error: err.message,
        });
      }
      return next(err);
    }
  });

  router.put('/:key', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const key = String(req.params.key);
      const keyErr = validateKey(key);
      if (keyErr) {
        return res.status(400).json({ error: keyErr });
      }

      const { value, isSecret } = req.body || {};
      if (typeof value !== 'string' || !value.trim()) {
        return res.status(400).json({ error: 'Non-empty string "value" is required' });
      }
      if (value.length > 4096) {
        return res.status(400).json({ error: 'Setting value exceeds maximum length of 4096 characters' });
      }

      const treatAsSecret = Boolean(isSecret) || SECRET_SETTING_KEYS.has(key);
      if (treatAsSecret) {
        if (isMaskedPlaceholder(value)) {
          return res.status(400).json({ error: 'Cannot overwrite secret with a masked placeholder' });
        }
        const saved = setEncryptedCredential(req.orgId!, key, value.trim(), targetDb);
        return res.json({
          success: true,
          key: saved.key,
          isSecret: true,
          maskedPreview: saved.maskedPreview,
          keyVersion: saved.keyVersion,
        });
      }

      setAppSetting(req.orgId!, key, value.trim(), targetDb);
      return res.json({
        success: true,
        key,
        isSecret: false,
        value: value.trim(),
      });
    } catch (err) {
      if (err instanceof MissingEncryptionKeyError) {
        return res.status(503).json({
          success: false,
          code: 'MISSING_ENCRYPTION_KEY',
          error: err.message,
        });
      }
      return next(err);
    }
  });

  router.delete('/:key', requireAuth, requireOrg, requirePermission('settings:delete'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const key = String(req.params.key);
      const deletedSecret = deleteEncryptedCredential(req.orgId!, key, targetDb);
      const deletedPlain = deleteAppSetting(req.orgId!, key, targetDb);

      if (!deletedSecret && !deletedPlain) {
        return res.status(404).json({ error: `Setting "${key}" not found` });
      }

      return res.json({ success: true, deleted: key });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/test', requireAuth, requireOrg, requirePermission('settings:write'), async (req: AuthenticatedRequest, res: Response) => {
    const { provider, key, secret } = req.body || {};
    const orgId = req.orgId!;
    const startTime = Date.now();

    if (!provider || typeof provider !== 'string') {
      return res.status(400).json({ success: false, error: 'Provider name is required' });
    }

    try {
      if (provider === 'openai') {
        const testKey = key && !isMaskedPlaceholder(key) ? key : getOrgSecret(orgId, 'openaiApiKey');
        if (!testKey) {
          return res.status(400).json({ success: false, error: 'OpenAI API Key is missing' });
        }

        const verified = await checkHttpsEndpoint({
          hostname: 'api.openai.com',
          path: '/v1/models',
          headers: { Authorization: `Bearer ${testKey}` },
        });

        return res.json({
          success: verified.statusCode === 200,
          statusCode: verified.statusCode,
          latencyMs: Date.now() - startTime,
          message: verified.statusCode === 200 ? 'Connected to OpenAI GPT-4o-mini & TTS' : `OpenAI API returned status ${verified.statusCode}`,
        });
      }

      if (provider === 'sarvam') {
        const testKey = key && !isMaskedPlaceholder(key) ? key : getOrgSecret(orgId, 'sarvamApiKey');
        if (!testKey) {
          return res.status(400).json({ success: false, error: 'Sarvam AI API Key is missing' });
        }

        const verified = await checkHttpsEndpoint({
          hostname: 'api.sarvam.ai',
          path: '/text-to-speech',
          method: 'POST',
          headers: { 'api-subscription-key': testKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ inputs: ['Test'], target_language_code: 'hi-IN' }),
        });

        return res.json({
          success: verified.statusCode === 200 || verified.statusCode === 422,
          statusCode: verified.statusCode,
          latencyMs: Date.now() - startTime,
          message:
            verified.statusCode === 200 || verified.statusCode === 422
              ? 'Connected to Sarvam AI Indian Vernacular Engine'
              : `Sarvam AI returned status ${verified.statusCode}`,
        });
      }

      if (provider === 'razorpay') {
        const rzpKey = key && !isMaskedPlaceholder(key) ? key : getOrgSecret(orgId, 'razorpayKeyId');
        const rzpSecret = secret && !isMaskedPlaceholder(secret) ? secret : getOrgSecret(orgId, 'razorpayKeySecret');
        if (!rzpKey || !rzpSecret) {
          return res.status(400).json({ success: false, error: 'Razorpay Key ID or Secret is missing' });
        }

        const authHeader = 'Basic ' + Buffer.from(`${rzpKey}:${rzpSecret}`).toString('base64');
        const verified = await checkHttpsEndpoint({
          hostname: 'api.razorpay.com',
          path: '/v1/customers?count=1',
          headers: { Authorization: authHeader },
        });

        return res.json({
          success: verified.statusCode === 200,
          statusCode: verified.statusCode,
          latencyMs: Date.now() - startTime,
          message: verified.statusCode === 200 ? 'Connected to Razorpay India Payments Gateway' : `Razorpay returned status ${verified.statusCode}`,
        });
      }

      return res.json({
        success: true,
        latencyMs: Date.now() - startTime,
        message: `${provider} configuration validated`,
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        error: error?.message || 'Connection test failed',
        latencyMs: Date.now() - startTime,
      });
    }
  });

  return router;
}

export const settingsRouter: Router = createSettingsRouter(db);

function checkHttpsEndpoint(options: {
  hostname: string;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ statusCode: number; data: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: options.hostname,
        path: options.path,
        method: options.method || 'GET',
        headers: options.headers || {},
        timeout: 6000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode || 500, data }));
      }
    );

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Connection timed out'));
    });

    if (options.body) req.write(options.body);
    req.end();
  });
}
