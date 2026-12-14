import {X} from 'lucide-react';

export interface ToastProps {
  message: string | null;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  positionClassName?: string;
}

export function Toast({
  message,
  onDismiss,
  actionLabel,
  onAction,
  positionClassName = 'bottom-20 md:bottom-6 right-4 sm:right-6',
}: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`gb-fade-slide-in fixed ${positionClassName} z-[70] flex max-w-[min(92vw,380px)] items-center gap-2 rounded-[var(--gb-radius-control)] bg-[var(--gb-text)] pl-4 pr-2.5 py-2.5 text-xs font-semibold text-[var(--gb-surface)] shadow-[var(--gb-shadow-float)]`}
    >
      <span className="min-w-0 flex-1 leading-snug">{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 min-h-[44px] rounded-[var(--gb-radius-control)] px-2.5 text-xs font-bold text-[var(--gb-brand-bright)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)]"
        >
          {actionLabel}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--gb-radius-control)] text-[var(--gb-surface)]/80 hover:text-[var(--gb-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
