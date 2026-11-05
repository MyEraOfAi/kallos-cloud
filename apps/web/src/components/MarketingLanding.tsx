import { useState } from 'react';
import { PhoneCall, Play, Pause, Zap, ArrowRight, CheckCircle2, ShieldCheck, Building2, Landmark, ShoppingBag, Radio } from 'lucide-react';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [selectedLang, setSelectedLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(600);

  const audioDemos = {
    hinglish: {
      agentName: "Priya",
      role: "Real Estate Site Visit Closer",
      accent: "Fluent Metro Hinglish",
      duration: "0:28",
      sampleLine: "Namaste Rahul ji! Main Priya baat kar rahi hoon Banjara Hills Heights se. Aapne 3BHK flat ke liye enquire kiya tha — kya aap Saturday 11 AM site visit plan kar sakte hain?",
      replyLine: "Saturday theek rahega. Location pin WhatsApp par bhej dijiye.",
      outcome: "Site Visit Confirmed · Saturday 11:00 AM"
    },
    telugu: {
      agentName: "Kavya",
      role: "Gated Community Advisor",
      accent: "Natural Telugu Dialect",
      duration: "0:34",
      sampleLine: "Namaskaram Suresh garu! Nenu Kavya, Fortune Real Estate nundi call chestunnanu. 2BHK flat gated community amenities gurinchi enquiry pettaru kada?",
      replyLine: "Avunandi, club house mariyu swimming pool unnayandi.",
      outcome: "Visit Pass Delivered via WhatsApp"
    },
    hindi: {
      agentName: "Vikram",
      role: "Personal Loan Approval Specialist",
      accent: "Urban Hindi",
      duration: "0:25",
      sampleLine: "Namaste Vikas ji! Main Vikram bol raha hoon Apex FinServ se. Aapke personal loan par 10.5% pre-approved rate available hai. Kya main document checklist bhej doon?",
      replyLine: "Haan WhatsApp kar do, main verify karke upload karta hoon.",
      outcome: "Checklist Dispatched Mid-Call"
    },
    tamil: {
      agentName: "Ananya",
      role: "Chennai Tech Parks Advisor",
      accent: "Native Chennai Tamil",
      duration: "0:30",
      sampleLine: "Vanakkam Karthik sir! Naan Ananya, SkyTech Properties le irundhu pesuren. OMR project site visit indha Sunday schedule pannalaama?",
      replyLine: "Kandippa, morning 10 AM-ku visit fix pannunga.",
      outcome: "Sunday 10:00 AM Site Visit Booked"
    }
  };

  const currentDemo = audioDemos[selectedLang];

  return (
    <div className="min-h-screen bg-[#06080e] text-slate-100 ambient-glow relative overflow-x-hidden">
      {/* Top Gradient Progress Accent */}
      <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 fixed top-0 left-0 z-50" />

      {/* Floating Glassmorphic Header */}
      <header className="fixed top-4 left-0 right-0 z-40 max-w-6xl mx-auto px-4">
        <div className="glass-pill rounded-full px-6 py-3 flex items-center justify-between shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-extrabold text-base tracking-tight text-white">KallOS</span>
              <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-widest">Voice</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-slate-300">
            <a href="#features" className="hover:text-emerald-400 transition">Calling Engines</a>
            <a href="#voice-demo" className="hover:text-emerald-400 transition">Voice Simulator</a>
            <a href="#specialists" className="hover:text-emerald-400 transition">Specialists</a>
            <a href="#pricing" className="hover:text-emerald-400 transition">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="px-4 py-2 rounded-full bg-slate-900/90 hover:bg-slate-800 text-xs font-semibold text-slate-200 border border-slate-700 transition"
            >
              Sign In
            </button>
            <button
              onClick={onOpenConsole}
              className="px-5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-emerald-500/25 flex items-center gap-1.5"
            >
              Launch Console <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-36 pb-20 px-4 max-w-6xl mx-auto text-center space-y-8 relative">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold tracking-wide shadow-inner">
          <Zap className="w-3.5 h-3.5" />
          The 18-Second Speed-to-Lead Telecalling Cloud
        </div>

        <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight max-w-4xl mx-auto leading-[1.1]">
          Turn Inbound Web & Meta Leads Into Live Phone Calls In{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
            &lt;18 Seconds
          </span>
        </h1>

        <p className="text-base sm:text-lg md:text-xl text-slate-400 max-w-2xl mx-auto font-normal leading-relaxed">
          Autonomous AI Voice Agents that speak fluent Hinglish, Telugu, Tamil, and Hindi. Never drop a warm buyer while your sales team is busy or after-hours.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <button
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-xl shadow-emerald-500/25 flex items-center gap-2 hover:scale-[1.02]"
          >
            Deploy Your First Agent Free <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="#voice-demo"
            className="px-8 py-4 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-sm transition flex items-center gap-2"
          >
            Hear Sample Calls (Audio)
          </a>
        </div>

        {/* Live Voice Stage Simulator */}
        <div id="voice-demo" className="pt-12">
          <div className="glass-panel rounded-3xl p-6 sm:p-10 max-w-3xl mx-auto shadow-2xl text-left relative overflow-hidden border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-md shadow-emerald-500/10">
                  <Radio className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <div className="font-bold text-base text-white">{currentDemo.agentName} · {currentDemo.role}</div>
                  <div className="text-xs text-emerald-400/90 font-mono flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
                    {currentDemo.accent} · Ultra-Low Latency (&lt;480ms)
                  </div>
                </div>
              </div>

              {/* Language Pills */}
              <div className="flex items-center gap-1 bg-slate-950 p-1.5 rounded-full border border-white/10">
                {(['hinglish', 'telugu', 'hindi', 'tamil'] as const).map(lang => (
                  <button
                    key={lang}
                    onClick={() => {
                      setSelectedLang(lang);
                      setIsPlaying(false);
                    }}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold capitalize transition ${
                      selectedLang === lang
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation Bubbles */}
            <div className="space-y-4 mb-6 font-sans">
              <div className="bg-emerald-950/40 border border-emerald-600/30 rounded-2xl p-4 text-xs sm:text-sm text-emerald-100 rounded-tl-none leading-relaxed">
                <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <span>🤖 AI Telecaller</span> · <span className="text-slate-400 font-mono">{currentDemo.duration}</span>
                </div>
                "{currentDemo.sampleLine}"
              </div>

              <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-4 text-xs sm:text-sm text-slate-200 rounded-tr-none ml-auto max-w-[85%] leading-relaxed">
                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">
                  👤 Prospective Customer
                </div>
                "{currentDemo.replyLine}"
              </div>
            </div>

            {/* Simulated Audio Bar & Outcome Pill */}
            <div className="bg-slate-950/90 rounded-2xl p-4 border border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition shadow-lg shadow-emerald-500/25"
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-slate-950" /> : <Play className="w-4 h-4 fill-slate-950 ml-0.5" />}
                </button>

                {/* Animated Equalizer Waveform */}
                <div className="flex items-center gap-1 h-6 px-2">
                  {[12, 24, 18, 8, 22, 14, 26, 16, 10, 20, 14, 24].map((h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full bg-emerald-400 transition-all duration-300 ${isPlaying ? 'wave-bar' : ''}`}
                      style={{ height: isPlaying ? undefined : `${h * 0.4}px`, animationDelay: `${i * 0.1}s` }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/80 px-3.5 py-1.5 rounded-full border border-emerald-500/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{currentDemo.outcome}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Dialing Engines */}
      <section id="features" className="py-20 px-4 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Three Autonomous Dialing Engines</h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">Engineered to replace slow human manual calling with sub-18s instant execution</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-panel p-8 rounded-3xl space-y-4 hover:border-emerald-500/50 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-bold text-xl group-hover:scale-110 transition">
              ⚡
            </div>
            <h3 className="text-xl font-bold">Instant Inbound Closer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Catches webhooks from Meta Ads, 99acres, and Google Ads. Automatically dials the lead in under 18 seconds while their phone is still in their hand.
            </p>
            <div className="pt-2 text-xs text-emerald-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> 74% higher pickup rate vs manual</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> Autonomous Cal.com appointment booking</div>
            </div>
          </div>

          <div className="glass-panel p-8 rounded-3xl space-y-4 hover:border-cyan-500/50 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center font-bold text-xl group-hover:scale-110 transition">
              📣
            </div>
            <h3 className="text-xl font-bold">Smart Campaign Bulk Dialer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Upload spreadsheets with 5,000+ past or cold leads. Runs up to 100 simultaneous calls with strict TRAI 9 AM–9 PM window compliance and DLT protection.
            </p>
            <div className="pt-2 text-xs text-cyan-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> Answering Machine Detection (AMD)</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> Never billed for ringing or busy calls</div>
            </div>
          </div>

          <div className="glass-panel p-8 rounded-3xl space-y-4 hover:border-purple-500/50 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center font-bold text-xl group-hover:scale-110 transition">
              📞
            </div>
            <h3 className="text-xl font-bold">24/7 Dedicated Receptionist</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Attach a dedicated +91 phone number. Never miss an after-hours buyer, answer complex multi-turn queries, and warm-transfer VIPs to senior sales reps.
            </p>
            <div className="pt-2 text-xs text-purple-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> Unlimited concurrent channel lines</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5" /> Live supervisor whisper & barge-in</div>
            </div>
          </div>
        </div>
      </section>

      {/* Pre-trained Specialist Personas */}
      <section id="specialists" className="py-20 px-4 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Pre-Trained Industry Specialists</h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">Deploy specialized AI telecallers trained on thousands of successful Indian sales calls</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-500 flex items-center justify-center font-bold text-emerald-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-base">Priya</h4>
                  <p className="text-xs text-slate-400">Real Estate Closer</p>
                </div>
              </div>
              <span className="text-xs bg-emerald-950 text-emerald-400 px-3 py-1 rounded-full border border-emerald-700/60 font-semibold">
                71% Visit Rate
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Trained for Indian developers & brokers (Hyderabad, Bengaluru, MMR, NCR). Pre-screens budget (1 Cr+), unit requirements, and locks physical weekend visits.
            </p>
          </div>

          <div className="glass-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-amber-500/20 border border-amber-500 flex items-center justify-center font-bold text-amber-400">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-base">Vikram</h4>
                  <p className="text-xs text-slate-400">Loan & EMI Recovery</p>
                </div>
              </div>
              <span className="text-xs bg-amber-950 text-amber-400 px-3 py-1 rounded-full border border-amber-700/60 font-semibold">
                48% Recovery
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Engineered for NBFCs & Fintech lenders. Respectfully reminds borrowers of overdue installments and drops instant UPI payment QR codes on WhatsApp mid-call.
            </p>
          </div>

          <div className="glass-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-cyan-500/20 border border-cyan-500 flex items-center justify-center font-bold text-cyan-400">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-base">Neha</h4>
                  <p className="text-xs text-slate-400">D2C COD Confirmation</p>
                </div>
              </div>
              <span className="text-xs bg-cyan-950 text-cyan-400 px-3 py-1 rounded-full border border-cyan-700/60 font-semibold">
                -34% RTO Rate
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Eliminates expensive Return to Origin (RTO) freight costs by automatically confirming delivery address and recipient availability for high-ticket COD orders.
            </p>
          </div>
        </div>
      </section>

      {/* Pay-Per-Minute ROI Slider */}
      <section id="pricing" className="py-20 px-4 max-w-4xl mx-auto space-y-8">
        <div className="glass-panel p-8 sm:p-12 rounded-3xl space-y-8 border border-white/10 shadow-2xl">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-extrabold tracking-tight">Pay-Per-Connected-Minute Billing</h2>
            <p className="text-slate-400 text-xs sm:text-sm">No monthly user seats. Never billed for ringing or unanswered calls.</p>
          </div>

          <div className="space-y-4 bg-slate-950/80 p-6 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300 font-semibold">Select Estimated Monthly Call Minutes:</span>
              <span className="font-extrabold text-emerald-400 font-mono text-xl">{minutes.toLocaleString()} mins</span>
            </div>
            <input
              type="range"
              min="200"
              max="10000"
              step="100"
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="w-full accent-emerald-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-slate-950 border border-white/10 space-y-2">
              <div className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">Standard Voice (₹5.00/min)</div>
              <div className="text-3xl font-extrabold text-white">₹ {(minutes * 5).toLocaleString()}</div>
              <p className="text-xs text-slate-400">Metro Hinglish & Urban Hindi. Perfect for national campaign speed-to-lead.</p>
            </div>

            <div className="p-6 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-2 relative overflow-hidden">
              <div className="text-[11px] text-emerald-400 uppercase font-bold tracking-wider">Multi-Lingual Premium (₹6.80/min)</div>
              <div className="text-3xl font-extrabold text-emerald-400">₹ {(minutes * 6.8).toLocaleString()}</div>
              <p className="text-xs text-slate-300">Telugu, Tamil, Kannada, Marathi & native dialects. Zero-shot dialect switching.</p>
            </div>
          </div>

          <div className="text-center pt-4">
            <button
              onClick={onOpenConsole}
              className="px-8 py-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition shadow-xl shadow-emerald-500/25"
            >
              Get Started with 50 Free Minutes →
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-white/10 text-xs text-slate-500 max-w-6xl mx-auto px-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>TRAI TCCCP & DLT Compliance Certified · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 KallOS Cloud Inc. Engineered for high-conversion Indian telecalling.
        </div>
      </footer>
    </div>
  );
};
