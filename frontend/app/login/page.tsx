'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        router.replace('/readiness');
      }
    });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setMessage(null);

    try {
      if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: `${window.location.origin}/readiness`,
          },
        });
        if (error) throw error;
        setMessage('Magic link sent! Check your inbox to open Kinetic HUD.');
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split('@')[0] },
          },
        });
        if (error) throw error;
        if (data.session) {
          router.replace('/profile');
        } else {
          setMessage('Account created! Check your email to confirm, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        router.replace('/readiness');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.toLowerCase().includes('rate limit')) {
        setErrorMsg(
          'Email rate limit exceeded on Supabase built-in SMTP (2–4 emails/hr). ' +
            'For instant testing, turn OFF "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (or use an already-confirmed account on Sign In).'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center px-4 py-12 max-w-md mx-auto w-full">
      <div className="bg-[#181b25] border border-[#262a34] rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#4edea3]/40 bg-[#080a0f] shadow-[0_0_16px_rgba(78,222,163,0.22)] shrink-0">
              <Image
                src="/logo.png"
                alt="Kinetic HUD Crest"
                width={48}
                height={48}
                className="w-full h-full object-cover"
                priority
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="inline-flex items-center gap-2 self-start px-2.5 py-0.5 rounded-full bg-[#262a34] text-[#4edea3] border border-[#3c4a42]/40">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3] animate-pulse" />
                <span className="font-metric text-[10px] uppercase tracking-wider font-bold">
                  Kinetic HUD • Auth
                </span>
              </div>
              <h1 className="font-headline text-2xl font-bold text-[#dfe2ef]">
                {mode === 'signin'
                  ? 'Sign In to Cockpit'
                  : mode === 'signup'
                  ? 'Create Athlete Account'
                  : 'Passwordless Magic Link'}
              </h1>
            </div>
          </div>
          <p className="font-body text-xs text-[#86948a] mt-1">
            Personalized Gemini hypertrophy coaching, gym equipment sync, and progression ledger.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#0f131c] rounded-xl border border-[#262a34]">
          {[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Sign Up' },
            { id: 'magic', label: 'Magic Link' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id as typeof mode);
                setErrorMsg(null);
                setMessage(null);
              }}
              className={`py-2 rounded-lg font-metric text-[11px] font-bold uppercase transition-all ${
                mode === tab.id ? 'bg-[#4edea3] text-[#003824]' : 'text-[#86948a] hover:text-[#dfe2ef]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {mode === 'signup' && (
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Sankalp"
                className="h-11 px-3 rounded-xl bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
              />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="athlete@domain.com"
              className="h-11 px-3 rounded-xl bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
            />
          </div>

          {mode !== 'magic' && (
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="h-11 px-3 rounded-xl bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs text-[#ffb4ab]">
              {errorMsg}
            </div>
          )}

          {message && (
            <div className="p-3 rounded-xl bg-[#003824] border border-[#4edea3] text-xs text-[#4edea3]">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-12 mt-1 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {loading ? (
              <span className="animate-spin material-symbols-outlined text-[18px]">progress_activity</span>
            ) : (
              <>
                <span>
                  {mode === 'signin'
                    ? 'Enter Kinetic HUD'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Magic Link'}
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
