import { useState, useEffect } from 'react';
import { CreditCard, Check, ShieldCheck, Zap, Wallet, Sparkles, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '../lib/api';

export const BillingModal: React.FC = () => {
  const [balance, setBalance] = useState(500);
  const [selectedPack, setSelectedPack] = useState(5000);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const rechargePacks = [
    { amount: 1000, label: 'Starter Fleet', minutes: '200 call mins', perMin: '₹5.00/min', popular: false, subtitle: 'Ideal for pilot testing' },
    { amount: 5000, label: 'Growth Scale', minutes: '1,000 call mins', perMin: '₹5.00/min', popular: true, bonus: 'Fast-Track DLT Header Approval', subtitle: 'Most chosen by agencies' },
    { amount: 15000, label: 'Enterprise Fleet', minutes: '3,200 call mins', perMin: '₹4.68/min', popular: false, bonus: 'Dedicated SIP Trunk + Account Mgr', subtitle: 'High-volume teams' }
  ];

  const [transactions, setTransactions] = useState<any[]>([]);

  useEffect(() => {
    async function fetchBillingData() {
      const wallet = await api.getWallet();
      if (wallet && typeof wallet.balanceInr === 'number') setBalance(wallet.balanceInr);
      const txs = await api.getTransactions();
      if (Array.isArray(txs)) setTransactions(txs);
    }
    fetchBillingData();
  }, []);

  const handleSimulatePayment = async () => {
    setIsProcessing(true);
    try {
      const packId = selectedPack === 15000 ? 'enterprise_fleet' : selectedPack === 5000 ? 'growth_scale' : 'starter';
      const order = await api.createRazorpayOrder(selectedPack, packId);
      const orderId = order?.orderId || `order_${Date.now()}`;
      const fakePaymentId = `pay_${Date.now()}_razorpay`;

      const verifyRes = await api.verifyPayment(orderId, fakePaymentId, selectedPack);
      if (verifyRes?.newBalanceInr !== undefined) {
        setBalance(verifyRes.newBalanceInr);
      } else {
        setBalance(prev => prev + selectedPack);
      }

      setSuccessMsg(`Successfully added ₹${selectedPack.toLocaleString('en-IN')} to your calling wallet!`);
      setTimeout(() => setSuccessMsg(''), 4000);

      const refreshedTxs = await api.getTransactions();
      if (Array.isArray(refreshedTxs)) setTransactions(refreshedTxs);
    } catch (e) {
      console.warn('Payment failed:', e);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
              Calling Balance & Telecom Billing
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              Razorpay Secured
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Prepaid per-minute telecom billing. No monthly lock-in contracts. Standard ₹5.00/min includes STT, Indian Vernacular TTS, and TRAI carrier trunk fees.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20">
          <ShieldCheck className="w-4 h-4" />
          <span>GST 18% Tax Compliant</span>
        </div>
      </div>

      {/* Wallet Balance Hero Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0D1528] via-[#090E1D] to-[#060810] border border-cyan-500/20 p-6 sm:p-8 shadow-2xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-mono uppercase tracking-wider">
              <Wallet className="w-4 h-4 text-cyan-400" />
              <span>Available Prepaid Calling Balance</span>
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold text-white font-mono flex items-baseline gap-2">
              <span className="text-cyan-400">₹</span>
              <span>{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-300 font-mono">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <Zap className="w-3.5 h-3.5 text-cyan-400" />
                ~{Math.floor(balance / 5.0)} Standard Mins
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                ~{Math.floor(balance / 6.8)} Regional Voice Mins
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end gap-3">
            <div className="text-right">
              <div className="text-[11px] font-mono text-slate-400">Billing Mode</div>
              <div className="text-sm font-bold text-white font-mono">Real-Time Pay-as-you-Go</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-mono text-slate-400">Carrier Trunk Engine</div>
              <div className="text-xs font-mono text-cyan-300">Exotel PRI + WebRTC Hybrid</div>
            </div>
          </div>
        </div>
      </div>

      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        </motion.div>
      )}

      {/* Recharge Packs Grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white font-heading">Select Calling Credit Top-up</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {rechargePacks.map((pack) => {
            const isSelected = selectedPack === pack.amount;
            return (
              <motion.div
                key={pack.amount}
                whileHover={{ scale: 1.01 }}
                onClick={() => setSelectedPack(pack.amount)}
                className={`p-5 rounded-2xl cursor-pointer transition relative border flex flex-col justify-between ${
                  isSelected
                    ? 'bg-cyan-500/[0.08] border-cyan-400 shadow-lg shadow-cyan-500/20'
                    : 'bg-[#090D18] border-white/[0.07] hover:border-white/[0.15]'
                }`}
              >
                {pack.popular && (
                  <span className="absolute -top-2.5 right-4 px-2 py-0.5 rounded-full bg-cyan-500 text-slate-950 font-mono font-bold text-[9px] uppercase tracking-wider">
                    Recommended
                  </span>
                )}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-white font-heading">{pack.label}</span>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      isSelected ? 'border-cyan-400 bg-cyan-400' : 'border-slate-600'
                    }`}>
                      {isSelected && <Check className="w-2.5 h-2.5 text-slate-950" />}
                    </div>
                  </div>

                  <div>
                    <div className="text-2xl font-extrabold text-white font-mono">
                      ₹ {pack.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-cyan-400 font-mono mt-0.5">{pack.minutes} ({pack.perMin})</div>
                  </div>

                  <p className="text-xs text-slate-400">{pack.subtitle}</p>

                  {pack.bonus && (
                    <div className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                      ★ {pack.bonus}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Payment Action Bar */}
      <div className="p-5 rounded-2xl bg-[#090D18] border border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-slate-400">Selected Top-Up Amount</div>
          <div className="text-lg font-bold text-white font-mono">₹ {selectedPack.toLocaleString('en-IN')} + GST</div>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleSimulatePayment}
          disabled={isProcessing}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 transition shadow-lg shadow-cyan-500/25 disabled:opacity-50 font-heading"
        >
          <CreditCard className="w-4 h-4" />
          <span>{isProcessing ? 'Processing Razorpay...' : `Pay ₹${selectedPack.toLocaleString('en-IN')} via UPI / Netbanking`}</span>
        </motion.button>
      </div>

      {/* Transaction History Ledger */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white font-heading">Ledger & Invoices</h3>
        <div className="rounded-2xl bg-[#090D18] border border-white/[0.07] overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 font-mono">
              No transactions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono hover:bg-white/[0.02] transition">
                  <div className="space-y-0.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>{tx.type}</span>
                      <span className="text-[10px] text-slate-500">({tx.id})</span>
                    </div>
                    <div className="text-[11px] text-slate-400">{tx.desc}</div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <span className={`font-bold ${tx.amount.startsWith('+') ? 'text-emerald-400' : 'text-slate-200'}`}>
                      {tx.amount}
                    </span>
                    <span className="text-[10px] text-slate-500">{tx.time}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
