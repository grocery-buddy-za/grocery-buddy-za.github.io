import {
  ArrowLeftRight,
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
import {useMemo, useState} from 'react';
import {SHOPS} from '../data/categories';
import {formatZar, getShopFreshness, getShopInfo} from '../lib/format';
import {t} from '../lib/i18n';
import {summarizeMonthlySpending} from '../lib/insights';
import {
  ALL_LOYALTY_CARDS,
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getMultiBuyNudge,
  getSingleUnitPrice,
} from '../lib/matcher';
import {
  buildCrossStoreIndex,
  findCheaperStoreAlternative,
  type CheaperStoreAlternative,
} from '../lib/specialsDeals';
import type {
  AppView,
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  SpendLogEntry,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {OrderPdfModal} from './OrderPdfModal';
import {ShopLogo} from './ShopLogo';

interface OrderViewProps {
  language: LanguageCode;
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  catalogue?: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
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
  onSwapOrderItem?: (
    fromId: string,
    toId: string,
    meta?: {storeLabel: string; saving: number}
  ) => void;
  onSwapAllCheaper?: (
    swaps: Array<{fromId: string; toId: string}>,
    totalSaving: number
  ) => void;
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
  catalogue = [],
  catalogueMeta = null,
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
  onSwapOrderItem,
  onSwapAllCheaper,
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
        saved +=
          calc.cardSaved > 0
            ? calc.cardSaved
            : p.combo.isCombo && p.combo.saving > 0
              ? p.combo.saving * qty
              : calc.cost * 0.1;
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

  const crossStoreIndex = useMemo(() => {
    if (!catalogue.length) return null;
    return buildCrossStoreIndex(catalogue, ownedCards, catalogueMeta);
  }, [catalogue, ownedCards, catalogueMeta]);

  const {cheaperAltsById, cheaperSwapsList, totalCheaperSwapSaving} =
    useMemo(() => {
      const map = new Map<string, CheaperStoreAlternative>();
      const swaps: Array<{fromId: string; toId: string}> = [];
      let totalSave = 0;
      if (!crossStoreIndex) {
        return {
          cheaperAltsById: map,
          cheaperSwapsList: swaps,
          totalCheaperSwapSaving: 0,
        };
      }
      for (const [id, qty] of Object.entries(order)) {
        if (qty <= 0) continue;
        const p = byId.get(id);
        if (!p) continue;
        const alt = findCheaperStoreAlternative(
          p,
          crossStoreIndex,
          ownedCards,
          1.0
        );
        if (alt) {
          map.set(id, alt);
          swaps.push({fromId: id, toId: alt.product.id});
          totalSave += alt.savingPerUnit * qty;
        }
      }
      return {
        cheaperAltsById: map,
        cheaperSwapsList: swaps,
        totalCheaperSwapSaving: Math.round(totalSave * 100) / 100,
      };
    }, [order, byId, crossStoreIndex, ownedCards]);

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
    const today = new Date().toISOString().slice(0, 10);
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
    const lines: string[] = ['Grocery Buddy ZA Order:'];
    for (const shop of SHOPS) {
      const rows = groupedByShop[shop.key];
      if (!rows.length) continue;
      lines.push(`\n${shop.label}:`);
      for (const {item, qty} of rows) {
        const {cost} = computeProductCostForQty(item, qty, ownedCards);
        lines.push(`- ${qty}x ${item.name} (${formatZar(cost)})`);
      }
    }
    if (customItems.length) {
      lines.push('\nOther items:');
      for (const c of customItems) {
        lines.push(`- ${c.qty}x ${c.name} (${formatZar(c.estimatedPrice * c.qty)})`);
      }
    }
    lines.push(`\nEstimated total: ${formatZar(totalCost)}`);
    const text = lines.join('\n');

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

  const monthlyBudgetPct =
    budget > 0 ? Math.min(100, Math.round((monthSummary.monthSpent / budget) * 100)) : 0;

  return (
    <div className="space-y-5">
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
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800 transition-colors whitespace-nowrap shrink-0"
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
                monthSummary.monthSpent > budget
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
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {totalOrderItems === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-10 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            <ShoppingCart className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Your trolley is empty
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
            Add store specials from the Specials catalogue, or build a shopping
            list from your AI Meal Plan.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('specials')}
              className="min-h-[44px] rounded-xl bg-orange-700 px-5 text-xs font-semibold text-white hover:bg-orange-800"
            >
              Browse Specials
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pantry')}
              className="min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
            >
              Open Pantry &amp; AI Planner
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top summary bar */}
          <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {t(language, 'active_order')} ({totalOrderItems} items)
                </h1>
                <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400 tabular-nums">
                  Estimated total:{' '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                    {formatZar(totalCost)}
                  </strong>{' '}
                  · Est. specials saved {formatZar(estimatedSaved)}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Prices updated {catalogueUpdated || 'recently'} · May differ in store
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {checkedCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={onMoveCheckedToPantry}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Move checked to Pantry ({checkedCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClearChecked}
                      className="min-h-[40px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                    >
                      Clear checked
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSortByAisle((v) => !v)}
                  aria-pressed={sortByAisle}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                  onClick={() => onNavigate('buddy')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <span>Compare shops</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 whitespace-nowrap transition-colors"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAllOrder}
                  className="min-h-[40px] rounded-xl px-3 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                >
                  Clear all
                </button>
              </div>
            </div>

            {onSwapAllCheaper && cheaperSwapsList.length > 0 && totalCheaperSwapSaving >= 1 && (
              <div className="mt-4 flex flex-col gap-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                  {cheaperSwapsList.length} item{cheaperSwapsList.length === 1 ? ' is' : 's are'} cheaper at another store — save{' '}
                  <span className="font-mono font-bold">
                    {formatZar(totalCheaperSwapSaving)}
                  </span>{' '}
                  more right now.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onSwapAllCheaper(cheaperSwapsList, totalCheaperSwapSaving)
                  }
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Swap all cheaper (-{formatZar(totalCheaperSwapSaving)})</span>
                </button>
              </div>
            )}
          </section>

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
                    const cheaperAlt = cheaperAltsById.get(item.id);
                    const fresh = getShopFreshness(
                      catalogueMeta?.shops[item.store],
                      item
                    );
                    const unitText = unitPricesEnabled
                      ? formatEffectiveUnitPrice(item, ownedCards)
                      : '';
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/40 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onToggleChecked(item.id)}
                            aria-label={`Mark ${item.name} as ${
                              isChecked ? 'unchecked' : 'in trolley'
                            }`}
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                              isChecked
                                ? 'bg-emerald-700 text-white'
                                : 'bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700'
                            }`}
                          >
                            {isChecked && <Check className="h-3.5 w-3.5" />}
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
                                    ? 'line-through text-zinc-400 dark:text-zinc-500'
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
                                    · {ownedCards.includes(item.card) ? 'Card price' : `Shelf (${formatZar(item.cardPrice)} w/ card)`}
                                  </span>
                                )}
                                {(fresh.expiringSoon || item.validUntil) && (
                                  <span
                                    className={
                                      fresh.ended
                                        ? 'text-red-700 dark:text-red-400 font-semibold'
                                        : fresh.expiringSoon
                                          ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                          : ''
                                    }
                                  >
                                    · {fresh.label}
                                  </span>
                                )}
                              </div>
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {nudge && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.id, nudge.addQty)}
                                  className="mt-1.5 inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-emerald-100/90 dark:bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 transition-colors tabular-nums"
                                >
                                  <span>{nudge.label}</span>
                                </button>
                              )}
                              {cheaperAlt && onSwapOrderItem && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSwapOrderItem(item.id, cheaperAlt.product.id, {
                                      storeLabel: cheaperAlt.storeLabel,
                                      saving: Math.round(cheaperAlt.savingPerUnit * qty * 100) / 100,
                                    })
                                  }
                                  className="mt-1.5 inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-amber-100/90 dark:bg-amber-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-200/80 dark:hover:bg-amber-900/60 transition-colors tabular-nums"
                                >
                                  <ArrowLeftRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>
                                    Swap to {cheaperAlt.storeLabel} ({formatZar(cheaperAlt.targetUnitPrice)}, save{' '}
                                    {formatZar(cheaperAlt.savingPerUnit)}/ea)
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0 shrink-0">
                          <div className="flex items-center rounded-lg bg-white dark:bg-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none overflow-hidden">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, -1)}
                              aria-label={`Decrease ${item.name} quantity`}
                              className="flex h-8 w-8 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, 1)}
                              aria-label={`Increase ${item.name} quantity`}
                              className="flex h-8 w-8 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="min-w-[4.75rem] text-right font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                              {formatZar(calc.cost)}
                            </span>

                            <button
                              type="button"
                              onClick={() => onRemoveOrderItem(item.id)}
                              aria-label={`Remove ${item.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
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
                className="min-h-[42px] flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="Est. R"
                className="min-h-[42px] w-full sm:w-28 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 whitespace-nowrap"
              >
                + Add item
              </button>
            </form>

            {customItems.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {customItems.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/40 p-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleCustomChecked(c.id)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                          c.checked
                            ? 'bg-emerald-700 text-white'
                            : 'bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {c.checked && <Check className="h-3.5 w-3.5" />}
                      </button>
                      <ItemTile name={c.name} size="xs" />
                      <span
                        className={`truncate text-sm font-medium ${
                          c.checked
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {c.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {formatZar(c.estimatedPrice * c.qty)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomItem(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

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
    </div>
  );
}
