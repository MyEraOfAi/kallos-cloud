import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../services/db.js';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
  createOrgMiddleware,
  requirePermission,
} from '../middleware/auth.js';
import type { JwtVerificationOptions } from '../services/jwt.js';
import {
  createSignedOAuthState,
  disconnectCalendarConnection,
  generatePkcePair,
  getDecryptedConnectionTokens,
  sanitizeConnectionRow,
  storeCalendarConnection,
  verifyAndConsumeOAuthState,
} from '../services/scheduling/oauthState.js';
import { CalendarProviderRegistry, defaultCalendarRegistry } from '../services/scheduling/providers/registry.js';
import { CalendarProviderError, CalendarProviderName } from '../services/scheduling/types.js';
import {
  getAvailability,
  getOrCreateDefaultPolicy,
  upsertSchedulingPolicy,
} from '../services/scheduling/availabilityService.js';
import {
  AppointmentStatus,
  bookAppointment,
  cancelAppointment,
  rescheduleAppointment,
  transitionAppointmentStatus,
} from '../services/scheduling/bookingService.js';
import { processPendingSchedulingJobs } from '../services/scheduling/schedulingWorker.js';

export interface SchedulingRouterOptions {
  targetDb?: DatabaseSync;
  jwtOpts?: JwtVerificationOptions;
  registry?: CalendarProviderRegistry;
}

