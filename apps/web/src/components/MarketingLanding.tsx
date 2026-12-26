import { useEffect, useRef, useState } from 'react';
import { 
  ArrowRight, Check, Play, Pause, ShieldCheck, Sparkles, Sliders, 
  CheckCircle2, Zap, PhoneCall, PhoneOff, Volume2, MessageSquare, 
  Bot, User, Megaphone, X, Building, Car, CreditCard, Stethoscope, ShoppingBag,
  Globe, RefreshCw, Clock, Lock, Server, Headphones, Mic, MicOff, Cpu,
  GraduationCap, Gem, Utensils, Plane, Sun, Briefcase, Truck, Hammer, Scissors
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { voiceAudio } from '../lib/voiceAudio';
import { NeuralVoiceOrb3D } from './NeuralVoiceOrb3D';
import { ApiShowcase } from './ApiShowcase';

gsap.registerPlugin(ScrollTrigger);

const NATIVE_DIALECT_LABELS: Record<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada', string> = {
  hinglish: 'Hinglish',
  telugu: 'తెలుగు Telugu',
  hindi: 'हिन्दी Hindi',
  tamil: 'தமிழ் Tamil',
  kannada: 'ಕನ್ನಡ Kannada',
};

const HERO_MODE_SPECS: Record<'inbound' | 'bulk' | 'receptionist', { label: string; desc: string }> = {
  inbound: {
    label: 'Instant Leads',
    desc: 'Dials Meta, Google & CRM form leads in < 18 seconds with zero manual follow-up.',
  },
  bulk: {
    label: 'Bulk Campaigns',
    desc: 'Runs 1,000+ concurrent outbound calls for renewals, COD verification, and reactivation.',
  },
  receptionist: {
    label: '24/7 Inbound',
    desc: 'Answers every +91 support or booking call with zero hold music and instant CRM sync.',
  },
};

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [activeLang, setActiveLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(2500);
  const [activeMode, setActiveMode] = useState<'inbound' | 'bulk' | 'receptionist'>('inbound');
  const landingRootRef = useRef<HTMLDivElement | null>(null);

  // Hero Employee Generator State (Outpero-style Hero Stage + KallOS Engine Core)
  const [heroPrompt, setHeroPrompt] = useState(
    'Qualify property buyers interested in 3BHK luxury apartments, explain ₹1.35 Cr pricing, and book a physical site visit for Saturday 11:30 AM.'
  );
  const [heroDialect, setHeroDialect] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [naturalSpoken, setNaturalSpoken] = useState(true);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [micStatus, setMicStatus] = useState<string | null>(null);

  const VOICE_ROSTER: Record<
    'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada',
    { voiceName: string; engine: string; placeholder: string }
  > = {
    hinglish: {
      voiceName: 'Priya · Metro Hinglish (bulbul:v3)',
      engine: 'Sarvam Neural + GPT-4o Realtime Failover',
      placeholder: 'Ring each new 3BHK lead in <18s, explain ₹1.35 Cr pricing in natural Hinglish, and send a WhatsApp site pass...',
    },
    telugu: {
      voiceName: 'Kavya · Native Telugu (bulbul:v3)',
      engine: 'Sarvam Neural + Sub-420ms Duplex Core',
      placeholder: 'Call Hyderabad gated-community enquiries in natural Telugu, confirm 2BHK interest, and book a weekend visit...',
    },
    hindi: {
      voiceName: 'Vikram · Urban Hindi (bulbul:v3)',
      engine: 'Sarvam Neural + TRAI DLT Verified Trunk',
      placeholder: 'Call pre-approved SME loan leads in polite Hindi, share 10.75% rate, and send digital KYC checklist on WhatsApp...',
    },
    tamil: {
      voiceName: 'Ananya · Chennai Tamil (bulbul:v3)',
      engine: 'Sarvam Neural + Acoustic Barge-In Engine',
      placeholder: 'Call EV SUV test-drive enquiries in fluent Tamil, answer battery range questions, and lock Sunday 11 AM slot...',
    },
    kannada: {
      voiceName: 'Sneha · Bengaluru Kannada (bulbul:v3)',
      engine: 'Sarvam Neural + Smart Follow-Up Memory',
      placeholder: 'Confirm clinic specialist appointments in warm Kannada 24h prior and send Google Maps pin to WhatsApp...',
    },
  };

  const handleVoiceDictation = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicStatus('Voice dictation requires Chrome/Edge; you can type or pick any of the 14 templates below.');
      return;
    }
    if (isListeningMic) {
      setIsListeningMic(false);
      return;
    }
    setMicStatus('Listening... speak what your AI employee should do');
    setIsListeningMic(true);
    try {
      const recognition = new SpeechRec();
      recognition.lang = heroDialect === 'hindi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setHeroPrompt(transcript);
          setMicStatus('Voice brief captured.');
        }
        setIsListeningMic(false);
      };
      recognition.onerror = () => {
        setMicStatus('Could not capture audio. Check mic permission or type your brief.');
        setIsListeningMic(false);
      };
      recognition.onend = () => setIsListeningMic(false);
      recognition.start();
    } catch {
      setIsListeningMic(false);
    }
  };

  // Interactive Live Call Demo Modal State
  const [isDemoCallOpen, setIsDemoCallOpen] = useState(false);
  const [demoCallStatus, setDemoCallStatus] = useState<'idle' | 'ringing' | 'connected' | 'ended'>('idle');
  const [demoTranscript, setDemoTranscript] = useState<{ role: 'agent' | 'user'; text: string }[]>([]);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isPassDispatched, setIsPassDispatched] = useState(false);
  const ringTimeoutRef = useRef<number | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const demoActiveRef = useRef<boolean>(false);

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

  const clearDemoTimers = () => {
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDemoCallOpen) {
        handleEndDemoCall(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDemoCallOpen]);

  useEffect(() => {
    return () => {
      demoActiveRef.current = false;
      clearDemoTimers();
      voiceAudio.stopAll();
    };
  }, []);

  useEffect(() => {
    const root = landingRootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      });
    }, root);

    return () => ctx.revert();
  }, []);

  // Play Regional Voice Preview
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
    clearDemoTimers();
    voiceAudio.stopAll();
    setIsPlaying(false);
    demoActiveRef.current = true;
    setIsDemoCallOpen(true);
    setDemoCallStatus('ringing');
    setIsPassDispatched(false);
    setDemoTranscript([]);

    voiceAudio.startRinging();

    const scenario = voiceScenarios[heroDialect];
    const introText = scenario.dialogue[0]?.text || voiceScenarios.hinglish.dialogue[0].text;
    const introAudio = heroDialect === 'hinglish' ? '/audio/agent_priya_intro.mp3' : scenario.audioFile;

    // 1.8 seconds telecom ringing before pickup
    ringTimeoutRef.current = window.setTimeout(async () => {
      ringTimeoutRef.current = null;
      if (!demoActiveRef.current) return;
      await voiceAudio.playPickup();
      if (!demoActiveRef.current) return;

      setDemoCallStatus('connected');
      setIsAiSpeaking(true);
      setDemoTranscript([{ role: 'agent', text: introText }]);

      voiceAudio.playAudio(introAudio, () => {
        setIsAiSpeaking(false);
      });
    }, 1800);
  };

  const handleDemoUserRespond = (userSpokenText: string, actionType: 'price' | 'confirm' | 'busy') => {
    if (!demoActiveRef.current) return;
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

  const handleEndDemoCall = (immediate = false) => {
    demoActiveRef.current = false;
    clearDemoTimers();
    voiceAudio.stopAll();
    setDemoCallStatus('ended');
    setIsAiSpeaking(false);
    if (immediate) {
      setIsDemoCallOpen(false);
      setDemoCallStatus('idle');
      return;
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      closeTimeoutRef.current = null;
      setIsDemoCallOpen(false);
      setDemoCallStatus('idle');
    }, 350);
  };

  // Quick Prompt Chips (14 Vertical Templates)
  const promptPresets = [
    {
      label: "Real Estate",
      icon: Building,
      prompt: "Qualify property buyers interested in 3BHK luxury apartments, explain ₹1.35 Cr pricing, and book a physical site visit for Saturday 11:30 AM."
    },
    {
      label: "BFSI & Loans",
      icon: CreditCard,
      prompt: "Call business owners who submitted loan enquiries, confirm 10.75% interest rates, and dispatch instant KYC digital checklist to WhatsApp."
    },
    {
      label: "Coaching & EdTech",
      icon: GraduationCap,
      prompt: "Call admission enquiries within 18 seconds, qualify target exam batch, book a free demo class, and send fee structure on WhatsApp."
    },
    {
      label: "Hospital & Clinic",
      icon: Stethoscope,
      prompt: "Call patients 24 hours prior to specialist consultations, confirm attendance, and send clinic Google Maps location pin."
    },
    {
      label: "Auto Dealership",
      icon: Car,
      prompt: "Call prospective EV SUV buyers, answer range & battery warranty questions, and reserve a test-drive slot for Sunday 11:00 AM."
    },
    {
      label: "Interiors & Build",
      icon: Hammer,
      prompt: "Call flat owners seeking modular kitchen & interior quotes, confirm possession date, and schedule a free site measurement."
    },
    {
      label: "Local Services",
      icon: Scissors,
      prompt: "Call salon, gym, and appliance repair leads to confirm booking slots, membership renewals, and technician arrival windows."
    },
    {
      label: "Jewellery & Fashion",
      icon: Gem,
      prompt: "Notify VIP buyers about new bridal collections, ready custom orders, and festive preview appointments."
    },
    {
      label: "Hotels & Dining",
      icon: Utensils,
      prompt: "Confirm table reservations, banquet hall enquiries, and post-stay guest feedback calls automatically."
    },
    {
      label: "Travel & Tours",
      icon: Plane,
      prompt: "Follow up on holiday package enquiries, confirm travel dates & group size, and dispatch itinerary PDFs via WhatsApp."
    },
    {
      label: "Solar & Home",
      icon: Sun,
      prompt: "Qualify rooftop solar leads on monthly electricity bill, explain PM Surya Ghar subsidy, and book a site survey."
    },
    {
      label: "Recruitment",
      icon: Briefcase,
      prompt: "Screen inbound job applicants on notice period, expected CTC, and availability, then schedule recruiter interviews."
    },
    {
      label: "Wholesale & B2B",
      icon: Truck,
      prompt: "Call retail dealers for weekly restock orders, pending invoice reminders, and new distributor schemes."
    },
    {
      label: "E-Commerce COD",
      icon: ShoppingBag,
      prompt: "Verify delivery address for Cash-on-Delivery orders over ₹2,500, confirm recipient availability, and reduce RTO return rate."
    }
  ];

  return (
    <div ref={landingRootRef} className="min-h-screen bg-[#09090B] text-[#FAFAFA] font-sans relative overflow-x-hidden selection:bg-zinc-700 selection:text-[#FAFAFA]">
      {/* Floating Modern Header */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-4 left-0 right-0 z-40 max-w-6xl mx-auto px-4"
      >
        <div className="bg-[#111113]/95 backdrop-blur-xl border border-[#27272A] rounded-full px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#FAFAFA] flex items-center justify-center text-[#09090B]">
              <Zap className="w-4 h-4 fill-[#09090B]" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-extrabold text-base tracking-tight text-[#FAFAFA] font-heading">KallOS</span>
              <span className="text-[10px] text-[#A1A1AA] font-mono font-bold tracking-widest uppercase">Cloud</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-[#A1A1AA]">
            <a href="#hero-stage" className="hover:text-[#FAFAFA] transition-colors">Hire Telecaller</a>
            <a href="#engines" className="hover:text-[#FAFAFA] transition-colors">Dialing Engines</a>
            <a href="#studio" className="hover:text-[#FAFAFA] transition-colors">Vernacular Voices</a>
            <a href="#compare" className="hover:text-[#FAFAFA] transition-colors">Why KallOS</a>
            <a href="#calculator" className="hover:text-[#FAFAFA] transition-colors">ROI Calculator</a>
            <a href="#pricing" className="hover:text-[#FAFAFA] transition-colors">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="text-xs font-semibold text-[#A1A1AA] hover:text-[#FAFAFA] px-3 py-1.5 transition"
            >
              Sign In
            </button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onOpenConsole}
              className="px-5 py-2 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] text-xs font-bold transition flex items-center gap-1.5"
            >
              Launch Console <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* Split Architectural Hero Section with 3D Neural Orb */}
      <section className="relative pt-32 pb-16 px-6 bg-dot-grid border-b border-[#27272A]/60">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Column: Typography, Dual CTAs & 3-Mode Switcher */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#111113] border border-[#27272A] text-[#A1A1AA] text-xs font-semibold tracking-wide font-mono-code"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Autonomous AI Voice Telecaller · Sub-18s Speed-to-Lead
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#FAFAFA] leading-[1.06]"
            >
              India’s Most Natural-Sounding{' '}
              <span className="text-[#A1A1AA]">AI Voice Employee</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.14 }}
              className="text-base sm:text-lg text-[#A1A1AA] max-w-2xl font-normal leading-relaxed"
            >
              Calls new leads in &lt; 18 seconds across authentic Hinglish, Telugu, Hindi, Tamil &amp; Kannada. Zero robotic accents, zero human fatigue, and instant WhatsApp site pass dispatch.
            </motion.p>

            {/* Dual Tactile CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.2 }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={handleStartDemoCall}
                className="tactile-btn px-6 py-3.5 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-lg"
              >
                <PhoneCall className="w-4 h-4 fill-[#09090B]" />
                <span>Test Live Call</span>
              </button>
              <button
                type="button"
                onClick={handlePlayVoice}
                className="tactile-btn px-6 py-3.5 rounded-full bg-[#111113] hover:bg-[#18181B] border border-[#27272A] hover:border-zinc-500 text-[#FAFAFA] font-semibold text-xs sm:text-sm inline-flex items-center gap-2"
              >
                {isPlaying ? <Pause className="w-4 h-4 text-emerald-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
                <span>{isPlaying ? 'Pause Voice Sample' : 'Hear Voice Sample'}</span>
              </button>
            </motion.div>

            {/* 3-Mode Interactive Switcher */}
            <div className="pt-3 max-w-xl">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#111113] border border-[#27272A]">
                {(['inbound', 'bulk', 'receptionist'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setActiveMode(mode)}
                    className={`tactile-btn px-3.5 py-1.5 rounded-lg text-xs font-mono-code transition ${
                      activeMode === mode
                        ? 'bg-[#27272A] text-[#FAFAFA] font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {HERO_MODE_SPECS[mode].label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-xs text-[#A1A1AA] font-mono-code">
                {HERO_MODE_SPECS[activeMode].desc}
              </p>
            </div>
          </div>

          {/* Right Column: Interactive Three.js 3D Neural Voice Orb */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.15 }}
            className="lg:col-span-5"
          >
            <div className="relative h-[340px] sm:h-[420px] w-full rounded-2xl border border-[#27272A] bg-[#111113]/85 backdrop-blur-sm overflow-hidden shadow-2xl">
              <NeuralVoiceOrb3D
                isSpeaking={isPlaying || isAiSpeaking}
                activeMode={activeMode}
                activeLang={heroDialect}
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Hero Stage: Hire Your AI Employee In 30 Seconds */}
      <section id="hero-stage" className="pt-14 pb-20 px-6 max-w-5xl mx-auto relative z-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="p-6 sm:p-8 rounded-2xl bg-[#111113] border border-[#27272A] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#27272A] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-center text-[#FAFAFA]">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-[#FAFAFA] font-heading">
                  Describe what your AI Telecaller should do
                </h3>
                <p className="text-[11px] text-[#A1A1AA] font-mono">
                  Zero setup required · Configures prompt, dialect, and opening pitch instantly
                </p>
              </div>
            </div>

            {/* Dialect Selector */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#09090B] border border-[#27272A]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(d => (
                <button
                  key={d}
                  onClick={() => {
                    voiceAudio.stopAll();
                    setHeroDialect(d);
                  }}
                  className={`tactile-btn px-3 py-1 rounded-lg text-xs font-mono transition ${
                    heroDialect === d
                      ? 'bg-[#FAFAFA] text-[#09090B] font-bold'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {NATIVE_DIALECT_LABELS[d]}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Prompt Textarea + Voice Engine Core Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-code">
              <div className="inline-flex items-center gap-2 text-[#A1A1AA]">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>Voice &amp; Engine Core: <strong className="text-[#FAFAFA]">{VOICE_ROSTER[heroDialect].voiceName}</strong></span>
                <span className="hidden md:inline text-[#71717A]">· {VOICE_ROSTER[heroDialect].engine}</span>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-[#A1A1AA] hover:text-[#FAFAFA] select-none">
                <input
                  type="checkbox"
                  checked={naturalSpoken}
                  onChange={(e) => setNaturalSpoken(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                <span>Natural spoken cadence</span>
              </label>
            </div>

            <div className="relative">
              <textarea
                rows={3}
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                placeholder={VOICE_ROSTER[heroDialect].placeholder}
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl p-4 pr-36 text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#52525B] transition resize-none font-sans leading-relaxed"
              />
              <button
                type="button"
                onClick={handleVoiceDictation}
                title="Describe it by voice"
                className={`tactile-btn absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono-code ${
                  isListeningMic
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 animate-pulse'
                    : 'bg-[#111113] border-[#27272A] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-zinc-500'
                }`}
              >
                {isListeningMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                <span>{isListeningMic ? 'Listening...' : 'Describe by voice'}</span>
              </button>
            </div>

            {micStatus && (
              <div className="text-[11px] font-mono-code text-emerald-400">{micStatus}</div>
            )}

            {/* 14 Vertical Templates */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#A1A1AA]">14 Vertical Templates:</span>
              {promptPresets.map((preset, idx) => {
                const Icon = preset.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => setHeroPrompt(preset.prompt)}
                    className="tactile-btn flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] transition font-mono"
                  >
                    <Icon className="w-3 h-3 text-emerald-400" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#27272A]">
            <div className="flex items-center gap-3 text-xs text-[#A1A1AA] font-mono">
              <span className="flex items-center gap-1 text-[#10B981]">
                <CheckCircle2 className="w-3.5 h-3.5" /> High-Accuracy Voice Pitch
              </span>
              <span>·</span>
              <span className="text-[#FAFAFA]">TRAI DLT Ready</span>
            </div>

            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleStartDemoCall}
                className="px-6 py-3 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-xs transition flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4 fill-[#09090B]" />
                <span>Test Live Spoken Call In Browser</span>
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Live Metrics Quick Bar */}
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-4xl mx-auto text-left font-mono">
          <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A] space-y-1">
            <div className="text-2xl font-extrabold text-[#FAFAFA] tabular-nums">&lt; 18s</div>
            <div className="text-xs text-[#A1A1AA] font-medium font-sans">Speed to Lead</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A] space-y-1">
            <div className="text-2xl font-extrabold text-[#FAFAFA]">5 Dialects</div>
            <div className="text-xs text-[#A1A1AA] font-medium font-sans">Indian Regional Accents</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A] space-y-1">
            <div className="text-2xl font-extrabold text-[#FAFAFA] tabular-nums">₹ 5.00</div>
            <div className="text-xs text-[#A1A1AA] font-medium font-sans">Per Connected Minute</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#111113] border border-[#27272A] space-y-1">
            <div className="text-2xl font-extrabold text-[#10B981] tabular-nums">₹ 0.00</div>
            <div className="text-xs text-[#A1A1AA] font-medium font-sans">For Unanswered Calls</div>
          </div>
        </div>
      </section>

      {/* Multilingual Voice Studio */}
      <section id="studio" className="py-16 px-6 max-w-4xl mx-auto">
        <div className="cyber-panel rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-5">
            <div>
              <div className="text-xs uppercase tracking-wider text-[#A1A1AA] font-mono font-bold">Interactive Voice Studio</div>
              <h2 className="text-xl font-bold text-[#FAFAFA] mt-0.5 font-heading">{currentScenario.title}</h2>
              <div className="text-xs text-[#A1A1AA] font-mono mt-0.5">{currentScenario.speaker} · {currentScenario.accent}</div>
            </div>

            {/* Language Tabs */}
            <div className="flex flex-wrap items-center gap-1 bg-[#09090B] p-1.5 rounded-full border border-[#27272A]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(lang => (
                <button
                  key={lang}
                  onClick={() => {
                    voiceAudio.stopAll();
                    setActiveLang(lang);
                    setIsPlaying(false);
                  }}
                  className={`tactile-btn relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                    activeLang === lang ? 'text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {activeLang === lang && (
                    <motion.div
                      layoutId="activeVoiceTab"
                      className="absolute inset-0 rounded-full bg-[#FAFAFA]"
                      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{NATIVE_DIALECT_LABELS[lang]}</span>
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
                    className={`p-4 rounded-xl text-xs sm:text-sm leading-relaxed ${
                      item.role === 'agent'
                        ? 'bg-[#18181B] border border-[#27272A] text-[#FAFAFA] rounded-tl-none'
                        : 'bg-[#09090B] border border-[#27272A] text-[#A1A1AA] rounded-tr-none ml-6'
                    }`}
                  >
                    <div className="text-[10px] uppercase font-bold tracking-wider mb-1 text-[#A1A1AA] font-mono inline-flex items-center gap-1.5">
                      {item.role === 'agent' ? <Bot className="w-3 h-3 text-[#FAFAFA]" /> : <User className="w-3 h-3 text-[#A1A1AA]" />}
                      <span>{item.role === 'agent' ? 'AI Telecaller (KallOS)' : 'Prospective Customer'}</span>
                    </div>
                    <div>"{item.text}"</div>
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Audio Equalizer & Spoken Preview Bar */}
          <div className="bg-[#09090B] p-4 rounded-xl border border-[#27272A] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handlePlayVoice}
                className="w-10 h-10 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] flex items-center justify-center transition"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </motion.button>

              <div className="flex items-center gap-1 h-6 px-2">
                {[12, 24, 18, 8, 22, 14, 26, 16, 10, 20, 14, 24].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full transition-all duration-200 ${
                      isPlaying ? 'bg-[#FAFAFA] animate-pulse' : 'bg-zinc-700'
                    }`}
                    style={{
                      height: isPlaying ? `${Math.max(6, (h * (i % 2 === 0 ? 1.2 : 0.8)))}px` : `${h * 0.4}px`
                    }}
                  />
                ))}
              </div>
              <span className="text-xs text-[#A1A1AA] font-mono">
                {isPlaying ? 'Playing regional voice preview...' : 'Click to hear authentic regional audio'}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-[#10B981] bg-[#18181B] px-3.5 py-1.5 rounded-full border border-[#27272A] font-mono">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{currentScenario.outcome}</span>
            </div>
          </div>
        </div>
      </section>

      {/* The 3 Calling Engines (Bento Grid) */}
      <section id="engines" className="py-20 px-6 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-heading text-[#FAFAFA]">
            Three High-Performance Dialing Engines
          </h2>
          <p className="text-[#A1A1AA] text-sm max-w-xl mx-auto">
            Calibrated for high-velocity Indian business workflows and strict TRAI regulatory compliance
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-2xl space-y-4"
          >
            <div className="w-12 h-12 rounded-xl bg-[#18181B] border border-[#27272A] text-[#FAFAFA] flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold font-heading text-[#FAFAFA]">Instant Inbound Closer</h3>
            <p className="text-[#A1A1AA] text-xs sm:text-sm leading-relaxed font-sans">
              Catches webhooks from Meta Ads, 99acres, and Google Ads. Automatically dials the lead in under 18 seconds while intent is at its peak.
            </p>
            <div className="pt-2 text-xs text-[#A1A1AA] font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> 74% higher connect rate vs manual teams</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Cal.com live appointment booking</div>
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-2xl space-y-4"
          >
            <div className="w-12 h-12 rounded-xl bg-[#18181B] border border-[#27272A] text-[#FAFAFA] flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold font-heading text-[#FAFAFA]">Smart Campaign Bulk Dialer</h3>
            <p className="text-[#A1A1AA] text-xs sm:text-sm leading-relaxed font-sans">
              Upload spreadsheets with 5,000+ past or cold leads. Runs up to 100 simultaneous calls with strict TRAI 9 AM–8 PM window compliance and DLT protection.
            </p>
            <div className="pt-2 text-xs text-[#A1A1AA] font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Answering Machine Detection (AMD)</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Zero charge for ringing or busy numbers</div>
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
            className="cyber-panel p-8 rounded-2xl space-y-4"
          >
            <div className="w-12 h-12 rounded-xl bg-[#18181B] border border-[#27272A] text-[#FAFAFA] flex items-center justify-center">
              <PhoneCall className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold font-heading text-[#FAFAFA]">24/7 Dedicated Receptionist</h3>
            <p className="text-[#A1A1AA] text-xs sm:text-sm leading-relaxed font-sans">
              Assign a dedicated +91 phone number. Never miss an after-hours buyer, answer complex multi-turn queries, and warm-transfer VIPs to senior sales reps.
            </p>
            <div className="pt-2 text-xs text-[#A1A1AA] font-semibold space-y-1.5 font-mono">
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Unlimited concurrent channel lines</div>
              <div className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Live supervisor whisper &amp; barge-in</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 6-Card Infrastructure Bento Grid */}
      <section className="gsap-reveal py-20 px-6 max-w-6xl mx-auto space-y-10">
        <div className="text-center space-y-3">
          <div className="text-xs uppercase tracking-wider text-emerald-400 font-mono-code font-bold">
            Built In, So You Don&apos;t Have To
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
            Production Telephony &amp; Compliance Out of the Box
          </h2>
          <p className="text-[#A1A1AA] text-sm max-w-2xl mx-auto font-sans">
            Every KallOS workspace ships with Indian carrier trunks, TRAI DLT compliance, automatic retries, and WhatsApp follow-up already wired.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: Server,
              tag: 'PROVISIONING',
              title: 'Numbers in 5 mins',
              desc: 'Instant +91 DLT-verified DIDs with local caller IDs—zero carrier paperwork or SIP trunk setup.',
              stat: '+91 DID Ready',
            },
            {
              icon: RefreshCw,
              tag: 'RETRY & HOURS',
              title: 'Smart Follow-ups & DND',
              desc: 'Remembers returning callers, books requested callbacks automatically, and enforces TRAI windows (Bulk 9 AM–9 PM · Instant 6 AM–10 PM).',
              stat: '99.4% Compliance',
            },
            {
              icon: Globe,
              tag: 'MULTILINGUAL',
              title: '5 Indian Dialects',
              desc: 'Native Sarvam bulbul:v3 voices fluent in Hinglish, Telugu, Hindi, Tamil, and Kannada code-switching.',
              stat: '< 420ms TTFB',
            },
            {
              icon: Clock,
              tag: 'SPEED TO LEAD',
              title: 'Sub-18s Webhook Dial',
              desc: 'CRM, Meta Ads, and website form leads are called before the prospect even closes the browser tab.',
              stat: '< 18s Pickup',
            },
            {
              icon: Headphones,
              tag: 'OMNICHANNEL',
              title: 'Mid-Call WhatsApp Drop',
              desc: 'Sends site visit passes, payment links, and KYC checklists while the prospect is still on the line.',
              stat: 'Instant Dispatch',
            },
            {
              icon: Lock,
              tag: 'SECURITY',
              title: 'DPDP & Audit Ready',
              desc: 'Encrypted call recordings, automated PII masking, and immutable off-host backup snapshots.',
              stat: 'AES-256 Encrypted',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="group p-6 rounded-2xl bg-[#111113] border border-[#27272A] hover:border-zinc-600 transition-colors space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center justify-center text-emerald-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono-code uppercase tracking-wider text-[#A1A1AA] bg-[#09090B] border border-[#27272A] px-2.5 py-1 rounded-full">
                    {card.tag}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#FAFAFA]">{card.title}</h3>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">{card.desc}</p>
                <div className="pt-2 border-t border-[#27272A]/70 text-[11px] font-mono-code text-emerald-400 tabular-nums">
                  {card.stat}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Comparison Matrix */}
      <section id="compare" className="gsap-reveal py-20 px-6 max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="text-xs uppercase tracking-wider text-[#A1A1AA] font-mono font-bold">
            Platform Capabilities Matrix
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-heading text-[#FAFAFA]">
            Why High-Growth Companies Choose KallOS
          </h2>
          <p className="text-[#A1A1AA] text-sm max-w-xl mx-auto font-sans">
            A complete out-of-the-box autonomous platform vs legacy human call centers and raw developer APIs.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse rounded-2xl overflow-hidden border border-[#27272A]">
            <thead>
              <tr className="bg-[#111113] border-b border-[#27272A] text-[#A1A1AA]">
                <th className="p-4 font-bold text-sm text-[#FAFAFA]">Feature / Metric</th>
                <th className="p-4 font-bold text-sm text-[#FAFAFA] bg-[#18181B] border-x border-[#27272A]">
                  <span className="inline-flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" /> KallOS Cloud</span>
                </th>
                <th className="p-4 font-bold text-sm text-[#A1A1AA]">Outpero</th>
                <th className="p-4 font-bold text-sm text-[#A1A1AA]">Human BPO Callers</th>
                <th className="p-4 font-bold text-sm text-[#A1A1AA]">Developer APIs (Vapi/Retell)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A] bg-[#09090B]">
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">Speed to Dial Inbound Leads</td>
                <td className="p-4 text-[#FAFAFA] font-bold bg-[#18181B] border-x border-[#27272A]">&lt; 18 seconds</td>
                <td className="p-4 text-[#A1A1AA]">&lt; 30 seconds</td>
                <td className="p-4 text-rose-400">25 to 90 mins</td>
                <td className="p-4 text-[#A1A1AA]">Requires custom code</td>
              </tr>
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">Native Vernacular Dialects</td>
                <td className="p-4 text-[#FAFAFA] font-bold bg-[#18181B] border-x border-[#27272A]">5 Indian Languages</td>
                <td className="p-4 text-[#A1A1AA]">5 Languages</td>
                <td className="p-4 text-[#A1A1AA]">Limited by agent hire</td>
                <td className="p-4 text-rose-400">English primary (poor Indian TTS)</td>
              </tr>
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">TRAI DLT &amp; DNC Protection</td>
                <td className="p-4 text-[#10B981] font-bold bg-[#18181B] border-x border-[#27272A]">100% Automated Scrub</td>
                <td className="p-4 text-[#10B981] font-bold">Supported</td>
                <td className="p-4 text-amber-400">Manual error prone</td>
                <td className="p-4 text-rose-400">None (BYO carrier)</td>
              </tr>
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">Automated WhatsApp VIP Pass</td>
                <td className="p-4 text-[#10B981] font-bold bg-[#18181B] border-x border-[#27272A]">Immediate Mid-Call</td>
                <td className="p-4 text-[#A1A1AA]">Post-Call</td>
                <td className="p-4 text-amber-400">Manual typing after call</td>
                <td className="p-4 text-rose-400">None (Manual webhook setup)</td>
              </tr>
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">Call Concurrency Capacity</td>
                <td className="p-4 text-[#FAFAFA] font-bold bg-[#18181B] border-x border-[#27272A]">100+ Parallel Lines</td>
                <td className="p-4 text-[#A1A1AA]">Multi-channel add-on</td>
                <td className="p-4 text-rose-400">1 call per human</td>
                <td className="p-4 text-[#A1A1AA]">Rate limited by API tier</td>
              </tr>
              <tr>
                <td className="p-4 text-[#FAFAFA] font-semibold">Cost per Connected Minute</td>
                <td className="p-4 text-[#FAFAFA] font-bold bg-[#18181B] border-x border-[#27272A]">₹ 5.00 / min</td>
                <td className="p-4 text-[#A1A1AA]">₹ 6.00 / min</td>
                <td className="p-4 text-rose-400">₹ 18,000/mo fixed + desk</td>
                <td className="p-4 text-[#A1A1AA]">$0.05 + STT + LLM + TTS + SIP</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Unit Economics & ROI Calculator */}
      <section id="calculator" className="py-20 px-6 max-w-4xl mx-auto space-y-8">
        <div className="cyber-panel p-8 sm:p-12 rounded-2xl space-y-8">
          <div className="text-center space-y-2">
            <div className="text-xs uppercase tracking-wider text-[#A1A1AA] font-mono font-bold flex items-center justify-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> Unit Economics &amp; ROI Calculator
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight font-heading text-[#FAFAFA]">
              Compare AI Telecalling vs. Human Call Center
            </h2>
            <p className="text-[#A1A1AA] text-xs sm:text-sm font-sans">
              Calculate exact savings on salaries, dialer software, attrition, and dropped leads.
            </p>
          </div>

          <div className="space-y-4 bg-[#09090B] p-6 rounded-xl border border-[#27272A]">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#FAFAFA] font-semibold font-sans">Monthly Calling Minutes:</span>
              <span className="font-extrabold text-[#FAFAFA] font-mono text-xl tabular-nums">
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
              className="w-full accent-[#FAFAFA] h-2 bg-zinc-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2">
              <div className="text-xs text-[#A1A1AA] uppercase font-bold tracking-wider font-mono">
                Traditional Human Call Center
              </div>
              <div className="text-3xl font-extrabold text-rose-400 font-mono tabular-nums">
                ₹ {(Math.ceil(minutes / 2400) * 22000).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-[#A1A1AA] font-sans leading-relaxed">
                Requires {Math.ceil(minutes / 2400)} human agents @ ₹22,000/mo salary + manager overhead, sick leaves, and 30-minute response lag.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2">
              <div className="text-xs text-[#FAFAFA] uppercase font-bold tracking-wider font-mono">
                KallOS Autonomous Cloud
              </div>
              <div className="text-3xl font-extrabold text-[#FAFAFA] font-mono tabular-nums">
                ₹ {(minutes * 5).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-[#A1A1AA] font-sans leading-relaxed">
                Instant &lt; 18s pickup speed, zero fixed salary, 100% transcript logging, zero training time, and 24/7 uptime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Developer API & Telemetry Showcase */}
      <ApiShowcase onOpenConsole={onOpenConsole} />

      {/* Pricing Table */}
      <section id="pricing" className="gsap-reveal py-20 px-6 max-w-6xl mx-auto space-y-10">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-[#A1A1AA] font-mono font-bold">Transparent Unit Rates</div>
          <h2 className="text-3xl font-extrabold tracking-tight font-heading text-[#FAFAFA]">Pay-Per-Connected-Minute Billing</h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] font-sans">
            No monthly seat licenses. Billed in 30-second blocks on connected talk time only — ₹0 for ringing, busy, or unanswered calls.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div
            whileHover={{ y: -4 }}
            className="cyber-panel p-8 rounded-2xl space-y-4"
          >
            <div className="text-xs uppercase font-bold text-[#A1A1AA] tracking-wider font-mono">Standard Voice</div>
            <div className="text-4xl font-extrabold text-[#FAFAFA] font-mono tabular-nums">
              ₹ 5.00 <span className="text-xs text-[#A1A1AA] font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed font-sans">
              Metro Hinglish &amp; Urban Hindi. Optimized for high-volume lead qualification and pan-India outbound sales.
            </p>
            <ul className="text-xs text-[#FAFAFA] space-y-2 pt-3 border-t border-[#27272A] font-mono">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Transparent per-connected-minute billing</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> Zero charge on voicemail/busy calls</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#FAFAFA]" /> 50 free minutes on signup</li>
            </ul>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            className="cyber-panel p-8 rounded-2xl space-y-4 border-emerald-500/40 relative"
          >
            <span className="absolute top-5 right-6 text-[10px] font-bold uppercase bg-[#FAFAFA] text-[#09090B] px-2.5 py-0.5 rounded-full font-mono">
              Most Popular
            </span>
            <div className="text-xs uppercase font-bold text-[#FAFAFA] tracking-wider font-mono">Regional &amp; Multi-Lingual</div>
            <div className="text-4xl font-extrabold text-[#FAFAFA] font-mono tabular-nums">
              ₹ 6.80 <span className="text-xs text-[#A1A1AA] font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed font-sans">
              Telugu, Tamil, Kannada, Hindi &amp; Hinglish. Fluid code-switching between vernacular and English.
            </p>
            <ul className="text-xs text-[#FAFAFA] space-y-2 pt-3 border-t border-[#27272A] font-mono">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Native vernacular accents</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Automated mid-call WhatsApp drop</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Real-time supervisor barge-in</li>
            </ul>
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            className="cyber-panel p-8 rounded-2xl space-y-4"
          >
            <div className="text-xs uppercase font-bold text-emerald-400 tracking-wider font-mono">Enterprise Volume</div>
            <div className="text-4xl font-extrabold text-[#FAFAFA] font-mono tabular-nums">
              ₹ 3.50 <span className="text-xs text-[#A1A1AA] font-sans font-normal">/ connected min</span>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed font-sans">
              For 50,000+ monthly minutes with custom SIP trunking, dedicated concurrency, and SLA guarantees.
            </p>
            <ul className="text-xs text-[#FAFAFA] space-y-2 pt-3 border-t border-[#27272A] font-mono">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> 100+ parallel carrier channels</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Custom CRM &amp; ERP webhooks</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400" /> Dedicated Solutions Engineer</li>
            </ul>
          </motion.div>
        </div>

        {/* Dedicated +91 Number Add-on Bar */}
        <div className="rounded-2xl border border-[#27272A] bg-[#111113] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono-code uppercase tracking-wider text-emerald-400 font-semibold">
              Optional Telecom Add-On
            </div>
            <div className="text-sm sm:text-base font-semibold text-[#FAFAFA]">
              Dedicated +91 DLT-Verified Caller ID
            </div>
            <div className="text-xs text-[#A1A1AA]">
              Own your branded inbound/outbound Indian virtual number with zero spam-flagging risk.
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl font-extrabold text-[#FAFAFA] font-mono tabular-nums">
              ₹ 649 <span className="text-xs text-[#A1A1AA] font-normal">/ month</span>
            </div>
          </div>
        </div>

        <div className="text-center pt-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenConsole}
            className="px-8 py-4 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-sm transition inline-flex items-center gap-2"
          >
            <span>Start Free Trial (No Credit Card Required)</span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#27272A] py-12 px-6 max-w-6xl mx-auto text-xs text-[#A1A1AA] flex flex-wrap items-center justify-between gap-4 font-mono">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#FAFAFA]" />
          <span>TRAI TCCCPR &amp; DLT-registered telecom integration · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 KallOS Cloud Inc. Engineered for enterprise revenue calling.
        </div>
      </footer>

      {/* In-Browser Interactive Call Demo Modal */}
      <AnimatePresence>
        {isDemoCallOpen && (
          <div
            onClick={() => handleEndDemoCall(true)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-lg bg-[#111113] border border-[#27272A] rounded-2xl p-6 sm:p-8 space-y-6 relative overflow-hidden"
            >
              {/* Top Call Status Header */}
              <div className="flex items-center justify-between border-b border-[#27272A] pb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    demoCallStatus === 'ringing'
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse'
                      : demoCallStatus === 'connected'
                      ? 'bg-emerald-500/15 text-[#10B981] border border-emerald-500/30'
                      : 'bg-zinc-800 text-[#A1A1AA]'
                  }`}>
                    <PhoneCall className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-base text-[#FAFAFA] font-heading">
                      {voiceScenarios[heroDialect].speaker}
                    </h4>
                    <div className="text-xs font-mono text-[#A1A1AA] flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${demoCallStatus === 'connected' ? 'bg-[#10B981] animate-pulse' : 'bg-amber-400'}`} />
                      <span>{demoCallStatus === 'ringing' ? 'Dialing +91 Carrier Trunk (Ringing...)' : 'Call Connected · Live Audio'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleEndDemoCall(false)}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 text-xs font-mono hover:bg-rose-500/25 transition flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    <span>Hang Up</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close live call modal"
                    onClick={() => handleEndDemoCall(true)}
                    className="p-1.5 rounded-xl bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA] border border-[#27272A] transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Call Waveform & Speaking Visualizer */}
              {demoCallStatus === 'connected' && (
                <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isAiSpeaking ? 'bg-[#18181B] text-[#FAFAFA] border border-[#27272A]' : 'bg-zinc-900 text-[#A1A1AA]'}`}>
                      <Volume2 className={`w-4 h-4 ${isAiSpeaking ? 'animate-pulse' : ''}`} />
                    </div>
                    <div className="text-xs font-mono">
                      <div className="text-[#FAFAFA] font-bold">{isAiSpeaking ? 'AI Closer is Speaking...' : 'AI Closer is Listening to You'}</div>
                      <div className="text-[10px] text-[#A1A1AA]">Low-latency acoustic duplex stream</div>
                    </div>
                  </div>

                  {/* Dynamic Equalizer */}
                  <div className="flex items-center gap-1 h-6">
                    {[10, 22, 16, 28, 14, 24, 18, 12].map((h, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full transition-all duration-150 ${isAiSpeaking ? 'bg-[#10B981] animate-pulse' : 'bg-zinc-700'}`}
                        style={{ height: isAiSpeaking ? `${h}px` : '4px' }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Transcript Display */}
              <div className="space-y-3 max-h-56 overflow-y-auto pr-1 font-sans text-xs">
                {demoCallStatus === 'ringing' && (
                  <div className="text-center py-8 text-[#A1A1AA] font-mono text-xs animate-pulse">
                    Connecting to Bangalore telecom PRI switchboard...
                  </div>
                )}
                {demoTranscript.map((t, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3.5 rounded-xl leading-relaxed ${
                      t.role === 'agent'
                        ? 'bg-[#18181B] border border-[#27272A] text-[#FAFAFA] rounded-tl-none mr-6'
                        : 'bg-[#09090B] border border-[#27272A] text-[#A1A1AA] rounded-tr-none ml-6'
                    }`}
                  >
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#A1A1AA] mb-1">
                      {t.role === 'agent' ? 'AI Closer (KallOS)' : 'You (Lead)'}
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
                  className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[#10B981] text-xs font-mono flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>WhatsApp VIP Gate Pass Dispatched to +91 98765 43210</span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                </motion.div>
              )}

              {/* Interactive Quick Spoken Replies */}
              {demoCallStatus === 'connected' && (
                <div className="space-y-2 pt-2 border-t border-[#27272A]">
                  <div className="text-[11px] font-mono text-[#A1A1AA]">
                    Click a quick objection or customer response to test the AI reply:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      onClick={() => handleDemoUserRespond("Corner 3BHK flats ka price kitna hai all-inclusive?", 'price')}
                      className="p-2.5 rounded-xl bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] text-xs text-[#FAFAFA] text-left font-mono transition"
                    >
                      "3BHK Price kitna hai?"
                    </button>
                    <button
                      onClick={() => handleDemoUserRespond("Haan Saturday 11:30 AM walkthrough slot finalize kar dijiye.", 'confirm')}
                      className="p-2.5 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-xs text-[#10B981] text-left font-mono transition"
                    >
                      "Saturday 11:30 AM confirm"
                    </button>
                    <button
                      onClick={() => handleDemoUserRespond("Main abhi meeting mein hoon, baad mein brochure dekhunga.", 'busy')}
                      className="p-2.5 rounded-xl bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] text-xs text-[#A1A1AA] text-left font-mono transition"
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
