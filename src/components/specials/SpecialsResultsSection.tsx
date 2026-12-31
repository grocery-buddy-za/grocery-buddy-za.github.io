import type {RefObject} from 'react';
import {ArrowUp, ShieldCheck} from 'lucide-react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {
  EXPIRED_SHOP_NOTICE,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../../lib/format';
import {getNextSpecialsLimit, shouldShowBackToTop} from '../../lib/saShopper';
import {
  canShowExpiredShopNotice,
  getShopCatalogueStatus,
  resolveSpecialsDisplayState,
} from '../../lib/specialsLoading';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';
import {InfoTooltip} from '../InfoTooltip';
import {TrustLine} from '../TrustLine';
import {CardRewardsPerksRow} from './CardRewardsPerksRow';
import {SpecialsProductCard} from './SpecialsProductCard';
import {SpecialsGridSkeleton} from '../ViewSkeleton';

interface SpecialsResultsSectionProps {
  resultsRef: RefObject<HTMLDivElement | null>;
  loadMoreRef: RefObject<HTMLDivElement | null>;
  catalogueLength: number;
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueWarning: string | null;
  catalogueMeta: CatalogueMeta | null;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  selectedShopLoaded?: boolean;
  isLoadingSelectedShop?: boolean;
  selectedShopError?: string | null;
  selectedCategoryLoaded?: boolean;
  isLoadingSelectedCategory?: boolean;
  selectedCategoryError?: string | null;
  currentShopCounts?: Partial<Record<ShopKey, number>>;
  language?: LanguageCode;
  searchQuery: string;
  deferredSearchQuery: string;
  fuzzyUsedQuery: string | null;
  selectedShop: 'all' | ShopKey;
  selectedCategory: CategoryKey;
  inferredAisle: CategoryKey | null;
  inferredAisleLabel: string | null;
  ownedCards: LoyaltyCardKey[];
  filteredProducts: IndexedProduct[];
  visibleProducts: IndexedProduct[];
  visibleLimit: number;
  pageSize: number;
  scrollDepthY: number;
  order: Record<string, number>;
  unitPricesEnabled: boolean;
  isProductWatched: (prod: IndexedProduct) => boolean;
  onRetryLoad?: () => void;
  onRetryFullCatalogue?: () => void;
  onRetryShop?: (shop: ShopKey) => void;
  onRetryCategory?: (cat: CategoryKey) => void;
  onJumpToInferredAisle: (aisle: CategoryKey) => void;
  onCheckAllStores: () => void;
  onResetFilters: () => void;
  onLoadMore: (next: number) => void;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onToggleCard?: (card: LoyaltyCardKey) => void;
  sortLabel?: string;
  activeFilterLabels?: string[];
}

