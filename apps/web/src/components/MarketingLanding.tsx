import React, { useState } from 'react';
import { PhoneCall, ArrowRight, ChevronDown, Mic, History, Calendar, MessageSquare, PhoneForwarded, Check, ShieldCheck } from 'lucide-react';

interface MarketingLandingProps {
  onOpenConsole: () => void;
}

export const MarketingLanding: React.FC<MarketingLandingProps> = ({ onOpenConsole }) => {
  const [briefText, setBriefText] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('Hindi');
  const [activeTabLang, setActiveTabLang] = useState<'hindi' | 'telugu' | 'tamil' | 'kannada' | 'malayalam' | 'marathi' | 'english'>('hindi');

  const chipPrompts = [
    { label: "Remind about renewals", text: "Call policyholders 7 days before their health insurance renewal is due. Explain the no-claim bonus benefit and answer any query about premium payment methods." },
    { label: "Call new property leads", text: "Call every new property enquiry within 30 seconds. Ask if they want 2BHK or 3BHK, verify their budget, and confirm if they can come for a physical site visit this Saturday or Sunday." },
    { label: "Wake up an old list", text: "Call contacts from our old exhibition lead sheet who went quiet. Ask if they are still searching or have already purchased, and offer a special festive discount." },
    { label: "Confirm cash on delivery", text: "Call buyers who placed Cash on Delivery orders above 1,500 rupees. Confirm their complete delivery address and let them know the estimated delivery date." }
  ];

  const languageMockups = {
    hindi: {
      agentName: "Meera",
      langTag: "Hindi",
      transcript: [
        { role: "agent", text: "नमस्ते राहुल जी! मैं फॉर्च्यून हाइट्स से मीरा बात कर रही हूँ। आपने हमारी 3BHK प्रॉपर्टी के लिए वेबसाइट पर इन्क्वायरी की थी?" },
        { role: "lead", text: "हाँजी, क्या आप बता सकती हैं कि पज़ेशन कब तक मिलेगा?" },
        { role: "agent", text: "बिल्कुल सर! पज़ेशन दिसंबर 2026 तक रेडी है। क्या आप इस शनिवार दोपहर को साइट विज़िट प्लान कर सकते हैं?" }
      ]
    },
    telugu: {
      agentName: "Kavya",
      langTag: "Telugu",
      transcript: [
        { role: "agent", text: "నమస్కారం సురేష్ గారు! నేను ఫార్చ్యూన్ రియల్ ఎస్టేట్ నుండి కావ్య మాట్లాడుతున్నాను. 2BHK ఫ్లాట్ కోసం ఎంక్వైరీ చేశారు కదా?" },
        { role: "lead", text: "అవునండి, గేటెడ్ కమ్యూనిటీ క్లబ్ హౌస్ మరియు జిమ్ ఉన్నాయా?" },
        { role: "agent", text: "ఖచ్చితంగా ఉన్నాయండి! స్విమ్మింగ్ పూల్, క్లబ్ హౌస్ అన్నీ సిద్ధంగా ఉన్నాయి. ఈ వీకెండ్ సైట్ విజిట్ షెడ్యూల్ చేయమంటారా?" }
      ]
    },
    tamil: {
      agentName: "Ananya",
      langTag: "Tamil",
      transcript: [
        { role: "agent", text: "வணக்கம் கார்த்திக் சார்! நான் அனன்யா பேசுகிறேன். ஓ.எம்.ஆர் புராஜெக்ட் பற்றி வெப்சைட்டில் கேட்டிருந்தீர்களா?" },
        { role: "lead", text: "ஆமாம், மெட்ரோ ஸ்டேஷன் பக்கத்தில் இருக்கா?" },
        { role: "agent", text: "கண்டிப்பாக சார், நடந்தே செல்லும் தூரத்தில் 500 மீட்டரில் இருக்கிறது. இந்த ஞாயிறு நேரடி விசிட் வைக்கலாமா?" }
      ]
    },
    kannada: {
      agentName: "Sneha",
      langTag: "Kannada",
      transcript: [
        { role: "agent", text: "ನಮಸ್ಕಾರ ರಾಜೇಶ್ ಅವರೇ! ವೈಟ್‌ಫೀಲ್ಡ್ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಾಗಿ ವಿಚಾರಿಸಿದ್ದಿರಾ?" },
        { role: "lead", text: "ಹೌದು, ಬ್ಯಾಂಕ್ ಲೋನ್ ಸೌಲಭ್ಯ ಇದೆಯಾ?" },
        { role: "agent", text: "ಖಂಡಿತ ಸರ್, SBI ಮತ್ತು HDFC ಇಂದ ಪ್ರಿ-ಅಪ್ರೂವ್ಡ್ ಲೋನ್ ಇದೆ. ನಾಳೆ ಸೈಟ್ ವಿಸಿಟ್ ಮಾಡ್ತೀರಾ?" }
      ]
    },
    malayalam: {
      agentName: "Reshma",
      langTag: "Malayalam",
      transcript: [
        { role: "agent", text: "നമസ്കാരം അനിൽ സാർ! കൊച്ചിയിലെ പുതിയ വില്ല പ്രൊജക്റ്റിനെക്കുറിച്ച് ചോദിച്ചിരുന്നല്ലോ?" },
        { role: "lead", text: "അതെ, ഫാമിലിക്ക് താമസിക്കാൻ അനുയോജ്യമാണോ?" },
        { role: "agent", text: "തീർച്ചയായും സാർ, എല്ലാ ആധുനിക സൗകര്യങ്ങളുമുള്ള ശാന്തമായ അന്തരീക്ഷമാണ്. നേരിൽ കാണാൻ സമയം അനുവദിക്കാമോ?" }
      ]
    },
    marathi: {
      agentName: "Pooja",
      langTag: "Marathi",
      transcript: [
        { role: "agent", text: "नमस्कार सचिन जी! मी पूजा बोलतेय. पुण्यात नवीन 2BHK फ्लॅटबद्दल तुम्ही चौकशी केली होती?" },
        { role: "lead", text: "हो, बजेट काय आहे आणि लोकेशन कुठे आहे?" },
        { role: "agent", text: "बाणेर मेन रोड जवळ आहे आणि बजेट 85 लाखांपासून सुरू होते. या रविवारी विझिट ठरवायची का?" }
      ]
    },
    english: {
      agentName: "Rachel",
      langTag: "Indian English",
      transcript: [
        { role: "agent", text: "Hi Rohan! I'm calling from Vertex Heights regarding your enquiry for our 3BHK premium residences." },
        { role: "lead", text: "Hi, yes. What is the approximate carpet area for the corner units?" },
        { role: "agent", text: "The corner residences offer 1,850 sq.ft of carpet area with open balconies. Can we lock in a 15-minute walkthrough this Saturday at 11 AM?" }
      ]
    }
  };

  const activeMockup = languageMockups[activeTabLang];

  return (
    <div className="min-h-screen bg-[#f6f6f8] text-[#0f0f14] relative selection:bg-[#7a50dc]/20 selection:text-[#5b3be0] overflow-x-hidden font-sans">
      {/* Top Gradient Progress Accent */}
      <div 
        className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left"
        style={{ background: 'linear-gradient(90deg, #8C66E4, #5B3BE0 60%, #E7B84B)' }}
      />

      {/* Floating Pill Header */}
      <header className="sticky top-0 z-50 pt-3 px-4 sm:px-5 pointer-events-none">
        <div className="relative pointer-events-auto mx-auto max-w-[1160px] flex items-center justify-between rounded-full border border-[#e4e4e9]/80 bg-white/90 backdrop-blur-md px-4 sm:px-6 h-[58px] shadow-[0_4px_18px_-10px_rgba(30,20,60,0.12)]">
          <div className="flex items-center gap-6">
            <a href="/" className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#7a50dc] flex items-center justify-center text-white font-bold text-xs shadow-md shadow-[#7a50dc]/30">
                O
              </div>
              <span className="font-extrabold text-lg tracking-tight text-[#0f0f14]">Outpero</span>
            </a>

            <nav className="hidden lg:flex items-center gap-1 text-[13.5px]">
              <button className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[#3d3d48] hover:text-[#0f0f14] hover:bg-[#f0f0f4] font-medium transition">
                Product <ChevronDown className="w-3.5 h-3.5 text-[#6b6b78]" />
              </button>
              <a href="#voices" className="px-3 py-1.5 rounded-full text-[#3d3d48] hover:text-[#0f0f14] hover:bg-[#f0f0f4] font-medium transition">
                Voices
              </a>
              <a href="#pricing" className="px-3 py-1.5 rounded-full text-[#3d3d48] hover:text-[#0f0f14] hover:bg-[#f0f0f4] font-medium transition">
                Pricing
              </a>
              <a href="#contact" className="px-3 py-1.5 rounded-full text-[#3d3d48] hover:text-[#0f0f14] hover:bg-[#f0f0f4] font-medium transition">
                Contact
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onOpenConsole}
              className="text-[13px] font-medium text-[#3d3d48] hover:text-[#0f0f14] px-3.5 py-1.5 transition"
            >
              Sign in
            </button>
            <button
              onClick={onOpenConsole}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold text-white bg-[#7a50dc] hover:bg-[#673fc4] transition shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_8px_20px_-8px_rgba(122,80,220,0.7)]"
            >
              Start free <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 px-4 sm:px-6">
        <div className="absolute inset-0 grid-bg pointer-events-none" />
        <div 
          className="hidden sm:block absolute left-1/2 -translate-x-1/2 top-[32%] w-[1100px] h-[520px] rounded-full opacity-[0.24] blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(closest-side, #8C66E4, transparent)' }}
        />

        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-[#e4e4e9] bg-white/95 shadow-sm text-xs font-semibold text-[#3d3d48]">
            <div className="w-5 h-5 rounded-full bg-[#7a50dc] flex items-center justify-center text-white">
              <PhoneCall className="w-3 h-3" />
            </div>
            <span>India's most natural-sounding voice agents</span>
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-[#0f0f14] leading-[1.08]">
            AI telecalling software.
          </h1>

          <p className="text-base sm:text-lg text-[#6b6b78] max-w-2xl mx-auto font-normal leading-relaxed">
            Voice agents that call every new lead in under 30 seconds, work through your lists in 7 Indian languages, and log every outcome. From ₹5/min.
          </p>

          {/* Outpero's Signature Dark Prompt Stage */}
          <div className="pt-6 max-w-3xl mx-auto">
            <div 
              className="rounded-[28px] p-1.5 shadow-[0_24px_60px_-15px_rgba(30,15,60,0.25)]"
              style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.40), rgba(255,255,255,0.08))' }}
            >
              <div 
                className="relative flex flex-col rounded-[22px] text-white p-5 sm:p-7 text-left overflow-hidden shadow-inner"
                style={{ background: 'radial-gradient(130% 140% at 0% 0%, #2C1B53 0%, #1B1031 58%, #0E0820 100%)' }}
              >
                {/* Glow sphere accent inside stage */}
                <span 
                  aria-hidden="true" 
                  className="pointer-events-none absolute -top-24 right-[15%] w-[380px] h-[380px] rounded-full opacity-35 blur-2xl" 
                  style={{ background: 'radial-gradient(closest-side, #9B72F0, transparent)' }} 
                />

                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 z-10">
                  <label htmlFor="stage-brief" className="text-base sm:text-lg font-semibold tracking-tight text-white">
                    What should your AI telecaller do?
                  </label>
                  <div className="relative inline-flex items-center gap-1 text-xs text-[#bda2f3] bg-white/10 px-2.5 py-1 rounded-lg border border-white/10">
                    <span>in {selectedLanguage}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-white/60" />
                    <select
                      value={selectedLanguage}
                      onChange={(e) => setSelectedLanguage(e.target.value)}
                      aria-label="Language selection"
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    >
                      <option value="Hindi">Hindi</option>
                      <option value="Telugu">Telugu</option>
                      <option value="Tamil">Tamil</option>
                      <option value="Kannada">Kannada</option>
                      <option value="Malayalam">Malayalam</option>
                      <option value="Marathi">Marathi</option>
                      <option value="English">English</option>
                    </select>
                  </div>
                </div>

                <textarea
                  id="stage-brief"
                  rows={3}
                  value={briefText}
                  onChange={(e) => setBriefText(e.target.value)}
                  placeholder="Describe it like you're briefing a person... e.g. Call every new property enquiry within 30 seconds. Ask if they want 2BHK or 3BHK, their budget, and lock in a site visit for this weekend."
                  className="w-full bg-transparent text-white placeholder-white/40 text-sm sm:text-base outline-none resize-none leading-relaxed z-10 font-normal"
                />

                <div className="flex items-center justify-between pt-4 border-t border-white/10 z-10 mt-2">
                  <span className="text-xs text-white/50 hidden sm:inline">
                    7 languages supported · Real-time low latency
                  </span>

                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      title="Describe it by voice"
                      onClick={() => setBriefText("Call every new property enquiry within 30 seconds. Confirm whether they want 2BHK or 3BHK, verify their budget, and confirm if they can come for a physical site visit this Saturday or Sunday.")}
                      className="relative grid place-items-center w-10 h-10 rounded-full transition-colors bg-white/[0.08] hover:bg-white/[0.18] text-white/90"
                    >
                      <Mic className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={onOpenConsole}
                      title="Hire and create agent"
                      className="grid place-items-center w-11 h-11 rounded-full bg-white text-[#1b1031] hover:bg-white/90 transition shadow-[0_8px_22px_-6px_rgba(155,114,240,0.9)] font-bold"
                    >
                      <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Prompt Chips */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-[#6b6b78] font-medium mr-1">Try:</span>
              {chipPrompts.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setBriefText(chip.text)}
                  className="px-3 py-1.5 rounded-full border border-[#e4e4e9] bg-white hover:border-[#7a50dc]/40 hover:text-[#7a50dc] text-[#3d3d48] font-medium transition shadow-sm"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* The Signature Outpero Voice Agent Orb & Floating Capability Cards */}
        <div className="mt-16 max-w-4xl mx-auto relative min-h-[300px] flex items-center justify-center">
          {/* 4 Floating Badges surrounding central orb */}
          <div className="hidden md:block absolute left-4 top-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#e4e4e9] bg-white shadow-md px-3.5 py-2.5 w-[210px]">
              <span className="grid place-items-center w-9 h-9 rounded-xl text-white bg-[#7a50dc] shrink-0">
                <PhoneForwarded className="w-4 h-4" />
              </span>
              <div className="text-left text-xs leading-tight">
                <span className="block text-[11px] text-[#6b6b78]">Call transfer</span>
                <span className="block font-semibold text-[#0f0f14]">Sent to your team</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block absolute left-8 bottom-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#e4e4e9] bg-white shadow-md px-3.5 py-2.5 w-[210px]">
              <span className="grid place-items-center w-9 h-9 rounded-xl text-white bg-[#7a50dc] shrink-0">
                <History className="w-4 h-4" />
              </span>
              <div className="text-left text-xs leading-tight">
                <span className="block text-[11px] text-[#6b6b78]">Caller memory</span>
                <span className="block font-semibold text-[#0f0f14]">Remembered Rahul</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block absolute right-4 top-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#e4e4e9] bg-white shadow-md px-3.5 py-2.5 w-[220px]">
              <span className="grid place-items-center w-9 h-9 rounded-xl text-white bg-[#0f9d58] shrink-0">
                <Calendar className="w-4 h-4" />
              </span>
              <div className="text-left text-xs leading-tight">
                <span className="block text-[11px] text-[#6b6b78]">Google Calendar</span>
                <span className="block font-semibold text-[#0f0f14]">Site visit confirmed</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block absolute right-8 bottom-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#e4e4e9] bg-white shadow-md px-3.5 py-2.5 w-[210px]">
              <span className="grid place-items-center w-9 h-9 rounded-xl text-white bg-[#25d366] shrink-0">
                <MessageSquare className="w-4 h-4" />
              </span>
              <div className="text-left text-xs leading-tight">
                <span className="block text-[11px] text-[#6b6b78]">WhatsApp Business</span>
                <span className="block font-semibold text-[#0f0f14]">Sent on WhatsApp</span>
              </div>
            </div>
          </div>

          {/* Central Pulsing Agent Orb */}
          <div className="flex flex-col items-center z-10">
            <div 
              className="relative grid place-items-center w-[114px] h-[114px] rounded-full text-white"
              style={{
                background: 'radial-gradient(120% 120% at 30% 20%, #3A2470 0%, #1B1031 60%, #0E0820 100%)',
                boxShadow: '0 0 0 8px rgba(122,80,220,0.08), 0 0 0 16px rgba(122,80,220,0.05), 0 24px 50px -18px rgba(60,30,140,0.5)'
              }}
            >
              <div className="flex flex-col items-center gap-1.5">
                <Mic className="w-5 h-5 text-white" />
                {/* Outpero's frequency animated bars */}
                <div className="flex items-end gap-[2.5px] h-3">
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-1" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-2" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-3" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-4" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-5" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-6" />
                  <span className="w-[2.5px] rounded-full bg-[#bda2f3] anim-bar-7" />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col items-center rounded-xl bg-white border border-[#e4e4e9] shadow-sm px-3.5 py-1">
              <span className="text-[13px] font-semibold text-[#0f0f14]">Meera</span>
              <span className="text-[11px] text-[#6b6b78]">on a call, in Hindi</span>
            </div>
          </div>
        </div>
      </section>

      {/* "How it works" Language Showcase Section (Exact Outpero layout) */}
      <section id="voices" className="py-20 px-4 sm:px-6 bg-[#f0f0f4] border-y border-[#e4e4e9]">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0f0f14]">How it works</h2>
            <p className="text-sm text-[#6b6b78]">Listen to natural, multi-turn conversations across 7 Indian languages</p>
          </div>

          {/* Language Tabs Pill Container */}
          <div className="flex justify-center">
            <div className="flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-2xl bg-white border border-[#e4e4e9] shadow-sm max-w-full">
              {(['hindi', 'telugu', 'tamil', 'kannada', 'malayalam', 'marathi', 'english'] as const).map(lang => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setActiveTabLang(lang)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold transition ${
                    activeTabLang === lang
                      ? 'bg-[#0f0f14] text-white shadow-sm'
                      : 'text-[#6b6b78] hover:text-[#0f0f14] hover:bg-[#f6f6f8]'
                  }`}
                >
                  {lang === 'hindi' && 'हिन्दी'}
                  {lang === 'telugu' && 'తెలుగు'}
                  {lang === 'tamil' && 'தமிழ்'}
                  {lang === 'kannada' && 'ಕನ್ನಡ'}
                  {lang === 'malayalam' && 'മലയാളം'}
                  {lang === 'marathi' && 'मराठी'}
                  {lang === 'english' && 'English'}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Phone Mockup & Transcript */}
          <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-[#e4e4e9] p-6 sm:p-8 shadow-xl grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Left simulated phone */}
            <div className="md:col-span-5 flex flex-col items-center">
              <div className="w-[240px] rounded-[36px] border-[6px] border-[#0f0f14] bg-[#0f0f14] p-3 shadow-2xl relative text-white">
                <div className="w-20 h-4 bg-[#0f0f14] rounded-full mx-auto mb-4" />
                <div className="flex flex-col items-center text-center space-y-2 py-4">
                  <div className="w-14 h-14 rounded-full bg-[#7a50dc] flex items-center justify-center text-white text-lg font-bold shadow-lg shadow-[#7a50dc]/40">
                    {activeMockup.agentName[0]}
                  </div>
                  <div>
                    <div className="font-bold text-sm text-white">{activeMockup.agentName}</div>
                    <div className="text-[11px] text-[#bda2f3]">Live Call · {activeMockup.langTag}</div>
                  </div>
                </div>

                <div className="bg-[#1b1031] rounded-2xl p-3 text-[11px] text-white/90 space-y-2 mb-4 leading-relaxed font-sans">
                  "{activeMockup.transcript[0].text.slice(0, 80)}..."
                </div>

                <div className="flex items-center justify-center gap-4 py-2">
                  <div className="w-10 h-10 rounded-full bg-rose-600 flex items-center justify-center text-white text-xs font-bold">
                    End
                  </div>
                </div>
              </div>
            </div>

            {/* Right Dialogue Feed */}
            <div className="md:col-span-7 space-y-3.5">
              <div className="text-xs uppercase tracking-wider text-[#7a50dc] font-bold">Live Transcript</div>
              {activeMockup.transcript.map((msg, i) => (
                <div
                  key={i}
                  className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'agent'
                      ? 'bg-[#f6f6f8] border border-[#e4e4e9] text-[#0f0f14]'
                      : 'bg-[#ede9f8] border border-[#7a50dc]/20 text-[#2c1b53] ml-4'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#6b6b78] uppercase mb-1">
                    {msg.role === 'agent' ? activeMockup.agentName : 'Customer'}
                  </div>
                  {msg.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Core Operating Modes (Outpero exact) */}
      <section className="py-20 px-4 sm:px-6 max-w-5xl mx-auto space-y-12">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-extrabold tracking-tight text-[#0f0f14]">Three ways to put AI to work</h2>
          <p className="text-sm text-[#6b6b78]">Set up your voice employees for instant leads, bulk campaigns, or inbound support.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl border border-[#e4e4e9] p-7 shadow-sm hover:shadow-md transition space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#ede9f8] text-[#7a50dc] flex items-center justify-center font-bold text-lg">
              ⚡
            </div>
            <h3 className="font-bold text-base text-[#0f0f14]">Instant lead follow-up</h3>
            <p className="text-xs text-[#6b6b78] leading-relaxed">
              Dials every web form and Meta lead in under 30 seconds. Checks buyer interest, qualifies budget, and logs outcome directly into your CRM.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-[#e4e4e9] p-7 shadow-sm hover:shadow-md transition space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#ede9f8] text-[#7a50dc] flex items-center justify-center font-bold text-lg">
              📣
            </div>
            <h3 className="font-bold text-base text-[#0f0f14]">Bulk campaign caller</h3>
            <p className="text-xs text-[#6b6b78] leading-relaxed">
              Upload spreadsheets with thousands of contacts. Calls hundreds simultaneously while strictly adhering to TRAI calling hours.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-[#e4e4e9] p-7 shadow-sm hover:shadow-md transition space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#ede9f8] text-[#7a50dc] flex items-center justify-center font-bold text-lg">
              📞
            </div>
            <h3 className="font-bold text-base text-[#0f0f14]">24/7 Inbound receptionist</h3>
            <p className="text-xs text-[#6b6b78] leading-relaxed">
              Never let a customer call ring out. Answers on your dedicated business number, answers FAQs, and transfers qualified callers to your team.
            </p>
          </div>
        </div>
      </section>

      {/* Pricing Section (Exact Outpero ₹5 & ₹6.80) */}
      <section id="pricing" className="py-20 px-4 sm:px-6 bg-[#f0f0f4] border-t border-[#e4e4e9]">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0f0f14]">Simple pay-per-minute pricing</h2>
            <p className="text-sm text-[#6b6b78]">Never pay for unanswered calls or ringing. Only pay for connected talk time.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-[#e4e4e9] p-8 shadow-sm space-y-4">
              <div className="text-xs uppercase font-bold text-[#6b6b78] tracking-wider">Standard Voice</div>
              <div className="text-4xl font-extrabold text-[#0f0f14] font-mono">
                ₹5 <span className="text-sm text-[#6b6b78] font-sans font-normal">/ connected min</span>
              </div>
              <p className="text-xs text-[#6b6b78] leading-relaxed">
                Hindi and North Indian accents. Optimized for high-volume lead qualification and national calling.
              </p>
              <ul className="text-xs text-[#3d3d48] space-y-2 pt-2 border-t border-[#e4e4e9]">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> Per-second billing after 30s</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> Zero charge on voicemail/busy</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> 50 free minutes on signup</li>
              </ul>
            </div>

            <div className="bg-white rounded-3xl border-2 border-[#7a50dc] p-8 shadow-md space-y-4 relative">
              <span className="absolute top-5 right-6 text-[10px] font-bold uppercase bg-[#7a50dc] text-white px-2.5 py-0.5 rounded-full">
                Most Popular
              </span>
              <div className="text-xs uppercase font-bold text-[#7a50dc] tracking-wider">Regional & Multi-Lingual</div>
              <div className="text-4xl font-extrabold text-[#0f0f14] font-mono">
                ₹6.80 <span className="text-sm text-[#6b6b78] font-sans font-normal">/ connected min</span>
              </div>
              <p className="text-xs text-[#6b6b78] leading-relaxed">
                Telugu, Tamil, Kannada, Marathi, Malayalam & English. Fluid code-switching mid-sentence.
              </p>
              <ul className="text-xs text-[#3d3d48] space-y-2 pt-2 border-t border-[#e4e4e9]">
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> Native regional accents</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> Mid-call WhatsApp message delivery</li>
                <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-[#7a50dc]" /> Live calendar appointment booking</li>
              </ul>
            </div>
          </div>

          <div className="text-center pt-4">
            <button
              onClick={onOpenConsole}
              className="px-8 py-3.5 rounded-full bg-[#7a50dc] hover:bg-[#673fc4] text-white font-semibold text-sm transition shadow-lg shadow-[#7a50dc]/30"
            >
              Start free with 50 credits →
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 max-w-6xl mx-auto text-xs text-[#6b6b78] border-t border-[#e4e4e9] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#7a50dc]" />
          <span>TRAI TCCCP & DLT-registered telecom integration. DPDP Act compliant.</span>
        </div>
        <div>
          © 2026 Outpero. A product by OpenDG. All rights reserved.
        </div>
      </footer>
    </div>
  );
};
