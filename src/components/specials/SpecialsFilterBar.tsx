import {type RefObject, useState} from 'react';
import {
  ChevronDown,
  Clock,
  ImageOff,
  Scale,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import {COMING_SOON_SHOPS, SHOPS} from '../../data/categories';
import {getShopFreshness} from '../../lib/format';
import {t} from '../../lib/i18n';
import {setDataSaverImages} from '../../lib/productImages';
import type {
  CatalogueMeta,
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
  onSpecialOnly: boolean;
  onToggleOnSpecialOnly: () => void;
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
  onSpecialOnly,
  onToggleOnSpecialOnly,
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
}: SpecialsFilterBarProps) {
  const [showMoreChips, setShowMoreChips] = useState(false);
  const hasSecondaryActive = selectedBrand !== 'all';
  const moreExpanded = showMoreChips || hasSecondaryActive;

  return (
    <section className="sticky top-0 z-20 rounded-2xl bg-[var(--gb-surface)]/95 backdrop-blur-md p-2.5 sm:p-3.5 shadow-[var(--gb-shadow-card)] border border-[var(--gb-border)] space-y-2">
      <div className="flex items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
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
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder={t(language, 'specials_search_placeholder')}
            aria-label="Search store specials"
            className="min-h-[44px] min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear search"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)] hover:text-[var(--gb-text)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </form>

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
            const count = meta?.itemCount;
            const fresh = getShopFreshness(meta);
            const isSelected = selectedShop === shop.key;
            return (
              <button
                key={shop.key}
                type="button"
                title={fresh.label}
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
              {typeof count === 'number' && count > 0 && (
                <span className="text-xs opacity-80 tabular-nums">
                  ({count.toLocaleString('en-ZA')})
                </span>
              )}
              {fresh.ended && (
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--gb-danger-bg)] text-[var(--gb-danger)]'
                  }`}
                >
                  Ended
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

          <button
            type="button"
            onClick={onToggleHideEnded}
            aria-pressed={hideEnded}
            title="Hide specials whose catalogue validity date has passed"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              hideEnded
                ? 'bg-[var(--gb-danger)] text-[var(--gb-on-brand)]'
                : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text)]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide ended</span>
          </button>

          <span className="w-full sm:w-auto sm:ml-auto text-xs text-[var(--gb-text-muted)]">
            More stores coming soon: Boxer
          </span>
        </div>
      )}
    </section>
  );
}
