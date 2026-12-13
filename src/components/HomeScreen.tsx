import {
  Check,
  ListChecks,
  Mic,
  Plus,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import {useMemo} from 'react';
import {
  formatZar,
  formatZarWhole,
  getJhbMonthKey,
  getShopInfo,
} from '../lib/format';
import {
  computeMonthlySavingsSummary,
  computeStorePriceBars,
  pickTopWeeklyDeals,
} from '../lib/priceBars';
import type {SingleItemSearchResult} from '../lib/matcher';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  SpendLogEntry,
} from '../types/grocery';
import {CompareRowSkeleton} from './ViewSkeleton';

const QUICK_SEARCH_CHIPS = ['milk', 'bread', 'eggs', 'oil'] as const;

interface HomeScreenProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueWarning: string | null;
  onRetryLoad?: () => void;
  ownedCards: LoyaltyCardKey[];
  singleQuery: string;
  onSingleQueryChange: (next: string) => void;
  sortedSingleResult: SingleItemSearchResult | null;
  needsCount: number;
  spendingHistory: SpendLogEntry[];
  monthlyGoal?: number;
  isVoiceSupported: boolean;
  onBuildList: () => void;
  onSpeakList: () => void;
  onViewActiveBasket: () => void;
  onOpenProduct: (id: string) => void;
  onQuickAddProduct: (prod: IndexedProduct) => void;
  onNavigate: (view: AppView) => void;
  onCompareOnList?: (query: string) => void;
}

