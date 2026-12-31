import {useEffect, useMemo, useState} from 'react';
import {
  CATALOGUES,
  isCatalogueCoverActive,
  type StoreCatalogueCard,
} from '../data/storeCatalogues';
import {SPECIALS_PAGE_SIZE, useSpecialsData} from '../hooks/useSpecialsData';
import {getCurrentShopItemCounts} from '../lib/format';
import {getShopInfo} from '../lib/format';
import {t} from '../lib/i18n';
import {
  getActiveRows,
  SEASONAL_ROWS,
  type SeasonalCardItem,
  type SeasonalRowConfig,
} from '../lib/seasonalCarousel';
import {writeLastViewedCategory} from '../lib/tillSlipCache';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
  WatchedItem,
} from '../types/grocery';
import {SpecialsAisleStrip} from './specials/SpecialsAisleStrip';
import {SpecialsFilterBar} from './specials/SpecialsFilterBar';
import {SpecialsResultsSection} from './specials/SpecialsResultsSection';
import {SpecialsSeasonalCarousel} from './specials/SpecialsSeasonalCarousel';
import {SpecialsStoreFlyersRow} from './specials/SpecialsStoreFlyersRow';

export {
  CATALOGUES,
  getActiveRows,
  isCatalogueCoverActive,
  SEASONAL_ROWS,
  type SeasonalCardItem,
  type SeasonalRowConfig,
  type StoreCatalogueCard,
};

interface SpecialsViewProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  catalogueStatus?: 'loading' | 'ready' | 'error';
  catalogueWarning?: string | null;
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  loadedShops?: Partial<Record<ShopKey, boolean>>;
  loadingShops?: Partial<Record<ShopKey, boolean>>;
  shopErrors?: Partial<Record<ShopKey, string>>;
  loadedCategories?: Partial<Record<CategoryKey, boolean>>;
  loadingCategories?: Partial<Record<CategoryKey, boolean>>;
  categoryErrors?: Partial<Record<CategoryKey, string>>;
  onEnsureFullCatalogue?: () => Promise<boolean>;
  onRetryFullCatalogue?: () => void;
  onEnsureShopCatalogue?: (shop: ShopKey) => Promise<boolean>;
  onRetryShopCatalogue?: (shop: ShopKey) => void;
  onRetryCategoryChunk?: (cat: CategoryKey) => void;
  onRetryLoad?: () => void;
  order: Record<string, number>;
  ownedCards?: LoyaltyCardKey[];
  watchedItems: WatchedItem[];
  showUnitPrices?: boolean;
  onToggleUnitPrices?: () => void;
  onSelectCategoryChunk?: (cat: CategoryKey) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onQuickItemShortcut: (query: string) => void;
  onOpenBarcodeScanner?: () => void;
  onToggleCard?: (card: LoyaltyCardKey) => void;
}

