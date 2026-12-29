import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  ShieldCheck,
  Mail,
  Lock,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  Zap,
  Globe,
  PhoneCall,
} from 'lucide-react';
import { motion } from 'framer-motion';

type AuthMode = 'login' | 'register' | 'magic' | 'forgot' | 'update_password';

interface AuthPageProps {
  onBackToMarketing?: () => void;
  initialMode?: AuthMode;
  onRecoveryComplete?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onBackToMarketing,
  initialMode = 'login',
  onRecoveryComplete,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search || window.location.hash.replace(/^#/, '?'));
    return params.get('error_description') || null;
  });
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!supabase) {
      setErrorMsg('Supabase Authentication is not configured in environment variables.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google sign-in is not enabled yet. Use Email or Magic Link.');
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!supabase) {
      setErrorMsg('Supabase Authentication is not configured in environment variables.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) {
          setInfoMsg('Account created! Please check your email inbox to verify your account before signing in.');
          setMode('login');
        }
      } else if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setInfoMsg('One-click sign-in link sent! Check your inbox and open the link on this browser.');
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/?auth=reset`,
        });
        if (error) throw error;
        setInfoMsg('Password recovery instructions have been sent to your email. Open the link on this browser to set a new password.');
      } else if (mode === 'update_password') {
        if (password.length < 6) {
          throw new Error('New password must be at least 6 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setInfoMsg('Password updated successfully! Entering your workspace...');
        if (onRecoveryComplete) {
          window.setTimeout(() => onRecoveryComplete(), 900);
        }
      }
    } catch (err: any) {
      const rawMsg = String(err?.message || '');
      if (err instanceof TypeError || /failed to fetch|networkerror|fetch failed|load failed/i.test(rawMsg)) {
        setErrorMsg('Unable to reach authentication server. Check VITE_SUPABASE_URL and ensure the Supabase project is active.');
      } else {
        setErrorMsg(rawMsg || 'Authentication failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] bg-dot-grid text-[#FAFAFA] flex items-center justify-center p-4 sm:p-8 font-sans">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Architectural Brand & Trust Panel */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="hidden lg:flex lg:col-span-6 flex-col justify-between p-8 rounded-2xl border border-[#27272A] bg-[#111113]/85 space-y-8"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#09090B] border border-[#27272A] text-[11px] font-mono-code text-emerald-400">
              <Zap className="w-3.5 h-3.5" />
              KallOS Cloud · Enterprise Workspace
            </div>

            <h2 className="font-display text-3xl font-bold tracking-tight text-[#FAFAFA] leading-tight">
              Deploy your autonomous AI voice team in 30 seconds.
            </h2>

            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              Manage instant lead closers, bulk campaigns, 24/7 inbound receptionists, and real-time voice telemetry from one multi-tenant console.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { icon: PhoneCall, title: '< 18s Pickup', desc: 'Instant ad & form lead dialing' },
              { icon: Globe, title: '5 Indian Dialects', desc: 'Sarvam bulbul:v3 neural audio' },
              { icon: ShieldCheck, title: 'TRAI DLT Ready', desc: 'Automated DND & hours scrub' },
              { icon: Sparkles, title: '30s Block Billing', desc: '₹0 for unanswered calls' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-1">
                  <Icon className="w-4 h-4 text-emerald-400" />
                  <div className="font-display font-semibold text-[#FAFAFA]">{item.title}</div>
                  <div className="text-[11px] text-[#71717A]">{item.desc}</div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#27272A] flex items-center justify-between text-[11px] font-mono-code text-[#71717A]">
            <span>ap-south-1 Mumbai Region</span>
            <span className="text-emerald-400">RLS &amp; AES-256 Active</span>
          </div>
        </motion.div>

        {/* Right: Clean Obsidian Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 w-full max-w-md mx-auto rounded-2xl bg-[#111113] border border-[#27272A] p-7 space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FAFAFA] flex items-center justify-center text-[#09090B] font-black font-display">
                K
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#FAFAFA] font-display">KallOS Cloud</h1>
                <p className="text-[11px] font-mono-code text-[#A1A1AA]">
                  {mode === 'update_password'
                    ? 'Set New Account Password'
                    : mode === 'forgot'
                    ? 'Recover Workspace Access'
                    : 'Multi-Tenant Workspace Auth'}
                </p>
              </div>
            </div>

            {onBackToMarketing && (
              <button
                type="button"
                onClick={onBackToMarketing}
                className="tactile-btn text-xs text-[#A1A1AA] hover:text-[#FAFAFA] inline-flex items-center gap-1 font-mono-code"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          {mode !== 'update_password' && (
            <div className="grid grid-cols-3 gap-1 bg-[#09090B] p-1 rounded-xl border border-[#27272A] text-[11px] font-mono-code">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`tactile-btn py-2 rounded-lg transition ${
                  mode === 'login' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`tactile-btn py-2 rounded-lg transition ${
                  mode === 'register' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => switchMode('magic')}
                className={`tactile-btn py-2 rounded-lg transition ${
                  mode === 'magic' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Magic Link
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono-code flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono-code flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono-code">
            {mode !== 'update_password' && (
              <div className="space-y-1.5">
                <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  <span>Work Email</span>
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@company.in"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-zinc-500"
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'update_password') && (
              <div className="space-y-1.5">
                <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  <span>{mode === 'update_password' ? 'New Password' : 'Password'}</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 pr-10 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-zinc-500"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-[#71717A] hover:text-[#FAFAFA]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'update_password' && (
              <div className="space-y-1.5">
                <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  <span>Confirm New Password</span>
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-zinc-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="tactile-btn w-full py-3 rounded-xl bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-xs transition flex items-center justify-center gap-2 disabled:opacity-50 font-display"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? 'Sign In to Workspace'
                  : mode === 'register'
                  ? 'Register Account'
                  : mode === 'magic'
                  ? 'Send 1-Click Magic Link'
                  : mode === 'update_password'
                  ? 'Update Password & Continue'
                  : 'Send Recovery Email'}
              </span>
            </button>
          </form>

          {(mode === 'login' || mode === 'register') && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#27272A]" />
                <span className="shrink mx-3 text-[10px] font-mono-code uppercase text-[#71717A]">or</span>
                <div className="flex-grow border-t border-[#27272A]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="tactile-btn w-full py-2.5 rounded-xl bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] hover:border-zinc-600 text-[#FAFAFA] font-mono-code text-xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>Continue with Google</span>
              </button>
            </>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono-code text-[#A1A1AA] pt-2 border-t border-[#27272A]">
            <span className="inline-flex items-center gap-1 text-[#10B981]">
              <ShieldCheck className="w-3.5 h-3.5" /> Supabase JWT Verified
            </span>
            <button
              type="button"
              onClick={() => switchMode(mode === 'forgot' ? 'login' : 'forgot')}
              className="text-[#FAFAFA] hover:underline"
            >
              {mode === 'forgot' ? 'Back to Sign In' : 'Forgot password?'}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
