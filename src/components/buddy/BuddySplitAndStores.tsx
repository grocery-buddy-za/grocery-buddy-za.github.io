import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  Flag,
  Split,
  Store,
} from 'lucide-react';
import {
  formatZar,
  formatZarWhole,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import {computeSplitBasketSaving} from '../../lib/splitBasketSaving';
import {formatMultiBuyLabel} from '../../lib/promoNormalizer';
import type {BasketSplitSummary} from '../../lib/insights';
import {
  computeProductCostForQty,
  getMultiBuyNudge,
  getNeedSizeMismatches,
  getSingleUnitPrice,
} from '../../lib/matcher';
import {TRAVEL_DELIVERY_PRESETS} from '../../lib/saShopper';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SubstituteSuggestion,
} from '../../types/grocery';
import {InfoTooltip} from '../InfoTooltip';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

interface BuddySplitAndStoresProps {
  language: LanguageCode;
  needs: ListNeed[];
  mode: ShopMode;
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
  orderCount: number;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  bestSingleShop: ShopComparisonRow | null;
  bestOneStopWithSubs: ShopComparisonRow | null;
  basketSplit: BasketSplitSummary;
  byId: Map<string, IndexedProduct>;
  catalogueMeta: CatalogueMeta | null;
  onCostPerExtraStoreChange: (next: number) => void;
  onSelectMode: (mode: ShopMode) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onApplyStoreWithSubstitutes: (
    store: ShopKey,
    substitutes: SubstituteSuggestion[]
  ) => void;
  onUpdateNeedQty: (needId: string, delta: number) => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice?: (product: IndexedProduct) => void;
  onNotify: (msg: string) => void;
}