export function createSchedulingRouter(options: SchedulingRouterOptions = {}): Router {
  const router: Router = Router();
  const targetDb = options.targetDb || db;
  const registry = options.registry || defaultCalendarRegistry;
  const requireAuth = createAuthMiddleware(options.jwtOpts || {});
  const requireOrg = createOrgMiddleware(targetDb);

  // 1. Connections List (never returns tokens)
  router.get('/connections', requireAuth, requireOrg, requirePermission('settings:read'), (req: AuthenticatedRequest, res: Response) => {
    const rows = targetDb
      .prepare('SELECT * FROM calendar_connections WHERE organization_id = ? ORDER BY created_at DESC')
      .all(req.orgId!) as Record<string, any>[];
    return res.json({ connections: rows.map(sanitizeConnectionRow) });
  });

  // 2. OAuth Start
  router.post('/oauth/:provider/start', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const provider = String(req.params.provider) as CalendarProviderName;
      if (provider !== 'google' && provider !== 'calcom') {
        return res.status(400).json({ error: 'Unsupported calendar provider' });
      }
      const { redirectUri, enableBookingWrite = true } = req.body || {};
      const defaultRedirect =
        provider === 'google'
          ? process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/v1/scheduling/oauth/google/callback'
          : process.env.CALCOM_REDIRECT_URI || 'http://localhost:3001/api/v1/scheduling/oauth/calcom/callback';
      const resolvedRedirect = String(redirectUri || defaultRedirect);

      const pkce = provider === 'calcom' ? generatePkcePair() : undefined;
      const state = createSignedOAuthState({
        orgId: req.orgId!,
        provider,
        userId: req.user?.userId || 'unknown',
        redirectUri: resolvedRedirect,
        enableBookingWrite: Boolean(enableBookingWrite),
        codeVerifier: pkce?.codeVerifier,
      });

      const authUrl = registry.get(provider).buildAuthUrl({
        state,
        redirectUri: resolvedRedirect,
        enableBookingWrite: Boolean(enableBookingWrite),
        codeChallenge: pkce?.codeChallenge,
      });

      return res.json({ authUrl, state, provider });
    } catch (err: any) {
      if (err instanceof CalendarProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  // 3. OAuth Callback (validates CSRF state & exchanges code server-side)
  router.get('/oauth/:provider/callback', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const provider = String(req.params.provider) as CalendarProviderName;
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !state) {
        return res.status(400).json({ error: 'Missing code or state parameter' });
      }

      const payload = verifyAndConsumeOAuthState(state);
      if (payload.provider !== provider) {
        return res.status(400).json({ error: 'OAuth provider mismatch' });
      }

      const adapter = registry.get(provider);
      const tokens = await adapter.exchangeCode({
        code,
        redirectUri: payload.redirectUri,
        codeVerifier: payload.codeVerifier,
      });

      let selectedTarget: { selectedCalendarId?: string; selectedCalendarName?: string } = {};
      try {
        const targets = await adapter.listTargets(tokens.accessToken);
        const primary = targets.find((t) => t.primary) || targets[0];
        if (primary) {
          selectedTarget = { selectedCalendarId: primary.id, selectedCalendarName: primary.name };
        }
      } catch {
        // Non-fatal if calendar listing fails right after OAuth
      }

      const connection = storeCalendarConnection(payload.orgId, provider, tokens, selectedTarget, targetDb);
      return res.status(201).json({ status: 'connected', connection });
    } catch (err: any) {
      if (err instanceof CalendarProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err?.message?.includes('OAuth state')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  // 4. List Targets & Select Calendar/Event Type
  router.get('/connections/:id/targets', requireAuth, requireOrg, requirePermission('settings:read'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const conn = targetDb
        .prepare('SELECT provider FROM calendar_connections WHERE id = ? AND organization_id = ?')
        .get(id, req.orgId!) as { provider: CalendarProviderName } | undefined;
      if (!conn) return res.status(404).json({ error: 'Calendar connection not found' });

      const tokens = getDecryptedConnectionTokens(req.orgId!, id, targetDb);
      if (!tokens) return res.status(400).json({ error: 'Connection is disconnected or missing tokens' });

      const targets = await registry.get(conn.provider).listTargets(tokens.accessToken);
      return res.json({ targets });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/connections/:id/select-target', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id);
    const { targetId, targetName } = req.body || {};
    if (!targetId) return res.status(400).json({ error: 'targetId is required' });

    const r = targetDb
      .prepare(
        `UPDATE calendar_connections
         SET selected_calendar_id = ?, selected_calendar_name = ?, updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      )
      .run(String(targetId), targetName ? String(targetName) : String(targetId), id, req.orgId!);
    if (Number(r.changes) === 0) return res.status(404).json({ error: 'Calendar connection not found' });

    const updated = targetDb.prepare('SELECT * FROM calendar_connections WHERE id = ?').get(id) as Record<string, any>;
    return res.json({ connection: sanitizeConnectionRow(updated) });
  });

  router.delete('/connections/:id', requireAuth, requireOrg, requirePermission('settings:delete'), async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id);
    const conn = targetDb
      .prepare('SELECT provider FROM calendar_connections WHERE id = ? AND organization_id = ?')
      .get(id, req.orgId!) as { provider: CalendarProviderName } | undefined;
    if (!conn) return res.status(404).json({ error: 'Calendar connection not found' });

    const tokens = getDecryptedConnectionTokens(req.orgId!, id, targetDb);
    if (tokens?.accessToken) {
      const adapter = registry.get(conn.provider);
      if (adapter.revokeToken) {
        try {
          await adapter.revokeToken(tokens.accessToken);
        } catch {}
      }
    }
    disconnectCalendarConnection(req.orgId!, id, targetDb);
    return res.json({ disconnected: true });
  });

  // 5. Scheduling Policy & Appointment Types
  router.get('/policy', requireAuth, requireOrg, requirePermission('settings:read'), (req: AuthenticatedRequest, res: Response) => {
    return res.json({ policy: getOrCreateDefaultPolicy(req.orgId!, targetDb) });
  });

  router.put('/policy', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    try {
      const policy = upsertSchedulingPolicy(req.orgId!, req.body || {}, targetDb);
      return res.json({ policy });
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.get('/appointment-types', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const types = targetDb
      .prepare('SELECT * FROM appointment_types WHERE organization_id = ? AND is_active = 1 ORDER BY created_at DESC')
      .all(req.orgId!);
    return res.json({ appointmentTypes: types });
  });

  router.post('/appointment-types', requireAuth, requireOrg, requirePermission('settings:write'), (req: AuthenticatedRequest, res: Response) => {
    const { name, slug, durationMinutes = 30, description, locationType = 'video', providerEventTypeId } = req.body || {};
    if (!name || !slug) return res.status(400).json({ error: 'name and slug are required' });
    const id = `atype_${crypto.randomUUID()}`;
    targetDb
      .prepare(
        `INSERT INTO appointment_types (id, organization_id, name, slug, duration_minutes, description, location_type, provider_event_type_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, req.orgId!, name, slug, Number(durationMinutes) || 30, description || null, locationType, providerEventTypeId || null);
    return res.status(201).json({ appointmentType: targetDb.prepare('SELECT * FROM appointment_types WHERE id = ?').get(id) });
  });

  // 6. Availability Lookup
  router.get('/availability', requireAuth, requireOrg, requirePermission('calls:read'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const startDate = String(req.query.startDate || new Date().toISOString().slice(0, 10));
      const endDate = String(req.query.endDate || startDate);
      const timezone = req.query.timezone ? String(req.query.timezone) : undefined;
      const durationMinutes = req.query.durationMinutes ? Number(req.query.durationMinutes) : 30;
      const connectionId = req.query.connectionId ? String(req.query.connectionId) : undefined;

      const result = await getAvailability(
        req.orgId!,
        { startDate, endDate, timezone, durationMinutes, connectionId },
        registry,
        targetDb
      );
      return res.json(result);
    } catch (err: any) {
      if (err?.message?.includes('Invalid IANA timezone') || err?.message?.includes('Invalid startDate')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  // 7. Appointments CRUD & Lifecycle
  router.get('/appointments', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const rows = targetDb
      .prepare('SELECT * FROM appointments WHERE organization_id = ? ORDER BY start_utc DESC LIMIT 100')
      .all(req.orgId!);
    return res.json({ appointments: rows });
  });

  router.get('/appointments/:id', requireAuth, requireOrg, requirePermission('calls:read'), (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id);
    const appt = targetDb.prepare('SELECT * FROM appointments WHERE id = ? AND organization_id = ?').get(id, req.orgId!);
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });
    const events = targetDb
      .prepare('SELECT * FROM appointment_events WHERE appointment_id = ? AND organization_id = ? ORDER BY created_at ASC')
      .all(id, req.orgId!);
    return res.json({ appointment: appt, events });
  });

  router.post('/appointments', requireAuth, requireOrg, requirePermission('calls:trigger'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const body = req.body || {};
      if (!body.title || !body.customerName || !body.startUtc || !body.endUtc) {
        return res.status(400).json({ error: 'title, customerName, startUtc, and endUtc are required' });
      }
      const result = await bookAppointment(
        req.orgId!,
        {
          ...body,
          timezone: body.timezone || 'Asia/Kolkata',
          actorId: req.user?.userId,
        },
        registry,
        targetDb
      );
      return res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (err: any) {
      if (err instanceof CalendarProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return next(err);
    }
  });

  router.post('/appointments/:id/reschedule', requireAuth, requireOrg, requirePermission('calls:trigger'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const { startUtc, endUtc, timezone } = req.body || {};
      if (!startUtc || !endUtc) return res.status(400).json({ error: 'startUtc and endUtc are required' });
      const updated = await rescheduleAppointment(
        req.orgId!,
        id,
        { startUtc, endUtc, timezone, actorId: req.user?.userId },
        registry,
        targetDb
      );
      if (!updated) return res.status(404).json({ error: 'Appointment not found' });
      return res.json({ appointment: updated });
    } catch (err: any) {
      if (err instanceof CalendarProviderError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err?.message?.includes('cutoff') || err?.message?.includes('Cannot reschedule')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/appointments/:id/cancel', requireAuth, requireOrg, requirePermission('calls:trigger'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const { reason } = req.body || {};
      const updated = await cancelAppointment(
        req.orgId!,
        id,
        { reason, actorId: req.user?.userId },
        registry,
        targetDb
      );
      if (!updated) return res.status(404).json({ error: 'Appointment not found' });
      return res.json({ appointment: updated });
    } catch (err: any) {
      if (err?.message?.includes('cutoff') || err?.message?.includes('Cannot cancel')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.patch('/appointments/:id/status', requireAuth, requireOrg, requirePermission('calls:finalize'), (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id);
      const { status } = req.body || {};
      if (!status) return res.status(400).json({ error: 'status is required' });
      const updated = transitionAppointmentStatus(req.orgId!, id, status as AppointmentStatus, req.user?.userId || 'user', targetDb);
      if (!updated) return res.status(404).json({ error: 'Appointment not found' });
      return res.json({ appointment: updated });
    } catch (err: any) {
      if (err?.message?.includes('Invalid status transition')) {
        return res.status(400).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/jobs/process', requireAuth, requireOrg, requirePermission('calls:finalize'), async (_req: AuthenticatedRequest, res: Response) => {
    const stats = await processPendingSchedulingJobs(targetDb, registry, 20);
    return res.json(stats);
  });

  return router;
}

export const schedulingRouter: Router = createSchedulingRouter();
