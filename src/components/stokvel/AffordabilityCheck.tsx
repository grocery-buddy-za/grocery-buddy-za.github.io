import {ArrowRight, CheckCircle2, AlertTriangle} from 'lucide-react';
import {formatZar, getShopInfo} from '../../lib/format';
import type {AffordabilityResult, AffordabilitySwapSuggestion} from '../../lib/stokvel';

export interface AffordabilityCheckProps {
  affordability: AffordabilityResult;
  onApplySwap: (swap: AffordabilitySwapSuggestion) => void;
}

export function AffordabilityCheck({
  affordability,
  onApplySwap,
}: AffordabilityCheckProps) {
  const {
    hamperTotal,
    paidPot,
    projectedPot,
    surplusOrShortfall,
    hasShortfall,
    shortfallAmount,
    swapSuggestions,
  } = affordability;

  return (
    <div
      data-testid="stokvel-affordability-section"
      className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3 shadow-[var(--gb-shadow-card)]"
    >
      <div className="flex items-start gap-2.5">
        {hasShortfall ? (
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
        )}
        <div className="space-y-1 min-w-0 flex-1">
          <h3 className="text-sm font-bold text-[var(--gb-text)]">
            {hasShortfall
              ? `Shortfall of ${formatZar(shortfallAmount)}`
              : `Surplus of ${formatZar(Math.max(0, surplusOrShortfall))}`}
          </h3>
          <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
            Hamper cost: <strong>{formatZar(hamperTotal)}</strong> · Paid so far:{' '}
            <strong>{formatZar(paidPot)}</strong> · Projected pot:{' '}
            <strong>{formatZar(projectedPot)}</strong>
          </p>
        </div>
      </div>

      {hasShortfall && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--gb-border)]">
          <p className="text-xs font-semibold text-[var(--gb-text)]">
            Swap suggestions (no items are ever dropped silently):
          </p>
          {swapSuggestions.length === 0 ? (
            <p className="text-xs text-[var(--gb-text-muted)]">
              No cheaper alternatives found right now — consider increasing monthly contributions or adjusting quantities manually.
            </p>
          ) : (
            <div className="space-y-2">
              {swapSuggestions.slice(0, 6).map((swap) => (
                <div
                  key={`${swap.lineId}-${swap.toProductId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs font-bold text-[var(--gb-text)]">
                      {swap.reason}: save {formatZar(swap.savingAmount)}
                    </p>
                    <p className="text-xs text-[var(--gb-text-muted)] flex flex-wrap items-center gap-1">
                      <span className="truncate max-w-[160px]">
                        {swap.fromProductName} ({getShopInfo(swap.fromStore).label}, {formatZar(swap.fromCost)})
                      </span>
                      <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="font-semibold text-[var(--gb-text)] truncate max-w-[180px]">
                        {swap.toProductName} ({getShopInfo(swap.toStore).label}, {formatZar(swap.toCost)})
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplySwap(swap)}
                    className="min-h-[44px] shrink-0 rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-bold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] cursor-pointer"
                  >
                    Apply swap
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
