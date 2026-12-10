'use client';

import { useState } from 'react';
import { api } from '@/lib/api';

interface GeminiKeyVaultCardProps {
  hasKey: boolean;
  last4?: string | null;
  onStatusChange: (hasKey: boolean, last4: string | null) => void;
}

export default function GeminiKeyVaultCard({
  hasKey,
  last4,
  onStatusChange,
}: GeminiKeyVaultCardProps) {
  const [isOpen, setIsOpen] = useState(false);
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
      setStatusMsg(`Personal Gemini key verified and encrypted (••••${res.gemini_key_last4}).`);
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
      setStatusMsg('Personal Gemini key removed. Reverted to shared fallback key.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove Gemini API key.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="bg-[#181b25] rounded-xl border border-[#1F2937] overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-[#1c1f29] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[#ffb95f] text-[19px]">vpn_key</span>
          <h2 className="font-headline text-sm font-semibold text-[#dfe2ef]">Gemini Key</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-0.5 rounded-full font-metric text-[10px] font-bold uppercase border ${
              hasKey
                ? 'bg-[#003824] text-[#4edea3] border-[#4edea3]/40'
                : 'bg-[#262a34] text-[#ffb95f] border-[#ffb95f]/40'
            }`}
          >
            {hasKey ? `Active ••••${last4 || '****'}` : 'Shared Fallback'}
          </span>
          <span
            className={`material-symbols-outlined text-[18px] text-[#86948a] transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-[#1F2937] space-y-3">
          <p className="font-body text-xs text-[#bbcabf]">
            {hasKey
              ? 'Your personal Gemini key is Fernet-encrypted at rest and powers routine generation & BIA photo scans without shared rate limits.'
              : 'Optional encrypted vault (Hybrid BYOK) — uses your personal Gemini key when saved, or the shared server key otherwise.'}
          </p>

          {statusMsg && (
            <div className="p-2.5 rounded-lg bg-[#003824] border border-[#4edea3]/60 text-[11px] font-metric text-[#4edea3]">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/40 text-[11px] text-[#ffb4ab]">
              {errorMsg}
            </div>
          )}

          {!showInput ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowInput(true);
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#31353f] text-xs font-headline font-semibold text-[#dfe2ef] border border-[#353943] flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[15px] text-[#4edea3]">key</span>
                <span>{hasKey ? 'Rotate Key' : 'Add Personal Key'}</span>
              </button>

              {hasKey && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-3 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#3d1f24] text-xs font-metric text-[#ffb4ab] border border-[#353943] flex items-center gap-1 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]">delete</span>
                  <span>{deleting ? 'Removing...' : 'Revert to Shared Key'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste Google AI Studio key (AIza...)"
                autoComplete="off"
                className="w-full h-10 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs font-metric text-[#dfe2ef] placeholder-[#656f7d] focus:outline-none focus:border-[#4edea3]"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 h-9 rounded-lg bg-[#4edea3] hover:bg-[#10b981] text-[#002919] font-headline text-xs font-bold uppercase tracking-wide disabled:opacity-50"
                >
                  {saving ? 'Verifying & Encrypting...' : 'Verify & Encrypt Key'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInput(false);
                    setApiKeyInput('');
                    setErrorMsg(null);
                  }}
                  className="px-3 h-9 rounded-lg bg-[#262a34] text-xs font-metric text-[#bbcabf]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
