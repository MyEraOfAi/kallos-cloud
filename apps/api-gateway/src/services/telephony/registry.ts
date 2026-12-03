import type { DatabaseSync } from 'node:sqlite';
import { db, getAppSetting, getDecryptedCredential } from '../db.js';
import { ExotelProvider } from './exotel.js';
import { TwilioProvider } from './twilio.js';
import type { TelephonyCredentials, TelephonyProvider, TelephonyProviderName } from './types.js';

export class TelephonyRegistry {
  private providers: Map<TelephonyProviderName, TelephonyProvider>;

  constructor(customProviders?: Partial<Record<TelephonyProviderName, TelephonyProvider>>) {
    this.providers = new Map<TelephonyProviderName, TelephonyProvider>([
      ['exotel', customProviders?.exotel || new ExotelProvider()],
      ['twilio', customProviders?.twilio || new TwilioProvider()],
    ]);
  }

  getProvider(name: TelephonyProviderName): TelephonyProvider {
    const p = this.providers.get(name);
    if (!p) throw new Error(`Unsupported telephony provider: ${name}`);
    return p;
  }

  getOrgCredentials(orgId: string, preferredProvider?: TelephonyProviderName, targetDb: DatabaseSync = db): TelephonyCredentials {
    const configuredDefault = (getAppSetting(orgId, 'telephonyProvider', targetDb) as TelephonyProviderName) || 'exotel';
    const provider = preferredProvider || configuredDefault;

    if (provider === 'exotel') {
      const accountSid = getDecryptedCredential(orgId, 'exotelSid', targetDb) || '';
      const authToken = getDecryptedCredential(orgId, 'exotelToken', targetDb) || '';
      const callerId = getAppSetting(orgId, 'exotelVirtualNumber', targetDb) || '';
      const webhookSecret = getDecryptedCredential(orgId, 'webhookSigningSecret', targetDb) || authToken;
      return { provider: 'exotel', accountSid, authToken, callerId, webhookSecret };
    }

    const accountSid = getDecryptedCredential(orgId, 'twilioSid', targetDb) || '';
    const authToken = getDecryptedCredential(orgId, 'twilioAuthToken', targetDb) || '';
    const callerId = getAppSetting(orgId, 'twilioPhoneNumber', targetDb) || '';
    return { provider: 'twilio', accountSid, authToken, callerId, webhookSecret: authToken };
  }
}

export const defaultTelephonyRegistry = new TelephonyRegistry();
