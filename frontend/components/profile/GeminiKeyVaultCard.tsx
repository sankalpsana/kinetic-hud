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
    <section className="bg-[#181b25] rounded-xl p-4 border border-[#1F2937] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#4edea3] text-[19px]">vpn_key</span>
          <div>
            <h2 className="font-headline text-[16px] font-semibold text-[#dfe2ef]">
              Personal Gemini API Key
            </h2>
            <p className="font-body text-[11px] text-[#86948a]">
              Optional encrypted vault (Hybrid BYOK) — uses your key when saved, shared key otherwise.
            </p>
          </div>
        </div>

        <span
          className={`px-2 py-0.5 rounded font-metric text-[10px] font-bold uppercase shrink-0 border ${
            hasKey
              ? 'bg-[#003824] text-[#4edea3] border-[#4edea3]/50'
              : 'bg-[#262a34] text-[#bbcabf] border-[#353943]'
          }`}
        >
          {hasKey ? `ACTIVE ••••${last4 || '****'}` : 'SHARED FALLBACK'}
        </span>
      </div>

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
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setShowInput(true);
              setErrorMsg(null);
            }}
            className="px-3 py-2 rounded-lg bg-[#262a34] hover:bg-[#31353f] text-xs font-headline font-semibold text-[#dfe2ef] border border-[#353943] flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px] text-[#4edea3]">key</span>
            <span>{hasKey ? 'Replace Personal Key' : 'Add Personal Gemini Key'}</span>
          </button>

          {hasKey && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-3 py-2 rounded-lg bg-[#2a171c] hover:bg-[#3d1f24] text-xs font-metric text-[#ffb4ab] border border-[#ef4444]/30 flex items-center gap-1 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]">delete</span>
              <span>{deleting ? 'Removing...' : 'Delete Key'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 pt-1">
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
              className="px-3.5 py-2 rounded-lg bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase disabled:opacity-50"
            >
              {saving ? 'Verifying & Encrypting...' : 'Verify & Save Key'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowInput(false);
                setApiKeyInput('');
                setErrorMsg(null);
              }}
              className="px-3 py-2 rounded-lg bg-[#262a34] text-xs font-metric text-[#bbcabf]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
