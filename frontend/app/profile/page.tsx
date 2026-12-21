'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import GeminiKeyVaultCard from '@/components/profile/GeminiKeyVaultCard';
import CoachMemoryCard from '@/components/profile/CoachMemoryCard';
import BodyCompProgressChart from '@/components/profile/BodyCompProgressChart';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { clearSummaryCache } from '@/lib/summaryCache';
import { invalidateCachedReadiness } from '@/lib/readinessCache';
import type { BodyScan, UserProfile } from '@/types/workout';

const GOAL_LABELS: Record<string, string> = {
  hypertrophy: 'Muscle',
  lean_bulk: 'Lean Bulk',
  fat_loss: 'Fat Loss',
  strength: 'Strength',
  consistency: 'Consistency',
};

function formatTitle(value?: string | null, fallback = '--'): string {
  if (!value) return fallback;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getInitials(displayName?: string | null, email?: string | null): string {
  const src = (displayName || email || 'AT').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, authLoading } = useSupabaseAuth(true);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [coachingDraft, setCoachingDraft] = useState<Partial<UserProfile>>({});
  const [scans, setScans] = useState<BodyScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isClearingMemory, setIsClearingMemory] = useState(false);
  const [showProgressGraph, setShowProgressGraph] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [isEditingCoaching, setIsEditingCoaching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;

    Promise.all([api.getProfile(), api.getBodyScans(50).catch(() => ({ scans: [], total: 0 }))])
      .then(([profData, scansData]) => {
        if (!mounted) return;
        setProfile(profData);
        setScans(scansData.scans || []);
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

  const scansDesc = useMemo(
    () =>
      [...scans].sort(
        (a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime()
      ),
    [scans]
  );

  const latestScan = scansDesc[0] || null;
  const snapWeight = profile?.weight_kg ?? latestScan?.weight_kg ?? null;
  const snapSmm = profile?.smm_kg ?? latestScan?.smm_kg ?? null;
  const snapFatMass = profile?.fat_mass_kg ?? latestScan?.fat_mass_kg ?? null;
  const snapPbf = profile?.body_fat_pct ?? latestScan?.body_fat_pct ?? null;
  const seg = profile?.segmental_muscle_kg || latestScan?.segmental_muscle_kg || null;
  const hasSegValues = Boolean(seg && Object.values(seg).some((v) => v != null));
  const hasClinicalMetrics = Boolean(
    profile &&
      (profile.bmi != null ||
        profile.bmr_kcal != null ||
        profile.waist_hip_ratio != null ||
        profile.ecw_ratio != null ||
        profile.fat_control_kg != null)
  );

  const handleStartEditCoaching = () => {
    if (!profile) return;
    setCoachingDraft({
      display_name: profile.display_name || '',
      height_cm: profile.height_cm ?? null,
      age: profile.age ?? null,
      sex: profile.sex || '',
      training_goal: profile.training_goal || 'hypertrophy',
      experience_level: profile.experience_level || 'intermediate',
      weekly_days: profile.weekly_days ?? 4,
      extra_notes: profile.extra_notes || '',
    });
    setIsEditingCoaching(true);
  };

  const handleSaveCoachingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await api.updateProfile({
        display_name: coachingDraft.display_name || undefined,
        height_cm: coachingDraft.height_cm ?? undefined,
        age: coachingDraft.age ?? undefined,
        sex: coachingDraft.sex || undefined,
        training_goal: coachingDraft.training_goal || undefined,
        experience_level: coachingDraft.experience_level || undefined,
        weekly_days: coachingDraft.weekly_days ?? undefined,
        extra_notes: coachingDraft.extra_notes ?? '',
      });
      setProfile(updated);
      setIsEditingCoaching(false);
      showToast('Training preferences & coach notes saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteScan = async (scanId: string) => {
    setErrorMsg(null);
    try {
      const res = await api.deleteBodyScan(scanId);
      setScans((prev) => prev.filter((s) => s.id !== scanId));
      if (res.profile) {
        setProfile(res.profile);
      }
      showToast('Check-in removed and latest stats resynced.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete check-in.');
    }
  };

  const handleSignOut = async () => {
    clearSummaryCache(user?.id);
    invalidateCachedReadiness(user?.id);
    try {
      sessionStorage.removeItem('last_workout_summary');
      sessionStorage.removeItem('custom_plan_translate');
    } catch {
      // Ignore storage errors
    }
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(cacheKeys.map((key) => caches.delete(key)));
      }
    } catch {
      // Ignore cache cleanup errors
    }
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <>
      <HUDHeader title="Profile" backHref="/readiness" />

      <main className="flex-1 w-full max-w-md mx-auto pt-hud pb-hud-sticky px-page-margin flex flex-col gap-gutter-lg">
        {authLoading || loading ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
            <span className="font-label text-label-sm text-on-surface-variant">
              Loading profile...
            </span>
          </div>
        ) : profile ? (
          <>
            {/* 1. Identity Card */}
            <section className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex items-center gap-gutter-md">
              <span className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container font-headline text-headline-md inline-flex items-center justify-center shrink-0">
                {getInitials(profile.display_name, user?.email)}
              </span>
              <div className="flex flex-col min-w-0">
                <h1 className="font-headline text-headline-md text-on-surface truncate">
                  {profile.display_name || user?.email?.split('@')[0] || 'Athlete'}
                </h1>
                <span className="font-body text-body-sm text-on-surface-variant truncate">
                  {user?.email}
                </span>
              </div>
            </section>

            {toast && (
              <div className="p-gutter-md rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-md">check_circle</span>
                <span>{toast}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
                {errorMsg}
              </div>
            )}

            {/* 2. Body Stats Card */}
            <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface">Body Stats</h2>
                {profile.target_weight_kg != null && (
                  <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm tabular-nums">
                    Target {profile.target_weight_kg} kg
                  </span>
                )}
              </header>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    Weight
                  </span>
                  <span className="font-mono text-mono-lg tabular-nums text-on-surface">
                    {snapWeight != null ? `${snapWeight} kg` : '--'}
                  </span>
                </div>
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    Muscle mass
                  </span>
                  <span className="font-mono text-mono-lg tabular-nums text-primary">
                    {snapSmm != null ? `${snapSmm} kg` : '--'}
                  </span>
                </div>
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    Body fat
                  </span>
                  <span className="font-mono text-mono-lg tabular-nums text-tertiary">
                    {snapPbf != null ? `${snapPbf}%` : '--'}
                  </span>
                </div>
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    Fat mass
                  </span>
                  <span className="font-mono text-mono-lg tabular-nums text-on-surface">
                    {snapFatMass != null ? `${snapFatMass} kg` : '--'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setShowProgressGraph((v) => !v)}
                  aria-expanded={showProgressGraph}
                  className="min-h-[44px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm inline-flex items-center justify-center gap-gutter-xs hover:bg-surface-container-highest transition-colors"
                >
                  <span className="material-symbols-outlined text-body-md text-primary" aria-hidden="true">
                    show_chart
                  </span>
                  <span>{showProgressGraph ? 'Hide graph' : 'Progress graph'}</span>
                </button>
                <Link
                  href="/profile/check-in"
                  className="min-h-[44px] px-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-sm inline-flex items-center justify-center gap-gutter-xs hover:opacity-90 transition-opacity"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    add_chart
                  </span>
                  <span>Log check-in</span>
                </Link>
              </div>

              {showProgressGraph && (
                <div className="pt-gutter-sm border-t border-outline-variant">
                  <BodyCompProgressChart embedded scans={scans} onDeleteScan={handleDeleteScan} />
                </div>
              )}
            </article>

            {/* 3. Training Preferences & Coach Notes */}
            <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface">Training Preferences</h2>
                {!isEditingCoaching && (
                  <button
                    type="button"
                    onClick={handleStartEditCoaching}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm text-primary font-label text-label-sm hover:bg-surface-container-high"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      edit
                    </span>
                    <span>Edit</span>
                  </button>
                )}
              </header>

              {!isEditingCoaching ? (
                <>
                  <div className="grid grid-cols-3 gap-gutter-sm">
                    <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-variant">Goal</span>
                      <span className="font-title text-title-md text-primary truncate">
                        {GOAL_LABELS[profile.training_goal || 'hypertrophy'] ||
                          formatTitle(profile.training_goal, 'Muscle')}
                      </span>
                    </div>
                    <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-variant">Level</span>
                      <span className="font-title text-title-md text-on-surface truncate">
                        {formatTitle(profile.experience_level, 'Intermediate')}
                      </span>
                    </div>
                    <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Schedule
                      </span>
                      <span className="font-title text-title-md tabular-nums text-on-surface">
                        {profile.weekly_days ?? 4} days/wk
                      </span>
                    </div>
                  </div>

                  <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase">
                      Persistent notes for coach
                    </span>
                    <p className="font-body text-body-sm text-on-surface text-pretty whitespace-pre-line">
                      {profile.extra_notes?.trim()
                        ? profile.extra_notes
                        : 'No persistent coaching notes or joint constraints added yet.'}
                    </p>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveCoachingSettings} className="flex flex-col gap-gutter-md">
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <div className="col-span-2 flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Display name
                      </label>
                      <input
                        type="text"
                        value={coachingDraft.display_name || ''}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, display_name: e.target.value })
                        }
                        className="min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Height (cm)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={coachingDraft.height_cm ?? ''}
                        onChange={(e) =>
                          setCoachingDraft({
                            ...coachingDraft,
                            height_cm: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="181"
                        className="min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">Age</label>
                      <input
                        type="number"
                        value={coachingDraft.age ?? ''}
                        onChange={(e) =>
                          setCoachingDraft({
                            ...coachingDraft,
                            age: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="23"
                        className="min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="col-span-2 flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">Sex</label>
                      <select
                        value={coachingDraft.sex || ''}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, sex: e.target.value })
                        }
                        className="min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      >
                        <option value="">Prefer not to specify</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">Goal</label>
                      <select
                        value={coachingDraft.training_goal || 'hypertrophy'}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, training_goal: e.target.value })
                        }
                        className="min-h-[42px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      >
                        <option value="hypertrophy">Build muscle</option>
                        <option value="lean_bulk">Lean bulk</option>
                        <option value="fat_loss">Lose fat</option>
                        <option value="strength">Get stronger</option>
                        <option value="consistency">Stay consistent</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Level
                      </label>
                      <select
                        value={coachingDraft.experience_level || 'intermediate'}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, experience_level: e.target.value })
                        }
                        className="min-h-[42px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Days / week
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={coachingDraft.weekly_days ?? 4}
                        onChange={(e) =>
                          setCoachingDraft({
                            ...coachingDraft,
                            weekly_days: Number(e.target.value) || 4,
                          })
                        }
                        className="min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Persistent notes for coach
                    </label>
                    <textarea
                      rows={3}
                      value={coachingDraft.extra_notes || ''}
                      onChange={(e) =>
                        setCoachingDraft({ ...coachingDraft, extra_notes: e.target.value })
                      }
                      placeholder="e.g., Right shoulder gets tight on overhead barbell presses—prefer machine or cable alternatives."
                      className="w-full p-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary resize-none"
                    />
                  </div>

                  <div className="flex gap-gutter-sm">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-h-[44px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-title-md">save</span>
                      <span>{saving ? 'Saving...' : 'Save changes'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setIsEditingCoaching(false)}
                      className="min-h-[44px] px-gutter-lg rounded-md bg-surface-container-high border border-outline-variant font-label text-label-lg text-on-surface-variant disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </article>

            {/* 4. Coach Memory directly below Training Preferences */}
            <CoachMemoryCard
              memory={profile.coach_memory}
              isUpdating={isClearingMemory}
              onClear={async (kind, key = '') => {
                setIsClearingMemory(true);
                setErrorMsg(null);
                try {
                  const res = await api.clearCoachMemory(kind, key);
                  setProfile((prev) =>
                    prev ? { ...prev, coach_memory: res.coach_memory } : prev
                  );
                  showToast(kind === 'all' ? 'Coach memory cleared.' : 'Removed from coach memory.');
                } catch (err) {
                  setErrorMsg(
                    err instanceof Error ? err.message : 'Failed to update coach memory.'
                  );
                } finally {
                  setIsClearingMemory(false);
                }
              }}
            />

            {/* 5. Collapsible Advanced Settings (Advanced Body Stats + Gemini Key Vault + Reviewer Portal) */}
            <section className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <button
                type="button"
                aria-expanded={showAdvancedSettings}
                onClick={() => setShowAdvancedSettings((v) => !v)}
                className="w-full flex items-center justify-between gap-gutter-sm text-left"
              >
                <span className="font-label text-label-lg text-on-surface-variant">
                  Advanced settings
                </span>
                <span className="material-symbols-outlined text-title-md text-on-surface-variant">
                  {showAdvancedSettings ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {showAdvancedSettings && (
                <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-md">
                  {/* Advanced Body Stats */}
                  <div className="rounded-md bg-surface-container border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-primary uppercase">
                      Advanced body stats
                    </span>
                    {hasClinicalMetrics || hasSegValues || profile.height_cm || profile.age ? (
                      <div className="flex flex-col gap-gutter-sm">
                        <div className="grid grid-cols-2 gap-gutter-xs font-body text-body-sm">
                          {profile.height_cm != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Height</span>
                              <span className="font-mono text-on-surface">{profile.height_cm} cm</span>
                            </div>
                          )}
                          {profile.age != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Age</span>
                              <span className="font-mono text-on-surface">{profile.age}</span>
                            </div>
                          )}
                          {profile.bmi != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">BMI</span>
                              <span className="font-mono text-on-surface">{profile.bmi}</span>
                            </div>
                          )}
                          {profile.bmr_kcal != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Daily burn</span>
                              <span className="font-mono text-on-surface">{profile.bmr_kcal} kcal</span>
                            </div>
                          )}
                          {profile.waist_hip_ratio != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Waist-hip</span>
                              <span className="font-mono text-on-surface">{profile.waist_hip_ratio}</span>
                            </div>
                          )}
                          {profile.ecw_ratio != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Water balance</span>
                              <span className="font-mono text-on-surface">{profile.ecw_ratio}</span>
                            </div>
                          )}
                          {profile.fat_control_kg != null && (
                            <div className="p-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant flex justify-between">
                              <span className="text-on-surface-variant">Fat goal</span>
                              <span className="font-mono text-tertiary">
                                {profile.fat_control_kg > 0 ? '+' : ''}
                                {profile.fat_control_kg} kg
                              </span>
                            </div>
                          )}
                        </div>

                        {hasSegValues && seg && (
                          <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-outline-variant">
                            <span className="font-label text-label-sm text-on-surface-variant">
                              Muscle by body area (kg)
                            </span>
                            <div className="grid grid-cols-5 gap-gutter-xs font-mono text-[11px]">
                              {[
                                ['L Arm', seg.left_arm],
                                ['R Arm', seg.right_arm],
                                ['Trunk', seg.trunk],
                                ['L Leg', seg.left_leg],
                                ['R Leg', seg.right_leg],
                              ].map(([lbl, val]) => (
                                <div
                                  key={String(lbl)}
                                  className="p-gutter-xs rounded-sm bg-surface-container-low border border-outline-variant text-center"
                                >
                                  <div className="text-on-surface-variant text-[10px]">{lbl}</div>
                                  <div className="text-on-surface font-semibold mt-0.5">
                                    {val != null ? val : '--'}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Detailed body scan metrics will appear here once logged on a check-in.
                      </p>
                    )}
                  </div>

                  {/* Gemini Key Vault */}
                  <GeminiKeyVaultCard
                    embedded
                    hasKey={Boolean(profile.has_gemini_key)}
                    last4={profile.gemini_key_last4}
                    onStatusChange={(hasKey, last4) =>
                      setProfile((prev) =>
                        prev ? { ...prev, has_gemini_key: hasKey, gemini_key_last4: last4 } : prev
                      )
                    }
                  />

                  {/* Reviewer Portal (strictly role === 'reviewer') */}
                  {profile.role === 'reviewer' && (
                    <Link
                      href="/admin/verify"
                      className="flex items-center justify-between p-gutter-md rounded-md bg-surface-container border border-primary/50 hover:bg-surface-container-high transition-colors"
                    >
                      <div className="flex items-center gap-gutter-sm">
                        <span className="material-symbols-outlined text-primary text-title-md">
                          verified_user
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-on-surface">
                            Reviewer Portal
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            Review AI-added &amp; flagged exercise demos
                          </span>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-primary">arrow_forward</span>
                    </Link>
                  )}
                </div>
              )}
            </section>

            {/* 6. Sign Out */}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[48px] rounded-md bg-surface-container-low border border-outline-variant text-error font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs hover:bg-error-container/25 transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                logout
              </span>
              <span>Sign out</span>
            </button>
          </>
        ) : null}
      </main>
    </>
  );
}
