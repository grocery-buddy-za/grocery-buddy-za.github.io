import {
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Flag,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  Scale,
  Store,
} from 'lucide-react';
import {useMemo} from 'react';
import {useNearbyStores} from '../../hooks/useNearbyStores';
import {formatZar, getShopFreshness, getShopInfo} from '../../lib/format';
import {formatQuickCheapestNearYou} from '../../lib/whereToBuy';
import {
  countStoresWithOffers,
  describePricingConditions,
  formatCheapestQualifier,
  formatPackUnitPrice,
  getMatchPrecisionBadge,
  getSingleStoreMessage,
  hasDifferingPackSizes,
  sortComparisonProducts,
} from '../../lib/honestComparison';
import {t, tFormat} from '../../lib/i18n';
import {
  getSingleUnitPrice,
  type SingleItemSearchResult,
  type SingleItemSortMode,
} from '../../lib/matcher';
import {computeStorePriceBars} from '../../lib/priceBars';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

interface HomeQuickCompareCardProps {
  language: LanguageCode;
  query: string;
  result: SingleItemSearchResult;
  catalogueMeta: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  sortMode: SingleItemSortMode;
  onSortModeChange: (mode: SingleItemSortMode) => void;
  onToggleCard: (card: LoyaltyCardKey) => void;
  showAllStoreCards: boolean;
  onToggleShowAllStoreCards: () => void;
  expandedStores: Record<string, boolean>;
  onToggleStoreExpand: (store: string) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onCompareOnList: (query: string) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice: (product: IndexedProduct) => void;
}

