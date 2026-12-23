'use client';

import { useState } from 'react';
import {
  EQUIPMENT_OPTIONS,
  MUSCLE_OPTIONS,
  PATTERN_OPTIONS,
  SPLIT_OPTIONS,
} from './constants';

interface AddExerciseModalProps {
  isOpen: boolean;
  isCreating: boolean;
  onCreate: (payload: {
    canonical_name: string;
    primary_muscle: string;
    movement_pattern: string;
    equipment_tag: string;
    primary_split: string;
    split_rotation: string;
    biomechanical_cue: string;
    auto_generate_gif: boolean;
  }) => Promise<void>;
  onClose: () => void;
}

export default function AddExerciseModal({
  isOpen,
  isCreating,
  onCreate,
  onClose,
}: AddExerciseModalProps) {
  const [name, setName] = useState('');
  const [split, setSplit] = useState<string>('LEGS');
  const [rotation, setRotation] = useState<string>('A');
  const [muscle, setMuscle] = useState<string>('Quadriceps');
  const [equipment, setEquipment] = useState<string>('machine');
  const [pattern, setPattern] = useState<string>('Squat');
  const [cue, setCue] = useState<string>(
    'Control 3-second eccentric and pause briefly in the deep lengthened stretch.'
  );
  const [autoGen, setAutoGen] = useState<boolean>(true);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isCreating) return;
    await onCreate({
      canonical_name: name.trim(),
      primary_muscle: muscle,
      movement_pattern: pattern,
      equipment_tag: equipment,
      primary_split: split,
      split_rotation: rotation,
      biomechanical_cue: cue.trim(),
      auto_generate_gif: autoGen,
    });
    setName('');
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-surface-container border border-outline-variant rounded-2xl p-5 flex flex-col gap-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-headline-md text-on-surface">Add New Exercise</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] text-on-surface-variant">Exercise Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Pendulum Squat"
            className="min-h-[40px] px-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="flex flex-col gap-1 col-span-1">
            <label className="font-label text-[11px] text-on-surface-variant">Split</label>
            <select
              value={split}
              onChange={(e) => setSplit(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
            >
              {SPLIT_OPTIONS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1 col-span-1">
            <label className="font-label text-[11px] text-on-surface-variant">Rotation</label>
            <select
              value={rotation}
              onChange={(e) => setRotation(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
            >
              <option value="A">Day A</option>
              <option value="B">Day B</option>
            </select>
          </div>
          <div className="flex flex-col gap-1 col-span-1">
            <label className="font-label text-[11px] text-on-surface-variant">Muscle</label>
            <select
              value={muscle}
              onChange={(e) => setMuscle(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
            >
              {MUSCLE_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] text-on-surface-variant">Equipment</label>
            <select
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
            >
              {EQUIPMENT_OPTIONS.map((eq) => (
                <option key={eq.value} value={eq.value}>
                  {eq.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] text-on-surface-variant">Pattern</label>
            <select
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
            >
              {PATTERN_OPTIONS.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] text-on-surface-variant">Form Cue</label>
          <textarea
            rows={2}
            value={cue}
            onChange={(e) => setCue(e.target.value)}
            className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface resize-none focus:outline-none focus:border-primary"
          />
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-container-low border border-outline-variant text-[12px] text-on-surface-variant">
          <input
            type="checkbox"
            checked={autoGen}
            onChange={(e) => setAutoGen(e.target.checked)}
            className="mt-0.5 accent-primary"
          />
          <span>
            <strong className="text-on-surface">Auto-generate 3D GIF with Gemini</strong>
            <span className="block mt-0.5">
              If no Gemini key is configured, it stays under <strong>Needs 3D GIF</strong> so you can copy
              its prompts and upload 2 frames manually.
            </span>
          </span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isCreating || !name.trim()}
            className="min-h-[40px] px-4 rounded-lg bg-primary-container text-on-primary-container font-label text-label-sm disabled:opacity-50"
          >
            {isCreating ? 'Creating...' : 'Create & Review →'}
          </button>
        </div>
      </form>
    </div>
  );
}
