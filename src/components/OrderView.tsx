import {
  ArrowUpDown,
  Check,
  FileDown,
  Minus,
  PackageCheck,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  Share2,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import {lazy, Suspense, useMemo, useState} from 'react';
import {SHOPS} from '../data/categories';
import {
  formatZar,
  getJhbTodayIso,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {t} from '../lib/i18n';
import {computeBudgetProgress, summarizeMonthlySpending} from '../lib/insights';
import {
  ALL_LOYALTY_CARDS,
  computeOrderLineSaving,
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getMultiBuyNudge,
  getSingleUnitPrice,
} from '../lib/matcher';
import {buildOrderShareText} from '../lib/orderPdf';
import {isVatZeroRatedItem} from '../lib/saShopper';
import type {
  AppView,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  SpendLogEntry,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';
import {SwipeableOrderRow} from './SwipeableOrderRow';

const OrderPdfModal = lazy(() =>
  import('./OrderPdfModal').then((m) => ({default: m.OrderPdfModal}))
);

interface OrderViewProps {
  language: LanguageCode;
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  checkedIds: string[];
  customItems: CustomListItem[];
  budget: number;
  ownedCards?: LoyaltyCardKey[];
  catalogueUpdated?: string;
  spendingHistory: SpendLogEntry[];
  showUnitPrices?: boolean;
  onToggleUnitPrices?: () => void;
  onRecordSpend: (entry: Omit<SpendLogEntry, 'id'>) => void;
  onRemoveSpendEntry: (id: string) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveOrderItem: (id: string) => void;
  onToggleChecked: (id: string) => void;
  onAddCustomItem: (name: string, estimatedPrice: number) => void;
  onToggleCustomChecked: (id: string) => void;
  onRemoveCustomItem: (id: string) => void;
  onMoveCheckedToPantry: () => void;
  onClearChecked: () => void;
  onClearAllOrder: () => void;
  onOpenProduct: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (msg: string) => void;
}

export function OrderView({
  language,
  order,
  byId,
  checkedIds,
  customItems,
  budget,
  ownedCards = ALL_LOYALTY_CARDS,
  catalogueUpdated,
  spendingHistory,
  showUnitPrices,
  onToggleUnitPrices,
  onRecordSpend,
  onRemoveSpendEntry,
  onUpdateQty,
  onRemoveOrderItem,
  onToggleChecked,
  onAddCustomItem,
  onToggleCustomChecked,
  onRemoveCustomItem,
  onMoveCheckedToPantry,
  onClearChecked,
  onClearAllOrder,
  onOpenProduct,
  onNavigate,
  onNotify,
}: OrderViewProps) {
  const [localShowUnitPrices, setLocalShowUnitPrices] = useState(true);
  const unitPricesEnabled = showUnitPrices ?? localShowUnitPrices;
  const handleToggleUnitPrices = () => {
    if (onToggleUnitPrices) onToggleUnitPrices();
    else setLocalShowUnitPrices((v) => !v);
  };
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [sortByAisle, setSortByAisle] = useState(true);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);
  const monthSummary = useMemo(
    () => summarizeMonthlySpending(spendingHistory),
    [spendingHistory]
  );

  const groupedByShop = useMemo(() => {
    const groups: Record<ShopKey, Array<{item: IndexedProduct; qty: number}>> = {
      checkers: [],
      pnp: [],
      shoprite: [],
      woolworths: [],
      makro: [],
      dischem: [],
      clicks: [],
    };
    for (const [id, qty] of Object.entries(order)) {
      if (qty <= 0) continue;
      const item = byId.get(id);
      if (item) {
        groups[item.store].push({item, qty});
      }
    }
    if (sortByAisle) {
      for (const key of Object.keys(groups) as ShopKey[]) {
        groups[key].sort(
          (a, b) =>
            a.item.aisle.localeCompare(b.item.aisle) ||
            a.item.name.localeCompare(b.item.name)
        );
      }
    }
    return groups;
  }, [order, byId, sortByAisle]);

  const totalOrderItems = useMemo(
    () =>
      Object.values(order).reduce((acc, q) => acc + (q > 0 ? 1 : 0), 0) +
      customItems.length,
    [order, customItems]
  );

  const {totalCost, estimatedSaved} = useMemo(() => {
    let sum = 0;
    let saved = 0;
    for (const [id, qty] of Object.entries(order)) {
      const p = byId.get(id);
      if (p && qty > 0) {
        const calc = computeProductCostForQty(p, qty, ownedCards);
        sum += calc.cost;
        saved += computeOrderLineSaving(p, qty, ownedCards);
      }
    }
    for (const c of customItems) {
      sum += c.estimatedPrice * c.qty;
    }
    return {
      totalCost: Math.round(sum * 100) / 100,
      estimatedSaved: Math.round(saved * 100) / 100,
    };
  }, [order, byId, customItems, ownedCards]);

  const checkedCount =
    checkedIds.filter((id) => (order[id] || 0) > 0).length +
    customItems.filter((c) => c.checked).length;

  const handleRecordCurrentShop = () => {
    if (totalCost <= 0) {
      onNotify('Add priced items to your order first.');
      return;
    }
    const activeShopNames = SHOPS.filter(
      (s) => groupedByShop[s.key].length > 0
    ).map((s) => s.label);
    const today = getJhbTodayIso();
    onRecordSpend({
      date: today,
      monthKey: today.slice(0, 7),
      totalSpent: Math.round(totalCost * 100) / 100,
      estimatedSaved,
      itemCount: totalOrderItems,
      shopSummary: activeShopNames.join(' + ') || 'Mixed basket',
    });
  };

  const handleShare = async () => {
    const text = buildOrderShareText({
      order,
      byId,
      customItems,
      ownedCards,
    });

    try {
      if (navigator.share) {
        await navigator.share({title: 'Grocery Buddy ZA List', text});
      } else {
        await navigator.clipboard.writeText(text);
        onNotify('Shopping list copied to clipboard!');
      }
    } catch {
      onNotify('Could not share list.');
    }
  };

  const {pct: monthlyBudgetPct, overBudget} = computeBudgetProgress(
    monthSummary.monthSpent,
    budget
  );

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t(language, 'nav_order')}
        </h1>
      </div>
      {/* Monthly Spending & Savings Tracker */}
      <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              <PiggyBank
                className="h-4 w-4 text-orange-700 dark:text-orange-300"
                aria-hidden="true"
              />
              <span>
                {t(language, 'monthly_tracker_title')} · {monthSummary.monthLabel}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4 tabular-nums">
              <p className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {formatZar(monthSummary.monthSpent)}{' '}
                <span className="font-sans text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  spent ({monthSummary.tripCount}{' '}
                  {monthSummary.tripCount === 1 ? 'trip' : 'trips'})
                </span>
              </p>
              <p className="font-mono text-base font-semibold text-emerald-700 dark:text-emerald-400">
                {formatZar(monthSummary.monthSaved)} saved
              </p>
            </div>
          </div>

          {totalOrderItems > 0 && (
            <button
              type="button"
              onClick={handleRecordCurrentShop}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'record_shop_spend')}</span>
            </button>
          )}
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
            <span>{monthlyBudgetPct}% of budget target ({formatZar(budget)})</span>
            <span>All-time saved: {formatZar(monthSummary.allTimeSaved)}</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                overBudget
                  ? 'bg-red-600'
                  : 'bg-orange-700 dark:bg-orange-400'
              }`}
              style={{width: `${monthlyBudgetPct}%`}}
            />
          </div>
        </div>

        {spendingHistory.length > 0 && (
          <div className="mt-4 pt-3 space-y-1.5">
            {spendingHistory.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 py-2 text-xs tabular-nums"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {entry.shopSummary}
                  </span>
                  <span className="ml-2 text-zinc-500 dark:text-zinc-400">
                    {entry.date} · {entry.itemCount} items
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatZar(entry.estimatedSaved)} saved
                  </span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatZar(entry.totalSpent)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSpendEntry(entry.id)}
                    aria-label="Remove logged shop"
                    className="flex h-11 w-11 -mr-2 shrink-0 items-center justify-center rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {totalOrderItems === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-8 sm:p-10 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            <ShoppingCart className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Your trolley is empty right now
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
            Compare weekly specials across all 7 SA stores or add items straight from the Specials aisle.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('buddy')}
              className="min-h-[48px] rounded-xl bg-orange-600 px-5 text-xs sm:text-sm font-semibold text-white hover:bg-orange-700 transition-colors"
            >
              Compare Basket Prices
            </button>
            <button
              type="button"
              onClick={() => onNavigate('specials')}
              className="min-h-[48px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-5 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
            >
              Browse Specials
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top summary bar with clear Running Total */}
          <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Running total · {totalOrderItems}{' '}
                  {totalOrderItems === 1 ? 'item' : 'items'}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-3 tabular-nums">
                  <p className="font-mono text-3xl font-bold text-zinc-900 dark:text-zinc-100">
                    {formatZar(totalCost)}
                  </p>
                  {estimatedSaved > 0 && (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Est. {formatZar(estimatedSaved)} saved
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Prices vary by store and province
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {checkedCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={onMoveCheckedToPantry}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Move checked to Pantry ({checkedCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClearChecked}
                      className="min-h-[48px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                    >
                      Clear checked
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('buddy')}
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-4 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70 whitespace-nowrap transition-colors"
                >
                  <span>Cheapest store for basket</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortByAisle((v) => !v)}
                  aria-pressed={sortByAisle}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    sortByAisle
                      ? 'bg-orange-100/90 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{sortByAisle ? 'Sorted by aisle' : 'Sort by aisle'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleUnitPrices}
                  aria-pressed={unitPricesEnabled}
                  title="Show or hide price per 100g, 100ml, or item"
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    unitPricesEnabled
                      ? 'bg-orange-100/90 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                  }`}
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unit prices</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 whitespace-nowrap transition-colors"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAllOrder}
                  className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                >
                  Clear all
                </button>
              </div>
            </div>
          </section>

          <p className="px-1 text-[11px] text-zinc-500 dark:text-zinc-400 sm:hidden">
            Tip: Swipe right on any item to check · swipe left to remove
          </p>

          {/* Store-grouped items */}
          {SHOPS.map((shop) => {
            const rows = groupedByShop[shop.key];
            if (!rows.length) return null;
            const shopSubtotal = rows.reduce(
              (acc, r) =>
                acc + computeProductCostForQty(r.item, r.qty, ownedCards).cost,
              0
            );

            return (
              <section
                key={shop.key}
                className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
              >
                <div className="flex items-center justify-between gap-2 pb-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ShopLogo store={shop.key} size="md" />
                    <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {getShopInfo(shop.key).label} ({rows.length})
                    </span>
                    {getShopInfo(shop.key).limitedSelection && (
                      <span className="rounded-md bg-amber-100/80 dark:bg-amber-950/40 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        Limited range · more soon
                      </span>
                    )}
                    {(() => {
                      const loyalty = getStoreLoyaltyProgram(shop.key);
                      const hasCard = ownedCards.includes(loyalty.cardKey);
                      const hasVitality =
                        ownedCards.includes('vitality') && Boolean(loyalty.vitality);
                      return (
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          · {hasCard ? `Swipe ${loyalty.name}` : loyalty.name}
                          {hasVitality && (
                            <span className="text-rose-700 dark:text-rose-300">
                              {' '}
                              + Vitality {loyalty.vitality!.program}
                            </span>
                          )}
                        </span>
                      );
                    })()}
                  </div>
                  <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {formatZar(shopSubtotal)}
                  </span>
                </div>

                <div className="space-y-2">
                  {rows.map(({item, qty}) => {
                    const isChecked = checkedSet.has(item.id);
                    const calc = computeProductCostForQty(item, qty, ownedCards);
                    const effEach = getSingleUnitPrice(item, ownedCards);
                    const nudge = getMultiBuyNudge(item, qty, ownedCards);
                    const unitText = unitPricesEnabled
                      ? formatEffectiveUnitPrice(item, ownedCards)
                      : '';
                    return (
                      <SwipeableOrderRow
                        key={item.id}
                        testId={`order-swipe-row-${item.id}`}
                        isChecked={isChecked}
                        itemName={item.name}
                        onToggleCheck={() => onToggleChecked(item.id)}
                        onRemove={() => {
                          onRemoveOrderItem(item.id);
                          onNotify(`Removed ${item.name} from My Order`);
                        }}
                      >
                        <div className="flex flex-col gap-2.5 rounded-xl bg-zinc-50/95 dark:bg-zinc-950/90 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onToggleChecked(item.id)}
                              aria-label={`Mark ${item.name} as ${
                                isChecked ? 'unchecked' : 'in trolley'
                              }`}
                              className="flex h-11 w-11 -ml-2 shrink-0 items-center justify-center rounded-xl"
                            >
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                                  isChecked
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-zinc-200/80 dark:bg-zinc-800'
                                }`}
                              >
                                {isChecked && <Check className="h-3.5 w-3.5" />}
                              </span>
                            </button>

                            <ItemTile
                              name={item.name}
                              category={item.category}
                              store={item.store}
                              image={item.image}
                              imageWeb={item.image_web}
                              imageUrl={item.image_url}
                              size="sm"
                            />

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onOpenProduct(item.id)}
                                className="w-full text-left"
                              >
                                <p
                                  className={`line-clamp-2 sm:truncate text-sm font-semibold leading-snug ${
                                    isChecked
                                      ? 'line-through text-zinc-500 dark:text-zinc-400'
                                      : 'text-zinc-900 dark:text-zinc-100'
                                  }`}
                                >
                                  {item.name}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  <span className="font-medium text-orange-700 dark:text-orange-300">
                                    {item.aisle}
                                  </span>
                                  <span>· {formatZar(effEach)} each</span>
                                  {unitText && (
                                    <span className="font-medium text-zinc-600 dark:text-zinc-300">
                                      ({unitText})
                                    </span>
                                  )}
                                  {item.multiBuy && (
                                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                      · {item.multiBuy.qty} for{' '}
                                      {formatZar(item.multiBuy.bundlePrice)}
                                      {calc.multiBuyApplied ? ' (applied)' : ''}
                                    </span>
                                  )}
                                  {item.card && item.cardPrice < item.price && (
                                    <span className="text-teal-700 dark:text-teal-400">
                                      ·{' '}
                                      {ownedCards.includes(item.card)
                                        ? 'Card price'
                                        : `Shelf (${formatZar(item.cardPrice)} w/ card)`}
                                    </span>
                                  )}
                                  {isVatZeroRatedItem(item) && (
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      · 0% VAT
                                    </span>
                                  )}
                                </div>
                              </button>
                              {nudge && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.id, nudge.addQty)}
                                  className="mt-1.5 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 transition-colors tabular-nums"
                                >
                                  <span>{nudge.label}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-2 sm:pl-0 shrink-0">
                            <div className="flex items-center rounded-xl bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                aria-label={`Decrease ${item.name} quantity`}
                                className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 shrink-0 text-center font-mono text-xs font-semibold tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                aria-label={`Increase ${item.name} quantity`}
                                className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="min-w-[4.75rem] text-right font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                {formatZar(calc.cost)}
                              </span>

                              <button
                                type="button"
                                onClick={() => onRemoveOrderItem(item.id)}
                                aria-label={`Remove ${item.name}`}
                                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </SwipeableOrderRow>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Custom items */}
          <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Extra / Non-special items
            </h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = customName.trim();
                if (!clean) return;
                onAddCustomItem(clean, Math.max(0, Number(customPrice) || 0));
                setCustomName('');
                setCustomPrice('');
              }}
              className="mt-3 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Add extra item (e.g. Fresh coriander)"
                className="min-h-[44px] flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="Est. R"
                className="min-h-[44px] w-full sm:w-28 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 whitespace-nowrap"
              >
                + Add item
              </button>
            </form>

            {customItems.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {customItems.map((c) => (
                  <SwipeableOrderRow
                    key={c.id}
                    testId={`order-swipe-row-${c.id}`}
                    isChecked={c.checked}
                    itemName={c.name}
                    onToggleCheck={() => onToggleCustomChecked(c.id)}
                    onRemove={() => {
                      onRemoveCustomItem(c.id);
                      onNotify(`Removed ${c.name} from My Order`);
                    }}
                  >
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50/95 dark:bg-zinc-950/90 p-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleCustomChecked(c.id)}
                          aria-label={`Mark ${c.name} as ${
                            c.checked ? 'unchecked' : 'in trolley'
                          }`}
                          className="flex h-11 w-11 -ml-2 shrink-0 items-center justify-center rounded-xl"
                        >
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                              c.checked
                                ? 'bg-emerald-700 text-white'
                                : 'bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700'
                            }`}
                          >
                            {c.checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                        <ItemTile name={c.name} size="xs" />
                        <span
                          className={`truncate text-sm font-medium ${
                            c.checked
                              ? 'line-through text-zinc-500 dark:text-zinc-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {c.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          {formatZar(c.estimatedPrice * c.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveCustomItem(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="flex h-11 w-11 -mr-1 items-center justify-center rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </SwipeableOrderRow>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {pdfModalOpen && (
        <Suspense fallback={null}>
          <OrderPdfModal
            open={pdfModalOpen}
            onClose={() => setPdfModalOpen(false)}
            order={order}
            byId={byId}
            checkedIds={checkedIds}
            customItems={customItems}
            budget={budget}
            ownedCards={ownedCards}
            catalogueUpdated={catalogueUpdated}
            sortByAisle={sortByAisle}
            showUnitPrices={unitPricesEnabled}
            onNotify={onNotify}
          />
        </Suspense>
      )}
    </div>
  );
}
