import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { ShieldCheck, Mail, Lock, ArrowLeft, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';

interface AuthPageProps {
  onBackToMarketing?: () => void;
  initialMode?: 'login' | 'register' | 'forgot' | 'update_password';
  onRecoveryComplete?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onBackToMarketing,
  initialMode = 'login',
  onRecoveryComplete,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'update_password'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search || window.location.hash.replace(/^#/, '?'));
    return params.get('error_description') || null;
  });
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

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
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex items-center justify-center p-4 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl bg-[#111113] border border-[#27272A] p-7 space-y-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FAFAFA] flex items-center justify-center text-[#09090B] font-black">
              K
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#FAFAFA] font-heading">KallOS Cloud</h1>
              <p className="text-[11px] font-mono text-[#A1A1AA]">Multi-Tenant Workspace Auth</p>
            </div>
          </div>

          {onBackToMarketing && (
            <button
              type="button"
              onClick={onBackToMarketing}
              className="text-xs text-[#A1A1AA] hover:text-[#FAFAFA] inline-flex items-center gap-1 font-mono"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
        </div>

        <div className="flex gap-2 bg-[#09090B] p-1 rounded-xl border border-[#27272A] text-xs font-mono">
          <button
            type="button"
            onClick={() => { setMode('login'); setErrorMsg(null); }}
            className={`flex-1 py-2 rounded-lg transition ${mode === 'login' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setErrorMsg(null); }}
            className={`flex-1 py-2 rounded-lg transition ${mode === 'register' ? 'bg-[#FAFAFA] text-[#09090B] font-bold' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'}`}
          >
            Create Account
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          {mode !== 'update_password' && (
            <div className="space-y-1.5">
              <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Work Email</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@company.in"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#52525B]"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>{mode === 'update_password' ? 'New Password' : 'Password'}</span>
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#52525B]"
              />
            </div>
          )}

          {mode === 'update_password' && (
            <div className="space-y-1.5">
              <label className="text-[#FAFAFA] font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Confirm New Password</span>
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#52525B]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#FAFAFA] hover:bg-zinc-200 text-[#09090B] font-bold text-xs transition flex items-center justify-center gap-2 disabled:opacity-50 font-heading"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'login'
                ? 'Sign In to Workspace'
                : mode === 'register'
                ? 'Register Account'
                : mode === 'update_password'
                ? 'Update Password & Continue'
                : 'Send Recovery Email'}
            </span>
          </button>
        </form>

        <div className="flex items-center justify-between text-[11px] font-mono text-[#A1A1AA] pt-2 border-t border-[#27272A]">
          <span className="inline-flex items-center gap-1 text-[#10B981]">
            <ShieldCheck className="w-3.5 h-3.5" /> Supabase JWT Verified
          </span>
          <button
            type="button"
            onClick={() => setMode(mode === 'forgot' ? 'login' : 'forgot')}
            className="text-[#FAFAFA] hover:underline"
          >
            {mode === 'forgot' ? 'Back to Sign In' : 'Forgot password?'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
