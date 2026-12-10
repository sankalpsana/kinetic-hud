'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/workout';

export default function ProfilePage() {
  const router = useRouter();
  const { user, authLoading } = useSupabaseAuth(true);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;
    api
      .getProfile()
      .then((data) => {
        if (mounted) setProfile(data);
      })
      .catch((err) => {
        if (mounted) setErrorMsg(err instanceof Error ? err.message : 'Failed to load profile');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [authLoading, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setErrorMsg(null);
    setToast(null);
    try {
      const updated = await api.updateProfile({
        display_name: profile.display_name || undefined,
        height_cm: profile.height_cm ?? undefined,
        weight_kg: profile.weight_kg ?? undefined,
        body_fat_pct: profile.body_fat_pct ?? undefined,
        age: profile.age ?? undefined,
        sex: profile.sex || undefined,
        training_goal: profile.training_goal || undefined,
        experience_level: profile.experience_level || undefined,
        weekly_days: profile.weekly_days ?? undefined,
        extra_notes: profile.extra_notes ?? '',
      });
      setProfile(updated);
      setToast('Athlete biometrics & coaching notes saved.');
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <>
      <HUDHeader title="Athlete Profile" />

      <main className="flex flex-col relative w-full pt-hud pb-hud-sticky px-4 max-w-lg mx-auto">
        {authLoading || loading ? (
          <div className="py-20 flex flex-col items-center gap-3">
            <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
              progress_activity
            </span>
            <span className="font-metric text-xs text-[#86948a] uppercase">Loading Biometrics...</span>
          </div>
        ) : profile ? (
          <form onSubmit={handleSave} className="flex flex-col space-y-4">
            {/* Header Summary */}
            <section className="bg-[#1c1f29] rounded-xl p-4 border border-[#1F2937] flex items-center justify-between">
              <div>
                <span className="font-metric text-[10px] text-[#4edea3] uppercase tracking-wider font-bold">
                  {profile.role.toUpperCase()} ACCOUNT
                </span>
                <h1 className="font-headline text-xl font-bold text-[#dfe2ef]">
                  {profile.display_name || user?.email}
                </h1>
                <p className="font-metric text-[11px] text-[#86948a]">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#3d1f24] text-xs font-metric text-[#ffb4ab] border border-[#353943]"
              >
                Sign Out
              </button>
            </section>

            {/* Reviewer Portal Link (strictly visible only for role === 'reviewer') */}
            {profile.role === 'reviewer' && (
              <Link
                href="/admin/verify"
                className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-[#162826] to-[#181b25] border border-[#4edea3]/50 shadow-md hover:border-[#4edea3]"
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#4edea3] text-[24px]">verified_user</span>
                  <div>
                    <span className="font-headline text-sm font-bold text-[#dfe2ef] block">
                      Human Reviewer Portal
                    </span>
                    <span className="font-body text-xs text-[#bbcabf]">
                      Inspect &amp; approve AI-synthesized exercises and flagged GIFs
                    </span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[#4edea3]">arrow_forward</span>
              </Link>
            )}

            {toast && (
              <div className="p-3 rounded-xl bg-[#003824] border border-[#4edea3] text-xs font-metric text-[#4edea3] flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{toast}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs text-[#ffb4ab]">
                {errorMsg}
              </div>
            )}

            {/* Identity & Biometrics */}
            <section className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] space-y-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#4edea3] text-[18px]">monitoring</span>
                <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
                  Biometrics &amp; Physique
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Display Name</label>
                  <input
                    type="text"
                    value={profile.display_name || ''}
                    onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Height (cm)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={profile.height_cm ?? ''}
                    onChange={(e) =>
                      setProfile({ ...profile, height_cm: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder="178"
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={profile.weight_kg ?? ''}
                    onChange={(e) =>
                      setProfile({ ...profile, weight_kg: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder="80.5"
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Body Fat %</label>
                  <input
                    type="number"
                    step="0.5"
                    value={profile.body_fat_pct ?? ''}
                    onChange={(e) =>
                      setProfile({ ...profile, body_fat_pct: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder="14.0"
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Age</label>
                  <input
                    type="number"
                    value={profile.age ?? ''}
                    onChange={(e) =>
                      setProfile({ ...profile, age: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder="26"
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>

                <div className="col-span-2 flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Sex</label>
                  <select
                    value={profile.sex || ''}
                    onChange={(e) => setProfile({ ...profile, sex: e.target.value })}
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  >
                    <option value="">Prefer not to specify</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Training Parameters */}
            <section className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] space-y-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#ffb95f] text-[18px]">psychology</span>
                <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
                  Coaching Priorities &amp; Constraints
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Goal</label>
                  <select
                    value={profile.training_goal || 'hypertrophy'}
                    onChange={(e) => setProfile({ ...profile, training_goal: e.target.value })}
                    className="h-10 px-2.5 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  >
                    <option value="hypertrophy">Hypertrophy</option>
                    <option value="lean_bulk">Lean Bulk</option>
                    <option value="fat_loss">Fat Loss (Cut)</option>
                    <option value="strength">Strength + Size</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Experience</label>
                  <select
                    value={profile.experience_level || 'intermediate'}
                    onChange={(e) => setProfile({ ...profile, experience_level: e.target.value })}
                    className="h-10 px-2.5 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-metric text-[10px] text-[#86948a] uppercase">Days / Week</label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={profile.weekly_days ?? 4}
                    onChange={(e) => setProfile({ ...profile, weekly_days: Number(e.target.value) || 4 })}
                    className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-metric text-[10px] text-[#86948a] uppercase">
                  Persistent Extra Notes for Gemini Coach
                </label>
                <textarea
                  rows={4}
                  value={profile.extra_notes || ''}
                  onChange={(e) => setProfile({ ...profile, extra_notes: e.target.value })}
                  placeholder="e.g., Mild left shoulder impingement on upright rows, prioritize upper chest and side delts, prefer cable isolations over free-weight skullcrushers."
                  className="w-full p-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] placeholder-[#656f7d] focus:outline-none focus:border-[#4edea3] resize-none"
                />
              </div>
            </section>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              <span>{saving ? 'Saving Profile...' : 'Save Athlete Profile'}</span>
            </button>
          </form>
        ) : null}
      </main>
    </>
  );
}
