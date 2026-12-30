import {
  ArrowUpDown,
  Check,
  ChevronDown,
  FileDown,
  Minus,
  MoreHorizontal,
  PackageCheck,
  PiggyBank,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Share2,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import {
  lazy,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {SHOPS} from '../data/categories';
import {trackEvent} from '../lib/analytics';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {
  ENDED_ITEM_NOTICE,
  formatZar,
  getJhbTodayIso,
  getShopInfo,
  getStoreLoyaltyProgram,
  isSpecialExpired,
} from '../lib/format';
import {t} from '../lib/i18n';
import {computeBudgetProgress, summarizeMonthlySpending} from '../lib/insights';
import {formatMultiBuyLabel} from '../lib/promoNormalizer';
import {
  computeOrderLineSaving,
  computeProductCostForQty,
  formatEffectiveUnitPrice,
  getMultiBuyNudge,
  getSingleUnitPrice,
} from '../lib/matcher';
import {buildOrderShareText} from '../lib/orderShareText';
import {
  clampOrderSwipeOffset,
  ORDER_SWIPE_THRESHOLD_PX,
  resolveOrderSwipeAction,
} from '../lib/orderSwipe';
import {isVatZeroRatedItem} from '../lib/saShopper';
import type {
  AppView,
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  SpendLogEntry,
  StoredReceiptSlip,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {
  CheapestStoreSheet,
  type CheapestStoreApplyPayload,
  type CheapestStoreReplacement,
} from './CheapestStoreSheet';
import {PersonalInflationPanel} from './PersonalInflationPanel';
import {ShopLogo} from './ShopLogo';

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
  catalogueMeta?: CatalogueMeta | null;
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
  onRestoreOrderItem?: (id: string, qty: number, checked?: boolean) => void;
  onRestoreCustomItem?: (item: CustomListItem) => void;
  onOpenProduct: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (msg: string) => void;
  receiptSlips?: StoredReceiptSlip[];
  onOpenReceiptScanner?: () => void;
  onDeleteAllReceiptSlips?: () => Promise<void> | void;
  onToggleCard?: (card: LoyaltyCardKey) => void;
  catalogue?: IndexedProduct[];
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  onEnsureFullCatalogue?: () => Promise<boolean>;
  onApplyStoreMatches?: (
    replacements: CheapestStoreReplacement[],
    summaryLabel: string
  ) => void;
  onRestoreOrderSnapshot?: (snapshot: {
    order: Record<string, number>;
    checkedIds: string[];
    customItems: CustomListItem[];
  }) => void;
}

interface AppliedMoveUndo {
  message: string;
  previousOrder: Record<string, number>;
  previousCheckedIds: string[];
  previousCustomItems: CustomListItem[];
}

const MOVE_UNDO_DURATION_MS = 12_000;

type RemovedOrderUndo =
  | {kind: 'product'; id: string; name: string; qty: number; wasChecked: boolean}
  | {kind: 'custom'; item: CustomListItem};

function SwipeableOrderRow({
  children,
  onSwipeLeftRemove,
  onSwipeRightToggleCheck,
  isChecked,
  testId,
  itemName,
}: {
  children: ReactNode;
  onSwipeLeftRemove: () => void;
  onSwipeRightToggleCheck: () => void;
  isChecked: boolean;
  testId: string;
  itemName: string;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastDx: number;
    lastDy: number;
    activeHorizontal: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, select, textarea')) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastDx: 0,
      lastDy: 0,
      activeHorizontal: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const deltaX = e.clientX - state.startX;
    const deltaY = e.clientY - state.startY;
    state.lastDx = deltaX;
    state.lastDy = deltaY;

    if (!state.activeHorizontal) {
      if (Math.abs(deltaY) > 10 && Math.abs(deltaY) >= Math.abs(deltaX)) {
        dragRef.current = null;
        setDragging(false);
        setDx(0);
        return;
      }
      if (Math.abs(deltaX) > 12 && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
        state.activeHorizontal = true;
        suppressClickRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic events may omit active pointer capture
        }
      } else {
        return;
      }
    }

    setDx(clampOrderSwipeOffset(deltaX));
  };

  const finishSwipe = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);

    const deltaX = e.clientX - state.startX || state.lastDx;
    const deltaY = e.clientY - state.startY || state.lastDy;
    const action = state.activeHorizontal
      ? resolveOrderSwipeAction(deltaX, deltaY, ORDER_SWIPE_THRESHOLD_PX)
      : 'none';

    setDx(0);
    if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }

    if (action === 'remove') {
      onSwipeLeftRemove();
    } else if (action === 'toggle-check') {
      onSwipeRightToggleCheck();
    }
  };

  const cancelSwipe = () => {
    dragRef.current = null;
    suppressClickRef.current = false;
    setDragging(false);
    setDx(0);
  };

  const showRightRemove = dx < -8;
  const showLeftCheck = dx > 8;
  const armedRemove = dx <= -ORDER_SWIPE_THRESHOLD_PX;
  const armedCheck = dx >= ORDER_SWIPE_THRESHOLD_PX;

  return (
    <div
      data-testid={testId}
      className="relative overflow-hidden rounded-xl"
    >
      {/* Revealed action backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-between px-4 transition-colors ${
          showRightRemove
            ? armedRemove
              ? 'bg-red-600 text-white'
              : 'bg-red-100 dark:bg-red-950/65 text-red-700 dark:text-red-300'
            : showLeftCheck
              ? armedCheck
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-100 dark:bg-emerald-950/65 text-emerald-700 dark:text-emerald-300'
              : 'bg-transparent text-transparent'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
            showLeftCheck ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Check className="h-4 w-4" />
          <span>{isChecked ? 'Undo check' : 'In trolley'}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
            showRightRemove ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span>{armedRemove ? `Release to remove` : `Remove ${itemName}`}</span>
          <Trash2 className="h-4 w-4" />
        </span>
      </div>

      {/* Sliding foreground row */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={cancelSwipe}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClickRef.current = false;
          }
        }}
        style={{
          transform: dx !== 0 ? `translateX(${dx}px)` : undefined,
          transition: dragging ? 'none' : 'transform 180ms ease-out',
        }}
        className="relative z-10 touch-pan-y select-none"
      >
        {children}
      </div>
    </div>
  );
}

