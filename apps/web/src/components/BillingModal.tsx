import { useState } from 'react';
import { CreditCard, Check, ShieldCheck, ArrowUpRight, Zap, Receipt, Wallet, Sparkles } from 'lucide-react';

export const BillingModal: React.FC = () => {
  const [balance, setBalance] = useState(12450);
  const [selectedPack, setSelectedPack] = useState(5000);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const rechargePacks = [
    { amount: 1000, label: 'Starter', minutes: '200 call mins', perMin: '₹5.00/min', popular: false },
    { amount: 5000, label: 'Growth Scale', minutes: '1,000 call mins', perMin: '₹5.00/min', popular: true, bonus: '+ DLT Fast-Track' },
    { amount: 15000, label: 'Enterprise Fleet', minutes: '3,200 call mins', perMin: '₹4.68/min', popular: false, bonus: 'Dedicated Account Manager' }
  ];

  const recentTransactions = [
    { id: 'TXN-9021', type: 'Call Usage', desc: '14 Outbound calls · Real Estate Campaign', amount: '- ₹ 84.50', time: '12 mins ago', status: 'Debited' },
    { id: 'TXN-9020', type: 'Call Usage', desc: '8 Inbound reception calls · Bangalore Line', amount: '- ₹ 54.40', time: '1 hr ago', status: 'Debited' },
    { id: 'TXN-9019', type: 'Wallet Top-up', desc: 'Razorpay UPI · Auto-recharge', amount: '+ ₹ 5,000.00', time: 'Yesterday, 4:30 PM', status: 'Success' },
    { id: 'TXN-9018', type: 'Number Rental', desc: 'Dedicated +91 80 4567 8901 (Monthly)', amount: '- ₹ 649.00', time: '01 Nov 2026', status: 'Debited' }
  ];

  const handleSimulatePayment = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setBalance(prev => prev + selectedPack);
      setIsProcessing(false);
      setSuccessMsg(`Successfully credited ₹ ${selectedPack.toLocaleString()} to your calling wallet!`);
      setTimeout(() => setSuccessMsg(''), 4500);
    }, 1200);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 text-slate-100 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Wallet & Calling Credits</h1>
          <p className="text-xs text-slate-400 mt-1">Pre-paid balance deducted in real-time per connected second. Zero charge for unanswered calls.</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Wallet Status: Healthy
          </span>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
          <span className="text-[11px] font-mono text-emerald-400/80">Ref: RZP_ORDER_{Date.now().toString().slice(-6)}</span>
        </div>
      )}

      {/* Main Wallet Hero Card */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left: Metallic Wallet Balance Card */}
        <div className="md:col-span-7 rounded-2xl bg-gradient-to-br from-[#141824] via-[#10131c] to-[#0a0c12] border border-white/[0.09] p-7 shadow-2xl relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" /> Available Calling Balance
              </span>
              <span className="text-xs font-mono text-amber-400/90 bg-amber-400/10 px-2.5 py-0.5 rounded-full border border-amber-400/20">
                Live Ledger
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight font-mono">
                ₹ {balance.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-slate-400 font-medium">INR</span>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-300">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>≈ <strong className="text-white font-mono">{Math.floor(balance / 5).toLocaleString()} minutes</strong> of standard calls</span>
            </div>
          </div>

          {/* Usage Progress Bar */}
          <div className="mt-8 pt-6 border-t border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Billing Cycle Burn (Monthly)</span>
              <span className="text-slate-300 font-mono">₹ 4,230 used of ₹ 16,680</span>
            </div>
            <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-amber-500 to-amber-300 rounded-full" style={{ width: '25%' }} />
            </div>
          </div>
        </div>

        {/* Right: Transparent Unit Rates Card */}
        <div className="md:col-span-5 rounded-2xl bg-[#10131c] border border-white/[0.08] p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs font-semibold text-white uppercase tracking-wider mb-3">Live Unit Rates</div>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-white/[0.05]">
                <span className="text-slate-300">Standard Voice (Hinglish/Hindi)</span>
                <span className="font-mono font-semibold text-white">₹ 5.00 / min</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-white/[0.05]">
                <span className="text-slate-300">Regional (Telugu, Tamil, Kannada)</span>
                <span className="font-mono font-semibold text-amber-400">₹ 6.80 / min</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-white/[0.05]">
                <span className="text-slate-300">Dedicated +91 Line Rental</span>
                <span className="font-mono font-semibold text-slate-300">₹ 649 / mo</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Never billed for ringing, voicemail or wrong numbers.</span>
          </div>
        </div>
      </div>

      {/* Instant Recharge Selection */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recharge Balance</h2>
          <span className="text-xs text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" /> Instant activation via Razorpay
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {rechargePacks.map((pack) => {
            const isSelected = selectedPack === pack.amount;
            return (
              <div
                key={pack.amount}
                onClick={() => setSelectedPack(pack.amount)}
                className={`p-6 rounded-2xl border transition-all cursor-pointer relative flex flex-col justify-between ${
                  isSelected
                    ? 'bg-[#151926] border-amber-500/60 shadow-xl shadow-amber-500/10'
                    : 'bg-[#10131c] border-white/[0.07] hover:border-white/[0.15] hover:bg-[#131622]'
                }`}
              >
                {pack.popular && (
                  <span className="absolute -top-2.5 right-6 text-[10px] font-bold uppercase bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full shadow-md">
                    Most Popular
                  </span>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs text-slate-400 font-medium">{pack.label}</div>
                  <div className="text-2xl font-bold text-white font-mono">₹ {pack.amount.toLocaleString()}</div>
                  <div className="text-xs text-slate-300 font-medium">{pack.minutes}</div>
                  {pack.bonus && (
                    <div className="text-[11px] text-amber-400 font-medium pt-1">{pack.bonus}</div>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between text-xs pt-4 border-t border-white/[0.06]">
                  <span className="text-slate-400">{pack.perMin}</span>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                    isSelected ? 'border-amber-400 bg-amber-400 text-slate-950' : 'border-slate-700 bg-slate-900'
                  }`}>
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Button */}
        <div className="pt-2 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-slate-500" />
            <span>Supports UPI (Google Pay, PhonePe, Paytm), Netbanking, and Cards</span>
          </div>

          <button
            onClick={handleSimulatePayment}
            disabled={isProcessing}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center gap-2"
          >
            {isProcessing ? (
              <>Processing Razorpay Gateway...</>
            ) : (
              <>Proceed to Pay ₹ {selectedPack.toLocaleString()} <ArrowUpRight className="w-4 h-4" /></>
            )}
          </button>
        </div>
      </div>

      {/* Transaction History Ledger */}
      <div className="space-y-4 pt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Receipt className="w-4 h-4 text-slate-400" /> Recent Billing Transactions
          </h2>
          <button className="text-xs text-amber-400 hover:underline">Download Invoices (PDF)</button>
        </div>

        <div className="rounded-2xl bg-[#10131c] border border-white/[0.08] overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0c0e14] border-b border-white/[0.06] text-slate-400 text-[10px] uppercase font-semibold">
              <tr>
                <th className="p-4">Transaction ID</th>
                <th className="p-4">Type & Description</th>
                <th className="p-4">Date</th>
                <th className="p-4">Amount</th>
                <th className="p-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-900/40 transition">
                  <td className="p-4 font-mono text-slate-300">{tx.id}</td>
                  <td className="p-4">
                    <div className="font-medium text-slate-200">{tx.type}</div>
                    <div className="text-[11px] text-slate-400">{tx.desc}</div>
                  </td>
                  <td className="p-4 text-slate-400">{tx.time}</td>
                  <td className="p-4 font-mono font-medium text-slate-200">{tx.amount}</td>
                  <td className="p-4 text-right">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      tx.status === 'Success' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-slate-900 text-slate-300'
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
