import { useState, useEffect } from 'react';
import { Check, Volume2, Save, Sparkles, Plus, Bot, Mic, Play } from 'lucide-react';
import { getVoiceAgents, upsertVoiceAgent } from '../lib/supabase';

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

  useEffect(() => {
    async function loadAgents() {
      const dbAgents = await getVoiceAgents();
      if (dbAgents && dbAgents.length > 0) {
        const mapped: Agent[] = dbAgents.map((a: any) => ({
          id: a.id,
          name: a.name,
          role: a.mode === 'smart_outbound' ? 'Lead Qualifier Closer' : 'Inbound Receptionist',
          mode: (a.mode === 'smart_outbound' ? 'instant_lead' : 'inbound_receptionist') as 'instant_lead' | 'inbound_receptionist',
          language: a.primary_language || 'hinglish',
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
    await upsertVoiceAgent(selectedAgent);
    setTimeout(() => setIsSaved(false), 2200);
  };

  const handleTestVoice = () => {
    setIsPlayingVoice(true);
    setTimeout(() => setIsPlayingVoice(false), 2500);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 font-sans pb-16">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Agent Studio</h1>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
              Voice Intelligence
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            Configure prompt logic, language dialects, voice timbre, and conversational cadence for autonomous employees.
          </p>
        </div>

        <button
          onClick={() => {
            const newAgent: Agent = {
              id: String(Date.now()),
              name: 'New Agent',
              role: 'Custom Lead Qualifier',
              mode: 'instant_lead',
              language: 'hinglish',
              system_prompt: 'You are an AI representative. Qualify the prospect and book a meeting.',
              first_message: 'Namaste! Kya main aapse 2 minute baat kar sakta hoon?',
              voice_id: 'sarvam_meera_metro',
              speed: 1.0
            };
            setAgents([...agents, newAgent]);
            setSelectedAgent(newAgent);
          }}
          className="px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-white border border-white/[0.1] font-semibold text-xs flex items-center gap-2 transition hover:border-amber-500/35"
        >
          <Plus className="w-3.5 h-3.5 text-amber-400" />
          <span>Hire New Specialist</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: Active Telecaller Fleet */}
        <div className="md:col-span-4 space-y-3">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
            <span>Configured Agents ({agents.length})</span>
            <span className="text-amber-400 font-mono text-[10px]">Ready to Deploy</span>
          </div>

          <div className="space-y-2.5">
            {agents.map((agent) => {
              const isSelected = selectedAgent.id === agent.id;
              return (
                <div
                  key={agent.id}
                  onClick={() => setSelectedAgent(agent)}
                  className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#151926] border-amber-500/60 shadow-lg shadow-amber-500/10 -translate-y-0.5'
                      : 'bg-[#0E1017] border-white/[0.08] hover:border-white/[0.15] hover:bg-[#121520]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                        isSelected ? 'bg-amber-500 text-slate-950' : 'bg-white/[0.05] text-slate-300'
                      }`}>
                        {agent.name.slice(0, 1)}
                      </div>
                      <span className="font-bold text-sm text-white">{agent.name}</span>
                    </div>

                    <span className="text-[9px] uppercase font-mono font-semibold px-2 py-0.5 rounded-full bg-white/[0.04] text-amber-400 border border-amber-400/20">
                      {agent.mode === 'instant_lead' ? '⚡ <18s Lead' : agent.mode.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400 pl-9 line-clamp-1">{agent.role}</div>
                  <div className="text-[10px] text-slate-500 pl-9 mt-2 capitalize font-mono flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Dialect: <strong className="text-slate-300">{agent.language}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: AI Employee Persona & Instruction Canvas */}
        <div className="md:col-span-8 rounded-3xl bg-[#0E1017] border border-white/[0.08] p-7 space-y-6 shadow-2xl relative">
          {/* Header & Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center font-extrabold text-base shadow-sm">
                <Bot className="w-6 h-6" />
              </div>
              <div>
                <input
                  type="text"
                  value={selectedAgent.name}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, name: e.target.value })}
                  className="bg-transparent font-extrabold text-lg text-white border-b border-transparent hover:border-white/[0.15] focus:border-amber-400 outline-none transition"
                  placeholder="Agent Name"
                />
                <input
                  type="text"
                  value={selectedAgent.role}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, role: e.target.value })}
                  className="block text-xs text-slate-400 bg-transparent border-b border-transparent hover:border-white/[0.15] focus:border-amber-400 outline-none w-full mt-0.5"
                  placeholder="Operational Role"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleTestVoice}
                className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] text-slate-200 border border-white/[0.08] text-xs font-semibold flex items-center gap-2 transition"
              >
                {isPlayingVoice ? <Volume2 className="w-3.5 h-3.5 text-amber-400 animate-pulse" /> : <Play className="w-3.5 h-3.5 text-slate-400" />}
                <span>{isPlayingVoice ? 'Synthesizing...' : 'Test Voice'}</span>
              </button>

              <button
                onClick={handleSave}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition-all hover:scale-[1.02]"
              >
                {isSaved ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaved ? 'Agent Deployed!' : 'Save & Publish'}</span>
              </button>
            </div>
          </div>

          {/* Engine Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Calling Engine
              </label>
              <select
                value={selectedAgent.mode}
                onChange={(e: any) => setSelectedAgent({ ...selectedAgent, mode: e.target.value })}
                className="w-full bg-[#121520] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 transition"
              >
                <option value="instant_lead">⚡ Instant Lead Closer (&lt;18s)</option>
                <option value="bulk_campaign">📣 Bulk Campaign Smart Dialer</option>
                <option value="inbound_receptionist">📞 24/7 Inbound Receptionist</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Primary Speech Dialect
              </label>
              <select
                value={selectedAgent.language}
                onChange={(e) => setSelectedAgent({ ...selectedAgent, language: e.target.value })}
                className="w-full bg-[#121520] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 transition"
              >
                <option value="hinglish">Hinglish (Metro Conversational)</option>
                <option value="hindi">Hindi (Standard Urban)</option>
                <option value="telugu">Telugu (Native AP/TS)</option>
                <option value="tamil">Tamil (Chennai Urban)</option>
                <option value="kannada">Kannada (Bengaluru)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Voice Model & Timbre
              </label>
              <select
                value={selectedAgent.voice_id}
                onChange={(e) => setSelectedAgent({ ...selectedAgent, voice_id: e.target.value })}
                className="w-full bg-[#121520] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 transition font-mono"
              >
                <option value="sarvam_meera_metro">Sarvam · Meera (Female)</option>
                <option value="sarvam_arun_urban">Sarvam · Arun (Male)</option>
                <option value="sarvam_kavya_telugu">Sarvam · Kavya (Telugu)</option>
                <option value="elevenlabs_priya_hq">ElevenLabs · Priya (Studio HQ)</option>
              </select>
            </div>
          </div>

          {/* First Spoken Greeting Message */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-amber-400" /> First Spoken Greeting (0ms upon call pickup)
              </label>
              <span className="text-[10px] text-slate-500 font-mono">Streamed immediately on PSTN connect</span>
            </div>
            <input
              type="text"
              value={selectedAgent.first_message}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, first_message: e.target.value })}
              className="w-full bg-[#121520] border border-white/[0.08] rounded-2xl p-3.5 text-xs text-white outline-none focus:border-amber-400 transition"
              placeholder="Enter opening greeting sentence..."
            />
          </div>

          {/* Core System Instructions & Persona Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Behavioral Directives & Sales Script Guidance
              </label>
              <span className="text-[10px] text-amber-400/90 font-mono">Real-time reasoning instructions</span>
            </div>
            <textarea
              rows={5}
              value={selectedAgent.system_prompt}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, system_prompt: e.target.value })}
              className="w-full bg-[#121520] border border-white/[0.08] rounded-2xl p-4 text-xs text-slate-200 outline-none focus:border-amber-400 transition leading-relaxed scrollbar-thin"
              placeholder="Instruct your AI agent how to overcome objections, qualify the prospect, and confirm appointments..."
            />
          </div>
        </div>
      </div>
    </div>
  );
};
