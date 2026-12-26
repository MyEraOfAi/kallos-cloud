import { useState, useEffect } from 'react';
import { Check, Volume2, Save, Plus, Bot, Play, X, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { voiceAudio } from '../lib/voiceAudio';
import { motion, AnimatePresence } from 'framer-motion';

interface Agent {
  id: string;
  name: string;
  role: string;
  mode: 'instant_lead' | 'bulk_campaign' | 'inbound_receptionist';
  language: string;
  system_prompt: string;
  first_message: string;
  voice_id: string;
  speed: number;
  natural_spoken?: boolean;
  smart_followups?: boolean;
}

export const AgentStudio: React.FC = () => {
  const [agents, setAgents] = useState<Agent[]>([
    {
      id: '1',
      name: 'Priya',
      role: 'Real Estate Site Visit Closer',
      mode: 'instant_lead',
      language: 'hinglish',
      system_prompt: 'You are Priya, a courteous and consultative senior sales specialist for Horizon Residences Whitefield. Greet the client warmly, answer pricing questions for 3BHK units (₹ 1.35 Cr), highlight private deck amenities, and secure an in-person physical walkthrough for this Saturday at 11:30 AM. Maintain natural, fluent Hinglish tone with conversational rhythm.',
      first_message: 'Namaste Rahul ji! Main Priya bol rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke liye enquiry form submit kiya tha?',
      voice_id: 'sarvam_meera_metro',
      speed: 1.05
    },
    {
      id: '2',
      name: 'Vikram',
      role: 'Loan Payment Specialist',
      mode: 'bulk_campaign',
      language: 'hindi',
      system_prompt: 'You are Vikram from Apex FinServ. Inform the borrower about their upcoming EMI date. Be polite, firm, and offer to send a direct UPI payment link via WhatsApp.',
      first_message: 'Namaste, main Vikram baat kar raha hoon Apex FinServ se aapki monthly EMI schedule ke regarding.',
      voice_id: 'sarvam_arun_urban',
      speed: 1.0
    },
    {
      id: '3',
      name: 'Kavya',
      role: 'Gated Community Tele-Closer',
      mode: 'instant_lead',
      language: 'telugu',
      system_prompt: 'You are Kavya, speaking native conversational Telugu. Confirm interest in Hyderabad gated community villas and send site pass via WhatsApp.',
      first_message: 'Namaskaram garu! Nenu Kavya Fortune Heights nundi call chestunnanu. 2BHK flat kosam query pettaru kada?',
      voice_id: 'sarvam_kavya_telugu',
      speed: 1.0
    }
  ]);

  const [selectedAgent, setSelectedAgent] = useState<Agent>(agents[0]);
  const [isSaved, setIsSaved] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [isHireModalOpen, setIsHireModalOpen] = useState(false);
  const [orgKbs, setOrgKbs] = useState<any[]>([]);
  const [attachedKbs, setAttachedKbs] = useState<any[]>([]);

  const cannedTemplates = [
    {
      title: 'Real Estate: New Enquiries',
      role: 'Property Site Visit Closer',
      mode: 'instant_lead' as const,
      lang: 'hinglish',
      prompt: 'Call every new property enquiry within 18 seconds. Ask which area they are looking in, budget range, and whether for self-use or investment. Secure Saturday 11:30 AM site walkthrough and dispatch WhatsApp digital gate pass.',
      firstMessage: 'Namaste! Main Horizon Residences Whitefield se Priya baat kar rahi hoon. Aapne humare 3BHK flats ke regarding query daali thi. Kya aap 2 minute baat kar sakte hain?'
    },
    {
      title: 'Real Estate: Post-Visit Followup',
      role: 'Client Feedback Specialist',
      mode: 'bulk_campaign' as const,
      lang: 'hinglish',
      prompt: 'Call buyers who visited the project recently. Ask their thoughts on layout, price, and handover date. If comparing with other builders, resolve concerns and offer a personalized pricing sheet.',
      firstMessage: 'Namaste! Main Horizon Residences se bol rahi hoon. Aapne recently hamara site visit kiya tha, main feedback lene ke liye call kar rahi hoon.'
    },
    {
      title: 'Real Estate: Wake Up Old List',
      role: 'Cold List Re-Activator',
      mode: 'bulk_campaign' as const,
      lang: 'hinglish',
      prompt: 'Call previous enquiries who went quiet. Remind them of their initial search, check if they have finalized elsewhere or are still actively looking. Keep calls brief and courteous.',
      firstMessage: 'Hello, main Whitefield Residences se bol rahi hoon. Aapne kuch time pehle apartment ke regarding enquiry ki thi, kya aap abhi bhi active property search me hain?'
    },
    {
      title: 'BFSI: Loan Approval & KYC',
      role: 'Credit Advisor & Document Collector',
      mode: 'instant_lead' as const,
      lang: 'hindi',
      prompt: 'Call business owners with pre-approved loans. Inform them of 10.75% reducing interest rates, verify monthly turnover, and dispatch digital KYC checklist to WhatsApp.',
      firstMessage: 'Namaste! Main Apex Capital se bol raha hoon. Aapke pre-approved business loan ke documentation ke regarding call kiya hai.'
    },
    {
      title: 'Automobile: EV SUV Test Drive',
      role: 'Showroom VIP Experience Executive',
      mode: 'instant_lead' as const,
      lang: 'tamil',
      prompt: 'Call prospective EV SUV buyers, answer range & battery warranty questions, and reserve a test-drive slot for Sunday 11:00 AM.',
      firstMessage: 'Vanakkam sir! Naan Vertex Motors-la irundhu pesuren. Pudhiya EV SUV test drive-kaaga enquiry pannirundheenga. Indha Sunday slot confirm pannikkalaama?'
    },
    {
      title: 'E-Commerce: COD Order Verification',
      role: 'RTO Prevention & Address Verifier',
      mode: 'bulk_campaign' as const,
      lang: 'hinglish',
      prompt: 'Verify shipping address for Cash on Delivery orders over ₹2,500. Confirm recipient availability and estimated delivery slot to prevent delivery failure.',
      firstMessage: 'Namaste! Main aapke recent online order ke verification ke regarding call kar rahi hoon. Kya delivery address confirm kar sakte hain?'
    }
  ];

  const [hireForm, setHireForm] = useState({
    name: 'Ananya',
    role: 'Property Site Visit Closer',
    mode: 'instant_lead' as 'instant_lead' | 'bulk_campaign' | 'inbound_receptionist',
    language: 'hinglish',
    system_prompt: cannedTemplates[0].prompt,
    first_message: cannedTemplates[0].firstMessage,
    voice_id: 'sarvam_meera_metro',
    speed: 1.05
  });

  const handleHireSubmit = async () => {
    const created: Agent = {
      id: String(Date.now()),
      ...hireForm
    };
    setAgents(prev => [created, ...prev]);
    setSelectedAgent(created);
    await api.saveAgent(created);
    setIsHireModalOpen(false);
  };

  useEffect(() => {
    api.listKnowledgeBases().then(setOrgKbs).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedAgent?.id) {
      api.getAgentKnowledgeBases(selectedAgent.id).then(setAttachedKbs).catch(() => setAttachedKbs([]));
    }
  }, [selectedAgent?.id]);

  useEffect(() => {
    async function loadAgents() {
      const dbAgents = await api.getAgents();
      if (dbAgents && dbAgents.length > 0) {
        const mapped: Agent[] = dbAgents.map((a: any) => ({
          id: a.id,
          name: a.name,
          role: a.mode === 'smart_outbound' ? 'Lead Qualifier Closer' : 'Inbound Receptionist',
          mode: (a.mode === 'smart_outbound' ? 'instant_lead' : 'inbound_receptionist') as 'instant_lead' | 'inbound_receptionist',
          language: a.primary_language || a.language || 'hinglish',
          system_prompt: a.system_prompt,
          first_message: a.first_message,
          voice_id: a.voice_id || 'sarvam_meera_metro',
          speed: 1.0
        }));
        setAgents(mapped);
        setSelectedAgent(mapped[0]);
      }
    }
    loadAgents();
  }, []);

  const handleSave = async () => {
    setIsSaved(true);
    await api.saveAgent(selectedAgent);
    setTimeout(() => setIsSaved(false), 2200);
  };

  const handleTestVoice = () => {
    if (isPlayingVoice) {
      voiceAudio.stopAll();
      setIsPlayingVoice(false);
      return;
    }

    setIsPlayingVoice(true);

    // Map selected dialect to studio-mastered neural audio
    const audioMap: Record<string, string> = {
      hinglish: '/audio/hinglish_demo.mp3',
      telugu: '/audio/telugu_demo.mp3',
      hindi: '/audio/hindi_demo.mp3',
      tamil: '/audio/tamil_demo.mp3',
      kannada: '/audio/kannada_demo.mp3',
    };

    const targetAudio = audioMap[selectedAgent.language.toLowerCase()] || '/audio/hinglish_demo.mp3';

    voiceAudio.playAudio(targetAudio, () => {
      setIsPlayingVoice(false);
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">Agent Studio</h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              Voice Intelligence
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
            Configure prompt logic, language dialects, voice timbre, and conversational cadence for autonomous employees.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsHireModalOpen(true)}
          className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition shadow-lg shadow-cyan-500/25 font-heading"
        >
          <Plus className="w-3.5 h-3.5 text-slate-950" />
          <span>Hire AI Voice Employee</span>
        </motion.button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: Active Telecaller Fleet */}
        <div className="md:col-span-4 space-y-3">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between font-mono">
            <span>Configured Agents ({agents.length})</span>
            <span className="text-cyan-400 font-mono text-[10px]">Ready to Deploy</span>
          </div>

          <div className="space-y-2.5">
            {agents.map((agent) => {
              const isSelected = selectedAgent.id === agent.id;
              return (
                <motion.div
                  key={agent.id}
                  whileHover={{ scale: 1.01 }}
                  onClick={() => setSelectedAgent(agent)}
                  className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#101524] border-cyan-500/50 shadow-lg shadow-cyan-500/10'
                      : 'bg-[#090D18] border-white/[0.07] hover:border-white/[0.15] hover:bg-[#0E1220]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                        isSelected ? 'bg-cyan-400 text-slate-950 font-heading' : 'bg-white/[0.06] text-slate-300'
                      }`}>
                        {agent.name.slice(0, 1)}
                      </div>
                      <span className="font-bold text-sm text-white font-heading">{agent.name}</span>
                    </div>

                    <span className="text-[9px] uppercase font-mono font-semibold px-2 py-0.5 rounded-full bg-white/[0.04] text-cyan-400 border border-cyan-500/20">
                      {agent.mode === 'instant_lead' ? '⚡ <18s Lead' : agent.mode.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400 pl-9 line-clamp-1">{agent.role}</div>
                  <div className="text-[10px] text-slate-500 pl-9 mt-2 capitalize font-mono flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Dialect: <strong className="text-slate-300">{agent.language}</strong></span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Right Column: AI Employee Persona & Instruction Canvas */}
        <div className="md:col-span-8 rounded-3xl bg-[#090D18] border border-white/[0.07] p-7 space-y-6 shadow-2xl relative">
          {/* Header & Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center font-extrabold text-base shadow-sm">
                <Bot className="w-6 h-6" />
              </div>
              <div>
                <input
                  type="text"
                  value={selectedAgent.name}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, name: e.target.value })}
                  className="bg-transparent font-extrabold text-lg text-white border-b border-transparent hover:border-white/[0.15] focus:border-cyan-400 outline-none transition font-heading"
                  placeholder="Agent Name"
                />
                <input
                  type="text"
                  value={selectedAgent.role}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, role: e.target.value })}
                  className="block text-xs text-slate-400 bg-transparent border-b border-transparent hover:border-white/[0.15] focus:border-cyan-400 outline-none w-full mt-0.5"
                  placeholder="Operational Role"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTestVoice}
                className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.08] text-xs font-semibold flex items-center gap-2 transition"
              >
                {isPlayingVoice ? <Volume2 className="w-3.5 h-3.5 text-cyan-400 animate-pulse" /> : <Play className="w-3.5 h-3.5 text-slate-400" />}
                <span>{isPlayingVoice ? 'Synthesizing...' : 'Test Voice'}</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSave}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 hover:from-cyan-400 hover:to-teal-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all font-heading"
              >
                {isSaved ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaved ? 'Agent Deployed!' : 'Save & Publish'}</span>
              </motion.button>
            </div>
          </div>

          {/* Engine Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 font-mono">
                Calling Engine
              </label>
              <select
                value={selectedAgent.mode}
                onChange={(e: any) => setSelectedAgent({ ...selectedAgent, mode: e.target.value })}
                className="w-full bg-[#0C1120] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 transition"
              >
                <option value="instant_lead">⚡ Instant Lead Closer (&lt;18s)</option>
                <option value="bulk_campaign">📣 Bulk Campaign Smart Dialer</option>
                <option value="inbound_receptionist">📞 24/7 Inbound Receptionist</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 font-mono">
                Primary Speech Dialect
              </label>
              <select
                value={selectedAgent.language}
                onChange={(e) => setSelectedAgent({ ...selectedAgent, language: e.target.value })}
                className="w-full bg-[#0C1120] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 transition"
              >
                <option value="hinglish">Hinglish (Metro Conversational)</option>
                <option value="hindi">Hindi (Standard Urban)</option>
                <option value="telugu">Telugu (Native AP/TS)</option>
                <option value="tamil">Tamil (Chennai Urban)</option>
                <option value="kannada">Kannada (Bengaluru)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 font-mono">
                Neural Voice Model
              </label>
              <select
                value={selectedAgent.voice_id}
                onChange={(e) => setSelectedAgent({ ...selectedAgent, voice_id: e.target.value })}
                className="w-full bg-[#0C1120] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 transition"
              >
                <option value="sarvam_meera_metro">Sarvam · Meera (Female)</option>
                <option value="sarvam_arun_urban">Sarvam · Arun (Male)</option>
                <option value="sarvam_kavya_telugu">Sarvam · Kavya (Telugu)</option>
                <option value="elevenlabs_priya">ElevenLabs · Priya (Studio HQ)</option>
              </select>
            </div>
          </div>

          {/* Engine Core & Smart Follow-Ups Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0C1120] border border-white/[0.08] text-xs font-mono">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={selectedAgent.natural_spoken ?? true}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, natural_spoken: e.target.checked })}
                  className="accent-cyan-400 rounded"
                />
                <span>Natural spoken cadence</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={selectedAgent.smart_followups ?? true}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, smart_followups: e.target.checked })}
                  className="accent-emerald-400 rounded"
                />
                <span>Smart follow-ups (Caller memory + Callbacks)</span>
              </label>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                {selectedAgent.mode === 'bulk_campaign'
                  ? 'Hours: 9 AM–9 PM IST'
                  : selectedAgent.mode === 'instant_lead'
                  ? 'Hours: 6 AM–10 PM IST'
                  : '24/7 Inbound Active'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-300">
                Failover: Active
              </span>
            </div>
          </div>

          {/* First Message Greeting */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">
              Opening Greeting (Sub-1s Cold Open)
            </label>
            <input
              type="text"
              value={selectedAgent.first_message}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, first_message: e.target.value })}
              className="w-full bg-[#0C1120] border border-white/[0.08] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-cyan-400 transition"
              placeholder="Enter opening greeting sentence..."
            />
          </div>

          {/* System Prompt Instruction */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">
                Persona & Objective Instructions
              </label>
              {/* Pre-call variables chips */}
              <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400">
                <span>Inject:</span>
                {['{lead_name}', '{property}', '{budget}', '{date}'].map(v => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSelectedAgent({
                      ...selectedAgent,
                      system_prompt: selectedAgent.system_prompt + ` ${v}`
                    })}
                    className="px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-cyan-500/15 hover:text-cyan-300 text-slate-400 transition"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={5}
              value={selectedAgent.system_prompt}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, system_prompt: e.target.value })}
              className="w-full bg-[#0C1120] border border-white/[0.08] rounded-xl p-4 text-xs text-slate-200 outline-none focus:border-cyan-400 transition leading-relaxed font-mono"
              placeholder="Instruct your AI agent how to qualify the prospect, overcome objections, and book site visits..."
            />
          </div>

          {/* Attached Knowledge Bases (Hybrid RAG Grounding) */}
          <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">
                Attached Knowledge Bases (RAG Grounding)
              </label>
              <span className="text-[10px] font-mono text-cyan-400">{attachedKbs.length} connected</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {orgKbs.length === 0 ? (
                <span className="text-[11px] font-mono text-slate-500">Create a Knowledge Base in the Knowledge Base tab to attach here.</span>
              ) : (
                orgKbs.map((kb) => {
                  const isAttached = attachedKbs.some((a) => a.knowledge_base_id === kb.id);
                  return (
                    <button
                      key={kb.id}
                      type="button"
                      onClick={async () => {
                        try {
                          if (isAttached) {
                            await api.detachAgentKnowledgeBase(selectedAgent.id, kb.id);
                          } else {
                            await api.attachAgentKnowledgeBase(selectedAgent.id, kb.id, 'strict');
                          }
                          const refreshed = await api.getAgentKnowledgeBases(selectedAgent.id);
                          setAttachedKbs(refreshed);
                        } catch {}
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono border transition ${
                        isAttached
                          ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200 font-bold'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      {isAttached ? '✓ ' : '+ '}
                      {kb.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Hire AI Voice Employee Wizard Modal (Outpero Hire Flow) */}
      <AnimatePresence>
        {isHireModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-2xl bg-[#0A0E1A] border border-cyan-500/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto scrollbar-thin"
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-white font-heading">
                      Hire a New AI Voice Employee
                    </h3>
                    <p className="text-xs text-slate-400 font-mono">
                      Outpero zero-code deployment: pick a brief template or customize instructions
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsHireModalOpen(false)}
                  className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Canned Templates Row */}
              <div className="space-y-2">
                <label className="text-[11px] font-mono text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Choose Canned Brief Template:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cannedTemplates.map((tpl, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setHireForm({
                        ...hireForm,
                        role: tpl.role,
                        mode: tpl.mode,
                        language: tpl.lang,
                        system_prompt: tpl.prompt,
                        first_message: tpl.firstMessage
                      })}
                      className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] hover:border-cyan-500/30 text-left transition space-y-1 group"
                    >
                      <div className="font-bold text-xs text-white group-hover:text-cyan-300 font-heading">
                        {tpl.title}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono truncate">
                        {tpl.role} · {tpl.lang}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Form Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Employee Name</label>
                  <input
                    type="text"
                    value={hireForm.name}
                    onChange={(e) => setHireForm({ ...hireForm, name: e.target.value })}
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                    placeholder="e.g. Priya, Rahul, Kavya"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Operating Channel Mode</label>
                  <select
                    value={hireForm.mode}
                    onChange={(e: any) => setHireForm({ ...hireForm, mode: e.target.value })}
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="instant_lead">⚡ Instant Lead Follow-Up (&lt;18s)</option>
                    <option value="bulk_campaign">📣 Bulk Outbound Campaign Dialer</option>
                    <option value="inbound_receptionist">📞 24/7 Dedicated Receptionist</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Language Dialect</label>
                  <select
                    value={hireForm.language}
                    onChange={(e) => setHireForm({ ...hireForm, language: e.target.value })}
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-cyan-400 capitalize"
                  >
                    <option value="hinglish">Hinglish (Metro Conversational)</option>
                    <option value="hindi">Hindi (Standard Respectful)</option>
                    <option value="telugu">Telugu (Native AP/TS Dialect)</option>
                    <option value="tamil">Tamil (Chennai Conversational)</option>
                    <option value="kannada">Kannada (Bengaluru Urban)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Display Role</label>
                  <input
                    type="text"
                    value={hireForm.role}
                    onChange={(e) => setHireForm({ ...hireForm, role: e.target.value })}
                    className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                    placeholder="e.g. Real Estate Closer"
                  />
                </div>
              </div>

              {/* Opening Greeting */}
              <div className="space-y-1.5 text-xs font-mono">
                <label className="text-slate-300 font-semibold">Opening Greeting</label>
                <input
                  type="text"
                  value={hireForm.first_message}
                  onChange={(e) => setHireForm({ ...hireForm, first_message: e.target.value })}
                  className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* System Prompt */}
              <div className="space-y-1.5 text-xs font-mono">
                <label className="text-slate-300 font-semibold">Agent Brief & Instructions</label>
                <textarea
                  rows={4}
                  value={hireForm.system_prompt}
                  onChange={(e) => setHireForm({ ...hireForm, system_prompt: e.target.value })}
                  className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl p-3.5 text-white focus:outline-none focus:border-cyan-400 leading-relaxed font-sans"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsHireModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-mono text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleHireSubmit}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25"
                >
                  Hire Employee
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
