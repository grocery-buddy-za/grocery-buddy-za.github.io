import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  MapPin,
  Mic,
  Pencil,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {type RefObject, useEffect, useMemo, useState} from 'react';
import {useNearbyStores} from '../../hooks/useNearbyStores';
import {
  readDeliveryRules,
  readFuelPreferences,
  readShoppingTripMode,
  subscribeTrueCostSettings,
  writeFuelPreferences,
  writeShoppingTripMode,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from '../../lib/deliveryRules';
import {
  formatZar,
  formatZarWhole,
  getShopFreshness,
} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {BasketSplitSummary, WatchMatchResult} from '../../lib/insights';
import type {SingleItemSearchResult, SingleItemSortMode} from '../../lib/matcher';
import {
  computeResultsComparison,
  type ResultsComparisonPlan,
} from '../../lib/resultsComparison';
import {TRAVEL_DELIVERY_PRESETS} from '../../lib/saShopper';
import {buildShareFooterLine} from '../../lib/shareLinks';
import type {
  AppView,
  BudgetItemTier,
  BudgetModeConfig,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
  SpendLogEntry,
  SubstituteSuggestion,
  WatchedItem,
} from '../../types/grocery';
import {BudgetModePanel} from '../BudgetModePanel';
import {HomeQuickCompareCard} from '../home/HomeQuickCompareCard';
import {ShopLogo} from '../ShopLogo';
import {TrustLine} from '../TrustLine';
import {CompareRowSkeleton} from '../ViewSkeleton';
import {BuddyWatchlistSection} from './BuddyWatchlistSection';
import {ResultsComparisonDetail} from './ResultsComparisonDetail';

const LOYALTY_CARDS: Array<{
  key: LoyaltyCardKey;
  label: string;
  storeHint: string;
}> = [
  {key: 'xtra', label: 'Xtra Savings', storeHint: 'Checkers & Shoprite'},
  {key: 'smart_shopper', label: 'Smart Shopper', storeHint: 'Pick n Pay'},
  {key: 'wrewards', label: 'WRewards', storeHint: 'Woolworths'},
  {key: 'mcard', label: 'Makro mCard', storeHint: 'Makro'},
  {key: 'better_rewards', label: 'Better Rewards', storeHint: 'Dis-Chem'},
  {key: 'clubcard', label: 'ClubCard', storeHint: 'Clicks'},
];

const BUDGET_TIERS = [
  {amount: 500, tag: 'Tight', label: formatZarWhole(500)},
  {amount: 1000, tag: 'Mid', label: formatZarWhole(1000)},
  {amount: 1500, tag: 'Family', label: formatZarWhole(1500)},
  {amount: 2500, tag: 'Stock-up', label: formatZarWhole(2500)},
] as const;

interface BuddyResultsStepProps {
  language: LanguageCode;
  activeListName: string;
  needs: ListNeed[];
  budget: number;
  spent: number;
  remaining: number;
  pct: number;
  overBudget: boolean;
  mode: ShopMode;
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
  orderCount: number;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  fullCatalogueLoaded?: boolean;
  fullCatalogueError?: string | null;
  onRetryFullCatalogue?: () => void;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  bestSingleShop: ShopComparisonRow | null;
  bestOneStopWithSubs: ShopComparisonRow | null;
  primaryOneStop: ShopComparisonRow | null;
  basketSplit: BasketSplitSummary;
  byId: Map<string, IndexedProduct>;
  watchedItems: WatchedItem[];
  watchlistMatches: WatchMatchResult[];
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  isVoiceSupported: boolean;
  lastSummary: {matched: number; missed: string[]; note?: string} | null;
  showPreferences: boolean;
  onTogglePreferences: () => void;
  showSplitDetails: boolean;
  onToggleSplitDetails: () => void;
  showQuickCheck: boolean;
  onToggleQuickCheck: () => void;
  showMoreTools: boolean;
  onToggleMoreTools: () => void;
  copiedShareLink: boolean;
  shareUrl: string;
  whatsappShareHref: string;
  quickItemRef: RefObject<HTMLDivElement | null>;
  singleQuery: string;
  onSingleQueryChange: (q: string) => void;
  sortedSingleResult: SingleItemSearchResult | null;
  singleSortMode: SingleItemSortMode;
  onSingleSortModeChange: (m: SingleItemSortMode) => void;
  expandedStores: Record<string, boolean>;
  onToggleStoreExpand: (store: string) => void;
  showAllStoreCards: boolean;
  onToggleShowAllStoreCards: () => void;
  onBudgetChange: (next: number) => void;
  onToggleCard: (card: LoyaltyCardKey) => void;
  onCostPerExtraStoreChange: (next: number) => void;
  onSelectMode: (mode: ShopMode) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onApplyStoreWithSubstitutes: (
    store: ShopKey,
    substitutes: SubstituteSuggestion[]
  ) => void;
  onUpdateNeedQty: (needId: string, delta: number) => void;
  onSmartFillClick: () => void;
  onUseRecommendedPlan: (plan?: ResultsComparisonPlan) => void;
  onEditList: () => void;
  onStartQuickList: () => void;
  onResultsVoiceStart: () => void;
  onCopyShareableLink: () => void;
  onAddWatchQuery: (query: string, targetPrice?: number) => void;
  onRemoveWatchId: (id: string) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onCompareOnList: (query: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice: (product: IndexedProduct) => void;
  onNotify: (msg: string) => void;
  budgetConfig?: BudgetModeConfig;
  budgetItemTiers?: Record<string, BudgetItemTier>;
  rejectedBudgetSwapIds?: string[];
  spendingHistory?: SpendLogEntry[];
  onOpenBudgetSetup?: () => void;
  onChangeBudgetItemTier?: (needId: string, tier: BudgetItemTier) => void;
  onToggleRejectBudgetSwap?: (swapId: string) => void;
  onApplyBudgetBasket?: (order: Record<string, number>, savedAmount: number) => void;
  onOpenSettings?: () => void;
}

export function BuddyResultsStep({
  language,
  activeListName,
  needs,
  budget,
  mode,
  ownedCards,
  costPerExtraStore,
  catalogue,
  catalogueMeta,
  catalogueStatus,
  fullCatalogueLoaded = true,
  fullCatalogueError = null,
  onRetryFullCatalogue,
  comparison,
  byId,
  watchedItems,
  watchlistMatches,
  mapsApiKey,
  mapsQuotaExceeded,
  isVoiceSupported,
  lastSummary,
  showPreferences,
  onTogglePreferences,
  showSplitDetails,
  onToggleSplitDetails,
  showQuickCheck,
  onToggleQuickCheck,
  showMoreTools,
  onToggleMoreTools,
  copiedShareLink,
  shareUrl,
  whatsappShareHref,
  quickItemRef,
  singleQuery,
  onSingleQueryChange,
  sortedSingleResult,
  singleSortMode,
  onSingleSortModeChange,
  expandedStores,
  onToggleStoreExpand,
  showAllStoreCards,
  onToggleShowAllStoreCards,
  onBudgetChange,
  onToggleCard,
  onCostPerExtraStoreChange,
  onSelectMode,
  onApplySubstitute,
  onSmartFillClick,
  onUseRecommendedPlan,
  onEditList,
  onStartQuickList,
  onResultsVoiceStart,
  onCopyShareableLink,
  onAddWatchQuery,
  onRemoveWatchId,
  onQuickAddProduct,
  onCompareOnList,
  onNavigate,
  onOpenProduct,
  onReportWrongPrice,
  onNotify,
  budgetConfig,
  budgetItemTiers = {},
  rejectedBudgetSwapIds = [],
  spendingHistory = [],
  onOpenBudgetSetup,
  onChangeBudgetItemTier,
  onToggleRejectBudgetSwap,
  onApplyBudgetBasket,
  onOpenSettings,
}: BuddyResultsStepProps) {
  const {branches, activeArea, requestLocation} = useNearbyStores();
  const [tripMode, setTripMode] = useState<ShoppingTripMode>(() => readShoppingTripMode());
  const [fuel, setFuel] = useState<FuelPreferences>(() => readFuelPreferences());
  const [deliveryRules, setDeliveryRules] = useState<Record<ShopKey, StoreDeliveryRule>>(() =>
    readDeliveryRules()
  );

  useEffect(() => {
    return subscribeTrueCostSettings(() => {
      setTripMode(readShoppingTripMode());
      setFuel(readFuelPreferences());
      setDeliveryRules(readDeliveryRules());
    });
  }, []);

  const branchDistancesKm = useMemo(() => {
    const out: Partial<Record<ShopKey, number | null>> = {};
    for (const b of branches) {
      if (typeof b.distanceKm === 'number' && Number.isFinite(b.distanceKm) && b.distanceKm > 0) {
        out[b.store] = b.distanceKm;
      }
    }
    return out;
  }, [branches]);

  // ONE single calculation powering every heading, card, split verdict, travel label, and budget line.
  const plan = useMemo(
    () =>
      computeResultsComparison({
        needs,
        byId,
        catalogue,
        ownedCards,
        mode: tripMode,
        deliveryRules,
        fuel,
        branchDistancesKm,
        costPerExtraStore,
        comparisonRows: comparison.rows,
      }),
    [
      needs,
      byId,
      catalogue,
      ownedCards,
      tripMode,
      deliveryRules,
      fuel,
      branchDistancesKm,
      costPerExtraStore,
      comparison.rows,
    ]
  );

  const handleTripModeChange = (nextMode: ShoppingTripMode) => {
    setTripMode(nextMode);
    writeShoppingTripMode(nextMode);
  };

  const handleFuelChange = (field: keyof FuelPreferences, value: number) => {
    const next = writeFuelPreferences({...fuel, [field]: value});
    setFuel(next);
  };

  const planTotal = plan.recommendedTotal;
  const planRemaining = Math.round((budget - planTotal) * 100) / 100;
  const planPct = budget > 0 ? Math.min(100, Math.round((planTotal / budget) * 100)) : 0;
  const planOverBudget = budget > 0 && planRemaining < 0;

  const resultsWhatsappShareHref = useMemo(() => {
    if (!shareUrl) return whatsappShareHref;
    const totalPart =
      plan.recommendedStrategy !== 'none'
        ? ` · est. ${formatZar(plan.recommendedTotal)}`
        : '';
    const summaryLabel =
      needs.length > 0
        ? `${activeListName} (${needs.length} item${needs.length === 1 ? '' : 's'}${totalPart})`
        : activeListName;
    return `https://wa.me/?text=${encodeURIComponent(`Check out my Grocery Buddy ZA list — ${summaryLabel}:\n${shareUrl}\n${buildShareFooterLine('list')}`)}`;
  }, [
    activeListName,
    needs.length,
    plan.recommendedStrategy,
    plan.recommendedTotal,
    shareUrl,
    whatsappShareHref,
  ]);

  return (
    <div className="space-y-5">
      {budgetConfig?.enabled &&
        onOpenBudgetSetup &&
        onChangeBudgetItemTier &&
        onToggleRejectBudgetSwap &&
        onApplyBudgetBasket && (
          <BudgetModePanel
            language={language}
            needs={needs}
            config={budgetConfig}
            byId={byId}
            catalogue={catalogue}
            ownedCards={ownedCards}
            tierOverrides={budgetItemTiers}
            rejectedSwapIds={rejectedBudgetSwapIds}
            spendingHistory={spendingHistory}
            preferredMode={mode}
            onOpenSetup={onOpenBudgetSetup}
            onChangeItemTier={onChangeBudgetItemTier}
            onToggleRejectSwap={onToggleRejectBudgetSwap}
            onApplyBudgetBasket={onApplyBudgetBasket}
          />
        )}

      {/* Answer-First Winner Card */}
      <section
        aria-labelledby="results-winner-heading"
        data-testid="results-answer-card"
        className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-7 shadow-[var(--gb-shadow-card)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-medium text-[var(--gb-text-muted)] tabular-nums">
            Your list:{' '}
            <span className="font-semibold text-[var(--gb-text)]">
              {activeListName}
            </span>{' '}
            · {needs.length} {needs.length === 1 ? 'item' : 'items'}
          </p>
          <div className="flex items-center gap-2">
            {isVoiceSupported && (
              <button
                type="button"
                onClick={onResultsVoiceStart}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)] whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Speak list</span>
              </button>
            )}
            <button
              type="button"
              onClick={onEditList}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-3.5 text-xs font-semibold text-[var(--gb-text)] whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit list</span>
            </button>
          </div>
        </div>

        <TrustLine
          language={language}
          catalogueMeta={catalogueMeta}
          fullCatalogueLoaded={fullCatalogueLoaded}
          selectedShop={
            plan.recommendedStrategy === 'single' ? plan.bestSingle?.store || 'all' : 'all'
          }
        />

        {needs.length === 0 ? (
          <div className="rounded-2xl bg-[var(--gb-surface-alt)] p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              Your grocery list is empty right now
            </p>
            <button
              type="button"
              onClick={onStartQuickList}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
            >
              <span>{t(language, 'home_action_quick_list')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : !fullCatalogueLoaded && fullCatalogueError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--gb-surface-alt)] p-6 text-center space-y-3"
          >
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              {fullCatalogueError}
            </p>
            {onRetryFullCatalogue && (
              <button
                type="button"
                onClick={onRetryFullCatalogue}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
              >
                Retry
              </button>
            )}
          </div>
        ) : !fullCatalogueLoaded || (catalogueStatus === 'loading' && catalogue.length <= 30) ? (
          <CompareRowSkeleton />
        ) : (
          <>
            <div className="rounded-2xl bg-[var(--gb-savings-bg)] border border-[var(--gb-savings)]/30 p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="results-verdict-badge"
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{plan.verdictHeadline}</span>
                </span>
                {plan.recommendedStrategy === 'single' && plan.bestSingle && (() => {
                  const fresh = getShopFreshness(catalogueMeta?.shops[plan.bestSingle.store]);
                  return (
                    <span className="text-xs font-medium text-[var(--gb-savings-on-soft)]">
                      {fresh.ended
                        ? plan.bestSingle.matchedCount > 0
                          ? 'Showing extended specials only'
                          : 'New specials coming'
                        : fresh.label}
                    </span>
                  );
                })()}
              </div>

              {plan.recommendedStrategy !== 'none' ? (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      {plan.recommendedStores.map((store) => (
                        <ShopLogo key={store} store={store} size="md" />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <h1
                        id="results-winner-heading"
                        className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--gb-text)] leading-tight"
                      >
                        {plan.recommendedStoreLabels.join(' + ')}
                      </h1>
                      <p
                        data-testid="results-items-found"
                        className="text-xs sm:text-sm font-medium text-[var(--gb-text-secondary)] tabular-nums"
                      >
                        {plan.recommendedItemsFound} of {plan.totalNeeds} items found
                      </p>
                    </div>
                  </div>
                  <div className="text-right ml-auto">
                    <p
                      data-testid="results-recommended-total"
                      className="gb-price text-3xl font-bold text-[var(--gb-text)] tabular-nums"
                    >
                      {formatZar(plan.recommendedTotal)}
                    </p>
                    <p
                      data-testid="results-travel-note"
                      className="text-xs text-[var(--gb-text-secondary)] tabular-nums"
                    >
                      {plan.recommendedTravelLabel}
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <h1
                    id="results-winner-heading"
                    className="font-display text-xl font-bold text-[var(--gb-text)]"
                  >
                    No matching specials found
                  </h1>
                  <p className="text-xs text-[var(--gb-text-secondary)]">
                    Try simpler names like milk, bread, eggs.
                  </p>
                </div>
              )}

              {plan.recommendedStrategy !== 'none' && (
                <p className="text-xs sm:text-sm text-[var(--gb-text-secondary)] tabular-nums">
                  {plan.verdictSubline}
                </p>
              )}

              {budget > 0 && plan.recommendedStrategy !== 'none' && (
                <p
                  className={`text-xs font-semibold tabular-nums ${
                    planOverBudget
                      ? 'text-[var(--gb-warning)]'
                      : 'text-[var(--gb-savings-on-soft)]'
                  }`}
                >
                  {planOverBudget
                    ? `${formatZar(Math.abs(planRemaining))} over ${formatZarWhole(budget)} budget`
                    : `${formatZar(planRemaining)} left in ${formatZarWhole(budget)} budget`}
                </p>
              )}
            </div>

            {plan.travelBasis === 'extra_stop' && needs.length > 1 && (
              <div className="space-y-1.5">
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Extra-stop cost presets"
                >
                  <span className="text-xs font-medium text-[var(--gb-text-muted)] mr-0.5 tabular-nums">
                    Extra-stop cost
                    {TRAVEL_DELIVERY_PRESETS.some((p) => p.amount === plan.costPerExtraStore)
                      ? ':'
                      : ` (${formatZarWhole(plan.costPerExtraStore)}):`}
                  </span>
                  {TRAVEL_DELIVERY_PRESETS.map((preset) => {
                    const active = plan.costPerExtraStore === preset.amount;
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
                            : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(lastSummary?.note || (lastSummary && lastSummary.missed.length > 0)) && (
              <div className="space-y-1">
                {lastSummary?.note && (
                  <p className="text-xs font-medium text-[var(--gb-savings)]">
                    {lastSummary.note}
                  </p>
                )}
                {lastSummary && lastSummary.missed.length > 0 && (
                  <p className="text-xs text-[var(--gb-warning)]">
                    Not on special right now: {lastSummary.missed.join(', ')} (you
                    can add them manually in My Order).
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => onUseRecommendedPlan(plan)}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--gb-brand)] px-5 py-3 text-sm sm:text-base font-semibold text-white shadow-xs hover:bg-[var(--gb-brand-hover)] active:scale-[0.99] transition-all whitespace-nowrap"
              >
                <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Use this plan</span>
              </button>

              <button
                type="button"
                data-testid="see-comparison-toggle"
                onClick={onToggleSplitDetails}
                aria-expanded={showSplitDetails}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--gb-text)] hover:opacity-90 transition-colors whitespace-nowrap"
              >
                <span>{showSplitDetails ? 'Hide comparison' : 'See comparison'}</span>
                {showSplitDetails ? (
                  <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onTogglePreferences}
                  aria-expanded={showPreferences}
                  className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand-on-soft)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {showPreferences
                      ? 'Hide budget & loyalty cards'
                      : 'Change budget or loyalty cards'}
                  </span>
                </button>
                {onOpenBudgetSetup && (
                  <button
                    type="button"
                    data-testid="buddy-results-budget-btn"
                    onClick={onOpenBudgetSetup}
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[var(--gb-brand-on-soft)] hover:underline"
                  >
                    <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {budgetConfig?.enabled
                        ? t(language, 'budget_mode_edit')
                        : t(language, 'budget_mode_setup')}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="share-list-link-btn"
                  onClick={onCopyShareableLink}
                  className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand-on-soft)]"
                >
                  {copiedShareLink ? (
                    <Check
                      className="h-3.5 w-3.5 text-[var(--gb-savings)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedShareLink ? 'Copied!' : 'Share list link'}</span>
                </button>

                <a
                  href={resultsWhatsappShareHref}
                  target={shareUrl ? '_blank' : undefined}
                  rel={shareUrl ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (!shareUrl) {
                      e.preventDefault();
                      onNotify('Add at least one item first.');
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[var(--gb-savings)] hover:underline"
                >
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Budget & Loyalty Preferences Drawer */}
      {showPreferences && (
        <section
          aria-label="Budget, loyalty cards and store stop preferences"
          className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-6 shadow-[var(--gb-shadow-card)] space-y-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="hero-budget-input"
                className="flex items-center gap-1.5 text-sm font-bold text-[var(--gb-text)]"
              >
                <Wallet
                  className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                  aria-hidden="true"
                />
                <span>{t(language, 'budget_title')}</span>
              </label>
              <button
                type="button"
                onClick={onSmartFillClick}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t(language, 'fit_budget')}</span>
              </button>
            </div>

            <div className="rounded-xl bg-[var(--gb-surface-alt)] p-3.5 sm:p-4 space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gb-surface)] px-3 py-1.5 focus-within:ring-2 focus-within:ring-[var(--gb-brand)]">
                <span className="gb-price text-2xl font-bold select-none text-[var(--gb-brand)]">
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
                  className="w-28 sm:w-36 border-0 bg-transparent p-0 gb-price text-2xl font-bold focus:outline-none focus:ring-0 tabular-nums text-[var(--gb-text)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums">
                <span className="text-[var(--gb-text-secondary)]">
                  Recommended plan total:{' '}
                  <strong className="gb-price font-semibold text-[var(--gb-text)]">
                    {formatZar(planTotal)}
                  </strong>{' '}
                  ({planPct}% {t(language, 'allocated')})
                </span>
                <span
                  className={`font-semibold ${
                    planOverBudget
                      ? 'text-[var(--gb-warning)]'
                      : 'text-[var(--gb-savings)]'
                  }`}
                >
                  {planOverBudget
                    ? `${formatZar(Math.abs(planRemaining))} ${t(language, 'over_budget')}`
                    : `${formatZar(planRemaining)} ${t(language, 'remaining')}`}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gb-border)]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    planOverBudget ? 'bg-[var(--gb-warning)]' : 'bg-[var(--gb-savings)]'
                  }`}
                  style={{width: `${planPct}%`}}
                />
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
                    className={`min-h-[44px] rounded-xl px-2.5 py-2 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap text-center ${
                      active
                        ? 'bg-[var(--gb-brand)] text-white shadow-xs'
                        : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
                    }`}
                  >
                    {tier.tag} · {tier.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <p className="text-xs font-bold text-[var(--gb-text)]">
                Your loyalty cards (basket uses prices you qualify for)
              </p>
              <p className="text-xs text-[var(--gb-text-muted)]">
                Free store cards across all 8 SA shops
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LOYALTY_CARDS.map((card) => {
                const checked = ownedCards.includes(card.key);
                return (
                  <button
                    key={card.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => onToggleCard(card.key)}
                    className={`flex min-h-[48px] items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      checked
                        ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                        : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-muted)]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                        checked ? 'bg-[var(--gb-brand)] text-white' : 'bg-[var(--gb-border)]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate">{card.label}</span>
                      <span className="block truncate text-xs font-medium opacity-75">
                        {card.storeHint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {showSplitDetails && needs.length > 0 && (
        <ResultsComparisonDetail
          language={language}
          plan={plan}
          needs={needs}
          mode={mode}
          ownedCards={ownedCards}
          comparisonRows={comparison.rows}
          byId={byId}
          catalogueMeta={catalogueMeta}
          activeArea={activeArea}
          mapsApiKey={mapsApiKey}
          mapsQuotaExceeded={mapsQuotaExceeded}
          onTripModeChange={handleTripModeChange}
          onFuelChange={handleFuelChange}
          onCostPerExtraStoreChange={onCostPerExtraStoreChange}
          onRequestLocation={() => void requestLocation(onNotify)}
          onToggleCard={onToggleCard}
          onSelectMode={onSelectMode}
          onApplySubstitute={onApplySubstitute}
          onQuickAddProduct={onQuickAddProduct}
          onNavigate={onNavigate}
          onOpenProduct={onOpenProduct}
          onReportWrongPrice={onReportWrongPrice}
          onOpenSettings={onOpenSettings}
          onNotify={onNotify}
        />
      )}

      {/* Secondary Tool Triggers */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onToggleQuickCheck}
          aria-expanded={showQuickCheck}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)]"
        >
          <Search
            className="h-3.5 w-3.5 text-[var(--gb-brand-on-soft)]"
            aria-hidden="true"
          />
          <span>{t(language, 'quick_item_title')}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMoreTools}
          aria-expanded={showMoreTools}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)]"
        >
          <MapPin
            className="h-3.5 w-3.5 text-[var(--gb-brand-on-soft)]"
            aria-hidden="true"
          />
          <span>
            {needs.length > 0
              ? 'Watchlist'
              : 'Watchlist & nearest shops'}
          </span>
        </button>
      </div>

      {showQuickCheck && (
        <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 space-y-3">
          <div ref={quickItemRef} className="scroll-mt-20 space-y-3">
            <h2 className="text-base font-bold text-[var(--gb-text)] flex items-center gap-2">
              <Search
                className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'quick_item_title')}</span>
            </h2>
            <input
              type="text"
              value={singleQuery}
              onChange={(e) => onSingleQueryChange(e.target.value)}
              placeholder="Search item (e.g. 2l milk)"
              aria-label="Quick single-item price search"
              className="min-h-[48px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 text-sm text-[var(--gb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
            {sortedSingleResult && (
              <HomeQuickCompareCard
                language={language}
                query={singleQuery}
                result={sortedSingleResult}
                catalogueMeta={catalogueMeta}
                ownedCards={ownedCards}
                sortMode={singleSortMode}
                onSortModeChange={onSingleSortModeChange}
                onToggleCard={onToggleCard}
                showAllStoreCards={showAllStoreCards}
                onToggleShowAllStoreCards={onToggleShowAllStoreCards}
                expandedStores={expandedStores}
                onToggleStoreExpand={onToggleStoreExpand}
                onQuickAddProduct={onQuickAddProduct}
                onCompareOnList={onCompareOnList}
                onOpenProduct={onOpenProduct}
                onReportWrongPrice={onReportWrongPrice}
              />
            )}
          </div>
        </section>
      )}

      {showMoreTools && (
        <BuddyWatchlistSection
          language={language}
          watchedItems={watchedItems}
          watchlistMatches={watchlistMatches}
          mapsApiKey={mapsApiKey}
          mapsQuotaExceeded={mapsQuotaExceeded}
          mode={mode}
          activeSplitStores={plan.recommendedStores}
          onAddWatchQuery={onAddWatchQuery}
          onRemoveWatchId={onRemoveWatchId}
          onOpenProduct={onOpenProduct}
          onNotify={onNotify}
          showNearbyStores={needs.length === 0}
        />
      )}
    </div>
  );
}