export function SpecialsView({
  language,
  catalogue,
  catalogueMeta,
  catalogueStatus = 'ready',
  catalogueWarning = null,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  loadedShops,
  loadingShops,
  shopErrors,
  loadedCategories,
  loadingCategories,
  categoryErrors,
  onEnsureFullCatalogue,
  onRetryFullCatalogue,
  onEnsureShopCatalogue,
  onRetryShopCatalogue,
  onRetryCategoryChunk,
  onRetryLoad,
  order,
  ownedCards = [],
  watchedItems,
  showUnitPrices,
  onToggleUnitPrices,
  onSelectCategoryChunk,
  onToggleOrder,
  onToggleWatch,
  onOpenProduct,
  onQuickItemShortcut,
  onToggleCard,
}: SpecialsViewProps) {
  const [localShowUnitPrices, setLocalShowUnitPrices] = useState(true);
  const [comingSoonNotice, setComingSoonNotice] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const unitPricesEnabled = showUnitPrices ?? localShowUnitPrices;
  const handleToggleUnitPrices = () => {
    if (onToggleUnitPrices) onToggleUnitPrices();
    else setLocalShowUnitPrices((v) => !v);
  };

  const s = useSpecialsData({
    catalogue,
    catalogueMeta,
    catalogueStatus,
    fullCatalogueLoaded,
    ownedCards,
    watchedItems,
    onSelectCategoryChunk,
  });

  useEffect(() => {
    if (s.selectedCategory !== 'all' && !fullCatalogueLoaded) {
      onSelectCategoryChunk?.(s.selectedCategory);
    }
    if (s.selectedShop !== 'all') {
      if (!fullCatalogueLoaded || getShopInfo(s.selectedShop).deferred) {
        void onEnsureShopCatalogue?.(s.selectedShop);
      }
    } else if (!fullCatalogueLoaded && s.selectedCategory === 'all') {
      void onEnsureFullCatalogue?.();
    }
  }, [s.selectedShop, s.selectedCategory, fullCatalogueLoaded, onSelectCategoryChunk, onEnsureShopCatalogue, onEnsureFullCatalogue]);

  const handleSelectShop = (shop: 'all' | ShopKey) => {
    s.setSelectedShop(shop);
    if (shop !== 'all') {
      void onEnsureShopCatalogue?.(shop);
    } else {
      void onEnsureFullCatalogue?.();
    }
  };

  const hasActiveSearch = s.hasActiveSearch;
  const currentShopCounts = useMemo(
    () => getCurrentShopItemCounts(catalogue, catalogueMeta?.shops, s.todayIso),
    [catalogue, catalogueMeta, s.todayIso]
  );

  const activeFilterCount =
    (s.sortBy !== 'best' ? 1 : 0) +
    (s.onSpecialOnly ? 1 : 0) +
    (s.verifiedOnly ? 1 : 0) +
    (s.vatZeroOnly ? 1 : 0) +
    (s.selectedBrand !== 'all' ? 1 : 0) +
    (s.combosOnly ? 1 : 0) +
    (!unitPricesEnabled ? 1 : 0);

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <h1 className="sr-only">
        {t(language, 'nav_specials')} — South African Store Specials &amp; Flyers
      </h1>

      <SpecialsFilterBar
        language={language}
        searchQuery={s.searchQuery}
        onSearchQueryChange={s.setSearchQuery}
        onClearSearch={() => {
          s.setSearchQuery('');
          s.setDebouncedQuery('');
          s.searchInputRef.current?.focus();
        }}
        onSubmitSearch={() => s.jumpToSearchResults()}
        searchInputRef={s.searchInputRef}
        filtersOpen={filtersOpen}
        onToggleFiltersOpen={() => setFiltersOpen((v) => !v)}
        activeFilterCount={activeFilterCount}
        selectedShop={s.selectedShop}
        onSelectShop={handleSelectShop}
        comingSoonNotice={comingSoonNotice}
        onComingSoonNoticeChange={setComingSoonNotice}
        catalogueMeta={catalogueMeta}
        fullCatalogueLoaded={fullCatalogueLoaded}
        currentShopCounts={currentShopCounts}
        onSpecialOnly={s.onSpecialOnly}
        onToggleOnSpecialOnly={() => s.setOnSpecialOnly((v) => !v)}
        verifiedOnly={s.verifiedOnly}
        onToggleVerifiedOnly={() => s.setVerifiedOnly((v) => !v)}
        vatZeroOnly={s.vatZeroOnly}
        onToggleVatZeroOnly={() => s.setVatZeroOnly((v) => !v)}
        dataSaverImages={s.dataSaverImages}
        topBrands={s.topBrands}
        selectedBrand={s.selectedBrand}
        onSelectBrand={s.setSelectedBrand}
        sortBy={s.sortBy}
        onSortByChange={s.setSortBy}
        unitPricesEnabled={unitPricesEnabled}
        onToggleUnitPrices={handleToggleUnitPrices}
        combosOnly={s.combosOnly}
        onToggleCombosOnly={() => s.setCombosOnly((v) => !v)}
        hideEnded={s.hideEnded}
        onToggleHideEnded={() => s.setHideEnded((v) => !v)}
        recentSearches={s.recentSearches}
        onClearRecentSearches={s.handleClearRecentSearches}
        onSelectSuggestion={(q) => s.jumpToSearchResults(q)}
        autocompleteSuggestions={s.autocompleteSuggestions}
        topCategorySuggestions={s.topCategorySuggestions}
        onSelectCategorySuggestion={(cat) => {
          s.setSelectedCategory(cat);
          s.setSelectedAisle('all');
          writeLastViewedCategory(cat);
          onSelectCategoryChunk?.(cat);
          s.searchInputRef.current?.blur();
          requestAnimationFrame(() =>
            s.resultsRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'})
          );
        }}
      />

      <SpecialsAisleStrip
        selectedCategory={s.selectedCategory}
        selectedAisle={s.selectedAisle}
        granularAisleOptions={s.granularAisleOptions}
        onSelectCategory={(cat) => {
          s.setSelectedCategory(cat);
          s.setSelectedAisle('all');
          writeLastViewedCategory(cat);
          onSelectCategoryChunk?.(cat);
        }}
        onSelectAisle={s.setSelectedAisle}
      />

      {!hasActiveSearch && (
        <>
          <SpecialsSeasonalCarousel
            seasonalSlides={s.seasonalSlides}
            seasonalSections={s.seasonalSections}
            clampedSeasonalIdx={s.clampedSeasonalIdx}
            activeSeasonalSlide={s.activeSeasonalSlide}
            seasonalOffersMap={s.seasonalOffersMap}
            seasonalCycleTick={s.seasonalCycleTick}
            manualStoreOffsets={s.manualStoreOffsets}
            seasonalManualPaused={s.seasonalManualPaused}
            catalogueStatus={catalogueStatus}
            ownedCards={ownedCards}
            seasonalTrackRef={s.seasonalTrackRef}
            seasonalCardRefs={s.seasonalCardRefs}
            onSlideIndexChange={s.setSeasonalSlideIdx}
            onSelectSlideIndex={s.setSeasonalSlideIdx}
            onToggleManualPaused={() => s.setSeasonalManualPaused((p) => !p)}
            onHoverPausedChange={s.setSeasonalHoverPaused}
            onTrackScroll={s.handleSeasonalTrackScroll}
            onConfirm18Plus={() => s.setConfirmed18Plus(true)}
            onCycleManualStore={(slideKey, totalOffers) =>
              s.setManualStoreOffsets((prev) => ({
                ...prev,
                [slideKey]: ((prev[slideKey] ?? 0) + 1) % totalOffers,
              }))
            }
            onOpenProduct={onOpenProduct}
            onQuickItemShortcut={onQuickItemShortcut}
          />

          <SpecialsStoreFlyersRow
            mergedCatalogues={s.mergedCatalogues}
            flyerRefreshedAt={s.flyerRefreshedAt}
            nowMs={s.now.getTime()}
            hasAnyActiveCatalogueImage={s.hasAnyActiveCatalogueImage}
            isRefreshingFlyers={s.isRefreshingFlyers}
            failedCoverUrls={s.failedCoverUrls}
            onRefreshFlyers={() => void s.handleRefreshFlyers()}
            onMarkUrlFailed={(rawUrl) =>
              s.setFailedCoverUrls((prev) => (prev[rawUrl] ? prev : {...prev, [rawUrl]: true}))
            }
          />
        </>
      )}

      <SpecialsResultsSection
        resultsRef={s.resultsRef}
        loadMoreRef={s.loadMoreRef}
        catalogueLength={catalogue.length}
        catalogueStatus={catalogueStatus}
        catalogueWarning={catalogueWarning}
        catalogueMeta={catalogueMeta}
        fullCatalogueLoaded={fullCatalogueLoaded}
        isLoadingFullCatalogue={isLoadingFullCatalogue}
        fullCatalogueError={fullCatalogueError}
        selectedShopLoaded={
          s.selectedShop !== 'all' ? Boolean(loadedShops?.[s.selectedShop]) : fullCatalogueLoaded
        }
        isLoadingSelectedShop={
          s.selectedShop !== 'all' ? Boolean(loadingShops?.[s.selectedShop]) : false
        }
        selectedShopError={
          s.selectedShop !== 'all' ? shopErrors?.[s.selectedShop] ?? null : null
        }
        selectedCategoryLoaded={
          s.selectedCategory !== 'all'
            ? Boolean(loadedCategories?.[s.selectedCategory])
            : fullCatalogueLoaded
        }
        isLoadingSelectedCategory={
          s.selectedCategory !== 'all'
            ? Boolean(loadingCategories?.[s.selectedCategory])
            : false
        }
        selectedCategoryError={
          s.selectedCategory !== 'all'
            ? categoryErrors?.[s.selectedCategory] ?? null
            : null
        }
        currentShopCounts={currentShopCounts}
        language={language}
        searchQuery={s.searchQuery}
        deferredSearchQuery={s.deferredSearchQuery}
        fuzzyUsedQuery={s.fuzzyUsedQuery}
        selectedShop={s.selectedShop}
        selectedCategory={s.selectedCategory}
        inferredAisle={s.inferredAisle}
        inferredAisleLabel={s.inferredAisleLabel}
        ownedCards={ownedCards}
        filteredProducts={s.filteredProducts}
        visibleProducts={s.visibleProducts}
        visibleLimit={s.visibleLimit}
        pageSize={SPECIALS_PAGE_SIZE}
        scrollDepthY={s.scrollDepthY}
        order={order}
        unitPricesEnabled={unitPricesEnabled}
        isProductWatched={s.isProductWatched}
        onRetryLoad={onRetryLoad}
        onRetryFullCatalogue={onRetryFullCatalogue}
        onRetryShop={onRetryShopCatalogue}
        onRetryCategory={onRetryCategoryChunk}
        onJumpToInferredAisle={(aisle) => {
          s.setSelectedCategory(aisle);
          s.setSelectedAisle('all');
          onSelectCategoryChunk?.(aisle);
        }}
        onCheckAllStores={() => handleSelectShop('all')}
        onResetFilters={s.resetAllFilters}
        onLoadMore={s.setVisibleLimit}
        onOpenProduct={onOpenProduct}
        onToggleOrder={onToggleOrder}
        onToggleWatch={onToggleWatch}
        onToggleCard={onToggleCard}
        sortLabel={
          s.sortBy === 'best'
            ? s.deferredSearchQuery.trim()
              ? 'Best match'
              : undefined
            : s.sortBy === 'p-asc'
              ? 'Price: low to high'
              : s.sortBy === 'p-desc'
                ? 'Price: high to low'
                : s.sortBy === 'u-asc'
                  ? 'Unit price'
                  : s.sortBy === 's-desc'
                    ? 'Store: Z–A'
                    : s.sortBy === 's-asc'
                      ? 'Store: A–Z'
                      : s.sortBy === 'v'
                        ? 'Best value'
                        : s.sortBy
        }
        activeFilterLabels={[
          ...(s.onSpecialOnly ? ['On special'] : []),
          ...(s.verifiedOnly ? ['Verified deals'] : []),
          ...(s.vatZeroOnly ? ['0% VAT'] : []),
          ...(s.combosOnly ? ['Combos & multi-buy'] : []),
          ...(s.selectedBrand !== 'all' ? [s.selectedBrand] : []),
          ...(!unitPricesEnabled ? ['Unit prices hidden'] : []),
        ]}
      />
    </div>
  );
}
