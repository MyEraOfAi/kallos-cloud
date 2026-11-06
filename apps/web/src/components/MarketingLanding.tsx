import { useState } from 'react';
import { ArrowRight, Check, Play, Pause, ShieldCheck, Sparkles, Sliders, CheckCircle2, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [activeLang, setActiveLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(2500);

  const voiceScenarios = {
    hinglish: {
      title: "Real Estate Instant Buyer Qualification",
      speaker: "Priya · Real Estate Closer",
      accent: "Metro Hinglish Conversational",
      dialogue: [
        { role: "agent", text: "Namaste Rahul ji. Main Priya bol rahi hoon Horizon Residences Whitefield se. Aapne hamare 3BHK flats ke brochure ke liye enquiry dali thi. Kya aap 2 minute baat kar sakte hain?" },
        { role: "lead", text: "Haan, actually mujhe east-facing corner units ke all-inclusive price janne the." },
        { role: "agent", text: "East-facing 3BHK units 1.35 Crore all-inclusive se shuru hote hain with private deck. Kya Saturday 11:30 AM site walkthrough ke liye convenient rahega?" }
      ],
      outcome: "Site Visit Confirmed · Saturday 11:30 AM"
    },
    telugu: {
      title: "Gated Community Advisory & Site Pass",
      speaker: "Kavya · Residential Specialist",
      accent: "Native Telugu Dialect (AP/TS)",
      dialogue: [
        { role: "agent", text: "Namaskaram Suresh garu. Nenu Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada?" },
        { role: "lead", text: "Avunandi, gated community club house mariyu car parking amenities unnayandi?" },
        { role: "agent", text: "Kandippa unnayandi! Swimming pool, gym anni ready ga unnayandi. Ee weekend direct site visit plan cheddama?" }
      ],
      outcome: "Gate Pass & Location Dispatched via WhatsApp"
    },
    hindi: {
      title: "Instant Business Loan Verification & KYC",
      speaker: "Vikram · Credit Advisor",
      accent: "Urban Standard Hindi",
      dialogue: [
        { role: "agent", text: "Namaste Vikas ji. Main Apex Capital se bol raha hoon. Aapke pre-approved business loan ke documentation ke regarding call kiya hai." },
        { role: "lead", text: "Haan batayein, interest rate kitna lagega aur tenure kya hai?" },
        { role: "agent", text: "Aapke profile par 10.75% reducing interest rate hai with 36 months tenure. Main aapke WhatsApp par instant digital checklist bhej raha hoon." }
      ],
      outcome: "KYC Checklist Delivered to WhatsApp"
    },
    tamil: {
      title: "Automobile Test Drive Booking",
      speaker: "Ananya · Client Executive",
      accent: "Chennai Urban Tamil",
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
      accent: "Bengaluru Kannada",
      dialogue: [
        { role: "agent", text: "Namaskara Rajesh avare. MedLife Clinic indha call maadta iddeve. Naale doctor consultation confirm maadalu call maadidvi." },
        { role: "lead", text: "Houdu, 4 PM slot confirm aagidya?" },
        { role: "agent", text: "Haudu sir, doctor available iddhaare. Appointment details nimma WhatsApp-ge kalisiddeve." }
      ],
      outcome: "Appointment Token Sent to WhatsApp"
    }
  };

  const currentScenario = voiceScenarios[activeLang];

  const handlePlayVoice = () => {
    if (isPlaying) {
      window.speechSynthesis?.cancel();
      setIsPlaying(false);
      return;
    }

    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setIsPlaying(true);

    const firstLine = currentScenario.dialogue[0].text;
    const utterance = new SpeechSynthesisUtterance(firstLine);
    utterance.rate = 1.05;
    const voices = window.speechSynthesis.getVoices();
    const indianVoice = voices.find(v => v.lang.includes('IN') || v.name.includes('India')) || voices[0];
    if (indianVoice) utterance.voice = indianVoice;

    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);

    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 font-sans relative overflow-x-hidden selection:bg-cyan-500/25 selection:text-cyan-200">
      {/* Top Laser Accent Line */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent fixed top-0 left-0 z-50 shadow-[0_0_15px_rgba(6,182,212,0.8)]" />

      {/* Floating Modern Header */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-4 left-0 right-0 z-40 max-w-6xl mx-auto px-4"
      >
        <div className="bg-[#0A0D18]/90 backdrop-blur-2xl border border-white/[0.08] rounded-full px-6 py-3 flex items-center justify-between shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 via-iris-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
              <Zap className="w-4 h-4 fill-white" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-extrabold text-base tracking-tight text-white font-heading">KallOS</span>
              <span className="text-[10px] text-cyan-400 font-mono font-bold tracking-widest uppercase">Cloud</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-slate-300">
            <a href="#engines" className="hover:text-cyan-400 transition-colors">Dialing Engines</a>
            <a href="#studio" className="hover:text-cyan-400 transition-colors">Voice Studio</a>
            <a href="#calculator" className="hover:text-cyan-400 transition-colors">ROI Calculator</a>
            <a href="#pricing" className="hover:text-cyan-400 transition-colors">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-1.5 transition"
            >
              Sign In
            </button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onOpenConsole}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 text-xs font-bold transition shadow-lg shadow-cyan-500/25 flex items-center gap-1.5"
            >
              Launch Console <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* Hero Section */}
      <section className="pt-36 pb-20 px-6 max-w-5xl mx-auto text-center space-y-8 relative">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-gradient-to-tr from-cyan-500/10 via-iris-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 text-xs font-semibold tracking-wide shadow-inner font-mono"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Autonomous Telecalling Mesh · Sub-18s Speed-to-Lead
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.08] font-heading"
        >
          Turn Inbound Leads Into Spoken Phone Calls In{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300">
            &lt;18 Seconds
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto font-normal leading-relaxed"
        >
          Deploy enterprise AI telecallers that speak authentic Hinglish, Telugu, Tamil, and Hindi. Never lose high-intent buyers while sales teams are busy or off-duty.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="flex flex-wrap items-center justify-center gap-4 pt-2"
        >
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 font-bold text-sm transition-all shadow-xl shadow-cyan-500/25 flex items-center gap-2"
          >
            Start Free Trial (50 Mins Included) <ArrowRight className="w-4 h-4" />
          </motion.button>
          <motion.a
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            href="#studio"
            className="px-8 py-4 rounded-full bg-[#0C101C] hover:bg-[#13192B] text-slate-200 border border-white/[0.08] font-semibold text-sm transition flex items-center gap-2"
          >
            Test Live Voice Studio
          </motion.a>
        </motion.div>

        {/* Core Stats Row */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto text-left"
        >
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-white font-mono tabular-nums">&lt; 18s</div>
            <div className="text-xs text-slate-400 font-medium">Speed to Lead</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-cyan-400 font-mono">7 Dialects</div>
            <div className="text-xs text-slate-400 font-medium">Indian Vernacular Speech</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-white font-mono tabular-nums">₹ 5.00</div>
            <div className="text-xs text-slate-400 font-medium">Per Connected Minute</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-emerald-400 font-mono tabular-nums">₹ 0.00</div>
            <div className="text-xs text-slate-400 font-medium">For Unanswered Calls</div>
          </div>
        </motion.div>
      </section>

      {/* Interactive Voice Studio (Hero Demo) */}
      <section id="studio" className="py-16 px-6 max-w-4xl mx-auto">
        <div className="cyber-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div>
              <div className="text-xs uppercase tracking-wider text-cyan-400 font-mono font-bold">Interactive Audio Studio</div>
              <h2 className="text-xl font-bold text-white mt-0.5 font-heading">{currentScenario.title}</h2>
              <div className="text-xs text-slate-400 font-mono mt-0.5">{currentScenario.speaker} · {currentScenario.accent}</div>
            </div>

            {/* Fluid Language Tabs with Framer Motion layoutId */}
            <div className="flex items-center gap-1 bg-[#06080F] p-1.5 rounded-full border border-white/[0.08]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(lang => (
                <button
                  key={lang}
                  onClick={() => {
                    setActiveLang(lang);
                    setIsPlaying(false);
                    window.speechSynthesis?.cancel();
                  }}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
                    activeLang === lang ? 'text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {activeLang === lang && (
                    <motion.div
                      layoutId="activeVoiceTab"
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 shadow-md shadow-cyan-500/20"
                      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{lang}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Dialogue Transcript */}
          <div className="space-y-3 font-sans">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeLang}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-3"
              >
                {currentScenario.dialogue.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      item.role === 'agent'
                        ? 'bg-[#101524] border border-cyan-500/25 text-slate-100 rounded-tl-none shadow-sm'
                        : 'bg-[#080B14] border border-white/[0.07] text-slate-300 rounded-tr-none ml-6'
                    }`}
                  >
                    <div className="text-[10px] uppercase font-bold tracking-wider mb-1 text-cyan-400 font-mono">
                      {item.role === 'agent' ? '🤖 AI Telecaller (KallOS)' : '👤 Prospective Customer'}
                    </div>
                    "{item.text}"
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Audio Equalizer & Spoken Preview Bar */}
          <div className="bg-[#080B14] p-4 rounded-2xl border border-white/[0.07] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handlePlayVoice}
                className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-teal-400 hover:from-cyan-400 hover:to-teal-300 text-slate-950 flex items-center justify-center transition shadow-lg shadow-cyan-500/25"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </motion.button>

              <div className="flex items-center gap-1 h-6 px-2">
                {[12, 24, 18, 8, 22, 14, 26, 16, 10, 20, 14, 24].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full transition-all duration-200 ${
                      isPlaying ? 'bg-cyan-400 animate-pulse' : 'bg-slate-700'
                    }`}
                    style={{
                      height: isPlaying ? `${Math.max(6, (h * (i % 2 === 0 ? 1.2 : 0.8)))}px` : `${h * 0.4}px`
                    }}
                  />
                ))}
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {isPlaying ? 'Synthesizing voice...' : 'Click to hear agent voice'}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/40 px-3.5 py-1.5 rounded-full border border-emerald-500/30 font-mono">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>{currentScenario.outcome}</span>
            </div>
          </div>
        </div>
      </section>

      {/* The 3 Calling Engines (Bento Grid) */}
      <section id="engines" className="py-20 px-6 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-heading">
            Three High-Performance Dialing Engines
          </h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">
            Calibrated for high-velocity Indian business workflows and strict TRAI regulatory compliance
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-3xl space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center font-bold text-xl">
              ⚡
            </div>
            <h3 className="text-xl font-bold font-heading text-white">Instant Inbound Closer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Catches webhooks from Meta Ads, 99acres, and Google Ads. Automatically dials the lead in under 18 seconds while intent is at its peak.
            </p>
            <div className="pt-2 text-xs text-cyan-400 font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> 74% higher connect rate vs manual teams</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Cal.com live appointment booking</div>
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-3xl space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-iris-500/10 border border-iris-500/25 text-iris-400 flex items-center justify-center font-bold text-xl">
              📣
            </div>
            <h3 className="text-xl font-bold font-heading text-white">Smart Campaign Bulk Dialer</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Upload spreadsheets with 5,000+ past or cold leads. Runs up to 100 simultaneous calls with strict TRAI 9 AM–9 PM window compliance and DLT protection.
            </p>
            <div className="pt-2 text-xs text-iris-400 font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Answering Machine Detection (AMD)</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Zero charge for ringing or busy numbers</div>
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-3xl space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center font-bold text-xl">
              📞
            </div>
            <h3 className="text-xl font-bold font-heading text-white">24/7 Dedicated Receptionist</h3>
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
              Assign a dedicated +91 phone number. Never miss an after-hours buyer, answer complex multi-turn queries, and warm-transfer VIPs to senior sales reps.
            </p>
            <div className="pt-2 text-xs text-emerald-400 font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Unlimited concurrent channel lines</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Live supervisor whisper & barge-in</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Unit Economics & ROI Calculator */}
      <section id="calculator" className="py-20 px-6 max-w-4xl mx-auto space-y-8">
        <div className="cyber-panel p-8 sm:p-12 rounded-3xl space-y-8 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="text-xs uppercase tracking-wider text-cyan-400 font-mono font-bold flex items-center justify-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> Unit Economics & ROI Calculator
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight font-heading">
              Compare AI Telecalling vs. Human Call Center
            </h2>
            <p className="text-slate-400 text-xs sm:text-sm">
              Calculate exact savings on salaries, dialer software, attrition, and dropped leads.
            </p>
          </div>

          <div className="space-y-4 bg-[#080B14] p-6 rounded-2xl border border-white/[0.07]">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300 font-semibold">Monthly Calling Minutes:</span>
              <span className="font-extrabold text-cyan-400 font-mono text-xl tabular-nums">
                {minutes.toLocaleString('en-IN')} mins
              </span>
            </div>
            <input
              type="range"
              min="500"
              max="20000"
              step="500"
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-[#080B14] border border-white/[0.07] space-y-2">
              <div className="text-xs text-slate-400 uppercase font-bold tracking-wider font-mono">
                Traditional Telecallers
              </div>
              <div className="text-3xl font-extrabold text-rose-400 font-mono tabular-nums">
                ₹ {(Math.ceil(minutes / 2400) * 22000).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-slate-400">
                Requires {Math.ceil(minutes / 2400)} human agents @ ₹22,000/mo salary + manager overhead, sick leaves, and 30-minute response lag.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-cyan-500/10 border border-cyan-500/35 space-y-2 shadow-[0_0_25px_-5px_rgba(6,182,212,0.15)]">
              <div className="text-xs text-cyan-400 uppercase font-bold tracking-wider font-mono">
                KallOS AI Cloud
              </div>
              <div className="text-3xl font-extrabold text-cyan-300 font-mono tabular-nums">
                ₹ {(minutes * 5).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-slate-300">
                Instant &lt;18s pickup speed, zero fixed salary, 100% transcript logging, zero training time, and 24/7 uptime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Table */}
      <section id="pricing" className="py-20 px-6 max-w-4xl mx-auto space-y-10">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-cyan-400 font-mono font-bold">Transparent Unit Rates</div>
          <h2 className="text-3xl font-extrabold tracking-tight font-heading">Pay-Per-Connected-Minute Billing</h2>
          <p className="text-xs sm:text-sm text-slate-400">No monthly user seats. You only pay for connected talk time.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <motion.div
            whileHover={{ y: -4 }}
            className="cyber-panel p-8 rounded-3xl space-y-4"
          >
            <div className="text-xs uppercase font-bold text-slate-400 tracking-wider font-mono">Standard Voice</div>
            <div className="text-4xl font-extrabold text-white font-mono tabular-nums">
              ₹ 5.00 <span className="text-xs text-slate-400 font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Metro Hinglish & Urban Hindi. Optimized for high-volume lead qualification and pan-India outbound sales.
            </p>
            <ul className="text-xs text-slate-300 space-y-2 pt-3 border-t border-white/[0.07] font-mono">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Per-second billing after first 30s</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Zero charge on voicemail/busy calls</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> 50 free minutes on signup</li>
            </ul>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            className="cyber-panel p-8 rounded-3xl space-y-4 border-cyan-500/40 shadow-xl shadow-cyan-500/10 relative"
          >
            <span className="absolute top-5 right-6 text-[10px] font-bold uppercase bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 px-2.5 py-0.5 rounded-full font-mono">
              Most Popular
            </span>
            <div className="text-xs uppercase font-bold text-cyan-400 tracking-wider font-mono">Regional & Multi-Lingual</div>
            <div className="text-4xl font-extrabold text-cyan-300 font-mono tabular-nums">
              ₹ 6.80 <span className="text-xs text-slate-400 font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Telugu, Tamil, Kannada, Marathi & regional accents. Fluid code-switching between vernacular and English.
            </p>
            <ul className="text-xs text-slate-300 space-y-2 pt-3 border-t border-white/[0.07] font-mono">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Native vernacular accents</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Automated mid-call WhatsApp drop</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-cyan-400" /> Real-time supervisor barge-in</li>
            </ul>
          </motion.div>
        </div>

        <div className="text-center pt-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 font-bold text-sm transition shadow-xl shadow-cyan-500/25"
          >
            Start Free Trial (No Credit Card Required) →
          </motion.button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.07] py-12 px-6 max-w-6xl mx-auto text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>TRAI TCCCP & DLT-registered telecom integration · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 KallOS Cloud Inc. Engineered for enterprise revenue calling.
        </div>
      </footer>
    </div>
  );
};
