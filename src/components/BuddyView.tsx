import {
  ArrowDown,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  Link2,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  Sparkles,
  Split,
  Store,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {COMING_SOON_SHOPS, QUICK_PRESETS} from '../data/categories';
import {
  formatZar,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../lib/format';
import {t} from '../lib/i18n';
import {computeBasketSplit, findWatchlistMatches} from '../lib/insights';
import {
  computeProductCostForQty,
  getEffectivePrice,
  getMultiBuyNudge,
  getNeedSizeMismatches,
  getSingleUnitPrice,
  searchSingleItemComparison,
} from '../lib/matcher';
import {buildCompressedListShareUrl} from '../lib/offlineDb';
import type {
  AppView,
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  SavedList,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SubstituteSuggestion,
  WatchedItem,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {NearbyStoresCard} from './NearbyStoresCard';
import {ShopLogo} from './ShopLogo';

interface BuddyViewProps {
  language: LanguageCode;
  budget: number;
  onBudgetChange: (next: number) => void;
  spent: number;
  needs: ListNeed[];
  mode: ShopMode;
  order: Record<string, number>;
  customItems: CustomListItem[];
  ownedCards: LoyaltyCardKey[];
  onToggleCard: (card: LoyaltyCardKey) => void;
  costPerExtraStore: number;
  onCostPerExtraStoreChange: (next: number) => void;
  savedLists: SavedList[];
  activeListId: string;
  onSelectSavedList: (id: string) => void;
  onCreateSavedList: (name: string) => void;
  onRenameSavedList: (id: string, name: string) => void;
  onDeleteSavedList: (id: string) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onApplyStoreWithSubstitutes: (
    store: ShopKey,
    substitutes: SubstituteSuggestion[]
  ) => void;
  onUpdateNeedQty: (needId: string, delta: number) => void;
  onOpenBarcodeScanner: () => void;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  onSelectMode: (mode: ShopMode) => void;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  orderCount: number;
  catalogueMeta: CatalogueMeta | null;
  watchedItems: WatchedItem[];
  familyCode: string | null;
  onAddWatchQuery: (query: string, targetPrice?: number) => void;
  onRemoveWatchId: (id: string) => void;
  onOpenFamilySync: () => void;
  onSearchList: (rawText: string, append: boolean) => {
    matched: number;
    missed: string[];
  };
  onQuickAddProduct: (prod: IndexedProduct) => void;
  onSyncOrderFromNeeds: () => void;
  onSmartFill: () => {
    total: number;
    dropped: number;
    downsized?: number;
    swapped?: number;
  };
  onClearList: () => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onNotify: (msg: string) => void;
  singleQuery: string;
  onSingleQueryChange: (next: string) => void;
  quickSearchNonce: number;
}

const LOYALTY_CARDS: Array<{
  key: LoyaltyCardKey;
  label: string;
  storeHint: string;
  activeClass: string;
}> = [
  {
    key: 'xtra',
    label: 'Xtra Savings',
    storeHint: 'Checkers & Shoprite',
    activeClass:
      'bg-teal-100/80 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300',
  },
  {
    key: 'smart_shopper',
    label: 'Smart Shopper',
    storeHint: 'Pick n Pay',
    activeClass:
      'bg-blue-100/80 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300',
  },
  {
    key: 'wrewards',
    label: 'WRewards',
    storeHint: 'Woolworths',
    activeClass:
      'bg-zinc-200/90 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100',
  },
  {
    key: 'mcard',
    label: 'Makro mCard',
    storeHint: 'Makro',
    activeClass:
      'bg-sky-100/80 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300',
  },
];

const EXTRA_STOP_PRESETS = [0, 20, 40, 60] as const;

const BUDGET_TIERS = [
  {amount: 500, tag: 'Tight', label: 'R500'},
  {amount: 1000, tag: 'Mid', label: 'R1,000'},
  {amount: 1500, tag: 'Family', label: 'R1,500'},
  {amount: 2500, tag: 'Stock-up', label: 'R2,500'},
] as const;

const SINGLE_ITEM_EXAMPLES = [
  '30 eggs',
  'koo baked beans',
  'boerewors',
  'chakalaka',
];

const BUDDY_INPUT_STORAGE_KEY = 'gb_za_buddy_input';

export function BuddyView({
  language,
  budget,
  onBudgetChange,
  spent,
  needs,
  mode,
  order,
  customItems,
  ownedCards,
  onToggleCard,
  costPerExtraStore,
  onCostPerExtraStoreChange,
  savedLists,
  activeListId,
  onSelectSavedList,
  onCreateSavedList,
  onRenameSavedList,
  onDeleteSavedList,
  onApplySubstitute,
  onApplyStoreWithSubstitutes,
  onUpdateNeedQty,
  onOpenBarcodeScanner,
  mapsApiKey,
  mapsQuotaExceeded,
  onSelectMode,
  comparison,
  byId,
  catalogue,
  orderCount,
  catalogueMeta,
  watchedItems,
  familyCode,
  onAddWatchQuery,
  onRemoveWatchId,
  onOpenFamilySync,
  onSearchList,
  onQuickAddProduct,
  onSyncOrderFromNeeds,
  onSmartFill,
  onClearList,
  onNavigate,
  onOpenProduct,
  onNotify,
  singleQuery,
  onSingleQueryChange,
  quickSearchNonce,
}: BuddyViewProps) {
  const [inputText, setInputText] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(BUDDY_INPUT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [watchQuery, setWatchQuery] = useState('');
  const [watchTarget, setWatchTarget] = useState('');
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState('');
  const [justUpdatedOrder, setJustUpdatedOrder] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [lastSummary, setLastSummary] = useState<{
    matched: number;
    missed: string[];
    note?: string;
  } | null>(null);

  const activeListName = useMemo(
    () => savedLists.find((l) => l.id === activeListId)?.name || 'Shopping List',
    [savedLists, activeListId]
  );

  const hasShareableItems =
    needs.length > 0 || customItems.length > 0 || inputText.trim().length > 0;

  useEffect(() => {
    let cancelled = false;
    if (!hasShareableItems) {
      setShareUrl('');
      return;
    }
    void buildCompressedListShareUrl({
      listName: activeListName,
      budget,
      mode,
      needs,
      order,
      customItems,
      rawText: needs.length === 0 ? inputText.trim() : undefined,
    }).then((url) => {
      if (!cancelled) setShareUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeListName,
    budget,
    customItems,
    hasShareableItems,
    inputText,
    mode,
    needs,
    order,
  ]);

  const handleCopyShareableLink = useCallback(async () => {
    if (!hasShareableItems) {
      onNotify('Add at least one item to your shopping list first.');
      return;
    }
    try {
      const url =
        shareUrl ||
        (await buildCompressedListShareUrl({
          listName: activeListName,
          budget,
          mode,
          needs,
          order,
          customItems,
          rawText: needs.length === 0 ? inputText.trim() : undefined,
        }));
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const el = document.createElement('textarea');
        el.value = url;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setShareUrl(url);
      setCopiedShareLink(true);
      onNotify('Shareable link copied — paste it into WhatsApp!');
      window.setTimeout(() => setCopiedShareLink(false), 2400);
    } catch {
      onNotify('Could not copy link automatically. Please try again.');
    }
  }, [
    activeListName,
    budget,
    customItems,
    hasShareableItems,
    inputText,
    mode,
    needs,
    onNotify,
    order,
    shareUrl,
  ]);

  const whatsappShareHref = useMemo(() => {
    if (!shareUrl) return '#';
    const itemCount = needs.length + customItems.length;
    const summaryLabel =
      itemCount > 0
        ? `${activeListName} (${itemCount} item${itemCount === 1 ? '' : 's'}${spent > 0 ? ` · est. ${formatZar(spent)}` : ''})`
        : activeListName;
    const text = `Check out my Grocery Buddy ZA list — ${summaryLabel}:\n${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [activeListName, customItems.length, needs.length, shareUrl, spent]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(BUDDY_INPUT_STORAGE_KEY, inputText);
    } catch {
      // ignore storage errors
    }
  }, [inputText]);

  const quickItemRef = useRef<HTMLElement | null>(null);
  const whereToShopRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (quickSearchNonce <= 0) return;
    requestAnimationFrame(() => {
      quickItemRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, [quickSearchNonce]);

  const remaining = budget - spent;
  const pct =
    budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const overBudget = remaining < 0;

  const singleResult = useMemo(
    () => searchSingleItemComparison(singleQuery, catalogue, ownedCards),
    [singleQuery, catalogue, ownedCards]
  );

  const bestSingleShop = useMemo(() => {
    return comparison.rows.find((r) => r.missing.length === 0) || null;
  }, [comparison.rows]);

  const bestOneStopWithSubs = useMemo(() => {
    const candidates = comparison.rows.filter(
      (r) => r.totalNeeds > 0 && r.substitutes.length >= r.missing.length
    );
    if (!candidates.length) return null;
    return [...candidates].sort(
      (a, b) => a.totalWithSubstitutes - b.totalWithSubstitutes
    )[0];
  }, [comparison.rows]);

  const basketSplit = useMemo(
    () => computeBasketSplit(needs, byId, ownedCards, costPerExtraStore),
    [needs, byId, ownedCards, costPerExtraStore]
  );

  const watchlistMatches = useMemo(
    () =>
      findWatchlistMatches(watchedItems, catalogue, ownedCards, catalogueMeta),
    [watchedItems, catalogue, ownedCards, catalogueMeta]
  );

  const scrollToWhereToShop = useCallback(() => {
    requestAnimationFrame(() => {
      whereToShopRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, []);

  const handleRunSearch = (append = false, overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    if (!raw) {
      if (needs.length > 0) {
        onSyncOrderFromNeeds();
        setJustUpdatedOrder(true);
        scrollToWhereToShop();
        onNotify('Updated your Order and showing best stores below.');
        return;
      }
      onNotify('Type a few items separated by commas first.');
      return;
    }

    const result = onSearchList(raw, append);
    if (overrideText === undefined) {
      setInputText('');
    }
    setLastSummary({
      matched: result.matched,
      missed: result.missed,
    });
    if (result.matched > 0) {
      setJustUpdatedOrder(true);
      scrollToWhereToShop();
      onNotify(
        `Added ${result.matched} ${result.matched === 1 ? 'item' : 'items'} to My Order`
      );
    } else {
      onNotify('No catalogue matches found — try simpler names like milk, bread, eggs.');
    }
  };

  const handlePreset = (text: string) => {
    setInputText(text);
    const result = onSearchList(text, false);
    setLastSummary({
      matched: result.matched,
      missed: result.missed,
    });
    if (result.matched > 0) {
      setJustUpdatedOrder(true);
      scrollToWhereToShop();
      onNotify(`Loaded preset into My Order (${result.matched} items)`);
    }
  };

  const handleSmartFillClick = () => {
    if (!needs.length) {
      onNotify('Build a shopping list first.');
      return;
    }
    if (budget <= 0) {
      onNotify('Set a budget above R0 first.');
      return;
    }
    const res = onSmartFill();
    const left = budget - res.total;
    const tweaks: string[] = [];
    if (res.downsized && res.downsized > 0) {
      tweaks.push(`${res.downsized} downsized`);
    }
    if (res.swapped && res.swapped > 0) {
      tweaks.push(`${res.swapped} swapped`);
    }
    if (res.dropped > 0) {
      tweaks.push(`${res.dropped} discretionary removed`);
    }
    const tweakSuffix = tweaks.length ? ` (${tweaks.join(', ')})` : '';
    setJustUpdatedOrder(true);
    setLastSummary({
      matched: Math.max(0, needs.length - res.dropped),
      missed: [],
      note:
        left >= 0
          ? `Smart fill fit ${needs.length - res.dropped} items within budget (${formatZar(left)} left)${tweakSuffix}.`
          : `Lowest compatible prices total ${formatZar(res.total)}${tweakSuffix}.`,
    });
    scrollToWhereToShop();
  };

  const handleLoadR500Month = () => {
    const r500Preset = QUICK_PRESETS[0];
    onBudgetChange(500);
    if (!r500Preset) return;
    setInputText(r500Preset.text);
    const result = onSearchList(r500Preset.text, false);
    setLastSummary({
      matched: result.matched,
      missed: result.missed,
      note: 'Budget set to R500 with monthly staples — cheapest shop ranked below.',
    });
    if (result.matched > 0) {
      setJustUpdatedOrder(true);
      scrollToWhereToShop();
      onNotify(`R500 monthly essentials matched across Checkers, PnP, Shoprite, Woolworths & Makro!`);
    }
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Attention-Grabbing Budget & Deal Finder Hero */}
      <section
        aria-labelledby="budget-hero-title"
        className="gb-hero-card relative overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-6 text-zinc-900 dark:text-zinc-100 shadow-[0_2px_14px_rgba(15,23,42,0.06)] dark:shadow-none"
      >
        <div
          aria-hidden="true"
          className="gb-hero-stripe pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-600 via-amber-500 to-emerald-500"
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 lg:items-center">
          {/* Step 1: Set Budget */}
          <div className="lg:col-span-7 space-y-3 sm:space-y-4">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#005AA9] dark:text-sky-300">
                {catalogue.length.toLocaleString('en-ZA')} SA specials live ·
                Checkers · Pick n Pay · Shoprite · Woolworths · Makro
              </p>
              <h1
                id="budget-hero-title"
                className="mt-1 font-display text-lg sm:text-2xl font-bold tracking-tight text-balance text-zinc-900 dark:text-white"
              >
                How much is your grocery budget?
              </h1>
              <p className="mt-1 text-xs sm:text-sm max-w-xl text-zinc-600 dark:text-zinc-300">
                Set your Rand limit and list to see which supermarket stretches
                your money furthest.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 px-3.5 py-3 sm:p-4">
              <div className="min-w-0">
                <label
                  htmlFor="hero-budget-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  <Wallet
                    className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(language, 'budget_title')}</span>
                </label>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-2.5 py-1 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-none focus-within:ring-2 focus-within:ring-orange-600">
                  <span className="font-mono text-2xl sm:text-3xl font-bold select-none text-orange-600 dark:text-orange-400">
                    R
                  </span>
                  <input
                    id="hero-budget-input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={50}
                    aria-label="Grocery budget in Rand"
                    value={budget || ''}
                    onChange={(e) =>
                      onBudgetChange(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-20 sm:w-28 border-0 bg-transparent p-0 font-mono text-2xl sm:text-3xl font-bold focus:outline-none focus:ring-0 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                  {t(language, 'order_total')}
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-zinc-900 dark:text-white">
                  {formatZar(spent)}
                </p>
                <p
                  className={`text-[11px] sm:text-xs font-semibold ${
                    overBudget
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {overBudget
                    ? `${formatZar(Math.abs(remaining))} ${t(language, 'over_budget')}`
                    : `${formatZar(remaining)} ${t(language, 'remaining')}`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BUDGET_TIERS.map((tier) => {
                const active = budget === tier.amount;
                return (
                  <button
                    key={tier.amount}
                    type="button"
                    onClick={() => onBudgetChange(tier.amount)}
                    className={`min-h-[42px] rounded-xl px-2.5 py-2 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap text-center ${
                      active
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {tier.tag} · {tier.label}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-medium tabular-nums">
                <span className="text-zinc-600 dark:text-zinc-400">
                  {pct}% {t(language, 'allocated')}
                </span>
                {comparison.rows.length > 1 && bestSingleShop && (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Cheapest: {bestSingleShop.label} (
                    {formatZar(bestSingleShop.total)})
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    overBudget ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{width: `${pct}%`}}
                />
              </div>
            </div>
          </div>

          {/* Step 2: Tell Us What You Need / R500 Quick Stretch */}
          <div className="lg:col-span-5 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-3.5 sm:p-5 space-y-3">
            <div>
              <p className="text-xs font-semibold text-orange-600 dark:text-orange-300">
                Quick budget check
              </p>
              <h2 className="mt-0.5 text-base font-bold text-zinc-900 dark:text-white">
                Tell us what you need
              </h2>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                Living on R500 for the month or shopping for a family? Load our
                13-item monthly essentials or type your items below.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleLoadR500Month}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl bg-orange-600 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-orange-700 transition-colors shadow-xs"
              >
                <span>Try R500 Month Essentials</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('list-composer-input')
                      ?.focus()
                  }
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-800 px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  <ListChecks
                    className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <span>Type my items</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('specials')}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-800 px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                >
                  <Search
                    className="h-3.5 w-3.5 shrink-0 text-[#005AA9] dark:text-sky-300"
                    aria-hidden="true"
                  />
                  <span>Browse specials</span>
                </button>
              </div>
            </div>

            {bestSingleShop && comparison.rows.length > 1 && (
              <div className="rounded-lg bg-[#EEF5FC] dark:bg-sky-950/40 px-3 py-2 text-xs">
                <p className="font-semibold tabular-nums text-[#004B93] dark:text-sky-300">
                  {bestSingleShop.label} is cheapest right now at{' '}
                  {formatZar(bestSingleShop.total)}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                  Prices updated {catalogueMeta?.updated || 'recently'} · May differ in store
                </p>
                <button
                  type="button"
                  onClick={scrollToWhereToShop}
                  className="mt-1 font-semibold underline underline-offset-2 text-[#005AA9] dark:text-sky-200 hover:text-orange-700"
                >
                  Compare all 5 supermarkets below →
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Row 1: Build your list + Where to shop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-5">
          {/* List Composer */}
          <section className="h-full flex flex-col rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <ListChecks
                  className="h-5 w-5 text-orange-700 dark:text-orange-300"
                  aria-hidden="true"
                />
                <span>{t(language, 'build_list_title')}</span>
              </h2>

              <button
                type="button"
                onClick={onOpenFamilySync}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/90 px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 whitespace-nowrap shrink-0 transition-colors"
              >
                <Users
                  className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300"
                  aria-hidden="true"
                />
                <span>
                  {familyCode ? familyCode : t(language, 'family_share_btn')}
                </span>
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {t(language, 'build_list_hint')}
            </p>

            {/* Saved Lists Switcher */}
            <div className="mt-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                  Saved lists ({savedLists.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewListForm((v) => !v)}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-white dark:bg-zinc-900 px-2 text-[11px] font-semibold text-orange-700 dark:text-orange-300 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-orange-50 dark:hover:bg-zinc-800"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>New list</span>
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {savedLists.map((lst) => {
                  const active = lst.id === activeListId;
                  const isEditing = editingListId === lst.id;
                  if (isEditing) {
                    return (
                      <form
                        key={lst.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const clean = editingListName.trim();
                          if (clean) onRenameSavedList(lst.id, clean);
                          setEditingListId(null);
                        }}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={editingListName}
                          onChange={(e) => setEditingListName(e.target.value)}
                          autoFocus
                          aria-label="Rename list"
                          className="h-7 w-28 rounded-lg bg-white dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 ring-2 ring-orange-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save list name"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-700 text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    );
                  }
                  return (
                    <div
                      key={lst.id}
                      className={`inline-flex items-center rounded-lg text-xs transition-colors ${
                        active
                          ? 'bg-orange-100/90 dark:bg-orange-950/50 text-orange-800 dark:text-orange-200 font-semibold'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSavedList(lst.id)}
                        className="px-2.5 py-1 text-left truncate max-w-[140px]"
                      >
                        {lst.name}
                      </button>
                      {active && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingListId(lst.id);
                              setEditingListName(lst.name);
                            }}
                            aria-label={`Rename ${lst.name}`}
                            className="pr-1.5 text-zinc-500 hover:text-orange-700 dark:hover:text-orange-300"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {savedLists.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteSavedList(lst.id)}
                              aria-label={`Delete ${lst.name}`}
                              className="pr-2 text-zinc-400 hover:text-red-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {showNewListForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = newListName.trim();
                    if (!clean) return;
                    onCreateSavedList(clean);
                    setNewListName('');
                    setShowNewListForm(false);
                  }}
                  className="mt-2 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="List name (e.g. Monthly Bulk)"
                    aria-label="New saved list name"
                    className="h-8 flex-1 rounded-lg bg-white dark:bg-zinc-900 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-orange-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-lg bg-orange-700 px-3 text-xs font-semibold text-white hover:bg-orange-800"
                  >
                    Create
                  </button>
                </form>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePreset(p.text)}
                  className="min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800/80 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <textarea
              id="list-composer-input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleRunSearch(false);
                }
              }}
              rows={3}
              placeholder="e.g. 30 eggs, maize meal 5kg, milk 2L, cooking oil 2L, bread"
              aria-label="Grocery list items"
              className="mt-4 w-full resize-none rounded-xl bg-zinc-100/90 dark:bg-zinc-950 p-3.5 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-600/40"
            />

            <div className="mt-3 flex flex-col gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleRunSearch(false)}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-800 active:scale-[0.99]"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'find_best_prices')}</span>
                </button>
                {needs.length > 0 && inputText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleRunSearch(true)}
                    className="flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-100 dark:bg-orange-950/40 px-3.5 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-200/80"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add to list</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSmartFillClick}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                >
                  <Sparkles
                    className="h-4 w-4 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <span>{t(language, 'fit_budget')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearList();
                    setInputText('');
                    try {
                      window.sessionStorage.removeItem(BUDDY_INPUT_STORAGE_KEY);
                    } catch {
                      // ignore storage errors
                    }
                    setLastSummary(null);
                    setJustUpdatedOrder(false);
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'clear_list')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleCopyShareableLink()}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
                >
                  {copiedShareLink ? (
                    <Check
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Link2
                      className="h-4 w-4 text-orange-700 dark:text-orange-300"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {copiedShareLink ? 'Link Copied!' : 'Copy Shareable Link'}
                  </span>
                </button>

                <a
                  href={whatsappShareHref}
                  target={shareUrl ? '_blank' : undefined}
                  rel={shareUrl ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (!shareUrl) {
                      e.preventDefault();
                      onNotify('Add at least one item to your shopping list first.');
                    }
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                >
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.15-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
                  </svg>
                  <span>Send via WhatsApp</span>
                </a>
              </div>
            </div>

            {lastSummary && (
              <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs text-zinc-700 dark:text-zinc-300">
                {lastSummary.note ? (
                  <p className="font-medium">{lastSummary.note}</p>
                ) : (
                  <p className="font-medium">
                    Matched {lastSummary.matched} item
                    {lastSummary.matched === 1 ? '' : 's'} and added to My Order.
                  </p>
                )}
                {lastSummary.missed.length > 0 && (
                  <p className="mt-1 text-amber-800 dark:text-amber-400">
                    Not on special right now: {lastSummary.missed.join(', ')} (you
                    can still add them manually in My Order).
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Where to shop comparison */}
        <div className="lg:col-span-7">
          <section
            id="where-to-shop-section"
            ref={whereToShopRef}
            className="h-full flex flex-col justify-between scroll-mt-20 rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none"
          >
            <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Store
                    className="h-5 w-5 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <span>{t(language, 'where_to_shop')}</span>
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {t(language, 'where_to_shop_hint')}
                </p>
              </div>
              {orderCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  <span>
                    {t(language, 'open_order')} ({orderCount})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {justUpdatedOrder && orderCount > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Order updated ({orderCount}{' '}
                    {orderCount === 1 ? 'item' : 'items'} · {formatZar(spent)})
                  </span>
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById('nearest-shops-section')
                        ?.scrollIntoView({behavior: 'smooth', block: 'start'})
                    }
                    className="inline-flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200 hover:underline"
                  >
                    <span>Nearest branches</span>
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('order')}
                    className="font-bold text-orange-700 dark:text-orange-300 hover:underline"
                  >
                    View Order →
                  </button>
                </div>
              </div>
            )}

            {/* Loyalty Cards & Extra-Store Stop Cost */}
            <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-3.5 space-y-3">
              <div>
                <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  Your loyalty cards (basket uses prices you qualify for)
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {LOYALTY_CARDS.map((card) => {
                    const checked = ownedCards.includes(card.key);
                    return (
                      <button
                        key={card.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => onToggleCard(card.key)}
                        className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                          checked
                            ? card.activeClass
                            : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                            checked
                              ? 'bg-current/15'
                              : 'bg-zinc-200/80 dark:bg-zinc-800'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 truncate">{card.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div>
                  <label
                    htmlFor="extra-store-cost-input"
                    className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
                  >
                    Extra store stop cost
                  </label>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Only split baskets when savings beat this petrol &amp; time allowance
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {EXTRA_STOP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onCostPerExtraStoreChange(preset)}
                      className={`h-8 rounded-lg px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                        costPerExtraStore === preset
                          ? 'bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100'
                      }`}
                    >
                      R{preset}
                    </button>
                  ))}
                  <div className="inline-flex h-8 items-center rounded-lg bg-white dark:bg-zinc-900 px-2 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none focus-within:ring-2 focus-within:ring-orange-600">
                    <span className="font-mono text-xs text-zinc-500 mr-0.5">R</span>
                    <input
                      id="extra-store-cost-input"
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
                      aria-label="Custom extra store stop cost in Rand"
                      className="w-12 bg-transparent font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {needs.length === 0 ? (
              <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-6 text-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  No items compared yet
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Add items on the left or tap a starter list to compare Checkers,
                  Pick n Pay, Shoprite, Woolworths, and Makro prices.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {/* Exact Basket Optimiser Across Store Combinations */}
                <div className="rounded-xl bg-orange-50/80 dark:bg-orange-950/25 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Split
                        className="h-4 w-4 text-orange-700 dark:text-orange-300"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {t(language, 'split_breakdown_title')}
                      </span>
                    </div>
                    <span className="font-mono text-base font-bold text-orange-800 dark:text-orange-300 tabular-nums">
                      {formatZar(basketSplit.splitTotal)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-zinc-700 dark:text-zinc-300">
                    {basketSplit.recommendedIsSplit
                      ? `Split saves ${formatZar(basketSplit.savedVsBestSingle)} vs ${basketSplit.bestSingleLabel} (${formatZar(basketSplit.bestSingleTotal)}) — net saving ${formatZar(basketSplit.netSavingVsBestSingle)} after R${costPerExtraStore} extra-stop allowance.`
                      : basketSplit.rawSavedVsBestSingle > 0 && needs.length > 1
                        ? `1-stop at ${basketSplit.bestSingleLabel} wins: multi-store raw saving is only ${formatZar(basketSplit.rawSavedVsBestSingle)}, below your R${costPerExtraStore} extra store stop cost.`
                        : `Best total across ${basketSplit.storeCountUsed} ${basketSplit.storeCountUsed === 1 ? 'store' : 'stores'}.`}
                  </p>

                  {/* Side-by-side 1-Stop (with Auto-Subs) vs Multi-Store Split (+ Travel) */}
                  {bestOneStopWithSubs && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(() => {
                        const splitWithTravel =
                          basketSplit.splitTotal + basketSplit.penaltyCost;
                        const oneStopWins =
                          bestOneStopWithSubs.totalWithSubstitutes <=
                          splitWithTravel + 0.01;
                        return (
                          <>
                            <div
                              className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                                oneStopWins
                                  ? 'bg-emerald-50/95 dark:bg-emerald-950/35'
                                  : 'bg-white dark:bg-zinc-900 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                                    1-Stop · {bestOneStopWithSubs.label}
                                  </span>
                                  {oneStopWins && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                      Best net
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  {formatZar(
                                    bestOneStopWithSubs.totalWithSubstitutes
                                  )}
                                </p>
                                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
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
                                  setJustUpdatedOrder(true);
                                  onNavigate('order');
                                }}
                                className="min-h-[36px] rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 whitespace-nowrap"
                              >
                                Shop 1-stop at {bestOneStopWithSubs.label}
                              </button>
                            </div>

                            <div
                              className={`flex flex-col justify-between gap-2 rounded-xl p-3 ${
                                !oneStopWins
                                  ? 'bg-emerald-50/95 dark:bg-emerald-950/35'
                                  : 'bg-white dark:bg-zinc-900 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                                    Split · {basketSplit.storeCountUsed}{' '}
                                    {basketSplit.storeCountUsed === 1
                                      ? 'store'
                                      : 'stores'}
                                  </span>
                                  {!oneStopWins && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                      Best net
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                  {formatZar(splitWithTravel)}
                                </p>
                                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                                  {formatZar(basketSplit.splitTotal)} goods +{' '}
                                  {formatZar(basketSplit.penaltyCost)} travel
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectMode('mix');
                                  setJustUpdatedOrder(true);
                                  onNotify('Split basket applied to My Order!');
                                  onNavigate('order');
                                }}
                                className="min-h-[36px] rounded-lg bg-orange-700 px-3 text-xs font-semibold text-white hover:bg-orange-800 whitespace-nowrap"
                              >
                                {t(language, 'apply_split')}
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {basketSplit.buckets.map((b) => (
                      <div
                        key={b.store}
                        className="rounded-xl bg-white dark:bg-zinc-900 p-3 shadow-[0_1px_4px_rgba(15,23,42,0.05)] dark:shadow-none"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <ShopLogo store={b.store} size="sm" />
                          <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatZar(b.subtotal)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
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

                  {!bestOneStopWithSubs && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMode('mix');
                          setJustUpdatedOrder(true);
                          onNotify('Split basket applied to My Order!');
                          onNavigate('order');
                        }}
                        className="min-h-[38px] rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
                      >
                        {t(language, 'apply_split')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Xtra Savings vs Smart Shopper vs WRewards vs Makro mCard */}
                {(() => {
                  const xtraBest = Math.max(
                    0,
                    ...comparison.rows
                      .filter((r) => r.loyaltyProgram === 'Xtra Savings')
                      .map((r) => r.loyaltySaved)
                  );
                  const smartBest = Math.max(
                    0,
                    ...comparison.rows
                      .filter((r) => r.loyaltyProgram === 'Smart Shopper')
                      .map((r) => r.loyaltySaved)
                  );
                  const wRewardsBest = Math.max(
                    0,
                    ...comparison.rows
                      .filter((r) => r.loyaltyProgram === 'WRewards')
                      .map((r) => r.loyaltySaved)
                  );
                  const makroBest = Math.max(
                    0,
                    ...comparison.rows
                      .filter((r) => r.loyaltyProgram === 'Makro mCard')
                      .map((r) => r.loyaltySaved)
                  );
                  return (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                            Xtra Savings
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Checkers &amp; Shoprite specials
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold text-teal-800 dark:text-teal-300 tabular-nums text-right">
                          {xtraBest > 0
                            ? `Saves you ${formatZar(xtraBest)}`
                            : 'Active on specials'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-blue-800 dark:text-blue-300">
                            Smart Shopper
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Pick n Pay specials
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold text-blue-800 dark:text-blue-300 tabular-nums text-right">
                          {smartBest > 0
                            ? `Saves you ${formatZar(smartBest)}`
                            : 'Active on specials'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/60 px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                            WRewards
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Woolworths specials
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold text-zinc-800 dark:text-zinc-200 tabular-nums text-right">
                          {wRewardsBest > 0
                            ? `Saves you ${formatZar(wRewardsBest)}`
                            : 'Active on specials'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                            Makro mCard
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Makro specials
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold text-sky-800 dark:text-sky-300 tabular-nums text-right">
                          {makroBest > 0
                            ? `Saves you ${formatZar(makroBest)}`
                            : 'Active on specials'}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* Mix & Match Option */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectMode('mix');
                    setJustUpdatedOrder(true);
                    onNotify('Cheapest mix-and-match basket loaded in My Order');
                    onNavigate('order');
                  }}
                  className={`flex w-full items-start gap-3.5 rounded-xl p-4 text-left transition-colors ${
                    mode === 'mix'
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                      : 'bg-zinc-50 dark:bg-zinc-950/50 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {mode === 'mix' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {t(language, 'mix_match')}
                      </span>
                      <span className="shrink-0 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatZar(comparison.mixTotal)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {t(language, 'mix_match_hint')}
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 whitespace-nowrap">
                        <span>Open order</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>

                {/* Single Store Options */}
                {comparison.rows.map((row) => {
                  const selected = mode === row.store;
                  const isBestSingle =
                    bestSingleShop && bestSingleShop.store === row.store;
                  const info = getShopInfo(row.store);
                  const fresh = getShopFreshness(catalogueMeta?.shops[row.store]);

                  return (
                    <div
                      key={row.store}
                      onClick={() => {
                        onSelectMode(row.store);
                        setJustUpdatedOrder(true);
                        onNotify(`Loaded ${row.label} items in My Order`);
                        onNavigate('order');
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectMode(row.store);
                          setJustUpdatedOrder(true);
                          onNotify(`Loaded ${row.label} items in My Order`);
                          onNavigate('order');
                        }
                      }}
                      className={`flex w-full items-start gap-3.5 rounded-xl p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                          : 'bg-zinc-50 dark:bg-zinc-950/50 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {selected ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <ShopLogo store={row.store} size="md" />
                            <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                              Only {row.label}
                            </span>
                            {info.limitedSelection && (
                              <span className="rounded-md bg-amber-100/80 dark:bg-amber-950/40 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap">
                                Limited items · more soon
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatZar(row.total)}
                          </span>
                        </div>

                        {info.limitedSelection && info.limitedNote && (
                          <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                            {info.limitedNote}
                          </p>
                        )}

                        {isBestSingle && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <Sparkles
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Lowest 1-stop total</span>
                          </p>
                        )}

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span
                            className={
                              row.missing.length > 0
                                ? 'text-amber-800 dark:text-amber-400'
                                : 'text-zinc-600 dark:text-zinc-400'
                            }
                          >
                            {row.missing.length > 0
                              ? `Missing ${row.missing.length}: ${row.missing.join(', ')}`
                              : `Has all ${row.totalNeeds} items on your list`}
                          </span>
                          <span
                            aria-hidden="true"
                            className="text-zinc-300 dark:text-zinc-700"
                          >
                            ·
                          </span>
                          <span
                            className={
                              fresh.ended
                                ? 'font-semibold text-red-700 dark:text-red-400'
                                : fresh.expiringSoon
                                  ? 'font-semibold text-amber-700 dark:text-amber-300'
                                  : 'text-zinc-500 dark:text-zinc-400'
                            }
                          >
                            {fresh.label}
                          </span>
                          {(row.sizeMismatchCount ?? 0) > 0 && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-zinc-300 dark:text-zinc-700"
                              >
                                ·
                              </span>
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                {row.sizeMismatchCount} diff size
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
                            {row.loyaltyProgram} saves you{' '}
                            {formatZar(row.loyaltySaved)}
                          </p>
                        )}

                        {row.potentialCardSavings > 0 && row.requiredCard && (
                          <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                            Tick {row.loyaltyProgram} above to save{' '}
                            {formatZar(row.potentialCardSavings)}
                          </p>
                        )}

                        {row.comboWins.length > 0 && (
                          <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Multi-buy / combo deals on:{' '}
                            {row.comboWins.slice(0, 3).join(', ')}
                          </p>
                        )}

                        {row.substitutes.length > 0 && (
                          <div className="mt-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 p-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                              <span>
                                Suggested unit-price substitutes at {row.label}:
                              </span>
                              <span className="font-mono tabular-nums">
                                Est. with substitutes:{' '}
                                {formatZar(row.totalWithSubstitutes)}
                              </span>
                            </div>
                            {row.substitutes.slice(0, 3).map((sub) => (
                              <div
                                key={`${row.store}-${sub.needId}-${sub.product.id}`}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300"
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  <span className="text-zinc-500 dark:text-zinc-400">
                                    {sub.needName}:
                                  </span>{' '}
                                  <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {sub.product.name}
                                  </strong>{' '}
                                  {sub.unitDisplay && (
                                    <span className="text-[11px] text-zinc-500">
                                      ({sub.unitDisplay})
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-xs font-semibold tabular-nums">
                                    {formatZar(sub.costForQty)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onApplySubstitute(sub.needId, sub.product);
                                    }}
                                    className="min-h-[28px] rounded-lg bg-orange-700 px-2 text-[11px] font-semibold text-white hover:bg-orange-800"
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
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-orange-700 dark:hover:text-orange-300 underline-offset-4 hover:underline"
                          >
                            <span>Visit {row.label} specials</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 dark:text-orange-300 whitespace-nowrap">
                            <span>Open {row.label} order</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <p className="pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Prices updated {catalogueMeta?.updated || 'recently'} · May
                  differ in store. Retailer names identify whose price is shown;
                  rankings follow basket &amp; unit cost (any sponsored items
                  would be labeled and never alter ranking).
                </p>
              </div>
            )}
            </div>

            {/* SPAR Coming Soon Teaser */}
            <div className="mt-5 pt-4">
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                {t(language, 'coming_soon_retailers')}
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMING_SOON_SHOPS.map((shop) => (
                  <div
                    key={shop.key}
                    className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        style={{backgroundColor: shop.accentColor}}
                        className="inline-flex h-7 min-w-[2rem] items-center justify-center rounded-md px-2 text-[11px] font-bold text-white"
                      >
                        {shop.shortLabel}
                      </span>
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {shop.label}
                      </span>
                    </div>
                    <span className="font-semibold text-orange-700 dark:text-orange-300">
                      {t(language, 'coming_soon')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Matched Items Preview (Full width on desktop) */}
      {needs.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Matched specials ({needs.length})
            </h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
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
                    className="flex items-center justify-between rounded-xl bg-zinc-50 dark:bg-zinc-950/50 px-3 py-2.5 text-xs text-zinc-500 dark:text-zinc-400"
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
                  className="flex min-h-[64px] w-full flex-col justify-between gap-2 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/50 px-3 py-2.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="flex w-full items-center justify-between gap-3 text-left"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ItemTile
                        name={item.name}
                        category={item.category}
                        store={item.store}
                        image={item.image}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {qty > 1 ? `${qty} × ` : ''}
                          {item.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <ShopLogo store={item.store} size="sm" />
                          <span>for &ldquo;{n.need}&rdquo;</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-orange-700 dark:text-orange-300">
                            {item.aisle}
                          </span>
                          {item.unitDisplay && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{item.unitDisplay}</span>
                            </>
                          )}
                          {item.multiBuy ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {item.multiBuy.qty} for {formatZar(item.multiBuy.bundlePrice)}
                              </span>
                            </>
                          ) : (
                            item.combo.isCombo &&
                            item.combo.saving > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                  {item.combo.badgeText}
                                </span>
                              </>
                            )
                          )}
                          {hasCardDeal && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-teal-700 dark:text-teal-400">
                                {ownedCards.includes(item.card!)
                                  ? 'Card price'
                                  : 'Card promo available'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatZar(calc.cost)}
                      </p>
                      {qty > 1 && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatZar(effUnit)} each
                        </p>
                      )}
                    </div>
                  </button>
                  {(sizeMismatch || nudge) && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-12">
                      {sizeMismatch && (
                        <span className="rounded-md bg-amber-100/90 dark:bg-amber-950/45 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                          {sizeMismatch}
                        </span>
                      )}
                      {nudge && (
                        <button
                          type="button"
                          onClick={() => onUpdateNeedQty(n.id, nudge.addQty)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-emerald-100/90 dark:bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 transition-colors tabular-nums"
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
      )}

      {/* Quick Single-Item Price Checker (Full width on desktop) */}
      <section
        ref={quickItemRef}
        className="rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none scroll-mt-16"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Search
                className="h-4 w-4 text-orange-700 dark:text-orange-300"
                aria-hidden="true"
              />
              <span>{t(language, 'quick_item_title')}</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              {t(language, 'quick_item_hint')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SINGLE_ITEM_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onSingleQueryChange(example)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  singleQuery.toLowerCase() === example.toLowerCase()
                    ? 'bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300'
                    : 'bg-zinc-100 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                }`}
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="mt-3 relative flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={singleQuery}
              onChange={(e) => onSingleQueryChange(e.target.value)}
              placeholder="Search one item (e.g. 30 eggs, boerewors, Albany bread, chakalaka)"
              aria-label="Quick single-item price search"
              className="min-h-[44px] w-full rounded-xl bg-zinc-100/90 dark:bg-zinc-950 pl-10 pr-10 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40"
            />
            {singleQuery && (
              <button
                type="button"
                onClick={() => onSingleQueryChange('')}
                aria-label="Clear single item search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenBarcodeScanner}
            aria-label="Scan barcode for 5-store price check"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-3.5 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:bg-orange-100 dark:hover:bg-orange-950/65 transition-colors whitespace-nowrap"
          >
            <ScanBarcode className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Scan barcode</span>
            <span className="sm:hidden">Scan</span>
          </button>
        </form>

        {singleResult && (
          <div className="mt-4 space-y-3">
            {singleResult.cheapestProduct ? (
              <>
                {/* Top Cheapest Summary Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ShopLogo
                      store={singleResult.cheapestProduct.store}
                      size="md"
                    />
                    <div>
                      <p className="text-[11px] font-bold tracking-wide text-emerald-700 dark:text-emerald-400">
                        Cheapest
                      </p>
                      <p className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        <span className="font-mono">
                          {formatZar(
                            getSingleUnitPrice(
                              singleResult.cheapestProduct,
                              ownedCards
                            )
                          )}
                        </span>
                        {singleResult.cheapestProduct.multiBuy && (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                            {' '}
                            single ({singleResult.cheapestProduct.multiBuy.qty} for{' '}
                            {formatZar(
                              singleResult.cheapestProduct.multiBuy.bundlePrice
                            )}
                            )
                          </span>
                        )}{' '}
                        at {getShopInfo(singleResult.cheapestProduct.store).label}
                      </p>
                      {singleResult.saveVsDearest > 0 && (
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums">
                          Save {formatZar(singleResult.saveVsDearest)} vs dearest
                          store
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSearchList(singleResult.query, needs.length > 0);
                        setJustUpdatedOrder(true);
                        scrollToWhereToShop();
                      }}
                      className="min-h-[40px] rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-none hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
                    >
                      Compare on list
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickAddProduct(singleResult.cheapestProduct!)
                      }
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add to Order</span>
                    </button>
                  </div>
                </div>

                {/* Xtra Savings vs Smart Shopper vs WRewards vs Makro mCard Comparison Strip */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                        Xtra Savings
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Checkers &amp; Shoprite card
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-teal-800 dark:text-teal-300 tabular-nums text-right">
                      {singleResult.xtraSavingsAmount > 0
                        ? `Saves you ${formatZar(singleResult.xtraSavingsAmount)}`
                        : 'No extra card discount'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold text-blue-800 dark:text-blue-300">
                        Smart Shopper
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Pick n Pay card
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-blue-800 dark:text-blue-300 tabular-nums text-right">
                      {singleResult.smartShopperAmount > 0
                        ? `Saves you ${formatZar(singleResult.smartShopperAmount)}`
                        : 'No extra card discount'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/60 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                        WRewards
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Woolworths card
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-zinc-800 dark:text-zinc-200 tabular-nums text-right">
                      {singleResult.wRewardsAmount > 0
                        ? `Saves you ${formatZar(singleResult.wRewardsAmount)}`
                        : 'No extra card discount'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                        Makro mCard
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Makro specials
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-sky-800 dark:text-sky-300 tabular-nums text-right">
                      {singleResult.makroMCardAmount > 0
                        ? `Saves you ${formatZar(singleResult.makroMCardAmount)}`
                        : 'No extra card discount'}
                    </p>
                  </div>
                </div>

                {/* Per-Store Loyalty Offer Breakdown */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {singleResult.perStore.map((row) => {
                    const isCheapest =
                      row.best &&
                      singleResult.cheapestProduct &&
                      row.best.id === singleResult.cheapestProduct.id;
                    const loyalty = getStoreLoyaltyProgram(row.store);
                    const shopInfo = getShopInfo(row.store);
                    const offers = row.best
                      ? [row.best, ...row.alternatives].slice(0, 3)
                      : [];

                    return (
                      <div
                        key={row.store}
                        className={`rounded-xl p-3.5 sm:p-4 ${
                          isCheapest
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/25'
                            : 'bg-zinc-50 dark:bg-zinc-950/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <ShopLogo store={row.store} size="sm" />
                            <span
                              className={`text-xs font-bold ${loyalty.textClass}`}
                            >
                              {loyalty.name}
                            </span>
                            {shopInfo.limitedSelection && (
                              <span className="rounded-md bg-amber-100/80 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                Limited items · more soon
                              </span>
                            )}
                            {isCheapest && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-zinc-300 dark:text-zinc-700"
                                >
                                  ·
                                </span>
                                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                  Cheapest
                                </span>
                              </>
                            )}
                            {row.sizeNote && (
                              <span className="rounded-md bg-amber-100/80 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                {row.sizeNote}
                              </span>
                            )}
                          </div>
                          {row.best && (
                            <div className="text-right shrink-0 tabular-nums">
                              <span className="font-mono text-base font-bold text-zinc-900 dark:text-zinc-100">
                                {formatZar(getSingleUnitPrice(row.best, ownedCards))}
                              </span>
                              {row.best.unitDisplay && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                  {row.best.unitDisplay}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {offers.length > 0 ? (
                          <div className="mt-2 flex items-start gap-3.5">
                            <ItemTile
                              name={offers[0].name}
                              category={offers[0].category}
                              store={offers[0].store}
                              image={offers[0].image}
                              size="md"
                            />
                            <div className="min-w-0 flex-1 space-y-2.5">
                              {offers.map((offer) => {
                                const inOrderQty = order[offer.id] || 0;
                                const effPrice = getEffectivePrice(offer, ownedCards);
                                const hasCardDiscount =
                                  Boolean(offer.card && offer.cardPrice < offer.price);
                                const regularEst =
                                  offer.combo.isCombo && offer.combo.saving > 0
                                    ? effPrice + offer.combo.saving
                                    : null;
                                const offerSavingText =
                                  offer.combo.isCombo && offer.combo.saving > 0
                                    ? `${loyalty.name} saves you ${formatZar(offer.combo.saving)} (shelf ~${formatZar(regularEst!)})`
                                    : row.vsDearestSaving > 0 &&
                                        offer.id === row.best?.id
                                      ? `${loyalty.name} saves you ${formatZar(row.vsDearestSaving)} vs dearest`
                                      : `${loyalty.name} special · Now ${formatZar(effPrice)}`;

                                return (
                                  <div
                                    key={offer.id}
                                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <button
                                        type="button"
                                        onClick={() => onOpenProduct(offer.id)}
                                        className="text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-orange-700 dark:hover:text-orange-300 line-clamp-2"
                                      >
                                        {offer.name}
                                      </button>
                                      <p
                                        className={`mt-0.5 text-xs font-semibold tabular-nums ${
                                          offer.combo.saving > 0 ||
                                          (row.vsDearestSaving > 0 &&
                                            offer.id === row.best?.id)
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : loyalty.textClass
                                        }`}
                                      >
                                        {offerSavingText}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                        <span className="font-medium text-orange-700 dark:text-orange-300">
                                          {offer.aisle}
                                        </span>
                                        {offer.unitDisplay && <span>{offer.unitDisplay}</span>}
                                        {hasCardDiscount && (
                                          <span>
                                            Card {formatZar(offer.cardPrice)} · Shelf{' '}
                                            {formatZar(offer.price)}
                                          </span>
                                        )}
                                        {offer.multiBuy ? (
                                          <span>
                                            Multi-buy: {offer.multiBuy.qty} for{' '}
                                            {formatZar(offer.multiBuy.bundlePrice)} (
                                            {formatZar(offer.multiBuy.singlePrice)} each)
                                          </span>
                                        ) : (
                                          offer.combo.isCombo && (
                                            <span>
                                              {offer.combo.packQty} for{' '}
                                              {formatZar(offer.price)} (
                                              {formatZar(offer.combo.unitPrice)} each)
                                            </span>
                                          )
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
                                      <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                                        {formatZar(getSingleUnitPrice(offer, ownedCards))}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onOpenProduct(offer.id)}
                                        className="min-h-[36px] rounded-lg bg-white dark:bg-zinc-900 px-2.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                      >
                                        View
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onQuickAddProduct(offer)}
                                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                                          inOrderQty > 0
                                            ? 'bg-emerald-700 text-white'
                                            : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200'
                                        }`}
                                      >
                                        {inOrderQty > 0 ? (
                                          <>
                                            <Check
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                            <span>({inOrderQty})</span>
                                          </>
                                        ) : (
                                          <>
                                            <Plus
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                            <span>Add</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                            No matching special listed at {row.label}
                            {shopInfo.limitedSelection
                              ? ' right now (limited range loaded — more coming soon).'
                              : ''}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Prices updated {catalogueMeta?.updated || 'recently'} · May differ in store.
                </p>
              </>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No specials matched &ldquo;{singleQuery}&rdquo;. Try a shorter word
                like &ldquo;eggs&rdquo;, &ldquo;milk&rdquo;, or &ldquo;boerewors&rdquo;.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Row 3: Price Watchlist & Alerts + Nearest Stores side-by-side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-6">
          {/* Price Watchlist & Alerts */}
          <section className="h-full rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <BellRing
                  className="h-4 w-4 text-orange-700 dark:text-orange-300"
                  aria-hidden="true"
                />
                <span>{t(language, 'watchlist_title')}</span>
              </h2>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                {watchedItems.length} watched
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Track essentials and set an optional max Rand target to spot real
              specials automatically.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = watchQuery.trim();
                if (!q) return;
                const parsedTarget = Number(watchTarget);
                onAddWatchQuery(
                  q,
                  parsedTarget > 0 ? parsedTarget : undefined
                );
                setWatchQuery('');
                setWatchTarget('');
              }}
              className="mt-3 flex flex-wrap gap-2 sm:flex-nowrap"
            >
              <input
                type="text"
                value={watchQuery}
                onChange={(e) => setWatchQuery(e.target.value)}
                placeholder="e.g. cooking oil, coffee, nappies"
                aria-label="Item to watch for specials"
                className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40"
              />
              <input
                type="number"
                min={0}
                step={5}
                value={watchTarget}
                onChange={(e) => setWatchTarget(e.target.value)}
                placeholder="Max R"
                aria-label="Target max price in Rand"
                className="min-h-[44px] w-20 rounded-xl bg-zinc-100/90 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-600/40 tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[44px] shrink-0 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
              >
                Watch
              </button>
            </form>

            {watchedItems.length > 0 && (
              <div className="mt-4 space-y-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 p-1.5">
                {watchedItems.map((watched) => {
                  const match = watchlistMatches.find(
                    (m) => m.watch.id === watched.id
                  );
                  const bestProduct = match?.bestProduct;
                  const underTarget = Boolean(match?.underTarget);

                  return (
                    <div
                      key={watched.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-white dark:bg-zinc-900/70 p-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] dark:shadow-none"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {watched.query}
                          </span>
                          {watched.targetPrice !== undefined && (
                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                              ≤ {formatZar(watched.targetPrice)}
                            </span>
                          )}
                          {underTarget && bestProduct && (
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              Deal hit
                            </span>
                          )}
                          {match?.freshness.ended && (
                            <span className="text-[10px] font-semibold text-red-700 dark:text-red-400">
                              {match.freshness.label}
                            </span>
                          )}
                          {!match?.freshness.ended &&
                            match?.freshness.expiringSoon && (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                {match.freshness.label}
                              </span>
                            )}
                        </div>
                        {bestProduct && match ? (
                          <button
                            type="button"
                            onClick={() => onOpenProduct(bestProduct.id)}
                            className="mt-0.5 text-left text-[11px] text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 line-clamp-1"
                          >
                            {getShopInfo(bestProduct.store).label}:{' '}
                            <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                              {formatZar(match.effectivePrice)}
                            </span>
                            {bestProduct.multiBuy
                              ? ` (${bestProduct.multiBuy.qty} for ${formatZar(bestProduct.multiBuy.bundlePrice)})`
                              : ''}{' '}
                            — {bestProduct.name}
                          </button>
                        ) : (
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            No active special matched yet
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveWatchId(watched.id)}
                        aria-label={`Remove ${watched.query} from watchlist`}
                        className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Nearest Stores Locator */}
        <div className="lg:col-span-6">
          <NearbyStoresCard
            language={language}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
            mode={mode}
            activeSplitStores={basketSplit.buckets.map((b) => b.store)}
            onNotify={onNotify}
          />
        </div>
      </div>
    </div>
  );
}
