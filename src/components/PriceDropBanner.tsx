import {TrendingDown} from 'lucide-react';
import {useEffect, useState} from 'react';
import {SHOPS} from '../data/categories';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {formatZar, getShopInfo} from '../lib/format';
import {findWatchlistMatches, type WatchMatchResult} from '../lib/insights';
import {updateSeenPrices, type SeenPrice} from '../lib/priceDrops';
import type {CatalogueMeta, IndexedProduct, LoyaltyCardKey, WatchedItem} from '../types/grocery';

const STORAGE_KEY = 'gb_seen_watch_prices';
// The example watch every new install starts with is not the shopper's choice.
const EXAMPLE_WATCH_ID = 'watch-seed-1';
// These shops load later (or not at all on mobile data), which would look like
// a price change, so they are left out.
const LATE_SHOPS = new Set(SHOPS.filter((s) => s.deferred).map((s) => s.key));

interface Drop {
  was: number;
  match: WatchMatchResult;
}

interface Props {
  watchedItems: WatchedItem[];
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  ready: boolean;
  onOpenProduct: (id: string) => void;
}

export function PriceDropBanner({watchedItems, catalogue, catalogueMeta, ownedCards, ready, onOpenProduct}: Props) {
  const today = useJhbTodayIso();
  const [drops, setDrops] = useState<Drop[]>([]);

  useEffect(() => {
    const chosen = watchedItems.filter((w) => w.id !== EXAMPLE_WATCH_ID);
    if (!ready || chosen.length === 0) {
      setDrops([]);
      return;
    }
    // Wait a moment: matching the whole catalogue is slow.
    const timer = window.setTimeout(() => {
      const matches = findWatchlistMatches(
        chosen,
        catalogue.filter((p) => !LATE_SHOPS.has(p.store)),
        ownedCards,
        catalogueMeta,
        today
      );
      const cards = [...ownedCards].sort().join(',');
      let seen: Record<string, SeenPrice> = {};
      try {
        seen = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
      } catch {}
      const next = updateSeenPrices(
        seen,
        matches.map((m) => ({id: m.watch.id, key: `${m.watch.query}|${cards}`, price: m.effectivePrice})),
        today
      );
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      setDrops(
        matches.flatMap((match) => {
          const was = next[match.watch.id]?.was;
          return was ? [{was, match}] : [];
        })
      );
    }, 600);
    return () => window.clearTimeout(timer);
  }, [ready, watchedItems, catalogue, catalogueMeta, ownedCards, today]);

  if (drops.length === 0) return null;
  return (
    <section
      aria-label="Price drops"
      className="mb-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4"
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <TrendingDown className="h-4 w-4" aria-hidden="true" />
        Price drops on your watchlist
      </h2>
      <ul className="mt-2 space-y-1">
        {drops.slice(0, 5).map(({was, match}) => (
          <li key={match.watch.id}>
            <button
              type="button"
              onClick={() => onOpenProduct(match.bestProduct.id)}
              className="min-h-11 w-full text-left text-sm"
            >
              <strong>{formatZar(match.effectivePrice)}</strong>{' '}
              <span className="line-through opacity-70">{formatZar(was)}</span>{' '}
              {match.bestProduct.name} · {getShopInfo(match.bestProduct.store).label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
