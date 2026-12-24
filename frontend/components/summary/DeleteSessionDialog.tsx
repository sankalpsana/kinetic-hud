'use client';

import { AnimatedModal } from '@/components/layout/MotionPrimitives';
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
  return (
    <AnimatedModal
      isOpen={Boolean(session)}
      onClose={onCancel}
      maxWidthClass="max-w-sm"
      zIndexClass="z-[60]"
    >
      {session && (
      <div className="w-full bg-surface-container border border-outline-variant rounded-lg p-gutter-xl shadow-2xl flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-gutter-md text-error">
          <div className="w-10 h-10 rounded-full bg-error-container/40 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">delete_forever</span>
          </div>
          <div>
            <h3 className="font-headline text-headline-md text-on-surface">Delete workout?</h3>
            <span className="font-label text-label-sm text-error">Cannot be undone</span>
          </div>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
          Permanently delete &ldquo;
          <strong className="text-on-surface">{session.split_name}</strong>
          &rdquo; logged on {formatDate(session.created_at)} and all its logged sets?
        </p>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1 min-h-[44px] rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant font-label text-label-lg text-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 min-h-[44px] rounded-md bg-error-container hover:opacity-90 font-label text-label-lg text-on-error-container inline-flex items-center justify-center gap-gutter-xs"
          >
            {isDeleting ? (
              <span className="w-4 h-4 border-2 border-on-error-container border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Delete</span>
            )}
          </button>
        </div>
      </div>
      )}
    </AnimatedModal>
  );
}
