'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import { compressImageToBase64 } from '@/lib/imageUtils';
import type { BodyCompDraft } from '@/types/workout';

const GOAL_OPTIONS = [
  {
    id: 'hypertrophy',
    title: 'Build muscle',
    subtitle: 'Balanced hypertrophy & steady progression',
    icon: 'fitness_center',
  },
  {
    id: 'strength',
    title: 'Get stronger',
    subtitle: 'Heavier compound lifts & lower reps',
    icon: 'bolt',
  },
  {
    id: 'fat_loss',
    title: 'Lose fat & tone',
    subtitle: 'Keep muscle while staying active',
    icon: 'local_fire_department',
  },
  {
    id: 'consistency',
    title: 'Stay consistent',
    subtitle: 'Simple, approachable routines',
    icon: 'favorite',
  },
] as const;

const GYM_OPTIONS = [
  {
    id: 'commercial',
    title: 'Commercial gym',
    subtitle: 'Full machines, cables, barbells & dumbbells',
    icon: 'apartment',
  },
  {
    id: 'home',
    title: 'Home / Garage',
    subtitle: 'Dumbbells, adjustable bench & basic rack',
    icon: 'home',
  },
  {
    id: 'hotel',
    title: 'Hotel / Travel',
    subtitle: 'Dumbbells & adjustable bench basics',
    icon: 'luggage',
  },
] as const;

