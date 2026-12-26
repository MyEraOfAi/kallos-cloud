import React, { useState } from 'react';
import { Phone, Search, ShieldCheck, CheckCircle2, PhoneIncoming } from 'lucide-react';

const SAMPLE_NUMBERS = {
  mobile: [
    '+91 94293 97631',
    '+91 94293 97849',
    '+91 94293 98778',
    '+91 94293 98795',
    '+91 94294 92776',
    '+91 94294 92778',
    '+91 94294 92779',
    '+91 94294 92780',
  ],
  landline: [
    '+91 80 4568 1201',
    '+91 80 4568 1209',
    '+91 40 6789 4410',
    '+91 22 4890 3312',
  ],
};

export const NumbersChannelsCenter: React.FC = () => {
  const [numberType, setNumberType] = useState<'mobile' | 'landline'>('mobile');
  const [searchDigits, setSearchDigits] = useState('');
  const [selectedNumber, setSelectedNumber] = useState<string | null>(null);
  const [reserved, setReserved] = useState(false);

  const filteredNumbers = SAMPLE_NUMBERS[numberType].filter((num) =>
    num.replace(/\s+/g, '').includes(searchDigits.replace(/\s+/g, ''))
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272A] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <Phone className="w-5 h-5 text-emerald-400" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#FAFAFA]">
              Numbers &amp; channels
            </h1>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Your +91 caller ID is what prospects see. Provision DLT-verified DIDs in 5 minutes.
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl bg-[#111113] border border-[#27272A] text-xs font-mono-code text-[#FAFAFA] tabular-nums">
          Concurrency: <span className="text-emerald-400 font-bold">0 of 8</span> calls at once
        </div>
      </div>

      {/* Inbound Receptionist Readiness */}
      <div className="p-5 rounded-2xl bg-[#111113] border border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <PhoneIncoming className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <div className="font-display text-sm font-semibold text-[#FAFAFA]">
              {reserved && selectedNumber ? `Reserved: ${selectedNumber}` : 'No dedicated number attached yet'}
            </div>
            <div className="text-xs text-[#A1A1AA]">
              {reserved && selectedNumber
                ? 'Ready to pair with any Inbound Receptionist or Outbound closer.'
                : 'Select a +91 Mobile or Landline DID below (₹649/mo) to go live.'}
            </div>
          </div>
        </div>

        {selectedNumber && (
          <button
            type="button"
            onClick={() => setReserved(true)}
            className="tactile-btn px-4 py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{reserved ? 'Number Reserved' : `Reserve ${selectedNumber}`}</span>
          </button>
        )}
      </div>

      {/* Number Picker */}
      <div className="rounded-2xl bg-[#111113] border border-[#27272A] overflow-hidden">
        <div className="p-4 border-b border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <span className="font-display text-sm font-semibold text-[#FAFAFA]">Choose a +91 number</span>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-[#27272A] text-xs font-mono-code">
            <button
              type="button"
              onClick={() => { setNumberType('mobile'); setSelectedNumber(null); setReserved(false); }}
              className={`tactile-btn px-3 py-1 rounded-lg ${numberType === 'mobile' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA]'}`}
            >
              Mobile
            </button>
            <button
              type="button"
              onClick={() => { setNumberType('landline'); setSelectedNumber(null); setReserved(false); }}
              className={`tactile-btn px-3 py-1 rounded-lg ${numberType === 'landline' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA]'}`}
            >
              Landline
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-[#27272A]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchDigits}
              onChange={(e) => setSearchDigits(e.target.value)}
              placeholder="Search digits, e.g. 786"
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl pl-10 pr-4 py-2 text-xs text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-zinc-500 font-mono-code"
            />
          </div>
        </div>

        <div className="divide-y divide-[#27272A]">
          {filteredNumbers.map((num) => {
            const isSelected = selectedNumber === num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => { setSelectedNumber(num); setReserved(false); }}
                className={`w-full px-4 py-3 flex items-center justify-between text-xs font-mono-code transition ${
                  isSelected ? 'bg-[#18181B] text-[#FAFAFA]' : 'hover:bg-[#09090B]/60 text-[#A1A1AA]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                    isSelected ? 'border-emerald-400 bg-emerald-400/20' : 'border-[#3F3F46]'
                  }`}>
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                  </span>
                  <span className="text-[#FAFAFA] font-medium tabular-nums">{num}</span>
                </div>
                <span className="text-[#A1A1AA] tabular-nums capitalize">{numberType} · ₹649/mo</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compliance Guardrails */}
      <div className="p-5 rounded-2xl bg-[#111113] border border-[#27272A] space-y-2 text-xs text-[#A1A1AA]">
        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#FAFAFA]">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Before you start calling (TRAI DLT &amp; Calling Hours)</span>
        </div>
        <ul className="space-y-1 pl-6 list-disc font-mono-code text-[11px]">
          <li>Bulk campaigns operate 9 AM–9 PM IST; instant lead callbacks operate 6 AM–10 PM IST.</li>
          <li>Opt-out requests automatically add the caller to your Do-Not-Call (DNC) list.</li>
        </ul>
      </div>
    </div>
  );
};
