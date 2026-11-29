import {
  ArrowDown,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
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
  searchSingleItemComparison,
} from '../lib/matcher';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  SavedList,
  ShopComparisonRow,
  ShopMode,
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
  onSmartFill: () => {total: number; dropped: number};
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
      'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300',
  },
  {
    key: 'smart_shopper',
    label: 'Smart Shopper',
    storeHint: 'Pick n Pay',
    activeClass:
      'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300',
  },
  {
    key: 'wrewards',
    label: 'WRewards',
    storeHint: 'Woolworths',
    activeClass:
      'border-zinc-700 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100',
  },
  {
    key: 'boxer',
    label: 'Boxer Specials',
    storeHint: 'Boxer',
    activeClass:
      'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300',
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
  const [lastSummary, setLastSummary] = useState<{
    matched: number;
    missed: string[];
    note?: string;
  } | null>(null);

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

  const basketSplit = useMemo(
    () => computeBasketSplit(needs, byId, ownedCards, costPerExtraStore),
    [needs, byId, ownedCards, costPerExtraStore]
  );

  const watchlistMatches = useMemo(
    () => findWatchlistMatches(watchedItems, catalogue),
    [watchedItems, catalogue]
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
    setJustUpdatedOrder(true);
    setLastSummary({
      matched: needs.length - res.dropped,
      missed: [],
      note:
        left >= 0
          ? `Smart fill fit ${needs.length - res.dropped} items within budget (${formatZar(left)} left).`
          : `Lowest available prices total ${formatZar(res.total)}.`,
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
      onNotify(`R500 monthly essentials matched across Checkers, PnP, Shoprite, Woolworths & Boxer!`);
    }
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Attention-Grabbing Budget & Deal Finder Hero */}
      <section
        aria-labelledby="budget-hero-title"
        className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 dark:bg-zinc-950 text-white p-4 sm:p-6 shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-600 via-amber-500 to-emerald-500"
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 lg:items-center">
          {/* Step 1: Set Budget */}
          <div className="lg:col-span-7 space-y-3 sm:space-y-4">
            <div>
              <p className="text-[11px] sm:text-xs font-medium text-orange-300">
                {catalogue.length.toLocaleString('en-ZA')} SA specials live ·
                Checkers · Pick n Pay · Shoprite · Woolworths · Boxer (limited items)
              </p>
              <h1
                id="budget-hero-title"
                className="mt-1 font-display text-lg sm:text-2xl font-bold tracking-tight text-white text-balance"
              >
                How much is your grocery budget?
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-zinc-300 max-w-xl">
                Set your Rand limit and list to see which supermarket stretches
                your money furthest.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-3 sm:p-4">
              <div className="min-w-0">
                <label
                  htmlFor="hero-budget-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300"
                >
                  <Wallet
                    className="h-3.5 w-3.5 text-orange-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(language, 'budget_title')}</span>
                </label>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-zinc-900/90 px-2.5 py-1 ring-1 ring-zinc-700/80 focus-within:ring-orange-500">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-orange-400 select-none">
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
                    className="w-20 sm:w-28 border-0 bg-transparent p-0 font-mono text-2xl sm:text-3xl font-bold text-white focus:outline-none focus:ring-0 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>

              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[11px] sm:text-xs text-zinc-400">
                  {t(language, 'order_total')}
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-white">
                  {formatZar(spent)}
                </p>
                <p
                  className={`text-[11px] sm:text-xs font-semibold ${
                    overBudget ? 'text-amber-400' : 'text-emerald-400'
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
                        : 'border border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-orange-500 hover:text-white'
                    }`}
                  >
                    {tier.tag} · {tier.label}
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-medium tabular-nums">
                <span className="text-zinc-400">
                  {pct}% {t(language, 'allocated')}
                </span>
                {comparison.rows.length > 1 && bestSingleShop && (
                  <span className="font-semibold text-emerald-400">
                    Cheapest: {bestSingleShop.label} (
                    {formatZar(bestSingleShop.total)})
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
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
          <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5 sm:p-5 space-y-3">
            <div>
              <p className="text-xs font-semibold text-orange-300">
                Quick budget check
              </p>
              <h2 className="mt-0.5 text-base font-bold text-white">
                Tell us what you need
              </h2>
              <p className="mt-1 text-xs text-zinc-300">
                Living on R500 for the month or shopping for a family? Load our
                13-item monthly essentials or type your items below.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleLoadR500Month}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl bg-orange-600 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-orange-500 transition-colors"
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
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-2.5 text-xs font-semibold text-zinc-100 hover:border-orange-500 transition-colors whitespace-nowrap"
                >
                  <ListChecks className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
                  <span>Type my items</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('specials')}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-2.5 text-xs font-semibold text-zinc-100 hover:border-orange-500 transition-colors whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Browse specials</span>
                </button>
              </div>
            </div>

            {bestSingleShop && comparison.rows.length > 1 && (
              <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/40 px-3 py-2 text-xs">
                <p className="font-semibold text-emerald-300 tabular-nums">
                  {bestSingleShop.label} is cheapest right now at{' '}
                  {formatZar(bestSingleShop.total)}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Prices updated {catalogueMeta?.updated || 'recently'} · May differ in store
                </p>
                <button
                  type="button"
                  onClick={scrollToWhereToShop}
                  className="mt-1 font-semibold text-white underline underline-offset-2 hover:text-orange-300"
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
          <section className="h-full flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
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
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-orange-500 whitespace-nowrap shrink-0"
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
            <div className="mt-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                  Saved lists ({savedLists.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewListForm((v) => !v)}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-[11px] font-semibold text-orange-700 dark:text-orange-300 hover:border-orange-500"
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
                          className="h-7 w-28 rounded-lg border border-orange-500 bg-white dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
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
                      className={`inline-flex items-center rounded-lg border text-xs transition-colors ${
                        active
                          ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200 font-semibold'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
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
                    className="h-8 flex-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-orange-600 focus:outline-none"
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
                  className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-orange-500 transition-colors"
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
              className="mt-4 w-full resize-none rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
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
                    className="flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-orange-600 bg-orange-50 dark:bg-orange-950/30 px-3.5 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100"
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
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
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
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t(language, 'clear_list')}</span>
                </button>
              </div>
            </div>

            {lastSummary && (
              <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs text-zinc-700 dark:text-zinc-300">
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
            className="h-full flex flex-col justify-between scroll-mt-20 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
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
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs">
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
            <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3.5 space-y-3">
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
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                          checked
                            ? card.activeClass
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'border-current bg-current/15'
                              : 'border-zinc-300 dark:border-zinc-600'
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 dark:border-zinc-800 pt-2.5">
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
                      className={`h-8 rounded-lg border px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                        costPerExtraStore === preset
                          ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-orange-400'
                      }`}
                    >
                      R{preset}
                    </button>
                  ))}
                  <div className="inline-flex h-8 items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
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
              <div className="mt-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  No items compared yet
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Add items on the left or tap a starter list to compare Checkers,
                  Pick n Pay, Shoprite, Woolworths, and Boxer prices.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {/* Exact Basket Optimiser Across Store Combinations */}
                <div className="rounded-xl border border-orange-200 dark:border-orange-900/50 bg-orange-50/70 dark:bg-orange-950/20 p-4">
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

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {basketSplit.buckets.map((b) => (
                      <div
                        key={b.store}
                        className="rounded-xl border border-orange-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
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
                </div>

                {/* Xtra Savings vs Smart Shopper vs WRewards vs Boxer Specials */}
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
                  const boxerBest = Math.max(
                    0,
                    ...comparison.rows
                      .filter((r) => r.loyaltyProgram === 'Boxer Specials')
                      .map((r) => r.loyaltySaved)
                  );
                  return (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/60 dark:bg-teal-950/25 px-3.5 py-2.5">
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
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 px-3.5 py-2.5">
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
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100/80 dark:bg-zinc-800/50 px-3.5 py-2.5">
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
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] font-bold text-rose-800 dark:text-rose-300">
                            Boxer Specials
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Limited items · more soon
                          </p>
                        </div>
                        <p className="font-mono text-sm font-bold text-rose-800 dark:text-rose-300 tabular-nums text-right">
                          {boxerBest > 0
                            ? `Saves you ${formatZar(boxerBest)}`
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
                  className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                    mode === 'mix'
                      ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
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
                      className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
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
                              <span className="rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap">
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
                          <span className="text-zinc-500 dark:text-zinc-400">
                            {fresh.label}
                          </span>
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
                          <div className="mt-2.5 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-2.5 space-y-1.5">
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
            <div className="mt-5 border-t border-zinc-100 dark:border-zinc-800 pt-4">
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                {t(language, 'coming_soon_retailers')}
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMING_SOON_SHOPS.map((shop) => (
                  <div
                    key={shop.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-700 px-3.5 py-2.5 text-xs"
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
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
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
                    className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-2.5 text-xs text-zinc-500 dark:text-zinc-400"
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
              const effUnit = getEffectivePrice(item, ownedCards);
              const hasCardDeal = Boolean(item.card && item.cardPrice < item.price);

              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onOpenProduct(item.id)}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 px-3 py-2.5 text-left hover:border-orange-500 dark:hover:border-orange-500 transition-colors"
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
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Single-Item Price Checker (Full width on desktop) */}
      <section
        ref={quickItemRef}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 scroll-mt-16"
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
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  singleQuery.toLowerCase() === example.toLowerCase()
                    ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 hover:border-orange-500'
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
              className="min-h-[44px] w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-10 pr-10 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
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
        </form>

        {singleResult && (
          <div className="mt-4 space-y-3">
            {singleResult.cheapestProduct ? (
              <>
                {/* Top Cheapest Summary Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3">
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
                          {formatZar(singleResult.cheapestProduct.combo.unitPrice)}
                        </span>
                        {singleResult.cheapestProduct.combo.isCombo && (
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            {' '}
                            each ({formatZar(singleResult.cheapestProduct.price)} for{' '}
                            {singleResult.cheapestProduct.combo.packQty})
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
                      className="min-h-[40px] rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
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

                {/* Xtra Savings vs Smart Shopper vs WRewards vs Boxer Specials Comparison Strip */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/60 dark:bg-teal-950/25 px-3.5 py-2.5">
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
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 px-3.5 py-2.5">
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
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100/80 dark:bg-zinc-800/50 px-3.5 py-2.5">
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
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold text-rose-800 dark:text-rose-300">
                        Boxer Specials
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Limited items · more soon
                      </p>
                    </div>
                    <p className="font-mono text-sm font-bold text-rose-800 dark:text-rose-300 tabular-nums text-right">
                      {singleResult.boxerSpecialsAmount > 0
                        ? `Saves you ${formatZar(singleResult.boxerSpecialsAmount)}`
                        : 'Flyer promo price'}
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
                        className={`rounded-xl border p-3.5 sm:p-4 ${
                          isCheapest
                            ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/35 dark:bg-emerald-950/20'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800">
                          <div className="flex flex-wrap items-center gap-2">
                            <ShopLogo store={row.store} size="sm" />
                            <span
                              className={`text-xs font-bold ${loyalty.textClass}`}
                            >
                              {loyalty.name}
                            </span>
                            {shopInfo.limitedSelection && (
                              <span className="rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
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
                          </div>
                          {row.best && (
                            <div className="text-right shrink-0 tabular-nums">
                              <span className="font-mono text-base font-bold text-zinc-900 dark:text-zinc-100">
                                {formatZar(getEffectivePrice(row.best, ownedCards))}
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
                          <div className="mt-3 flex items-start gap-3.5">
                            <ItemTile
                              name={offers[0].name}
                              category={offers[0].category}
                              store={offers[0].store}
                              image={offers[0].image}
                              size="md"
                            />
                            <div className="min-w-0 flex-1 divide-y divide-zinc-200/70 dark:divide-zinc-800">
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
                                    className="flex flex-col gap-2 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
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
                                        {formatZar(effPrice)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onOpenProduct(offer.id)}
                                        className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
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
                              ? ' right now (limited Boxer range loaded — more coming soon).'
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
          <section className="h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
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
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
              <input
                type="number"
                min={0}
                step={5}
                value={watchTarget}
                onChange={(e) => setWatchTarget(e.target.value)}
                placeholder="Max R"
                aria-label="Target max price in Rand"
                className="min-h-[44px] w-20 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20 tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[44px] shrink-0 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800 transition-colors"
              >
                Watch
              </button>
            </form>

            {watchedItems.length > 0 && (
              <div className="mt-4 divide-y divide-zinc-200/80 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50">
                {watchedItems.map((watched) => {
                  const match = watchlistMatches.find(
                    (m) => m.watch.id === watched.id
                  );
                  const bestProduct = match?.bestProduct;
                  const underTarget = Boolean(match?.underTarget);

                  return (
                    <div
                      key={watched.id}
                      className="flex items-center justify-between gap-3 p-3"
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
                        </div>
                        {bestProduct ? (
                          <button
                            type="button"
                            onClick={() => onOpenProduct(bestProduct.id)}
                            className="mt-0.5 text-left text-[11px] text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 line-clamp-1"
                          >
                            {getShopInfo(bestProduct.store).label}:{' '}
                            <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                              {formatZar(bestProduct.price)}
                            </span>{' '}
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
                        className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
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
