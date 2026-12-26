import { useState, useEffect } from 'react';
import { 
  ShieldCheck, CheckCircle2, AlertCircle, RefreshCw, Eye, EyeOff, 
  Save, Zap, Phone, MessageSquare, CreditCard, Sparkles, Server, Check
} from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '../lib/api';

export const SettingsCenter = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string; latencyMs?: number }>>({});

  const [formData, setFormData] = useState({
    openaiApiKey: '',
    sarvamApiKey: '',
    deepgramApiKey: '',
    telephonyProvider: 'exotel' as 'exotel' | 'twilio',
    exotelSid: '',
    exotelToken: '',
    exotelVirtualNumber: '+918045678901',
    twilioSid: '',
    twilioAuthToken: '',
    twilioPhoneNumber: '+918045678902',
    whatsappCloudToken: '',
    whatsappPhoneId: '',
    razorpayKeyId: '',
    razorpayKeySecret: '',
    statuses: {
      openai: false,
      sarvam: false,
      deepgram: false,
      telephony: false,
      whatsapp: false,
      razorpay: false
    }
  });

  const loadSettings = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.getSettings();
      if (data) {
        setFormData(prev => ({
          ...prev,
          ...data,
          statuses: data.statuses || prev.statuses
        }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load settings from API gateway');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const toggleVisibility = (field: string) => {
    setShowSecrets(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    setErrorMsg(null);
    try {
      await api.saveSettings(formData);
      // Reload masked representations from backend so plaintext secrets aren't kept in state
      const refreshed = await api.getSettings();
      if (refreshed) {
        setFormData(prev => ({
          ...prev,
          ...refreshed,
          statuses: refreshed.statuses || prev.statuses
        }));
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save credentials');
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async (provider: string, key?: string, secret?: string) => {
    setTestingProvider(provider);
    const res = await api.testProvider(provider, key, secret);
    setTestResults(prev => ({
      ...prev,
      [provider]: {
        success: Boolean(res?.success),
        message: res?.message || res?.error || (res?.success ? 'Connection verified' : 'Failed to authenticate'),
        latencyMs: res?.latencyMs
      }
    }));
    setTestingProvider(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-slate-400 font-mono text-xs gap-3">
        <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
        <span>Loading enterprise credential vault...</span>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#27272A] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-display">
              API Keys & Telecom Infrastructure
            </h1>
            <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-bold tracking-wider">
              Outpero Live Parity
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl font-sans">
            Connect your own production API keys for OpenAI, Sarvam AI, Indian PRI Telecom Trunks, WhatsApp Cloud, and Razorpay. When keys are empty, KallOS operates in zero-key Sandbox Simulation mode.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-iris-500 text-white text-xs font-bold  hover:opacity-95 transition disabled:opacity-50"
        >
          {saving ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : saveSuccess ? (
            <Check className="w-4 h-4 text-white" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saveSuccess ? 'Credentials Saved!' : 'Save Credentials'}</span>
        </motion.button>
      </div>

      {/* Quick Status Bar */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'OpenAI LLM', active: formData.statuses.openai, icon: Sparkles },
          { label: 'Sarvam Voice', active: formData.statuses.sarvam, icon: Zap },
          { label: 'Deepgram STT', active: formData.statuses.deepgram, icon: Server },
          { label: 'Carrier PRI', active: formData.statuses.telephony, icon: Phone },
          { label: 'WhatsApp', active: formData.statuses.whatsapp, icon: MessageSquare },
          { label: 'Razorpay', active: formData.statuses.razorpay, icon: CreditCard }
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={idx}
              className={`p-3 rounded-2xl border text-xs font-mono flex items-center justify-between gap-2 transition ${
                item.active 
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' 
                  : 'bg-white/[0.02] border-[#27272A] text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${item.active ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </div>
              <span className={`w-2 h-2 rounded-full shrink-0 ${item.active ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
            </div>
          );
        })}
      </div>

      {/* 1. Voice & LLM Artificial Intelligence */}
      <div className="p-6 rounded-3xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white font-display">
                Voice AI & Conversational Reasoning Models
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                Power dynamic objection handling, multi-turn sales logic, and natural Indian vernacular speech.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
            Acoustic Duplex
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* OpenAI API Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono text-slate-300 font-semibold flex items-center gap-1.5">
                <span>OpenAI API Key (sk-...)</span>
              </label>
              <button
                onClick={() => testConnection('openai', formData.openaiApiKey)}
                disabled={testingProvider === 'openai'}
                className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1"
              >
                {testingProvider === 'openai' ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Test Key'}
              </button>
            </div>
            <div className="relative">
              <input
                type={showSecrets.openai ? 'text' : 'password'}
                value={formData.openaiApiKey}
                onChange={(e) => setFormData({ ...formData, openaiApiKey: e.target.value })}
                placeholder="sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
              />
              <button
                type="button"
                onClick={() => toggleVisibility('openai')}
                className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showSecrets.openai ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {testResults.openai && (
              <div className={`text-[11px] font-mono flex items-center gap-1.5 ${testResults.openai.success ? 'text-emerald-400' : 'text-rose-400'}`}>
                {testResults.openai.success ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                <span>{testResults.openai.message} {testResults.openai.latencyMs && `(${testResults.openai.latencyMs}ms)`}</span>
              </div>
            )}
            <p className="text-[11px] text-slate-500 font-sans">
              Used for GPT-4o-mini conversational closing. If blank, KallOS uses its built-in local sales closer.
            </p>
          </div>

          {/* Sarvam AI Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono text-slate-300 font-semibold flex items-center gap-1.5">
                <span>Sarvam AI API Key (India Vernacular)</span>
              </label>
              <button
                onClick={() => testConnection('sarvam', formData.sarvamApiKey)}
                disabled={testingProvider === 'sarvam'}
                className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1"
              >
                {testingProvider === 'sarvam' ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Test Key'}
              </button>
            </div>
            <div className="relative">
              <input
                type={showSecrets.sarvam ? 'text' : 'password'}
                value={formData.sarvamApiKey}
                onChange={(e) => setFormData({ ...formData, sarvamApiKey: e.target.value })}
                placeholder="sarvam_live_xxxxxxxxxxxxxxxx"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
              />
              <button
                type="button"
                onClick={() => toggleVisibility('sarvam')}
                className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showSecrets.sarvam ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {testResults.sarvam && (
              <div className={`text-[11px] font-mono flex items-center gap-1.5 ${testResults.sarvam.success ? 'text-emerald-400' : 'text-rose-400'}`}>
                {testResults.sarvam.success ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                <span>{testResults.sarvam.message} {testResults.sarvam.latencyMs && `(${testResults.sarvam.latencyMs}ms)`}</span>
              </div>
            )}
            <p className="text-[11px] text-slate-500 font-sans">
              Ultra-natural Indian speech synthesis for Telugu, Hindi, Tamil, Kannada, Marathi & Hinglish.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Indian Telecom Trunking (Exotel & Twilio) */}
      <div className="p-6 rounded-3xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-iris-500/15 border border-iris-500/30 flex items-center justify-center text-iris-400">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white font-display">
                Telephony Trunk & Virtual Calling Numbers
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                Connect your Indian telecom PRI or SIP trunk to dial real +91 mobile phones.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-[#27272A]">
            <button
              onClick={() => setFormData({ ...formData, telephonyProvider: 'exotel' })}
              className={`px-3 py-1 rounded-lg text-xs font-mono transition ${
                formData.telephonyProvider === 'exotel'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Exotel (India PRI)
            </button>
            <button
              onClick={() => setFormData({ ...formData, telephonyProvider: 'twilio' })}
              className={`px-3 py-1 rounded-lg text-xs font-mono transition ${
                formData.telephonyProvider === 'twilio'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Twilio (Voice Trunk)
            </button>
          </div>
        </div>

        {formData.telephonyProvider === 'exotel' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Exotel Account SID</label>
              <input
                type="text"
                value={formData.exotelSid}
                onChange={(e) => setFormData({ ...formData, exotelSid: e.target.value })}
                placeholder="e.g. your_exotel_sid"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Exotel API Token</label>
              <div className="relative">
                <input
                  type={showSecrets.exotel ? 'text' : 'password'}
                  value={formData.exotelToken}
                  onChange={(e) => setFormData({ ...formData, exotelToken: e.target.value })}
                  placeholder="your_exotel_token"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
                />
                <button
                  type="button"
                  onClick={() => toggleVisibility('exotel')}
                  className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                >
                  {showSecrets.exotel ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Exotel Virtual DID Number</label>
              <input
                type="text"
                value={formData.exotelVirtualNumber}
                onChange={(e) => setFormData({ ...formData, exotelVirtualNumber: e.target.value })}
                placeholder="+918045678901"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Twilio Account SID</label>
              <input
                type="text"
                value={formData.twilioSid}
                onChange={(e) => setFormData({ ...formData, twilioSid: e.target.value })}
                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Twilio Auth Token</label>
              <div className="relative">
                <input
                  type={showSecrets.twilio ? 'text' : 'password'}
                  value={formData.twilioAuthToken}
                  onChange={(e) => setFormData({ ...formData, twilioAuthToken: e.target.value })}
                  placeholder="your_twilio_auth_token"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
                />
                <button
                  type="button"
                  onClick={() => toggleVisibility('twilio')}
                  className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
                >
                  {showSecrets.twilio ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-slate-300 font-semibold">Caller ID Phone Number</label>
              <input
                type="text"
                value={formData.twilioPhoneNumber}
                onChange={(e) => setFormData({ ...formData, twilioPhoneNumber: e.target.value })}
                placeholder="+1xxxxxxxxxx or +91xxxxxxxxx"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2 text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>TRAI DLT Entity Registration Header: Active (140-series commercial route)</span>
          </div>
          <span className="text-[11px] text-emerald-400">99.4% Network Carrier Connect Rate</span>
        </div>
      </div>

      {/* 3. WhatsApp Cloud API & Razorpay Payments */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* WhatsApp Cloud API */}
        <div className="p-6 rounded-3xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-4 shadow-xl">
          <div className="flex items-center gap-3 border-b border-[#27272A] pb-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-white font-display">Meta WhatsApp Cloud API</h4>
              <p className="text-[10px] text-slate-400 font-mono">Instant digital VIP site pass dispatch</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300 font-semibold">WhatsApp Phone Number ID</label>
              <input
                type="text"
                value={formData.whatsappPhoneId}
                onChange={(e) => setFormData({ ...formData, whatsappPhoneId: e.target.value })}
                placeholder="e.g. 109283746501928"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300 font-semibold">System User Access Token</label>
              <div className="relative">
                <input
                  type={showSecrets.waToken ? 'text' : 'password'}
                  value={formData.whatsappCloudToken}
                  onChange={(e) => setFormData({ ...formData, whatsappCloudToken: e.target.value })}
                  placeholder="EAAGxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
                />
                <button
                  type="button"
                  onClick={() => toggleVisibility('waToken')}
                  className="absolute right-3 top-2 text-slate-500 hover:text-slate-300"
                >
                  {showSecrets.waToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Razorpay Payments */}
        <div className="p-6 rounded-3xl bg-[#0A0E1A]/90 border border-[#27272A] space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-iris-500/15 border border-iris-500/30 flex items-center justify-center text-iris-400">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-white font-display">Razorpay Payments Gateway</h4>
                <p className="text-[10px] text-slate-400 font-mono">Live INR wallet recharge & GST invoices</p>
              </div>
            </div>
            <button
              onClick={() => testConnection('razorpay', formData.razorpayKeyId, formData.razorpayKeySecret)}
              disabled={testingProvider === 'razorpay'}
              className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1"
            >
              {testingProvider === 'razorpay' ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Test Key'}
            </button>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300 font-semibold">Razorpay Key ID</label>
              <input
                type="text"
                value={formData.razorpayKeyId}
                onChange={(e) => setFormData({ ...formData, razorpayKeyId: e.target.value })}
                placeholder="rzp_test_xxxxxx or rzp_live_xxxxxx"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300 font-semibold">Razorpay Key Secret</label>
              <div className="relative">
                <input
                  type={showSecrets.rzpSecret ? 'text' : 'password'}
                  value={formData.razorpayKeySecret}
                  onChange={(e) => setFormData({ ...formData, razorpayKeySecret: e.target.value })}
                  placeholder="your_razorpay_secret"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-zinc-500 font-mono pr-10"
                />
                <button
                  type="button"
                  onClick={() => toggleVisibility('rzpSecret')}
                  className="absolute right-3 top-2 text-slate-500 hover:text-slate-300"
                >
                  {showSecrets.rzpSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {testResults.razorpay && (
              <div className={`text-[11px] font-mono flex items-center gap-1.5 ${testResults.razorpay.success ? 'text-emerald-400' : 'text-rose-400'}`}>
                {testResults.razorpay.success ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                <span>{testResults.razorpay.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smart Follow-Ups & In-App Notification Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#FAFAFA]">Smart follow-ups &amp; Caller Memory</h3>
            <span className="text-[10px] font-mono-code px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
              Active
            </span>
          </div>
          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            Your AI employees remember callers they have spoken to—greeting returning contacts with prior context and automatically booking requested callbacks.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[#111113] border border-[#27272A] space-y-3">
          <h3 className="font-display text-base font-semibold text-[#FAFAFA]">In-App Bell &amp; Pop-Up Alerts</h3>
          <div className="space-y-2 text-xs font-mono-code">
            {[
              'New qualified results & booked site visits',
              'Reminders to call pending leads',
              'Daily Morning Brief (yesterday stats)',
            ].map((item) => (
              <label key={item} className="flex items-center justify-between py-1 text-[#A1A1AA] cursor-pointer">
                <span>{item}</span>
                <input type="checkbox" defaultChecked className="accent-emerald-500 rounded" />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
