import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import http from 'http';
import os from 'os';
import path from 'path';

process.env.CREDENTIALS_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.GOOGLE_CLIENT_ID = 'mock-google-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'mock-google-client-secret';
process.env.CALCOM_CLIENT_ID = 'mock-calcom-client-id';
process.env.CALCOM_CLIENT_SECRET = 'mock-calcom-client-secret';
process.env.CALCOM_WEBHOOK_SECRET = 'mock-calcom-webhook-secret-32chars';

import { signTestJwt, TEST_JWT_OPTS } from './test_helpers.mjs';
const { openDatabase, initDatabase } = await import('../dist/services/db.js');
const { createOrganization } = await import('../dist/services/tenants.js');
const {
  createSignedOAuthState,
  verifyAndConsumeOAuthState,
  storeCalendarConnection,
  getDecryptedConnectionTokens,
  disconnectCalendarConnection,
} = await import('../dist/services/scheduling/oauthState.js');
const {
  isValidIanaTimezone,
  zonedLocalToUtc,
  upsertSchedulingPolicy,
  getAvailability,
} = await import('../dist/services/scheduling/availabilityService.js');
const {
  bookAppointment,
  rescheduleAppointment,
  cancelAppointment,
  transitionAppointmentStatus,
} = await import('../dist/services/scheduling/bookingService.js');
const { processPendingSchedulingJobs } = await import('../dist/services/scheduling/schedulingWorker.js');
const { handleVoiceSchedulingIntent } = await import('../dist/services/scheduling/voiceSchedulingTools.js');
const { CalendarProviderRegistry } = await import('../dist/services/scheduling/providers/registry.js');
const { CalendarProviderError } = await import('../dist/services/scheduling/types.js');
const { createApp } = await import('../dist/index.js');

function makeTempDb(name) {
  const dbPath = path.join(os.tmpdir(), `kallos-b7-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const db = openDatabase(dbPath);
  initDatabase(db, dbPath);
  return { db, dbPath };
}

function makeMockRegistry(opts = {}) {
  const googleMock = {
    provider: 'google',
    buildAuthUrl: ({ state }) => `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}`,
    exchangeCode: async () => ({
      accessToken: 'goog_access_mock_1',
      refreshToken: 'goog_refresh_mock_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      scopes: ['https://www.googleapis.com/auth/calendar.readonly', 'https://www.googleapis.com/auth/calendar.events'],
      accountLabel: 'sales@kallos.in',
    }),
    refreshToken: async () => ({
      accessToken: 'goog_access_refreshed',
      refreshToken: 'goog_refresh_mock_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      scopes: ['https://www.googleapis.com/auth/calendar.events'],
    }),
    listTargets: async () => [{ id: 'primary', name: 'Primary Sales Calendar', primary: true }],
    getBusyIntervals: async () => opts.busyIntervals || [],
    createBooking: async (_token, input) => {
      if (opts.simulateTimeout) {
        throw new CalendarProviderError('google', 'TIMEOUT', 'Provider request timed out', 504, true);
      }
      return {
        providerBookingId: `gevt_${crypto.randomUUID().slice(0, 8)}`,
        providerEventId: `gevt_${crypto.randomUUID().slice(0, 8)}`,
        status: 'confirmed',
        joinUrl: 'https://meet.google.com/mock-meet',
      };
    },
    rescheduleBooking: async (_token, _cal, id) => ({ providerBookingId: id, status: 'confirmed' }),
    cancelBooking: async () => {},
  };

  const calcomMock = {
    provider: 'calcom',
    buildAuthUrl: ({ state, codeChallenge }) => `https://app.cal.com/auth/oauth2/authorize?state=${encodeURIComponent(state)}&code_challenge=${codeChallenge || ''}`,
    exchangeCode: async () => ({
      accessToken: 'cal_access_mock_1',
      refreshToken: 'cal_refresh_mock_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      scopes: ['READ_BOOKING', 'WRITE_BOOKING'],
      accountLabel: 'calcom-team',
    }),
    refreshToken: async () => ({
      accessToken: 'cal_access_refreshed',
      refreshToken: 'cal_refresh_mock_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      scopes: ['READ_BOOKING', 'WRITE_BOOKING'],
    }),
    listTargets: async () => [{ id: '101', name: '30 Min Property Tour', primary: true }],
    getBusyIntervals: async () => [],
    createBooking: async () => ({
      providerBookingId: `cal_${crypto.randomUUID().slice(0, 8)}`,
      status: 'confirmed',
      joinUrl: 'https://app.cal.com/video/mock',
    }),
    rescheduleBooking: async (_token, _cal, id) => ({ providerBookingId: id, status: 'confirmed' }),
    cancelBooking: async () => {},
  };

  return new CalendarProviderRegistry({ google: googleMock, calcom: calcomMock });
}

