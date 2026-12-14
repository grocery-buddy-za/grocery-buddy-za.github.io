import {BellRing, Trash2} from 'lucide-react';
import {useState} from 'react';
import {formatZar, getShopInfo} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {WatchMatchResult} from '../../lib/insights';
import type {
  LanguageCode,
  ShopKey,
  WatchedItem,
} from '../../types/grocery';
import {NearbyStoresCard} from '../NearbyStoresCard';

interface BuddyWatchlistSectionProps {
  language: LanguageCode;
  watchedItems: WatchedItem[];
  watchlistMatches: WatchMatchResult[];
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  mode: ShopKey | 'mix';
  activeSplitStores: ShopKey[];
  onAddWatchQuery: (query: string, targetPrice?: number) => void;
  onRemoveWatchId: (id: string) => void;
  onOpenProduct: (id: string) => void;
  onNotify: (msg: string) => void;
  showNearbyStores?: boolean;
}

export function BuddyWatchlistSection({
  language,
  watchedItems,
  watchlistMatches,
  mapsApiKey,
  mapsQuotaExceeded,
  mode,
  activeSplitStores,
  onAddWatchQuery,
  onRemoveWatchId,
  onOpenProduct,
  onNotify,
  showNearbyStores = true,
}: BuddyWatchlistSectionProps) {
  const [watchQuery, setWatchQuery] = useState('');
  const [watchTarget, setWatchTarget] = useState('');

  return (
    <div
      className={
        showNearbyStores
          ? 'grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch'
          : 'space-y-5'
      }
    >
      <div className={showNearbyStores ? 'lg:col-span-6' : ''}>
        <section className="h-full rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 shadow-[var(--gb-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--gb-text)] flex items-center gap-2">
              <BellRing
                className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'watchlist_title')}</span>
            </h2>
            <span className="text-xs font-medium text-[var(--gb-text-muted)] tabular-nums">
              {watchedItems.length} watched
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--gb-text-muted)]">
            Track essentials and set an optional max Rand target to spot real
            specials automatically.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = watchQuery.trim();
              if (!q) return;
              const parsedTarget = Number(watchTarget);
              onAddWatchQuery(
                q,
                parsedTarget > 0 ? parsedTarget : undefined
              );
              setWatchQuery('');
              setWatchTarget('');
            }}
            className="mt-3 flex flex-wrap gap-2 sm:flex-nowrap"
          >
            <input
              type="text"
              value={watchQuery}
              onChange={(e) => setWatchQuery(e.target.value)}
              placeholder="e.g. cooking oil, coffee, nappies"
              aria-label="Item to watch for specials"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
            />
            <input
              type="number"
              min={0}
              step={5}
              value={watchTarget}
              onChange={(e) => setWatchTarget(e.target.value)}
              placeholder="Max R"
              aria-label="Target max price in Rand"
              className="min-h-[44px] w-20 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-2.5 text-xs text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)] tabular-nums"
            />
            <button
              type="submit"
              className="min-h-[44px] shrink-0 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] transition-colors"
            >
              Watch
            </button>
          </form>

          {watchedItems.length > 0 && (
            <div className="mt-4 space-y-1.5 rounded-xl bg-[var(--gb-surface-alt)] p-1.5">
              {watchedItems.map((watched) => {
                const match = watchlistMatches.find(
                  (m) => m.watch.id === watched.id
                );
                const bestProduct = match?.bestProduct;
                const underTarget = Boolean(match?.underTarget);

                return (
                  <div
                    key={watched.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[var(--gb-surface)] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--gb-text)] truncate">
                          {watched.query}
                        </span>
                        {watched.targetPrice !== undefined && (
                          <span className="text-xs gb-price text-[var(--gb-text-muted)] tabular-nums">
                            ≤ {formatZar(watched.targetPrice)}
                          </span>
                        )}
                        {underTarget && bestProduct && (
                          <span className="text-xs font-bold text-[var(--gb-savings)]">
                            Deal hit
                          </span>
                        )}
                      </div>
                      {bestProduct && match ? (
                        <button
                          type="button"
                          onClick={() => onOpenProduct(bestProduct.id)}
                          className="mt-0.5 text-left text-xs text-[var(--gb-text-secondary)] hover:text-[var(--gb-brand-on-soft)] line-clamp-1"
                        >
                          {getShopInfo(bestProduct.store).label}:{' '}
                          <span className="gb-price font-bold text-[var(--gb-text)]">
                            {formatZar(match.effectivePrice)}
                          </span>{' '}
                          — {bestProduct.name}
                        </button>
                      ) : (
                        <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
                          No active special matched yet
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveWatchId(watched.id)}
                      aria-label={`Remove ${watched.query} from watchlist`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {showNearbyStores && (
        <div className="lg:col-span-6">
          <NearbyStoresCard
            language={language}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
            mode={mode}
            activeSplitStores={activeSplitStores}
            onNotify={onNotify}
          />
        </div>
      )}
    </div>
  );
}
