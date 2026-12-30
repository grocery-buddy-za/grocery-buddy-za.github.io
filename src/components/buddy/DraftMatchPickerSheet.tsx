import {Check, RotateCcw, X} from 'lucide-react';
import {useEffect} from 'react';
import type {DraftItemMatch} from '../../lib/basketEstimate';
import {formatZar} from '../../lib/format';

interface DraftMatchPickerSheetProps {
  open: boolean;
  label: string;
  match: DraftItemMatch | null;
  onSelect: (productId: string | null) => void;
  onClose: () => void;
}

export function DraftMatchPickerSheet({
  open,
  label,
  match,
  onSelect,
  onClose,
}: DraftMatchPickerSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !match) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="draft-picker-title"
        data-testid="draft-match-picker-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[82vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--gb-border)] px-5 py-4">
          <div className="min-w-0">
            <h2
              id="draft-picker-title"
              className="text-base sm:text-lg font-bold text-[var(--gb-text)] truncate"
            >
              Choose product for &ldquo;{label}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
              Showing matching options across shops at the same size.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product picker"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-90"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {match.isPinned && (
            <button
              type="button"
              data-testid="draft-picker-reset-auto"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Use automatic lowest-price match</span>
            </button>
          )}

          {match.alternatives.length === 0 ? (
            <p className="rounded-xl bg-[var(--gb-surface-alt)] px-4 py-3 text-sm text-[var(--gb-text-muted)]">
              No other matching products found.
            </p>
          ) : (
            match.alternatives.map((alt) => {
              const isSelected = alt.product.id === match.product.id;
              return (
                <button
                  key={alt.product.id}
                  type="button"
                  data-testid="draft-picker-option"
                  onClick={() => {
                    onSelect(alt.product.id);
                    onClose();
                  }}
                  aria-pressed={isSelected}
                  className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--gb-brand)] bg-[var(--gb-brand-soft)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface)] hover:bg-[var(--gb-surface-alt)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--gb-text)] leading-snug line-clamp-2">
                      {alt.product.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
                      {alt.shopLabel}
                      {alt.product.unitDisplay ? ` · ${alt.product.unitDisplay}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="gb-price text-sm font-bold text-[var(--gb-text)] tabular-nums">
                      {formatZar(alt.unitPrice)}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
