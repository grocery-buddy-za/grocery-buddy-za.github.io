import {Bell, BellRing, Check, ExternalLink, Plus, Search} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CATEGORIES,
  COMING_SOON_SHOPS,
  SHOPS,
} from '../data/categories';
import {formatZar, getShopFreshness} from '../lib/format';
import {t} from '../lib/i18n';
import {inferAisleForQuery} from '../lib/matcher';
import type {
  CatalogueMeta,
  CategoryKey,
  IndexedProduct,
  LanguageCode,
  ShopKey,
  SortOption,
  WatchedItem,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface SpecialsViewProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  order: Record<string, number>;
  watchedItems: WatchedItem[];
  onToggleOrder: (id: string) => void;
  onToggleWatch: (product: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
}

const PAGE_SIZE = 48;

export function SpecialsView({
  language,
  catalogue,
  catalogueMeta,
  order,
  watchedItems,
  onToggleOrder,
  onToggleWatch,
  onOpenProduct,
}: SpecialsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('all');
  const [selectedShop, setSelectedShop] = useState<'all' | ShopKey>('all');
  const [sortBy, setSortBy] = useState<SortOption>('p-asc');
  const [combosOnly, setCombosOnly] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const watchedQueries = useMemo(
    () => watchedItems.map((w) => w.query.toLowerCase()),
    [watchedItems]
  );

  const isProductWatched = (prod: IndexedProduct) =>
    watchedQueries.some(
      (q) =>
        prod.lowerName === q ||
        q.split(/\s+/).every((tok) => tok.length > 1 && prod.lowerName.includes(tok))
    );

  const inferredAisle = useMemo(
    () => inferAisleForQuery(searchQuery, catalogue),
    [searchQuery, catalogue]
  );

  const inferredAisleLabel = useMemo(() => {
    if (!inferredAisle) return null;
    return (
      CATEGORIES.find((c) => c.key === inferredAisle)?.shortLabel || null
    );
  }, [inferredAisle]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const filtered = catalogue.filter((item) => {
      if (selectedShop !== 'all' && item.store !== selectedShop) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (combosOnly && !item.combo.isCombo) return false;
      if (tokens.length > 0) {
        for (const t of tokens) {
          if (!item.lowerName.includes(t)) return false;
        }
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'p-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'p-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 's-asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 's-desc') sorted.sort((a, b) => b.name.localeCompare(a.name));
    else if (sortBy === 'v') {
      sorted.sort((a, b) => b.combo.saving - a.combo.saving || a.price - b.price);
    }
    return sorted;
  }, [catalogue, searchQuery, selectedCategory, selectedShop, combosOnly, sortBy]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [searchQuery, selectedCategory, selectedShop, combosOnly, sortBy]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, 'specials_search_placeholder')}
              aria-label="Search store specials"
              className="min-h-[44px] w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-10 pr-4 text-sm text-zinc-900 dark:text-zinc-100 focus:border-orange-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort specials"
              className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus:border-orange-600 focus:outline-none"
            >
              <option value="p-asc">Price: Low to High</option>
              <option value="p-desc">Price: High to Low</option>
              <option value="v">Best Combo Savings</option>
              <option value="s-asc">Name: A to Z</option>
              <option value="s-desc">Name: Z to A</option>
            </select>

            <button
              type="button"
              onClick={() => setCombosOnly((v) => !v)}
              className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                combosOnly
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              {t(language, 'combos_only')}
            </button>
          </div>
        </div>

        {/* Store filter + Coming soon shops */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedShop('all')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedShop === 'all'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            {t(language, 'all_stores')}
          </button>
          {SHOPS.map((shop) => (
            <button
              key={shop.key}
              type="button"
              onClick={() => setSelectedShop(shop.key)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedShop === shop.key
                  ? 'bg-orange-700 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {shop.label}
            </button>
          ))}
          {COMING_SOON_SHOPS.map((cs) => (
            <span
              key={cs.key}
              title={`${cs.label} specials integration is coming soon`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-700 px-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
            >
              <span>{cs.label}</span>
              <span className="text-[11px] font-semibold text-orange-700 dark:text-orange-300">
                · {t(language, 'coming_soon')}
              </span>
            </span>
          ))}
        </div>

        {/* Category filter tabs */}
        <div className="mt-2.5 flex gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.key
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      </section>

      {/* Results count & inferred aisle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-zinc-600 dark:text-zinc-400">
        <span className="tabular-nums">
          Showing {visibleProducts.length.toLocaleString('en-ZA')} of{' '}
          {filteredProducts.length.toLocaleString('en-ZA')} specials
        </span>
        {inferredAisleLabel && selectedCategory === 'all' && (
          <button
            type="button"
            onClick={() => inferredAisle && setSelectedCategory(inferredAisle)}
            className="font-semibold text-orange-700 dark:text-orange-300 hover:underline"
          >
            Jump to {inferredAisleLabel} aisle →
          </button>
        )}
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No matching specials found
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Try clearing your search or switching to another aisle.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setSelectedShop('all');
              setCombosOnly(false);
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visibleProducts.map((item) => {
            const qty = order[item.id] || 0;
            const inOrder = qty > 0;
            const watched = isProductWatched(item);
            const fresh = getShopFreshness(catalogueMeta?.shops[item.store]);

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${
                  inOrder
                    ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-lg"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <ItemTile
                        name={item.name}
                        category={item.category}
                        store={item.store}
                        image={item.image}
                        size="md"
                      />
                      <ShopLogo store={item.store} size="sm" />
                    </div>
                    <h3 className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </h3>
                    <div className="mt-2 flex items-baseline justify-between gap-1">
                      <span className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatZar(item.price)}
                      </span>
                      {item.unitDisplay && (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {item.unitDisplay}
                        </span>
                      )}
                    </div>
                  </button>

                  {item.combo.isCombo && (
                    <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {item.combo.badgeText}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {fresh.label}
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => onToggleOrder(item.id)}
                    className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors ${
                      inOrder
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200'
                    }`}
                  >
                    {inOrder ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>In order ({qty})</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWatch(item)}
                    aria-label={
                      watched
                        ? `Remove ${item.name} from watchlist`
                        : `Watch ${item.name} for specials`
                    }
                    title={watched ? 'Watching price' : 'Watch for specials'}
                    className={`flex min-h-[42px] min-w-[38px] items-center justify-center rounded-xl border transition-colors ${
                      watched
                        ? 'border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {watched ? (
                      <BellRing className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${item.name} at retailer`}
                    className="flex min-h-[42px] min-w-[38px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {visibleLimit < filteredProducts.length && (
        <div ref={loadMoreRef} className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() =>
              setVisibleLimit((prev) =>
                Math.min(prev + PAGE_SIZE, filteredProducts.length)
              )
            }
            className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            Load more specials ({filteredProducts.length - visibleLimit} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
