import {
  ArrowRight,
  BarChart3,
  CircleUserRound,
  HelpCircle,
  Mic,
  Search,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {useState} from 'react';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {countCurrentSpecials, formatZarWhole} from '../lib/format';
import {formatSaNumber} from '../lib/honestComparison';
import {t, tFormat} from '../lib/i18n';
import type {SingleItemSearchResult, SingleItemSortMode} from '../lib/matcher';
import {swapToPlaceholderImage} from '../lib/productImages';
import type {
  AppView,
  BudgetModeConfig,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  SpendLogEntry,
} from '../types/grocery';
import {getUserInitial, type GoogleUser} from '../lib/google';
import {HomeTapsBelowScan} from './TapsBelowScanPreview';
import {CompareRowSkeleton} from './ViewSkeleton';
import {HomeQuickCompareCard} from './home/HomeQuickCompareCard';
import {TodayHeroAndShelves} from './home/TodayHeroAndShelves';
import {PaydayStaplesCard} from './home/PaydayStaplesCard';
import {VerifiedDealsShelf} from './home/VerifiedDealsShelf';
import {InstallAppCard} from './InstallAppCard';

const SUGGESTION_CHIPS = [
  '2l milk',
  'bread',
  '30 eggs',
  'cooking oil',
] as const;

interface HomeScreenProps {
  language: LanguageCode;
  user: GoogleUser | null;
  activeView: AppView;
  orderCount: number;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueWarning: string | null;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  enablePriceHistory?: boolean;
  onRetryLoad?: () => void;
  onRetryFullCatalogue?: () => void;
  ownedCards: LoyaltyCardKey[];
  onToggleCard: (card: LoyaltyCardKey) => void;
  order: Record<string, number>;
  needsCount: number;
  spendingHistory: SpendLogEntry[];
  singleQuery: string;
  onSingleQueryChange: (next: string) => void;
  sortedSingleResult: SingleItemSearchResult | null;
  singleSortMode: SingleItemSortMode;
  onSingleSortModeChange: (mode: SingleItemSortMode) => void;
  expandedStores: Record<string, boolean>;
  onToggleStoreExpand: (store: string) => void;
  isVoiceSupported: boolean;
  onStartQuickList: () => void;
  onStartWithVoice: () => void;
  onStartBlankList: () => void;
  onViewActiveBasket: () => void;
  onCompareOnList: (query: string) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice: (product: IndexedProduct) => void;
  onNavigate: (view: AppView) => void;
  onGoHome: () => void;
  onOpenHowItWorks: () => void;
  onOpenProfile: () => void;
  budgetConfig?: BudgetModeConfig;
  acceptedBudgetSwapSavings?: number;
  onOpenBudgetSetup?: () => void;
}

export function HomeScreen({
  language,
  user,
  activeView,
  orderCount,
  catalogue,
  catalogueMeta,
  catalogueStatus,
  catalogueWarning,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  enablePriceHistory = false,
  onRetryLoad,
  onRetryFullCatalogue,
  ownedCards,
  onToggleCard,
  order,
  needsCount,
  spendingHistory,
  singleQuery,
  onSingleQueryChange,
  sortedSingleResult,
  singleSortMode,
  onSingleSortModeChange,
  expandedStores,
  onToggleStoreExpand,
  isVoiceSupported,
  onStartQuickList,
  onStartWithVoice,
  onStartBlankList,
  onViewActiveBasket,
  onCompareOnList,
  onQuickAddProduct,
  onOpenProduct,
  onReportWrongPrice,
  onNavigate,
  onGoHome,
  onOpenHowItWorks,
  onOpenProfile,
  budgetConfig,
  acceptedBudgetSwapSavings = 0,
  onOpenBudgetSetup,
}: HomeScreenProps) {
  const [showAllStoreCards, setShowAllStoreCards] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const navItems: Array<{key: AppView; label: string}> = [
    {key: 'buddy', label: t(language, 'nav_buddy')},
    {key: 'pantry', label: t(language, 'nav_pantry')},
    {key: 'specials', label: t(language, 'nav_specials')},
    {key: 'order', label: `${t(language, 'nav_order')} (${orderCount})`},
  ];

  const todayIso = useJhbTodayIso();
  const currentSpecialsCount = countCurrentSpecials(
    catalogue,
    catalogueMeta?.shops,
    todayIso
  );
  const itemCountFormatted = formatSaNumber(currentSpecialsCount);
  const todayLabelDate = new Date().toLocaleDateString('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Johannesburg',
  });

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full box-border">
      {/* Today header */}
      <header className="px-1">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--gb-text-muted)]">
              {t(language, 'tab_today')}
            </p>
            <h1 className="font-display gb-fluid-title md:text-2xl font-bold tracking-tight text-[var(--gb-text)] leading-tight">
              {todayLabelDate}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pantry')}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] transition-colors motion-reduce:transition-none hover:opacity-85 whitespace-nowrap"
          >
            {t(language, 'nav_pantry_short')}
          </button>
        </div>
      </header>

      {/* Hero Search & Actions Card */}
      <section
        aria-labelledby="compare-welcome-title"
        className="w-full max-w-full rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 py-6 sm:px-8 sm:py-8 shadow-[var(--gb-shadow-card)] space-y-5"
      >
        {/* Headline + 1-line subtext */}
        <div className="space-y-1.5 text-center sm:text-left">
          <h2
            id="compare-welcome-title"
            className="font-display gb-fluid-hero md:text-4xl font-extrabold tracking-tight text-[var(--gb-text)] leading-tight"
          >
            {t(language, 'home_headline')}
          </h2>
          <p className="text-sm sm:text-base text-[var(--gb-text-secondary)]">
            {!fullCatalogueLoaded && currentSpecialsCount === 0
              ? 'Loading current specials across SA stores…'
              : tFormat(language, 'home_subtext_template', {
                  count: itemCountFormatted,
                })}
          </p>
        </div>

        {/* Large search field with mic button (no duplicate barcode icon inside) */}
        <div data-testid="welcome-quick-search" className="space-y-3">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex items-center gap-1 sm:gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/75 p-1.5 focus-within:border-[var(--gb-brand)] focus-within:bg-[var(--gb-surface)] focus-within:ring-2 focus-within:ring-[var(--gb-brand)]/25 transition-colors"
          >
            <Search
              className="ml-2 h-5 w-5 shrink-0 text-[var(--gb-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={singleQuery}
              onChange={(e) => onSingleQueryChange(e.target.value)}
              placeholder={t(language, 'home_search_placeholder')}
              aria-label="Search grocery item prices"
              data-testid="home-search-input"
              className="min-h-[48px] min-w-0 flex-1 bg-transparent px-1 text-[15px] sm:text-base text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none"
            />
            {singleQuery && (
              <button
                type="button"
                onClick={() => onSingleQueryChange('')}
                aria-label="Clear search"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onStartWithVoice}
              disabled={!isVoiceSupported}
              aria-label={t(language, 'home_mic_label')}
              title={
                isVoiceSupported
                  ? t(language, 'home_mic_label')
                  : 'Voice input requires Chrome or Edge'
              }
              data-testid="home-mic-button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] text-[var(--gb-brand-on-soft)] hover:bg-[var(--gb-brand-soft)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>

          {/* Suggestion chips */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {SUGGESTION_CHIPS.map((example) => {
              const active =
                singleQuery.trim().toLowerCase() === example.toLowerCase();
              return (
                <button
                  key={example}
                  type="button"
                  onClick={() => onSingleQueryChange(example)}
                  className={`min-h-[44px] rounded-xl px-3 sm:px-3.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--gb-brand)] text-white'
                      : 'border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                  }`}
                >
                  {example}
                </button>
              );
            })}
          </div>
        </div>

        {/* Catalogue status / warning */}
        {catalogueWarning && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--gb-warning)]"
          >
            <span>{catalogueWarning}</span>
            {onRetryLoad && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)]"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Live Result Card */}
        {singleQuery.trim() &&
        !fullCatalogueLoaded &&
        (isLoadingFullCatalogue || !fullCatalogueError) ? (
          <div role="status" aria-live="polite" data-testid="home-search-loading" className="space-y-2">
            <p className="text-xs font-medium text-[var(--gb-text-muted)]">
              Checking prices&hellip;
            </p>
            <CompareRowSkeleton />
          </div>
        ) : singleQuery.trim() &&
          fullCatalogueError &&
          (!fullCatalogueLoaded || !sortedSingleResult?.cheapestProduct) ? (
          <div
            role="alert"
            data-testid="home-search-error"
            className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 p-4 text-center space-y-2.5"
          >
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              {fullCatalogueError}
            </p>
            {(onRetryFullCatalogue || onRetryLoad) && (
              <button
                type="button"
                data-testid="home-search-retry"
                onClick={onRetryFullCatalogue || onRetryLoad}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)] cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        ) : singleQuery.trim() &&
          catalogueStatus === 'error' &&
          catalogue.length === 0 ? (
          <div
            role="alert"
            data-testid="home-search-error"
            className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 p-4 text-center space-y-2.5"
          >
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              Couldn&apos;t load current specials right now.
            </p>
            {onRetryLoad && (
              <button
                type="button"
                data-testid="home-search-retry"
                onClick={onRetryLoad}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)] cursor-pointer"
              >
                Retry loading specials
              </button>
            )}
          </div>
        ) : sortedSingleResult ? (
          <div className="space-y-2.5">
            {fullCatalogueError && (
              <div
                role="alert"
                data-testid="home-search-error"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--gb-warning)]"
              >
                <span>{fullCatalogueError}</span>
                {(onRetryFullCatalogue || onRetryLoad) && (
                  <button
                    type="button"
                    data-testid="home-search-retry"
                    onClick={onRetryFullCatalogue || onRetryLoad}
                    className="min-h-[44px] rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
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
              onToggleShowAllStoreCards={() => setShowAllStoreCards((v) => !v)}
              expandedStores={expandedStores}
              onToggleStoreExpand={onToggleStoreExpand}
              onQuickAddProduct={onQuickAddProduct}
              onCompareOnList={onCompareOnList}
              onOpenProduct={onOpenProduct}
              onReportWrongPrice={onReportWrongPrice}
            />
          </div>
        ) : null}

        {/* Actions: 1 filled Start a quick list, then 2 outlined Speak list + Build my own */}
        <div className="space-y-2.5 pt-1">
          {needsCount > 0 && (
            <button
              type="button"
              onClick={onViewActiveBasket}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand-soft)] px-4 text-sm font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-90 transition-opacity"
            >
              <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>View active basket ({needsCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStartQuickList}
            data-testid="welcome-start-quick-list"
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--gb-brand)] px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-[var(--gb-brand-hover)] active:scale-[0.99] transition-all cursor-pointer"
          >
            <span>{t(language, 'home_action_quick_list')}</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onStartWithVoice}
              disabled={!isVoiceSupported}
              data-testid="home-speak-list-button"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Mic className="h-4 w-4 shrink-0 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
              <span>{t(language, 'home_action_speak_list')}</span>
            </button>
            <button
              type="button"
              onClick={onStartBlankList}
              data-testid="home-build-own-button"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{t(language, 'home_action_build_own')}</span>
            </button>
          </div>

          {onOpenBudgetSetup && (
            <button
              type="button"
              onClick={onOpenBudgetSetup}
              data-testid="home-budget-mode-btn"
              className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors cursor-pointer ${
                budgetConfig?.enabled
                  ? 'border-[var(--gb-brand)]/45 bg-[var(--gb-brand-soft)]/55 text-[var(--gb-text)]'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Wallet className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-xs sm:text-sm font-bold truncate">
                    {t(language, 'budget_mode_title')}
                  </span>
                  <span className="block text-xs text-[var(--gb-text-muted)] truncate tabular-nums">
                    {budgetConfig?.enabled
                      ? `${formatZarWhole(budgetConfig.amount)} / ${budgetConfig.period} · ${budgetConfig.householdSize}p`
                      : t(language, 'budget_mode_subtitle')}
                  </span>
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-[var(--gb-surface)] border border-[var(--gb-border)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-brand-on-soft)]">
                {budgetConfig?.enabled ? t(language, 'budget_mode_edit') : t(language, 'budget_mode_setup')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('stokvel')}
            data-testid="home-stokvel-mode-btn"
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 px-4 py-2.5 text-left text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Users className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-bold truncate">
                  {t(language, 'stokvel_mode_title')}
                </span>
                <span className="block text-xs text-[var(--gb-text-muted)] truncate">
                  {t(language, 'stokvel_mode_subtitle')}
                </span>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-[var(--gb-surface)] border border-[var(--gb-border)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-brand-on-soft)]">
              {t(language, 'stokvel_mode_open')}
            </span>
          </button>

          <a
            href="/index/"
            data-testid="home-basket-index-link"
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 px-4 py-2.5 text-left text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BarChart3 className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-bold truncate">
                  {t(language, 'bi_home_title')}
                </span>
                <span className="block text-xs text-[var(--gb-text-muted)] truncate">
                  {t(language, 'bi_home_subtitle')}
                </span>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-[var(--gb-surface)] border border-[var(--gb-border)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-brand-on-soft)]">
              {t(language, 'bi_home_open')}
            </span>
          </a>
        </div>
      </section>

      <InstallAppCard language={language} route={activeView} />

      <TodayHeroAndShelves
        language={language}
        catalogue={catalogue}
        catalogueMeta={catalogueMeta}
        catalogueStatus={catalogueStatus}
        onOpenProduct={onOpenProduct}
        onCompareOnList={onCompareOnList}
        onSeeAll={() => onNavigate('specials')}
      />

      <PaydayStaplesCard
        language={language}
        catalogue={catalogue}
        catalogueMeta={catalogueMeta}
        ownedCards={ownedCards}
        budgetConfig={budgetConfig}
        fullCatalogueLoaded={fullCatalogueLoaded}
        enablePriceHistory={enablePriceHistory}
        onOpenProduct={onOpenProduct}
        onQuickAddProduct={onQuickAddProduct}
      />

      <VerifiedDealsShelf
        language={language}
        catalogue={catalogue}
        catalogueMeta={catalogueMeta}
        enablePriceHistory={enablePriceHistory}
        onOpenProduct={onOpenProduct}
      />

      {/* Best deals this week + Monthly savings goal */}
      <div className="w-full max-w-full min-w-0">
        <HomeTapsBelowScan
          language={language}
          catalogue={catalogue}
          catalogueMeta={catalogueMeta}
          ownedCards={ownedCards}
          order={order}
          spendingHistory={spendingHistory}
          acceptedBudgetSwapSavings={acceptedBudgetSwapSavings}
          onQuickAddProduct={onQuickAddProduct}
          onOpenProduct={onOpenProduct}
          onNavigate={onNavigate}
          onStartQuickList={onStartQuickList}
        />
      </div>
    </div>
  );
}
