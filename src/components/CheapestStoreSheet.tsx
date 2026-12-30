import {Check, ChevronDown, Info, RotateCcw, Split, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {formatZar, getShopInfo} from '../lib/format';
import {
  buildAppliedMoveMessage,
  buildRejectedSubstituteKey,
  buildSwapDescriptions,
  compareListAcrossStores,
  formatCurrentListComparisonLine,
  formatListStoreHeadline,
  formatSwapCountLabel,
  type ListStoreComparisonRow,
  type ListStoreItemMatch,
  type ListStoreMissingItem,
  type SwapDescription,
  type TwoStoreListSplit,
} from '../lib/listStorePricing';
import type {
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';
import {ShopLogo} from './ShopLogo';
import {BottomSheet} from './ui/BottomSheet';

export interface CheapestStoreReplacement {
  sourceId: string;
  targetId: string;
}

export interface CheapestStoreApplyPayload {
  label: string;
  replacements: CheapestStoreReplacement[];
  missingCount: number;
  message: string;
}

interface PendingApplyState {
  label: string;
  replacements: CheapestStoreReplacement[];
  swaps: SwapDescription[];
  missingItems: ListStoreMissingItem[];
}

interface CheapestStoreSheetProps {
  open: boolean;
  onClose: () => void;
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  catalogueMeta?: CatalogueMeta | null;
  todayIso: string;
  customItemsCount: number;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  onApplyMatches: (payload: CheapestStoreApplyPayload) => void;
}

function MatchRow({
  match,
  onRejectSubstitute,
}: {
  match: ListStoreItemMatch;
  onRejectSubstitute: (sourceId: string, substituteProductId: string) => void;
}) {
  return (
    <div
      data-testid={
        match.isSubstitute
          ? `cheapest-substitute-row-${match.sourceId}`
          : `cheapest-match-row-${match.sourceId}`
      }
      className={`rounded-xl px-3 py-2 text-xs space-y-1 ${
        match.isSubstitute
          ? 'bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60'
          : 'bg-zinc-50 dark:bg-zinc-950/70'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              {match.qty}× {match.product.name}
            </span>
            {match.matchKind === 'barcode' && (
              <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Barcode match
              </span>
            )}
            {match.isSubstitute && (
              <span
                data-testid="cheapest-substitute-badge"
                className="rounded-md bg-amber-200/80 dark:bg-amber-900/70 px-1.5 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200"
              >
                Substitute
              </span>
            )}
          </div>
          {match.isSubstitute && (
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              Replaces: {match.sourceName}
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
            {match.cardApplied && match.cardProgramName && (
              <span className="font-medium text-teal-700 dark:text-teal-300">
                {match.cardProgramName} price applied
              </span>
            )}
            {match.cardLockedPrice !== null && match.cardProgramName && (
              <span className="text-zinc-500 dark:text-zinc-400">
                Shelf price ({formatZar(match.cardLockedPrice)} with {match.cardProgramName})
              </span>
            )}
            {match.multiBuyLabel && (
              <span
                className={
                  match.multiBuyApplied
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }
              >
                {match.multiBuyLabel}
                {match.multiBuyApplied ? ' (applied)' : ' (buy qty needed)'}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
            {formatZar(match.lineTotal)}
          </span>
          {match.isSubstitute && (
            <button
              type="button"
              data-testid={`cheapest-reject-sub-${match.sourceId}`}
              onClick={() => onRejectSubstitute(match.sourceId, match.product.id)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-800 px-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Reject</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TwoStoreSplitCard({
  split,
  onRejectSubstitute,
  onApplySplit,
}: {
  split: TwoStoreListSplit;
  onRejectSubstitute: (sourceId: string, substituteProductId: string) => void;
  onApplySplit: (split: TwoStoreListSplit) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <section
      data-testid="cheapest-two-store-split"
      className="rounded-2xl border border-orange-200/90 dark:border-orange-900/60 bg-orange-50/75 dark:bg-orange-950/30 p-3.5 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-800 dark:text-orange-300">
            <Split className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Cheapest 2-shop split</span>
          </div>
          <p className="mt-1 text-sm font-bold text-zinc-900 dark:text-zinc-100">
            {split.labels[0]} + {split.labels[1]}
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {split.coveredCount} of {split.totalItems} items found
          </p>
        </div>
        <div className="flex flex-col items-end text-right shrink-0 tabular-nums">
          <p className="font-mono text-lg font-bold leading-tight text-zinc-900 dark:text-zinc-100">
            {formatZar(split.total)}
          </p>
          {formatSwapCountLabel(split.substituteCount) && (
            <span
              data-testid="cheapest-split-swaps"
              className="text-xs font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap"
            >
              {formatSwapCountLabel(split.substituteCount)}
            </span>
          )}
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {split.isComplete ? 'All items' : `${split.missingItems.length} missing`}
            {split.stores.some((s) => getShopInfo(s).onlineOnly)
              ? ' · excludes delivery'
              : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {split.stores.map((store) => (
          <div
            key={store}
            className="flex items-center justify-between gap-2 rounded-xl bg-white/90 dark:bg-zinc-900/80 px-2.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <ShopLogo store={store} size="sm" />
              <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {split.itemsByStore[store].length} items
              </span>
            </div>
            <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatZar(split.subtotalsByStore[store])}
            </span>
          </div>
        ))}
      </div>

      {split.missingItems.length > 0 && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          Still missing: {split.missingItems.map((m) => m.name).join(', ')}
        </p>
      )}

      {expanded && (
        <div className="space-y-2 pt-1">
          {split.stores.map((store) => {
            const storeMatches = split.itemsByStore[store] || [];
            if (storeMatches.length === 0) return null;
            return (
              <div key={store} className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  <ShopLogo store={store} size="sm" />
                  <span>
                    {store === split.stores[0] ? split.labels[0] : split.labels[1]}
                  </span>
                </div>
                {storeMatches.map((m) => (
                  <MatchRow
                    key={m.sourceId}
                    match={m}
                    onRejectSubstitute={onRejectSubstitute}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onApplySplit(split)}
          data-testid="cheapest-apply-split-btn"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-700 transition-colors"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Use this split</span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <span>{expanded ? 'Hide items' : 'View items'}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
    </section>
  );
}

function ShopRowCard({
  row,
  defaultExpanded,
  onRejectSubstitute,
  onApplyShop,
}: {
  row: ListStoreComparisonRow;
  defaultExpanded: boolean;
  onRejectSubstitute: (sourceId: string, substituteProductId: string) => void;
  onApplyShop: (row: ListStoreComparisonRow) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <section
      data-testid={`cheapest-shop-row-${row.store}`}
      className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
        row.isCheapest && row.isComplete
          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/55 dark:bg-emerald-950/25'
          : 'border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <ShopLogo store={row.store} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {row.label}
              </h3>
              {row.isComplete && row.isCheapest && (
                <span
                  data-testid={`cheapest-badge-${row.store}`}
                  className="rounded-md bg-emerald-700 px-1.5 py-0.5 text-xs font-semibold text-white"
                >
                  {row.isTiedCheapest ? 'Tied cheapest' : 'Cheapest'}
                </span>
              )}
              {!row.isComplete && row.foundCount > 0 && (
                <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {row.missingCount} missing
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
              {row.foundCount} of {row.totalItems} items found
            </p>
            {row.savingVsNextComplete !== null && row.savingVsNextComplete > 0 && (
              <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                Saves {formatZar(row.savingVsNextComplete)} vs next cheapest complete shop
              </p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          {row.foundCount > 0 ? (
            <div className="flex flex-col items-end">
              <p className="font-mono text-base font-bold leading-tight text-zinc-900 dark:text-zinc-100">
                {formatZar(row.total)}
              </p>
              {formatSwapCountLabel(row.substituteCount) && (
                <span
                  data-testid={`cheapest-swaps-${row.store}`}
                  className="text-xs font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap"
                >
                  {formatSwapCountLabel(row.substituteCount)}
                </span>
              )}
              {getShopInfo(row.store).onlineOnly && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Online only · excludes delivery
                </p>
              )}
              {!row.isComplete && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Found items only</p>
              )}
            </div>
          ) : (
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              No matches
            </p>
          )}
        </div>
      </div>

      {row.missingItems.length > 0 && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          Missing: {row.missingItems.map((m) => m.name).join(', ')}
        </p>
      )}

      {(row.hasAnyCardDiscountApplied ||
        row.hasAnyMultiBuyApplied ||
        row.potentialUnownedCardSaving > 0) && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
          {row.hasAnyCardDiscountApplied && (
            <span className="font-medium text-teal-700 dark:text-teal-300">
              Your card prices applied
            </span>
          )}
          {row.hasAnyMultiBuyApplied && (
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Multi-buy applied
            </span>
          )}
          {row.potentialUnownedCardSaving > 0 && (
            <span className="tabular-nums">
              Save {formatZar(row.potentialUnownedCardSaving)} more with store card
            </span>
          )}
        </div>
      )}

      {row.foundCount > 0 && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onApplyShop(row)}
            data-testid={`cheapest-apply-shop-${row.store}`}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
              row.isComplete && row.isCheapest
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200'
            }`}
          >
            <span>Apply {row.label}</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            data-testid={`cheapest-toggle-items-${row.store}`}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
          >
            <span>{expanded ? 'Hide' : 'Items'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      )}

      {expanded && row.matchedItems.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {row.matchedItems.map((m) => (
            <MatchRow
              key={m.sourceId}
              match={m}
              onRejectSubstitute={onRejectSubstitute}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function CheapestStoreSheet({
  open,
  onClose,
  order,
  byId,
  catalogue,
  ownedCards,
  catalogueMeta,
  todayIso,
  customItemsCount,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  onApplyMatches,
}: CheapestStoreSheetProps) {
  const [rejectedKeys, setRejectedKeys] = useState<string[]>([]);
  const [pendingApply, setPendingApply] = useState<PendingApplyState | null>(null);

  useEffect(() => {
    if (!open) {
      setPendingApply(null);
    }
  }, [open]);

  const comparison = useMemo(
    () =>
      open
        ? compareListAcrossStores({
            order,
            byId,
            catalogue,
            ownedCards,
            catalogueMeta,
            todayIso,
            customItemsCount,
            rejectedSubstituteKeys: rejectedKeys,
          })
        : null,
    [
      open,
      order,
      byId,
      catalogue,
      ownedCards,
      catalogueMeta,
      todayIso,
      customItemsCount,
      rejectedKeys,
    ]
  );

  const handleRejectSubstitute = (sourceId: string, substituteProductId: string) => {
    const key = buildRejectedSubstituteKey(sourceId, substituteProductId);
    setRejectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const commitApply = (payload: PendingApplyState) => {
    const message = buildAppliedMoveMessage(payload.label, payload.missingItems.length);
    setPendingApply(null);
    onApplyMatches({
      label: payload.label,
      replacements: payload.replacements,
      missingCount: payload.missingItems.length,
      message,
    });
    onClose();
  };

  const requestApply = (payload: PendingApplyState) => {
    if (payload.swaps.length > 0) {
      setPendingApply(payload);
      return;
    }
    commitApply(payload);
  };

  const handleApplyShop = (row: ListStoreComparisonRow) => {
    const replacements: CheapestStoreReplacement[] = row.matchedItems
      .filter((m) => m.product.id !== m.sourceId)
      .map((m) => ({sourceId: m.sourceId, targetId: m.product.id}));
    requestApply({
      label: row.label,
      replacements,
      swaps: buildSwapDescriptions(row.matchedItems),
      missingItems: row.missingItems,
    });
  };

  const handleApplySplit = (split: TwoStoreListSplit) => {
    const allMatches: ListStoreItemMatch[] = [];
    for (const store of split.stores as ShopKey[]) {
      allMatches.push(...(split.itemsByStore[store] || []));
    }
    const replacements: CheapestStoreReplacement[] = allMatches
      .filter((m) => m.product.id !== m.sourceId)
      .map((m) => ({sourceId: m.sourceId, targetId: m.product.id}));
    requestApply({
      label: `${split.labels[0]} + ${split.labels[1]}`,
      replacements,
      swaps: buildSwapDescriptions(allMatches),
      missingItems: split.missingItems,
    });
  };

  const headline = comparison ? formatListStoreHeadline(comparison) : '';
  const currentListLine = comparison ? formatCurrentListComparisonLine(comparison) : null;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        setPendingApply(null);
        onClose();
      }}
      titleId="cheapest-store-sheet-title"
      title="Cheapest single shop"
      subtitle="Based on current specials"
      maxWidthClass="sm:max-w-lg"
      closeAriaLabel="Close cheapest store comparison"
    >
      <div
        data-testid="cheapest-store-sheet"
        className="px-4 py-3.5 space-y-3"
      >
        {pendingApply ? (
          <section
            role="alertdialog"
            aria-labelledby="cheapest-swap-confirm-title"
            data-testid="cheapest-swap-confirm-dialog"
            className="rounded-2xl border border-amber-300/90 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 p-4 space-y-3"
          >
            <div>
              <h3
                id="cheapest-swap-confirm-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100"
              >
                Move list to {pendingApply.label}?
              </h3>
              <p className="mt-1 text-xs text-zinc-700 dark:text-zinc-300">
                {pendingApply.swaps.length === 1
                  ? 'Confirm this swap before updating your list:'
                  : `Confirm these ${pendingApply.swaps.length} swaps before updating your list:`}
              </p>
            </div>

            <ul className="space-y-1.5 rounded-xl bg-white/95 dark:bg-zinc-900/90 p-3 text-xs text-zinc-900 dark:text-zinc-100">
              {pendingApply.swaps.map((s) => (
                <li
                  key={s.sourceId}
                  data-testid={`cheapest-confirm-swap-${s.sourceId}`}
                  className="font-medium leading-snug"
                >
                  {s.text}
                </li>
              ))}
            </ul>

            {pendingApply.missingItems.length > 0 && (
              <p
                data-testid="cheapest-confirm-missing"
                className="text-xs font-medium text-amber-900 dark:text-amber-200"
              >
                Missing at {pendingApply.label} (kept on your list unchanged):{' '}
                {pendingApply.missingItems.map((m) => m.name).join(', ')}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="cheapest-cancel-apply-btn"
                onClick={() => setPendingApply(null)}
                className="min-h-[44px] flex-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="cheapest-confirm-apply-btn"
                onClick={() => commitApply(pendingApply)}
                className="min-h-[44px] flex-1 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Confirm &amp; apply
              </button>
            </div>
          </section>
        ) : comparison && (
          <>
            <div className="rounded-xl bg-zinc-100/90 dark:bg-zinc-800/70 px-3 py-2.5 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
              {currentListLine && (
                <p
                  data-testid="cheapest-current-list-line"
                  className="font-bold text-zinc-900 dark:text-zinc-100 tabular-nums"
                >
                  {currentListLine}
                </p>
              )}
              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                {headline}
              </p>
              <p className="flex items-start gap-1.5 text-zinc-600 dark:text-zinc-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Based on current specials. Your list stays unchanged unless you tap Apply.
                </span>
              </p>
              {comparison.customItemsExcluded > 0 && (
                <p className="text-zinc-600 dark:text-zinc-400">
                  {comparison.customItemsExcluded} custom{' '}
                  {comparison.customItemsExcluded === 1 ? 'item is' : 'items are'} excluded from shop matching.
                </p>
              )}
              {(!fullCatalogueLoaded || isLoadingFullCatalogue) && (
                <p className="font-medium text-orange-700 dark:text-orange-300">
                  {isLoadingFullCatalogue
                    ? 'Loading more specials across all shops...'
                    : 'Showing loaded specials. More shop specials load on demand.'}
                </p>
              )}
            </div>

            {rejectedKeys.length > 0 && (
              <button
                type="button"
                data-testid="cheapest-reset-rejected-btn"
                onClick={() => setRejectedKeys([])}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Reset rejected substitutes ({rejectedKeys.length})
                </span>
              </button>
            )}

            {comparison.bestTwoStoreSplit && (
              <TwoStoreSplitCard
                split={comparison.bestTwoStoreSplit}
                onRejectSubstitute={handleRejectSubstitute}
                onApplySplit={handleApplySplit}
              />
            )}

            <div className="space-y-2.5">
              {comparison.rows.map((row, idx) => (
                <ShopRowCard
                  key={row.store}
                  row={row}
                  defaultExpanded={idx === 0 && row.substituteCount > 0}
                  onRejectSubstitute={handleRejectSubstitute}
                  onApplyShop={handleApplyShop}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
