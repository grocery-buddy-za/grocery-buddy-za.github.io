import {type KeyboardEvent as ReactKeyboardEvent, type RefObject, useId, useMemo, useState} from 'react';
import {
  BadgeCheck,
  ChevronDown,
  Clock,
  ImageOff,
  Scale,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {COMING_SOON_SHOPS, SHOPS} from '../../data/categories';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {EXPIRED_SHOP_NOTICE, getShopFreshness} from '../../lib/format';
import {t} from '../../lib/i18n';
import {setDataSaverImages} from '../../lib/productImages';
import type {SearchSuggestion} from '../../lib/specialsSearch';
import type {
  CatalogueMeta,
  CategoryKey,
  LanguageCode,
  ShopKey,
  SortOption,
} from '../../types/grocery';
import {InfoTooltip} from '../InfoTooltip';

export interface SpecialsFilterBarProps {
  language: LanguageCode;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onClearSearch: () => void;
  onSubmitSearch: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  filtersOpen: boolean;
  onToggleFiltersOpen: () => void;
  activeFilterCount: number;
  selectedShop: 'all' | ShopKey;
  onSelectShop: (shop: 'all' | ShopKey) => void;
  comingSoonNotice: string | null;
  onComingSoonNoticeChange: (msg: string | null) => void;
  catalogueMeta: CatalogueMeta | null;
  currentShopCounts?: Partial<Record<ShopKey, number>>;
  onSpecialOnly: boolean;
  onToggleOnSpecialOnly: () => void;
  verifiedOnly: boolean;
  onToggleVerifiedOnly: () => void;
  vatZeroOnly: boolean;
  onToggleVatZeroOnly: () => void;
  dataSaverImages: boolean;
  topBrands: Array<{key: string; label: string; count: number}>;
  selectedBrand: string;
  onSelectBrand: (brand: string) => void;
  sortBy: SortOption;
  onSortByChange: (sort: SortOption) => void;
  unitPricesEnabled: boolean;
  onToggleUnitPrices: () => void;
  combosOnly: boolean;
  onToggleCombosOnly: () => void;
  hideEnded: boolean;
  onToggleHideEnded: () => void;
  recentSearches: string[];
  onClearRecentSearches: () => void;
  onSelectSuggestion: (query: string) => void;
  autocompleteSuggestions: SearchSuggestion[];
  topCategorySuggestions: Array<{key: CategoryKey; label: string}>;
  onSelectCategorySuggestion: (cat: CategoryKey) => void;
}

export function SpecialsFilterBar({
  language,
  searchQuery,
  onSearchQueryChange,
  onClearSearch,
  onSubmitSearch,
  searchInputRef,
  filtersOpen,
  onToggleFiltersOpen,
  activeFilterCount,
  selectedShop,
  onSelectShop,
  comingSoonNotice,
  onComingSoonNoticeChange,
  catalogueMeta,
  currentShopCounts,
  onSpecialOnly,
  onToggleOnSpecialOnly,
  verifiedOnly,
  onToggleVerifiedOnly,
  vatZeroOnly,
  onToggleVatZeroOnly,
  dataSaverImages,
  topBrands,
  selectedBrand,
  onSelectBrand,
  sortBy,
  onSortByChange,
  unitPricesEnabled,
  onToggleUnitPrices,
  combosOnly,
  onToggleCombosOnly,
  hideEnded,
  onToggleHideEnded,
  recentSearches,
  onClearRecentSearches,
  onSelectSuggestion,
  autocompleteSuggestions,
  topCategorySuggestions,
  onSelectCategorySuggestion,
}: SpecialsFilterBarProps) {
  const [showMoreChips, setShowMoreChips] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(-1);
  const listboxId = useId();
  const todayIso = useJhbTodayIso();
  const hasSecondaryActive = selectedBrand !== 'all';
  const moreExpanded = showMoreChips || hasSecondaryActive;

  const isQueryEmpty = searchQuery.trim().length === 0;
  const optionItems = useMemo(() => {
    if (isQueryEmpty) {
      return [
        ...recentSearches.slice(0, 6).map((q) => ({
          id: `${listboxId}-recent-${q}`,
          kind: 'recent' as const,
          value: q,
          label: q,
        })),
        ...topCategorySuggestions.map((cat) => ({
          id: `${listboxId}-cat-${cat.key}`,
          kind: 'category' as const,
          value: cat.key,
          label: cat.label,
        })),
      ];
    }
    return autocompleteSuggestions.slice(0, 5).map((s, idx) => ({
      id: `${listboxId}-auto-${idx}`,
      kind: s.kind,
      value: s.value,
      label: s.label,
    }));
  }, [isQueryEmpty, recentSearches, topCategorySuggestions, autocompleteSuggestions, listboxId]);

  const dropdownOpen = searchFocused && optionItems.length > 0;
  const safeActiveIdx = activeOptionIdx >= 0 && activeOptionIdx < optionItems.length ? activeOptionIdx : -1;
  const activeOption = safeActiveIdx >= 0 ? optionItems[safeActiveIdx] : null;

  const handleChooseOption = (opt: (typeof optionItems)[number]) => {
    setActiveOptionIdx(-1);
    setSearchFocused(false);
    if (opt.kind === 'category') {
      onSelectCategorySuggestion(opt.value as CategoryKey);
    } else {
      onSelectSuggestion(opt.value);
    }
  };

  const handleSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchFocused(false);
      setActiveOptionIdx(-1);
      return;
    }
    if (!dropdownOpen) {
      if (e.key === 'ArrowDown' && optionItems.length > 0) {
        setSearchFocused(true);
        setActiveOptionIdx(0);
        e.preventDefault();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveOptionIdx((prev) => (prev + 1 >= optionItems.length ? 0 : prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveOptionIdx((prev) => (prev <= 0 ? optionItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeOption) {
      e.preventDefault();
      handleChooseOption(activeOption);
    }
  };

  return (
    <section className="sticky top-0 z-20 rounded-2xl bg-[var(--gb-surface)]/95 backdrop-blur-md p-2.5 sm:p-3.5 shadow-[var(--gb-shadow-card)] border border-[var(--gb-border)] space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchFocused(false);
              setActiveOptionIdx(-1);
              onSubmitSearch();
            }}
            className="flex flex-1 min-w-0 items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 min-h-[48px] focus-within:ring-2 focus-within:ring-[var(--gb-brand)] focus-within:bg-[var(--gb-surface)]"
          >
            <Search
              className="pointer-events-none h-4 w-4 shrink-0 text-[var(--gb-text-muted)]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={dropdownOpen}
              aria-controls={dropdownOpen ? listboxId : undefined}
              aria-activedescendant={activeOption ? activeOption.id : undefined}
              value={searchQuery}
              onFocus={() => {
                setSearchFocused(true);
                setActiveOptionIdx(-1);
              }}
              onBlur={() => {
                // Delay so pointer/click selection inside the dropdown completes first.
                window.setTimeout(() => {
                  setSearchFocused(false);
                  setActiveOptionIdx(-1);
                }, 140);
              }}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                onSearchQueryChange(e.target.value);
                setSearchFocused(true);
                setActiveOptionIdx(-1);
              }}
              placeholder={t(language, 'specials_search_placeholder')}
              aria-label="Search store specials"
              className="min-h-[44px] min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearSearch();
                  setActiveOptionIdx(-1);
                  setSearchFocused(true);
                }}
                aria-label="Clear search"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)] hover:text-[var(--gb-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </form>

          {dropdownOpen && (
            <div
              id={listboxId}
              role="listbox"
              aria-label={isQueryEmpty ? 'Recent searches and categories' : 'Search suggestions'}
              className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-2 shadow-[var(--gb-shadow-card)] space-y-2"
            >
              {isQueryEmpty ? (
                <>
                  {recentSearches.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 px-2">
                        <span className="text-xs font-semibold text-[var(--gb-text-muted)]">
                          Recent searches
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            onClearRecentSearches();
                            setActiveOptionIdx(-1);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--gb-danger)] hover:bg-[var(--gb-surface-alt)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Clear</span>
                        </button>
                      </div>
                      <ul role="none" className="space-y-0.5">
                        {optionItems
                          .filter((o) => o.kind === 'recent')
                          .map((opt) => {
                            const idx = optionItems.findIndex((item) => item.id === opt.id);
                            const isActive = idx === safeActiveIdx;
                            return (
                              <li key={opt.id} role="none">
                                <button
                                  id={opt.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isActive}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleChooseOption(opt)}
                                  className={`flex w-full min-h-[44px] items-center gap-2 rounded-xl px-3 text-left text-sm transition-colors ${
                                    isActive
                                      ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)] font-semibold'
                                      : 'text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                                  }`}
                                >
                                  <Clock className="h-4 w-4 shrink-0 text-[var(--gb-text-muted)]" aria-hidden="true" />
                                  <span className="truncate">{opt.label}</span>
                                </button>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}

                  {topCategorySuggestions.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-[var(--gb-border)]">
                      <span className="block px-2 text-xs font-semibold text-[var(--gb-text-muted)]">
                        Top categories
                      </span>
                      <div className="flex flex-wrap gap-1.5 px-1 pb-1">
                        {optionItems
                          .filter((o) => o.kind === 'category')
                          .map((opt) => {
                            const idx = optionItems.findIndex((item) => item.id === opt.id);
                            const isActive = idx === safeActiveIdx;
                            return (
                              <button
                                key={opt.id}
                                id={opt.id}
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleChooseOption(opt)}
                                className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                                  isActive
                                    ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                                    : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <ul role="none" className="space-y-0.5">
                  {optionItems.map((opt, idx) => {
                    const isActive = idx === safeActiveIdx;
                    return (
                      <li key={opt.id} role="none">
                        <button
                          id={opt.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleChooseOption(opt)}
                          className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-left text-sm transition-colors ${
                            isActive
                              ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)] font-semibold'
                              : 'text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {opt.kind === 'brand' ? (
                              <Tag className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
                            ) : (
                              <Search className="h-4 w-4 shrink-0 text-[var(--gb-text-muted)]" aria-hidden="true" />
                            )}
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span className="shrink-0 text-xs font-medium text-[var(--gb-text-muted)]">
                            {opt.kind === 'brand' ? 'Brand' : 'Product'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleFiltersOpen}
          aria-expanded={filtersOpen}
          aria-label="Toggle sort and filters"
          className={`inline-flex min-h-[48px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
            filtersOpen || activeFilterCount > 0
              ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
              : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="tabular-nums">({activeFilterCount})</span>
          )}
        </button>
      </div>

      {/* Store selector strip */}
      <div className="relative">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 pr-8 md:pr-4 scroll-px-2">
          <button
            type="button"
            onClick={() => {
              onSelectShop('all');
              onComingSoonNoticeChange(null);
            }}
            className={`min-h-[44px] shrink-0 rounded-xl px-2.5 md:px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedShop === 'all'
                ? 'bg-[var(--gb-text)] text-[var(--gb-surface)]'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:opacity-85'
            }`}
          >
            {t(language, 'all_stores')}
          </button>
          {SHOPS.map((shop) => {
            const meta = catalogueMeta?.shops[shop.key];
            const count =
              currentShopCounts?.[shop.key] !== undefined
                ? currentShopCounts[shop.key]
                : meta?.itemCount;
            const fresh = getShopFreshness(meta, null, todayIso);
            const hasNoCurrent =
              currentShopCounts !== undefined
                ? (currentShopCounts[shop.key] ?? 0) === 0
                : fresh.ended;
            const isSelected = selectedShop === shop.key;
            return (
              <button
                key={shop.key}
                type="button"
                title={
                  hasNoCurrent
                    ? EXPIRED_SHOP_NOTICE
                    : fresh.ended
                      ? 'Showing extended specials only'
                      : fresh.label
                }
                onClick={() => {
                  onSelectShop(shop.key);
                  onComingSoonNoticeChange(null);
                }}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 md:px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                    : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:opacity-85'
                }`}
              >
              <span>{shop.label}</span>
              {!hasNoCurrent && typeof count === 'number' && count > 0 && (
                <span className="text-xs opacity-80 tabular-nums">
                  ({count.toLocaleString('en-ZA')})
                </span>
              )}
              {hasNoCurrent && (
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--gb-warning-bg)] text-[var(--gb-warning)]'
                  }`}
                >
                  {EXPIRED_SHOP_NOTICE}
                </span>
              )}
            </button>
          );
        })}
        {COMING_SOON_SHOPS.map((cs) => (
          <button
            key={cs.key}
            type="button"
            onClick={() =>
              onComingSoonNoticeChange(
                `${cs.label} specials are not loaded in the catalogue yet (0 items — coming soon).`
              )
            }
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-dashed border-[var(--gb-border)] px-2.5 md:px-3.5 text-xs font-medium text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
          >
            <span>{cs.label}</span>
            <span className="text-xs opacity-80">(Soon)</span>
          </button>
        ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--gb-surface)] to-transparent md:hidden"
        />
      </div>

      {/* Quick SA shopper toggles & dynamic brand chips */}
      <div className="relative">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 pr-8 md:flex-wrap md:gap-2 md:overflow-visible md:pb-1 md:pr-0">
          <button
            type="button"
            onClick={onToggleOnSpecialOnly}
            aria-pressed={onSpecialOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 md:gap-2 rounded-xl px-2.5 md:px-3 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
              onSpecialOnly
                ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
            }`}
          >
            <Tag className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" aria-hidden="true" />
            <span>On special</span>
          </button>

          <button
            type="button"
            onClick={onToggleVerifiedOnly}
            aria-pressed={verifiedOnly}
            data-testid="verified-deals-chip"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 md:gap-2 rounded-xl px-2.5 md:px-3 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
              verifiedOnly
                ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
            }`}
          >
            <BadgeCheck className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" aria-hidden="true" />
            <span>{t(language, 'verified_deals_title')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleVatZeroOnly}
            aria-pressed={vatZeroOnly}
            title="Show South African 0% VAT basic essentials"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 md:gap-2 rounded-xl px-2.5 md:px-3 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
              vatZeroOnly
                ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
            }`}
          >
            <span>0% VAT basics</span>
          </button>

          <button
            type="button"
            onClick={() => setDataSaverImages(!dataSaverImages)}
            aria-pressed={dataSaverImages}
            title="Hide product photos to save mobile data — tap Load photo on any item"
            className={`hidden md:inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
              dataSaverImages
                ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
            }`}
          >
            <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{dataSaverImages ? 'Data saver: On' : 'Data saver'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMoreChips((prev) => !prev)}
            aria-expanded={moreExpanded}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2.5 md:px-3 text-xs font-semibold text-[var(--gb-text)] transition-colors motion-reduce:transition-none hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
          >
            <span>{t(language, moreExpanded ? 'filter_less' : 'filter_more')}</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none ${
                moreExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {moreExpanded && (
            <div className="hidden md:contents">
              <InfoTooltip
                mode="guide"
                label="Price guide"
                className="shrink-0 bg-[var(--gb-surface-alt)]"
              />

              {(topBrands.length > 0 || selectedBrand !== 'all') && (
                <>
                  {selectedBrand !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onSelectBrand('all')}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] whitespace-nowrap"
                    >
                      <span>All brands</span>
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  {selectedBrand !== 'all' &&
                    !topBrands.some((b) => b.key === selectedBrand) && (
                      <button
                        type="button"
                        onClick={() => onSelectBrand('all')}
                        aria-pressed="true"
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-brand)] px-3 text-xs font-semibold text-[var(--gb-on-brand)] whitespace-nowrap capitalize"
                      >
                        <span>{selectedBrand.replace(/-/g, ' ')}</span>
                      </button>
                    )}
                  {topBrands.map((brand) => {
                    const active = selectedBrand === brand.key;
                    return (
                      <button
                        key={brand.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onSelectBrand(selectedBrand === brand.key ? 'all' : brand.key)
                        }
                        className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
                          active
                            ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                            : 'border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
                        }`}
                      >
                        <span>{brand.label}</span>
                        <span className="text-xs opacity-70 tabular-nums">
                          ({brand.count})
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--gb-surface)] to-transparent md:hidden"
        />
      </div>

      {moreExpanded && (
        <div className="md:hidden gb-fade-slide-in flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setDataSaverImages(!dataSaverImages)}
            aria-pressed={dataSaverImages}
            title="Hide product photos to save mobile data — tap Load photo on any item"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
              dataSaverImages
                ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-2xs'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-85'
            }`}
          >
            <ImageOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{dataSaverImages ? 'Data saver: On' : 'Data saver'}</span>
          </button>

          <InfoTooltip
            mode="guide"
            label="Price guide"
            className="shrink-0 bg-[var(--gb-surface-alt)]"
          />

          {(topBrands.length > 0 || selectedBrand !== 'all') && (
            <>
              {selectedBrand !== 'all' && (
                <button
                  type="button"
                  onClick={() => onSelectBrand('all')}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-2.5 text-xs font-semibold text-[var(--gb-text)] whitespace-nowrap"
                >
                  <span>All brands</span>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              {selectedBrand !== 'all' &&
                !topBrands.some((b) => b.key === selectedBrand) && (
                  <button
                    type="button"
                    onClick={() => onSelectBrand('all')}
                    aria-pressed="true"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--gb-brand)] px-2.5 text-xs font-semibold text-[var(--gb-on-brand)] whitespace-nowrap capitalize"
                  >
                    <span>{selectedBrand.replace(/-/g, ' ')}</span>
                  </button>
                )}
              {topBrands.map((brand) => {
                const active = selectedBrand === brand.key;
                return (
                  <button
                    key={brand.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onSelectBrand(selectedBrand === brand.key ? 'all' : brand.key)
                    }
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition-colors motion-reduce:transition-none whitespace-nowrap ${
                      active
                        ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                        : 'border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
                    }`}
                  >
                    <span>{brand.label}</span>
                    <span className="text-xs opacity-70 tabular-nums">
                      ({brand.count})
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}

      {comingSoonNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2 text-xs text-[var(--gb-text)]"
        >
          <span>{comingSoonNotice}</span>
          <button
            type="button"
            onClick={() => onComingSoonNoticeChange(null)}
            aria-label="Dismiss store notice"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {filtersOpen && (
        <div className="gb-fade-slide-in pt-2 border-t border-[var(--gb-border)] flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as SortOption)}
            aria-label="Sort specials"
            className="min-h-[44px] flex-1 sm:flex-initial sm:min-w-[180px] rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] focus:ring-2 focus:ring-[var(--gb-brand)] focus:outline-none"
          >
            <option value="best">Best match</option>
            <option value="p-asc">Price: Low to High</option>
            <option value="p-desc">Price: High to Low</option>
            <option value="u-asc">Unit Price: Best Value</option>
            <option value="v">Best Combo Savings</option>
            <option value="s-asc">Name: A to Z</option>
            <option value="s-desc">Name: Z to A</option>
          </select>

          <button
            type="button"
            onClick={onToggleUnitPrices}
            aria-pressed={unitPricesEnabled}
            title="Show or hide price per 100g, 100ml, or item"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              unitPricesEnabled
                ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
            }`}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unit prices</span>
          </button>

          <button
            type="button"
            onClick={onToggleCombosOnly}
            aria-pressed={combosOnly}
            className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              combosOnly
                ? 'bg-[var(--gb-info)] text-[var(--gb-on-brand)]'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
            }`}
          >
            {t(language, 'combos_only')}
          </button>

          <span className="w-full sm:w-auto sm:ml-auto text-xs text-[var(--gb-text-muted)]">
            More stores coming soon: Boxer
          </span>
        </div>
      )}
    </section>
  );
}
