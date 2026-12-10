'use client';

import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { BodyCompDraft, BodyScan, SegmentalMuscleMass, UserProfile } from '@/types/workout';

interface BodyCompCheckInSectionProps {
  onScanLogged: (scan: BodyScan, updatedProfile: UserProfile | null, draftStaticHints?: BodyCompDraft) => void;
}

function compressImageToBase64(file: File, maxDim = 1400): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve({ base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function BodyCompCheckInSection({ onScanLogged }: BodyCompCheckInSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState<boolean>(false);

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
        `Extracted metrics from ${ex.source || 'scan photo'}. Review the values below and tap "Log Check-In & Update Stats" to save.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extract scan details from photo.');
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
      setErrorMsg('Enter at least one metric (Weight, SMM, Fat Mass, or Body Fat %) before logging.');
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
      setIsOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log body-composition check-in.');
    } finally {
      setIsLogging(false);
    }
  };

  return (
    <section className="bg-[#181b25] rounded-xl border border-[#4edea3]/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#1c1f29] transition-colors"
      >
        <div className="flex items-start gap-2 min-w-0">
          <span className="material-symbols-outlined text-[#4edea3] text-[20px] shrink-0 mt-0.5">
            add_chart
          </span>
          <div className="min-w-0">
            <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
              Update Stats / Log Check-In
            </h2>
            <p className="font-body text-[11px] text-[#86948a]">
              Log manually or scan an ACCUNIQ, InBody, or DEXA printout
            </p>
          </div>
        </div>
        <span
          className={`material-symbols-outlined text-[20px] text-[#4edea3] shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        >
          expand_more
        </span>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-[#1F2937] space-y-3">
          {/* Photo Scanner Trigger */}
          <div className="p-3 rounded-xl bg-[#0f131c] border border-[#2b3548] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[#ffb95f] text-[22px]">document_scanner</span>
              <div>
                <span className="font-headline text-xs font-bold text-[#dfe2ef] block">
                  Scan Body Composition Report
                </span>
                <span className="font-body text-[11px] text-[#86948a]">
                  Upload rotated thermal slip or DEXA sheet photo (Gemini Vision)
                </span>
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
              className="px-3.5 py-2 rounded-lg bg-[#ffb95f] hover:bg-[#ee9800] text-[#1f1300] font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isScanning ? 'progress_activity' : 'photo_camera'}
              </span>
              <span>{isScanning ? 'Reading Scan...' : 'Upload Scan Photo'}</span>
            </button>
          </div>

      {scanBanner && (
        <div className="p-2.5 rounded-lg bg-[#003824] border border-[#4edea3]/60 text-[11px] font-body text-[#4edea3]">
          {scanBanner}
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs text-[#ffb4ab]">
          {errorMsg}
        </div>
      )}

      {/* Primary Check-In Fields */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">Date</label>
          <input
            type="date"
            value={measuredDate}
            onChange={(e) => setMeasuredDate(e.target.value)}
            className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">Source</label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="h-10 px-2.5 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          >
            <option value="Manual">Manual Entry</option>
            <option value="ACCUNIQ">ACCUNIQ</option>
            <option value="InBody">InBody</option>
            <option value="DEXA">DEXA</option>
            <option value="Tanita">Tanita</option>
            <option value="BIA Scan">Other BIA Scan</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">Weight (kg)</label>
          <input
            type="number"
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            placeholder="104.2"
            className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">SMM Muscle (kg)</label>
          <input
            type="number"
            step="0.1"
            value={smmKg}
            onChange={(e) => setSmmKg(e.target.value)}
            placeholder="39.8"
            className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">Fat Mass (kg)</label>
          <input
            type="number"
            step="0.1"
            value={fatMassKg}
            onChange={(e) => setFatMassKg(e.target.value)}
            placeholder="32.6"
            className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-metric text-[10px] text-[#86948a] uppercase">Body Fat %</label>
          <input
            type="number"
            step="0.1"
            value={bodyFatPct}
            onChange={(e) => setBodyFatPct(e.target.value)}
            placeholder="31.3"
            className="h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-sm font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
        </div>
      </div>

      {/* Expandable Advanced BIA / Segmental Fields */}
      <button
        type="button"
        onClick={() => setShowAdvanced((v) => !v)}
        className="text-[11px] font-metric text-[#4edea3] flex items-center gap-1 hover:underline"
      >
        <span className="material-symbols-outlined text-[16px]">
          {showAdvanced ? 'expand_less' : 'expand_more'}
        </span>
        <span>{showAdvanced ? 'Hide Advanced BIA & Segmental Metrics' : 'Show Advanced BIA & Segmental Metrics'}</span>
      </button>

      {showAdvanced && (
        <div className="p-3 rounded-xl bg-[#0f131c] border border-[#262a34] space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">BMI</label>
              <input
                type="number"
                step="0.1"
                value={bmi}
                onChange={(e) => setBmi(e.target.value)}
                placeholder="31.8"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">BMR (kcal)</label>
              <input
                type="number"
                value={bmrKcal}
                onChange={(e) => setBmrKcal(e.target.value)}
                placeholder="1918"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">WHR</label>
              <input
                type="number"
                step="0.01"
                value={whr}
                onChange={(e) => setWhr(e.target.value)}
                placeholder="0.90"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">ECW Ratio</label>
              <input
                type="number"
                step="0.001"
                value={ecwRatio}
                onChange={(e) => setEcwRatio(e.target.value)}
                placeholder="0.401"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">Target Wt (kg)</label>
              <input
                type="number"
                step="0.1"
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(e.target.value)}
                placeholder="86.8"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[9px] text-[#86948a] uppercase">Fat Control (kg)</label>
              <input
                type="number"
                step="0.1"
                value={fatControlKg}
                onChange={(e) => setFatControlKg(e.target.value)}
                placeholder="-17.4"
                className="h-9 px-2.5 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
          </div>

          <div>
            <span className="font-metric text-[9px] text-[#86948a] uppercase block mb-1.5">
              Segmental Muscle Mass (kg — tracked holistically)
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              <input
                type="number"
                step="0.01"
                value={segLeftArm}
                onChange={(e) => setSegLeftArm(e.target.value)}
                placeholder="L Arm"
                className="h-9 px-2 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
              <input
                type="number"
                step="0.01"
                value={segRightArm}
                onChange={(e) => setSegRightArm(e.target.value)}
                placeholder="R Arm"
                className="h-9 px-2 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
              <input
                type="number"
                step="0.01"
                value={segTrunk}
                onChange={(e) => setSegTrunk(e.target.value)}
                placeholder="Trunk"
                className="h-9 px-2 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
              <input
                type="number"
                step="0.01"
                value={segLeftLeg}
                onChange={(e) => setSegLeftLeg(e.target.value)}
                placeholder="L Leg"
                className="h-9 px-2 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
              <input
                type="number"
                step="0.01"
                value={segRightLeg}
                onChange={(e) => setSegRightLeg(e.target.value)}
                placeholder="R Leg"
                className="h-9 px-2 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs font-metric text-[#dfe2ef]"
              />
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note (e.g., morning fasted post-hydration)"
            className="w-full h-9 px-3 rounded-lg bg-[#181b25] border border-[#2b3548] text-xs text-[#dfe2ef] placeholder-[#656f7d]"
          />
        </div>
      )}

      <button
        type="button"
        disabled={isLogging || isScanning}
        onClick={handleLogCheckIn}
        className="w-full h-11 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[18px]">check_circle</span>
        <span>{isLogging ? 'Saving Check-In...' : 'Log Check-In & Update Stats'}</span>
      </button>
        </div>
      )}
    </section>
  );
}
