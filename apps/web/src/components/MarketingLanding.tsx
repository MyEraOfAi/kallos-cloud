import { useState } from 'react';
import { 
  ArrowRight, Check, Play, Pause, ShieldCheck, Sparkles, Sliders, 
  CheckCircle2, Zap, PhoneCall, PhoneOff, Volume2, MessageSquare, 
  Bot, Building, Car, CreditCard, Stethoscope, ShoppingBag
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { voiceAudio } from '../lib/voiceAudio';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [activeLang, setActiveLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(2500);

  // Hero Employee Generator State (Outpero-style Hero Stage)
  const [heroPrompt, setHeroPrompt] = useState(
    'Qualify property buyers interested in 3BHK luxury apartments, explain ₹1.35 Cr pricing, and book a physical site visit for Saturday 11:30 AM.'
  );
  const [heroDialect, setHeroDialect] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');

  // Interactive Live Call Demo Modal State
  const [isDemoCallOpen, setIsDemoCallOpen] = useState(false);
  const [demoCallStatus, setDemoCallStatus] = useState<'idle' | 'ringing' | 'connected' | 'ended'>('idle');
  const [demoTranscript, setDemoTranscript] = useState<{ role: 'agent' | 'user'; text: string }[]>([]);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isPassDispatched, setIsPassDispatched] = useState(false);

  const voiceScenarios = {
    hinglish: {
      title: "Real Estate Instant Buyer Qualification",
      speaker: "Priya · Real Estate Closer",
      accent: "Metro Hinglish Conversational",
      audioFile: "/audio/hinglish_demo.mp3",
      dialogue: [
        { role: "agent", text: "Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Aapne hamare 3BHK flats ke brochure ke liye enquiry dali thi. Kya aap 2 minute baat kar sakte hain?" },
        { role: "lead", text: "Haan, actually mujhe east-facing corner units ke all-inclusive price janne the." },
        { role: "agent", text: "East-facing 3BHK units 1.35 Crore all-inclusive se shuru hote hain with private deck. Kya Saturday 11:30 AM site walkthrough ke liye convenient rahega?" }
      ],
      outcome: "Site Visit Confirmed · Saturday 11:30 AM"
    },
    telugu: {
      title: "Gated Community Advisory & Site Pass",
      speaker: "Kavya · Residential Specialist",
      accent: "Native Telugu Dialect (AP/TS)",
      audioFile: "/audio/telugu_demo.mp3",
      dialogue: [
        { role: "agent", text: "Namaskaram Suresh garu! Nenu Kavya ni, Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada? Ee weekend direct site visit plan cheddama andi?" },
        { role: "lead", text: "Avunandi, gated community club house mariyu car parking amenities unnayandi?" },
        { role: "agent", text: "Kandippa unnayandi! Swimming pool, gym anni ready ga unnayandi. Ee weekend direct site visit plan cheddama?" }
      ],
      outcome: "Gate Pass & Location Dispatched via WhatsApp"
    },
    hindi: {
      title: "Instant Business Loan Verification & KYC",
      speaker: "Vikram · Credit Advisor",
      accent: "Urban Standard Hindi",
      audioFile: "/audio/hindi_demo.mp3",
      dialogue: [
        { role: "agent", text: "Namaste Vikas ji! Main Vikram bol raha hoon Apex Capital se. Aapke pre-approved business loan ke documentation ke regarding call kiya hai." },
        { role: "lead", text: "Haan batayein, interest rate kitna lagega aur tenure kya hai?" },
        { role: "agent", text: "Aapke profile par 10.75% reducing interest rate hai with 36 months tenure. Main aapke WhatsApp par instant digital checklist bhej raha hoon." }
      ],
      outcome: "KYC Checklist Delivered to WhatsApp"
    },
    tamil: {
      title: "Automobile Test Drive Booking",
      speaker: "Ananya · Client Executive",
      accent: "Chennai Urban Tamil",
      audioFile: "/audio/tamil_demo.mp3",
      dialogue: [
        { role: "agent", text: "Vanakkam Karthik sir! Naan Ananya pesuren Vertex Motors-la irundhu. Pudhiya EV SUV test drive-kaaga enquiry pannirundheenga. Indha Sunday 11 AM slot confirm pannikkalaama?" },
        { role: "lead", text: "Aama, indha Sunday morning test drive vechikalaama?" },
        { role: "agent", text: "Kandippa sir. Sunday 11 AM-ku slot book pannirukken. Executive ungala direct-a contact pannuvaar." }
      ],
      outcome: "Test Drive Confirmed · Sunday 11 AM"
    },
    kannada: {
      title: "Healthcare Appointment Confirmation",
      speaker: "Sneha · Patient Care",
      accent: "Bengaluru Kannada",
      audioFile: "/audio/kannada_demo.mp3",
      dialogue: [
        { role: "agent", text: "Namaskara Rajesh avare! Sneha illi, MedLife Clinic indha call maadta iddeve. Doctor consultation confirm maadalu call maadidvi. Details nimma WhatsApp-ge kalisiddeve." },
        { role: "lead", text: "Houdu, 4 PM slot confirm aagidya?" },
        { role: "agent", text: "Haudu sir, doctor available iddhaare. Appointment details nimma WhatsApp-ge kalisiddeve." }
      ],
      outcome: "Appointment Token Sent to WhatsApp"
    }
  };

  const currentScenario = voiceScenarios[activeLang];

  // Play High-Fidelity Studio Neural Audio File
  const handlePlayVoice = () => {
    if (isPlaying) {
      voiceAudio.stopAll();
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    voiceAudio.playAudio(currentScenario.audioFile, () => {
      setIsPlaying(false);
    });
  };

  // Launch In-Browser Interactive Phone Call Simulator
  const handleStartDemoCall = () => {
    setIsDemoCallOpen(true);
    setDemoCallStatus('ringing');
    setIsPassDispatched(false);
    setDemoTranscript([]);

    voiceAudio.startRinging();

    // 1.8 seconds telecom ringing before pickup
    setTimeout(async () => {
      await voiceAudio.playPickup();
      setDemoCallStatus('connected');
      setIsAiSpeaking(true);

      const introText = "Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aap abhi do minute baat kar sakte hain?";
      setDemoTranscript([{ role: 'agent', text: introText }]);

      voiceAudio.playAudio('/audio/agent_priya_intro.mp3', () => {
        setIsAiSpeaking(false);
      });
    }, 1800);
  };

  const handleDemoUserRespond = (userSpokenText: string, actionType: 'price' | 'confirm' | 'busy') => {
    setDemoTranscript(prev => [...prev, { role: 'user', text: userSpokenText }]);
    setIsAiSpeaking(true);

    if (actionType === 'price') {
      const reply = "Hamare 3BHK corner apartments 1.35 Crore all-inclusive se start hote hain with double parking. Kya Saturday 11:30 AM walkthrough finalize karein?";
      setDemoTranscript(prev => [...prev, { role: 'agent', text: reply }]);
      voiceAudio.playAudio('/audio/agent_priya_pricing.mp3', () => setIsAiSpeaking(false));
    } else if (actionType === 'confirm') {
      const reply = "Bahut badhiya! Maine Saturday 11:30 AM ka VIP slot book kar diya hai aur digital pass aapke WhatsApp par bhej diya hai. Dhanyavaad!";
      setDemoTranscript(prev => [...prev, { role: 'agent', text: reply }]);
      setIsPassDispatched(true);
      voiceAudio.playAudio('/audio/agent_priya_confirm.mp3', () => setIsAiSpeaking(false));
    } else {
      const reply = "Koi baat nahi sir, main samajh sakti hoon. Maine property brochure aur pricing sheet aapke WhatsApp par bhej di hai. Have a wonderful day!";
      setDemoTranscript(prev => [...prev, { role: 'agent', text: reply }]);
      voiceAudio.playAudio('/audio/agent_priya_busy.mp3', () => setIsAiSpeaking(false));
    }
  };

  const handleEndDemoCall = () => {
    voiceAudio.stopAll();
    setDemoCallStatus('ended');
    setIsAiSpeaking(false);
    setTimeout(() => {
      setIsDemoCallOpen(false);
      setDemoCallStatus('idle');
    }, 800);
  };

  // Quick Prompt Chips
  const promptPresets = [
    {
      label: "Real Estate (3BHK)",
      icon: Building,
      prompt: "Qualify property buyers interested in 3BHK luxury apartments, explain ₹1.35 Cr pricing, and book a physical site visit for Saturday 11:30 AM."
    },
    {
      label: "BFSI SME Loan",
      icon: CreditCard,
      prompt: "Call business owners who submitted loan enquiries, confirm 10.75% interest rates, and dispatch instant KYC digital checklist to WhatsApp."
    },
    {
      label: "Automobile EV Drive",
      icon: Car,
      prompt: "Call prospective EV SUV buyers, answer range & battery warranty questions, and reserve a test-drive slot for Sunday 11:00 AM."
    },
    {
      label: "E-Commerce COD Confirm",
      icon: ShoppingBag,
      prompt: "Verify delivery address for Cash-on-Delivery orders over ₹2,500, confirm recipient availability, and reduce RTO return rate."
    },
    {
      label: "Healthcare Clinic",
      icon: Stethoscope,
      prompt: "Call patients 24 hours prior to specialist consultations, confirm attendance, and send clinic Google Maps location pin."
    }
  ];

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
            <a href="#hero-stage" className="hover:text-cyan-400 transition-colors">Hire Telecaller</a>
            <a href="#engines" className="hover:text-cyan-400 transition-colors">Dialing Engines</a>
            <a href="#studio" className="hover:text-cyan-400 transition-colors">Vernacular Voices</a>
            <a href="#compare" className="hover:text-cyan-400 transition-colors">Why KallOS</a>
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
      <section className="pt-36 pb-12 px-6 max-w-5xl mx-auto text-center space-y-8 relative">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[350px] bg-gradient-to-tr from-cyan-500/10 via-iris-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 text-xs font-semibold tracking-wide shadow-inner font-mono"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Autonomous AI Voice Telecaller · Sub-18s Speed-to-Lead
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.08] font-heading"
        >
          India’s Most Natural-Sounding{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300">
            AI Voice Employee
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto font-normal leading-relaxed"
        >
          Calls new leads in &lt;18 seconds across authentic Hinglish, Telugu, Hindi, Tamil & Kannada. Zero robotic accents, zero human fatigue, and instant WhatsApp site pass dispatch.
        </motion.p>
      </section>

      {/* The Outpero-Style "Hero Stage": Hire Your AI Employee In 30 Seconds */}
      <section id="hero-stage" className="pb-20 px-6 max-w-4xl mx-auto relative z-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="p-6 sm:p-8 rounded-3xl bg-[#0B0F1E]/95 border border-cyan-500/30 shadow-[0_0_50px_-10px_rgba(6,182,212,0.18)] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-white font-heading">
                  Describe what your AI Telecaller should do
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Zero setup required · Configures prompt, dialect, and opening pitch instantly
                </p>
              </div>
            </div>

            {/* Dialect Selector */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(d => (
                <button
                  key={d}
                  onClick={() => setHeroDialect(d)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono capitalize transition ${
                    heroDialect === d
                      ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Prompt Textarea */}
          <div className="space-y-3">
            <textarea
              rows={3}
              value={heroPrompt}
              onChange={(e) => setHeroPrompt(e.target.value)}
              placeholder="e.g. Call leads within 30 seconds, qualify for 3BHK apartments, answer questions on parking and amenities, and book Saturday site visits..."
              className="w-full bg-[#070A14] border border-white/[0.12] rounded-2xl p-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition resize-none font-sans leading-relaxed"
            />

            {/* Preset Industry Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Industry Presets:</span>
              {promptPresets.map((preset, idx) => {
                const Icon = preset.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => setHeroPrompt(preset.prompt)}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-[11px] text-slate-300 hover:text-cyan-300 transition font-mono"
                  >
                    <Icon className="w-3 h-3 text-cyan-400" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/[0.06]">
            <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
              <span className="flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> High-Accuracy Neural Pitch
              </span>
              <span>·</span>
              <span className="text-cyan-400">TRAI DLT Ready</span>
            </div>

            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleStartDemoCall}
                className="px-6 py-3 rounded-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-cyan-500/25 flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4 fill-slate-950" />
                <span>Test Live Spoken Call In Browser</span>
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Live Metrics Quick Bar */}
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-4xl mx-auto text-left font-mono">
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-white tabular-nums">&lt; 18s</div>
            <div className="text-xs text-slate-400 font-medium font-sans">Speed to Lead</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-cyan-400">7 Dialects</div>
            <div className="text-xs text-slate-400 font-medium font-sans">Indian Regional Accents</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-white tabular-nums">₹ 5.00</div>
            <div className="text-xs text-slate-400 font-medium font-sans">Per Connected Minute</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#0B0F1A] border border-white/[0.07] space-y-1">
            <div className="text-2xl font-extrabold text-emerald-400 tabular-nums">₹ 0.00</div>
            <div className="text-xs text-slate-400 font-medium font-sans">For Unanswered Calls</div>
          </div>
        </div>
      </section>

      {/* Multilingual Voice Studio (Authentic Neural Audio Players) */}
      <section id="studio" className="py-16 px-6 max-w-4xl mx-auto">
        <div className="cyber-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div>
              <div className="text-xs uppercase tracking-wider text-cyan-400 font-mono font-bold">Interactive Voice Studio</div>
              <h2 className="text-xl font-bold text-white mt-0.5 font-heading">{currentScenario.title}</h2>
              <div className="text-xs text-slate-400 font-mono mt-0.5">{currentScenario.speaker} · {currentScenario.accent}</div>
            </div>

            {/* Fluid Language Tabs */}
            <div className="flex items-center gap-1 bg-[#06080F] p-1.5 rounded-full border border-white/[0.08]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(lang => (
                <button
                  key={lang}
                  onClick={() => {
                    voiceAudio.stopAll();
                    setActiveLang(lang);
                    setIsPlaying(false);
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
                {isPlaying ? 'Playing studio neural voice...' : 'Click to hear authentic regional audio'}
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
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed font-sans">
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
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed font-sans">
              Upload spreadsheets with 5,000+ past or cold leads. Runs up to 100 simultaneous calls with strict TRAI 9 AM–8 PM window compliance and DLT protection.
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
            <p className="text-slate-400 text-xs sm:text-sm leading-relaxed font-sans">
              Assign a dedicated +91 phone number. Never miss an after-hours buyer, answer complex multi-turn queries, and warm-transfer VIPs to senior sales reps.
            </p>
            <div className="pt-2 text-xs text-emerald-400 font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Unlimited concurrent channel lines</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5" /> Live supervisor whisper & barge-in</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Comparison Matrix: KallOS vs Outpero vs Human Call Centers vs Dev APIs */}
      <section id="compare" className="py-20 px-6 max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="text-xs uppercase tracking-wider text-cyan-400 font-mono font-bold">
            Platform Capabilities Matrix
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-heading">
            Why High-Growth Companies Choose KallOS
          </h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto font-sans">
            A complete out-of-the-box autonomous platform vs legacy human call centers and raw developer APIs.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse rounded-2xl overflow-hidden border border-white/[0.08]">
            <thead>
              <tr className="bg-[#0B0F1E] border-b border-white/[0.08] text-slate-300">
                <th className="p-4 font-bold text-sm">Feature / Metric</th>
                <th className="p-4 font-bold text-sm text-cyan-400 bg-cyan-950/30 border-x border-cyan-500/20">
                  ⚡ KallOS Cloud
                </th>
                <th className="p-4 font-bold text-sm text-slate-400">Outpero</th>
                <th className="p-4 font-bold text-sm text-slate-400">Human BPO Callers</th>
                <th className="p-4 font-bold text-sm text-slate-400">Developer APIs (Vapi/Retell)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] bg-[#070A14]">
              <tr>
                <td className="p-4 text-white font-semibold">Speed to Dial Inbound Leads</td>
                <td className="p-4 text-cyan-300 font-bold bg-cyan-950/20 border-x border-cyan-500/20">&lt; 18 seconds</td>
                <td className="p-4 text-slate-300">&lt; 30 seconds</td>
                <td className="p-4 text-rose-400">25 to 90 mins</td>
                <td className="p-4 text-slate-300">Requires custom code</td>
              </tr>
              <tr>
                <td className="p-4 text-white font-semibold">Native Vernacular Dialects</td>
                <td className="p-4 text-cyan-300 font-bold bg-cyan-950/20 border-x border-cyan-500/20">7 Indian Languages</td>
                <td className="p-4 text-slate-300">7 Languages</td>
                <td className="p-4 text-slate-300">Limited by agent hire</td>
                <td className="p-4 text-rose-400">English primary (poor Indian TTS)</td>
              </tr>
              <tr>
                <td className="p-4 text-white font-semibold">TRAI DLT & DNC Protection</td>
                <td className="p-4 text-emerald-400 font-bold bg-cyan-950/20 border-x border-cyan-500/20">100% Automated Scrub</td>
                <td className="p-4 text-emerald-400 font-bold">Supported</td>
                <td className="p-4 text-amber-400">Manual error prone</td>
                <td className="p-4 text-rose-400">None (BYO carrier)</td>
              </tr>
              <tr>
                <td className="p-4 text-white font-semibold">Automated WhatsApp VIP Pass</td>
                <td className="p-4 text-emerald-400 font-bold bg-cyan-950/20 border-x border-cyan-500/20">Immediate Mid-Call</td>
                <td className="p-4 text-slate-300">Post-Call</td>
                <td className="p-4 text-amber-400">Manual typing after call</td>
                <td className="p-4 text-rose-400">None (Manual webhook setup)</td>
              </tr>
              <tr>
                <td className="p-4 text-white font-semibold">Call Concurrency Capacity</td>
                <td className="p-4 text-cyan-300 font-bold bg-cyan-950/20 border-x border-cyan-500/20">100+ Parallel Lines</td>
                <td className="p-4 text-slate-300">Multi-channel add-on</td>
                <td className="p-4 text-rose-400">1 call per human</td>
                <td className="p-4 text-slate-300">Rate limited by API tier</td>
              </tr>
              <tr>
                <td className="p-4 text-white font-semibold">Cost per Connected Minute</td>
                <td className="p-4 text-cyan-300 font-bold bg-cyan-950/20 border-x border-cyan-500/20">₹ 5.00 / min</td>
                <td className="p-4 text-slate-300">₹ 6.00 / min</td>
                <td className="p-4 text-rose-400">₹ 18,000/mo fixed + desk</td>
                <td className="p-4 text-slate-300">$0.05 + STT + LLM + TTS + SIP</td>
              </tr>
            </tbody>
          </table>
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
            <p className="text-slate-400 text-xs sm:text-sm font-sans">
              Calculate exact savings on salaries, dialer software, attrition, and dropped leads.
            </p>
          </div>

          <div className="space-y-4 bg-[#080B14] p-6 rounded-2xl border border-white/[0.07]">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300 font-semibold font-sans">Monthly Calling Minutes:</span>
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
                Traditional Human Call Center
              </div>
              <div className="text-3xl font-extrabold text-rose-400 font-mono tabular-nums">
                ₹ {(Math.ceil(minutes / 2400) * 22000).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-slate-400 font-sans leading-relaxed">
                Requires {Math.ceil(minutes / 2400)} human agents @ ₹22,000/mo salary + manager overhead, sick leaves, and 30-minute response lag.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-cyan-500/10 border border-cyan-500/35 space-y-2 shadow-[0_0_25px_-5px_rgba(6,182,212,0.15)]">
              <div className="text-xs text-cyan-400 uppercase font-bold tracking-wider font-mono">
                KallOS Autonomous Cloud
              </div>
              <div className="text-3xl font-extrabold text-cyan-300 font-mono tabular-nums">
                ₹ {(minutes * 5).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">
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
          <p className="text-xs sm:text-sm text-slate-400 font-sans">No monthly seat licenses. You only pay for connected talk time.</p>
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
            <p className="text-xs text-slate-400 leading-relaxed font-sans">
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
            <p className="text-xs text-slate-300 leading-relaxed font-sans">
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
      <footer className="border-t border-white/[0.07] py-12 px-6 max-w-6xl mx-auto text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4 font-mono">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>TRAI TCCCPR & DLT-registered telecom integration · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 KallOS Cloud Inc. Engineered for enterprise revenue calling.
        </div>
      </footer>

      {/* In-Browser Interactive Call Demo Modal */}
      <AnimatePresence>
        {isDemoCallOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-lg bg-[#0A0E1A] border border-cyan-500/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden"
            >
              {/* Top Call Status Header */}
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                    demoCallStatus === 'ringing'
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse'
                      : demoCallStatus === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400'
                  }`}>
                    <PhoneCall className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-base text-white font-heading">
                      Priya · AI Senior Closer
                    </h4>
                    <div className="text-xs font-mono text-cyan-400 flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${demoCallStatus === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                      <span>{demoCallStatus === 'ringing' ? 'Dialing +91 Carrier Trunk (Ringing...)' : 'Call Connected · Live Audio'}</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleEndDemoCall}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 text-xs font-mono hover:bg-rose-500/25 transition flex items-center gap-1.5"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Hang Up</span>
                </button>
              </div>

              {/* Call Waveform & Speaking Visualizer */}
              {demoCallStatus === 'connected' && (
                <div className="p-4 rounded-2xl bg-[#06080F] border border-white/[0.06] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isAiSpeaking ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-500'}`}>
                      <Volume2 className={`w-4 h-4 ${isAiSpeaking ? 'animate-pulse' : ''}`} />
                    </div>
                    <div className="text-xs font-mono">
                      <div className="text-white font-bold">{isAiSpeaking ? 'Priya is Speaking...' : 'Priya is Listening to You'}</div>
                      <div className="text-[10px] text-slate-400">Low-latency acoustic duplex stream</div>
                    </div>
                  </div>

                  {/* Dynamic Equalizer */}
                  <div className="flex items-center gap-1 h-6">
                    {[10, 22, 16, 28, 14, 24, 18, 12].map((h, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full transition-all duration-150 ${isAiSpeaking ? 'bg-cyan-400 animate-pulse' : 'bg-slate-700'}`}
                        style={{ height: isAiSpeaking ? `${h}px` : '4px' }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Transcript Display */}
              <div className="space-y-3 max-h-56 overflow-y-auto pr-1 font-sans text-xs">
                {demoCallStatus === 'ringing' && (
                  <div className="text-center py-8 text-slate-400 font-mono text-xs animate-pulse">
                    Connecting to Bangalore telecom PRI switchboard...
                  </div>
                )}
                {demoTranscript.map((t, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3.5 rounded-2xl leading-relaxed ${
                      t.role === 'agent'
                        ? 'bg-[#10162A] border border-cyan-500/25 text-slate-100 rounded-tl-none mr-6'
                        : 'bg-[#06080F] border border-white/[0.08] text-cyan-300 rounded-tr-none ml-6'
                    }`}
                  >
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                      {t.role === 'agent' ? 'Priya (AI Voice)' : 'You (Lead)'}
                    </span>
                    "{t.text}"
                  </motion.div>
                ))}
              </div>

              {/* Simulated WhatsApp Gate Pass Alert */}
              {isPassDispatched && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>WhatsApp VIP Gate Pass Dispatched to +91 98765 43210</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                </motion.div>
              )}

              {/* Interactive Quick Spoken Replies */}
              {demoCallStatus === 'connected' && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <div className="text-[11px] font-mono text-slate-400">
                    Click a quick objection or customer response to test Priya's real reply:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      onClick={() => handleDemoUserRespond("Corner 3BHK flats ka price kitna hai all-inclusive?", 'price')}
                      className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-200 text-left font-mono hover:border-cyan-400 transition"
                    >
                      "3BHK Price kitna hai?"
                    </button>
                    <button
                      onClick={() => handleDemoUserRespond("Haan Saturday 11:30 AM walkthrough slot finalize kar dijiye.", 'confirm')}
                      className="p-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-xs text-cyan-300 text-left font-mono transition"
                    >
                      "Saturday 11:30 AM confirm"
                    </button>
                    <button
                      onClick={() => handleDemoUserRespond("Main abhi meeting mein hoon, baad mein brochure dekhunga.", 'busy')}
                      className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-300 text-left font-mono hover:border-slate-500 transition"
                    >
                      "Abhi busy hoon, baad mein"
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