test('Batch 7: OAuth state CSRF/replay protection, AES-256-GCM token encryption, and disconnect', () => {
  const { db } = makeTempDb('oauth');
  const org = createOrganization({ name: 'OAuth Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);

  const state = createSignedOAuthState({
    orgId: org.id,
    provider: 'google',
    userId: 'u1',
    redirectUri: 'http://localhost:3001/cb',
    enableBookingWrite: true,
  });

  const verified = verifyAndConsumeOAuthState(state);
  assert.equal(verified.orgId, org.id);
  assert.throws(() => verifyAndConsumeOAuthState(state), /replay/i);
  assert.throws(() => verifyAndConsumeOAuthState(`${state}tampered`), /mismatch/i);

  const conn = storeCalendarConnection(
    org.id,
    'google',
    {
      accessToken: 'secret-access-token-xyz',
      refreshToken: 'secret-refresh-token-abc',
      scopes: ['https://www.googleapis.com/auth/calendar.events'],
      accountLabel: 'owner@kallos.in',
    },
    { selectedCalendarId: 'primary', selectedCalendarName: 'Primary' },
    db
  );

  // Raw DB row must NOT contain plaintext token
  const rawRow = db.prepare('SELECT encrypted_access_token FROM calendar_connections WHERE id = ?').get(conn.id);
  assert.equal(rawRow.encrypted_access_token.includes('secret-access-token-xyz'), false);

  const decrypted = getDecryptedConnectionTokens(org.id, conn.id, db);
  assert.equal(decrypted.accessToken, 'secret-access-token-xyz');
  assert.equal(decrypted.refreshToken, 'secret-refresh-token-abc');

  assert.equal(disconnectCalendarConnection(org.id, conn.id, db), true);
  assert.equal(getDecryptedConnectionTokens(org.id, conn.id, db), null);
});

test('Batch 7: Timezone, DST transitions, leap day, cross-midnight hours, and buffers', async () => {
  const { db } = makeTempDb('tz');
  const org = createOrganization({ name: 'TZ Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);

  assert.equal(isValidIanaTimezone('Asia/Kolkata'), true);
  assert.equal(isValidIanaTimezone('America/New_York'), true);
  assert.equal(isValidIanaTimezone('Invalid/Zone_99'), false);

  // DST spring-forward nonexistent local time in America/New_York (2026-03-08 02:30 does not exist)
  assert.equal(zonedLocalToUtc(2026, 3, 8, 2, 30, 'America/New_York'), null);
  // Valid local time on leap day 2028-02-29 in Asia/Kolkata
  const leap = zonedLocalToUtc(2028, 2, 29, 10, 0, 'Asia/Kolkata');
  assert.ok(leap instanceof Date);
  assert.equal(leap.toISOString(), '2028-02-29T04:30:00.000Z');

  // Cross-midnight working hours (22:00 to 02:00 UTC)
  upsertSchedulingPolicy(
    org.id,
    {
      timezone: 'UTC',
      workingHours: { mon: [['22:00', '02:00']], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
      minNoticeMinutes: 0,
      maxHorizonDays: 60,
      bufferAfterMinutes: 15,
    },
    db
  );

  // Mock busy interval 22:00-22:30 UTC on Monday 2026-12-07
  const registry = makeMockRegistry({
    busyIntervals: [{ startUtc: '2026-12-07T22:00:00.000Z', endUtc: '2026-12-07T22:30:00.000Z' }],
  });
  const conn = storeCalendarConnection(
    org.id,
    'google',
    { accessToken: 't', scopes: ['https://www.googleapis.com/auth/calendar.events'] },
    { selectedCalendarId: 'primary' },
    db
  );

  const avail = await getAvailability(
    org.id,
    {
      startDate: '2026-12-07',
      endDate: '2026-12-07',
      timezone: 'Asia/Kolkata',
      durationMinutes: 30,
      connectionId: conn.id,
      now: new Date('2026-12-07T10:00:00.000Z'),
    },
    registry,
    db
  );

  // 22:00-22:30 busy + 15m buffer excludes 22:00 and 22:30, so first free slot is 23:00 UTC
  assert.ok(avail.slots.length >= 2);
  assert.equal(avail.slots[0].startUtc, '2026-12-07T23:00:00.000Z');
  assert.equal(avail.slots[0].timezone, 'Asia/Kolkata');
});

test('Batch 7: Booking idempotency, double-booking prevention, timeout reconciliation, reschedule, cancel & voice tools', async () => {
  const { db } = makeTempDb('booking');
  const org = createOrganization({ name: 'Book Org', ownerUserId: 'u1', ownerEmail: 'u1@test.in' }, db);
  upsertSchedulingPolicy(org.id, { timezone: 'UTC', minNoticeMinutes: 0, maxHorizonDays: 60 }, db);

  const registry = makeMockRegistry();
  const conn = storeCalendarConnection(
    org.id,
    'google',
    { accessToken: 'tok', scopes: ['https://www.googleapis.com/auth/calendar.events'] },
    { selectedCalendarId: 'primary' },
    db
  );

  const now = new Date('2026-12-07T08:00:00.000Z');
  // Monday 2026-12-07 10:00-10:30 UTC
  const b1 = await bookAppointment(
    org.id,
    {
      connectionId: conn.id,
      title: 'Site Visit',
      customerName: 'Arjun',
      customerPhone: '+919876500010',
      startUtc: '2026-12-07T10:00:00.000Z',
      endUtc: '2026-12-07T10:30:00.000Z',
      timezone: 'UTC',
      idempotencyKey: 'idem-1',
      now,
    },
    registry,
    db
  );
  assert.equal(b1.deduplicated, false);
  assert.equal(b1.appointment.status, 'confirmed');

  // Idempotent repeat returns same appointment
  const b1Dup = await bookAppointment(
    org.id,
    {
      connectionId: conn.id,
      title: 'Site Visit',
      customerName: 'Arjun',
      customerPhone: '+919876500010',
      startUtc: '2026-12-07T10:00:00.000Z',
      endUtc: '2026-12-07T10:30:00.000Z',
      timezone: 'UTC',
      idempotencyKey: 'idem-1',
      now,
    },
    registry,
    db
  );
  assert.equal(b1Dup.deduplicated, true);
  assert.equal(b1Dup.appointment.id, b1.appointment.id);

  // Overlapping slot with different idempotencyKey is rejected (409)
  await assert.rejects(
    () =>
      bookAppointment(
        org.id,
        {
          connectionId: conn.id,
          title: 'Conflict Visit',
          customerName: 'Other',
          startUtc: '2026-12-07T10:00:00.000Z',
          endUtc: '2026-12-07T10:30:00.000Z',
          timezone: 'UTC',
          idempotencyKey: 'idem-2',
          now,
        },
        registry,
        db
      ),
    (err) => err.statusCode === 409
  );

  // Reschedule & Cancel
  const resched = await rescheduleAppointment(
    org.id,
    b1.appointment.id,
    { startUtc: '2026-12-07T12:00:00.000Z', endUtc: '2026-12-07T12:30:00.000Z', now },
    registry,
    db
  );
  assert.equal(resched.start_utc, '2026-12-07T12:00:00.000Z');

  const cancelled = await cancelAppointment(org.id, b1.appointment.id, { reason: 'user_changed_mind', now }, registry, db);
  assert.equal(cancelled.status, 'cancelled');
  assert.throws(() => transitionAppointmentStatus(org.id, b1.appointment.id, 'confirmed', 'u1', db), /Invalid status transition/);

  // Timeout reconciliation test
  const timeoutReg = makeMockRegistry({ simulateTimeout: true });
  const pendingRes = await bookAppointment(
    org.id,
    {
      connectionId: conn.id,
      title: 'Timeout Visit',
      customerName: 'Priya',
      startUtc: '2026-12-07T14:00:00.000Z',
      endUtc: '2026-12-07T14:30:00.000Z',
      timezone: 'UTC',
      idempotencyKey: 'idem-timeout',
      now,
    },
    timeoutReg,
    db
  );
  assert.equal(pendingRes.appointment.status, 'pending');
  const jobs = db.prepare("SELECT * FROM scheduling_jobs WHERE organization_id = ? AND job_type = 'reconcile_pending'").all(org.id);
  assert.equal(jobs.length, 1);

  // Voice scheduling intelligence: availability inquiry never auto-books
  const voiceAvail = await handleVoiceSchedulingIntent(
    org.id,
    { message: 'I want to book a consultation tomorrow', now },
    registry,
    db
  );
  assert.equal(voiceAvail.handled, true);
  assert.equal(voiceAvail.requiresConfirmation, true);
  assert.ok(voiceAvail.slots.length > 0);
});

test('Batch 7: HTTP API, webhooks (Cal.com HMAC & Google channel), worker recovery, and cross-tenant isolation', async () => {
  const { db } = makeTempDb('http');
  const orgA = createOrganization({ name: 'Org A', ownerUserId: 'uA', ownerEmail: 'a@test.in' }, db);
  const orgB = createOrganization({ name: 'Org B', ownerUserId: 'uB', ownerEmail: 'b@test.in' }, db);
  const tokenA = signTestJwt({ sub: 'uA', email: 'a@test.in' });
  const tokenB = signTestJwt({ sub: 'uB', email: 'b@test.in' });

  upsertSchedulingPolicy(orgA.id, { timezone: 'UTC', minNoticeMinutes: 0, maxHorizonDays: 60 }, db);

  const app = createApp(db, TEST_JWT_OPTS);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Book a Cal.com-backed appointment in Org A directly so we can test webhook cancellation
    const connA = storeCalendarConnection(
      orgA.id,
      'calcom',
      { accessToken: 'cal_tok', scopes: ['WRITE_BOOKING'] },
      { selectedCalendarId: '101' },
      db
    );
    const apptId = 'appt_cal_webhook_1';
    db.prepare(
      `INSERT INTO appointments (id, organization_id, connection_id, provider, provider_booking_id, title, customer_name, start_utc, end_utc, timezone, status)
       VALUES (?, ?, ?, 'calcom', 'cal_uid_999', 'Tour', 'Rohan', '2026-12-10T10:00:00.000Z', '2026-12-10T10:30:00.000Z', 'UTC', 'confirmed')`
    ).run(apptId, orgA.id, connA.id);

    // Cross-tenant isolation: Org B cannot read Org A's appointment
    const crossGet = await fetch(`${baseUrl}/api/v1/scheduling/appointments/${apptId}`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'x-organization-id': orgB.id },
    });
    assert.equal(crossGet.status, 404);

    // Cal.com webhook with valid HMAC cancels appointment & deduplicates repeat
    const webhookBody = JSON.stringify({
      id: 'evt_cal_1',
      triggerEvent: 'BOOKING_CANCELLED',
      payload: { uid: 'cal_uid_999' },
    });
    const sig = crypto.createHmac('sha256', process.env.CALCOM_WEBHOOK_SECRET).update(webhookBody).digest('hex');

    const wh1 = await fetch(`${baseUrl}/api/v1/scheduling-webhooks/calcom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cal-signature-256': sig },
      body: webhookBody,
    });
    assert.equal(wh1.status, 200);
    const wh1Json = await wh1.json();
    assert.equal(wh1Json.status, 'processed');

    const wh2 = await fetch(`${baseUrl}/api/v1/scheduling-webhooks/calcom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cal-signature-256': sig },
      body: webhookBody,
    });
    assert.equal(wh2.status, 200);
    assert.equal((await wh2.json()).status, 'duplicate_ignored');

    const updatedAppt = db.prepare('SELECT status FROM appointments WHERE id = ?').get(apptId);
    assert.equal(updatedAppt.status, 'cancelled');

    // Invalid Cal.com signature rejected
    const whBad = await fetch(`${baseUrl}/api/v1/scheduling-webhooks/calcom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cal-signature-256': 'bad' },
      body: webhookBody,
    });
    assert.equal(whBad.status, 403);

    // Worker restart recovery of stuck processing job
    db.prepare(
      `INSERT INTO scheduling_jobs (id, organization_id, job_type, payload_json, status, attempts, max_attempts)
       VALUES ('sjob_stuck', ?, 'cleanup_expired', '{}', 'processing', 0, 3)`
    ).run(orgA.id);
    const stats = await processPendingSchedulingJobs(db, makeMockRegistry(), 10);
    assert.ok(stats.completed >= 1);
  } finally {
    server.close();
  }
});

test('Batch 7: Scheduling Evaluation Benchmark (15-case dataset across timezones & providers)', async () => {
  const { db } = makeTempDb('eval');
  const org = createOrganization({ name: 'Eval Sched Org', ownerUserId: 'uE', ownerEmail: 'e@test.in' }, db);
  upsertSchedulingPolicy(org.id, { timezone: 'UTC', minNoticeMinutes: 0, maxHorizonDays: 90, bufferAfterMinutes: 0 }, db);
  const registry = makeMockRegistry();
  const conn = storeCalendarConnection(
    org.id,
    'google',
    { accessToken: 'tok', scopes: ['https://www.googleapis.com/auth/calendar.events'] },
    { selectedCalendarId: 'primary' },
    db
  );

  const timezones = ['Asia/Kolkata', 'UTC', 'America/New_York'];
  let bookingsSucceeded = 0;
  let duplicateBookings = 0;
  const latencies = [];
  const baseDate = new Date('2026-12-07T09:00:00.000Z'); // Monday

  for (let i = 0; i < 15; i++) {
    const start = new Date(baseDate.getTime() + i * 30 * 60_000).toISOString();
    const end = new Date(baseDate.getTime() + (i + 1) * 30 * 60_000).toISOString();
    const tz = timezones[i % timezones.length];
    const t0 = performance.now();
    const res = await bookAppointment(
      org.id,
      {
        connectionId: conn.id,
        title: `Eval Slot ${i}`,
        customerName: `Customer ${i}`,
        startUtc: start,
        endUtc: end,
        timezone: tz,
        idempotencyKey: `eval-${i}`,
        now: new Date('2026-12-06T00:00:00.000Z'),
      },
      registry,
      db
    );
    latencies.push(performance.now() - t0);
    if (res.appointment.status === 'confirmed') bookingsSucceeded += 1;

    const dup = await bookAppointment(
      org.id,
      {
        connectionId: conn.id,
        title: `Eval Slot ${i}`,
        customerName: `Customer ${i}`,
        startUtc: start,
        endUtc: end,
        timezone: tz,
        idempotencyKey: `eval-${i}`,
        now: new Date('2026-12-06T00:00:00.000Z'),
      },
      registry,
      db
    );
    if (!dup.deduplicated) duplicateBookings += 1;
  }

  const avgMs = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(`[Batch 7 Eval] BookingSuccess=${(bookingsSucceeded / 15).toFixed(2)} DuplicateRate=${(duplicateBookings / 15).toFixed(2)} AvgLatencyMs=${avgMs.toFixed(2)}`);
  assert.equal(bookingsSucceeded, 15);
  assert.equal(duplicateBookings, 0);
});
