import { useState } from 'react';
import { Phone, ArrowRight, Check, Play, Pause, ShieldCheck, Sparkles, Sliders, CheckCircle2 } from 'lucide-react';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [activeLang, setActiveLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(1500);

  const voiceScenarios = {
    hinglish: {
      title: "Real Estate Buyer Qualification",
      speaker: "Priya · Real Estate Closer",
      accent: "Authentic Metro Hinglish",
      dialogue: [
        { role: "agent", text: "Namaste Rahul ji. I'm calling from Horizon Residences regarding your enquiry for our 3BHK flats at Whitefield. Did I catch you at a good time?" },
        { role: "lead", text: "Yes, I was looking at the brochures. What is the all-inclusive starting price?" },
        { role: "agent", text: "The corner 3BHK units start from 1.35 Cr all-inclusive with private terrace access. Would Saturday at 11 AM work for an in-person walkthrough?" }
      ],
      outcome: "Site Visit Confirmed · Saturday 11:00 AM"
    },
    telugu: {
      title: "Gated Community Advisory",
      speaker: "Kavya · Residential Specialist",
      accent: "Native Telugu Dialect",
      dialogue: [
        { role: "agent", text: "Namaskaram Suresh garu. Nenu Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada?" },
        { role: "lead", text: "Avunandi, gated community club house mariyu car parking amenities unnayandi?" },
        { role: "agent", text: "Kandippa unnayandi! Swimming pool, gym anni ready ga unnayandi. Ee weekend direct site visit plan cheddama?" }
      ],
      outcome: "Visit Pass Delivered via WhatsApp"
    },
    hindi: {
      title: "Personal Loan Approval & KYC",
      speaker: "Vikram · Credit Advisor",
      accent: "Urban Hindi",
      dialogue: [
        { role: "agent", text: "Namaste Vikas ji. Main Apex Capital se baat kar raha hoon. Aapke pre-approved business loan ke documentation ke regarding call kiya hai." },
        { role: "lead", text: "Haan batayein, interest rate kitna lagega aur tenure kya hai?" },
        { role: "agent", text: "Aapke profile par 10.75% annual reducing rate hai with 36 months tenure. Main aapke WhatsApp par digital checklist bhej raha hoon." }
      ],
      outcome: "Document Checklist Dispatched"
    },
    tamil: {
      title: "Automobile Test Drive Booking",
      speaker: "Ananya · Client Executive",
      accent: "Native Chennai Tamil",
      dialogue: [
        { role: "agent", text: "Vanakkam Karthik sir. Vertex Motors-la irundhu pesuren. Pudhiya EV SUV test drive-kaaga enquiry pannirundheenga?" },
        { role: "lead", text: "Aama, indha Sunday morning test drive vechikalaama?" },
        { role: "agent", text: "Kandippa sir. Sunday 11 AM-ku slot book pannirukken. Executive ungala direct-a contact pannuvaar." }
      ],
      outcome: "Test Drive Confirmed · Sunday 11 AM"
    },
    kannada: {
      title: "Healthcare Appointment Confirmation",
      speaker: "Sneha · Patient Care",
      accent: "Native Kannada",
      dialogue: [
        { role: "agent", text: "Namaskara Rajesh avare. MedLife Clinic indha call maadta iddeve. Naale doctor consultation confirm maadalu call maadidvi." },
        { role: "lead", text: "Houdu, 4 PM slot confirm aagidya?" },
        { role: "agent", text: "Haudu sir, doctor available iddhaare. Appointment details nimma WhatsApp-ge kalisiddeve." }
      ],
      outcome: "Appointment Token Sent to WhatsApp"
    }
  };

  const currentScenario = voiceScenarios[activeLang];

  return (
    <div className="min-h-screen bg-[#08090d] text-slate-100 gold-glow font-sans relative overflow-x-hidden selection:bg-amber-500/20 selection:text-amber-300">
      {/* Top Hairline Amber Accent */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-amber-500/80 to-transparent fixed top-0 left-0 z-50" />

      {/* Floating Glass Navigation */}
      <header className="fixed top-4 left-0 right-0 z-40 max-w-6xl mx-auto px-4">
        <div className="bg-[#10121a]/90 backdrop-blur-xl border border-white/10 rounded-full px-6 py-3 flex items-center justify-between shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center text-slate-950 font-bold shadow-lg shadow-amber-500/20">
              <Phone className="w-4 h-4 fill-slate-950" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-extrabold text-base tracking-tight text-white">KallOS</span>
              <span className="text-[10px] text-amber-400 font-bold tracking-widest uppercase">Cloud</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-slate-300">
            <a href="#engines" className="hover:text-amber-400 transition">Dialing Engines</a>
            <a href="#studio" className="hover:text-amber-400 transition">Voice Studio</a>
            <a href="#calculator" className="hover:text-amber-400 transition">ROI Calculator</a>
            <a href="#pricing" className="hover:text-amber-400 transition">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 transition"
            >
              Sign In
            </button>
            <button
              onClick={onOpenConsole}
              className="px-5 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-amber-500/25 flex items-center gap-1.5"
            >
              Launch Console <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-36 pb-20 px-6 max-w-5xl mx-auto text-center space-y-8">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold tracking-wide shadow-inner">
          <Sparkles className="w-3.5 h-3.5" />
          Autonomous Telecalling Cloud · Sub-18s Speed-to-Lead
        </div>

        <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.1]">
          Turn Inbound Leads Into Spoken Phone Calls In{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-amber-200 to-yellow-500">
            &lt;18 Seconds
          </span>
        </h1>

        <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto font-normal leading-relaxed">
          Deploy enterprise AI telecallers that speak authentic Hinglish, Telugu, Tamil, and Hindi. Never drop a high-intent buyer again while sales teams are busy or off-duty.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <button
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all shadow-xl shadow-amber-500/25 flex items-center gap-2 hover:scale-[1.02]"
          >
            Start Free Trial (50 Mins Included) <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="#studio"
            className="px-8 py-4 rounded-full bg-[#12141e] hover:bg-[#181c2a] text-slate-200 border border-white/10 font-semibold text-sm transition flex items-center gap-2"
          >
            Test Live Voice Studio
          </a>
        </div>

        {/* Core Stats Row */}
        <div className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto text-left">
          <div className="p-4 rounded-2xl bg-[#10121a] border border-white/5 space-y-1">
            <div className="text-2xl font-extrabold text-white font-mono">&lt; 18s</div>
            <div className="text-xs text-slate-400 font-medium">Speed to Lead</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#10121a] border border-white/5 space-y-1">
            <div className="text-2xl font-extrabold text-amber-400 font-mono">7 Dialects</div>
            <div className="text-xs text-slate-400 font-medium">Indian Regional Speech</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#10121a] border border-white/5 space-y-1">
            <div className="text-2xl font-extrabold text-white font-mono">₹ 5.00</div>
            <div className="text-xs text-slate-400 font-medium">Per Connected Minute</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#10121a] border border-white/5 space-y-1">
            <div className="text-2xl font-extrabold text-emerald-400 font-mono">₹ 0.00</div>
            <div className="text-xs text-slate-400 font-medium">For Unanswered Calls</div>
          </div>
        </div>
      </section>

      {/* Interactive Voice Studio (Hero Demo) */}
      <section id="studio" className="py-16 px-6 max-w-4xl mx-auto">
        <div className="bg-[#10121a] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <div className="text-xs uppercase tracking-wider text-amber-400 font-bold">Interactive Audio Studio</div>
              <h2 className="text-xl font-bold text-white mt-0.5">{currentScenario.title}</h2>
              <div className="text-xs text-slate-400 font-mono mt-0.5">{currentScenario.speaker} · {currentScenario.accent}</div>
            </div>

            {/* Language Pills */}
            <div className="flex items-center gap-1 bg-[#090a0e] p-1.5 rounded-full border border-white/10">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(lang => (
                <button
                  key={lang}
                  onClick={() => {
                    setActiveLang(lang);
                    setIsPlaying(false);
                  }}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold capitalize transition ${
                    activeLang === lang
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {/* Dialogue Transcript */}
          <div className="space-y-3 font-sans">
            {currentScenario.dialogue.map((item, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                  item.role === 'agent'
                    ? 'bg-[#151824] border border-amber-500/25 text-slate-100 rounded-tl-none'
                    : 'bg-[#090a0e] border border-white/10 text-slate-300 rounded-tr-none ml-6'
                }`}
              >
                <div className="text-[10px] uppercase font-bold tracking-wider mb-1 text-amber-400">
                  {item.role === 'agent' ? '🤖 AI Telecaller (KallOS)' : '👤 Prospective Customer'}
                </div>
                "{item.text}"
              </div>
            ))}
          </div>

          {/* Audio Equalizer Bar */}
          <div className="bg-[#090a0e] p-4 rounded-2xl border border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center transition shadow-lg shadow-amber-500/25"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>

              <div className="flex items-center gap-1 h-6 px-2">
                {[12, 24, 18, 8, 22, 14, 26, 16, 10, 20, 14, 24].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-amber-400 transition-all ${isPlaying ? 'audio-bar' : ''}`}
                    style={{ height: isPlaying ? undefined : `${h * 0.4}px`, animationDelay: `${i * 0.1}s` }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/60 px-3.5 py-1.5 rounded-full border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{currentScenario.outcome}</span>
            </div>
          </div>
        </div>
      </section>

      {/* The 3 Calling Engines (Bento Grid) */}
      <section id="engines" className="py-20 px-6 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Three High-Performance Dialing Engines</h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">Calibrated for high-velocity Indian business workflows</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bento-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold text-xl">
              ⚡
            </div>
            <h3 className="text-xl font-bold">Instant Inbound Closer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Catches webhooks from Meta Ads, 99acres, and Google Ads. Automatically dials the lead in under 18 seconds while intent is at its peak.
            </p>
            <div className="pt-2 text-xs text-amber-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> 74% higher connect rate vs manual teams</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Cal.com live appointment booking</div>
            </div>
          </div>

          <div className="bento-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold text-xl">
              📣
            </div>
            <h3 className="text-xl font-bold">Smart Campaign Bulk Dialer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Upload spreadsheets with 5,000+ past or cold leads. Runs up to 100 simultaneous calls with strict TRAI 9 AM–9 PM window compliance and DLT protection.
            </p>
            <div className="pt-2 text-xs text-amber-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Answering Machine Detection (AMD)</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Zero charge for ringing or busy numbers</div>
            </div>
          </div>

          <div className="bento-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center font-bold text-xl">
              📞
            </div>
            <h3 className="text-xl font-bold">24/7 Dedicated Receptionist</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Assign a dedicated +91 phone number. Never miss an after-hours buyer, answer complex multi-turn queries, and warm-transfer VIPs to senior sales reps.
            </p>
            <div className="pt-2 text-xs text-amber-400 font-semibold space-y-1.5">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Unlimited concurrent channel lines</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Live supervisor whisper & barge-in</div>
            </div>
          </div>
        </div>
      </section>

      {/* Unit Economics & ROI Calculator */}
      <section id="calculator" className="py-20 px-6 max-w-4xl mx-auto space-y-8">
        <div className="bento-card p-8 sm:p-12 rounded-3xl space-y-8 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="text-xs uppercase tracking-wider text-amber-400 font-bold flex items-center justify-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> ROI Calculator
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight">Compare AI Telecalling vs. Human Call Center</h2>
            <p className="text-slate-400 text-xs sm:text-sm">See how much you save on salaries, dialers, and dropped lead costs.</p>
          </div>

          <div className="space-y-4 bg-[#090a0e] p-6 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300 font-semibold">Monthly Calling Minutes:</span>
              <span className="font-extrabold text-amber-400 font-mono text-xl">{minutes.toLocaleString()} mins</span>
            </div>
            <input
              type="range"
              min="500"
              max="20000"
              step="500"
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-[#090a0e] border border-white/10 space-y-2">
              <div className="text-xs text-slate-400 uppercase font-bold tracking-wider">Traditional Telecallers</div>
              <div className="text-3xl font-extrabold text-rose-400 font-mono">
                ₹ {(Math.ceil(minutes / 2400) * 22000).toLocaleString()}
              </div>
              <p className="text-xs text-slate-400">
                Requires {Math.ceil(minutes / 2400)} human agents @ ₹22,000/mo salary + manager overhead, absenteeism, and slow 30-minute response lag.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-2">
              <div className="text-xs text-amber-400 uppercase font-bold tracking-wider">KallOS AI Cloud</div>
              <div className="text-3xl font-extrabold text-amber-400 font-mono">
                ₹ {(minutes * 5).toLocaleString()}
              </div>
              <p className="text-xs text-slate-300">
                Instant &lt;18s pickup speed, zero salary, zero attrition, 100% call transcripts, and 24/7 availability.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Table */}
      <section id="pricing" className="py-20 px-6 max-w-4xl mx-auto space-y-10">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-amber-400 font-bold">Transparent Billing</div>
          <h2 className="text-3xl font-extrabold tracking-tight">Pay-Per-Connected-Minute Billing</h2>
          <p className="text-xs sm:text-sm text-slate-400">No monthly user seats. You only pay for connected talk time.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bento-card p-8 rounded-3xl space-y-4">
            <div className="text-xs uppercase font-bold text-slate-400 tracking-wider">Standard Voice</div>
            <div className="text-4xl font-extrabold text-white font-mono">
              ₹ 5.00 <span className="text-xs text-slate-400 font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Metro Hinglish & Urban Hindi. Optimized for high-volume lead qualification and national calling.
            </p>
            <ul className="text-xs text-slate-300 space-y-2 pt-3 border-t border-white/10">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Per-second billing after first 30s</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Zero charge on voicemail/busy calls</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> 50 free minutes on signup</li>
            </ul>
          </div>

          <div className="bento-card p-8 rounded-3xl space-y-4 border-amber-500/50 shadow-xl shadow-amber-500/10 relative">
            <span className="absolute top-5 right-6 text-[10px] font-bold uppercase bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded-full">
              Most Popular
            </span>
            <div className="text-xs uppercase font-bold text-amber-400 tracking-wider">Regional & Multi-Lingual</div>
            <div className="text-4xl font-extrabold text-amber-400 font-mono">
              ₹ 6.80 <span className="text-xs text-slate-400 font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Telugu, Tamil, Kannada, Marathi & regional accents. Fluid code-switching between regional and English.
            </p>
            <ul className="text-xs text-slate-300 space-y-2 pt-3 border-t border-white/10">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Native vernacular accents</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Automated mid-call WhatsApp drop</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-amber-400" /> Real-time supervisor barge-in</li>
            </ul>
          </div>
        </div>

        <div className="text-center pt-2">
          <button
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition shadow-xl shadow-amber-500/25"
          >
            Start Free Trial (No Credit Card Required) →
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-12 px-6 max-w-6xl mx-auto text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
          <span>TRAI TCCCP & DLT-registered telecom integration · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 KallOS Cloud Inc. Engineered for enterprise revenue calling.
        </div>
      </footer>
    </div>
  );
};
