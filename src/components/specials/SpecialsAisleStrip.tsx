import {CATEGORIES} from '../../data/categories';
import {CATEGORY_FALLBACK_TILES} from '../../data/tileFallbacks';
import type {CategoryKey} from '../../types/grocery';

export interface GranularAisleOption {
  key: string;
  label: string;
  count: number;
}

export interface SpecialsAisleStripProps {
  selectedCategory: CategoryKey;
  selectedAisle: string;
  granularAisleOptions: GranularAisleOption[];
  onSelectCategory: (cat: CategoryKey) => void;
  onSelectAisle: (aisle: string) => void;
}

export function SpecialsAisleStrip({
  selectedCategory,
  selectedAisle,
  granularAisleOptions,
  onSelectCategory,
  onSelectAisle,
}: SpecialsAisleStripProps) {
  return (
    <section aria-labelledby="shop-aisle-heading" className="space-y-3 min-w-0 max-w-full">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2
          id="shop-aisle-heading"
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--gb-text)]"
        >
          Shop the aisle
        </h2>
        {selectedCategory !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--gb-brand)] hover:underline whitespace-nowrap"
          >
            Show all aisles
          </button>
        )}
      </div>

      <div className="grid grid-rows-2 grid-flow-col auto-cols-[84px] sm:auto-cols-[96px] gap-x-2.5 gap-y-3.5 overflow-x-auto scrollbar-none pb-1 lg:grid-flow-row lg:grid-rows-none lg:grid-cols-11 lg:gap-3 lg:overflow-visible">
        {CATEGORIES.map((cat) => {
          const selected = selectedCategory === cat.key;
          const isAllTile = cat.key === 'all';
          const tile = CATEGORY_FALLBACK_TILES[cat.key];
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onSelectCategory(cat.key)}
              aria-pressed={selected}
              className="group flex flex-col items-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-2xl"
            >
              <span
                className={`flex h-[74px] w-[74px] sm:h-[82px] sm:w-[82px] lg:h-[72px] lg:w-[72px] xl:h-[80px] xl:w-[80px] items-center justify-center rounded-2xl transition-all duration-150 ${
                  isAllTile
                    ? selected
                      ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-md'
                      : 'bg-[var(--gb-brand-hover)] text-[var(--gb-on-brand)] shadow-sm group-hover:-translate-y-0.5'
                    : selected
                      ? 'bg-[var(--gb-brand-soft)] shadow-sm'
                      : 'bg-[var(--gb-surface)] shadow-[var(--gb-shadow-card)] group-hover:-translate-y-0.5'
                }`}
              >
                {isAllTile ? (
                  <span className="inline-flex items-center justify-center rounded-full bg-white/20 px-2.5 py-1 text-xs font-extrabold italic tracking-wide text-white uppercase">
                    SHOP ALL
                  </span>
                ) : (
                  <svg
                    viewBox="0 0 64 64"
                    className="h-12 w-12 sm:h-[52px] sm:w-[52px] lg:h-11 lg:w-11 xl:h-12 xl:w-12"
                    aria-hidden="true"
                  >
                    {tile.renderArt()}
                  </svg>
                )}
              </span>
              <span
                className={`line-clamp-2 w-full px-0.5 text-xs leading-tight transition-colors ${
                  selected
                    ? 'font-bold text-[var(--gb-brand)]'
                    : 'font-medium text-[var(--gb-text)]'
                }`}
              >
                {isAllTile ? 'Shop all specials' : cat.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {selectedCategory !== 'all' && granularAisleOptions.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1">
          <button
            type="button"
            onClick={() => onSelectAisle('all')}
            className={`min-h-[44px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedAisle === 'all'
                ? 'bg-[var(--gb-text)] text-[var(--gb-surface)]'
                : 'bg-[var(--gb-surface)] shadow-2xs text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
            }`}
          >
            All in{' '}
            {CATEGORIES.find((c) => c.key === selectedCategory)?.shortLabel || 'aisle'}
          </button>
          {granularAisleOptions.map((sub) => (
            <button
              key={sub.key}
              type="button"
              onClick={() =>
                onSelectAisle(selectedAisle === sub.key ? 'all' : sub.key)
              }
              className={`min-h-[44px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                selectedAisle === sub.key
                  ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                  : 'bg-[var(--gb-surface)] shadow-2xs text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)]'
              }`}
            >
              {sub.label}{' '}
              <span
                className={
                  selectedAisle === sub.key
                    ? 'opacity-85'
                    : 'text-[var(--gb-text-muted)]'
                }
              >
                ({sub.count})
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
