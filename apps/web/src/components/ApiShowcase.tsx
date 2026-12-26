import { useState } from 'react';
import { Check, Copy, Terminal, Webhook, Radio, Workflow } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type SdkTab = 'curl' | 'node' | 'python' | 'mcp';

const CODE_SNIPPETS: Record<
  SdkTab,
  {
    label: string;
    filename: string;
    endpoint: string;
    code: string;
  }
> = {
  curl: {
    label: 'cURL',
    filename: 'dispatch-call.sh',
    endpoint: 'POST /api/v1/calls',
    code: `curl -X POST https://carefree-charm-production-fbffa408.up.railway.app/api/v1/calls \\
  -H "Authorization: Bearer $KALLOS_API_KEY" \\
  -H "Idempotency-Key: lead-1042" \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "+919876543210",
    "language": "hinglish",
    "voiceProvider": "sarvam",
    "dry_run": true,
    "agentPrompt": "Confirm site visit tomorrow at 11 AM and qualify budget.",
    "webhookUrl": "https://yourapp.com/webhooks/kallos"
  }'`,
  },
  node: {
    label: 'Node.js',
    filename: 'kallos-voice.ts',
    endpoint: 'POST /api/v1/voice/tts',
    code: `const res = await fetch(
  "https://carefree-charm-production-fbffa408.up.railway.app/api/v1/voice/tts",
  {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.KALLOS_API_KEY}\`,
      "Idempotency-Key": "tts-1042",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: "Namaste! Aapka site visit kal subah 11 baje confirm ho gaya hai.",
      language: "hi-IN",
      speaker: "anushka",
    }),
  }
);

console.log("Provider:", res.headers.get("X-TTS-Provider")); // "sarvam"`,
  },
  python: {
    label: 'Python',
    filename: 'telemetry_stream.py',
    endpoint: 'WSS /ws/telemetry',
    code: `import asyncio, json, websockets

URI = "wss://carefree-charm-production-fbffa408.up.railway.app/ws/telemetry"

async def stream_call_events():
    async with websockets.connect(URI) as ws:
        await ws.send(json.dumps({"subscribe": "live_calls"}))
        async for raw in ws:
            event = json.loads(raw)
            print(f"[{event['callId']}] {event['transcript']} ({event['latencyMs']}ms)")

asyncio.run(stream_call_events())`,
  },
  mcp: {
    label: 'MCP',
    filename: 'kallos-mcp-setup.sh',
    endpoint: 'HTTP MCP /mcp/dev',
    code: `# Connect Claude Code, Cursor, or VS Code directly to KallOS Cloud
claude mcp add --transport http kallos-dev \\
  "https://carefree-charm-production-fbffa408.up.railway.app/mcp/dev?toolsets=read,build,employee" \\
  --header "Authorization: Bearer $KALLOS_API_KEY"

# Available AI tools: list_employees, create_employee, place_dry_run_call, get_lead_transcript`,
  },
};

const N8N_NODE_JSON = JSON.stringify(
  {
    name: 'KallOS Dispatch Call',
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    parameters: {
      method: 'POST',
      url: 'https://carefree-charm-production-fbffa408.up.railway.app/api/v1/calls',
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: 'Authorization', value: 'Bearer {{$env.KALLOS_API_KEY}}' },
          { name: 'Idempotency-Key', value: '={{$json.leadId}}' },
        ],
      },
      sendBody: true,
      specifyBody: 'json',
      jsonBody:
        '={ "to": $json.phone, "language": "hinglish", "voiceProvider": "sarvam", "dry_run": true }',
    },
  },
  null,
  2
);

export function ApiShowcase({ onOpenConsole }: { onOpenConsole: () => void }) {
  const [activeTab, setActiveTab] = useState<SdkTab>('curl');
  const [copied, setCopied] = useState(false);
  const [copiedN8n, setCopiedN8n] = useState(false);

  const snippet = CODE_SNIPPETS[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleCopyN8n = async () => {
    try {
      await navigator.clipboard.writeText(N8N_NODE_JSON);
      setCopiedN8n(true);
      window.setTimeout(() => setCopiedN8n(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <section id="developers" className="gsap-reveal py-24 px-6 border-t border-[#27272A]/80">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left: Developer Narrative & Endpoints */}
        <div className="lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111113] border border-[#27272A] text-xs font-mono-code text-[#A1A1AA]">
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            DEVELOPER API &amp; TELEMETRY
          </div>

          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAFAFA] leading-tight">
            Build on KallOS with one clean REST &amp; WebSocket API.
          </h2>

          <p className="text-[#A1A1AA] text-base leading-relaxed">
            Trigger outbound calls, synthesize studio-grade Sarvam neural speech, and stream sub-second transcripts into your CRM—without managing SIP trunks or telephony state machines.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#111113] border border-[#27272A]">
              <Webhook className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#FAFAFA]">Signed Outcome Webhooks</div>
                <div className="text-xs text-[#A1A1AA]">Instant JSON payloads for booking intent, transcripts, and call duration.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#111113] border border-[#27272A]">
              <Radio className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#FAFAFA]">Live WebSocket Telemetry &amp; Dry-Run Mode</div>
                <div className="text-xs text-[#A1A1AA]">Validate DND, calling hours &amp; balance with <code className="text-emerald-400">dry_run: true</code> and <code className="text-emerald-400">Idempotency-Key</code> before dialing.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#111113] border border-[#27272A]">
              <Workflow className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#FAFAFA]">Native MCP, n8n, Make &amp; Zapier</div>
                <div className="text-xs text-[#A1A1AA]">Connect Claude Code or Cursor via <code className="text-emerald-400">/mcp/dev</code>, or paste directly onto your n8n canvas.</div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenConsole}
              className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FAFAFA] text-[#09090B] text-sm font-medium hover:bg-zinc-200"
            >
              Generate API Key in Console
            </button>
          </div>
        </div>

        {/* Right: Interactive Tabbed Code Window */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[#27272A] bg-[#111113] overflow-hidden shadow-2xl">
            {/* Terminal Chrome Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#27272A] bg-[#09090B]">
              <div className="flex items-center gap-1.5">
                {(['curl', 'node', 'python', 'mcp'] as SdkTab[]).map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab);
                        setCopied(false);
                      }}
                      className={`tactile-btn px-3 py-1.5 rounded-md text-xs font-mono-code transition-colors ${
                        isActive
                          ? 'bg-[#27272A] text-[#FAFAFA]'
                          : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181B]'
                      }`}
                    >
                      {CODE_SNIPPETS[tab].label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-block text-[11px] font-mono-code text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                  {snippet.endpoint}
                </span>
                <button
                  type="button"
                  onClick={handleCopyN8n}
                  aria-label="Copy as n8n node"
                  className="tactile-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#27272A] bg-[#111113] text-xs font-mono-code text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-emerald-500/40"
                >
                  {copiedN8n ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">n8n Copied</span>
                    </>
                  ) : (
                    <>
                      <Workflow className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copy n8n</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copy code snippet"
                  className="tactile-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#27272A] bg-[#111113] text-xs font-mono-code text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-zinc-500"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Code Body */}
            <div className="p-5 overflow-x-auto bg-[#09090B]/60">
              <div className="text-[11px] font-mono-code text-[#71717A] mb-3">
                // {snippet.filename}
              </div>
              <AnimatePresence mode="wait">
                <motion.pre
                  key={activeTab}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="font-mono-code text-xs sm:text-[13px] leading-relaxed text-zinc-200 whitespace-pre"
                >
                  <code>{snippet.code}</code>
                </motion.pre>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
