import {ChevronRight} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import type {ContentSpecialItem, ContentThemeFilter} from '../../lib/contentPost';
import {formatZar, getShopInfo} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import {
  BEST_DEAL_HOUR_MS,
  buildTodayShelves,
  filterTodayFeedCandidates,
  getBestDealHourSlot,
  getTodayFeedProductId,
  pickBestDealToday,
  type TodayFeedPayload,
} from '../../lib/todayFeed';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

interface TodayHeroAndShelvesProps {
  language: LanguageCode;
  catalogue?: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
  catalogueStatus?: 'loading' | 'ready' | 'error';
  onOpenProduct: (id: string) => void;
  onCompareOnList: (query: string) => void;
  onSeeAll: (filter: ContentThemeFilter) => void;
}

let cachedTodayFeed: TodayFeedPayload | null = null;
let inFlightTodayFeed: Promise<TodayFeedPayload | null> | null = null;

function loadTodayFeed(): Promise<TodayFeedPayload | null> {
  if (cachedTodayFeed) return Promise.resolve(cachedTodayFeed);
  if (inFlightTodayFeed) return inFlightTodayFeed;
  inFlightTodayFeed = fetch('/catalogue-today.json', {cache: 'no-cache'})
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as TodayFeedPayload;
      if (!data || !Array.isArray(data.items)) return null;
      cachedTodayFeed = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlightTodayFeed = null;
    });
  return inFlightTodayFeed;
}

