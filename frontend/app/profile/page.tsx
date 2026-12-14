'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import GeminiKeyVaultCard from '@/components/profile/GeminiKeyVaultCard';
import CoachMemoryCard from '@/components/profile/CoachMemoryCard';
import BodyCompProgressChart from '@/components/profile/BodyCompProgressChart';
import BodyCompCheckInSection from '@/components/profile/BodyCompCheckInSection';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { BodyCompDraft, BodyScan, UserProfile } from '@/types/workout';

function formatDelta(current?: number | null, prev?: number | null, unit = ''): string | null {
  if (current == null || prev == null) return null;
  const diff = Number((current - prev).toFixed(1));
  if (diff === 0) return `0${unit}`;
  return `${diff > 0 ? '+' : ''}${diff}${unit}`;
}

const GOAL_LABELS: Record<string, string> = {
  hypertrophy: 'Hypertrophy',
  lean_bulk: 'Lean Bulk',
  fat_loss: 'Fat Loss (Cut)',
  strength: 'Strength + Size',
};

function formatTitle(value?: string | null, fallback = '--'): string {
  if (!value) return fallback;
  return value.charAt(0).toUpperCase() + value.slice(1);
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
  const [showSegmental, setShowSegmental] = useState(false);
  const [showProgressGraph, setShowProgressGraph] = useState(false);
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

  // Sort chronological descending for snapshot + previous-scan deltas
  const scansDesc = useMemo(
    () =>
      [...scans].sort(
        (a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime()
      ),
    [scans]
  );

  const latestScan = scansDesc[0] || null;
  const prevScan = scansDesc[1] || null;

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
        profile.ecw_ratio != null)
  );
  const providerLabel = profile?.scan_provider || latestScan?.source || null;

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
      showToast('Coaching settings & profile notes saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save coaching settings');
    } finally {
      setSaving(false);
    }
  };

  const handleScanLogged = async (
    newScan: BodyScan,
    updatedProfile: UserProfile | null,
    draftHints?: BodyCompDraft
  ) => {
    setScans((prev) => [newScan, ...prev.filter((s) => s.id !== newScan.id)]);
    if (updatedProfile) {
      setProfile(updatedProfile);
    }
    // If scan photo also detected height/age/sex and profile lacks them, persist cleanly
    if (profile && draftHints) {
      const staticPatch: Partial<UserProfile> = {};
      if (!profile.height_cm && draftHints.height_cm) staticPatch.height_cm = draftHints.height_cm;
      if (!profile.age && draftHints.age) staticPatch.age = draftHints.age;
      if (!profile.sex && draftHints.sex) staticPatch.sex = draftHints.sex;
      if (Object.keys(staticPatch).length > 0) {
        try {
          const synced = await api.updateProfile(staticPatch);
          setProfile(synced);
        } catch {
          // Non-critical
        }
      }
    }
    showToast(`Logged ${newScan.source || 'check-in'} and synced latest snapshot.`);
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
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete scan entry.');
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
            <span className="font-metric text-xs text-[#86948a] uppercase">Loading Profile...</span>
          </div>
        ) : profile ? (
          <div className="flex flex-col space-y-4">
            {/* 1. Account Summary */}
            <section className="bg-[#1c1f29] rounded-xl p-4 border border-[#1F2937] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="font-metric text-[10px] text-[#4edea3] uppercase tracking-wider font-bold block">
                  {profile.role.toUpperCase()} ACCOUNT
                </span>
                <h1 className="font-headline text-xl font-bold text-[#dfe2ef] truncate">
                  {profile.display_name || user?.email}
                </h1>
                <p className="font-metric text-[11px] text-[#86948a] truncate">{user?.email}</p>
              </div>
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

            {/* 2. Latest Body Composition Snapshot + Collapsible Clinical Metrics & Progress Graph */}
            <section className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#4edea3] text-[19px]">monitoring</span>
                  <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
                    Latest Body Composition
                  </h2>
                </div>
                {providerLabel && (
                  <span className="px-2 py-0.5 rounded bg-[#262a34] font-metric text-[10px] text-[#4edea3] uppercase border border-[#3c4a42]/50">
                    {providerLabel}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Weight',
                    val: snapWeight != null ? `${snapWeight}` : '--',
                    unit: 'kg',
                    delta: formatDelta(latestScan?.weight_kg, prevScan?.weight_kg, 'kg'),
                    accent: 'text-[#93c5fd]',
                  },
                  {
                    label: 'Muscle Mass',
                    val: snapSmm != null ? `${snapSmm}` : '--',
                    unit: 'kg',
                    delta: formatDelta(latestScan?.smm_kg, prevScan?.smm_kg, 'kg'),
                    accent: 'text-[#4edea3]',
                  },
                  {
                    label: 'Fat Mass',
                    val: snapFatMass != null ? `${snapFatMass}` : '--',
                    unit: 'kg',
                    delta: formatDelta(latestScan?.fat_mass_kg, prevScan?.fat_mass_kg, 'kg'),
                    accent: 'text-[#ffb95f]',
                  },
                  {
                    label: 'Body Fat',
                    val: snapPbf != null ? `${snapPbf}` : '--',
                    unit: '%',
                    delta: formatDelta(latestScan?.body_fat_pct, prevScan?.body_fat_pct, '%'),
                    accent: 'text-[#ff7a73]',
                  },
                ].map((tile) => (
                  <div
                    key={tile.label}
                    className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] flex flex-col justify-between"
                  >
                    <span className="font-metric text-[9px] text-[#86948a] uppercase">
                      {tile.label}
                    </span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className={`font-metric text-lg font-bold ${tile.accent}`}>
                        {tile.val}
                      </span>
                      <span className="font-metric text-[10px] text-[#86948a]">{tile.unit}</span>
                    </div>
                    {tile.delta && (
                      <span className="font-metric text-[10px] text-[#bbcabf] mt-0.5">
                        {tile.delta} vs prev
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {(profile.target_weight_kg != null || profile.fat_control_kg != null) && (
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-metric text-[#bbcabf]">
                  {profile.target_weight_kg != null && (
                    <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34] text-[#4edea3]">
                      Target {profile.target_weight_kg}kg
                    </span>
                  )}
                  {profile.fat_control_kg != null && (
                    <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34] text-[#ffb95f]">
                      Fat Target {profile.fat_control_kg > 0 ? '+' : ''}
                      {profile.fat_control_kg}kg
                    </span>
                  )}
                </div>
              )}

              {(hasClinicalMetrics || hasSegValues) && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSegmental((v) => !v)}
                    aria-expanded={showSegmental}
                    className="text-[11px] font-metric text-[#86948a] hover:text-[#4edea3] flex items-center gap-1"
                  >
                    <span
                      className={`material-symbols-outlined text-[15px] transition-transform ${
                        showSegmental ? 'rotate-180' : ''
                      }`}
                    >
                      expand_more
                    </span>
                    <span>More Body Scan Details</span>
                  </button>
                  {showSegmental && (
                    <div className="space-y-2 mt-2">
                      {hasClinicalMetrics && (
                        <div className="flex flex-wrap gap-2 text-[11px] font-metric text-[#bbcabf]">
                          {profile.bmi != null && (
                            <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34]">
                              BMI {profile.bmi}
                            </span>
                          )}
                          {profile.bmr_kcal != null && (
                            <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34]">
                              Daily Burn {profile.bmr_kcal} kcal
                            </span>
                          )}
                          {profile.waist_hip_ratio != null && (
                            <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34]">
                              Waist-Hip Ratio {profile.waist_hip_ratio}
                            </span>
                          )}
                          {profile.ecw_ratio != null && (
                            <span className="px-2 py-1 rounded bg-[#1c1f29] border border-[#262a34]">
                              Water Balance {profile.ecw_ratio}
                            </span>
                          )}
                        </div>
                      )}
                      {hasSegValues && seg && (
                        <div className="grid grid-cols-5 gap-1.5 font-metric text-[10px]">
                          {[
                            ['L Arm', seg.left_arm],
                            ['R Arm', seg.right_arm],
                            ['Trunk', seg.trunk],
                            ['L Leg', seg.left_leg],
                            ['R Leg', seg.right_leg],
                          ].map(([lbl, val]) => (
                            <div
                              key={String(lbl)}
                              className="p-2 rounded bg-[#0f131c] border border-[#262a34] text-center"
                            >
                              <div className="text-[#86948a] uppercase">{lbl}</div>
                              <div className="text-[#dfe2ef] font-bold mt-0.5">
                                {val != null ? `${val}kg` : '--'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Embedded Progress Graph Drawer */}
              <div className="pt-2 border-t border-[#1F2937]">
                <button
                  type="button"
                  onClick={() => setShowProgressGraph((v) => !v)}
                  aria-expanded={showProgressGraph}
                  className="w-full py-2 px-3 rounded-lg bg-[#0f131c] hover:bg-[#1c1f29] border border-[#262a34] hover:border-[#4edea3] flex items-center justify-between gap-2 text-left transition-all"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[#4edea3] text-[17px] shrink-0">
                      show_chart
                    </span>
                    <span className="font-headline text-xs font-semibold text-[#dfe2ef] shrink-0">
                      {showProgressGraph ? 'Hide Progress Graph' : 'View Progress Graph'}
                    </span>
                    <span className="font-metric text-[10px] text-[#86948a] uppercase truncate">
                      • {scans.length} check-in{scans.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <span
                    className={`material-symbols-outlined text-[18px] text-[#4edea3] shrink-0 transition-transform ${
                      showProgressGraph ? 'rotate-180' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>

                {showProgressGraph && (
                  <div className="pt-3">
                    <BodyCompProgressChart embedded scans={scans} onDeleteScan={handleDeleteScan} />
                  </div>
                )}
              </div>
            </section>

            {/* 3. Update Stats / Log Check-In (Collapsed by Default) */}
            <BodyCompCheckInSection onScanLogged={handleScanLogged} />

            {/* 4. Coaching Profile & Constraints (Read-Only Info Panel by default; Edit Mode on click) */}
            <section className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[#ffb95f] text-[18px] shrink-0">
                    psychology
                  </span>
                  <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
                    Coaching Profile &amp; Constraints
                  </h2>
                </div>
                {!isEditingCoaching && (
                  <button
                    type="button"
                    onClick={handleStartEditCoaching}
                    className="px-3 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#31353f] border border-[#353943] text-xs font-medium text-[#dfe2ef] flex items-center gap-1.5 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[#4edea3] text-[15px]">edit</span>
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {!isEditingCoaching ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Height</div>
                      <div className="text-sm font-metric font-semibold text-[#dfe2ef]">
                        {profile.height_cm != null ? `${profile.height_cm} cm` : '--'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Age</div>
                      <div className="text-sm font-metric font-semibold text-[#dfe2ef]">
                        {profile.age != null ? profile.age : '--'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Sex</div>
                      <div className="text-sm font-body font-semibold text-[#dfe2ef]">
                        {formatTitle(profile.sex)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Goal</div>
                      <div className="text-xs font-semibold text-[#4edea3]">
                        {GOAL_LABELS[profile.training_goal || 'hypertrophy'] ||
                          formatTitle(profile.training_goal, 'Hypertrophy')}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Level</div>
                      <div className="text-xs font-semibold text-[#dfe2ef]">
                        {formatTitle(profile.experience_level, 'Intermediate')}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-0.5">
                      <div className="font-metric text-[10px] text-[#86948a] uppercase">Days / Wk</div>
                      <div className="text-xs font-metric font-semibold text-[#ffb95f]">
                        {profile.weekly_days ?? 4}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#0f131c] border border-[#262a34] space-y-1">
                    <div className="font-metric text-[10px] text-[#86948a] uppercase">
                      Persistent Extra Notes for Gemini Coach
                    </div>
                    <p className="text-xs font-body text-[#bbcabf] whitespace-pre-line">
                      {profile.extra_notes?.trim()
                        ? profile.extra_notes
                        : 'No custom coaching notes added yet.'}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveCoachingSettings} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2 flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
                        Display Name
                      </label>
                      <input
                        type="text"
                        value={coachingDraft.display_name || ''}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, display_name: e.target.value })
                        }
                        className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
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
                        className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">Age</label>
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
                        className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      />
                    </div>

                    <div className="col-span-2 flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">Sex</label>
                      <select
                        value={coachingDraft.sex || ''}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, sex: e.target.value })
                        }
                        className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      >
                        <option value="">Prefer not to specify</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">Goal</label>
                      <select
                        value={coachingDraft.training_goal || 'hypertrophy'}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, training_goal: e.target.value })
                        }
                        className="h-10 px-2.5 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      >
                        <option value="hypertrophy">Hypertrophy</option>
                        <option value="lean_bulk">Lean Bulk</option>
                        <option value="fat_loss">Fat Loss (Cut)</option>
                        <option value="strength">Strength + Size</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
                        Experience
                      </label>
                      <select
                        value={coachingDraft.experience_level || 'intermediate'}
                        onChange={(e) =>
                          setCoachingDraft({ ...coachingDraft, experience_level: e.target.value })
                        }
                        className="h-10 px-2.5 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
                        Days / Week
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
                      value={coachingDraft.extra_notes || ''}
                      onChange={(e) =>
                        setCoachingDraft({ ...coachingDraft, extra_notes: e.target.value })
                      }
                      placeholder="e.g., Mild left shoulder impingement on upright rows, prioritize upper chest and side delts, prefer cable isolations over free-weight skullcrushers."
                      className="w-full p-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm text-[#dfe2ef] placeholder-[#656f7d] focus:outline-none focus:border-[#4edea3] resize-none"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 h-11 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#002919] font-headline text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[17px]">save</span>
                      <span>{saving ? 'Saving Settings...' : 'Save Coaching Settings'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setIsEditingCoaching(false)}
                      className="px-4 h-11 rounded-xl bg-[#262a34] hover:bg-[#31353f] border border-[#353943] text-xs font-medium text-[#bbcabf] disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* 5. Coach Memory (Soreness Alerts, Preferred Swaps & Session Notes) */}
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

            {/* 6. Personal Gemini API Key Vault (Compact Collapsible above Sign Out) */}
            <GeminiKeyVaultCard
              hasKey={Boolean(profile.has_gemini_key)}
              last4={profile.gemini_key_last4}
              onStatusChange={(hasKey, last4) =>
                setProfile((prev) =>
                  prev ? { ...prev, has_gemini_key: hasKey, gemini_key_last4: last4 } : prev
                )
              }
            />

            {/* 7. Sign Out (Bottom of Screen) */}
            <section className="pt-1 pb-1">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full h-11 rounded-xl bg-[#262a34] hover:bg-[#3d1f24] border border-[#353943] text-xs font-metric font-bold uppercase tracking-wider text-[#ffb4ab] flex items-center justify-center gap-2 transition-all"
              >
                <span className="material-symbols-outlined text-[17px]">logout</span>
                <span>Sign Out</span>
              </button>
            </section>
          </div>
        ) : null}
      </main>
    </>
  );
}
