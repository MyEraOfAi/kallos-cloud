import { useState } from 'react';
import { Check, Volume2, Save } from 'lucide-react';

interface Agent {
  id: string;
  name: string;
  role: string;
  mode: 'instant_lead' | 'bulk_campaign' | 'inbound_receptionist';
  language: string;
  system_prompt: string;
  first_message: string;
  voice_id: string;
}

export const AgentStudio: React.FC = () => {
  const [agents, setAgents] = useState<Agent[]>([
    {
      id: '1',
      name: 'Priya',
      role: 'Real Estate Site Visit Closer',
      mode: 'instant_lead',
      language: 'hinglish',
      system_prompt: 'You are Priya, a polite and energetic sales representative for Banjara Hills Heights. Ask about their budget (minimum 1 Cr), preferred floor, and confirm a physical site visit on Saturday or Sunday. Speak natural Hinglish with genuine enthusiasm.',
      first_message: 'Namaste! Main Priya baat kar rahi hoon Banjara Hills Heights se. Kya aapne property enquiry form submit kiya tha?',
      voice_id: 'sarvam_meera'
    },
    {
      id: '2',
      name: 'Vikram',
      role: 'Loan Payment Specialist',
      mode: 'bulk_campaign',
      language: 'hindi',
      system_prompt: 'You are Vikram from Apex FinServ. Inform the borrower about their upcoming EMI date. Be polite, firm, and offer to send a direct UPI link via WhatsApp.',
      first_message: 'Namaste, main Vikram baat kar raha hoon Apex FinServ se aapki monthly EMI ke baare mein.',
      voice_id: 'sarvam_arun'
    }
  ]);

  const [selectedAgent, setSelectedAgent] = useState<Agent>(agents[0]);
  const [isSaved, setIsSaved] = useState(false);

  const handleSave = () => {
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  return (
    <div className="text-white max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Agent Studio</h2>
          <p className="text-xs text-slate-400">Hire, configure and train autonomous voice employees</p>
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
              voice_id: 'sarvam_meera'
            };
            setAgents([...agents, newAgent]);
            setSelectedAgent(newAgent);
          }}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition"
        >
          + Hire New Specialist
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Agent List */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Active Telecallers ({agents.length})</div>
          {agents.map((agent) => (
            <div
              key={agent.id}
              onClick={() => setSelectedAgent(agent)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                selectedAgent.id === agent.id
                  ? 'bg-emerald-950/40 border-emerald-500/60 shadow-lg shadow-emerald-950/40'
                  : 'bg-[#10141f] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-sm text-white">{agent.name}</span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-900 text-emerald-400 border border-slate-700">
                  {agent.mode.replace('_', ' ')}
                </span>
              </div>
              <div className="text-xs text-slate-400">{agent.role}</div>
              <div className="text-[10px] text-slate-500 mt-2 capitalize font-mono">Language: {agent.language}</div>
            </div>
          ))}
        </div>

        {/* Configuration Canvas */}
        <div className="md:col-span-2 bg-[#10141f] border border-slate-800 rounded-3xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                {selectedAgent.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <input
                  type="text"
                  value={selectedAgent.name}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, name: e.target.value })}
                  className="bg-transparent font-bold text-lg text-white border-b border-transparent hover:border-slate-700 focus:border-emerald-500 outline-none"
                />
                <input
                  type="text"
                  value={selectedAgent.role}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, role: e.target.value })}
                  className="block text-xs text-slate-400 bg-transparent border-b border-transparent hover:border-slate-700 focus:border-emerald-500 outline-none w-full"
                />
              </div>
            </div>

            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition"
            >
              {isSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {isSaved ? 'Saved!' : 'Save Agent'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Calling Mode</label>
              <select
                value={selectedAgent.mode}
                onChange={(e: any) => setSelectedAgent({ ...selectedAgent, mode: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="instant_lead">⚡ Instant Lead Closer (&lt;18s)</option>
                <option value="bulk_campaign">📣 Smart Campaign Dialer</option>
                <option value="inbound_receptionist">📞 24/7 Inbound Receptionist</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Primary Language</label>
              <select
                value={selectedAgent.language}
                onChange={(e) => setSelectedAgent({ ...selectedAgent, language: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
              >
                <option value="hinglish">Hinglish (Natural Blend)</option>
                <option value="hindi">Hindi (Shuddh / Urban)</option>
                <option value="telugu">Telugu (Native AP/TS)</option>
                <option value="tamil">Tamil (Chennai / Native)</option>
                <option value="kannada">Kannada (Bengaluru)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">First Message (Spoken instantly on pick-up)</label>
            <input
              type="text"
              value={selectedAgent.first_message}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, first_message: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-emerald-300 outline-none focus:border-emerald-500 font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-slate-400">System Instruction / Prompt Script</label>
              <span className="text-[10px] text-slate-500">Supports variable injection: &#123;lead_name&#125;, &#123;budget&#125;</span>
            </div>
            <textarea
              rows={5}
              value={selectedAgent.system_prompt}
              onChange={(e) => setSelectedAgent({ ...selectedAgent, system_prompt: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-emerald-500 leading-relaxed font-sans"
            />
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-emerald-400" />
              <span>Voice: <strong>Sarvam Bulbul (Neural 16kHz)</strong></span>
            </div>
            <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-2 py-1 rounded-md border border-emerald-800">
              Interruption Tolerance: 75%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
