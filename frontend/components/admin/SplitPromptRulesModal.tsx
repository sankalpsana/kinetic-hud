'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { SplitPromptRule } from '@/types/workout';

interface SplitPromptRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
}

export default function SplitPromptRulesModal({
  isOpen,
  onClose,
  onCopy,
}: SplitPromptRulesModalProps) {
  const [rules, setRules] = useState<Record<string, SplitPromptRule> | null>(null);
  const [activeSplit, setActiveSplit] = useState<'PUSH' | 'PULL' | 'LEGS'>('PUSH');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || rules) return;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const res = await api.getSplitPromptRules();
        if (active) setRules(res.rules || {});
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load split prompt rules.');
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, rules]);

  if (!isOpen) return null;

  const currentRule = rules?.[activeSplit];

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] overflow-y-auto bg-surface-container border border-outline-variant rounded-2xl p-5 flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Split Generation Prompt Rules
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Live camera-angle and highlight rules directly from the backend prompt generator.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex gap-2 border-b border-outline-variant pb-2.5">
          {(['PUSH', 'PULL', 'LEGS'] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setActiveSplit(sp)}
              className={`min-h-[36px] px-4 rounded-lg font-label text-label-sm border transition-colors ${
                activeSplit === sp
                  ? 'bg-primary-container text-on-primary-container border-primary'
                  : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
              }`}
            >
              {sp} Split
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center font-body text-body-sm text-on-surface-variant">
            Loading prompt templates...
          </div>
        ) : error ? (
          <div className="p-3 rounded-lg bg-error-container/30 border border-error/40 text-body-sm text-error">
            {error}
          </div>
        ) : currentRule ? (
          <div className="flex flex-col gap-3.5">
            <div className="rounded-xl p-3.5 bg-surface-container-low border border-outline-variant flex flex-col gap-1 text-body-sm">
              <div className="text-on-surface">
                <strong>{currentRule.split} Rule:</strong> {currentRule.summary}
              </div>
              <div className="text-[12px] text-on-surface-variant">
                Example: <strong>{currentRule.example_name}</strong> ({currentRule.example_muscle}) →{' '}
                <code className="text-primary">{currentRule.camera_angle}</code>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-on-surface">
                    Frame 1 Prompt (START)
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(currentRule.frame_1_prompt, `${activeSplit} Frame 1 prompt`)}
                    className="min-h-[26px] px-2.5 rounded border border-outline-variant hover:border-primary text-[11px] font-label text-on-surface-variant hover:text-primary"
                  >
                    Copy
                  </button>
                </div>
                <pre className="font-mono text-[11.5px] leading-relaxed text-on-surface-variant whitespace-pre-wrap break-words">
                  {currentRule.frame_1_prompt}
                </pre>
              </div>

              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-on-surface">
                    Frame 2 Prompt (PEAK)
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(currentRule.frame_2_prompt, `${activeSplit} Frame 2 prompt`)}
                    className="min-h-[26px] px-2.5 rounded border border-outline-variant hover:border-primary text-[11px] font-label text-on-surface-variant hover:text-primary"
                  >
                    Copy
                  </button>
                </div>
                <pre className="font-mono text-[11.5px] leading-relaxed text-on-surface-variant whitespace-pre-wrap break-words">
                  {currentRule.frame_2_prompt}
                </pre>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
