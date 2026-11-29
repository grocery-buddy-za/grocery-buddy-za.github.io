import {Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {CATEGORIES} from '../data/categories';
import {
  ALL_ILLUSTRATED_TILES,
  CATEGORY_FALLBACK_TILES,
  matchItemTile,
  SPECIFIC_ITEM_TILES,
} from '../data/tileLibrary';
import type {CategoryKey} from '../types/grocery';
import {ItemTile} from './ItemTile';

const SAMPLE_TEST_NAMES = [
  'Albany White Bread 700g',
  'Sasko Brown Bread',
  'Clover Full Cream Milk 2L',
  'Sunlight Dishwashing Liquid 750ml',
  'Koo Baked Beans 410g',
  'Ace Super Maize Meal 5kg',
  'Twinsaver 2-Ply Toilet Rolls 24-Pack',
  'Unmatched Mystery Gadget',
];

export function TileGalleryView() {
  const [testQuery, setTestQuery] = useState('Albany White Bread 700g');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('all');
  const [tileSearch, setTileSearch] = useState('');

  const liveMatch = useMemo(() => {
    const q = testQuery.trim() || 'Albany White Bread 700g';
    return matchItemTile(q);
  }, [testQuery]);

  const filteredSpecific = useMemo(() => {
    const q = tileSearch.trim().toLowerCase();
    return SPECIFIC_ITEM_TILES.filter((tile) => {
      if (selectedCategory !== 'all' && tile.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        tile.label.toLowerCase().includes(q) ||
        tile.id.toLowerCase().includes(q) ||
        tile.examples.some((ex) => ex.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, tileSearch]);

  const fallbackTiles = useMemo(
    () =>
      Object.values(CATEGORY_FALLBACK_TILES).filter(
        (tile, idx, arr) => arr.findIndex((t) => t.id === tile.id) === idx
      ),
    []
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              Embedded Illustrated Tile Library
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {ALL_ILLUSTRATED_TILES.length} local vector tiles ({SPECIFIC_ITEM_TILES.length}{' '}
              item icons + {fallbackTiles.length} category fallbacks) rendered offline with zero
              external image requests.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3">
            <ItemTile
              name={testQuery}
              tileOverride={liveMatch.tile}
              size="lg"
              priority
            />
            <div className="min-w-0">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {liveMatch.matchedBy === 'item'
                  ? 'Matched specific item tile'
                  : 'Matched category fallback tile'}
              </p>
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                {liveMatch.tile.label}
              </p>
              <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                {liveMatch.tile.id} · {liveMatch.resolvedCategory}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <label
            htmlFor="tile-matcher-input"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Test item name matching
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                id="tile-matcher-input"
                type="text"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Type any product name, e.g. Sasko Brown Bread"
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-10 pr-4 text-sm text-zinc-900 dark:text-zinc-100 focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {SAMPLE_TEST_NAMES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setTestQuery(sample)}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  testQuery === sample
                    ? 'bg-orange-700 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                }`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Food &amp; Household Tiles ({filteredSpecific.length})
          </h2>
          <input
            type="search"
            value={tileSearch}
            onChange={(e) => setTileSearch(e.target.value)}
            placeholder="Filter tiles..."
            aria-label="Filter illustrated tiles"
            className="min-h-[40px] w-full sm:w-64 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100 focus:border-orange-500 focus:outline-none"
          />
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {CATEGORIES.filter((c) => c.key !== 'other').map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.key
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filteredSpecific.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => setTestQuery(tile.examples[0] || tile.label)}
              className="flex flex-col items-start gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-left hover:border-orange-400 dark:hover:border-orange-600 transition-colors"
            >
              <ItemTile name={tile.label} tileOverride={tile} size="md" />
              <div className="w-full min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {tile.label}
                </p>
                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {tile.examples[0]}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          Category Fallback Tiles ({fallbackTiles.length})
        </h2>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Any item without a direct keyword match automatically inherits one of these category
          tiles so nothing shows a blank placeholder.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {fallbackTiles.map((tile) => (
            <div
              key={tile.id}
              className="flex flex-col items-start gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
            >
              <ItemTile name={tile.label} tileOverride={tile} size="md" />
              <div className="w-full min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {tile.label}
                </p>
                <p className="truncate text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {tile.category}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
