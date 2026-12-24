'use client';

import { type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { useModalBehavior } from '@/lib/useModalBehavior';

interface AnimatedModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
  ariaLabelledBy?: string;
  zIndexClass?: string;
  maxWidthClass?: string;
  variant?: 'dialog' | 'sheet';
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  contentClassName?: string;
}

/**
 * Accessible animated modal or swipe-dismissable bottom sheet powered by framer-motion.
 */
export function AnimatedModal({
  isOpen,
  onClose,
  children,
  ariaLabelledBy,
  zIndexClass = 'z-[60]',
  maxWidthClass = 'max-w-md',
  variant = 'dialog',
  closeOnBackdrop = true,
  closeOnEscape = true,
  contentClassName = '',
}: AnimatedModalProps) {
  useModalBehavior({ isOpen, onClose, closeOnEscape });

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={closeOnBackdrop ? onClose : undefined}
          className={`fixed inset-0 ${zIndexClass} flex ${
            variant === 'sheet'
              ? 'items-end sm:items-center justify-center p-0 sm:p-page-margin'
              : 'items-start sm:items-center justify-center p-page-margin overflow-y-auto'
          } pt-safe pb-safe bg-black/80 backdrop-blur-sm`}
        >
          {variant === 'sheet' ? (
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.5 }}
              onDragEnd={handleDragEnd}
              onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()}
              className={`w-full ${maxWidthClass} ${contentClassName}`}
            >
              {children}
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()}
              className={`my-auto w-full ${maxWidthClass} ${contentClassName}`}
            >
              {children}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Smooth zero-JS-measurement CSS grid accordion wrapper.
 */
export function CollapsePanel({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  return (
    <div className="collapse-grid" data-open={isOpen ? 'true' : 'false'}>
      <div>{children}</div>
    </div>
  );
}
