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
import {type RefObject} from 'react';
import {
  formatZar,
  formatZarWhole,
  getShopFreshness,
} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {BasketSplitSummary, WatchMatchResult} from '../../lib/insights';
import type {SingleItemSearchResult, SingleItemSortMode} from '../../lib/matcher';
import {TRAVEL_DELIVERY_PRESETS} from '../../lib/saShopper';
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
import {NearbyStoresCard} from '../NearbyStoresCard';
import {ShopLogo} from '../ShopLogo';
import {TrustLine} from '../TrustLine';
import {CompareRowSkeleton} from '../ViewSkeleton';
import {WhereToBuyCard} from '../WhereToBuyCard';
import {BuddySplitAndStores} from './BuddySplitAndStores';
import {BuddyWatchlistSection} from './BuddyWatchlistSection';
import {TopSplitSummaryCard} from './TopSplitSummaryCard';
import {TrueCostSection} from './TrueCostSection';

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
  onUseRecommendedPlan: () => void;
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
  spent,
  remaining,
  pct,
  overBudget,
  mode,
  ownedCards,
  costPerExtraStore,
  orderCount,
  catalogue,
  catalogueMeta,
  catalogueStatus,
  comparison,
  bestSingleShop,
  bestOneStopWithSubs,
  primaryOneStop,
  basketSplit,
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
  onApplyStoreWithSubstitutes,
  onUpdateNeedQty,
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

      {needs.length > 0 && (
        <TopSplitSummaryCard
          activeListName={activeListName}
          needs={needs}
          byId={byId}
          ownedCards={ownedCards}
          costPerExtraStore={costPerExtraStore}
        />
      )}

      {/* Winner Summary */}
      <section
        aria-labelledby="results-winner-heading"
        className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-7 shadow-[var(--gb-shadow-card)] space-y-5"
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
          selectedShop={primaryOneStop?.store || 'all'}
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
        ) : catalogueStatus === 'loading' && catalogue.length <= 30 ? (
          <CompareRowSkeleton />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7 rounded-2xl bg-[var(--gb-savings-bg)] border border-[var(--gb-savings)]/30 p-4 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white">
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Cheapest among current specials</span>
                  </span>
                  {primaryOneStop && (() => {
                    const fresh = getShopFreshness(catalogueMeta?.shops[primaryOneStop.store]);
                    return (
                      <span className="text-xs font-medium text-[var(--gb-savings-on-soft)]">
                        {fresh.ended ? 'New specials coming' : fresh.label}
                      </span>
                    );
                  })()}
                </div>
                {primaryOneStop ? (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShopLogo store={primaryOneStop.store} size="md" />
                      <div className="min-w-0">
                        <h1
                          id="results-winner-heading"
                          className="font-display text-lg sm:text-2xl font-bold tracking-tight text-[var(--gb-text)] leading-tight"
                        >
                          {primaryOneStop.label}
                        </h1>
                        <p className="text-xs font-medium text-[var(--gb-text-secondary)]">
                          {bestSingleShop
                            ? `All ${bestSingleShop.totalNeeds} items stocked`
                            : `Includes ${primaryOneStop.substitutes.length} auto-substitute${primaryOneStop.substitutes.length === 1 ? '' : 's'}`}
                        </p>
                      </div>
                    </div>
                    <p className="gb-price text-2xl font-bold text-[var(--gb-text)] tabular-nums shrink-0 ml-auto">
                      {formatZar(
                        bestSingleShop
                          ? bestSingleShop.total
                          : primaryOneStop.totalWithSubstitutes
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <h1
                        id="results-winner-heading"
                        className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--gb-text)]"
                      >
                        Split across {basketSplit.storeCountUsed} stores
                      </h1>
                      <p className="text-xs text-[var(--gb-text-secondary)]">
                        Best combined total across stores
                      </p>
                    </div>
                    <p className="gb-price text-2xl font-bold text-[var(--gb-text)] tabular-nums shrink-0">
                      {formatZar(basketSplit.splitTotal)}
                    </p>
                  </div>
                )}
              </div>

              <div className="sm:col-span-5 rounded-2xl bg-[var(--gb-surface-alt)] border border-[var(--gb-border)] p-4 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--gb-text-muted)]">
                    Running total ({needs.length}{' '}
                    {needs.length === 1 ? 'item' : 'items'})
                  </p>
                  <p className="mt-1 gb-price text-2xl sm:text-3xl font-bold text-[var(--gb-text)] tabular-nums">
                    {formatZar(spent)}
                  </p>
                </div>
                <div className="space-y-1 mt-1.5">
                  <p
                    className={`text-xs font-semibold tabular-nums ${
                      overBudget && budget > 0
                        ? 'text-[var(--gb-warning)]'
                        : 'text-[var(--gb-savings)]'
                    }`}
                  >
                    {budget > 0
                      ? overBudget
                        ? `${formatZar(Math.abs(remaining))} over R${budget} budget`
                        : `${formatZar(remaining)} left in budget`
                      : 'Live basket estimate'}
                  </p>
                  <p className="text-xs text-[var(--gb-text-muted)]">
                    Prices may vary by store or province
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {needs.length > 1 && basketSplit.rawSavedVsBestSingle > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-[var(--gb-text-secondary)] tabular-nums">
                    {basketSplit.recommendedIsSplit ? (
                      <>
                        You could save{' '}
                        <strong className="font-semibold text-[var(--gb-savings)]">
                          {formatZar(basketSplit.savedVsBestSingle)}
                        </strong>{' '}
                        by splitting across {basketSplit.storeCountUsed} stores (
                        {formatZar(basketSplit.splitTotal)} goods · net{' '}
                        <strong className="font-semibold text-[var(--gb-savings)]">
                          {formatZar(basketSplit.netSavingVsBestSingle)}
                        </strong>{' '}
                        after {formatZarWhole(costPerExtraStore)}/extra stop)
                      </>
                    ) : (
                      <>
                        Staying at {basketSplit.bestSingleLabel} beats splitting
                        once you allow {formatZarWhole(costPerExtraStore)} for an
                        extra stop (raw saving{' '}
                        {formatZar(basketSplit.rawSavedVsBestSingle)}).
                      </>
                    )}
                  </p>
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label="Extra store travel or delivery fee presets"
                  >
                    <span className="text-xs font-medium text-[var(--gb-text-muted)] mr-0.5">
                      Extra stop fee:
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

              {overBudget && budget > 0 && (
                <p className="text-xs font-medium text-[var(--gb-warning)] tabular-nums">
                  Cart estimate ({formatZar(spent)}) is{' '}
                  {formatZar(Math.abs(remaining))} over your{' '}
                  {formatZarWhole(budget)} budget — tap{' '}
                  <button
                    type="button"
                    onClick={onTogglePreferences}
                    className="font-semibold underline underline-offset-2"
                  >
                    Change budget or loyalty cards
                  </button>{' '}
                  to fit under limit.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onUseRecommendedPlan}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--gb-brand)] px-5 py-3 text-sm sm:text-base font-semibold text-white shadow-xs hover:bg-[var(--gb-brand-hover)] active:scale-[0.99] transition-all whitespace-nowrap"
              >
                <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Use this plan</span>
              </button>

              <button
                type="button"
                onClick={onToggleSplitDetails}
                aria-expanded={showSplitDetails}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--gb-text)] hover:opacity-90 transition-colors whitespace-nowrap"
              >
                <span>
                  {showSplitDetails ? 'Hide store breakdown' : 'See split options'}
                </span>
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
                  href={whatsappShareHref}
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

      {needs.length > 0 && catalogueStatus !== 'loading' && (
        <TrueCostSection
          needs={needs}
          byId={byId}
          catalogue={catalogue}
          ownedCards={ownedCards}
          costPerExtraStore={costPerExtraStore}
          onToggleCard={onToggleCard}
          onQuickAddProduct={onQuickAddProduct}
          onOpenSettings={onOpenSettings}
        />
      )}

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
                  Current order total:{' '}
                  <strong className="gb-price font-semibold text-[var(--gb-text)]">
                    {formatZar(spent)}
                  </strong>{' '}
                  ({pct}% {t(language, 'allocated')})
                </span>
                <span
                  className={`font-semibold ${
                    overBudget
                      ? 'text-[var(--gb-warning)]'
                      : 'text-[var(--gb-savings)]'
                  }`}
                >
                  {overBudget
                    ? `${formatZar(Math.abs(remaining))} ${t(language, 'over_budget')}`
                    : `${formatZar(remaining)} ${t(language, 'remaining')}`}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gb-border)]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    overBudget ? 'bg-[var(--gb-warning)]' : 'bg-[var(--gb-savings)]'
                  }`}
                  style={{width: `${pct}%`}}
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
        <BuddySplitAndStores
          language={language}
          needs={needs}
          mode={mode}
          ownedCards={ownedCards}
          costPerExtraStore={costPerExtraStore}
          orderCount={orderCount}
          comparison={comparison}
          bestSingleShop={bestSingleShop}
          bestOneStopWithSubs={bestOneStopWithSubs}
          basketSplit={basketSplit}
          byId={byId}
          catalogueMeta={catalogueMeta}
          onCostPerExtraStoreChange={onCostPerExtraStoreChange}
          onSelectMode={onSelectMode}
          onApplySubstitute={onApplySubstitute}
          onApplyStoreWithSubstitutes={onApplyStoreWithSubstitutes}
          onUpdateNeedQty={onUpdateNeedQty}
          onNavigate={onNavigate}
          onOpenProduct={onOpenProduct}
          onReportWrongPrice={onReportWrongPrice}
          onNotify={onNotify}
        />
      )}

      {needs.length > 0 && (
        <div className="space-y-5">
          <WhereToBuyCard
            needs={needs}
            comparisonRows={comparison.rows}
            byId={byId}
            ownedCards={ownedCards}
            catalogueMeta={catalogueMeta}
            onSelectStoreMode={(store) => {
              onSelectMode(store);
              onNotify(`Loaded plan into My Order`);
              onNavigate('order');
            }}
            onApplyTwoStoreSplit={() => {
              onSelectMode('mix');
              onNotify('Loaded 2-store split into My Order');
              onNavigate('order');
            }}
            onReportWrongPrice={onReportWrongPrice}
            onNotify={onNotify}
          />
          <NearbyStoresCard
            language={language}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
            mode={mode}
            activeSplitStores={basketSplit.buckets.map((b) => b.store)}
            onNotify={onNotify}
          />
        </div>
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
              ? 'Price alerts & watchlist'
              : 'Price alerts & nearest shops'}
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
          activeSplitStores={basketSplit.buckets.map((b) => b.store)}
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
