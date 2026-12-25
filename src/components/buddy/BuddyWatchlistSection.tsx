import {Bell, BellOff, Bookmark, Trash2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {formatZar, getShopInfo} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {WatchMatchResult} from '../../lib/insights';
import {
  dismissPushPrompt,
  getPushStatus,
  isPushPromptDismissed,
  subscribeToPriceAlerts,
  unsubscribeFromPriceAlerts,
  type PushSupportState,
} from '../../lib/webPush';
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
  const [pushState, setPushState] = useState<PushSupportState | null>(null);
  const [pushDismissed, setPushDismissed] = useState(() => isPushPromptDismissed());
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (watchedItems.length === 0) return;
    let cancelled = false;
    void getPushStatus().then((st) => {
      if (!cancelled) setPushState(st);
    });
    return () => {
      cancelled = true;
    };
  }, [watchedItems.length]);

  const handleEnablePush = async () => {
    setPushBusy(true);
    const res = await subscribeToPriceAlerts(watchedItems);
    setPushState(res.state);
    setPushBusy(false);
    onNotify(res.message);
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    const ok = await unsubscribeFromPriceAlerts();
    if (ok) {
      setPushState('prompt');
      onNotify('Price-drop alerts turned off.');
    }
    setPushBusy(false);
  };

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
              <Bookmark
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

          {watchedItems.length > 0 && pushState === 'prompt' && !pushDismissed && (
            <div className="mt-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-brand-soft)] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <Bell className="h-4 w-4 shrink-0 mt-0.5 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
                <p className="text-xs text-[var(--gb-brand-on-soft)] leading-relaxed">
                  Get a notification when watched items hit your target or lowest tracked price (max 1 per item every 3 days).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleEnablePush()}
                  className="min-h-[40px] rounded-xl bg-[var(--gb-brand)] px-3 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-60"
                >
                  {pushBusy ? 'Enabling…' : 'Enable alerts'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissPushPrompt();
                    setPushDismissed(true);
                  }}
                  className="min-h-[40px] rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-80"
                >
                  Not now
                </button>
              </div>
            </div>
          )}

          {watchedItems.length > 0 && pushState === 'subscribed' && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2">
              <span className="text-xs text-[var(--gb-text-secondary)]">
                Price-drop alerts are on (max 1 per item every 3 days).
              </span>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleDisablePush()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)] hover:text-[var(--gb-text)] disabled:opacity-60"
              >
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Turn off</span>
              </button>
            </div>
          )}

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
