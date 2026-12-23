'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [comingSoonHint, setComingSoonHint] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active || !session) return;
      try {
        const prof = await api.getProfile();
        if (!active) return;
        if (prof.role === 'reviewer') {
          router.replace('/admin/verify');
        } else if (prof.onboarding_completed === false) {
          router.replace('/onboarding');
        } else {
          router.replace('/readiness');
        }
      } catch {
        if (active) router.replace('/readiness');
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setMessage(null);
    setComingSoonHint(null);

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split('@')[0] },
          },
        });
        if (error) throw error;
        if (data.session) {
          router.replace('/onboarding');
        } else {
          setMessage('Account created! Check your email to confirm, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        try {
          const prof = await api.getProfile();
          if (prof.role === 'reviewer') {
            router.replace('/admin/verify');
          } else {
            router.replace(prof.onboarding_completed === false ? '/onboarding' : '/readiness');
          }
        } catch {
          router.replace('/readiness');
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.toLowerCase().includes('rate limit')) {
        setErrorMsg('Too many attempts right now. Please wait a few minutes and try again.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-xl flex flex-col justify-center gap-gutter-xl">
      {/* Brand Header */}
      <header className="flex flex-col items-center text-center gap-gutter-sm">
        <div className="w-12 h-12 rounded-lg overflow-hidden border border-outline-variant bg-surface-container-lowest">
          <Image
            src="/logo.png"
            alt="LyftAI Crest"
            width={48}
            height={48}
            className="w-full h-full object-cover"
            priority
          />
        </div>
        <h1 className="font-display text-display-md-mobile text-on-surface">LyftAI</h1>
        <p className="font-body text-body-md text-on-surface-variant text-pretty">
          Simple, guided strength workouts tailored to your gym and joints.
        </p>
      </header>

      {/* Auth Card */}
      <section className="rounded-lg bg-surface-container border border-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
        {/* Mode Switcher */}
        <div
          className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container-low border border-outline-variant"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
              setMessage(null);
            }}
            className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              mode === 'signin'
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
              setMessage(null);
            }}
            className={`min-h-[40px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              mode === 'signup'
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Create account
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {mode === 'signup' && (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="full-name" className="font-label text-label-sm text-on-surface-variant">
                Your name
              </label>
              <input
                id="full-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Sankalp Sana"
                className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="email" className="font-label text-label-sm text-on-surface-variant">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <label htmlFor="password" className="font-label text-label-sm text-on-surface-variant">
                Password
              </label>
              {mode === 'signin' && (
                <div className="relative group inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setComingSoonHint('Password reset is coming soon.')}
                    className="font-label text-label-sm text-primary/80 hover:text-primary transition-colors"
                  >
                    Forgot password?
                  </button>
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-state-change ml-1.5 px-1.5 py-0.5 rounded-full bg-surface-container-high border border-outline-variant text-[10px] font-label text-tertiary whitespace-nowrap">
                    Coming soon
                  </span>
                </div>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full min-h-[48px] pl-gutter-md pr-12 py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="w-10 h-10 rounded-sm text-on-surface-variant inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
              {errorMsg}
            </div>
          )}

          {message && (
            <div className="p-gutter-md rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary">
              {message}
            </div>
          )}

          {comingSoonHint && (
            <div className="px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline-variant text-body-sm text-tertiary">
              {comingSoonHint}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-gutter-xs w-full min-h-[48px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? (
              <span className="w-5 h-5 border-2 border-on-primary-container border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{mode === 'signin' ? 'Sign in' : 'Create account'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-gutter-md">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="font-label text-label-sm text-on-surface-variant">or</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {/* Social Sign-In (Under Construction) */}
        <div className="relative group">
          <button
            type="button"
            onClick={() => setComingSoonHint('Google sign-in is coming soon.')}
            className="w-full min-h-[48px] px-gutter-lg py-gutter-sm rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm hover:bg-surface-container-highest transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              account_circle
            </span>
            <span>Continue with Google</span>
            <span className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-state-change px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant text-[10px] font-label text-tertiary">
              Coming soon
            </span>
          </button>
        </div>
      </section>

      {/* Footer Note */}
      <footer className="text-center">
        <p className="font-body text-body-sm text-on-surface-variant">
          Your workout logs stay synced across devices.
        </p>
      </footer>
    </main>
  );
}