export function BuddySplitAndStores({
  language,
  needs,
  mode,
  ownedCards,
  costPerExtraStore,
  orderCount,
  comparison,
  bestSingleShop,
  bestOneStopWithSubs,
  basketSplit,
  byId,
  catalogueMeta,
  onCostPerExtraStoreChange,
  onSelectMode,
  onApplySubstitute,
  onApplyStoreWithSubstitutes,
  onUpdateNeedQty,
  onNavigate,
  onOpenProduct,
  onReportWrongPrice,
  onNotify,
}: BuddySplitAndStoresProps) {
  const splitSummary = computeSplitBasketSaving(
    needs.map((n) => {
      const qty = n.qty || 1;
      const pricesByStore: Partial<Record<ShopKey, number>> = {};
      for (const [storeKey, pickId] of Object.entries(n.picks) as Array<[ShopKey, string | undefined]>) {
        if (!pickId) continue;
        const prod = byId.get(pickId);
        if (!prod) continue;
        const lineCost = computeProductCostForQty(prod, qty, ownedCards).cost;
        if (Number.isFinite(lineCost) && lineCost > 0) {
          pricesByStore[storeKey] = lineCost;
        }
      }
      return {id: n.id, pricesByStore};
    }),
    comparison.rows.map((r) => ({
      store: r.store,
      label: r.label,
      total: r.total,
      matchedCount: r.matchedCount,
      totalNeeds: r.totalNeeds,
    }))
  );

  return (
    <div className="space-y-5">
      <section
        id="where-to-shop-section"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-6 shadow-[var(--gb-shadow-card)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--gb-text)] flex items-center gap-2">
              <Store
                className="h-5 w-5 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'where_to_shop')}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
              {t(language, 'where_to_shop_hint')}
            </p>
          </div>
          {orderCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('order')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-text)] px-3.5 text-xs font-semibold text-[var(--gb-surface)] whitespace-nowrap"
            >
              <span>
                {t(language, 'open_order')} ({orderCount})
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Phase 6: Answer-first "Where to shop" summary */}
        {splitSummary.cheapestShop && (
          <div className="space-y-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50 p-4">
            <div>
              <p className="text-xs font-medium text-[var(--gb-text-muted)]">
                {t(language, 'where_cheapest_basket')}
              </p>
              <p className="mt-1 text-base font-semibold text-[var(--gb-text)]">
                {splitSummary.cheapestShop.label}
              </p>
              <p className="gb-price mt-1 text-[30px] leading-tight font-medium tracking-tight text-[var(--gb-text)] tabular-nums">
                {formatZar(splitSummary.cheapestShop.total)}
              </p>
              {splitSummary.savingVsDearest > 0 && (
                <p className="mt-1 text-sm font-medium text-[var(--gb-savings)] tabular-nums">
                  {tFormat(language, 'where_saves_vs_dearest', {
                    amount: formatZar(splitSummary.savingVsDearest),
                  })}
                </p>
              )}
              <p className="mt-1 text-xs text-[var(--gb-text-muted)] tabular-nums">
                {tFormat(language, 'where_items_found', {
                  found: splitSummary.cheapestShop.matchedCount,
                  total: splitSummary.cheapestShop.totalNeeds,
                })}
              </p>
            </div>

            {!splitSummary.hasMissingAnywhere &&
              splitSummary.splitSaving > 0 &&
              splitSummary.secondStoreLabel && (
                <div className="rounded-xl bg-[var(--gb-brand-soft)]/70 px-3 py-2 text-xs font-medium text-[var(--gb-brand-on-soft)] tabular-nums">
                  {tFormat(language, 'where_split_with', {
                    store: splitSummary.secondStoreLabel,
                    amount: formatZar(splitSummary.splitSaving),
                  })}
                </div>
              )}

            <ul className="space-y-2 pt-1">
              {[...comparison.rows]
                .filter((r) => r.matchedCount > 0)
                .sort((a, b) => {
                  const aBest = a.store === splitSummary.cheapestShop?.store ? 0 : 1;
                  const bBest = b.store === splitSummary.cheapestShop?.store ? 0 : 1;
                  if (aBest !== bBest) return aBest - bBest;
                  if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
                  return a.total - b.total;
                })
                .map((row) => {
                  const isWinner = row.store === splitSummary.cheapestShop?.store;
                  return (
                    <li
                      key={`summary-${row.store}`}
                      className={`flex items-center justify-between gap-2 text-sm tabular-nums ${
                        isWinner
                          ? 'font-medium text-[var(--gb-text)]'
                          : 'pl-6 text-[var(--gb-text-secondary)]'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        {isWinner && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[var(--gb-savings)]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{row.label}</span>
                        {row.matchedCount < row.totalNeeds && (
                          <span className="shrink-0 text-xs text-[var(--gb-text-muted)]">
                            {tFormat(language, 'where_items_found', {
                              found: row.matchedCount,
                              total: row.totalNeeds,
                            })}
                          </span>
                        )}
                      </span>
                      <span className="gb-price shrink-0">{formatZar(row.total)}</span>
                    </li>
                  );
                })}
            </ul>
          </div>
        )}

        {/* Basket Optimiser */}
        <div className="rounded-xl bg-[var(--gb-brand-soft)]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Split
                className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span className="text-sm font-bold text-[var(--gb-text)]">
                {t(language, 'split_breakdown_title')}
              </span>
              <InfoTooltip
                mode="guide"
                ariaLabel="How South African grocery prices and loyalty cards work"
                className="-my-2"
              />
            </div>
            <span className="gb-price text-base font-bold text-[var(--gb-brand-on-soft)] tabular-nums">
              {formatZar(basketSplit.splitTotal)}
            </span>
          </div>

          <p className="text-xs text-[var(--gb-text-secondary)] tabular-nums">
            {basketSplit.recommendedIsSplit
              ? `Split saves ${formatZar(basketSplit.savedVsBestSingle)} vs ${basketSplit.bestSingleLabel} (${formatZar(basketSplit.bestSingleTotal)}) — net saving ${formatZar(basketSplit.netSavingVsBestSingle)} after ${formatZarWhole(costPerExtraStore)} extra-stop allowance.`
              : basketSplit.rawSavedVsBestSingle > 0 && needs.length > 1
                ? `1-stop at ${basketSplit.bestSingleLabel} wins: multi-store raw saving is only ${formatZar(basketSplit.rawSavedVsBestSingle)}, below your ${formatZarWhole(costPerExtraStore)} extra store stop cost.`
                : `Best total across ${basketSplit.storeCountUsed} ${basketSplit.storeCountUsed === 1 ? 'store' : 'stores'}.`}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-xs font-semibold text-[var(--gb-text-secondary)] mr-0.5">
              Travel / delivery:
            </span>
            {TRAVEL_DELIVERY_PRESETS.map((preset) => {
              const active = costPerExtraStore === preset.amount;
              return (
                <button
                  key={preset.amount}
                  type="button"
                  aria-pressed={active}
                  title={`${preset.label} (${preset.hint} per extra store)`}
                  onClick={() => onCostPerExtraStoreChange(preset.amount)}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-[var(--gb-brand)] text-white shadow-2xs'
                      : 'bg-[var(--gb-surface)] text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
            <div className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--gb-surface)] px-2.5 focus-within:ring-2 focus-within:ring-[var(--gb-brand)]">
              <span className="gb-price text-xs text-[var(--gb-text-muted)] mr-0.5">
                R
              </span>
              <input
                type="number"
                min={0}
                max={500}
                step={5}
                value={costPerExtraStore}
                onChange={(e) =>
                  onCostPerExtraStoreChange(
                    Math.max(0, Math.min(500, Math.round(Number(e.target.value) || 0)))
                  )
                }
                aria-label="Custom travel or delivery cost per extra store in Rand"
                className="w-12 bg-transparent gb-price text-xs font-semibold text-[var(--gb-text)] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {bestOneStopWithSubs && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(() => {
                const splitWithTravel =
                  basketSplit.splitTotal + basketSplit.penaltyCost;
                const oneStopWins =
                  bestOneStopWithSubs.totalWithSubstitutes <= splitWithTravel + 0.01;
                return (
                  <>
                    <div
                      className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                        oneStopWins
                          ? 'bg-[var(--gb-savings-bg)]'
                          : 'bg-[var(--gb-surface)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--gb-text)]">
                            1-Stop · {bestOneStopWithSubs.label}
                          </span>
                          {oneStopWins && (
                            <span className="text-xs font-bold text-[var(--gb-savings-on-soft)]">
                              Best net
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 gb-price text-sm font-bold text-[var(--gb-text)] tabular-nums">
                          {formatZar(bestOneStopWithSubs.totalWithSubstitutes)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
                          {bestOneStopWithSubs.substitutes.length > 0
                            ? `Includes ${bestOneStopWithSubs.substitutes.length} auto-substitute${bestOneStopWithSubs.substitutes.length === 1 ? '' : 's'} · R0 extra travel`
                            : 'All items stocked · R0 extra travel'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyStoreWithSubstitutes(
                            bestOneStopWithSubs.store,
                            bestOneStopWithSubs.substitutes
                          );
                          onNavigate('order');
                        }}
                        className="min-h-[44px] rounded-lg bg-[var(--gb-text)] px-3 text-xs font-semibold text-[var(--gb-surface)] whitespace-nowrap"
                      >
                        Shop 1-stop at {bestOneStopWithSubs.label}
                      </button>
                    </div>

                    <div
                      className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                        !oneStopWins
                          ? 'bg-[var(--gb-savings-bg)]'
                          : 'bg-[var(--gb-surface)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--gb-text)]">
                            Split · {basketSplit.storeCountUsed}{' '}
                            {basketSplit.storeCountUsed === 1 ? 'store' : 'stores'}
                          </span>
                          {!oneStopWins && (
                            <span className="text-xs font-bold text-[var(--gb-savings-on-soft)]">
                              Best net
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 gb-price text-sm font-bold text-[var(--gb-text)] tabular-nums">
                          {formatZar(splitWithTravel)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--gb-text-muted)] tabular-nums">
                          {formatZar(basketSplit.splitTotal)} goods +{' '}
                          {formatZar(basketSplit.penaltyCost)} travel
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMode('mix');
                          onNotify('Split basket applied to My Order!');
                          onNavigate('order');
                        }}
                        className="min-h-[44px] rounded-lg bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] whitespace-nowrap"
                      >
                        {t(language, 'apply_split')}
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {basketSplit.buckets.map((b) => (
              <div
                key={b.store}
                className="rounded-xl bg-[var(--gb-surface)] p-3"
              >
                <div className="flex items-center justify-between gap-1">
                  <ShopLogo store={b.store} size="sm" />
                  <span className="gb-price text-xs font-bold text-[var(--gb-text)] tabular-nums">
                    {formatZar(b.subtotal)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-[var(--gb-text-muted)]">
                  {b.items.length} {b.items.length === 1 ? 'item' : 'items'}:{' '}
                  {b.items
                    .slice(0, 3)
                    .map((x) => x.need)
                    .join(', ')}
                  {b.items.length > 3 ? ` +${b.items.length - 3}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Mix & Match Option */}
        <button
          type="button"
          onClick={() => {
            onSelectMode('mix');
            onNotify('Cheapest mix-and-match basket loaded in My Order');
            onNavigate('order');
          }}
          className={`flex w-full items-start gap-3.5 rounded-xl p-4 text-left transition-colors ${
            mode === 'mix'
              ? 'bg-[var(--gb-savings-bg)]'
              : 'bg-[var(--gb-surface-alt)] hover:opacity-95'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {mode === 'mix' ? (
              <CheckCircle2 className="h-5 w-5 text-[var(--gb-savings)]" />
            ) : (
              <Circle className="h-5 w-5 text-[var(--gb-text-muted)]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-bold text-[var(--gb-text)]">
                {t(language, 'mix_match')}
              </span>
              <span className="shrink-0 gb-price text-base font-semibold text-[var(--gb-text)] tabular-nums">
                {formatZar(comparison.mixTotal)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[var(--gb-text-muted)]">
                {t(language, 'mix_match_hint')}
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--gb-brand-on-soft)] whitespace-nowrap">
                <span>Open order</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </button>

        {/* Single Store Options */}
        {comparison.rows.map((row) => {
          const selected = mode === row.store;
          const isBestSingle = bestSingleShop && bestSingleShop.store === row.store;
          const info = getShopInfo(row.store);
          const fresh = getShopFreshness(catalogueMeta?.shops[row.store]);
          const handleSelectStoreOrder = () => {
            onSelectMode(row.store);
            onNotify(`Loaded ${row.label} items in My Order`);
            onNavigate('order');
          };

          return (
            <article
              key={row.store}
              className={`rounded-xl p-4 transition-colors ${
                selected
                  ? 'bg-[var(--gb-savings-bg)]'
                  : 'bg-[var(--gb-surface-alt)]'
              }`}
            >
              <button
                type="button"
                onClick={handleSelectStoreOrder}
                className="flex w-full items-start gap-3.5 text-left cursor-pointer"
              >
                <div className="mt-0.5 shrink-0" aria-hidden="true">
                  {selected ? (
                    <CheckCircle2 className="h-5 w-5 text-[var(--gb-savings)]" />
                  ) : (
                    <Circle className="h-5 w-5 text-[var(--gb-text-muted)]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <ShopLogo store={row.store} size="md" />
                      <span className="text-sm font-bold text-[var(--gb-text)] truncate">
                        Only {row.label}
                      </span>
                      {info.limitedSelection && (
                        <span className="text-xs font-semibold text-[var(--gb-warning)]">
                          · Limited items
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 gb-price text-base font-semibold text-[var(--gb-text)] tabular-nums">
                      {formatZar(row.total)}
                    </span>
                  </div>

                  {isBestSingle && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--gb-savings-on-soft)]">
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Cheapest 1-stop among current specials</span>
                    </p>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span
                      className={
                        row.missing.length > 0 || (row.sizeMismatchCount ?? 0) > 0
                          ? 'text-[var(--gb-warning)]'
                          : 'text-[var(--gb-text-muted)]'
                      }
                    >
                      {row.missing.length > 0
                        ? `Missing ${row.missing.length}: ${row.missing.join(', ')}`
                        : (row.sizeMismatchCount ?? 0) > 0
                          ? `${row.matchedCount} of ${row.totalNeeds} matched`
                          : `Has all ${row.totalNeeds} items on your list`}
                    </span>
                    <span aria-hidden="true" className="text-[var(--gb-border)]">
                      ·
                    </span>
                    <span
                      className={
                        fresh.ended
                          ? 'font-semibold text-[var(--gb-warning)]'
                          : fresh.expiringSoon
                            ? 'font-semibold text-[var(--gb-warning)]'
                            : 'text-[var(--gb-text-muted)]'
                      }
                    >
                      {fresh.ended
                        ? row.matchedCount > 0
                          ? 'Showing extended specials only'
                          : 'New specials coming'
                        : fresh.label}
                    </span>
                    {(row.sizeMismatchCount ?? 0) > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[var(--gb-border)]">
                          ·
                        </span>
                        <span
                          className="font-semibold text-[var(--gb-warning)]"
                          title="Excluded from like-for-like total — pick a pack size to compare"
                        >
                          {row.sizeMismatchCount}{' '}
                          {row.sizeMismatchCount === 1 ? 'needs your choice' : 'need your choice'}
                        </span>
                      </>
                    )}
                  </div>

                  {row.loyaltySaved > 0 && (
                    <p
                      className={`mt-1 text-xs font-semibold tabular-nums ${
                        getStoreLoyaltyProgram(row.store).textClass
                      }`}
                    >
                      {row.requiredCard &&
                      row.store !== 'dischem' &&
                      row.store !== 'clicks'
                        ? `${row.loyaltyProgram} saves you `
                        : 'Specials save you '}
                      {formatZar(row.loyaltySaved)}
                    </p>
                  )}
                </div>
              </button>

              <div className="pl-8.5">
                {row.substitutes.length > 0 && (
                  <div className="mt-2.5 rounded-xl bg-[var(--gb-warning-bg)] p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--gb-warning)]">
                      <span>Suggested unit-price substitutes at {row.label}:</span>
                      <span className="gb-price tabular-nums">
                        Est. with substitutes:{' '}
                        {formatZar(row.totalWithSubstitutes)}
                      </span>
                    </div>
                    {row.substitutes.slice(0, 3).map((sub) => (
                      <div
                        key={`${row.store}-${sub.needId}-${sub.product.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--gb-text)]"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <span className="text-[var(--gb-text-muted)]">
                            {sub.needName}:
                          </span>{' '}
                          <strong className="font-medium">{sub.product.name}</strong>{' '}
                          {sub.unitDisplay && (
                            <span className="text-xs text-[var(--gb-text-muted)]">
                              ({sub.unitDisplay})
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="gb-price text-xs font-semibold tabular-nums">
                            {formatZar(sub.costForQty)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onApplySubstitute(sub.needId, sub.product)}
                            className="min-h-[44px] rounded-lg bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                          >
                            Use substitute
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={info.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-brand-on-soft)] underline-offset-4 hover:underline"
                  >
                    <span>Visit {row.label} specials</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={handleSelectStoreOrder}
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>Open {row.label} order</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        <p className="pt-1 text-xs text-[var(--gb-text-muted)]">
          More stores soon: Boxer · Prices may differ in store.
        </p>
      </section>

      {/* Matched Items Preview */}
      <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-6 shadow-[var(--gb-shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--gb-text)]">
            Matched specials ({needs.length})
          </h3>
          <span className="text-xs text-[var(--gb-text-muted)]">
            Tap an item for price history &amp; alternatives
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {needs.map((n) => {
            const qty = n.qty || 1;
            const chosenId =
              mode === 'mix'
                ? Object.values(n.picks)
                    .map((id) => (id ? byId.get(id) : undefined))
                    .filter((p): p is IndexedProduct => Boolean(p))
                    .sort(
                      (a, b) =>
                        computeProductCostForQty(a, qty, ownedCards).cost -
                        computeProductCostForQty(b, qty, ownedCards).cost
                    )[0]?.id
                : n.picks[mode];
            const item = chosenId ? byId.get(chosenId) : undefined;
            if (!item) {
              return (
                <div
                  key={n.id}
                  className="flex items-center justify-between rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2.5 text-xs text-[var(--gb-text-muted)]"
                >
                  <span>
                    {qty > 1 ? `${qty} × ` : ''}
                    {n.need}
                  </span>
                  <span>Not stocked in selected shop</span>
                </div>
              );
            }

            const calc = computeProductCostForQty(item, qty, ownedCards);
            const effUnit = getSingleUnitPrice(item, ownedCards);
            const hasCardDeal = Boolean(item.card && item.cardPrice < item.price);
            const sizeMismatch = getNeedSizeMismatches(n, byId)[item.store];
            const nudge = getMultiBuyNudge(item, qty, ownedCards);

            return (
              <div
                key={n.id}
                className="flex min-h-[64px] w-full flex-col justify-between gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2.5 text-left"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ItemTile
                        id={item.id}
                        eans={item.eans}
                        name={item.name}
                        category={item.category}
                        store={item.store}
                        image={item.image}
                        imageWeb={item.image_web}
                        imageUrl={item.image_url}
                        fallbackImage={item.fallbackImage}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs sm:text-sm font-semibold text-[var(--gb-text)]">
                          {qty > 1 ? `${qty} × ` : ''}
                          {item.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--gb-text-muted)]">
                          <ShopLogo store={item.store} size="sm" />
                          <span>for &ldquo;{n.need}&rdquo;</span>
                          {item.unitDisplay && (
                            <span className="tabular-nums">· {item.unitDisplay}</span>
                          )}
                          {item.multiBuy && (
                            <span className="font-medium text-[var(--gb-savings)] tabular-nums">
                              · {formatMultiBuyLabel(item.multiBuy, item.card, item.store)}
                            </span>
                          )}
                          {hasCardDeal && (
                            <span className="font-medium text-[var(--gb-info-on-soft)]">
                              ·{' '}
                              {ownedCards.includes(item.card!)
                                ? 'Card price'
                                : 'Card promo'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="gb-price text-sm font-semibold text-[var(--gb-text)]">
                        {formatZar(calc.cost)}
                      </p>
                      {qty > 1 && (
                        <p className="text-xs text-[var(--gb-text-muted)]">
                          {formatZar(effUnit)} each
                        </p>
                      )}
                    </div>
                  </button>
                  {onReportWrongPrice && (
                    <button
                      type="button"
                      onClick={() => onReportWrongPrice(item)}
                      aria-label={`${t(language, 'compare_report_wrong_price')} — ${item.name}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)]"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {(sizeMismatch || nudge) && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-12">
                    {sizeMismatch && (
                      <span className="text-xs font-semibold text-[var(--gb-warning)]">
                        {sizeMismatch}
                      </span>
                    )}
                    {nudge && (
                      <button
                        type="button"
                        onClick={() => onUpdateNeedQty(n.id, nudge.addQty)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--gb-savings-bg)] px-3 py-1 text-xs font-semibold text-[var(--gb-savings-on-soft)] tabular-nums"
                      >
                        <span>{nudge.label}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
