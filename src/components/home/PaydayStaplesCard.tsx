import {CalendarCheck, Share2, ShoppingCart} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {formatZar, getShopInfo} from '../../lib/format';
import {getSingleUnitPrice} from '../../lib/matcher';
import {
  PAYDAY_MIN_ITEMS,
  buildCardBasket,
  buildPaydayWhatsAppText,
  getActiveCardTheme,
  paydayBasketTotal,
  type PaydayBasketItem,
} from '../../lib/paydayStaples';
import {
  analysePriceHistory,
  describeVerdictShort,
  historyKey,
  loadHistoryShard,
  seriesToPoints,
  type HistoryShard,
} from '../../lib/priceHistory';
import type {
  BudgetModeConfig,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';

interface PaydayStaplesCardProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  budgetConfig?: BudgetModeConfig;
  fullCatalogueLoaded?: boolean;
  enablePriceHistory?: boolean;
  onOpenProduct: (id: string) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
}

export function PaydayStaplesCard({
  language,
  catalogue,
  catalogueMeta,
  ownedCards,
  budgetConfig,
  fullCatalogueLoaded = true,
  enablePriceHistory = false,
  onOpenProduct,
  onQuickAddProduct,
}: PaydayStaplesCardProps) {
  const todayIso = useJhbTodayIso();
  const paydayDay = budgetConfig?.paydayDay ?? 25;
  const activeTheme = useMemo(
    () => getActiveCardTheme(todayIso, paydayDay),
    [todayIso, paydayDay]
  );

  const [items, setItems] = useState<PaydayBasketItem[]>([]);
  const [shardsByStore, setShardsByStore] = useState<Partial<Record<ShopKey, HistoryShard | null>>>({});
  const [addedAll, setAddedAll] = useState(false);

  useEffect(() => {
    if (!activeTheme || !fullCatalogueLoaded || catalogue.length === 0) {
      setItems([]);
      return;
    }

    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const compute = () => {
      const built = buildCardBasket(
        activeTheme,
        catalogue,
        ownedCards,
        catalogueMeta,
        todayIso
      );
      if (cancelled) return;
      setItems(built);

      if (!enablePriceHistory) return;
      const stores = Array.from(new Set(built.map((item) => item.product.store)));
      if (stores.length === 0) return;

      void Promise.all(
        stores.map(async (store) => [store, await loadHistoryShard(store)] as const)
      ).then((entries) => {
        if (cancelled) return;
        const map: Partial<Record<ShopKey, HistoryShard | null>> = {};
        for (const [store, shard] of entries) {
          map[store] = shard;
        }
        setShardsByStore(map);
      });
    };

    const win = typeof window !== 'undefined' ? window : undefined;
    if (win && typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(compute, {timeout: 2000});
    } else {
      timeoutId = setTimeout(compute, 150);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && win && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, [activeTheme, fullCatalogueLoaded, catalogue, catalogueMeta, todayIso, ownedCards, enablePriceHistory]);

  useEffect(() => {
    if (!addedAll) return;
    const timer = window.setTimeout(() => setAddedAll(false), 2000);
    return () => window.clearTimeout(timer);
  }, [addedAll]);

  const verdictByProductId = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const shard = shardsByStore[item.product.store];
      if (!shard) continue;
      const points = seriesToPoints(shard, historyKey(item.product.name));
      if (points.length === 0) continue;
      const insight = analysePriceHistory(points, item.product.price, todayIso);
      if (insight.verdict === 'lowest' || insight.verdict === 'good') {
        const text = describeVerdictShort(insight, language);
        if (text) map.set(item.product.id, text);
      }
    }
    return map;
  }, [items, shardsByStore, todayIso, language]);

  if (!activeTheme || items.length < PAYDAY_MIN_ITEMS) return null;

  const total = paydayBasketTotal(items);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    buildPaydayWhatsAppText(items, activeTheme.title)
  )}`;
  const isSeasonal = Boolean(activeTheme.seasonal);
  const addAllLabel = addedAll
    ? isSeasonal
      ? `Added ${items.length} ${activeTheme.title} items to list`
      : `Added ${items.length} to list`
    : isSeasonal
      ? `Add all ${activeTheme.title} to list`
      : 'Add all to list';
  const subtitleText = isSeasonal
    ? `${items.length} items · ${activeTheme.subtitle}`
    : `${items.length} ${activeTheme.subtitle}`;

  const handleAddAll = () => {
    for (const item of items) {
      onQuickAddProduct(item.product);
    }
    setAddedAll(true);
  };

  return (
    <section
      data-testid="payday-staples-card"
      data-theme-id={activeTheme.id}
      className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 shadow-[var(--gb-shadow-card)] space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <CalendarCheck
              className="h-4 w-4 shrink-0 text-[var(--gb-brand)]"
              aria-hidden="true"
            />
            <h2 className="gb-fluid-section md:text-base font-semibold text-[var(--gb-text)]">
              {activeTheme.title}
            </h2>
          </div>
          <p className="text-xs text-[var(--gb-text-muted)]">
            {subtitleText}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs font-medium text-[var(--gb-text-muted)]">Total</p>
          <p className="gb-price text-base font-bold text-[var(--gb-text)] tabular-nums">
            {formatZar(total)}
          </p>
        </div>
      </div>

      <ul className="divide-y divide-[var(--gb-border)] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/35">
        {items.map((item) => {
          const shopLabel = getShopInfo(item.product.store).label;
          const verdictText = verdictByProductId.get(item.product.id);
          return (
            <li key={item.query}>
              <button
                type="button"
                onClick={() => onOpenProduct(item.product.id)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--gb-surface-alt)]/75"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-xs sm:text-sm font-medium text-[var(--gb-text)]">
                    {item.product.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="text-[var(--gb-text-muted)]">{shopLabel}</span>
                    {verdictText && (
                      <span className="font-semibold text-[var(--gb-savings)] tabular-nums">
                        {verdictText}
                      </span>
                    )}
                  </div>
                </div>
                <span className="gb-price shrink-0 text-sm font-semibold text-[var(--gb-text)] tabular-nums">
                  {formatZar(getSingleUnitPrice(item.product, ownedCards))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={handleAddAll}
          data-testid="payday-add-all-btn"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
        >
          <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{addAllLabel}</span>
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="payday-whatsapp-share"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-semibold text-[var(--gb-text)] transition-colors hover:bg-[var(--gb-surface-alt)] whitespace-nowrap"
        >
          <Share2 className="h-4 w-4 shrink-0 text-[var(--gb-savings)]" aria-hidden="true" />
          <span>WhatsApp Share</span>
        </a>
      </div>
    </section>
  );
}