export function SpecialsResultsSection({
  resultsRef,
  loadMoreRef,
  catalogueLength,
  catalogueStatus,
  catalogueWarning,
  catalogueMeta,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  selectedShopLoaded = false,
  isLoadingSelectedShop = false,
  selectedShopError = null,
  selectedCategoryLoaded = false,
  isLoadingSelectedCategory = false,
  selectedCategoryError = null,
  currentShopCounts: _currentShopCounts,
  language = 'en',
  searchQuery,
  deferredSearchQuery,
  fuzzyUsedQuery,
  selectedShop,
  selectedCategory,
  inferredAisle,
  inferredAisleLabel,
  ownedCards,
  filteredProducts,
  visibleProducts,
  visibleLimit,
  pageSize,
  scrollDepthY,
  order,
  unitPricesEnabled,
  isProductWatched,
  onRetryLoad,
  onRetryFullCatalogue,
  onRetryShop,
  onRetryCategory,
  onJumpToInferredAisle,
  onCheckAllStores,
  onResetFilters,
  onLoadMore,
  onOpenProduct,
  onToggleOrder,
  onToggleWatch,
  onToggleCard,
  sortLabel,
  activeFilterLabels = [],
}: SpecialsResultsSectionProps) {
  const todayIso = useJhbTodayIso();
  const selectedMeta = selectedShop !== 'all' ? catalogueMeta?.shops[selectedShop] : undefined;
  const selectedStatus =
    selectedShop !== 'all' ? getShopCatalogueStatus(selectedMeta, todayIso) : null;
  const displayState = resolveSpecialsDisplayState({
    catalogueStatus,
    catalogueLength,
    fullCatalogueLoaded,
    isLoadingFullCatalogue,
    fullCatalogueError,
    selectedShop,
    selectedShopLoaded,
    isLoadingSelectedShop,
    selectedShopError,
    selectedCategory,
    selectedCategoryLoaded,
    isLoadingSelectedCategory,
    selectedCategoryError,
    filteredCount: filteredProducts.length,
  });
  const showExpiredNotice =
    selectedShop !== 'all' &&
    canShowExpiredShopNotice(fullCatalogueLoaded, selectedMeta, todayIso);
  const selectedHasNoCurrent =
    selectedShop !== 'all' &&
    fullCatalogueLoaded &&
    Boolean(selectedStatus?.hasNoCurrent);
  const activeRetryError =
    selectedShop !== 'all' && selectedShopError
      ? selectedShopError
      : selectedCategory !== 'all' && selectedCategoryError
        ? selectedCategoryError
        : fullCatalogueError;
  const handleRetry = () => {
    if (selectedShop !== 'all' && selectedShopError && onRetryShop) {
      onRetryShop(selectedShop);
    } else if (selectedCategory !== 'all' && selectedCategoryError && onRetryCategory) {
      onRetryCategory(selectedCategory);
    } else if (fullCatalogueError && onRetryFullCatalogue) {
      onRetryFullCatalogue();
    } else {
      onRetryLoad?.();
    }
  };
  // Never surface "New specials coming" or "No matching specials" while full catalogue isn't loaded.
  const effectiveDisplayState =
    displayState === 'empty' && !fullCatalogueLoaded && !(selectedCategory !== 'all' && selectedCategoryLoaded)
      ? (selectedCategory !== 'all' && selectedCategoryError && !isLoadingSelectedCategory) ||
        (fullCatalogueError && !isLoadingFullCatalogue)
        ? 'error'
        : 'skeleton'
      : displayState;

  return (
    <>
      <TrustLine
        language={language}
        catalogueMeta={catalogueMeta}
        selectedShop={selectedShop}
        fullCatalogueLoaded={fullCatalogueLoaded}
        className="px-1"
      />
      <div
        id="specials-product-grid"
        ref={resultsRef}
        className="scroll-mt-20 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--gb-text-muted)]"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="font-display text-base font-bold text-[var(--gb-text)] mr-1">
            {searchQuery.trim() ? `Results for “${searchQuery.trim()}”` : 'All specials'}
          </h2>
          <span className="tabular-nums">
            {effectiveDisplayState === 'skeleton' ? (
              selectedCategory !== 'all' && !fullCatalogueLoaded && !selectedCategoryLoaded
                ? 'Loading aisle…'
                : 'Loading specials…'
            ) : effectiveDisplayState === 'error' ? (
              selectedCategory !== 'all' && selectedCategoryError
                ? 'Couldn’t load aisle'
                : 'Couldn’t load specials'
            ) : !fullCatalogueLoaded && selectedCategory === 'all' && selectedShop === 'all' ? (
              <>
                Showing {visibleProducts.length.toLocaleString('en-ZA')} featured specials · Loading all…
              </>
            ) : !fullCatalogueLoaded && selectedShop !== 'all' && !selectedShopLoaded ? (
              'Loading specials…'
            ) : (
              <>
                Showing {visibleProducts.length.toLocaleString('en-ZA')} of{' '}
                {filteredProducts.length.toLocaleString('en-ZA')}
              </>
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex flex-wrap items-center gap-1 text-xs text-[var(--gb-text-muted)]">
            {selectedShop !== 'all' &&
              selectedStatus &&
              (() => {
                return (
                  <>
                    <span
                      className={
                        showExpiredNotice || (fullCatalogueLoaded && selectedStatus.expiringSoon)
                          ? 'font-semibold text-[var(--gb-warning)]'
                          : ''
                      }
                    >
                      {showExpiredNotice
                        ? EXPIRED_SHOP_NOTICE
                        : selectedStatus.ended
                          ? 'Current specials'
                          : selectedStatus.label}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                );
              })()}
            <span className="inline-flex items-center gap-0.5">
              <span>Prices may differ by store/province</span>
              <InfoTooltip
                topic="province"
                ariaLabel="Why prices may differ by store or province"
                className="-my-2 -mx-1"
              />
            </span>
          </span>
        </div>
        {inferredAisleLabel && selectedCategory === 'all' && inferredAisle && (
          <button
            type="button"
            onClick={() => onJumpToInferredAisle(inferredAisle)}
            className="min-h-[44px] inline-flex items-center font-semibold text-[var(--gb-brand)] hover:underline"
          >
            Jump to {inferredAisleLabel} aisle →
          </button>
        )}
      </div>

      {(sortLabel || activeFilterLabels.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-[var(--gb-text-muted)]">
          {sortLabel && <span>Sorted by {sortLabel}</span>}
          {sortLabel && activeFilterLabels.length > 0 && <span aria-hidden="true">·</span>}
          {activeFilterLabels.length > 0 && (
            <span>Filters: {activeFilterLabels.join(', ')}</span>
          )}
        </div>
      )}

      {selectedShop !== 'all' &&
        (selectedShop === 'dischem' ||
          selectedShop === 'clicks' ||
          (ownedCards.includes('vitality') &&
            Boolean(getStoreLoyaltyProgram(selectedShop).vitality))) &&
        (() => {
          const loyalty = getStoreLoyaltyProgram(selectedShop);
          return (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug ${loyalty.surfaceClass} ${loyalty.borderClass} text-[var(--gb-text)]`}
            >
              <ShieldCheck
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${loyalty.textClass}`}
                aria-hidden="true"
              />
              <p className="min-w-0">
                <strong className={loyalty.textClass}>{loyalty.name}:</strong> {loyalty.shortBenefit}
                {loyalty.vitality && (
                  <>
                    {' '}
                    <strong className="text-[var(--gb-brand)]">Vitality {loyalty.vitality.program}:</strong>{' '}
                    {loyalty.vitality.headline} on marked &ldquo;V&rdquo; items (link your {loyalty.name}).
                  </>
                )}
              </p>
            </div>
          );
        })()}

      {(selectedShop === 'checkers' || selectedShop === 'shoprite') && (
        <CardRewardsPerksRow shop={selectedShop} />
      )}

      {catalogueWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3.5 py-2 text-xs text-[var(--gb-warning)]"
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

      {fuzzyUsedQuery && (
        <p
          role="status"
          className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-info-bg)] px-3.5 py-2 text-xs text-[var(--gb-info-on-soft)]"
        >
          No exact match for &ldquo;{deferredSearchQuery.trim()}&rdquo; — showing closest matches for{' '}
          <strong>&ldquo;{fuzzyUsedQuery}&rdquo;</strong>.
        </p>
      )}

      {effectiveDisplayState === 'skeleton' ? (
        <SpecialsGridSkeleton />
      ) : effectiveDisplayState === 'error' ? (
        <div
          role="alert"
          data-testid="specials-load-error"
          className="rounded-2xl bg-[var(--gb-surface)] p-6 text-center shadow-[var(--gb-shadow-card)] space-y-3"
        >
          <p className="text-sm font-bold text-[var(--gb-text)]">
            {activeRetryError || 'Ag no — we couldn’t load current specials right now'}
          </p>
          <p className="mx-auto max-w-md text-xs text-[var(--gb-text-muted)]">
            Check your connection or tap below to try fetching the latest prices again.
          </p>
          {(onRetryShop || onRetryCategory || onRetryFullCatalogue || onRetryLoad) && (
            <button
              type="button"
              data-testid="specials-retry-button"
              onClick={handleRetry}
              className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 text-xs sm:text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      ) : effectiveDisplayState === 'empty' ? (
        selectedHasNoCurrent ? (
          <div
            data-testid="expired-shop-notice"
            className="rounded-2xl bg-[var(--gb-surface)] p-6 text-center shadow-[var(--gb-shadow-card)] space-y-2"
          >
            <p className="text-base font-bold text-[var(--gb-text)]">
              {EXPIRED_SHOP_NOTICE}
            </p>
            <p className="mx-auto max-w-md text-xs text-[var(--gb-text-muted)]">
              {getShopInfo(selectedShop).label}&apos;s previous specials have ended, so we&apos;ve
              hidden them until the new catalogue is ready. You can still browse current specials
              from other stores.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onCheckAllStores}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 py-2 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]"
              >
                Check all stores
              </button>
            </div>
          </div>
        ) : (
        <div className="rounded-2xl bg-[var(--gb-surface)] p-6 text-center shadow-[var(--gb-shadow-card)]">
          <p className="text-sm font-semibold text-[var(--gb-text)]">
            {searchQuery.trim()
              ? `No specials available for “${searchQuery.trim()}” right now`
              : 'No matching specials found'}
          </p>
          <p className="mt-1 text-xs text-[var(--gb-text-muted)]">
            {selectedShop !== 'all'
              ? 'Not listed at this store right now. Check all stores or reset filters.'
              : 'Try a shorter item name like milk, bread or eggs, or pick another aisle.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {selectedShop !== 'all' && (
              <button
                type="button"
                onClick={onCheckAllStores}
                className="min-h-[48px] rounded-xl bg-[var(--gb-brand)] px-5 py-2 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]"
              >
                Check all stores
              </button>
            )}
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[48px] rounded-xl bg-[var(--gb-text)] px-5 py-2 text-xs font-semibold text-[var(--gb-surface)]"
            >
              Reset filters
            </button>
          </div>
        </div>
        )
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {visibleProducts.map((item, itemIdx) => (
            <SpecialsProductCard
              key={item.id}
              item={item}
              itemIdx={itemIdx}
              qty={order[item.id] || 0}
              watched={isProductWatched(item)}
              shopMetaForItem={catalogueMeta?.shops[item.store]}
              ownedCards={ownedCards}
              unitPricesEnabled={unitPricesEnabled}
              language={language}
              onOpenProduct={onOpenProduct}
              onToggleOrder={onToggleOrder}
              onToggleWatch={onToggleWatch}
              onToggleCard={onToggleCard}
            />
          ))}
        </div>
      )}

      {(visibleLimit < filteredProducts.length ||
        shouldShowBackToTop(scrollDepthY, visibleLimit)) && (
        <div
          ref={visibleLimit < filteredProducts.length ? loadMoreRef : undefined}
          className="pt-3 flex flex-col items-center gap-2"
        >
          {visibleLimit < filteredProducts.length && (
            <>
              <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                Showing {visibleProducts.length.toLocaleString('en-ZA')} of{' '}
                {filteredProducts.length.toLocaleString('en-ZA')} specials
              </p>
              <button
                type="button"
                onClick={() =>
                  onLoadMore(getNextSpecialsLimit(visibleLimit, pageSize, filteredProducts.length))
                }
                className="min-h-[48px] rounded-xl bg-[var(--gb-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)] shadow-[var(--gb-shadow-card)] hover:bg-[var(--gb-surface-alt)]"
              >
                Load more specials (
                {(filteredProducts.length - visibleLimit).toLocaleString('en-ZA')} remaining)
              </button>
            </>
          )}
          {shouldShowBackToTop(scrollDepthY, visibleLimit) && (
            <button
              type="button"
              onClick={() =>
                document.getElementById('scroll-area')?.scrollTo({top: 0, behavior: 'smooth'})
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-4 text-xs font-semibold text-[var(--gb-text)] hover:opacity-85 transition-colors"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to top</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}
