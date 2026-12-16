'use client';

import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { compressImageToBase64 } from '@/lib/imageUtils';
import type { BodyCompDraft, BodyScan, SegmentalMuscleMass, UserProfile } from '@/types/workout';

interface BodyCompCheckInSectionProps {
  standalone?: boolean;
  onScanLogged: (
    scan: BodyScan,
    updatedProfile: UserProfile | null,
    draftStaticHints?: BodyCompDraft
  ) => void;
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function BodyCompCheckInSection({
  standalone = false,
  onScanLogged,
}: BodyCompCheckInSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState<boolean>(standalone);

  const [source, setSource] = useState<string>('Manual');
  const [measuredDate, setMeasuredDate] = useState<string>(todayDateStr);
  const [weightKg, setWeightKg] = useState<string>('');
  const [smmKg, setSmmKg] = useState<string>('');
  const [fatMassKg, setFatMassKg] = useState<string>('');
  const [bodyFatPct, setBodyFatPct] = useState<string>('');

  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [bmi, setBmi] = useState<string>('');
  const [bmrKcal, setBmrKcal] = useState<string>('');
  const [whr, setWhr] = useState<string>('');
  const [ecwRatio, setEcwRatio] = useState<string>('');
  const [tbwLiters, setTbwLiters] = useState<string>('');
  const [ecwLiters, setEcwLiters] = useState<string>('');
  const [icwLiters, setIcwLiters] = useState<string>('');
  const [targetWeightKg, setTargetWeightKg] = useState<string>('');
  const [fatControlKg, setFatControlKg] = useState<string>('');
  const [muscleControlKg, setMuscleControlKg] = useState<string>('');
  const [bodyType, setBodyType] = useState<string>('');
  const [impedanceOhm, setImpedanceOhm] = useState<string>('');
  const [segLeftArm, setSegLeftArm] = useState<string>('');
  const [segRightArm, setSegRightArm] = useState<string>('');
  const [segTrunk, setSegTrunk] = useState<string>('');
  const [segLeftLeg, setSegLeftLeg] = useState<string>('');
  const [segRightLeg, setSegRightLeg] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [lastStaticHints, setLastStaticHints] = useState<BodyCompDraft | undefined>(undefined);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isLogging, setIsLogging] = useState<boolean>(false);
  const [scanBanner, setScanBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toNum = (v: string): number | undefined => {
    const clean = v.trim();
    if (!clean) return undefined;
    const n = Number(clean);
    return Number.isFinite(n) ? n : undefined;
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsScanning(true);
    setErrorMsg(null);
    setScanBanner(null);

    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const res = await api.scanBodyCompPhoto(base64, mimeType);
      const ex = res.extracted;

      setSource(ex.source || 'BIA Scan');
      if (ex.measured_at) setMeasuredDate(ex.measured_at.slice(0, 10));
      if (ex.weight_kg != null) setWeightKg(String(ex.weight_kg));
      if (ex.smm_kg != null) setSmmKg(String(ex.smm_kg));
      if (ex.fat_mass_kg != null) setFatMassKg(String(ex.fat_mass_kg));
      if (ex.body_fat_pct != null) setBodyFatPct(String(ex.body_fat_pct));
      if (ex.bmi != null) setBmi(String(ex.bmi));
      if (ex.bmr_kcal != null) setBmrKcal(String(ex.bmr_kcal));
      if (ex.waist_hip_ratio != null) setWhr(String(ex.waist_hip_ratio));
      if (ex.ecw_ratio != null) setEcwRatio(String(ex.ecw_ratio));
      if (ex.tbw_liters != null) setTbwLiters(String(ex.tbw_liters));
      if (ex.ecw_liters != null) setEcwLiters(String(ex.ecw_liters));
      if (ex.icw_liters != null) setIcwLiters(String(ex.icw_liters));
      if (ex.target_weight_kg != null) setTargetWeightKg(String(ex.target_weight_kg));
      if (ex.fat_control_kg != null) setFatControlKg(String(ex.fat_control_kg));
      if (ex.muscle_control_kg != null) setMuscleControlKg(String(ex.muscle_control_kg));
      if (ex.body_type) setBodyType(ex.body_type);
      if (ex.impedance_ohm != null) setImpedanceOhm(String(ex.impedance_ohm));

      const seg = ex.segmental_muscle_kg;
      if (seg) {
        if (seg.left_arm != null) setSegLeftArm(String(seg.left_arm));
        if (seg.right_arm != null) setSegRightArm(String(seg.right_arm));
        if (seg.trunk != null) setSegTrunk(String(seg.trunk));
        if (seg.left_leg != null) setSegLeftLeg(String(seg.left_leg));
        if (seg.right_leg != null) setSegRightLeg(String(seg.right_leg));
      }

      if (ex.notes) setNotes(ex.notes);
      setLastStaticHints(ex);
      setShowAdvanced(true);
      setScanBanner(
        `Extracted metrics from ${ex.source || 'scan photo'}. Review values below and save.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to read scan details from photo.'
      );
    } finally {
      setIsScanning(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const resetForm = () => {
    setWeightKg('');
    setSmmKg('');
    setFatMassKg('');
    setBodyFatPct('');
    setBmi('');
    setBmrKcal('');
    setWhr('');
    setEcwRatio('');
    setTbwLiters('');
    setEcwLiters('');
    setIcwLiters('');
    setTargetWeightKg('');
    setFatControlKg('');
    setMuscleControlKg('');
    setBodyType('');
    setImpedanceOhm('');
    setSegLeftArm('');
    setSegRightArm('');
    setSegTrunk('');
    setSegLeftLeg('');
    setSegRightLeg('');
    setNotes('');
    setScanBanner(null);
    setLastStaticHints(undefined);
  };

  const handleLogCheckIn = async () => {
    if (!weightKg && !smmKg && !fatMassKg && !bodyFatPct) {
      setErrorMsg(
        'Enter at least one core metric (Weight, Muscle mass, Fat mass, or Body fat %) before saving.'
      );
      return;
    }

    setIsLogging(true);
    setErrorMsg(null);

    const segmental: SegmentalMuscleMass = {};
    if (toNum(segLeftArm) !== undefined) segmental.left_arm = toNum(segLeftArm);
    if (toNum(segRightArm) !== undefined) segmental.right_arm = toNum(segRightArm);
    if (toNum(segTrunk) !== undefined) segmental.trunk = toNum(segTrunk);
    if (toNum(segLeftLeg) !== undefined) segmental.left_leg = toNum(segLeftLeg);
    if (toNum(segRightLeg) !== undefined) segmental.right_leg = toNum(segRightLeg);

    try {
      const res = await api.logBodyScan({
        source: source || 'Manual',
        measured_at: measuredDate || todayDateStr(),
        weight_kg: toNum(weightKg),
        smm_kg: toNum(smmKg),
        fat_mass_kg: toNum(fatMassKg),
        body_fat_pct: toNum(bodyFatPct),
        bmi: toNum(bmi),
        bmr_kcal: toNum(bmrKcal) ? Math.round(toNum(bmrKcal)!) : undefined,
        waist_hip_ratio: toNum(whr),
        ecw_ratio: toNum(ecwRatio),
        tbw_liters: toNum(tbwLiters),
        ecw_liters: toNum(ecwLiters),
        icw_liters: toNum(icwLiters),
        target_weight_kg: toNum(targetWeightKg),
        fat_control_kg: toNum(fatControlKg),
        muscle_control_kg: toNum(muscleControlKg),
        segmental_muscle_kg: Object.keys(segmental).length > 0 ? segmental : undefined,
        body_type: bodyType.trim() || undefined,
        impedance_ohm: toNum(impedanceOhm) ? Math.round(toNum(impedanceOhm)!) : undefined,
        notes: notes.trim(),
      });
      onScanLogged(res.scan, res.profile, lastStaticHints);
      resetForm();
      if (!standalone) {
        setIsOpen(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log body check-in.');
    } finally {
      setIsLogging(false);
    }
  };

  const formBody = (
    <div className="flex flex-col gap-gutter-lg">
      {/* Scan Upload Card */}
      <section className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <span className="w-10 h-10 rounded-md bg-surface-container-high text-tertiary inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              document_scanner
            </span>
          </span>
          <div className="flex flex-col min-w-0">
            <h1 className="font-title text-title-md text-on-surface">
              Scan body composition report
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Upload a printout photo to auto-fill numbers below
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoUpload}
          className="hidden"
        />
        <button
          type="button"
          disabled={isScanning}
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[48px] px-gutter-lg rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm hover:bg-surface-container-highest disabled:opacity-60 transition-colors"
        >
          <span className="material-symbols-outlined text-title-md text-tertiary" aria-hidden="true">
            {isScanning ? 'progress_activity' : 'photo_camera'}
          </span>
          <span>{isScanning ? 'Reading scan photo...' : 'Upload scan photo'}</span>
        </button>
      </section>

      {scanBanner && (
        <div className="p-gutter-md rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary">
          {scanBanner}
        </div>
      )}

      {errorMsg && (
        <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
          {errorMsg}
        </div>
      )}

      {/* Core Check-In Stats */}
      <section className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="grid grid-cols-2 gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="checkin-date" className="font-label text-label-sm text-on-surface-variant">
              Date
            </label>
            <input
              id="checkin-date"
              type="date"
              value={measuredDate}
              onChange={(e) => setMeasuredDate(e.target.value)}
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="checkin-source" className="font-label text-label-sm text-on-surface-variant">
              Source
            </label>
            <select
              id="checkin-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:outline-none"
            >
              <option value="Manual">Manual entry</option>
              <option value="ACCUNIQ">Accuniq scan</option>
              <option value="InBody">InBody scan</option>
              <option value="DEXA">DEXA scan</option>
              <option value="Tanita">Tanita</option>
              <option value="BIA Scan">Other BIA scan</option>
            </select>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="stat-weight" className="font-label text-label-sm text-on-surface-variant">
              Weight (kg)
            </label>
            <input
              id="stat-weight"
              type="number"
              step="0.1"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="104.2"
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="stat-muscle" className="font-label text-label-sm text-on-surface-variant">
              Muscle mass (kg)
            </label>
            <input
              id="stat-muscle"
              type="number"
              step="0.1"
              value={smmKg}
              onChange={(e) => setSmmKg(e.target.value)}
              placeholder="39.8"
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="stat-fat-mass" className="font-label text-label-sm text-on-surface-variant">
              Fat mass (kg)
            </label>
            <input
              id="stat-fat-mass"
              type="number"
              step="0.1"
              value={fatMassKg}
              onChange={(e) => setFatMassKg(e.target.value)}
              placeholder="32.6"
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="stat-bf" className="font-label text-label-sm text-on-surface-variant">
              Body fat (%)
            </label>
            <input
              id="stat-bf"
              type="number"
              step="0.1"
              value={bodyFatPct}
              onChange={(e) => setBodyFatPct(e.target.value)}
              placeholder="31.3"
              className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Expandable Detailed Body Scan Section */}
        <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-md">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full flex items-center justify-between text-left"
          >
            <span className="font-label text-label-lg text-primary">
              More body scan details
            </span>
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              {showAdvanced ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {showAdvanced && (
            <div className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-bmi" className="font-label text-label-sm text-on-surface-variant">
                    BMI
                  </label>
                  <input
                    id="stat-bmi"
                    type="number"
                    step="0.1"
                    value={bmi}
                    onChange={(e) => setBmi(e.target.value)}
                    placeholder="31.8"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-kcal" className="font-label text-label-sm text-on-surface-variant">
                    Daily burn (kcal)
                  </label>
                  <input
                    id="stat-kcal"
                    type="number"
                    value={bmrKcal}
                    onChange={(e) => setBmrKcal(e.target.value)}
                    placeholder="1918"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-whr" className="font-label text-label-sm text-on-surface-variant">
                    Waist-hip ratio
                  </label>
                  <input
                    id="stat-whr"
                    type="number"
                    step="0.01"
                    value={whr}
                    onChange={(e) => setWhr(e.target.value)}
                    placeholder="0.90"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-water" className="font-label text-label-sm text-on-surface-variant">
                    Water balance
                  </label>
                  <input
                    id="stat-water"
                    type="number"
                    step="0.001"
                    value={ecwRatio}
                    onChange={(e) => setEcwRatio(e.target.value)}
                    placeholder="0.401"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-target-wt" className="font-label text-label-sm text-on-surface-variant">
                    Target weight (kg)
                  </label>
                  <input
                    id="stat-target-wt"
                    type="number"
                    step="0.1"
                    value={targetWeightKg}
                    onChange={(e) => setTargetWeightKg(e.target.value)}
                    placeholder="86.8"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="stat-fat-target" className="font-label text-label-sm text-on-surface-variant">
                    Fat goal (kg)
                  </label>
                  <input
                    id="stat-fat-target"
                    type="number"
                    step="0.1"
                    value={fatControlKg}
                    onChange={(e) => setFatControlKg(e.target.value)}
                    placeholder="-17.4"
                    className="w-full min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Muscle by body area (kg)
                </span>
                <div className="grid grid-cols-3 gap-gutter-xs">
                  <input
                    type="number"
                    step="0.01"
                    value={segLeftArm}
                    onChange={(e) => setSegLeftArm(e.target.value)}
                    placeholder="L Arm"
                    className="w-full min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-mono text-body-sm focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={segRightArm}
                    onChange={(e) => setSegRightArm(e.target.value)}
                    placeholder="R Arm"
                    className="w-full min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-mono text-body-sm focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={segTrunk}
                    onChange={(e) => setSegTrunk(e.target.value)}
                    placeholder="Trunk"
                    className="w-full min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-mono text-body-sm focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-gutter-xs">
                  <input
                    type="number"
                    step="0.01"
                    value={segLeftLeg}
                    onChange={(e) => setSegLeftLeg(e.target.value)}
                    placeholder="L Leg"
                    className="w-full min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-mono text-body-sm focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={segRightLeg}
                    onChange={(e) => setSegRightLeg(e.target.value)}
                    placeholder="R Leg"
                    className="w-full min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-mono text-body-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g., morning, fasted)"
                className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-sm focus:border-primary focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Single Primary CTA */}
        <button
          type="button"
          disabled={isLogging || isScanning}
          onClick={handleLogCheckIn}
          className="w-full min-h-[48px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            check_circle
          </span>
          <span>{isLogging ? 'Saving check-in...' : 'Save check-in & update stats'}</span>
        </button>
      </section>
    </div>
  );

  if (standalone) {
    return formBody;
  }

  return (
    <section className="rounded-lg bg-surface-container border border-outline-variant overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full p-gutter-lg flex items-center justify-between gap-gutter-sm text-left hover:bg-surface-container-high/50 transition-colors"
      >
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-primary text-title-md shrink-0">
            add_chart
          </span>
          <span className="font-title text-title-md text-on-surface">Log check-in</span>
        </div>
        <span className="material-symbols-outlined text-title-md text-on-surface-variant">
          {isOpen ? 'expand_less' : 'expand_more'}
        </span>
      </button>
      {isOpen && <div className="p-gutter-lg pt-0 border-t border-outline-variant">{formBody}</div>}
    </section>
  );
}
