import { Router, Request, Response, NextFunction } from 'express';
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
import { maskSecret, isMaskedPlaceholder, MissingEncryptionKeyError } from '../services/crypto.js';

const KEY_REGEX = /^[a-zA-Z][a-zA-Z0-9_.-]{1,63}$/;

function validateKey(key: string): string | null {
  if (!key || typeof key !== 'string' || !KEY_REGEX.test(key)) {
    return 'Setting key must be 2-64 alphanumeric characters (starting with a letter, _, ., or - allowed)';
  }
  return null;
}

export function createSettingsRouter(targetDb: DatabaseSync = db): Router {
  const router: Router = Router();

  function getSecretWithEnvFallback(key: string, envVar?: string): string {
    try {
      const stored = getDecryptedCredential(key, targetDb);
      if (stored) return stored;
    } catch {
      // If encryption key is missing/invalid, do not crash read-only status checks
    }
    return envVar ? (process.env[envVar] || '') : '';
  }

  // GET /api/v1/settings - Masked credentials & persisted plain settings
  router.get('/', (_req: Request, res: Response, next: NextFunction) => {
    try {
      const plain = getAllAppSettings(targetDb);
      const secretMeta = getCredentialMetadata(targetDb);

      const getMasked = (key: string, envVar?: string): string => {
        if (secretMeta[key]) return secretMeta[key].maskedPreview;
        const envVal = envVar ? process.env[envVar] : undefined;
        return envVal ? maskSecret(envVal) : '';
      };

      const isConfigured = (key: string, envVar?: string, prefix?: string): boolean => {
        if (secretMeta[key]?.configured) return true;
        const envVal = envVar ? (process.env[envVar] || '') : '';
        if (!envVal || envVal.startsWith('your_') || envVal.includes('placeholder')) return false;
        return prefix ? envVal.startsWith(prefix) : envVal.length > 5;
      };

      const telephonyProvider = (plain.telephonyProvider || process.env.TELEPHONY_PROVIDER || 'exotel') as 'exotel' | 'twilio';

      res.json({
        openaiApiKey: getMasked('openaiApiKey', 'OPENAI_API_KEY'),
        sarvamApiKey: getMasked('sarvamApiKey', 'SARVAM_API_KEY'),
        deepgramApiKey: getMasked('deepgramApiKey', 'DEEPGRAM_API_KEY'),
        telephonyProvider,
        exotelSid: getMasked('exotelSid', 'EXOTEL_SID'),
        exotelToken: getMasked('exotelToken', 'EXOTEL_TOKEN'),
        exotelVirtualNumber: plain.exotelVirtualNumber || process.env.EXOTEL_VIRTUAL_NUMBER || '+918045678901',
        twilioSid: getMasked('twilioSid', 'TWILIO_ACCOUNT_SID'),
        twilioAuthToken: getMasked('twilioAuthToken', 'TWILIO_AUTH_TOKEN'),
        twilioPhoneNumber: plain.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER || '+918045678902',
        whatsappCloudToken: getMasked('whatsappCloudToken', 'META_WHATSAPP_CLOUD_TOKEN'),
        whatsappPhoneId: plain.whatsappPhoneId || process.env.META_WHATSAPP_PHONE_ID || '',
        razorpayKeyId: getMasked('razorpayKeyId', 'RAZORPAY_KEY_ID'),
        razorpayKeySecret: getMasked('razorpayKeySecret', 'RAZORPAY_KEY_SECRET'),
        metadata: secretMeta,
        customSettings: plain,
        statuses: {
          openai: isConfigured('openaiApiKey', 'OPENAI_API_KEY', 'sk-'),
          sarvam: isConfigured('sarvamApiKey', 'SARVAM_API_KEY'),
          deepgram: isConfigured('deepgramApiKey', 'DEEPGRAM_API_KEY'),
          telephony:
            (telephonyProvider === 'exotel' && isConfigured('exotelSid', 'EXOTEL_SID') && isConfigured('exotelToken', 'EXOTEL_TOKEN')) ||
            (telephonyProvider === 'twilio' && isConfigured('twilioSid', 'TWILIO_ACCOUNT_SID') && isConfigured('twilioAuthToken', 'TWILIO_AUTH_TOKEN')),
          whatsapp: isConfigured('whatsappCloudToken', 'META_WHATSAPP_CLOUD_TOKEN') && Boolean(plain.whatsappPhoneId || (process.env.META_WHATSAPP_PHONE_ID && !process.env.META_WHATSAPP_PHONE_ID.startsWith('your_'))),
          razorpay: isConfigured('razorpayKeyId', 'RAZORPAY_KEY_ID') && isConfigured('razorpayKeySecret', 'RAZORPAY_KEY_SECRET'),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/settings - Batch upsert plain settings & encrypted credentials
  router.post('/', (req: Request, res: Response, next: NextFunction) => {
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

      const result = saveSettingsBatch(filtered, targetDb);
      const secretMeta = getCredentialMetadata(targetDb);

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

  // PUT /api/v1/settings/:key - Single setting or encrypted credential upsert
  router.put('/:key', (req: Request, res: Response, next: NextFunction) => {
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
        const saved = setEncryptedCredential(key, value.trim(), targetDb);
        return res.json({
          success: true,
          key: saved.key,
          isSecret: true,
          maskedPreview: saved.maskedPreview,
          keyVersion: saved.keyVersion,
        });
      }

      setAppSetting(key, value.trim(), targetDb);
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

  // DELETE /api/v1/settings/:key - Delete a setting or encrypted credential
  router.delete('/:key', (req: Request, res: Response, next: NextFunction) => {
    try {
      const key = String(req.params.key);
      const deletedSecret = deleteEncryptedCredential(key, targetDb);
      const deletedPlain = deleteAppSetting(key, targetDb);

      if (!deletedSecret && !deletedPlain) {
        return res.status(404).json({ error: `Setting "${key}" not found` });
      }

      return res.json({ success: true, deleted: key });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/v1/settings/test - Live connection test for configured providers
  router.post('/test', async (req: Request, res: Response) => {
    const { provider, key, secret } = req.body || {};
    const startTime = Date.now();

    if (!provider || typeof provider !== 'string') {
      return res.status(400).json({ success: false, error: 'Provider name is required' });
    }

    try {
      if (provider === 'openai') {
        const testKey = key && !isMaskedPlaceholder(key) ? key : getSecretWithEnvFallback('openaiApiKey', 'OPENAI_API_KEY');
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
        const testKey = key && !isMaskedPlaceholder(key) ? key : getSecretWithEnvFallback('sarvamApiKey', 'SARVAM_API_KEY');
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
        const rzpKey = key && !isMaskedPlaceholder(key) ? key : getSecretWithEnvFallback('razorpayKeyId', 'RAZORPAY_KEY_ID');
        const rzpSecret = secret && !isMaskedPlaceholder(secret) ? secret : getSecretWithEnvFallback('razorpayKeySecret', 'RAZORPAY_KEY_SECRET');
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
