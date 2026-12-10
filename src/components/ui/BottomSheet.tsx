import {X} from 'lucide-react';
import {useEffect, type ReactNode, type RefObject} from 'react';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  titleId?: string;
  title?: string;
  subtitle?: string;
  headerActions?: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  closeAriaLabel?: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  showHeader?: boolean;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  titleId = 'bottom-sheet-title',
  title,
  subtitle,
  headerActions,
  footer,
  maxWidthClass = 'sm:max-w-md',
  closeAriaLabel = 'Close dialog',
  scrollRef,
  showHeader = true,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 overscroll-contain touch-none"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`gb-fade-slide-in w-full ${maxWidthClass} max-h-[90dvh] flex flex-col rounded-t-[var(--gb-radius-card)] sm:rounded-[var(--gb-radius-card)] bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-[var(--gb-shadow-float)] overflow-hidden touch-pan-y`}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-[var(--gb-border)]"
          />
        </div>

        {showHeader && (
          <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 border-b border-[var(--gb-border)] shrink-0">
            <div className="min-w-0">
              {title && (
                <h2
                  id={titleId}
                  className="font-display text-lg font-bold tracking-tight text-[var(--gb-text)] truncate"
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs text-[var(--gb-text-secondary)] truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerActions}
              <button
                type="button"
                onClick={onClose}
                aria-label={closeAriaLabel}
                className="flex h-12 w-12 items-center justify-center rounded-[var(--gb-radius-control)] bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain"
        >
          {children}
        </div>

        {footer && (
          <div className="border-t border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
