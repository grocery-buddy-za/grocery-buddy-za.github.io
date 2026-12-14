import {
  ArrowRight,
  CircleUserRound,
  HelpCircle,
  Mic,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import {useState} from 'react';
import {formatSaNumber} from '../lib/honestComparison';
import {t, tFormat} from '../lib/i18n';
import type {SingleItemSearchResult, SingleItemSortMode} from '../lib/matcher';
import {swapToPlaceholderImage} from '../lib/productImages';
import type {GoogleUser} from '../lib/google';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  SpendLogEntry,
} from '../types/grocery';
import {getUserInitial} from './GoogleSignIn';
import {HomeTapsBelowScan} from './TapsBelowScanPreview';
import {CompareRowSkeleton} from './ViewSkeleton';
import {HomeQuickCompareCard} from './home/HomeQuickCompareCard';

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
  onRetryLoad?: () => void;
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
  onRetryLoad,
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
}: HomeScreenProps) {
  const [showAllStoreCards, setShowAllStoreCards] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const navItems: Array<{key: AppView; label: string}> = [
    {key: 'buddy', label: t(language, 'nav_buddy')},
    {key: 'pantry', label: t(language, 'nav_pantry')},
    {key: 'specials', label: t(language, 'nav_specials')},
    {key: 'order', label: `${t(language, 'nav_order')} (${orderCount})`},
  ];

  const itemCountFormatted = formatSaNumber(catalogue.length);

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Header: Logo, Desktop Nav, Help icon (? -> How it works), Profile */}
      <header className="gb-header -mx-3 sm:-mx-4 -mt-3 sm:-mt-5 mb-2 w-[calc(100%+1.5rem)] sm:w-[calc(100%+2rem)] max-w-none border-b border-[var(--gb-border)] backdrop-blur-md sticky top-0 z-30 overflow-x-hidden">
        <div className="mx-auto flex h-16 w-full max-w-[960px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Grocery Buddy ZA home"
            className="flex min-w-0 items-center gap-2 rounded-[12px] px-2 py-1.5 -ml-2 min-h-[44px] font-display text-[17px] sm:text-[20px] font-bold tracking-tight text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <img
              src="/favicon.svg"
              alt=""
              width={36}
              height={36}
              onError={(e) => swapToPlaceholderImage(e.currentTarget)}
              className="h-9 w-9 shrink-0 rounded-[10px] object-contain shadow-xs"
            />
            <span>Grocery Buddy ZA</span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1.5 xl:gap-2.5"
          >
            {navItems.map((item) => {
              const active = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onNavigate(item.key)}
                  className={`min-h-[44px] rounded-[12px] px-3.5 lg:px-4 py-2 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] cursor-pointer ${
                    active
                      ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                      : 'text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenHowItWorks}
              data-testid="home-help-button"
              aria-label={t(language, 'home_how_it_works')}
              title={t(language, 'home_how_it_works')}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer"
            >
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              aria-label={
                user
                  ? `Open profile for ${user.name || user.email || 'your account'}`
                  : t(language, 'home_profile_btn')
              }
              className="flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--gb-surface-alt)] pl-1.5 pr-3.5 text-sm font-semibold text-[var(--gb-text)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {user?.picture && !avatarFailed ? (
                <img
                  src={user.picture}
                  alt=""
                  width={32}
                  height={32}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-8 w-8 rounded-full object-cover shrink-0"
                />
              ) : user ? (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--gb-brand)] text-xs font-bold text-white">
                  {getUserInitial(user)}
                </span>
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--gb-brand-on-soft)]">
                  <CircleUserRound className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
                </span>
              )}
              <span className="truncate max-w-[96px] sm:max-w-[140px]">
                {user
                  ? (user.name || user.email || 'Profile').split(/\s+/)[0]
                  : 'Profile'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Search & Actions Card */}
      <section
        aria-labelledby="compare-welcome-title"
        className="w-full max-w-full rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 py-6 sm:px-8 sm:py-8 shadow-[var(--gb-shadow-card)] space-y-5"
      >
        {/* Headline + 1-line subtext */}
        <div className="space-y-1.5 text-center sm:text-left">
          <h1
            id="compare-welcome-title"
            className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--gb-text)] leading-tight"
          >
            {t(language, 'home_headline')}
          </h1>
          <p className="text-sm sm:text-base text-[var(--gb-text-secondary)]">
            {tFormat(language, 'home_subtext_template', {
              count: itemCountFormatted,
            })}
          </p>
        </div>

        {/* Large search field with mic button (no duplicate barcode icon inside) */}
        <div data-testid="welcome-quick-search" className="space-y-3">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex items-center gap-2 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/75 p-1.5 focus-within:border-[var(--gb-brand)] focus-within:bg-[var(--gb-surface)] focus-within:ring-2 focus-within:ring-[var(--gb-brand)]/25 transition-colors"
          >
            <Search
              className="ml-2.5 h-5 w-5 shrink-0 text-[var(--gb-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={singleQuery}
              onChange={(e) => onSingleQueryChange(e.target.value)}
              placeholder={t(language, 'home_search_placeholder')}
              aria-label="Search grocery item prices"
              data-testid="home-search-input"
              className="min-h-[48px] min-w-0 flex-1 bg-transparent px-2 text-base text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none"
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
          <div className="flex flex-wrap items-center gap-2">
            {SUGGESTION_CHIPS.map((example) => {
              const active =
                singleQuery.trim().toLowerCase() === example.toLowerCase();
              return (
                <button
                  key={example}
                  type="button"
                  onClick={() => onSingleQueryChange(example)}
                  className={`min-h-[44px] rounded-xl px-3.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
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
        catalogueStatus === 'loading' &&
        catalogue.length <= 30 ? (
          <CompareRowSkeleton />
        ) : singleQuery.trim() &&
          catalogueStatus === 'error' &&
          catalogue.length === 0 ? (
          <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 p-4 text-center space-y-2.5">
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              Couldn&apos;t load current specials right now.
            </p>
            {onRetryLoad && (
              <button
                type="button"
                onClick={onRetryLoad}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
              >
                Retry loading specials
              </button>
            )}
          </div>
        ) : sortedSingleResult ? (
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
        </div>
      </section>

      {/* Best deals this week + Monthly savings goal */}
      <div className="w-full max-w-full min-w-0">
        <HomeTapsBelowScan
          language={language}
          catalogue={catalogue}
          catalogueMeta={catalogueMeta}
          ownedCards={ownedCards}
          order={order}
          spendingHistory={spendingHistory}
          onQuickAddProduct={onQuickAddProduct}
          onOpenProduct={onOpenProduct}
          onNavigate={onNavigate}
          onStartQuickList={onStartQuickList}
        />
      </div>
    </div>
  );
}
