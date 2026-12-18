import {
  AlertTriangle,
  CalendarClock,
  Check,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {useMemo} from 'react';
import {solveBudgetBasket} from '../lib/budgetSolver';
import {formatZar, getShopInfo} from '../lib/format';
import {t, tFormat} from '../lib/i18n';
import type {
  BudgetItemTier,
  BudgetModeConfig,
  BudgetPeriod,
  BudgetSwapStepKind,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  ShopMode,
  SpendLogEntry,
} from '../types/grocery';

interface BudgetModePanelProps {
  language: LanguageCode;
  needs: ListNeed[];
  config: BudgetModeConfig;
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  tierOverrides: Record<string, BudgetItemTier>;
  rejectedSwapIds: string[];
  spendingHistory: SpendLogEntry[];
  preferredMode: ShopMode;
  onOpenSetup: () => void;
  onChangeItemTier: (needId: string, tier: BudgetItemTier) => void;
  onToggleRejectSwap: (swapId: string) => void;
  onApplyBudgetBasket: (order: Record<string, number>, savedAmount: number) => void;
}

const STEP_LABELS: Record<BudgetSwapStepKind, string> = {
  store_switch: 'Store switch',
  cheaper_brand: 'Brand swap',
  bulk_pack: 'Bulk pack',
  reduce_qty: 'Trim qty',
  remove_nice_to_have: 'Remove optional',
};

const PERIOD_LABELS = {
  week: 'budget_period_week',
  fortnight: 'budget_period_fortnight',
  month: 'budget_period_month',
} as const satisfies Record<BudgetPeriod, 'budget_period_week' | 'budget_period_fortnight' | 'budget_period_month'>;

const TIER_OPTIONS = [
  {key: 'essential', labelKey: 'budget_tier_essential'},
  {key: 'normal', labelKey: 'budget_tier_normal'},
  {key: 'nice_to_have', labelKey: 'budget_tier_nice_to_have'},
] as const;

export function BudgetModePanel({
  language,
  needs,
  config,
  byId,
  catalogue,
  ownedCards,
  tierOverrides,
  rejectedSwapIds,
  spendingHistory,
  preferredMode,
  onOpenSetup,
  onChangeItemTier,
  onToggleRejectSwap,
  onApplyBudgetBasket,
}: BudgetModePanelProps) {
  const result = useMemo(
    () =>
      solveBudgetBasket({
        needs,
        config,
        byId,
        catalogue,
        ownedCards,
        tierOverrides,
        rejectedSwapIds,
        spendingHistory,
        preferredMode,
      }),
    [
      needs,
      config,
      byId,
      catalogue,
      ownedCards,
      tierOverrides,
      rejectedSwapIds,
      spendingHistory,
      preferredMode,
    ]
  );

  if (!config.enabled) return null;

  const rejectedSet = new Set(rejectedSwapIds);

  return (
    <div className="space-y-4" data-testid="budget-mode-panel">
      {/* Always-visible sticky Budget Mode status bar */}
      <div
        data-testid="budget-mode-sticky-bar"
        className="sticky top-0 z-20 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]/95 backdrop-blur-xs px-4 py-3 shadow-[var(--gb-shadow-card)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-[var(--gb-brand)] px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white">
                {t(language, 'budget_mode_active')}
              </span>
              <span className="text-xs font-semibold text-[var(--gb-text-muted)] tabular-nums">
                {t(language, PERIOD_LABELS[config.period])} · {config.householdSize}p
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums">
              <span className="gb-price text-lg font-extrabold text-[var(--gb-text)]">
                {formatZar(result.finalTotal)}
              </span>
              <span className="text-xs text-[var(--gb-text-muted)]">
                / {formatZar(result.budget)}
              </span>
              <span
                data-testid="budget-mode-status-text"
                className={`text-xs font-bold ${
                  result.fitsBudget ? 'text-[var(--gb-savings)]' : 'text-[var(--gb-warning)]'
                }`}
              >
                {result.fitsBudget
                  ? tFormat(language, 'budget_status_under', {
                      headroom: formatZar(Math.max(0, result.remainingAfterSwaps)),
                      budget: formatZar(result.budget),
                    })
                  : tFormat(language, 'budget_status_over', {
                      overBy: formatZar(Math.abs(result.remainingAfterSwaps)),
                      budget: formatZar(result.budget),
                    })}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSetup}
            data-testid="budget-mode-edit-btn"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t(language, 'budget_mode_edit')}</span>
          </button>
        </div>
      </div>

      {/* Payday Pacing Card */}
      <section
        aria-label={t(language, 'budget_pacing_title')}
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--gb-text)]">
            <CalendarClock className="h-4 w-4 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
            <span>{t(language, 'budget_pacing_title')}</span>
          </div>
          <span className="text-xs font-bold text-[var(--gb-brand-on-soft)] tabular-nums">
            {tFormat(language, 'budget_pacing_left_per_week', {
              amount: formatZar(result.pacing.remainingPerWeek),
              days: String(result.pacing.daysUntilPayday),
            })}
          </span>
        </div>
        <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
          {result.pacing.hasHistoryData
            ? tFormat(
                language,
                result.pacing.onTrack ? 'budget_pacing_on_track' : 'budget_pacing_over_pace',
                {
                  spent: formatZar(result.pacing.spentSoFarThisCycle),
                  budget: formatZar(result.budget),
                }
              )
            : t(language, 'budget_pacing_no_history')}
        </p>
      </section>

      {/* Essentials Exceed Budget Warning (never silently dropped) */}
      {result.essentialsExceedBudget && (
        <div
          role="alert"
          data-testid="budget-essentials-warning"
          className="flex items-start gap-2.5 rounded-2xl border border-[var(--gb-warning)]/40 bg-[var(--gb-warning-bg)] px-4 py-3 text-xs font-medium text-[var(--gb-warning)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {tFormat(language, 'budget_essentials_exceed', {
              essentialsTotal: formatZar(result.essentialsTotal),
              shortfall: formatZar(result.essentialsShortfall),
              budget: formatZar(result.budget),
            })}
          </span>
        </div>
      )}

      {/* Interactive Swap Ladder */}
      <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[var(--gb-text)]">
              {t(language, 'budget_swaps_title')}
            </h3>
          </div>
          {result.acceptedSavingsTotal > 0 && (
            <span className="rounded-md bg-[var(--gb-savings-bg)] px-2.5 py-1 text-xs font-bold text-[var(--gb-savings-on-soft)] tabular-nums">
              Saving {formatZar(result.acceptedSavingsTotal)}
            </span>
          )}
        </div>

        {result.swaps.length === 0 ? (
          <p className="text-xs text-[var(--gb-text-muted)]">
            {t(language, 'budget_swaps_none')}
          </p>
        ) : (
          <ul className="space-y-2">
            {result.swaps.map((swap) => {
              const isRejected = rejectedSet.has(swap.id);
              return (
                <li
                  key={swap.id}
                  data-testid={`budget-swap-row-${swap.id}`}
                  className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-opacity ${
                    isRejected
                      ? 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50 opacity-70'
                      : 'border-[var(--gb-savings)]/35 bg-[var(--gb-savings-bg)]/45'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--gb-surface)] px-1.5 py-0.5 text-xs font-bold text-[var(--gb-text)] border border-[var(--gb-border)]">
                        {STEP_LABELS[swap.step]}
                      </span>
                      <span className="font-bold text-[var(--gb-savings)] tabular-nums">
                        Save {formatZar(swap.savingAmount)}
                      </span>
                    </div>
                    <p className={`text-xs font-medium text-[var(--gb-text)] ${isRejected ? 'line-through' : ''}`}>
                      {swap.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid={`budget-swap-toggle-${swap.id}`}
                    onClick={() => onToggleRejectSwap(swap.id)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold ${
                      isRejected
                        ? 'bg-[var(--gb-brand)] text-white'
                        : 'border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)]'
                    }`}
                  >
                    {isRejected ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(language, 'budget_swap_restore')}</span>
                      </>
                    ) : (
                      <>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(language, 'budget_swap_reject')}</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {Object.keys(result.order).length > 0 && (
          <button
            type="button"
            data-testid="budget-apply-basket-btn"
            onClick={() => onApplyBudgetBasket(result.order, result.acceptedSavingsTotal)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>{t(language, 'budget_apply_basket')}</span>
          </button>
        )}
      </section>

      {/* Per-Item Tier Assignment */}
      {result.lines.length > 0 && (
        <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[var(--gb-text)]">
            Basket items &amp; priority tiers
          </h3>
          <div className="divide-y divide-[var(--gb-border)]">
            {result.lines.map((line) => {
              const storeLabel = line.product ? getShopInfo(line.product.store).label : 'Unmatched';
              return (
                <div
                  key={line.needId}
                  className="py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--gb-text)] truncate">
                      {line.qty === 0 ? `Dropped: ${line.needName}` : `${line.qty}x ${line.product?.name || line.needName}`}
                    </p>
                    <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                      {storeLabel} · {formatZar(line.lineCost)}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label={`Priority tier for ${line.needName}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] p-1 shrink-0"
                  >
                    {TIER_OPTIONS.map((opt) => {
                      const active = line.tier === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={active}
                          data-testid={`tier-btn-${line.needId}-${opt.key}`}
                          onClick={() => onChangeItemTier(line.needId, opt.key)}
                          className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                            active
                              ? 'bg-[var(--gb-brand)] text-white shadow-2xs'
                              : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" aria-hidden="true" />}
                          <span>{t(language, opt.labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
