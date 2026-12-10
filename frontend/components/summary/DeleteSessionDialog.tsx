'use client';

import type { PastSession } from '@/types/workout';

interface DeleteSessionDialogProps {
  session: PastSession | null;
  isDeleting: boolean;
  formatDate: (isoString: string) => string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DeleteSessionDialog({
  session,
  isDeleting,
  formatDate,
  onConfirm,
  onCancel,
}: DeleteSessionDialogProps) {
  if (!session) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pt-safe pb-safe bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#161a26] border border-[#ff6e6e]/40 rounded-2xl p-5 shadow-2xl flex flex-col gap-4">
        <div className="flex items-center gap-3 text-[#ff6e6e]">
          <div className="w-10 h-10 rounded-full bg-[#ff6e6e]/15 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">delete_forever</span>
          </div>
          <div>
            <h3 className="font-headline text-base font-bold text-[#dfe2ef]">Delete Session?</h3>
            <span className="font-metric text-[11px] text-[#ff9999] uppercase font-semibold">
              Permanent Cascade Deletion
            </span>
          </div>
        </div>

        <p className="font-body text-xs text-[#bbcabf] leading-relaxed">
          Are you sure you want to permanently delete &ldquo;
          <strong className="text-[#dfe2ef]">{session.split_name}</strong>
          &rdquo; logged on {formatDate(session.created_at)}? All associated set logs and telemetry will be removed.
        </p>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1 py-2.5 rounded-xl bg-[#242b3d] hover:bg-[#344054] text-xs font-headline font-bold text-[#dfe2ef] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 py-2.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-xs font-headline font-bold text-white transition-all flex items-center justify-center gap-1.5 shadow-md"
          >
            {isDeleting ? (
              <span className="animate-spin material-symbols-outlined text-[16px]">progress_activity</span>
            ) : (
              <span>Confirm Delete</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
