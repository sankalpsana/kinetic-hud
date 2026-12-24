'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export type ToastVariant = 'success' | 'info' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
  action?: ToastAction;
}

interface ToastItem extends ToastOptions {
  id: number;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (options: ToastOptions | string) => void;
  dismissToast: (id?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: 'bg-secondary-container/95 border-primary/50 text-on-secondary-container',
  info: 'bg-surface-container-high/95 border-outline-variant text-on-surface',
  error: 'bg-error-container/95 border-error/50 text-on-error-container',
};

const VARIANT_ICONS: Record<ToastVariant, string> = {
  success: 'check_circle',
  info: 'info',
  error: 'error',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idCounterRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(
    (id?: number) => {
      clearTimer();
      setToast((prev) => {
        if (!prev) return null;
        if (id !== undefined && prev.id !== id) return prev;
        return null;
      });
    },
    [clearTimer]
  );

  const showToast = useCallback(
    (options: ToastOptions | string) => {
      clearTimer();
      const opts: ToastOptions = typeof options === 'string' ? { message: options } : options;
      const nextId = ++idCounterRef.current;
      const duration = opts.durationMs ?? (opts.action ? 4500 : 3200);

      setToast({
        id: nextId,
        message: opts.message,
        variant: opts.variant ?? 'success',
        durationMs: duration,
        action: opts.action,
      });

      timerRef.current = setTimeout(() => {
        setToast((prev) => (prev?.id === nextId ? null : prev));
        timerRef.current = null;
      }, duration);
    },
    [clearTimer]
  );

  useEffect(() => clearTimer, [clearTimer]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-above-dock left-0 right-0 z-[80] pointer-events-none flex justify-center px-page-margin mb-3"
      >
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              className={`pointer-events-auto w-full max-w-md rounded-lg border backdrop-blur-xl shadow-2xl px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${VARIANT_STYLES[toast.variant]}`}
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                  {VARIANT_ICONS[toast.variant]}
                </span>
                <span className="font-label text-label-sm leading-snug break-words">
                  {toast.message}
                </span>
              </div>

              <div className="flex items-center gap-gutter-xs shrink-0">
                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.action?.onClick();
                      dismissToast(toast.id);
                    }}
                    className="min-h-[32px] px-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-sm active:scale-95 transition-transform duration-state-change"
                  >
                    {toast.action.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center opacity-75 hover:opacity-100"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