export function HomeScreen({
  catalogue,
  catalogueMeta,
  catalogueStatus,
  catalogueWarning,
  onRetryLoad,
  ownedCards,
  singleQuery,
  onSingleQueryChange,
  sortedSingleResult,
  needsCount,
  spendingHistory,
  monthlyGoal = 500,
  isVoiceSupported,
  onBuildList,
  onSpeakList,
  onViewActiveBasket,
  onOpenProduct,
  onQuickAddProduct,
  onNavigate,
  onCompareOnList,
}: HomeScreenProps) {
  const barsSummary = useMemo(
    () =>
      sortedSingleResult
        ? computeStorePriceBars(sortedSingleResult.perStore, ownedCards)
        : null,
    [sortedSingleResult, ownedCards]
  );

  const weeklyDeals = useMemo(
    () => pickTopWeeklyDeals(catalogue, ownedCards, catalogueMeta, 8),
    [catalogue, ownedCards, catalogueMeta]
  );

  const savingsSummary = useMemo(
    () =>
      computeMonthlySavingsSummary(
        spendingHistory,
        getJhbMonthKey(),
        Math.max(500, monthlyGoal > 0 ? Math.min(monthlyGoal, 500) : 500)
      ),
    [spendingHistory, monthlyGoal]
  );

  const hasResultRows = Boolean(
    barsSummary &&
      barsSummary.rows.length > 0 &&
      sortedSingleResult?.cheapestProduct
  );

  return (
    <div
      data-testid="home-screen-dark"
      className="mx-auto max-w-2xl space-y-6 text-[var(--gb-text-primary)]"
    >
      {/* 1. Headline */}
      <section aria-labelledby="home-hero-heading" className="space-y-1.5 pt-1">
        <h1
          id="home-hero-heading"
          className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight leading-[1.16] text-[var(--gb-text-primary)]"
        >
          What are you buying today?
        </h1>
        <p className="text-[15px] leading-relaxed text-[var(--gb-text-muted-home)]">
          Compare 7 SA stores in seconds. Works offline during load-shedding.
        </p>
      </section>

      {/* 2. Search Bar (54px) + Voice Button (54px) + Quick Chips */}
      <section aria-label="Quick item search" className="space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="flex items-center gap-2.5"
        >
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--gb-text-muted-home)]"
              aria-hidden="true"
            />
            <label htmlFor="home-quick-search" className="sr-only">
              Search a grocery item across 7 SA supermarkets
            </label>
            <input
              id="home-quick-search"
              data-testid="home-search-input"
              type="text"
              value={singleQuery}
              onChange={(e) => onSingleQueryChange(e.target.value)}
              placeholder="Search item (e.g. milk, bread, eggs, oil)"
              className="h-[54px] min-h-[54px] w-full rounded-[12px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] pl-11 pr-11 text-[16px] text-[var(--gb-text-primary)] placeholder:text-[var(--gb-text-muted-home)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)]"
            />
            {singleQuery && (
              <button
                type="button"
                onClick={() => onSingleQueryChange('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-[10px] text-[var(--gb-text-muted-home)] hover:text-[var(--gb-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="home-voice-btn"
            onClick={onSpeakList}
            aria-label={
              isVoiceSupported ? 'Speak your grocery list' : 'Speak your list'
            }
            className="inline-flex h-[54px] min-h-[54px] min-w-[54px] shrink-0 items-center justify-center rounded-[12px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] text-[var(--gb-text-primary)] hover:border-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>

        <div
          role="group"
          aria-label="Quick search suggestions"
          className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5"
        >
          {QUICK_SEARCH_CHIPS.map((chip) => {
            const active = singleQuery.trim().toLowerCase() === chip;
            return (
              <button
                key={chip}
                type="button"
                data-testid={`home-chip-${chip}`}
                aria-pressed={active}
                onClick={() => onSingleQueryChange(chip)}
                className={`min-h-[44px] shrink-0 rounded-[12px] border px-4 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] cursor-pointer ${
                  active
                    ? 'border-[var(--gb-crimson)] bg-[var(--gb-crimson)] text-white'
                    : 'border-[var(--gb-border-home)] bg-[var(--gb-card)] text-[var(--gb-text-primary)] hover:border-[var(--gb-pink)]'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
      </section>

      {catalogueWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] px-3.5 py-2.5 text-[14px] text-[var(--gb-text-muted-home)]"
        >
          <span>{catalogueWarning}</span>
          {onRetryLoad && (
            <button
              type="button"
              onClick={onRetryLoad}
              className="min-h-[44px] rounded-[10px] border border-[var(--gb-border-home)] bg-[var(--gb-bg)] px-3.5 text-[14px] font-semibold text-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* 3. Result Card (Single Focal Point) */}
      <section
        aria-label="Store price comparison"
        data-testid="home-result-card"
        className="rounded-[16px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-4"
      >
        {singleQuery.trim() && catalogueStatus === 'loading' && catalogue.length <= 30 ? (
          <CompareRowSkeleton />
        ) : hasResultRows && barsSummary && sortedSingleResult?.cheapestProduct ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenProduct(sortedSingleResult.cheapestProduct!.id)}
                  className="min-h-[44px] text-left font-display text-[18px] sm:text-[20px] font-bold leading-snug text-[var(--gb-text-primary)] hover:text-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] rounded-lg cursor-pointer"
                >
                  {sortedSingleResult.cheapestProduct.name}
                </button>
                {sortedSingleResult.fuzzyCorrectedQuery && (
                  <p className="text-xs text-[var(--gb-text-muted-home)]">
                    Showing closest match for &ldquo;{sortedSingleResult.fuzzyCorrectedQuery}&rdquo;
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onQuickAddProduct(sortedSingleResult.cheapestProduct!)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] bg-[var(--gb-crimson)] px-3.5 text-sm font-semibold text-white hover:bg-[#87092F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>

            <div className="space-y-2.5" data-testid="home-price-bars">
              {barsSummary.rows.map((row) => (
                <button
                  key={`${row.store}-${row.product.id}`}
                  type="button"
                  onClick={() => onOpenProduct(row.product.id)}
                  className="block w-full min-h-[44px] rounded-[12px] border border-transparent px-2 py-1.5 text-left hover:border-[var(--gb-border-home)] hover:bg-white/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[15px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-semibold text-[var(--gb-text-primary)] truncate">
                        {row.label}
                      </span>
                      {row.isCheapest && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#3DDC97]/15 px-2 py-0.5 text-xs font-bold text-[#3DDC97]">
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Cheapest</span>
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 font-bold tabular-nums ${
                        row.isCheapest ? 'text-[#3DDC97]' : 'text-[var(--gb-text-primary)]'
                      }`}
                    >
                      {formatZar(row.price)}
                    </span>
                  </div>

                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--gb-border-home)]">
                    <div
                      key={`${row.product.id}-${row.barPct}`}
                      className={`h-full rounded-full gb-bar-fill-once ${
                        row.isCheapest ? 'bg-[#3DDC97]' : 'bg-[#64748B]'
                      }`}
                      style={{width: `${row.barPct}%`}}
                    />
                  </div>
                </button>
              ))}
            </div>

            {barsSummary.saveVsDearest > 0 ? (
              <div
                data-testid="home-savings-strip"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--gb-saving-bg)] px-3.5 py-2.5 text-[15px] font-bold text-[var(--gb-saving-ink)] tabular-nums"
              >
                <span>
                  Save {formatZar(barsSummary.saveVsDearest)} · {barsSummary.savingsPct}% less than the dearest
                </span>
                {onCompareOnList && (
                  <button
                    type="button"
                    onClick={() =>
                      onCompareOnList(
                        sortedSingleResult.fuzzyCorrectedQuery ||
                          sortedSingleResult.query
                      )
                    }
                    className="min-h-[32px] underline underline-offset-2 text-xs font-extrabold text-[var(--gb-saving-ink)] cursor-pointer"
                  >
                    Compare on list
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--gb-text-muted-home)]">
                Same price across matched supermarkets right now.
              </p>
            )}
          </>
        ) : (
          <div
            data-testid="home-empty-state"
            className="py-5 text-center space-y-2"
          >
            <p className="text-[15px] font-medium text-[var(--gb-text-muted-home)]">
              No match yet. Try milk, bread, eggs, oil or chakalaka.
            </p>
          </div>
        )}
      </section>

      {/* 4. Two Primary List Actions */}
      <section aria-label="Shopping list actions" className="space-y-2.5">
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <button
            type="button"
            data-testid="home-build-list-btn"
            onClick={onBuildList}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[var(--gb-crimson)] px-4 text-[15px] font-semibold text-white hover:bg-[#87092F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
          >
            <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Build a list</span>
          </button>

          <button
            type="button"
            data-testid="home-speak-list-btn"
            onClick={onSpeakList}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] px-4 text-[15px] font-semibold text-[var(--gb-text-primary)] hover:border-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
          >
            <Mic className="h-4 w-4 shrink-0 text-[var(--gb-pink)]" aria-hidden="true" />
            <span>Speak your list</span>
          </button>
        </div>

        {needsCount > 0 && (
          <button
            type="button"
            onClick={onViewActiveBasket}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] px-4 text-sm font-semibold text-[var(--gb-pink)] hover:border-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
          >
            <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              View active basket ({needsCount} item{needsCount === 1 ? '' : 's'})
            </span>
          </button>
        )}
      </section>

      {/* 5. Best Deals This Week (Horizontal Scroll of Straight Cards) */}
      <section aria-labelledby="home-best-deals-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="home-best-deals-heading"
            className="font-display text-[20px] font-bold tracking-tight text-[var(--gb-text-primary)]"
          >
            Best deals this week
          </h2>
          <button
            type="button"
            data-testid="home-see-all-deals-btn"
            onClick={() => onNavigate('specials')}
            className="inline-flex min-h-[44px] items-center px-2 text-[15px] font-semibold text-[var(--gb-pink)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] rounded-lg cursor-pointer"
          >
            See all
          </button>
        </div>

        {weeklyDeals.length > 0 ? (
          <div
            data-testid="home-deals-scroller"
            className="flex items-stretch gap-3 overflow-x-auto scrollbar-none pb-1"
          >
            {weeklyDeals.map((deal) => (
              <button
                key={deal.product.id}
                type="button"
                onClick={() => onOpenProduct(deal.product.id)}
                className="flex w-[196px] shrink-0 flex-col justify-between gap-2.5 rounded-[16px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] p-3.5 text-left hover:border-[var(--gb-pink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] transition-colors cursor-pointer"
              >
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--gb-text-muted-home)] truncate">
                    {getShopInfo(deal.product.store).label}
                  </p>
                  <p className="text-[15px] font-semibold leading-snug text-[var(--gb-text-primary)] line-clamp-2">
                    {deal.product.name}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[22px] font-bold leading-none text-[var(--gb-text-primary)] tabular-nums">
                    {formatZar(deal.effectivePrice)}
                  </p>
                  <span className="inline-block rounded-[8px] bg-[var(--gb-saving-bg)] px-2 py-0.5 text-xs font-bold text-[var(--gb-saving-ink)] tabular-nums">
                    Save {formatZar(deal.savingAmount)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-[16px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] p-4 text-[15px] text-[var(--gb-text-muted-home)]">
            Loading top supermarket savings for this week…
          </div>
        )}
      </section>

      {/* 6. Your Savings Card */}
      <section
        aria-labelledby="home-savings-heading"
        data-testid="home-your-savings-card"
        className="rounded-[16px] border border-[var(--gb-border-home)] bg-[var(--gb-card)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="home-savings-heading"
            className="font-display text-[20px] font-bold tracking-tight text-[var(--gb-text-primary)]"
          >
            Your savings
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('order')}
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-[var(--gb-pink)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-pink)] rounded-lg cursor-pointer"
          >
            Open Order
          </button>
        </div>

        <p className="text-[15px] leading-relaxed text-[var(--gb-text-muted-home)]">
          {savingsSummary.hasLoggedEntries ? (
            <>
              <strong className="font-bold text-[var(--gb-text-primary)] tabular-nums">
                {formatZarWhole(savingsSummary.savedThisMonth)}
              </strong>{' '}
              saved this month.{' '}
              <strong className="font-bold text-[var(--gb-text-primary)] tabular-nums">
                {formatZarWhole(savingsSummary.remainingToGoal)}
              </strong>{' '}
              to reach your {formatZarWhole(savingsSummary.goalAmount)} goal.
            </>
          ) : (
            <>
              <strong className="font-bold text-[var(--gb-text-primary)] tabular-nums">
                R0
              </strong>{' '}
              saved logged this month.{' '}
              <strong className="font-bold text-[var(--gb-text-primary)] tabular-nums">
                {formatZarWhole(savingsSummary.goalAmount)}
              </strong>{' '}
              to reach your {formatZarWhole(savingsSummary.goalAmount)} goal.
            </>
          )}
        </p>

        <div
          role="progressbar"
          aria-label="Monthly savings goal progress"
          aria-valuemin={0}
          aria-valuemax={savingsSummary.goalAmount}
          aria-valuenow={Math.round(savingsSummary.savedThisMonth)}
          className="h-3 w-full overflow-hidden rounded-full bg-[var(--gb-border-home)]"
        >
          <div
            className="h-full rounded-full bg-[var(--gb-cheapest)] gb-bar-fill-once"
            style={{
              width: `${savingsSummary.hasLoggedEntries ? Math.max(5, savingsSummary.progressPct) : 0}%`,
            }}
          />
        </div>
      </section>
    </div>
  );
}
