import { useState } from 'react';
import { Phone, ArrowRight, Check, Shield, Play, Pause } from 'lucide-react';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [activeLang, setActiveLang] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [isPlaying, setIsPlaying] = useState(false);

  const voiceDemos = {
    hinglish: {
      title: "Real Estate Buyer Qualification",
      speaker: "Priya · Bangalore / Hyderabad",
      duration: "0:38",
      dialogue: [
        { speaker: "Agent", text: "Namaste Rahul ji. I'm calling from Horizon Developers regarding your enquiry for the 3BHK residences at Whitefield. Did I catch you at a good time?" },
        { speaker: "Prospect", text: "Yes, I was looking at the floor plans. What is the starting price?" },
        { speaker: "Agent", text: "The 3BHK units start from 1.35 Cr all-inclusive. Possession is scheduled for March 2027. Would you be available this Saturday for a brief site visit?" }
      ],
      whatsappNote: "Location pin and brochure automatically dispatched to WhatsApp upon call completion."
    },
    telugu: {
      title: "Gated Community Advisory",
      speaker: "Kavya · Hyderabad",
      duration: "0:42",
      dialogue: [
        { speaker: "Agent", text: "Namaskaram Suresh garu. Nenu Fortune Heights nundi call chestunnanu. Meeru 2BHK flat kosam website lo enquiry pettaru kada?" },
        { speaker: "Prospect", text: "Avunandi, club house mariyu car parking amenities unnayandi?" },
        { speaker: "Agent", text: "Kandippa unnayandi. Complete gated community with 100% power backup. Ee weekend direct-ga site visit plan cheddama?" }
      ],
      whatsappNote: "Brochure and route map sent to WhatsApp within 10 seconds of call end."
    },
    hindi: {
      title: "Personal Loan Approval & KYC",
      speaker: "Vikram · NCR / Mumbai",
      duration: "0:32",
      dialogue: [
        { speaker: "Agent", text: "Namaste Vikas ji. Main Apex Capital se baat kar raha hoon. Aapke pre-approved business loan ke documentation ke regarding call kiya hai." },
        { speaker: "Prospect", text: "Haan, interest rate kitna lagega aur tenure kya hai?" },
        { speaker: "Agent", text: "Aapke profile par 10.75% annual reducing rate hai with 36 months tenure. Main aapke WhatsApp par digital checklist bhej raha hoon." }
      ],
      whatsappNote: "Instant UPI link and verification checklist dropped directly into borrower's WhatsApp."
    },
    tamil: {
      title: "Automobile Test Drive Booking",
      speaker: "Ananya · Chennai",
      duration: "0:35",
      dialogue: [
        { speaker: "Agent", text: "Vanakkam Karthik sir. Vertex Motors-la irundhu pesuren. Pudhiya EV SUV test drive-kaaga enquiry pannirundheenga?" },
        { speaker: "Prospect", text: "Aama, indha Sunday morning test drive vechikalaama?" },
        { speaker: "Agent", text: "Kandippa sir. Sunday 11 AM-ku slot book pannirukken. Executive ungala direct-a contact pannuvaar." }
      ],
      whatsappNote: "Confirmation pass and dealer address shared via WhatsApp."
    },
    kannada: {
      title: "Healthcare Appointment Confirmation",
      speaker: "Sneha · Bengaluru",
      duration: "0:29",
      dialogue: [
        { speaker: "Agent", text: "Namaskara Rajesh avare. MedLife Clinic indha call maadta iddeve. Naale doctor consultation confirm maadalu call maadidvi." },
        { speaker: "Prospect", text: "Houdu, 4 PM slot confirm aagidya?" },
        { speaker: "Agent", text: "Haudu sir, doctor available iddhaare. Appointment details nimma WhatsApp-ge kalisiddeve." }
      ],
      whatsappNote: "Prescription upload link and token number sent instantly."
    }
  };

  const current = voiceDemos[activeLang];

  return (
    <div className="min-h-screen bg-[#08070c] text-[#e4e2eb] subtle-mesh font-sans selection:bg-[#7c5cfc]/30 selection:text-[#d3c8ff]">
      {/* Top Hairline Indicator */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#7c5cfc]/60 to-transparent fixed top-0 left-0 z-50" />

      {/* Navigation */}
      <header className="fixed top-0 left-0 right-0 z-40 bg-[#08070c]/80 backdrop-blur-md border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#7c5cfc]/15 border border-[#7c5cfc]/30 flex items-center justify-center text-[#7c5cfc]">
              <Phone className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm tracking-tight text-white">Outpero</span>
              <span className="text-[10px] text-[#e6c875] bg-[#e6c875]/10 px-2 py-0.5 rounded border border-[#e6c875]/20 font-medium">India</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-[#9490a5]">
            <a href="#how-it-works" className="hover:text-white transition">Product</a>
            <a href="#voices" className="hover:text-white transition">Voices & Dialects</a>
            <a href="#use-cases" className="hover:text-white transition">Use Cases</a>
            <a href="#pricing" className="hover:text-white transition">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenConsole}
              className="text-xs font-medium text-[#9490a5] hover:text-white px-3 py-1.5 transition"
            >
              Sign In
            </button>
            <button
              onClick={onOpenConsole}
              className="text-xs font-medium bg-white text-[#08070c] hover:bg-[#e4e2eb] px-4 py-2 rounded-lg transition font-medium flex items-center gap-1.5 shadow-sm"
            >
              Start Free <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-36 pb-20 px-6 max-w-5xl mx-auto text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#7c5cfc]/10 border border-[#7c5cfc]/25 text-[#c2b4ff] text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#7c5cfc]" />
          Engineered for Indian Telecalling Workflows
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-semibold tracking-tight text-white max-w-3xl mx-auto leading-[1.15]">
          Autonomous voice agents that speak the way India speaks.
        </h1>

        <p className="text-base sm:text-lg text-[#9490a5] max-w-2xl mx-auto font-normal leading-relaxed">
          Call every incoming web lead in under 30 seconds. Conduct fluid, multi-turn sales conversations in Hinglish, Telugu, Tamil, and Hindi. Log every outcome straight to your CRM.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
          <button
            onClick={onOpenConsole}
            className="px-6 py-3 rounded-lg bg-[#7c5cfc] hover:bg-[#6c48f8] text-white font-medium text-xs sm:text-sm transition flex items-center gap-2 shadow-lg shadow-[#7c5cfc]/20"
          >
            Deploy an Agent in 5 Minutes <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="#voices"
            className="px-6 py-3 rounded-lg bg-[#121118] hover:bg-[#181622] text-[#d1cedd] border border-white/[0.08] font-medium text-xs sm:text-sm transition"
          >
            Listen to Voice Samples
          </a>
        </div>

        <div className="pt-6 flex items-center justify-center gap-8 text-xs text-[#6e6a80]">
          <span>Pay-per-minute billing</span>
          <span>•</span>
          <span>No monthly seat fees</span>
          <span>•</span>
          <span>50 free minutes on signup</span>
        </div>
      </section>

      {/* Voice Showcase Stage */}
      <section id="voices" className="py-16 px-6 max-w-4xl mx-auto">
        <div className="surface-card rounded-2xl p-6 sm:p-8 border border-white/[0.08] shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
            <div>
              <div className="text-xs uppercase tracking-wider text-[#9490a5] font-medium">Interactive Demo</div>
              <h2 className="text-lg font-semibold text-white mt-0.5">{current.title}</h2>
              <div className="text-xs text-[#7c5cfc] mt-0.5">{current.speaker}</div>
            </div>

            {/* Language Pills */}
            <div className="flex items-center gap-1 bg-[#08070c] p-1 rounded-lg border border-white/[0.06]">
              {(['hinglish', 'telugu', 'hindi', 'tamil', 'kannada'] as const).map(lang => (
                <button
                  key={lang}
                  onClick={() => {
                    setActiveLang(lang);
                    setIsPlaying(false);
                  }}
                  className={`px-3 py-1 rounded text-xs font-medium capitalize transition ${
                    activeLang === lang
                      ? 'bg-[#1a1824] text-white border border-white/[0.1]'
                      : 'text-[#9490a5] hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {/* Dialogue Transcript */}
          <div className="space-y-3 font-sans">
            {current.dialogue.map((item, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed ${
                  item.speaker === 'Agent'
                    ? 'bg-[#14121d] border border-[#7c5cfc]/20 text-[#eae7f5]'
                    : 'bg-[#0b0a10] border border-white/[0.06] text-[#b8b4c7] ml-4'
                }`}
              >
                <div className="text-[10px] uppercase font-semibold text-[#8b879c] mb-1">
                  {item.speaker === 'Agent' ? 'Outpero Voice Agent' : 'Customer'}
                </div>
                "{item.text}"
              </div>
            ))}
          </div>

          {/* Audio Player Bar */}
          <div className="bg-[#08070c] p-3.5 rounded-xl border border-white/[0.06] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-8 h-8 rounded-full bg-white text-[#08070c] hover:bg-[#e4e2eb] flex items-center justify-center transition"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
              </button>
              <div className="text-xs text-[#9490a5] font-mono">
                {isPlaying ? 'Streaming audio...' : 'Click to preview audio'}
              </div>
            </div>

            <div className="text-xs text-[#9490a5]">
              Duration: <span className="text-white font-mono">{current.duration}</span>
            </div>
          </div>

          <div className="text-[11px] text-[#6e6a80] border-t border-white/[0.06] pt-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>{current.whatsappNote}</span>
          </div>
        </div>
      </section>

      {/* 3 Core Calling Modes */}
      <section id="how-it-works" className="py-20 px-6 max-w-5xl mx-auto space-y-12">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-[#7c5cfc] font-semibold">Capabilities</div>
          <h2 className="text-3xl font-semibold tracking-tight text-white">Three deployment modes for every workflow</h2>
          <p className="text-xs sm:text-sm text-[#9490a5]">Operate proactive outbound, scheduled campaigns, and inbound support in one unified platform.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="surface-card p-6 rounded-2xl space-y-3">
            <div className="text-xs font-semibold text-white">Instant Lead Follow-Up</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Connects to Meta Ads, Google Forms, and 99acres via webhook. Places an outbound call within 30 seconds of lead capture while intent is highest.
            </p>
            <div className="text-[11px] text-[#7c5cfc] font-medium pt-2">
              Sub-30s speed-to-lead • Cal.com demo booking
            </div>
          </div>

          <div className="surface-card p-6 rounded-2xl space-y-3">
            <div className="text-xs font-semibold text-white">Bulk Campaign Calling</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Upload spreadsheets of older or cold lists. Dials hundreds of contacts concurrently with automatic Answering Machine Detection and TRAI-compliant calling hours.
            </p>
            <div className="text-[11px] text-[#7c5cfc] font-medium pt-2">
              High-concurrency dialing • Never billed for ringing
            </div>
          </div>

          <div className="surface-card p-6 rounded-2xl space-y-3">
            <div className="text-xs font-semibold text-white">24/7 Inbound Receptionist</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Assign a dedicated Indian business number. Handles customer queries round-the-clock, answers FAQs, and performs live warm transfers to human agents.
            </p>
            <div className="text-[11px] text-[#7c5cfc] font-medium pt-2">
              Unlimited concurrent lines • Live agent barge-in
            </div>
          </div>
        </div>
      </section>

      {/* Target Industries */}
      <section id="use-cases" className="py-16 px-6 max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-[#7c5cfc] font-semibold">Industries</div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">Built for India's high-volume sales teams</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="surface-card p-5 rounded-xl space-y-2">
            <div className="text-sm font-semibold text-white">Real Estate Developers</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Qualify property enquiries instantly. Confirm preferred unit sizes, budget eligibility, and book physical site visits on weekends.
            </p>
          </div>

          <div className="surface-card p-5 rounded-xl space-y-2">
            <div className="text-sm font-semibold text-white">NBFCs & Lending Institutions</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Pre-screen loan applicants, collect documentation details, and automate polite EMI reminder calls with instant payment links.
            </p>
          </div>

          <div className="surface-card p-5 rounded-xl space-y-2">
            <div className="text-sm font-semibold text-white">D2C & E-Commerce</div>
            <p className="text-xs text-[#9490a5] leading-relaxed">
              Call buyers to confirm high-value Cash on Delivery (COD) orders before dispatch, dramatically cutting expensive return-to-origin (RTO) losses.
            </p>
          </div>
        </div>
      </section>

      {/* Transparent Pricing Table */}
      <section id="pricing" className="py-20 px-6 max-w-4xl mx-auto space-y-10">
        <div className="text-center space-y-2">
          <div className="text-xs uppercase tracking-wider text-[#7c5cfc] font-semibold">Pricing</div>
          <h2 className="text-3xl font-semibold tracking-tight text-white">Simple, pay-per-minute billing</h2>
          <p className="text-xs sm:text-sm text-[#9490a5]">No monthly user licenses. You only pay for connected conversation minutes.</p>
        </div>

        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#08070c] p-6 rounded-xl border border-white/[0.06] space-y-3">
              <div className="text-xs font-semibold text-white">Standard Voice</div>
              <div className="text-3xl font-semibold text-white font-mono">₹ 5.00 <span className="text-xs text-[#9490a5] font-sans">/ connected min</span></div>
              <p className="text-xs text-[#9490a5] leading-relaxed">
                Hinglish and North Indian Hindi. Optimized for high-volume lead qualification and national outreach.
              </p>
              <div className="text-[11px] text-[#6e6a80] pt-2">Billed per second after first 30s.</div>
            </div>

            <div className="bg-[#12111b] p-6 rounded-xl border border-[#7c5cfc]/30 space-y-3">
              <div className="text-xs font-semibold text-[#c5b8ff]">Regional & Multi-Lingual</div>
              <div className="text-3xl font-semibold text-white font-mono">₹ 6.80 <span className="text-xs text-[#9490a5] font-sans">/ connected min</span></div>
              <p className="text-xs text-[#9490a5] leading-relaxed">
                Telugu, Tamil, Kannada, Marathi, and regional accents. Fluid code-switching between vernacular and English.
              </p>
              <div className="text-[11px] text-[#7c5cfc] pt-2">Includes automated WhatsApp confirmation dispatch.</div>
            </div>
          </div>

          {/* Add-ons Row */}
          <div className="border-t border-white/[0.06] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#9490a5]">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#7c5cfc]" />
              <span>Dedicated +91 Business Number: <strong>₹ 649 / month</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#7c5cfc]" />
              <span>Free Signup Balance: <strong>50 trial minutes included</strong></span>
            </div>
          </div>

          <div className="text-center pt-2">
            <button
              onClick={onOpenConsole}
              className="px-8 py-3 rounded-lg bg-[#7c5cfc] hover:bg-[#6c48f8] text-white font-medium text-xs sm:text-sm transition shadow-lg shadow-[#7c5cfc]/20"
            >
              Start Free Trial (No Credit Card Required) →
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-12 px-6 max-w-6xl mx-auto text-xs text-[#6e6a80] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-[#7c5cfc]" />
          <span>TRAI TCCCP Compliant · DLT-Registered Telecom Integration · DPDP Act Compliant</span>
        </div>
        <div>
          © 2026 Outpero Systems. Built for Indian enterprise sales workflows.
        </div>
      </footer>
    </div>
  );
};
