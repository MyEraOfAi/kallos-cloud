import { useState } from 'react';
import { CreditCard, Check, ShieldCheck, ArrowUpRight, Zap, Receipt, Wallet, Sparkles, Building2, CheckCircle2 } from 'lucide-react';

export const BillingModal: React.FC = () => {
  const [balance, setBalance] = useState(12450);
  const [selectedPack, setSelectedPack] = useState(5000);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const rechargePacks = [
    { amount: 1000, label: 'Starter Fleet', minutes: '200 call mins', perMin: '₹5.00/min', popular: false, subtitle: 'Ideal for pilot testing' },
    { amount: 5000, label: 'Growth Scale', minutes: '1,000 call mins', perMin: '₹5.00/min', popular: true, bonus: 'Fast-Track DLT Header Approval', subtitle: 'Most chosen by agencies' },
    { amount: 15000, label: 'Enterprise Fleet', minutes: '3,200 call mins', perMin: '₹4.68/min', popular: false, bonus: 'Dedicated SIP Trunk + Account Mgr', subtitle: 'High-volume teams' }
  ];

  const recentTransactions = [
    { id: 'TXN-9021', type: 'Outbound Call Usage', desc: '14 Calls · Real Estate Instant Lead Qualifier', amount: '- ₹ 84.50', time: '12 mins ago', status: 'Settled' },
    { id: 'TXN-9020', type: 'Inbound Reception', desc: '8 Calls · Dedicated Bangalore Virtual Line', amount: '- ₹ 54.40', time: '1 hr ago', status: 'Settled' },
    { id: 'TXN-9019', type: 'Razorpay Auto-Recharge', desc: 'UPI Auto-debit · Axis Bank · Ref 849102', amount: '+ ₹ 5,000.00', time: 'Yesterday, 4:30 PM', status: 'Completed' },
    { id: 'TXN-9018', type: 'Number Rental', desc: 'Dedicated +91 80 4567 8901 (Monthly recurring)', amount: '- ₹ 649.00', time: '01 Nov 2026', status: 'Settled' }
  ];

  const [transactions, setTransactions] = useState(recentTransactions);

  const handleSimulatePayment = async () => {
    setIsProcessing(true);
    let orderId = `RZP_${Date.now().toString().slice(-6)}`;
    try {
      const res = await fetch('http://localhost:3001/api/v1/billing/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: selectedPack,
          packId: selectedPack === 15000 ? 'enterprise_fleet' : selectedPack === 5000 ? 'growth_scale' : 'starter'
        })
      });
      if (res.ok) {
        const data = await res.json();
        orderId = data.orderId;
      }
    } catch (e) {
      console.warn('Billing API note:', e);
    }

    setBalance(prev => prev + selectedPack);
    const newTx = {
      id: orderId,
      type: 'Razorpay Instant Top-up',
      desc: `Prepaid Calling Credits · Pack ₹ ${selectedPack.toLocaleString('en-IN')}`,
      amount: `+ ₹ ${selectedPack.toLocaleString('en-IN')}.00`,
      time: 'Just now',
      status: 'Completed'
    };
    setTransactions(prev => [newTx, ...prev]);
    setIsProcessing(false);
    setSuccessMsg(`Successfully credited ₹ ${selectedPack.toLocaleString('en-IN')} to your KallOS calling balance! Order ID: ${orderId}`);
    setTimeout(() => setSuccessMsg(''), 6000);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 font-sans pb-16">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Wallet & Calling Credits</h1>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
              Live Billing
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
            Pre-paid micro-ledger deducted in real-time per connected second. Unanswered calls, busy signals, and wrong numbers are <strong className="text-slate-200">never charged</strong>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0F1118] border border-white/[0.08] text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-slate-300 font-medium">Auto-Recharge: <strong className="text-white">Active (₹ 2,000 threshold)</strong></span>
          </div>
        </div>
      </div>

      {/* Success Notification Alert */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-medium flex items-center justify-between shadow-gold-glow animate-fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <span className="text-[11px] font-mono text-amber-400/80">Ref: RZP_ORDER_{Date.now().toString().slice(-6)}</span>
        </div>
      )}

      {/* Main Balance & Unit Rates Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left: Metallic Wallet Balance Card */}
        <div className="md:col-span-7 rounded-3xl bg-gradient-to-br from-[#121520] via-[#0D0F16] to-[#08090D] border border-white/[0.09] p-7 shadow-2xl relative overflow-hidden flex flex-col justify-between group">
          {/* Ambient Lighting Orbs */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/[0.07] rounded-full blur-3xl pointer-events-none group-hover:bg-amber-500/[0.12] transition-all duration-700" />
          <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-amber-400/[0.03] rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center justify-between mb-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" /> Available Calling Balance
              </span>
              <span className="text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/25 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ledger Live
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight font-mono">
                ₹ {balance.toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-semibold text-amber-400/90 font-mono">INR</span>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-300">
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
              <span>
                Capacity: <strong className="text-white font-mono">{Math.floor(balance / 5).toLocaleString('en-IN')} talk minutes</strong> remaining across active lines
              </span>
            </div>
          </div>

          {/* Usage Progress Bar */}
          <div className="mt-8 pt-6 border-t border-white/[0.07] space-y-2 relative z-10">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Current Monthly Burn</span>
              <span className="text-slate-200 font-mono">₹ 4,230 consumed of ₹ 16,680 budgeted</span>
            </div>
            <div className="h-2 w-full bg-white/[0.05] rounded-full overflow-hidden p-0.5 border border-white/[0.05]">
              <div 
                className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300 rounded-full transition-all duration-500 shadow-sm shadow-amber-500/30" 
                style={{ width: '25%' }} 
              />
            </div>
          </div>
        </div>

        {/* Right: Transparent Unit Rates Card */}
        <div className="md:col-span-5 rounded-3xl bg-[#0E1017]/90 backdrop-blur-xl border border-white/[0.08] p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-400" /> Transparent Unit Rates
              </span>
              <span className="text-[10px] text-slate-400 font-mono">TRAI / GST Regulated</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/[0.12] transition">
                <div>
                  <div className="font-semibold text-slate-200">Standard Voice</div>
                  <div className="text-[10px] text-slate-400">Authentic Hinglish & Hindi Closer</div>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-sm text-white">₹ 5.00</span>
                  <span className="text-[10px] text-slate-400 block font-mono">/ min connected</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-amber-500/30 transition">
                <div>
                  <div className="font-semibold text-slate-200">Regional Voice Engines</div>
                  <div className="text-[10px] text-slate-400">Telugu, Tamil, Kannada, Marathi</div>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-sm text-amber-400">₹ 6.80</span>
                  <span className="text-[10px] text-slate-400 block font-mono">/ min connected</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/[0.12] transition">
                <div>
                  <div className="font-semibold text-slate-200">Dedicated Virtual Line</div>
                  <div className="text-[10px] text-slate-400">+91 80 / +91 40 City DID</div>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-sm text-slate-300">₹ 649</span>
                  <span className="text-[10px] text-slate-400 block font-mono">/ month</span>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-2 pt-2 border-t border-white/[0.06]">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Zero charges for ringing, voicemail drops, or call dropouts.</span>
          </div>
        </div>
      </div>

      {/* Instant Recharge Selection */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Instant Balance Top-Up</h2>
            <p className="text-xs text-slate-400">Select a pre-paid allocation to recharge via Razorpay corporate checkout</p>
          </div>
          <span className="text-xs text-amber-400/90 font-medium flex items-center gap-1.5 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Instant auto-activation
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {rechargePacks.map((pack) => {
            const isSelected = selectedPack === pack.amount;
            return (
              <div
                key={pack.amount}
                onClick={() => setSelectedPack(pack.amount)}
                className={`p-6 rounded-3xl border transition-all duration-200 cursor-pointer relative flex flex-col justify-between group ${
                  isSelected
                    ? 'bg-gradient-to-b from-[#181C2A] to-[#11131E] border-amber-500/70 shadow-xl shadow-amber-500/15 -translate-y-1'
                    : 'bg-[#0E1017] border-white/[0.08] hover:border-amber-500/30 hover:bg-[#131622] hover:-translate-y-0.5'
                }`}
              >
                {pack.popular && (
                  <span className="absolute -top-3 right-6 text-[10px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-300 text-slate-950 px-3 py-0.5 rounded-full shadow-lg shadow-amber-500/25">
                    Recommended Scale
                  </span>
                )}

                <div className="space-y-2">
                  <div className="text-xs text-slate-400 font-semibold">{pack.label}</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-white font-mono tracking-tight">
                      ₹ {pack.amount.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">+ GST</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 pt-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>{pack.minutes}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">{pack.subtitle}</div>
                  {pack.bonus && (
                    <div className="text-[11px] font-medium text-amber-400 pt-1.5 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>{pack.bonus}</span>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between text-xs pt-4 border-t border-white/[0.07]">
                  <span className="text-slate-400 font-mono text-[11px]">{pack.perMin}</span>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                    isSelected 
                      ? 'border-amber-400 bg-amber-400 text-slate-950 shadow-sm shadow-amber-500/50' 
                      : 'border-white/[0.15] bg-white/[0.04]'
                  }`}>
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Button Bar */}
        <div className="pt-3 p-4 rounded-2xl bg-[#0E1017] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-amber-400" />
            <span>Supported: UPI (Google Pay, PhonePe, Paytm), Netbanking, Corporate Cards & GST Tax Invoicing</span>
          </div>

          <button
            onClick={handleSimulatePayment}
            disabled={isProcessing}
            className="px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300 hover:from-amber-400 hover:to-amber-200 text-slate-950 font-extrabold text-xs transition-all shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 flex items-center gap-2"
          >
            {isProcessing ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-950 border-t-transparent animate-spin" />
                <span>Authorizing Razorpay Gateway...</span>
              </>
            ) : (
              <>
                <span>Pay ₹ {selectedPack.toLocaleString('en-IN')} & Recharge Calling Balance</span>
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Transaction History Ledger */}
      <div className="space-y-4 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Receipt className="w-4 h-4 text-amber-400" /> Recent Telephony Invoices & Debits
            </h2>
            <p className="text-xs text-slate-400">Itemized ledger of connected talk-time and automatic wallet credits</p>
          </div>
          <button className="text-xs text-amber-400 hover:text-amber-300 font-semibold transition hover:underline">
            Download Tax Invoices (.PDF)
          </button>
        </div>

        <div className="rounded-3xl bg-[#0E1017] border border-white/[0.08] overflow-hidden shadow-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#090B10] border-b border-white/[0.08] text-slate-400 text-[10px] uppercase font-bold tracking-wider">
              <tr>
                <th className="p-4 pl-6">Transaction ID</th>
                <th className="p-4">Type & Description</th>
                <th className="p-4">Timestamp</th>
                <th className="p-4">Amount</th>
                <th className="p-4 pr-6 text-right">Settlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="p-4 pl-6 font-mono font-medium text-slate-300">{tx.id}</td>
                  <td className="p-4">
                    <div className="font-semibold text-slate-100">{tx.type}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tx.desc}</div>
                  </td>
                  <td className="p-4 text-slate-400 font-mono text-[11px]">{tx.time}</td>
                  <td className="p-4 font-mono font-bold text-slate-100">{tx.amount}</td>
                  <td className="p-4 pr-6 text-right">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase ${
                      tx.status === 'Completed' 
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' 
                        : 'bg-white/[0.04] text-slate-300 border border-white/[0.06]'
                    }`}>
                      {tx.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
