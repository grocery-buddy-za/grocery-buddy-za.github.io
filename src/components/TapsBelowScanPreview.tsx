import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  TrendingDown,
} from 'lucide-react';
import {useMemo} from 'react';
import {formatZar, getShopInfo} from '../lib/format';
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
}

export function SingleItemPriceBarCard({
  result,
  ownedCards,
  showFullCards,
  onToggleFullCards,
  onCompareOnList,
  onQuickAddProduct,
  onOpenProduct,
}: SingleItemBarCardProps) {
  const summary = useMemo(
    () => computeStorePriceBars(result.perStore, ownedCards),
    [result.perStore, ownedCards]
  );

  if (!result.cheapestProduct || summary.rows.length === 0) {
    return (
      <div className="mt-3 rounded-xl border border-zinc-200 dark:border-[#272C37] bg-zinc-50 dark:bg-[#0D1017] px-3.5 py-3 text-sm text-zinc-600 dark:text-[#A9AFBB]">
        No match yet. Try milk, bread, eggs, oil or chakalaka.
      </div>
    );
  }

  return (
    <div
      data-testid="preview-price-bars-card"
      className="mt-4 rounded-2xl border border-zinc-200/80 dark:border-[#272C37] bg-zinc-50/90 dark:bg-[#0D1017] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <ItemTile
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
          <p className="text-[11px] font-semibold text-zinc-500 dark:text-[#A9AFBB]">
            Cheapest store comparison
          </p>
          <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-[#F3F4F7] line-clamp-1">
            {result.cheapestProduct.name}
          </h3>
        </div>
      </div>

      {/* Horizontal price bars sorted cheapest first */}
      <div className="space-y-2">
        {summary.rows.map((row) => (
          <button
            key={row.store}
            type="button"
            onClick={() => onOpenProduct(row.product.id)}
            aria-label={`${row.label}: ${formatZar(row.price)}${row.isCheapest ? ', cheapest' : ''}`}
            className={`group flex min-h-[48px] w-full flex-col gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 dark:focus-visible:ring-[#FF9DB5] ${
              row.isCheapest
                ? 'border-emerald-300/90 dark:border-[#3DDC97]/50 bg-white dark:bg-[#161A22] shadow-xs'
                : 'border-zinc-200/75 dark:border-[#272C37] bg-white/85 dark:bg-[#161A22]/80 hover:border-zinc-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <ShopLogo store={row.store} size="sm" />
                <span
                  className={`font-semibold truncate ${
                    row.isCheapest
                      ? 'text-zinc-900 dark:text-[#F3F4F7]'
                      : 'text-zinc-700 dark:text-[#A9AFBB]'
                  }`}
                >
                  {row.label}
                </span>
                {row.isCheapest && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#3DDC97]/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-[#3DDC97] shrink-0">
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Cheapest</span>
                  </span>
                )}
              </div>
              <span
                className={`font-mono font-bold tabular-nums shrink-0 ${
                  row.isCheapest
                    ? 'text-emerald-800 dark:text-[#3DDC97]'
                    : 'text-zinc-900 dark:text-[#F3F4F7]'
                }`}
              >
                {formatZar(row.price)}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-[#272C37]">
              <div
                className={`gb-bar-fill-once h-full rounded-full ${
                  row.isCheapest
                    ? 'bg-[#3DDC97]'
                    : 'bg-zinc-400/70 dark:bg-zinc-500/80'
                }`}
                style={{width: `${row.barPct}%`}}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Signature yellow savings strip */}
      {summary.saveVsDearest > 0 && (
        <div className="rounded-xl bg-[#FFD800] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#1A1720] tabular-nums">
          Save {formatZar(summary.saveVsDearest)} · {summary.savingsPct}% less than the dearest
        </div>
      )}

      {/* Primary actions */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onQuickAddProduct(result.cheapestProduct!)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#9E0B38] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#87092F] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9DB5]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add to Order</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onCompareOnList(result.fuzzyCorrectedQuery || result.query)
          }
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-300 dark:border-[#272C37] bg-white dark:bg-[#161A22] px-3.5 text-xs font-semibold text-zinc-800 dark:text-[#F3F4F7] hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
        >
          <span>Compare on list</span>
        </button>
        <button
          type="button"
          onClick={onToggleFullCards}
          aria-expanded={showFullCards}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-zinc-700 dark:text-[#FF9DB5] hover:underline whitespace-nowrap"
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
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  order: Record<string, number>;
  spendingHistory: SpendLogEntry[];
  onQuickAddProduct: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onStartQuickList: () => void;
}

export function HomeTapsBelowScan({
  catalogue,
  catalogueMeta,
  ownedCards,
  order,
  spendingHistory,
  onQuickAddProduct,
  onOpenProduct,
  onNavigate,
  onStartQuickList,
}: HomeHighlightsProps) {
  const topDeals = useMemo(
    () => pickTopWeeklyDeals(catalogue, ownedCards, catalogueMeta, 8),
    [catalogue, ownedCards, catalogueMeta]
  );

  const monthKey = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const savings = useMemo(
    () => computeMonthlySavingsSummary(spendingHistory, monthKey, 500),
    [spendingHistory, monthKey]
  );

  return (
    <div className="space-y-4">
      {/* Best deals this week — vibrant grocery deal strip with product imagery & 1-tap add */}
      {topDeals.length > 0 && (
        <section
          aria-labelledby="best-deals-heading"
          className="rounded-2xl border border-zinc-200/75 dark:border-[#272C37] bg-white dark:bg-[#161A22] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="best-deals-heading"
                className="text-base sm:text-lg font-bold text-zinc-900 dark:text-[#F3F4F7]"
              >
                Best deals this week
              </h2>
              <p className="text-xs text-zinc-500 dark:text-[#A9AFBB]">
                Top grocery markdowns across SA stores right now
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('specials')}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs sm:text-sm font-semibold text-[#9E0B38] dark:text-[#FF9DB5] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9DB5]"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
            {topDeals.map(({product, effectivePrice, savingAmount}) => {
              const inOrderQty = order[product.id] || 0;
              const shopLabel = getShopInfo(product.store).label;

              return (
                <div
                  key={product.id}
                  data-testid="weekly-deal-card"
                  className="flex min-h-[164px] w-[238px] shrink-0 flex-col justify-between rounded-xl border border-zinc-200/80 dark:border-[#272C37] bg-zinc-50/75 dark:bg-[#0D1017] p-3 transition-colors hover:border-[#9E0B38]/40 dark:hover:border-[#FF9DB5]/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ShopLogo store={product.store} size="sm" />
                      <span className="sr-only">{shopLabel}</span>
                    </div>
                    <span className="inline-flex items-center rounded-md bg-[#FFD800] px-2 py-0.5 text-[11px] font-bold text-[#1A1720] tabular-nums whitespace-nowrap shrink-0">
                      Save {formatZar(savingAmount)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="mt-2.5 flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9DB5]"
                  >
                    <ItemTile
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
                    <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-[#F3F4F7] line-clamp-2">
                      {product.name}
                    </span>
                  </button>

                  <div className="mt-3 flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/60 dark:border-[#272C37]">
                    <span className="font-mono text-base font-bold text-zinc-900 dark:text-[#F3F4F7] tabular-nums whitespace-nowrap shrink-0">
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
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9DB5] ${
                        inOrderQty > 0
                          ? 'bg-emerald-700 text-white'
                          : 'bg-[#9E0B38] text-white hover:bg-[#87092F]'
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

      {/* Your savings card */}
      <section
        aria-labelledby="monthly-savings-heading"
        className="rounded-2xl border border-zinc-200/75 dark:border-[#272C37] bg-white dark:bg-[#161A22] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingDown
              className="h-4 w-4 text-emerald-700 dark:text-[#3DDC97]"
              aria-hidden="true"
            />
            <h2
              id="monthly-savings-heading"
              className="text-base font-bold text-zinc-900 dark:text-[#F3F4F7]"
            >
              Your savings
            </h2>
          </div>
          <span className="font-mono text-xs font-bold text-emerald-700 dark:text-[#3DDC97] tabular-nums">
            {savings.progressPct}% of goal
          </span>
        </div>

        <p className="text-sm text-zinc-700 dark:text-[#F3F4F7] tabular-nums">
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

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200/80 dark:bg-[#272C37]">
          <div
            className="gb-bar-fill-once h-full rounded-full bg-[#3DDC97]"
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#9E0B38] px-3.5 text-xs font-semibold text-white hover:bg-[#87092F] whitespace-nowrap"
            >
              <span>Build a basket</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('order')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-[#272C37] px-3.5 text-xs font-semibold text-zinc-700 dark:text-[#F3F4F7] hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <span>Open My Order</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