export function TodayHeroAndShelves({
  language,
  onOpenProduct,
  onCompareOnList,
  onSeeAll,
}: TodayHeroAndShelvesProps) {
  const todayIso = useJhbTodayIso();
  const [hourSlot, setHourSlot] = useState<number>(() => getBestDealHourSlot());
  const [feed, setFeed] = useState<TodayFeedPayload | null>(cachedTodayFeed);
  const [feedStatus, setFeedStatus] = useState<'loading' | 'ready' | 'error'>(
    cachedTodayFeed ? 'ready' : 'loading'
  );

  useEffect(() => {
    if (cachedTodayFeed) {
      setFeed(cachedTodayFeed);
      setFeedStatus('ready');
      return;
    }
    let active = true;
    loadTodayFeed().then((loaded) => {
      if (!active) return;
      if (loaded) {
        setFeed(loaded);
        setFeedStatus('ready');
      } else {
        setFeedStatus('error');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timerId = 0;

    const syncAndScheduleNextHour = () => {
      const now = Date.now();
      const nextSlot = Math.floor(now / BEST_DEAL_HOUR_MS);
      setHourSlot((prev) => (prev === nextSlot ? prev : nextSlot));
      const msUntilNextHour = BEST_DEAL_HOUR_MS - (now % BEST_DEAL_HOUR_MS) + 50;
      window.clearTimeout(timerId);
      timerId = window.setTimeout(syncAndScheduleNextHour, msUntilNextHour);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAndScheduleNextHour();
      }
    };

    syncAndScheduleNextHour();
    window.addEventListener('focus', syncAndScheduleNextHour);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('focus', syncAndScheduleNextHour);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const {heroItem, shelves} = useMemo(() => {
    if (!feed) {
      return {heroItem: null, shelves: []};
    }
    const activeCandidates = filterTodayFeedCandidates(feed, todayIso);
    const slotDate = new Date(hourSlot * BEST_DEAL_HOUR_MS);
    return {
      heroItem: pickBestDealToday(activeCandidates, slotDate),
      shelves: buildTodayShelves(activeCandidates, slotDate),
    };
  }, [feed, hourSlot, todayIso]);

  const openItem = (item: ContentSpecialItem) => {
    const matchedId = getTodayFeedProductId(item);
    if (matchedId) {
      onOpenProduct(matchedId);
      return;
    }
    onCompareOnList(item.productName);
  };

  if (feedStatus === 'loading') {
    return (
      <div
        aria-hidden="true"
        data-testid="today-skeleton"
        className="space-y-6"
      >
        <div className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-7 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <div className="h-28 w-28 shrink-0 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        </div>

        {[0, 1].map((shelfKey) => (
          <div key={shelfKey} className="space-y-2 px-1">
            <div className="flex items-center justify-between gap-2">
              <div className="h-4 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-12 rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
            <div className="flex gap-3 overflow-hidden pb-2">
              {[0, 1, 2, 3].map((cardKey) => (
                <div
                  key={cardKey}
                  className="flex w-[44%] md:w-[118px] shrink-0 flex-col rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-2"
                >
                  <div className="aspect-square max-h-[140px] md:max-h-none w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                  <div className="mt-2 h-3 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="mt-1 h-3 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="mt-2 h-3.5 w-14 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!heroItem && shelves.length === 0) return null;

  return (
    <div className="space-y-6">
      {/* Phase H2: Featured hero card */}
      {heroItem && (() => {
        const cheapest =
          heroItem.stores.find((s) => s.isCheapest) || heroItem.stores[0];
        const primary =
          (cheapest &&
            heroItem.imageCandidates.find((c) => c.store === cheapest.store)) ||
          heroItem.imageCandidates[0];
        const shopLabel = cheapest
          ? getShopInfo(cheapest.store).label
          : '';
        return (
          <button
            type="button"
            data-testid="today-hero-card"
            onClick={() => openItem(heroItem)}
            className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[var(--gb-brand)]/20 bg-[var(--gb-brand-soft)]/50 p-4 text-left shadow-[var(--gb-shadow-card)] transition-transform duration-150 motion-reduce:transition-none active:scale-[0.98]"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--gb-brand)]">
                {t(language, 'today_best_deal')}
              </p>
              <h2 className="line-clamp-2 text-base font-semibold leading-snug text-[var(--gb-text)]">
                {heroItem.productName}
              </h2>
              <p className="gb-price text-[28px] leading-tight font-medium tracking-tight text-[var(--gb-text)] tabular-nums">
                {formatZar(heroItem.lowestPrice)}
              </p>
              <p className="text-xs text-[var(--gb-text-muted)]">
                {shopLabel}
              </p>
              {heroItem.priceDiff > 0 && (
                <p className="text-xs font-medium text-[var(--gb-savings)] tabular-nums">
                  {tFormat(language, 'card_save_amount', {
                    amount: formatZar(heroItem.priceDiff),
                  })}
                </p>
              )}
            </div>
            <div className="h-28 w-28 shrink-0">
              <ItemTile
                name={primary?.rawName || heroItem.productName}
                category={heroItem.category}
                store={primary?.store || cheapest?.store}
                imageWeb={primary?.explicitImages[0]}
                size="card"
                priority={true}
                className="h-28 w-28 rounded-xl bg-white"
              />
            </div>
          </button>
        );
      })()}

      {/* Phase H3: Horizontal shelves */}
      {shelves.map((shelf, shelfIdx) => (
        <section
          key={shelf.id}
          data-testid={`today-shelf-${shelf.id}`}
          className="space-y-2"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="gb-fluid-section md:text-base font-semibold text-[var(--gb-text)]">
              {t(language, shelf.titleKey)}
            </h2>
            <button
              type="button"
              onClick={() => onSeeAll(shelf.filter)}
              className="inline-flex min-h-[44px] items-center gap-0.5 px-1 text-xs font-semibold text-[var(--gb-brand)] transition-opacity motion-reduce:transition-none hover:opacity-80 whitespace-nowrap"
            >
              <span>{t(language, 'today_see_all')}</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-none px-1 pb-2">
            {shelf.items.map((item, itemIdx) => {
              const cheapest =
                item.stores.find((s) => s.isCheapest) || item.stores[0];
              const primary =
                (cheapest &&
                  item.imageCandidates.find((c) => c.store === cheapest.store)) ||
                item.imageCandidates[0];
              const shopLabel = cheapest
                ? getShopInfo(cheapest.store).label
                : '';
              return (
                <button
                  key={`${shelf.id}-${item.id}`}
                  type="button"
                  onClick={() => openItem(item)}
                  className="flex w-[44%] md:w-[118px] shrink-0 snap-start flex-col rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-2.5 md:p-2 text-left transition-transform duration-150 motion-reduce:transition-none active:scale-[0.98]"
                >
                  <ItemTile
                    name={primary?.rawName || item.productName}
                    category={item.category}
                    store={primary?.store || cheapest?.store}
                    imageWeb={primary?.explicitImages[0]}
                    size="card"
                    priority={shelfIdx === 0 && itemIdx < 3}
                    className="max-h-[140px] md:max-h-none mx-auto"
                  />
                  <p className="mt-2 line-clamp-2 min-h-[2rem] text-xs font-medium leading-snug text-[var(--gb-text)]">
                    {item.productName}
                  </p>
                  <p className="gb-price mt-1 gb-fluid-price md:text-sm font-medium text-[var(--gb-text)] tabular-nums">
                    {formatZar(item.lowestPrice)}
                  </p>
                  <p className="truncate text-xs text-[var(--gb-text-muted)]">
                    {shopLabel}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
