import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  Plus,
  TrendingDown,
} from 'lucide-react';
import {useMemo} from 'react';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {formatZar, getShopInfo} from '../lib/format';
import {
  computeMonthlySavingsSummary,
  computeStorePriceBars,
  pickTopWeeklyDeals,
} from '../lib/priceBars';
import type {SingleItemSearchResult} from '../lib/matcher';
import {t} from '../lib/i18n';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  SpendLogEntry,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface SingleItemBarCardProps {
  result: SingleItemSearchResult;
  ownedCards: LoyaltyCardKey[];
  showFullCards: boolean;
  onToggleFullCards: () => void;
  onCompareOnList: (query: string) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice?: (product: IndexedProduct) => void;
}

export function SingleItemPriceBarCard({
  result,
  ownedCards,
  showFullCards,
  onToggleFullCards,
  onCompareOnList,
  onQuickAddProduct,
  onOpenProduct,
  onReportWrongPrice,
}: SingleItemBarCardProps) {
  const summary = useMemo(
    () => computeStorePriceBars(result.perStore, ownedCards),
    [result.perStore, ownedCards]
  );

  if (!result.cheapestProduct || summary.rows.length === 0) {
    return (
      <div className="mt-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 py-3 text-sm text-[var(--gb-text-muted)]">
        No match yet. Try milk, bread, eggs, oil or chakalaka.
      </div>
    );
  }

  return (
    <div
      data-testid="preview-price-bars-card"
      className="mt-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50 p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <ItemTile
          id={result.cheapestProduct.id}
          eans={result.cheapestProduct.eans}
          name={result.cheapestProduct.name}
          category={result.cheapestProduct.category}
          store={result.cheapestProduct.store}
          image={result.cheapestProduct.image}
          imageWeb={result.cheapestProduct.image_web}
          imageUrl={result.cheapestProduct.image_url}
          fallbackImage={result.cheapestProduct.fallbackImage}
          size="sm"
          priority
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--gb-text-muted)]">
            {summary.rows.length === 1
              ? `Only ${summary.rows[0].label} has this on special right now`
              : 'Cheapest among current specials'}
          </p>
          <h3 className="text-sm sm:text-base font-bold text-[var(--gb-text)] line-clamp-1">
            {result.cheapestProduct.name}
          </h3>
        </div>
      </div>

      <div className="space-y-2">
        {summary.rows.map((row) => (
          <div
            key={row.store}
            className={`rounded-xl border transition-colors ${
              row.isCheapest && summary.rows.length > 1
                ? 'border-[var(--gb-savings)]/45 bg-[var(--gb-surface)] shadow-xs'
                : 'border-[var(--gb-border)] bg-[var(--gb-surface)]/90 hover:border-[var(--gb-text-muted)]/50'
            }`}
          >
            <div className="flex items-stretch gap-1">
              <button
                type="button"
                onClick={() => onOpenProduct(row.product.id)}
                aria-label={`${row.label}: ${formatZar(row.price)}${row.isCheapest ? ', cheapest' : ''}`}
                className="group flex min-h-[48px] flex-1 flex-col gap-1.5 rounded-xl px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShopLogo store={row.store} size="sm" />
                    <span
                      className={`font-semibold truncate ${
                        row.isCheapest
                          ? 'text-[var(--gb-text)]'
                          : 'text-[var(--gb-text-muted)]'
                      }`}
                    >
                      {row.label}
                    </span>
                    {row.isCheapest && summary.rows.length > 1 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings-bg)] px-2 py-0.5 text-xs font-bold text-[var(--gb-savings-on-soft)] shrink-0">
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Cheapest</span>
                      </span>
                    )}
                  </div>
                  <span
                    className={`gb-price font-bold tabular-nums shrink-0 ${
                      row.isCheapest
                        ? 'text-[var(--gb-savings)]'
                        : 'text-[var(--gb-text)]'
                    }`}
                  >
                    {formatZar(row.price)}
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gb-surface-alt)]">
                  <div
                    className={`gb-bar-fill-once h-full rounded-full ${
                      row.isCheapest
                        ? 'bg-[var(--gb-savings)]'
                        : 'bg-zinc-400/70 dark:bg-zinc-500/80'
                    }`}
                    style={{width: `${row.barPct}%`}}
                  />
                </div>
              </button>

              {onReportWrongPrice && (
                <button
                  type="button"
                  onClick={() => onReportWrongPrice(row.product)}
                  aria-label={`Report wrong price for ${row.product.name} at ${row.label}`}
                  title="Report wrong price"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {summary.saveVsDearest > 0 && (
        <div className="rounded-xl bg-[var(--gb-slip-yellow)] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[var(--gb-slip-ink-soft)] tabular-nums">
          Save {formatZar(summary.saveVsDearest)} by choosing {summary.rows[0]?.label}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onQuickAddProduct(result.cheapestProduct!)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand-on-soft)]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add to order</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onCompareOnList(result.fuzzyCorrectedQuery || result.query)
          }
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
        >
          <span>Compare on list</span>
        </button>
        <button
          type="button"
          onClick={onToggleFullCards}
          aria-expanded={showFullCards}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline whitespace-nowrap"
        >
          {showFullCards ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide store cards</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All store cards</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface HomeHighlightsProps {
  language?: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  order: Record<string, number>;
  spendingHistory: SpendLogEntry[];
  acceptedBudgetSwapSavings?: number;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onStartQuickList: () => void;
}

export function HomeTapsBelowScan({
  language = 'en',
  catalogue,
  catalogueMeta,
  ownedCards,
  order,
  spendingHistory,
  acceptedBudgetSwapSavings = 0,
  onQuickAddProduct,
  onOpenProduct,
  onNavigate,
  onStartQuickList,
}: HomeHighlightsProps) {
  const todayIso = useJhbTodayIso();
  const topDeals = useMemo(
    () => pickTopWeeklyDeals(catalogue, ownedCards, catalogueMeta, 8, todayIso),
    [catalogue, ownedCards, catalogueMeta, todayIso]
  );

  const monthKey = useMemo(() => todayIso.slice(0, 7), [todayIso]);
  const savings = useMemo(
    () =>
      computeMonthlySavingsSummary(
        spendingHistory,
        monthKey,
        500,
        acceptedBudgetSwapSavings
      ),
    [spendingHistory, monthKey, acceptedBudgetSwapSavings]
  );

  return (
    <div className="w-full max-w-full min-w-0 space-y-4">
      {topDeals.length > 0 && (
        <section
          aria-labelledby="best-deals-heading"
          className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="best-deals-heading"
                className="text-base sm:text-lg font-bold text-[var(--gb-text)]"
              >
                {t(language, 'home_best_deals')}
              </h2>
              <p className="text-xs text-[var(--gb-text-muted)]">
                Top current specials across SA stores right now
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('specials')}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs sm:text-sm font-semibold text-[var(--gb-brand-on-soft)] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex w-full max-w-full min-w-0 gap-3 overflow-x-auto pb-1 scrollbar-none">
            {topDeals.map(({product, effectivePrice, savingAmount}) => {
              const inOrderQty = order[product.id] || 0;
              const shopLabel = getShopInfo(product.store).label;

              return (
                <div
                  key={product.id}
                  data-testid="weekly-deal-card"
                  className="flex min-h-[164px] w-[238px] shrink-0 flex-col justify-between rounded-xl border border-[var(--gb-border)] bg-[var(--gb-canvas)] dark:bg-[var(--gb-canvas-dark)] p-3 transition-colors hover:border-[var(--gb-brand)]/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ShopLogo store={product.store} size="sm" />
                      <span className="sr-only">{shopLabel}</span>
                    </div>
                    <span className="inline-flex items-center rounded-md bg-[var(--gb-slip-yellow)] px-2 py-0.5 text-xs font-bold text-[var(--gb-slip-ink-soft)] tabular-nums whitespace-nowrap shrink-0">
                      Save {formatZar(savingAmount)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="mt-2.5 flex min-h-[44px] items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
                  >
                    <ItemTile
                      id={product.id}
                      eans={product.eans}
                      name={product.name}
                      category={product.category}
                      store={product.store}
                      image={product.image}
                      imageWeb={product.image_web}
                      imageUrl={product.image_url}
                      fallbackImage={product.fallbackImage}
                      size="md"
                      priority
                    />
                    <span className="text-xs sm:text-sm font-semibold text-[var(--gb-text)] line-clamp-2">
                      {product.name}
                    </span>
                  </button>

                  <div className="mt-3 flex items-center justify-between gap-2 pt-1 border-t border-[var(--gb-border)]">
                    <span className="gb-price text-base font-bold text-[var(--gb-text)] tabular-nums whitespace-nowrap shrink-0">
                      {formatZar(effectivePrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickAddProduct(product)}
                      aria-label={
                        inOrderQty > 0
                          ? `Added ${product.name} (${inOrderQty} in order)`
                          : `Add ${product.name} to Order`
                      }
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] ${
                        inOrderQty > 0
                          ? 'bg-[var(--gb-savings)] text-white'
                          : 'bg-[var(--gb-brand)] text-white hover:bg-[var(--gb-brand-hover)]'
                      }`}
                    >
                      {inOrderQty > 0 ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>In Order ({inOrderQty})</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section
        aria-labelledby="monthly-savings-heading"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingDown
              className="h-4 w-4 text-[var(--gb-savings)]"
              aria-hidden="true"
            />
            <h2
              id="monthly-savings-heading"
              className="text-base font-bold text-[var(--gb-text)]"
            >
              {t(language, 'home_your_savings')}
            </h2>
          </div>
          {savings.hasLoggedEntries && (
            <span className="gb-price text-xs font-bold text-[var(--gb-savings)] tabular-nums">
              {savings.progressPct}% of goal
            </span>
          )}
        </div>

        <p className="text-sm text-[var(--gb-text)] tabular-nums">
          {savings.hasLoggedEntries ? (
            <>
              <strong>{formatZar(savings.savedThisMonth)}</strong> saved this month.{' '}
              {savings.remainingToGoal > 0
                ? `${formatZar(savings.remainingToGoal)} to reach your ${formatZar(savings.goalAmount)} goal.`
                : `You beat your ${formatZar(savings.goalAmount)} monthly goal!`}
            </>
          ) : (
            <>
              Compare your list or log a shop in <strong>Order</strong> to track monthly savings toward your{' '}
              <strong>{formatZar(savings.goalAmount)}</strong> goal.
            </>
          )}
        </p>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--gb-surface-alt)]">
          <div
            className="gb-bar-fill-once h-full rounded-full bg-[var(--gb-savings)]"
            style={{
              width: `${Math.max(savings.hasLoggedEntries ? 6 : 0, savings.progressPct)}%`,
            }}
          />
        </div>

        {!savings.hasLoggedEntries && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onStartQuickList}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] whitespace-nowrap"
            >
              <span>Build a basket</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('order')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
            >
              <span>Open My Order</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
