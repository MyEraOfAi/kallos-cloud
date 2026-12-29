import { useState, useEffect } from 'react';
import { CreditCard, ShieldCheck, AlertCircle, CheckCircle2, FileText, Gauge, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';

export const BillingModal: React.FC = () => {
  const [plans, setPlans] = useState<any[]>([]);
  const [subData, setSubData] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [billingTab, setBillingTab] = useState<'overview' | 'statement' | 'settings'>('overview');

  const loadBilling = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pList, sData, invData] = await Promise.all([
        api.getBillingPlans(),
        api.getBillingSubscription(),
        api.getBillingInvoices(),
      ]);
      setPlans(pList);
      setSubData(sData);
      setInvoices(invData?.invoices || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load billing details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBilling();
  }, []);

  const handleUpgrade = async (planCode: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      const checkout = await api.initiatePlanCheckout(planCode, 'subscription');
      setStatusMsg(
        `Checkout initiated (${checkout.providerSubscriptionId}). Complete payment in Razorpay Checkout (${checkout.currency} ${(checkout.amountMinor / 100).toLocaleString('en-IN')}).`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to initiate Razorpay checkout');
    }
  };

  const handleCancel = async () => {
    setError(null);
    try {
      await api.cancelBillingSubscription(true);
      setStatusMsg('Subscription cancellation scheduled at period end.');
      await loadBilling();
    } catch (err: any) {
      setError(err?.message || 'Failed to schedule cancellation');
    }
  };

  const subscription = subData?.subscription;
  const activePlan = subData?.plan;
  const usageMap = subData?.usage || {};

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-display">
              Credits, Usage &amp; Billing
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-bold tracking-wider">
              Razorpay Verified
            </span>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-1 font-mono-code">
            1 credit = ₹1 · Billed in 30-second blocks · ₹0 for unanswered/busy calls · Custom volume rates as low as ₹3.50/min.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111113] border border-[#27272A] text-xs font-mono-code">
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`tactile-btn px-2.5 py-1 rounded-lg ${currency === 'INR' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA]'}`}
            >
              ₹ INR
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`tactile-btn px-2.5 py-1 rounded-lg ${currency === 'USD' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA]'}`}
            >
              $ USD
            </button>
          </div>
          <button
            onClick={loadBilling}
            className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-[#27272A] text-xs font-mono text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20">
            <ShieldCheck className="w-4 h-4" />
            <span>30s Block Ledger</span>
          </div>
        </div>
      </div>

      {/* Billing Sub-Tabs & Per-Minute Unit Rate Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-3">
        <div className="flex items-center gap-1 text-xs font-mono-code">
          {[
            { id: 'overview', label: 'Overview & Plans' },
            { id: 'statement', label: 'Spending by Employee' },
            { id: 'settings', label: 'Credit Bill Settings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBillingTab(t.id as typeof billingTab)}
              className={`tactile-btn px-3.5 py-1.5 rounded-lg transition ${
                billingTab === t.id ? 'bg-[#18181B] text-[#FAFAFA] border border-[#27272A] font-semibold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-code text-[#A1A1AA] tabular-nums">
          <span>Standard: <strong className="text-[#FAFAFA]">{currency === 'INR' ? '₹5.00/min' : '$0.06/min'}</strong></span>
          <span>·</span>
          <span>Premium: <strong className="text-[#FAFAFA]">{currency === 'INR' ? '₹6.80/min' : '$0.08/min'}</strong></span>
          <span>·</span>
          <span>Enterprise: <strong className="text-emerald-400">{currency === 'INR' ? '₹3.50/min' : '$0.04/min'}</strong></span>
        </div>
      </div>

      {billingTab === 'statement' && (
        <div className="rounded-2xl bg-[#111113] border border-[#27272A] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#27272A] flex items-center justify-between">
            <span className="font-display text-sm font-semibold text-[#FAFAFA]">Spending by AI Employee (30-Second Blocks)</span>
            <span className="text-[11px] font-mono-code text-emerald-400">₹0 for unanswered calls</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono-code">
              <thead className="bg-[#09090B] text-[#71717A] border-b border-[#27272A]">
                <tr>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Voice Tier</th>
                  <th className="p-3.5 text-right">Calls</th>
                  <th className="p-3.5 text-right">Minutes</th>
                  <th className="p-3.5 text-right">Spent ({currency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]">
                {[
                  { name: 'Priya (Real Estate Closer)', tier: 'Standard (₹5/min)', calls: 0, mins: '0.0', inr: '₹0.00', usd: '$0.00' },
                  { name: 'Kavya (Telugu Specialist)', tier: 'Regional (₹6.8/min)', calls: 0, mins: '0.0', inr: '₹0.00', usd: '$0.00' },
                  { name: 'Vikram (BFSI Advisor)', tier: 'Standard (₹5/min)', calls: 0, mins: '0.0', inr: '₹0.00', usd: '$0.00' },
                ].map((row) => (
                  <tr key={row.name} className="hover:bg-[#18181B]/60 tabular-nums">
                    <td className="p-3.5 text-[#FAFAFA] font-medium">{row.name}</td>
                    <td className="p-3.5 text-[#A1A1AA]">{row.tier}</td>
                    <td className="p-3.5 text-right text-[#A1A1AA]">{row.calls}</td>
                    <td className="p-3.5 text-right text-[#A1A1AA]">{row.mins}</td>
                    <td className="p-3.5 text-right text-emerald-400 font-semibold">{currency === 'INR' ? row.inr : row.usd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {billingTab === 'settings' && (
        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-4">
          <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Credit Bill &amp; Low-Balance Alert Settings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono-code">
            <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] space-y-1">
              <div className="text-[#A1A1AA]">Billing Increment</div>
              <div className="text-[#FAFAFA] font-semibold">30-Second Connected Blocks</div>
            </div>
            <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] space-y-1">
              <div className="text-[#A1A1AA]">Auto-Topup / Low-Balance Threshold</div>
              <div className="text-emerald-400 font-semibold">{currency === 'INR' ? 'Alert below ₹250' : 'Alert below $3.00'}</div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {!loading && subscription && (
        <div className="p-5 rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-slate-400">Current Organization Plan</div>
            <div className="flex items-center gap-2.5">
              <span className="text-xl font-extrabold text-white font-display">{activePlan?.name || 'Free Sandbox'}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase border ${
                subscription.status === 'active' || subscription.status === 'trialing'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
              }`}>
                {subscription.status}
              </span>
              {subscription.cancel_at_period_end === 1 && (
                <span className="text-[10px] font-mono text-rose-300">(Cancels at period end)</span>
              )}
            </div>
            <div className="text-xs font-mono text-slate-400">
              Period: {new Date(subscription.current_period_start).toLocaleDateString()} – {new Date(subscription.current_period_end).toLocaleDateString()}
            </div>
          </div>

          {subscription.status === 'active' && !subscription.cancel_at_period_end && (
            <button
              onClick={handleCancel}
              className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-mono"
            >
              Cancel at Period End
            </button>
          )}
        </div>
      )}

      {/* Usage Meters */}
      {Object.keys(usageMap).length > 0 && (
        <div className="p-5 rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-display">
            <Gauge className="w-4 h-4 text-emerald-400" />
            <span>Plan Usage & Entitlements</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.entries(usageMap)
              .filter(([, u]: any) => u.limit !== null)
              .map(([code, u]: any) => {
                const pct = u.limit > 0 ? Math.min(100, Math.round((u.currentUsage / u.limit) * 100)) : 0;
                return (
                  <div key={code} className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">{code}</span>
                      <span className="text-white font-bold">{u.currentUsage} / {u.limit}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Plan Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {plans.map((p) => {
          const price = p.prices?.[0];
          const isCurrent = activePlan?.code === p.code;
          return (
            <div key={p.id} className="p-5 rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="text-sm font-bold text-white font-display">{p.name}</div>
                <div className="text-2xl font-extrabold text-emerald-300 font-mono">
                  {price && price.amount_minor > 0 ? `₹${(price.amount_minor / 100).toLocaleString('en-IN')}/mo` : 'Free'}
                </div>
                <p className="text-xs text-slate-400">{p.description}</p>
                <div className="text-[11px] font-mono text-slate-300 space-y-1 pt-2 border-t border-[#27272A]">
                  <div>• {p.entitlements.voice_agents} Voice Agents</div>
                  <div>• {p.entitlements.monthly_call_minutes} Call mins/mo</div>
                  <div>• {p.entitlements.knowledge_base_documents} KB docs</div>
                </div>
              </div>
              <button
                disabled={isCurrent || p.code === 'free'}
                onClick={() => handleUpgrade(p.code)}
                className={`w-full py-2 rounded-xl text-xs font-bold font-display flex items-center justify-center gap-1.5 ${
                  isCurrent
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 cursor-default'
                    : p.code === 'free'
                      ? 'bg-white/[0.04] text-slate-500 cursor-default'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{isCurrent ? 'Current Plan' : p.code === 'free' ? 'Baseline' : 'Subscribe via Razorpay'}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Invoices */}
      <div className="rounded-2xl bg-[#0A0E1A]/90 border border-[#27272A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center gap-2 text-sm font-bold text-white font-display">
          <FileText className="w-4 h-4 text-emerald-400" />
          <span>Invoices ({invoices.length})</span>
        </div>
        {invoices.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-slate-500">No paid invoices issued yet.</div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {invoices.map((inv) => (
              <div key={inv.id} className="p-4 flex items-center justify-between text-xs font-mono">
                <div>
                  <div className="text-white font-bold">{inv.invoice_number}</div>
                  <div className="text-slate-400">{new Date(inv.issued_at).toLocaleString()}</div>
                </div>
                <div className="text-right">
                  <div className="text-emerald-400 font-bold">
                    {inv.currency} {(inv.total_minor / 100).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase">{inv.invoice_status}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
