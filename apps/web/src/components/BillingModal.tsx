import { useState } from 'react';
import { CreditCard, CheckCircle2, Zap, ShieldCheck } from 'lucide-react';

export const BillingModal: React.FC = () => {
  const [balance, setBalance] = useState(12450);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const rechargePacks = [
    { amount: 1000, label: 'Starter Pack', bonus: '200 mins talk time' },
    { amount: 5000, label: 'Growth Pack (Popular)', bonus: '1,000 mins + Free DLT assist', badge: 'Best Value' },
    { amount: 15000, label: 'Scale Pack', bonus: '3,200 mins + Dedicated Account Mgr' }
  ];

  const handleSimulatePayment = (amount: number) => {
    setIsProcessing(true);
    setTimeout(() => {
      setBalance(prev => prev + amount);
      setIsProcessing(false);
      setSuccessMsg(`Successfully credited ₹ ${amount.toLocaleString()} to your wallet!`);
      setTimeout(() => setSuccessMsg(''), 4000);
    }, 1500);
  };

  return (
    <div className="text-white max-w-4xl mx-auto space-y-8">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-bold tracking-tight">Wallet & Billing</h2>
        <p className="text-xs text-slate-400">Pre-paid balance for connected call minutes and telephone number rentals</p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-950 border border-emerald-500/50 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {successMsg}
        </div>
      )}

      {/* Balance Hero Card */}
      <div className="p-8 rounded-3xl bg-gradient-to-br from-[#101524] to-[#0a0d18] border border-emerald-500/30 shadow-2xl relative overflow-hidden flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="text-xs text-slate-400 uppercase font-bold tracking-wider mb-1">Available Calling Balance</div>
          <div className="text-4xl md:text-5xl font-extrabold text-white font-mono">
            ₹ {balance.toLocaleString()}
          </div>
          <div className="text-xs text-emerald-400 mt-2 flex items-center gap-1.5 font-medium">
            <Zap className="w-3.5 h-3.5" /> Approx. {Math.floor(balance / 5)} standard call minutes remaining
          </div>
        </div>

        <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800 text-xs space-y-1">
          <div className="text-slate-400">Billing Rule:</div>
          <div className="text-slate-200 font-medium">₹ 5.00/min (Standard Hinglish)</div>
          <div className="text-slate-200 font-medium">₹ 6.80/min (Regional Multi-lingual)</div>
          <div className="text-emerald-400 text-[10px] pt-1">Never billed for ringing or unanswered calls</div>
        </div>
      </div>

      {/* Recharge Packs */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold">Instant Wallet Recharge (via Razorpay)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {rechargePacks.map((pack) => (
            <div
              key={pack.amount}
              className={`p-6 rounded-3xl bg-[#10141f] border transition-all flex flex-col justify-between relative ${
                pack.badge ? 'border-emerald-500/60 shadow-lg shadow-emerald-950/40' : 'border-slate-800'
              }`}
            >
              {pack.badge && (
                <span className="absolute -top-3 right-6 text-[10px] font-bold uppercase bg-emerald-500 text-slate-950 px-2.5 py-0.5 rounded-full">
                  {pack.badge}
                </span>
              )}

              <div className="space-y-2">
                <div className="text-xs text-slate-400">{pack.label}</div>
                <div className="text-3xl font-extrabold text-white">₹ {pack.amount.toLocaleString()}</div>
                <div className="text-xs text-slate-300 font-medium pt-1">{pack.bonus}</div>
              </div>

              <button
                disabled={isProcessing}
                onClick={() => handleSimulatePayment(pack.amount)}
                className="mt-6 w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {isProcessing ? 'Opening Razorpay...' : `Recharge ₹ ${pack.amount.toLocaleString()}`}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Secured via Razorpay Payment Gateway (UPI, Netbanking, Cards, Corporate GST invoice)</span>
        </div>
      </div>
    </div>
  );
};
