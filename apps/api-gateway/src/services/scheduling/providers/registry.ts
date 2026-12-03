import type { CalendarProviderAdapter, CalendarProviderName } from '../types.js';
import { GoogleCalendarProvider } from './googleCalendarProvider.js';
import { CalComProvider } from './calComProvider.js';

export class CalendarProviderRegistry {
  private adapters = new Map<CalendarProviderName, CalendarProviderAdapter>();

  constructor(custom?: Partial<Record<CalendarProviderName, CalendarProviderAdapter>>) {
    this.adapters.set('google', custom?.google || new GoogleCalendarProvider());
    this.adapters.set('calcom', custom?.calcom || new CalComProvider());
  }

  get(provider: CalendarProviderName): CalendarProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new Error(`Unsupported calendar provider: ${provider}`);
    }
    return adapter;
  }
}

export const defaultCalendarRegistry = new CalendarProviderRegistry();