export function HomeQuickCompareCard({
  language,
  query,
  result,
  catalogueMeta,
  ownedCards,
  sortMode,
  onSortModeChange,
  onToggleCard,
  showAllStoreCards,
  onToggleShowAllStoreCards,
  expandedStores,
  onToggleStoreExpand,
  onQuickAddProduct,
  onCompareOnList,
  onOpenProduct,
  onReportWrongPrice,
}: HomeQuickCompareCardProps) {
  const effectiveQuery = result.fuzzyCorrectedQuery || result.query || query;
  const {branches, locating, loading: locatingBranches, requestLocation} = useNearbyStores();

  const nearYou = useMemo(
    () =>
      formatQuickCheapestNearYou({
        result,
        branches,
        ownedCards,
      }),
    [result, branches, ownedCards]
  );

  const summary = useMemo(
    () => computeStorePriceBars(result.perStore, ownedCards),
    [result.perStore, ownedCards]
  );

  const matchedProducts = useMemo(
    () =>
      summary.rows.map((r) => r.product),
    [summary.rows]
  );

  const differingSizes = useMemo(
    () => hasDifferingPackSizes(matchedProducts),
    [matchedProducts]
  );

  const orderedRows = useMemo(() => {
    if (summary.rows.length <= 1) return summary.rows;
    const sortedProducts = sortComparisonProducts(
      matchedProducts,
      ownedCards,
      sortMode === 'unit' ? 'unitPrice' : 'price'
    );
    const byId = new Map(summary.rows.map((r) => [r.product.id, r]));
    return sortedProducts
      .map((p) => byId.get(p.id))
      .filter((r): r is (typeof summary.rows)[number] => Boolean(r));
  }, [summary.rows, matchedProducts, ownedCards, sortMode]);

  const storesMap = useMemo(() => {
    const map: Record<string, IndexedProduct[]> = {};
    for (const row of result.perStore) {
      if (row.best) {
        map[row.store] = [row.best, ...row.alternatives];
      }
    }
    return map;
  }, [result.perStore]);

  const storeCountWithOffers = useMemo(
    () => countStoresWithOffers(storesMap),
    [storesMap]
  );

  if (!result.cheapestProduct || orderedRows.length === 0) {
    const trimmed = query.trim();
    const isBarcode = /^\d{6,14}$/.test(trimmed);
    const isComingSoonStore = /\bboxer\b/i.test(trimmed);
    return (
      <div
        data-testid="home-no-result-card"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 p-4 text-left space-y-1.5"
      >
        <p className="text-sm font-semibold text-[var(--gb-text)]">
          {isBarcode
            ? `Barcode "${trimmed}" was not found in store catalogues.`
            : isComingSoonStore
              ? 'Boxer catalogue is not loaded yet (coming soon).'
              : `No current specials matched "${trimmed}" right now.`}
        </p>
        <p className="text-xs text-[var(--gb-text-muted)]">
          {isBarcode
            ? 'Try typing the product name instead (for example: Sunfoil 2L, milk, or bread).'
            : 'Check your spelling or try a shorter name like milk, bread, 30 eggs, or oil.'}
        </p>
      </div>
    );
  }

  const heroRow = orderedRows[0];
  const heroQualifier = formatCheapestQualifier(heroRow.product, catalogueMeta);
  const singleStoreNotice =
    storeCountWithOffers === 1 ? getSingleStoreMessage(heroRow.store) : null;

  return (
    <div
      data-testid="preview-price-bars-card"
      className="gb-fade-slide-in rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3.5 sm:p-4 text-left space-y-3.5 shadow-[var(--gb-shadow-card)]"
    >
      {result.fuzzyCorrectedQuery && (
        <p
          role="status"
          className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-info-bg)] px-3 py-2 text-xs font-medium text-[var(--gb-info-on-soft)]"
        >
          No exact match for &ldquo;{result.query}&rdquo; — showing closest matches for{' '}
          <strong>&ldquo;{result.fuzzyCorrectedQuery}&rdquo;</strong>.
        </p>
      )}

      {/* Header summary */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ItemTile
            id={heroRow.product.id}
            eans={heroRow.product.eans}
            name={heroRow.product.name}
            category={heroRow.product.category}
            store={heroRow.product.store}
            image={heroRow.product.image}
            imageWeb={heroRow.product.image_web}
            imageUrl={heroRow.product.image_url}
            fallbackImage={heroRow.product.fallbackImage}
            size="sm"
            priority
          />
          <div className="min-w-0 flex-1">
            {singleStoreNotice ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gb-info-on-soft)]">
                <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {tFormat(language, 'compare_only_store', {
                    store: getShopInfo(heroRow.store).label,
                  })}
                </span>
              </p>
            ) : (
              <p className="text-xs font-semibold text-[var(--gb-savings-on-soft)]">
                {sortMode === 'unit'
                  ? 'Best unit value'
                  : t(language, 'home_cheapest_label')}{' '}
                {t(language, 'compare_cheapest_qualifier')}
                {heroQualifier.validToLabel
                  ? ` · ${heroQualifier.validToLabel}`
                  : ''}
              </p>
            )}
            <h3 className="text-sm sm:text-base font-bold leading-snug text-[var(--gb-text)] break-words">
              {heroRow.product.name}
            </h3>
          </div>
        </div>

        {(differingSizes || orderedRows.length > 1) && (
          <div
            role="group"
            aria-label="Sort store prices"
            className="inline-flex items-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-0.5 shrink-0"
          >
            <button
              type="button"
              data-testid="quick-compare-sort-price"
              aria-pressed={sortMode === 'price'}
              onClick={() => onSortModeChange('price')}
              className={`min-h-[44px] rounded-[10px] px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                sortMode === 'price'
                  ? 'bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-2xs'
                  : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
              }`}
            >
              {t(language, 'compare_sort_price')}
            </button>
            <button
              type="button"
              data-testid="quick-compare-sort-unit"
              aria-pressed={sortMode === 'unit'}
              onClick={() => onSortModeChange('unit')}
              className={`inline-flex min-h-[44px] items-center gap-1 rounded-[10px] px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                sortMode === 'unit'
                  ? 'bg-[var(--gb-surface)] text-[var(--gb-brand-on-soft)] shadow-2xs'
                  : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
              }`}
            >
              <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t(language, 'compare_sort_unit')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Store logo chips + comparison rows */}
      <div className="space-y-2">
        {orderedRows.map((row, idx) => {
          const isWinnerRow =
            orderedRows.length > 1 &&
            (sortMode === 'unit' ? idx === 0 : row.isCheapest);
          const precision = getMatchPrecisionBadge(effectiveQuery, row.product);
          const pricing = describePricingConditions(row.product, ownedCards);
          const unitInfo = formatPackUnitPrice(row.product, ownedCards);
          const rowQual = formatCheapestQualifier(row.product, catalogueMeta);

          return (
            <div
              key={row.store}
              data-testid={`home-compare-row-${row.store}`}
              className={`rounded-xl border transition-colors ${
                isWinnerRow
                  ? 'border-[var(--gb-savings)]/60 bg-[var(--gb-savings-bg)]/45'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/35 hover:border-[var(--gb-text-muted)]/50'
              }`}
            >
              <div className="flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => onOpenProduct(row.product.id)}
                  aria-label={`${row.label}: ${formatZar(row.price)}${isWinnerRow ? `, ${t(language, 'home_cheapest_label')}` : ''}`}
                  className="flex min-h-[48px] flex-1 flex-col gap-1.5 rounded-xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] min-w-0"
                >
                  <div className="flex items-start justify-between gap-2.5 w-full">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                      <ShopLogo store={row.store} size="sm" />
                      {isWinnerRow && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white shrink-0">
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{t(language, 'home_cheapest_label')}</span>
                        </span>
                      )}
                      {precision.kind === 'similar' && (
                        <span className="inline-flex items-center rounded-md bg-[var(--gb-warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--gb-warning)] shrink-0">
                          {precision.label}
                        </span>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`gb-price text-base font-bold tabular-nums ${
                          isWinnerRow
                            ? 'text-[var(--gb-savings)]'
                            : 'text-[var(--gb-text)]'
                        }`}
                      >
                        {formatZar(row.price)}
                      </span>
                      <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                        {unitInfo.label}
                      </p>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gb-surface-alt)]">
                    <div
                      className={`gb-bar-fill-once h-full rounded-full ${
                        isWinnerRow
                          ? 'bg-[var(--gb-savings)]'
                          : 'bg-[var(--gb-text-muted)]/55'
                      }`}
                      style={{width: `${row.barPct}%`}}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--gb-text-muted)]">
                    <span className="font-medium text-[var(--gb-text-secondary)] break-words">
                      {row.product.name}
                    </span>
                    {rowQual.validToLabel && (
                      <span className="shrink-0">{rowQual.validToLabel}</span>
                    )}
                    {pricing.hasCardOffer && pricing.cardPriceText && (
                      <span className="shrink-0 font-semibold text-[var(--gb-info-on-soft)]">
                        {pricing.cardPriceLabel}: {pricing.cardPriceText} (Shelf:{' '}
                        {pricing.shelfPriceText})
                      </span>
                    )}
                    {pricing.multiBuyLabel && (
                      <span className="shrink-0 font-semibold text-[var(--gb-info-on-soft)]">
                        {pricing.multiBuyLabel}
                      </span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onReportWrongPrice(row.product)}
                  aria-label={`${t(language, 'compare_report_wrong_price')} — ${row.label}`}
                  title={t(language, 'compare_report_wrong_price')}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl px-2 text-xs font-medium text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
                >
                  <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {pricing.hasCardOffer && row.product.card && (
                <div className="border-t border-[var(--gb-border)]/70 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pricing.cardApplied}
                    onClick={() => onToggleCard(row.product.card!)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-left text-xs font-semibold transition-colors ${
                      pricing.cardApplied
                        ? 'text-[var(--gb-savings-on-soft)]'
                        : 'text-[var(--gb-info-on-soft)] hover:underline'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {t(language, 'compare_have_card')} ({pricing.cardProgramName}):{' '}
                      {pricing.cardApplied ? 'Applied' : 'Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReportWrongPrice(row.product)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-text)] hover:underline whitespace-nowrap"
                  >
                    <span>{t(language, 'compare_report_wrong_price')}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Cheapest near you once location/branches are available */}
      {nearYou && (
        <div
          data-testid="quick-cheapest-near-you"
          className="flex items-center gap-2 rounded-xl border border-[var(--gb-savings)]/30 bg-[var(--gb-savings-bg)]/70 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--gb-savings-on-soft)] tabular-nums"
        >
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{nearYou.text}</span>
        </div>
      )}

      {/* Save callout */}
      {summary.saveVsDearest > 0 && orderedRows.length > 1 && (
        <div
          data-testid="home-save-callout"
          className="rounded-xl border border-[var(--gb-savings)]/30 bg-[var(--gb-savings-bg)] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[var(--gb-savings-on-soft)] tabular-nums"
        >
          {tFormat(language, 'home_save_by_choosing', {
            amount: formatZar(summary.saveVsDearest),
            store: summary.rows[0]?.label || getShopInfo(heroRow.store).label,
          })}
        </div>
      )}

      {/* Result card actions */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onQuickAddProduct(heroRow.product)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand-on-soft)]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t(language, 'product_add_to_order')}</span>
        </button>
        <button
          type="button"
          onClick={() => onCompareOnList(effectiveQuery)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
        >
          <span>Compare on list</span>
        </button>
        {!nearYou && (
          <button
            type="button"
            data-testid="quick-compare-find-near-me"
            onClick={() => requestLocation()}
            disabled={locating || locatingBranches}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] disabled:opacity-60 whitespace-nowrap"
          >
            {locating || locatingBranches ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5 shrink-0 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
            )}
            <span>{locating || locatingBranches ? 'Checking...' : 'Find near me'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleShowAllStoreCards}
          aria-expanded={showAllStoreCards}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline whitespace-nowrap"
        >
          {showAllStoreCards ? (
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

      {/* Expandable 8-store comparison cards */}
      {showAllStoreCards && (
        <div
          data-testid="single-item-store-grid"
          className="grid grid-cols-1 gap-2.5 pt-2 border-t border-[var(--gb-border)] lg:grid-cols-2"
        >
          {result.perStore.map((row) => {
            const allOffers = row.best ? [row.best, ...row.alternatives] : [];
            const isExpanded = Boolean(expandedStores[row.store]);
            const visibleOffers = isExpanded ? allOffers : allOffers.slice(0, 3);
            const hiddenCount = Math.max(0, allOffers.length - visibleOffers.length);
            const fresh = getShopFreshness(catalogueMeta?.shops[row.store], row.best);

            return (
              <div
                key={row.store}
                data-store-card={row.store}
                className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/40 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShopLogo store={row.store} size="sm" />
                    <span className="text-xs font-semibold text-[var(--gb-text)] truncate">
                      {row.label}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--gb-text-muted)] shrink-0">
                    {fresh.ended ? 'New specials coming' : fresh.label}
                  </span>
                </div>

                {visibleOffers.length > 0 ? (
                  <div className="space-y-1.5">
                    {visibleOffers.map((offer) => (
                      <div
                        key={offer.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--gb-surface)] px-2.5 py-2 border border-[var(--gb-border)]/70"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProduct(offer.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-xs font-semibold leading-snug text-[var(--gb-text)] break-words">
                            {offer.name}
                          </p>
                          <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                            {formatZar(getSingleUnitPrice(offer, ownedCards))} ·{' '}
                            {formatPackUnitPrice(offer, ownedCards).label}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReportWrongPrice(offer)}
                          aria-label={`${t(language, 'compare_report_wrong_price')} — ${offer.name}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)]"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickAddProduct(offer)}
                          aria-label={`Add ${offer.name} to order`}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      </div>
                    ))}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleStoreExpand(row.store)}
                        className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline"
                      >
                        {isExpanded ? 'Show fewer' : `Show ${hiddenCount} more`}
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--gb-text-muted)]">
                    No matching special at {row.label} right now.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