const DAYS_OPTIONS = [
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5+' },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { user, authLoading } = useSupabaseAuth(true);

  const [step, setStep] = useState<number>(1);
  const [stepDir, setStepDir] = useState<'next' | 'prev'>('next');
  const [goal, setGoal] = useState<string>('hypertrophy');
  const [gymPreset, setGymPreset] = useState<'commercial' | 'home' | 'hotel'>('commercial');
  const [weeklyDays, setWeeklyDays] = useState<number>(4);
  const [extraNotes, setExtraNotes] = useState<string>('');

  const [heightCm, setHeightCm] = useState<string>('');
  const [weightKg, setWeightKg] = useState<string>('');
  const [age, setAge] = useState<string>('');
  const [sex, setSex] = useState<string>('male');
  const [scannedDraft, setScannedDraft] = useState<BodyCompDraft | null>(null);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePhotoScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsScanning(true);
    setErrorMsg(null);
    setScanMessage(null);

    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const res = await api.scanBodyCompPhoto(base64, mimeType);
      const ex = res.extracted;
      setScannedDraft(ex);

      if (ex.height_cm != null) setHeightCm(String(ex.height_cm));
      if (ex.weight_kg != null) setWeightKg(String(ex.weight_kg));
      if (ex.age != null) setAge(String(ex.age));
      if (ex.sex) setSex(ex.sex.toLowerCase());
      setScanMessage(
        `Auto-filled stats from ${ex.source || 'your scan photo'}. Review below before finishing.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not read scan photo. You can still enter stats manually.'
      );
    } finally {
      setIsScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const applySelectedEquipmentPreset = async () => {
    try {
      const eqRes = await api.getEquipment();
      const items = eqRes.equipment || [];
      if (items.length === 0) return;

      const homeTags = ['barbell', 'dumbbells', 'squat_rack', 'adjustable_bench'];
      const hotelTags = ['dumbbells', 'adjustable_bench'];

      const updated = items
        .filter((item) => item.in_user_gym !== false)
        .map((item) => {
          let isAvailable = item.is_available;
          if (gymPreset === 'commercial') {
            isAvailable = item.equipment_tag !== 'preacher_bench' && item.equipment_tag !== 'hack_squat';
          } else if (gymPreset === 'home') {
            isAvailable = homeTags.includes(item.equipment_tag);
          } else if (gymPreset === 'hotel') {
            isAvailable = hotelTags.includes(item.equipment_tag);
          }
          return { ...item, is_available: isAvailable };
        });

      await api.saveEquipmentBatch(updated);
    } catch {
      // Non-critical during onboarding; Gear defaults remain intact
    }
  };

  const handleSkip = async () => {
    setIsSaving(true);
    try {
      await api.updateProfile({ onboarding_completed: true });
    } catch {
      // Allow skip even if network hiccups
    } finally {
      setIsSaving(false);
      router.replace('/readiness');
    }
  };

  const handleFinish = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const h = heightCm.trim() ? Number(heightCm) : undefined;
      const w = weightKg.trim() ? Number(weightKg) : undefined;
      const a = age.trim() ? Math.round(Number(age)) : undefined;

      await api.updateProfile({
        training_goal: goal,
        weekly_days: weeklyDays,
        extra_notes: extraNotes.trim(),
        height_cm: Number.isFinite(h) ? h : undefined,
        weight_kg: Number.isFinite(w) ? w : undefined,
        age: Number.isFinite(a) ? a : undefined,
        sex: sex || undefined,
        onboarding_completed: true,
      });

      await applySelectedEquipmentPreset();

      if (scannedDraft || (Number.isFinite(w) && (w || 0) > 0)) {
        try {
          await api.logBodyScan({
            source: scannedDraft?.source || 'Manual',
            measured_at: scannedDraft?.measured_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
            weight_kg: Number.isFinite(w) ? w : scannedDraft?.weight_kg ?? undefined,
            smm_kg: scannedDraft?.smm_kg ?? undefined,
            fat_mass_kg: scannedDraft?.fat_mass_kg ?? undefined,
            body_fat_pct: scannedDraft?.body_fat_pct ?? undefined,
            bmi: scannedDraft?.bmi ?? undefined,
            bmr_kcal: scannedDraft?.bmr_kcal ?? undefined,
            waist_hip_ratio: scannedDraft?.waist_hip_ratio ?? undefined,
            ecw_ratio: scannedDraft?.ecw_ratio ?? undefined,
            target_weight_kg: scannedDraft?.target_weight_kg ?? undefined,
            fat_control_kg: scannedDraft?.fat_control_kg ?? undefined,
            segmental_muscle_kg: scannedDraft?.segmental_muscle_kg ?? undefined,
            notes: scannedDraft?.notes || 'Initial onboarding check-in',
          });
        } catch {
          // Non-critical initial scan log
        }
      }

      router.replace('/readiness');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save setup. Please retry.');
    } finally {
      setIsSaving(false);
    }
  };

  if (authLoading || !user) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-md mx-auto px-page-margin pt-gutter-lg pb-gutter-xl flex flex-col justify-between gap-gutter-lg">
      {/* Step Header & Progress */}
      <header className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              setStepDir('prev');
              setStep((s) => Math.max(1, s - 1));
            }}
            className={`min-h-[36px] px-gutter-md rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm inline-flex items-center gap-gutter-xs ${
              step === 1 ? 'invisible' : ''
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back</span>
          </button>

          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            Step {step} of 4
          </span>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSkip}
            className="min-h-[36px] px-gutter-md rounded-full text-on-surface-variant font-label text-label-sm hover:text-on-surface disabled:opacity-50"
          >
            Skip
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-primary-container transition-all duration-surface-enter ease-surface-enter"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>
      </header>

      {/* Main Step Content */}
      <main className="flex-1 flex flex-col justify-center gap-gutter-lg overflow-x-clip">
        {errorMsg && (
          <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
            {errorMsg}
          </div>
        )}

        <div
          key={step}
          className={`flex flex-col gap-gutter-lg ${
            stepDir === 'next' ? 'anim-step-next' : 'anim-step-prev'
          }`}
        >
        {step === 1 && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
                What&apos;s your main goal?
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                We&apos;ll tailor your rep ranges and exercise picks around this. You can change it anytime.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-sm" role="group" aria-label="Training goal">
              {GOAL_OPTIONS.map((opt) => {
                const active = goal === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGoal(opt.id)}
                    className={`w-full p-gutter-lg rounded-lg border text-left flex items-center justify-between gap-gutter-md transition-colors duration-state-change ${
                      active
                        ? 'bg-secondary-container border-primary'
                        : 'bg-surface-container border-outline-variant hover:bg-surface-container-high/50'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md">
                      <span
                        className={`w-10 h-10 rounded-md inline-flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-surface-container text-primary'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {opt.icon}
                        </span>
                      </span>
                      <div className="flex flex-col">
                        <span
                          className={`font-title text-title-md ${
                            active ? 'text-on-secondary-container' : 'text-on-surface'
                          }`}
                        >
                          {opt.title}
                        </span>
                        <span
                          className={`font-body text-body-sm ${
                            active ? 'text-on-secondary-container' : 'text-on-surface-variant'
                          }`}
                        >
                          {opt.subtitle}
                        </span>
                      </div>
                    </div>
                    {active && (
                      <span className="material-symbols-outlined text-title-md text-primary shrink-0">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
                Where do you train?
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Pick a starting setup—you can toggle individual machines anytime in Gear.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-sm" role="group" aria-label="Gym setup">
              {GYM_OPTIONS.map((opt) => {
                const active = gymPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGymPreset(opt.id)}
                    className={`w-full p-gutter-lg rounded-lg border text-left flex items-center justify-between gap-gutter-md transition-colors duration-state-change ${
                      active
                        ? 'bg-secondary-container border-primary'
                        : 'bg-surface-container border-outline-variant hover:bg-surface-container-high/50'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md">
                      <span
                        className={`w-10 h-10 rounded-md inline-flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-surface-container text-primary'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {opt.icon}
                        </span>
                      </span>
                      <div className="flex flex-col">
                        <span
                          className={`font-title text-title-md ${
                            active ? 'text-on-secondary-container' : 'text-on-surface'
                          }`}
                        >
                          {opt.title}
                        </span>
                        <span
                          className={`font-body text-body-sm ${
                            active ? 'text-on-secondary-container' : 'text-on-surface-variant'
                          }`}
                        >
                          {opt.subtitle}
                        </span>
                      </div>
                    </div>
                    {active && (
                      <span className="material-symbols-outlined text-title-md text-primary shrink-0">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
                How many days a week?
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                We&apos;ll build a realistic weekly rhythm that fits your schedule.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-gutter-xs" role="group" aria-label="Days per week">
              {DAYS_OPTIONS.map((d) => {
                const active = weeklyDays === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setWeeklyDays(d.value)}
                    className={`min-h-[56px] rounded-md border font-mono text-mono-md tabular-nums transition-colors duration-state-change ${
                      active
                        ? 'bg-secondary-container border-primary text-on-secondary-container'
                        : 'bg-surface-container border-outline-variant text-on-surface hover:bg-surface-container-high/50'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
              <label htmlFor="onb-extra-notes" className="font-title text-title-md text-on-surface">
                Persistent notes for your coach (optional)
              </label>
              <p className="font-body text-body-sm text-on-surface-variant">
                Share injuries, preferences, or muscle priorities so Smart Coach remembers them for every workout.
              </p>
              <textarea
                id="onb-extra-notes"
                rows={4}
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="e.g., Right shoulder clicks on overhead barbell press—prefer cable or machine angles. Focus on upper chest and lats."
                className="w-full p-gutter-md rounded-md bg-surface-container border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-sm focus:border-primary focus:outline-none resize-none"
              />
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
                Your body stats
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Enter a few basics or upload a body scan printout photo to auto-fill.
              </p>
            </div>

            {/* Photo Scan Card */}
            <div className="rounded-lg bg-surface-container border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0">
                <span className="w-10 h-10 rounded-md bg-surface-container-high text-tertiary inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    document_scanner
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-md text-on-surface">Have a body scan?</span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Auto-fill from a printout photo
                  </span>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoScan}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanning}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm inline-flex items-center gap-gutter-xs shrink-0 hover:bg-surface-container-highest disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-body-md text-tertiary" aria-hidden="true">
                  {isScanning ? 'progress_activity' : 'photo_camera'}
                </span>
                <span>{isScanning ? 'Reading...' : 'Upload'}</span>
              </button>
            </div>

            {scanMessage && (
              <div className="p-gutter-md rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary">
                {scanMessage}
              </div>
            )}

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="onb-height" className="font-label text-label-sm text-on-surface-variant">
                  Height (cm)
                </label>
                <input
                  id="onb-height"
                  type="number"
                  step="0.5"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="181"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="onb-weight" className="font-label text-label-sm text-on-surface-variant">
                  Weight (kg)
                </label>
                <input
                  id="onb-weight"
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="85.0"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="onb-age" className="font-label text-label-sm text-on-surface-variant">
                  Age
                </label>
                <input
                  id="onb-age"
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="23"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="onb-sex" className="font-label text-label-sm text-on-surface-variant">
                  Sex
                </label>
                <select
                  id="onb-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="">Prefer not to say</option>
                </select>
              </div>
            </div>
          </section>
        )}
        </div>
      </main>

      <footer>
        {step < 4 ? (
          <button
            type="button"
            onClick={() => {
              setStepDir('next');
              setStep((s) => Math.min(4, s + 1));
            }}
            className="w-full min-h-[48px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-all duration-state-change hover:opacity-90 active:scale-[0.98]"
          >
            <span>Continue</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSaving || isScanning}
            onClick={handleFinish}
            className="w-full min-h-[48px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <span className="w-4 h-4 border-2 border-on-primary-container border-t-transparent rounded-full animate-spin" />
                <span>Saving setup...</span>
              </>
            ) : (
              <>
                <span>Build my first workout</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </>
            )}
          </button>
        )}
      </footer>
    </div>
  );
}
