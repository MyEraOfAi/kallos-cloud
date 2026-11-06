import { useState, useEffect } from 'react';
import { CreditCard, Check, ShieldCheck, ArrowUpRight, Zap, Receipt, Wallet, Sparkles, Building2, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '../lib/api';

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

  useEffect(() => {
    async function fetchBillingData() {
      const wallet = await api.getWallet();
      if (wallet?.balanceInr) setBalance(wallet.balanceInr);
      const txs = await api.getTransactions();
      if (txs && txs.length > 0) setTransactions(txs);
    }
    fetchBillingData();
  }, []);

  const handleSimulatePayment = async () => {
    setIsProcessing(true);
    try {
      const packId = selectedPack === 15000 ? 'enterprise_fleet' : selectedPack === 5000 ? 'growth_scale' : 'starter';
      const order = await api.createRazorpayOrder(selectedPack, packId);
      const orderId = order?.orderId || `order_${Date.now()}`;
      const fakePaymentId = `pay_${Date.now()}_mock`;

      const verifyRes = await api.verifyPayment(orderId, fakePaymentId, selectedPack);
      if (verifyRes?.newBalanceInr) {
        setBalance(verifyRes.newBalanceInr);
      } else {
        setBalance(prev => prev + selectedPack);
      }

      const newTx = {
        id: `TXN-${Date.now().toString().slice(-4)}`,
        type: 'Razorpay Instant Top-up',
        desc: `Prepaid Calling Credits · Pack ₹ ${selectedPack.toLocaleString('en-IN')}`,
        amount: `+ ₹ ${selectedPack.toLocaleString('en-IN')}.00`,
        time: 'Just now',
        status: 'Completed'
      };
      setTransactions(prev => [newTx, ...prev]);
      setSuccessMsg(`Successfully credited ₹ ${selectedPack.toLocaleString('en-IN')} to your KallOS calling balance! Order ID: ${orderId}`);
    } catch (e) {
      console.warn('Payment execution note:', e);
    } finally {
      setIsProcessing(false);
      setTimeout(() => setSuccessMsg(''), 6000);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 font-sans pb-16">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">Wallet & Calling Credits</h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              Live Billing
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
            Pre-paid micro-ledger deducted in real-time per connected second. Unanswered calls, busy signals, and wrong numbers are <strong className="text-slate-200">never charged</strong>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0C101C] border border-white/[0.07] text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-slate-300 font-medium">Auto-Recharge: <strong className="text-white font-mono">Active (₹ 2,000 threshold)</strong></span>
          </div>
        </div>
      </div>

      {/* Success Notification Alert */}
      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs font-medium flex items-center justify-between shadow-[0_0_20px_-3px_rgba(6,182,212,0.2)]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <span className="text-[11px] font-mono text-cyan-400/80">Ref: RZP_ORDER_{Date.now().toString().slice(-6)}</span>
        </motion.div>
      )}

      {/* Main Balance & Unit Rates Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left: Metallic Wallet Balance Card */}
        <div className="md:col-span-7 rounded-3xl bg-gradient-to-br from-[#0C1120] via-[#090D18] to-[#06080F] border border-white/[0.08] p-7 shadow-2xl relative overflow-hidden flex flex-col justify-between group">
          <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/[0.06] rounded-full blur-3xl pointer-events-none group-hover:bg-cyan-500/[0.1] transition-all duration-700" />

          <div className="relative z-10">
            <div className="flex items-center justify-between mb-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 font-mono">
                <Wallet className="w-4 h-4 text-cyan-400" /> Available Calling Balance
              </span>
              <span className="text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/25 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ledger Live
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight font-mono tabular-nums">
                ₹ {balance.toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-semibold text-cyan-400/90 font-mono">INR</span>
            </div>

            <p className="text-xs text-slate-400 mt-2 font-mono">
              Equivalent to ≈ <strong className="text-slate-200">{(balance / 5).toFixed(0)} minutes</strong> of standard telecalling capacity.
            </p>

            {/* Usage Progress Bar */}
            <div className="mt-6 space-y-2">
              <div className="flex justify-between text-[11px] font-mono text-slate-400">
                <span>Monthly Calling Quota Used</span>
                <span className="text-cyan-400 font-semibold tabular-nums">1,510 / 4,000 mins (37.7%)</span>
              </div>
              <div className="h-2 w-full bg-white/[0.06] rounded-full overflow-hidden p-0.5">
                <div className="h-full bg-gradient-to-r from-cyan-500 via-teal-400 to-iris-400 rounded-full w-[38%]" />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.06] mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 font-mono">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <span>Razorpay 256-Bit TLS Bank Encrypted</span>
            </div>
            <span className="text-[11px] text-slate-500">Auto-settles via UPI / NetBanking</span>
          </div>
        </div>

        {/* Right: Transparent Telephony Unit Rates */}
        <div className="md:col-span-5 rounded-3xl bg-[#090D18] border border-white/[0.07] p-7 space-y-5 shadow-2xl flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 font-mono">
                <Zap className="w-4 h-4 text-cyan-400" /> Micro-Unit Calling Rates
              </h2>
              <span className="text-[10px] font-mono text-cyan-400 font-semibold">TRAI Compliant</span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                <div>
                  <div className="font-bold text-white">Standard Voice Rate</div>
                  <div className="text-[10px] text-slate-400">Metro Hinglish & Urban Hindi</div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-cyan-400 text-sm tabular-nums">₹ 5.00</div>
                  <div className="text-[10px] text-slate-500">/ connected min</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                <div>
                  <div className="font-bold text-white">Regional Dialects</div>
                  <div className="text-[10px] text-slate-400">Telugu, Tamil, Kannada</div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-cyan-400 text-sm tabular-nums">₹ 6.80</div>
                  <div className="text-[10px] text-slate-500">/ connected min</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                <div>
                  <div className="font-bold text-white">Unanswered & Busy Calls</div>
                  <div className="text-[10px] text-slate-400">AMD Filtered Rings</div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-emerald-400 text-sm tabular-nums">₹ 0.00</div>
                  <div className="text-[10px] text-slate-500">Never Charged</div>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 border-t border-white/[0.06] pt-4 font-mono">
            * Calls billed strictly per second after initial 30s connection.
          </div>
        </div>
      </div>

      {/* Instant Recharge Calling Pack Selector */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 font-mono">
            <CreditCard className="w-4 h-4 text-cyan-400" /> Instant Calling Credit Packs
          </h2>
          <span className="text-xs text-slate-400 font-mono">Instant top-up with zero convenience fee</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {rechargePacks.map((pack) => {
            const isSelected = selectedPack === pack.amount;
            return (
              <motion.div
                key={pack.amount}
                whileHover={{ y: -3 }}
                onClick={() => setSelectedPack(pack.amount)}
                className={`p-6 rounded-3xl border transition-all duration-300 cursor-pointer relative overflow-hidden flex flex-col justify-between ${
                  isSelected
                    ? 'bg-[#101524] border-cyan-500/60 shadow-xl shadow-cyan-500/10'
                    : 'bg-[#090D18] border-white/[0.07] hover:border-white/[0.15] hover:bg-[#0E1220]'
                }`}
              >
                {pack.popular && (
                  <span className="absolute top-4 right-4 text-[9px] font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 px-2.5 py-0.5 rounded-full font-mono">
                    Most Popular
                  </span>
                )}

                <div>
                  <div className="text-xs font-mono font-semibold text-slate-400 uppercase tracking-wider">{pack.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{pack.subtitle}</div>

                  <div className="mt-4 flex items-baseline gap-1 font-mono">
                    <span className="text-3xl font-extrabold text-white tracking-tight tabular-nums">
                      ₹ {pack.amount.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-400 font-normal">INR</span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-300 font-mono">
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{pack.minutes}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Effective {pack.perMin}</span>
                    </div>
                    {pack.bonus && (
                      <div className="flex items-center gap-2 text-cyan-300 font-semibold pt-1">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{pack.bonus}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-white/[0.06]">
                  <div className={`w-full py-2.5 rounded-xl text-center text-xs font-bold transition font-heading ${
                    isSelected
                      ? 'bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 shadow-md shadow-cyan-500/20'
                      : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                  }`}>
                    {isSelected ? 'Selected Calling Pack' : 'Choose Pack'}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Pay / Checkout CTA Bar */}
      <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-6 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400 font-bold">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="font-extrabold text-base text-white font-heading">
              Recharge with ₹ {selectedPack.toLocaleString('en-IN')} (Prepaid Calling)
            </div>
            <div className="text-xs text-slate-400 font-mono">
              Auto-dispatches digital GST tax invoice to company email · No hidden maintenance fees
            </div>
          </div>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleSimulatePayment}
          disabled={isProcessing}
          className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition shadow-xl shadow-cyan-500/25 font-heading"
        >
          {isProcessing ? (
            <span>Generating Razorpay Order...</span>
          ) : (
            <>
              <span>Pay ₹ {selectedPack.toLocaleString('en-IN')} & Recharge Calling Balance</span>
              <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
            </>
          )}
        </motion.button>
      </div>

      {/* Invoices & Micro-Transactions Ledger */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2 font-mono">
            <Receipt className="w-4 h-4 text-cyan-400" /> Recent Telephony Invoices & Debits
          </h2>
          <button
            onClick={() => alert('Downloading GST Invoices (.PDF)...')}
            className="text-xs font-mono text-cyan-400 hover:underline flex items-center gap-1"
          >
            Download Tax Invoices (.PDF)
          </button>
        </div>

        <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden shadow-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#06080F] border-b border-white/[0.07] text-slate-400 uppercase font-mono tracking-wider text-[10px]">
              <tr>
                <th className="py-4 px-6">Transaction ID</th>
                <th className="py-4 px-6">Type & Description</th>
                <th className="py-4 px-6">Timestamp</th>
                <th className="py-4 px-6 font-mono">Amount</th>
                <th className="py-4 px-6 text-right">Settlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-slate-200">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-4 px-6 font-mono text-slate-400 font-semibold">{tx.id}</td>
                  <td className="py-4 px-6">
                    <div className="font-bold text-white text-xs font-heading">{tx.type}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tx.desc}</div>
                  </td>
                  <td className="py-4 px-6 text-slate-400 font-mono text-[11px]">{tx.time}</td>
                  <td className="py-4 px-6 font-mono font-bold text-xs tabular-nums">
                    <span className={tx.amount.startsWith('+') ? 'text-emerald-400' : 'text-slate-200'}>
                      {tx.amount}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> {tx.status}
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