export function OrderView({
  language,
  order,
  byId,
  checkedIds,
  customItems,
  budget,
  ownedCards = [],
  catalogueMeta,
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
  onRestoreOrderItem,
  onRestoreCustomItem,
  onOpenProduct,
  onNavigate,
  onNotify,
  receiptSlips = [],
  onOpenReceiptScanner,
  onDeleteAllReceiptSlips,
  onToggleCard,
  catalogue,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  onEnsureFullCatalogue,
  onApplyStoreMatches,
  onRestoreOrderSnapshot,
}: OrderViewProps) {
  const todayIso = useJhbTodayIso();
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
  const [cheapestSheetOpen, setCheapestSheetOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [lastRemovedUndo, setLastRemovedUndo] =
    useState<RemovedOrderUndo | null>(null);
  const [appliedMoveUndo, setAppliedMoveUndo] =
    useState<AppliedMoveUndo | null>(null);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!confirmClearOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmClearOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [confirmClearOpen]);

  useEffect(() => {
    if (!lastRemovedUndo) return;
    const timer = window.setTimeout(() => setLastRemovedUndo(null), 6500);
    return () => window.clearTimeout(timer);
  }, [lastRemovedUndo]);

  useEffect(() => {
    if (!appliedMoveUndo) return;
    const timer = window.setTimeout(() => setAppliedMoveUndo(null), MOVE_UNDO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [appliedMoveUndo]);

  const handleUndoAppliedMove = () => {
    if (!appliedMoveUndo) return;
    onRestoreOrderSnapshot?.({
      order: {...appliedMoveUndo.previousOrder},
      checkedIds: [...appliedMoveUndo.previousCheckedIds],
      customItems: appliedMoveUndo.previousCustomItems.map((c) => ({...c})),
    });
    setAppliedMoveUndo(null);
    onNotify('Restored your previous list.');
  };

  const handleUndoSwipeRemove = () => {
    if (!lastRemovedUndo) return;
    if (lastRemovedUndo.kind === 'product') {
      if (onRestoreOrderItem) {
        onRestoreOrderItem(
          lastRemovedUndo.id,
          lastRemovedUndo.qty,
          lastRemovedUndo.wasChecked
        );
      } else {
        onUpdateQty(lastRemovedUndo.id, lastRemovedUndo.qty);
        if (lastRemovedUndo.wasChecked) {
          onToggleChecked(lastRemovedUndo.id);
        }
      }
      onNotify(`Restored ${lastRemovedUndo.name}`);
    } else {
      if (onRestoreCustomItem) {
        onRestoreCustomItem(lastRemovedUndo.item);
      } else {
        onAddCustomItem(
          lastRemovedUndo.item.name,
          lastRemovedUndo.item.estimatedPrice
        );
      }
      onNotify(`Restored ${lastRemovedUndo.item.name}`);
    }
    setLastRemovedUndo(null);
  };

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
      spar: [],
      woolworths: [],
      makro: [],
      dischem: [],
      clicks: [],
      takealot: [],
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
      if (p && qty > 0 && !isSpecialExpired(p, catalogueMeta?.shops[p.store], todayIso)) {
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
  }, [order, byId, customItems, ownedCards, catalogueMeta, todayIso]);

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
      catalogueMeta,
      catalogueUpdated,
      todayOverride: todayIso,
    });

    try {
      if (navigator.share) {
        await navigator.share({title: 'Grocery Buddy ZA List', text});
        trackEvent('list_shared');
      } else {
        await navigator.clipboard.writeText(text);
        trackEvent('list_shared');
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
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {t(language, 'nav_order')}
        </h1>
      </div>

      {appliedMoveUndo && (
        <div
          role="status"
          data-testid="order-move-undo-toast"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/90 dark:bg-emerald-950/45 px-4 py-2.5 text-xs text-zinc-900 dark:text-zinc-100"
        >
          <span className="font-medium leading-snug">{appliedMoveUndo.message}</span>
          <button
            type="button"
            data-testid="order-move-undo-btn"
            onClick={handleUndoAppliedMove}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {lastRemovedUndo && (
        <div
          role="status"
          data-testid="order-undo-toast"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200/80 dark:border-orange-900/50 bg-orange-50/90 dark:bg-orange-950/40 px-4 py-2.5 text-xs text-zinc-900 dark:text-zinc-100"
        >
          <span>
            Removed{' '}
            <strong>
              {lastRemovedUndo.kind === 'product'
                ? lastRemovedUndo.name
                : lastRemovedUndo.item.name}
            </strong>{' '}
            from your order.
          </span>
          <button
            type="button"
            onClick={handleUndoSwipeRemove}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {totalOrderItems === 0 ? (
        <div
          data-testid="order-empty-state"
          className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            <ShoppingCart className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-bold text-zinc-900 dark:text-zinc-100">
            Your list is empty
          </h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-zinc-600 dark:text-zinc-400">
            Add specials to see your running total and check items off in store.
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => onNavigate('specials')}
              data-testid="order-find-specials-btn"
              className="min-h-[48px] rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700 transition-colors"
            >
              Find specials
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 1. Compact Running Total & Action Bar */}
          <section
            data-testid="order-running-total"
            className="rounded-2xl bg-white dark:bg-zinc-900 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none space-y-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Running total · {totalOrderItems}{' '}
                  {totalOrderItems === 1 ? 'item' : 'items'}
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-nums">
                  <p className="font-mono text-2xl sm:text-3xl font-bold leading-tight text-zinc-900 dark:text-zinc-100">
                    {formatZar(totalCost)}
                  </p>
                  {estimatedSaved > 0 && (
                    <span
                      data-testid="order-est-saved"
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      Est. {formatZar(estimatedSaved)} saved
                    </span>
                  )}
                </div>
              </div>
              <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                {groupedByShop.takealot.length > 0
                  ? 'Excludes delivery'
                  : 'Varies by store'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCheapestSheetOpen(true);
                  if (!fullCatalogueLoaded) {
                    void onEnsureFullCatalogue?.();
                  }
                }}
                data-testid="order-cheapest-store-btn"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/70 whitespace-nowrap transition-colors"
              >
                <span>Cheapest store</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                data-testid="order-share-btn"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap shrink-0"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share</span>
              </button>
              <div ref={moreMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                  data-testid="order-more-btn"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>More</span>
                </button>
                {moreMenuOpen && (
                  <div
                    role="menu"
                    data-testid="order-more-menu"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-52 rounded-2xl border border-zinc-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1.5 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={sortByAisle}
                      onClick={() => {
                        setSortByAisle((v) => !v);
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{sortByAisle ? 'Sorted by aisle' : 'Sort by aisle'}</span>
                      </span>
                      {sortByAisle && <Check className="h-3.5 w-3.5 text-orange-700 dark:text-orange-400" />}
                    </button>
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={unitPricesEnabled}
                      onClick={() => {
                        handleToggleUnitPrices();
                        setMoreMenuOpen(false);
                      }}
                      className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unit prices</span>
                      </span>
                      {unitPricesEnabled && <Check className="h-3.5 w-3.5 text-orange-700 dark:text-orange-400" />}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setPdfModalOpen(true);
                      }}
                      className="flex w-full min-h-[44px] items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export PDF</span>
                    </button>
                    <div className="my-1 border-t border-zinc-200/80 dark:border-zinc-800" />
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="order-clear-all-menu-btn"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setConfirmClearOpen(true);
                      }}
                      className="flex w-full min-h-[44px] items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear all</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {checkedCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onMoveCheckedToPantry}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Move checked to Pantry ({checkedCount})</span>
                </button>
                <button
                  type="button"
                  onClick={onClearChecked}
                  className="min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap"
                >
                  Clear checked
                </button>
              </div>
            )}
          </section>

          {/* 2. Store-grouped items */}
          {SHOPS.map((shop) => {
            const rows = groupedByShop[shop.key];
            if (!rows.length) return null;
            const shopSubtotal = rows.reduce(
              (acc, r) =>
                isSpecialExpired(r.item, catalogueMeta?.shops[r.item.store], todayIso)
                  ? acc
                  : acc + computeProductCostForQty(r.item, r.qty, ownedCards).cost,
              0
            );
            const shopAllExpired = rows.every((r) =>
              isSpecialExpired(r.item, catalogueMeta?.shops[r.item.store], todayIso)
            );

            return (
              <section
                key={shop.key}
                className="rounded-2xl bg-white dark:bg-zinc-900 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
              >
                <div className="flex items-center justify-between gap-2 pb-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ShopLogo store={shop.key} size="md" />
                    <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {getShopInfo(shop.key).label} ({rows.length})
                    </span>
                    {getShopInfo(shop.key).limitedSelection && (
                      <span className="rounded-md bg-amber-100/80 dark:bg-amber-950/40 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        Limited range · more soon
                      </span>
                    )}
                    {(() => {
                      const shopInfo = getShopInfo(shop.key);
                      if (shopInfo.onlineOnly) {
                        return (
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            · Online only · excludes delivery
                          </span>
                        );
                      }
                      const loyalty = getStoreLoyaltyProgram(shop.key);
                      const hasCard = Boolean(loyalty.cardKey && ownedCards.includes(loyalty.cardKey));
                      const hasVitality =
                        ownedCards.includes('vitality') && Boolean(loyalty.vitality);
                      return (
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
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
                  <div className="text-right shrink-0">
                    <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {shopAllExpired ? ENDED_ITEM_NOTICE : formatZar(shopSubtotal)}
                    </span>
                    {!shopAllExpired && getShopInfo(shop.key).onlineOnly && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        excludes delivery
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {rows.map(({item, qty}) => {
                    const isChecked = checkedSet.has(item.id);
                    const isExpired = isSpecialExpired(
                      item,
                      catalogueMeta?.shops[item.store],
                      todayIso
                    );
                    const calc = computeProductCostForQty(item, qty, ownedCards);
                    const effEach = getSingleUnitPrice(item, ownedCards);
                    const nudge = isExpired ? null : getMultiBuyNudge(item, qty, ownedCards);
                    const unitText = !isExpired && unitPricesEnabled
                      ? formatEffectiveUnitPrice(item, ownedCards)
                      : '';
                    return (
                      <SwipeableOrderRow
                        key={item.id}
                        testId={`order-item-row-${item.id}`}
                        itemName={item.name}
                        isChecked={isChecked}
                        onSwipeLeftRemove={() => {
                          setLastRemovedUndo({
                            kind: 'product',
                            id: item.id,
                            name: item.name,
                            qty,
                            wasChecked: isChecked,
                          });
                          onRemoveOrderItem(item.id);
                          onNotify(`Removed ${item.name}`);
                        }}
                        onSwipeRightToggleCheck={() => onToggleChecked(item.id)}
                      >
                        <div className="flex flex-col gap-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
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
                                {isExpired ? (
                                  <span
                                    data-testid="order-item-ended-label"
                                    className="font-semibold text-amber-700 dark:text-amber-300"
                                  >
                                    · {ENDED_ITEM_NOTICE}
                                  </span>
                                ) : (
                                  <>
                                    <span>· {formatZar(effEach)} each</span>
                                    {unitText && (
                                      <span className="font-medium text-zinc-600 dark:text-zinc-300">
                                        ({unitText})
                                      </span>
                                    )}
                                    {item.multiBuy && (
                                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                        · {formatMultiBuyLabel(item.multiBuy, item.card, item.store)}
                                        {calc.multiBuyApplied ? ' (applied)' : ''}
                                      </span>
                                    )}
                                    {item.card && item.cardPrice < item.price && (
                                      <span className="text-teal-700 dark:text-teal-400">
                                        · {ownedCards.includes(item.card) ? 'Card price' : `Shelf (${formatZar(item.cardPrice)} w/ card)`}
                                      </span>
                                    )}
                                  </>
                                )}
                                {isVatZeroRatedItem(item) && (
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                    · 0% VAT
                                  </span>
                                )}
                              </div>
                            </button>
                            {item.card &&
                              item.card !== 'vitality' &&
                              !ownedCards.includes(item.card) &&
                              onToggleCard &&
                              ((item.cardPrice > 0 && item.cardPrice < item.price) ||
                                Boolean(item.multiBuy && item.multiBuy.qty > 1)) && (
                                <button
                                  type="button"
                                  data-testid="order-have-card-btn"
                                  onClick={() => onToggleCard(item.card!)}
                                  className="mt-1.5 inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 transition-colors cursor-pointer"
                                >
                                  <span>
                                    I have this card ({getStoreLoyaltyProgram(item.store).name})
                                  </span>
                                </button>
                              )}
                            {nudge && (
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, nudge.addQty)}
                                className="mt-1.5 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 transition-colors tabular-nums"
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
                            <span
                              className={`min-w-[4.75rem] text-right font-mono tabular-nums ${
                                isExpired
                                  ? 'text-xs font-semibold text-amber-700 dark:text-amber-300'
                                  : 'text-sm font-semibold text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {isExpired ? 'Ended' : formatZar(calc.cost)}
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

          {/* Extra / non-special custom items list (kept above Add item) */}
          {customItems.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-zinc-900 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Extra items ({customItems.length})
              </h3>
              <div className="mt-2.5 space-y-1.5">
                {customItems.map((c) => (
                  <SwipeableOrderRow
                    key={c.id}
                    testId={`custom-item-row-${c.id}`}
                    itemName={c.name}
                    isChecked={c.checked}
                    onSwipeLeftRemove={() => {
                      setLastRemovedUndo({kind: 'custom', item: c});
                      onRemoveCustomItem(c.id);
                      onNotify(`Removed ${c.name}`);
                    }}
                    onSwipeRightToggleCheck={() => onToggleCustomChecked(c.id)}
                  >
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 p-2.5">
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
            </section>
          )}

          {/* 3. Add item */}
          <section
            data-testid="order-add-item-section"
            className="rounded-2xl bg-white dark:bg-zinc-900 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
          >
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Add item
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
              className="mt-2.5 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Add extra item (e.g. Fresh coriander)"
                aria-label="Item name"
                className="min-h-[44px] flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="Est. R"
                  aria-label="Estimated price in rand"
                  className="min-h-[44px] w-28 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 sm:flex-none rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 whitespace-nowrap"
                >
                  Add item
                </button>
              </div>
            </form>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Tip: Swipe left on an item to remove it, or swipe right to tick it off.
            </p>
          </section>
        </>
      )}

      {/* 4. Collapsed Spending & insights row (monthly spending + personal inflation) */}
      <section className="rounded-2xl bg-white dark:bg-zinc-900 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none overflow-hidden">
        <button
          type="button"
          onClick={() => setInsightsOpen((v) => !v)}
          aria-expanded={insightsOpen}
          data-testid="spending-insights-toggle"
          className="flex w-full min-h-[52px] items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <PiggyBank
              className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300"
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Spending &amp; insights
              </span>
              <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {formatZar(monthSummary.monthSpent)} spent · {formatZar(monthSummary.monthSaved)} saved ({monthSummary.monthLabel})
              </span>
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400 transition-transform duration-200 ${
              insightsOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {insightsOpen && (
          <div
            data-testid="spending-insights-panel"
            className="border-t border-zinc-200/80 dark:border-zinc-800 p-4 space-y-4"
          >
            <div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    {t(language, 'monthly_tracker_title')} · {monthSummary.monthLabel}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-3 tabular-nums">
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
                <div className="mt-3 pt-2 space-y-1.5 border-t border-zinc-100 dark:border-zinc-800">
                  {spendingHistory.slice(0, 4).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 py-1.5 text-xs tabular-nums"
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
            </div>

            {onOpenReceiptScanner && onDeleteAllReceiptSlips && (
              <PersonalInflationPanel
                language={language}
                slips={receiptSlips}
                onOpenScanner={onOpenReceiptScanner}
                onDeleteAllSlips={onDeleteAllReceiptSlips}
                onNotify={onNotify}
              />
            )}
          </div>
        )}
      </section>

      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-list-title"
            data-testid="clear-all-confirm-dialog"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-3"
          >
            <h2
              id="clear-list-title"
              className="text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              Clear your list?
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              This will remove all {totalOrderItems}{' '}
              {totalOrderItems === 1 ? 'item' : 'items'} from your list.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="clear-all-confirm-btn"
                onClick={() => {
                  setConfirmClearOpen(false);
                  onClearAllOrder();
                }}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                Clear all
              </button>
            </div>
          </div>
        </div>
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
            catalogueMeta={catalogueMeta}
            catalogueUpdated={catalogueUpdated}
            sortByAisle={sortByAisle}
            showUnitPrices={unitPricesEnabled}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      <CheapestStoreSheet
        open={cheapestSheetOpen}
        onClose={() => setCheapestSheetOpen(false)}
        order={order}
        byId={byId}
        catalogue={catalogue ?? Array.from(byId.values())}
        ownedCards={ownedCards}
        catalogueMeta={catalogueMeta}
        todayIso={todayIso}
        customItemsCount={customItems.length}
        fullCatalogueLoaded={fullCatalogueLoaded}
        isLoadingFullCatalogue={isLoadingFullCatalogue}
        onApplyMatches={(payload: CheapestStoreApplyPayload) => {
          setAppliedMoveUndo({
            message: payload.message,
            previousOrder: {...order},
            previousCheckedIds: [...checkedIds],
            previousCustomItems: customItems.map((c) => ({...c})),
          });
          if (onApplyStoreMatches) {
            onApplyStoreMatches(payload.replacements, payload.message);
          } else {
            onNotify(payload.message);
          }
        }}
      />
    </div>
  );
}
