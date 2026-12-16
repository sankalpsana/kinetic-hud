'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

interface GeminiKeyVaultCardProps {
  hasKey: boolean;
  last4?: string | null;
  embedded?: boolean;
  onStatusChange: (hasKey: boolean, last4: string | null) => void;
}

export default function GeminiKeyVaultCard({
  hasKey,
  last4,
  embedded = false,
  onStatusChange,
}: GeminiKeyVaultCardProps) {
  const [isOpen, setIsOpen] = useState(embedded);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async () => {
    const clean = apiKeyInput.trim();
    if (clean.length < 10) {
      setErrorMsg('Please paste a valid Gemini API key.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.saveGeminiKey(clean);
      onStatusChange(res.has_gemini_key, res.gemini_key_last4);
      setApiKeyInput('');
      setShowInput(false);
      setStatusMsg(`Personal Gemini key saved securely (••••${res.gemini_key_last4}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save Gemini API key.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await api.deleteGeminiKey();
      onStatusChange(false, null);
      setShowInput(false);
      setStatusMsg('Personal Gemini key removed. Using app default key again.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove Gemini API key.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="rounded-md bg-surface-container border border-outline-variant overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full p-gutter-md flex items-center justify-between gap-gutter-sm text-left hover:bg-surface-container-high/50 transition-colors"
      >
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-tertiary text-title-md">vpn_key</span>
          <span className="font-title text-title-md text-on-surface">AI Coach Key</span>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <span
            className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
              hasKey
                ? 'bg-secondary-container text-primary'
                : 'bg-surface-container-high text-tertiary'
            }`}
          >
            {hasKey ? `Active ••••${last4 || '****'}` : 'App default'}
          </span>
          <span
            className={`material-symbols-outlined text-title-md text-on-surface-variant transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="px-gutter-md pb-gutter-md pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-sm">
          <p className="font-body text-body-sm text-on-surface-variant">
            {hasKey
              ? 'Your personal Google Gemini API key is encrypted and powers workout coaching and body scan photos.'
              : 'Optional: Use your own Google Gemini API key, or keep using the app default.'}
          </p>

          {statusMsg && (
            <div className="p-gutter-sm rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-gutter-sm rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
              {errorMsg}
            </div>
          )}

          {!showInput ? (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setShowInput(true);
                  setErrorMsg(null);
                }}
                className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-high hover:bg-surface-container-highest text-label-sm font-label text-on-surface border border-outline-variant inline-flex items-center gap-gutter-xs"
              >
                <span className="material-symbols-outlined text-body-md text-primary">key</span>
                <span>{hasKey ? 'Change key' : 'Add personal key'}</span>
              </button>

              {hasKey && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-high hover:bg-error-container/30 text-label-sm font-label text-error border border-outline-variant inline-flex items-center gap-gutter-xs disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-body-md">delete_outline</span>
                  <span>{deleting ? 'Removing...' : 'Use app default'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-sm pt-1">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste Google AI Studio key (AIza...)"
                autoComplete="off"
                className="w-full min-h-[42px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
              />
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 min-h-[40px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg disabled:opacity-50"
                >
                  {saving ? 'Checking & saving...' : 'Save key'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInput(false);
                    setApiKeyInput('');
                    setErrorMsg(null);
                  }}
                  className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant font-label text-label-sm text-on-surface-variant"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
