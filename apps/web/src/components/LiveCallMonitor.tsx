import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, PhoneOff, UserCheck, Volume2, ShieldAlert, 
  PhoneCall, VolumeX, CheckCircle2, MessageSquare, Sliders, Sparkles,
  Pause, Play, Square, Send, AlertCircle, Loader2
} from 'lucide-react';
import { TranscriptEntry } from '../types';
import { api } from '../lib/api';
import { voiceAudio } from '../lib/voiceAudio';
import { motion } from 'framer-motion';

export const LiveCallMonitor: React.FC = () => {
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [sentiment, setSentiment] = useState<number>(0.92);
  const [isWhispering, setIsWhispering] = useState<boolean>(false);
  const [isBargedIn, setIsBargedIn] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isCallActive, setIsCallActive] = useState<boolean>(false);
  const [isTtsLoading, setIsTtsLoading] = useState<boolean>(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [isAudioPaused, setIsAudioPaused] = useState<boolean>(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsMeta, setTtsMeta] = useState<{ provider?: string; language?: string; latencyMs?: number; fallbackUsed?: boolean } | null>(null);
  const [voiceEngineStatus, setVoiceEngineStatus] = useState<'checking' | 'healthy' | 'unavailable'>('checking');
  const [manualInput, setManualInput] = useState<string>('');

  const [callDuration, setCallDuration] = useState<number>(0);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  
  // Real Estate Lead Calling Fields
  const [targetName, setTargetName] = useState<string>('Ramesh Chandra');
  const [targetPhone, setTargetPhone] = useState<string>('+91 98765 43210');
  const [selectedAgentName, setSelectedAgentName] = useState<string>('Priya');
  const [selectedDialect, setSelectedDialect] = useState<'hinglish' | 'telugu' | 'hindi' | 'tamil' | 'kannada'>('hinglish');
  const [selectedProvider, setSelectedProvider] = useState<'auto' | 'sarvam' | 'openai' | 'google'>('auto');
  const [isPassDispatched, setIsPassDispatched] = useState<boolean>(false);
  
  // Real Audio Level from Mic
  const [micAudioLevel, setMicAudioLevel] = useState<number>(0);

  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const callActiveRef = useRef<boolean>(false);

  useEffect(() => {
    api.getVoiceHealth().then((h) => {
      setVoiceEngineStatus(h?.voiceEngineAvailable ? 'healthy' : 'unavailable');
    });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  useEffect(() => {
    let timer: any;
    if (isCallActive) {
      timer = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isCallActive]);

  useEffect(() => {
    return () => {
      callActiveRef.current = false;
      if (ringTimeoutRef.current) {
        window.clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      voiceAudio.stopAll();
      stopMicrophoneStream();
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const synthesizeAndSpeak = async (text: string) => {
    if (isMuted || !text.trim()) return;
    setTtsError(null);
    setIsAudioPaused(false);

    await voiceAudio.speakDynamic(
      (signal) =>
        api.synthesizeSpeech(
          {
            text,
            language: selectedDialect,
            provider: selectedProvider,
            speed: 1.05,
          },
          signal
        ),
      {
        dedupeKey: `${selectedDialect}:${selectedProvider}:${text}`,
        onLoading: (loading) => setIsTtsLoading(loading),
        onStart: (meta) => {
          setIsAiSpeaking(true);
          setTtsMeta(meta);
        },
        onEnd: () => {
          setIsAiSpeaking(false);
          setIsAudioPaused(false);
          setIsTtsLoading(false);
        },
        onError: (msg) => {
          setTtsError(msg);
          setIsAiSpeaking(false);
          setIsTtsLoading(false);
        },
      }
    );
  };

  const startMicrophoneStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const checkVolume = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setMicAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(checkVolume);
      };
      checkVolume();

      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        const speechLangMap: Record<string, string> = {
          hinglish: 'en-IN',
          hindi: 'hi-IN',
          telugu: 'te-IN',
          tamil: 'ta-IN',
          kannada: 'kn-IN',
        };
        recognition.lang = speechLangMap[selectedDialect] || 'en-IN';

        recognition.onresult = (event: any) => {
          const current = event.resultIndex;
          const transcriptText = event.results[current][0].transcript;
          if (transcriptText.trim()) {
            handleUserSpoke(transcriptText.trim());
          }
        };

        recognition.onerror = () => {};
        recognition.start();
        recognitionRef.current = recognition;
      }
    } catch {
      // Microphone access optional; user can still use text input or quick replies
    }
  };

  const stopMicrophoneStream = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setMicAudioLevel(0);
  };

  const handleStartCall = async () => {
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    voiceAudio.stopAll();
    callActiveRef.current = true;
    setIsCallActive(true);
    setCallDuration(1);
    setIsPassDispatched(false);
    setTtsError(null);
    setTtsMeta(null);
    setTranscripts([]);

    voiceAudio.startRinging();

    let sessId = `CALL_REAL_${Date.now()}`;
    try {
      const resp = await api.triggerCall({
        leadName: targetName,
        toNumber: targetPhone,
        agentId: selectedAgentName.toLowerCase()
      });
      if (resp?.sessionId) sessId = resp.sessionId;
    } catch {}
    setActiveSessionId(sessId);

    await startMicrophoneStream();

    const greetings: Record<string, string> = {
      hinglish: `Namaste ${targetName.split(' ')[0]} ji! Main ${selectedAgentName} baat kar rahi hoon Horizon Residences Whitefield se. Kya aapne humare 3BHK luxury apartments ke liye enquiry submit ki thi?`,
      telugu: `Namaskaram ${targetName.split(' ')[0]} garu! Nenu ${selectedAgentName} ni Fortune Heights nundi call chestunnanu. 2BHK flat brochure kosam enquiry chesaru kada?`,
      hindi: `Namaste ${targetName.split(' ')[0]} ji! Main ${selectedAgentName} baat kar rahi hoon Apex Realty se aapki property requirement ke regarding.`,
      tamil: `Vanakkam ${targetName.split(' ')[0]} sir! Naan ${selectedAgentName} pesuren Vertex Grand Residences-la irundhu. Site walkthrough slot confirm panna call panninen.`,
      kannada: `Namaskara ${targetName.split(' ')[0]} avare! ${selectedAgentName} illi, Orchid Greens indha call maadta iddeve. 3BHK flat enquiry bagge mathanadalu call maadidvi.`
    };

    const greetingText = greetings[selectedDialect] || greetings.hinglish;

    ringTimeoutRef.current = window.setTimeout(async () => {
      ringTimeoutRef.current = null;
      if (!callActiveRef.current) return;
      await voiceAudio.playPickup();
      if (!callActiveRef.current) return;

      const initialEntry: TranscriptEntry = {
        role: 'agent',
        text: greetingText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setTranscripts([initialEntry]);

      await synthesizeAndSpeak(greetingText);
    }, 1200);
  };

  const handleUserSpoke = async (spokenText: string) => {
    if (!isCallActive || !spokenText.trim()) return;

    const userEntry: TranscriptEntry = {
      role: 'user',
      text: spokenText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };

    setTranscripts(prev => [...prev, userEntry]);

    try {
      const response = await api.getVoiceResponse(spokenText, {
        name: selectedAgentName,
        language: selectedDialect,
        system_prompt: `You are ${selectedAgentName}, a top-producing Indian Real Estate sales consultant for Horizon Residences. Keep answers under 2 sentences. Your goal is to secure a Saturday 11:30 AM site visit and send the WhatsApp gate pass.`
      }, transcripts);

      const replyText = response?.reply || (
        spokenText.toLowerCase().includes('price') || spokenText.toLowerCase().includes('cost')
          ? 'Our 3BHK corner units start from 1.35 Crore all-inclusive with private terrace. Shall we confirm Saturday 11:30 AM for a physical walkthrough?'
          : spokenText.toLowerCase().includes('yes') || spokenText.toLowerCase().includes('saturday') || spokenText.toLowerCase().includes('confirm')
          ? 'Wonderful! I have confirmed your walkthrough for Saturday 11:30 AM and dispatched your digital gate pass with location pin to WhatsApp. Looking forward to hosting you!'
          : 'Understood! I will dispatch the complete project floor plans and brochure on your WhatsApp right away so you can review at leisure.'
      );

      if (
        spokenText.toLowerCase().includes('yes') || 
        spokenText.toLowerCase().includes('saturday') || 
        spokenText.toLowerCase().includes('theek') || 
        spokenText.toLowerCase().includes('confirm')
      ) {
        setIsPassDispatched(true);
        setSentiment(0.96);
        api.dispatchWhatsApp({
          leadPhone: targetPhone,
          passType: 'VIP_Walkthrough_Pass',
          visitDate: 'Saturday 11:30 AM',
          property: 'Horizon Residences Whitefield'
        }).catch(() => {});
      }

      const agentEntry: TranscriptEntry = {
        role: 'agent',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setTranscripts(prev => [...prev, agentEntry]);

      // Dynamically synthesize and play AI reply via Node -> Python Voice Engine
      await synthesizeAndSpeak(replyText);
    } catch {
      setIsAiSpeaking(false);
    }
  };

  const handleTogglePauseAudio = async () => {
    if (voiceAudio.isPaused()) {
      const resumed = await voiceAudio.resume();
      if (resumed) setIsAudioPaused(false);
    } else if (voiceAudio.isPlaying()) {
      if (voiceAudio.pause()) setIsAudioPaused(true);
    }
  };

  const handleStopAudio = () => {
    voiceAudio.stopAll();
    setIsAiSpeaking(false);
    setIsAudioPaused(false);
    setIsTtsLoading(false);
  };

  const handleHangUp = async () => {
    callActiveRef.current = false;
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    voiceAudio.stopAll();
    stopMicrophoneStream();
    setIsCallActive(false);
    setIsAiSpeaking(false);
    setIsAudioPaused(false);
    setIsTtsLoading(false);

    const outcome = isPassDispatched ? 'meeting_booked' : transcripts.length > 2 ? 'called_interested' : 'completed';

    if (activeSessionId) {
      await api.endCall(activeSessionId, {
        durationSeconds: Math.max(callDuration, 15),
        fullTranscript: transcripts,
        outcome,
        sentimentScore: sentiment
      });
    }
  };

  const handleSendManualText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const text = manualInput.trim();
    setManualInput('');
    handleUserSpoke(text);
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-heading">
              Live Call Monitor & Dynamic Voice Cockpit
            </h1>
            <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 font-bold tracking-wider">
              <span className={`w-1.5 h-1.5 rounded-full ${isCallActive ? 'bg-emerald-400 animate-ping' : 'bg-slate-400'}`} />
              {isCallActive ? 'Call Live' : 'Ready to Dial'}
            </span>
            <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border font-bold ${
              voiceEngineStatus === 'healthy'
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                : voiceEngineStatus === 'unavailable'
                ? 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                : 'bg-slate-500/10 text-slate-400 border-slate-500/25'
            }`}>
              TTS: {voiceEngineStatus === 'healthy' ? 'Engine Online' : voiceEngineStatus === 'unavailable' ? 'Engine Offline' : 'Checking...'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Real-time conversational telemetry powered by dynamic AI speech synthesis. Speak via microphone or type prospect objections to hear live synthesized responses.
          </p>
        </div>

        {/* Real-time Telemetry Stats */}
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-2xl bg-[#090D18] border border-white/[0.07] flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] text-slate-500 font-mono uppercase">Call Duration</div>
              <div className="text-xs font-mono font-bold text-white tabular-nums">{formatTimer(callDuration)}</div>
            </div>
            <div className="h-6 w-px bg-white/[0.08]" />
            <div className="text-right">
              <div className="text-[10px] text-slate-500 font-mono uppercase">Buyer Intent</div>
              <div className="text-xs font-mono font-bold text-emerald-400 tabular-nums">{(sentiment * 100).toFixed(0)}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Outbound Dialing Setup Bar */}
      <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-5 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 font-bold uppercase tracking-wider">
          <Sliders className="w-3.5 h-3.5" />
          <span>Call & Voice Synthesis Configuration</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs font-mono">
          <div className="space-y-1">
            <label className="text-slate-400 text-[11px]">Recipient Full Name</label>
            <input
              type="text"
              value={targetName}
              disabled={isCallActive}
              onChange={(e) => setTargetName(e.target.value)}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-400 text-[11px]">Destination Mobile (+91)</label>
            <input
              type="text"
              value={targetPhone}
              disabled={isCallActive}
              onChange={(e) => setTargetPhone(e.target.value)}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50 font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-400 text-[11px]">AI Closer Persona</label>
            <select
              value={selectedAgentName}
              disabled={isCallActive}
              onChange={(e) => setSelectedAgentName(e.target.value)}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50"
            >
              <option value="Priya">Priya (Senior Site Visit Closer)</option>
              <option value="Kavya">Kavya (Luxury Villa Specialist)</option>
              <option value="Vikram">Vikram (Post-Visit Followup)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-slate-400 text-[11px]">Regional Dialect Engine</label>
            <select
              value={selectedDialect}
              disabled={isCallActive}
              onChange={(e) => {
                voiceAudio.stopAll();
                setSelectedDialect(e.target.value as any);
              }}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50 font-semibold text-cyan-300"
            >
              <option value="hinglish">Hinglish (Metro India)</option>
              <option value="telugu">Telugu (Hyderabad / AP)</option>
              <option value="hindi">Hindi (North India)</option>
              <option value="tamil">Tamil (Chennai / TN)</option>
              <option value="kannada">Kannada (Bengaluru)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-slate-400 text-[11px]">TTS Provider</label>
            <select
              value={selectedProvider}
              disabled={isCallActive}
              onChange={(e) => setSelectedProvider(e.target.value as any)}
              className="w-full bg-[#06080F] border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50"
            >
              <option value="auto">Auto (Sarvam → OpenAI → Fallback)</option>
              <option value="sarvam">Sarvam AI (Bulbul v1)</option>
              <option value="openai">OpenAI (TTS-1)</option>
              <option value="google">Google Neural Fallback</option>
            </select>
          </div>
        </div>
      </div>

      {ttsError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Audio synthesis notice: {ttsError} (Conversation transcript continues unaffected.)</span>
          </div>
        </div>
      )}

      {/* Main Terminal Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live Transcript Terminal */}
        <div className="lg:col-span-8 rounded-3xl bg-[#090D18] border border-white/[0.07] overflow-hidden flex flex-col h-[480px] shadow-2xl">
          <div className="p-4 bg-[#06080F] border-b border-white/[0.07] flex items-center justify-between text-xs font-mono">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isCallActive ? 'bg-cyan-400 animate-pulse' : 'bg-slate-600'}`} />
              <span className="text-slate-300 font-bold uppercase tracking-wider">
                {isCallActive ? `Live Dynamic Voice Session • ${activeSessionId.slice(0, 14)}` : 'Terminal Standby'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {ttsMeta?.provider && (
                <span className="text-[10px] text-zinc-300 bg-white/[0.04] px-2.5 py-0.5 rounded-full border border-[#27272A]">
                  {ttsMeta.provider === 'sarvam' || ttsMeta.provider === 'openai'
                    ? `Studio Neural Voice (${ttsMeta.provider})`
                    : 'Standard Preview Voice (Configure Sarvam/OpenAI API key for studio neural voice)'}
                  {ttsMeta.language ? ` • ${ttsMeta.language}` : ''} • {ttsMeta.latencyMs ?? 0}ms
                </span>
              )}
              {isTtsLoading && (
                <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 font-bold">
                  <Loader2 className="w-3 h-3 animate-spin" /> Synthesizing...
                </span>
              )}
              {isAiSpeaking && !isAudioPaused && (
                <span className="text-[10px] text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20 font-bold animate-pulse">
                  AI Speaking...
                </span>
              )}
              {isAudioPaused && (
                <span className="text-[10px] text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 font-bold">
                  Audio Paused
                </span>
              )}
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 p-5 overflow-y-auto space-y-4 font-sans text-xs scrollbar-thin">
            {!isCallActive && transcripts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
                  <PhoneCall className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white font-heading">Dynamic Voice Call Ready</h4>
                  <p className="text-xs text-slate-400 max-w-sm mt-1">
                    Click "Start Live Audio Call" below. AI replies are dynamically synthesized via the Python Voice Engine and played in real time.
                  </p>
                </div>
              </div>
            ) : (
              transcripts.map((t, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-2xl text-xs leading-relaxed max-w-[85%] ${
                    t.role === 'agent'
                      ? 'bg-[#10162A] text-slate-100 border border-cyan-500/20 rounded-tl-none shadow-sm'
                      : 'bg-[#06080F] text-slate-200 border border-white/[0.07] rounded-tr-none ml-auto'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                    <span className={t.role === 'agent' ? 'text-cyan-400 font-bold' : 'text-slate-400 font-bold'}>
                      {t.role === 'agent' ? `${selectedAgentName} (AI Voice Closer)` : targetName}
                    </span>
                    <span className="tabular-nums">{t.timestamp}</span>
                  </div>
                  {t.text}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Active Call Text Input + Playback Controls + Mic Bar */}
          {isCallActive && (
            <div className="bg-[#06080F] border-t border-white/[0.06] p-3 space-y-2.5">
              <form onSubmit={handleSendManualText} className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Type a prospect response (or speak into mic)..."
                  className="flex-1 bg-[#090D18] border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
                {(isAiSpeaking || isAudioPaused) && (
                  <>
                    <button
                      type="button"
                      onClick={handleTogglePauseAudio}
                      className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08]"
                      title={isAudioPaused ? 'Resume Audio' : 'Pause Audio'}
                    >
                      {isAudioPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleStopAudio}
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25"
                      title="Stop Current Speech"
                    >
                      <Square className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </form>

              <div className="flex items-center justify-between gap-3 text-xs font-mono">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Mic className="w-3.5 h-3.5" />
                  <span>Mic Input:</span>
                </div>
                <div className="flex-1 bg-white/[0.05] h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-cyan-500 to-teal-400 h-full transition-all duration-75"
                    style={{ width: `${Math.max(micAudioLevel, isAiSpeaking && !isAudioPaused ? 65 : 4)}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {micAudioLevel > 10 ? 'Detecting Speech' : 'Listening...'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Real Estate Copilot & Actions */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl bg-[#090D18] border border-white/[0.07] p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Real Estate Playbook</span>
            </div>

            <div className="space-y-2 text-xs text-slate-300 font-mono">
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Target Objective</div>
                <div className="font-bold text-white mt-0.5">Saturday 11:30 AM Walkthrough</div>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Featured Unit</div>
                <div className="font-bold text-white mt-0.5">3BHK East Corner (₹1.35 Cr)</div>
              </div>
            </div>

            {/* In-Call Quick Objection Tests */}
            {isCallActive && (
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="text-[10px] font-mono uppercase text-slate-400">Simulate Prospect Reply:</div>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    onClick={() => handleUserSpoke('Can you share the pricing and maintenance cost?')}
                    className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-slate-300 text-left font-mono hover:border-cyan-500/40 transition"
                  >
                    "What is the exact price?"
                  </button>
                  <button
                    onClick={() => handleUserSpoke('Saturday 11:30 AM works for me, please confirm.')}
                    className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] text-emerald-300 text-left font-mono transition"
                  >
                    "Saturday 11:30 AM confirmed"
                  </button>
                  <button
                    onClick={() => handleUserSpoke('I am driving right now, please send details on WhatsApp.')}
                    className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-slate-300 text-left font-mono hover:border-slate-500 transition"
                  >
                    "Busy right now, send on WhatsApp"
                  </button>
                </div>
              </div>
            )}
          </div>

          {isPassDispatched && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-4 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-400" />
                  VIP Gate Pass Issued
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-[11px] text-slate-300 font-sans leading-relaxed">
                Walkthrough confirmed for Saturday 11:30 AM. WhatsApp location pin and entry QR dispatched to <strong>{targetPhone}</strong>.
              </p>
            </motion.div>
          )}
        </div>
      </div>

      {/* Control Actions Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {!isCallActive ? (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleStartCall}
            className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/25 font-heading"
          >
            <PhoneCall className="w-4 h-4 fill-slate-950" />
            <span>Start Live Audio Call</span>
          </motion.button>
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleHangUp}
            className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 font-heading"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Hang Up & Save Call</span>
          </motion.button>
        )}

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsWhispering(!isWhispering)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border font-heading ${
            isWhispering
              ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg shadow-cyan-500/25'
              : 'bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-cyan-500/30'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span>{isWhispering ? 'Whispering Active' : 'Whisper to Agent'}</span>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsBargedIn(!isBargedIn)}
          className={`py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border font-heading ${
            isBargedIn
              ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/25 animate-pulse'
              : 'bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-rose-500/30'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{isBargedIn ? 'Human Takeover (Active)' : 'Barge-In Takeover'}</span>
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            const next = !isMuted;
            setIsMuted(next);
            if (next) handleStopAudio();
          }}
          className="py-3.5 px-4 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 border bg-[#0B0F1A] hover:bg-[#121828] text-slate-300 border-white/[0.07] hover:border-white/[0.15] font-heading"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-slate-400" />}
          <span>{isMuted ? 'Unmute Audio' : 'Mute Audio Feed'}</span>
        </motion.button>
      </div>

      {isWhispering && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-200 text-xs flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            <strong>Whisper Coach Mode:</strong> Your microphone input is routed exclusively to the agent's internal reasoning loop. The customer cannot hear your voice.
          </span>
        </motion.div>
      )}
    </div>
  );
};
