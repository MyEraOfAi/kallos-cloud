import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Globe, Plus, RefreshCw, XCircle, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';

export const AppointmentsCenter: React.FC = () => {
  const [connections, setConnections] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [policy, setPolicy] = useState<any>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingModal, setBookingModal] = useState<any>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+91');
  const [title, setTitle] = useState('Property Consultation');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [conns, appts, pol] = await Promise.all([
        api.listCalendarConnections(),
        api.listAppointments(),
        api.getSchedulingPolicy(),
      ]);
      setConnections(conns);
      setAppointments(appts);
      setPolicy(pol);
      if (pol?.timezone) setTimezone(pol.timezone);
    } catch (err: any) {
      setError(err?.message || 'Failed to load scheduling data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCheckSlots = async () => {
    setError(null);
    try {
      const today = new Date();
      const start = new Date(today.getTime() + 86_400_000).toISOString().slice(0, 10);
      const end = new Date(today.getTime() + 5 * 86_400_000).toISOString().slice(0, 10);
      const activeConn = connections.find((c) => c.status === 'connected');
      const res = await api.checkSchedulingAvailability({
        startDate: start,
        endDate: end,
        timezone,
        durationMinutes: 30,
        connectionId: activeConn?.id,
      });
      setSlots(res.slots || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to check availability');
    }
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModal) return;
    try {
      const activeConn = connections.find((c) => c.status === 'connected');
      await api.bookAppointment({
        title,
        customerName,
        customerPhone,
        startUtc: bookingModal.startUtc,
        endUtc: bookingModal.endUtc,
        timezone,
        connectionId: activeConn?.id,
        idempotencyKey: `ui_${bookingModal.startUtc}_${customerPhone}`,
      });
      setBookingModal(null);
      setCustomerName('');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Booking failed');
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await api.cancelAppointment(id, 'cancelled_from_dashboard');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Cancellation failed');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-display">
              Calendar & Appointments
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-bold">
              Timezone-Safe
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage Google Calendar & Cal.com connections, working-hour availability, and voice-booked appointments.
          </p>
        </div>

        <button
          onClick={loadAll}
          className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-[#27272A] text-xs font-mono text-slate-200 inline-flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Availability Explorer */}
      <div className="p-5 rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-display">
            <Clock className="w-4 h-4 text-emerald-400" />
            <span>Availability Intelligence</span>
            {policy && (
              <span className="text-[11px] font-mono text-slate-400 font-normal">
                (Min notice: {policy.min_notice_minutes}m • Buffer: {policy.buffer_after_minutes}m)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="bg-[#09090B] border border-[#27272A] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</option>
              <option value="Europe/London">Europe/London</option>
            </select>
            <button
              onClick={handleCheckSlots}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-display"
            >
              Check Open Slots
            </button>
          </div>
        </div>

        {slots.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            {slots.slice(0, 8).map((slot) => (
              <button
                key={slot.startUtc}
                onClick={() => setBookingModal(slot)}
                className="p-2.5 rounded-xl bg-[#09090B] hover:bg-emerald-500/10 border border-[#27272A] hover:border-emerald-500/40 text-left text-xs font-mono transition"
              >
                <div className="text-white font-bold">{slot.startLocal.replace('T', ' ')}</div>
                <div className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                  <Plus className="w-3 h-3" /> Book 30m
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Appointments List */}
      <div className="rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-display">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <span>Scheduled Appointments ({appointments.length})</span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Connected Providers: {connections.filter((c) => c.status === 'connected').length}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs font-mono text-slate-400">Loading appointments...</div>
        ) : appointments.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-slate-500">
            No appointments scheduled yet. Click "Check Open Slots" above to book one.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {appointments.map((appt) => (
              <div key={appt.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-white font-bold font-display text-sm">{appt.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] border ${
                      appt.status === 'confirmed'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                        : appt.status === 'cancelled'
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                    }`}>
                      {appt.status}
                    </span>
                    <span className="text-[10px] text-slate-500 uppercase">{appt.provider}</span>
                  </div>
                  <div className="text-slate-400">
                    {appt.customer_name} • {appt.start_utc} ({appt.timezone})
                  </div>
                </div>

                {appt.status === 'confirmed' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => api.updateAppointmentStatus(appt.id, 'completed').then(loadAll)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Complete
                    </button>
                    <button
                      onClick={() => handleCancel(appt.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/25 inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3 h-3" /> Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Booking Modal */}
      {bookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form onSubmit={handleBookSlot} className="w-full max-w-md bg-[#111113] border border-emerald-500/30 rounded-2xl p-6 space-y-4 text-xs font-mono">
            <h3 className="text-base font-bold text-white font-display">Confirm Appointment</h3>
            <div className="text-slate-400">Slot: {bookingModal.startLocal} ({timezone})</div>
            <input
              required
              placeholder="Appointment Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3 py-2 text-white"
            />
            <input
              required
              placeholder="Customer Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3 py-2 text-white"
            />
            <input
              placeholder="Customer Phone (+91...)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookingModal(null)} className="px-3 py-1.5 text-slate-400">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold">
                Book Slot
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
