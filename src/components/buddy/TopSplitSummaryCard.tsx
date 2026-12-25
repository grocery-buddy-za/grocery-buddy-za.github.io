import {ChevronDown, ChevronUp, Share2, Store} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useNearbyStores} from '../../hooks/useNearbyStores';
import {
  readDeliveryRules,
  readFuelPreferences,
  readShoppingTripMode,
  subscribeTrueCostSettings,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from '../../lib/deliveryRules';
import {formatZar, getShopInfo} from '../../lib/format';
import {buildTopSplitWhatsAppText, computeTopSplitPlan} from '../../lib/topSplitPlan';
import type {IndexedProduct, ListNeed, LoyaltyCardKey, ShopKey} from '../../types/grocery';
import {ShopLogo} from '../ShopLogo';

interface TopSplitSummaryCardProps {
  activeListName: string;
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
}

export function TopSplitSummaryCard({
  activeListName,
  needs,
  byId,
  ownedCards,
  costPerExtraStore,
}: TopSplitSummaryCardProps) {
  const {branches} = useNearbyStores();
  const [tripMode, setTripMode] = useState<ShoppingTripMode>(() => readShoppingTripMode());
  const [fuel, setFuel] = useState<FuelPreferences>(() => readFuelPreferences());
  const [deliveryRules, setDeliveryRules] = useState<Record<ShopKey, StoreDeliveryRule>>(() =>
    readDeliveryRules()
  );
  const [showItems, setShowItems] = useState(false);

  useEffect(() => {
    return subscribeTrueCostSettings(() => {
      setTripMode(readShoppingTripMode());
      setFuel(readFuelPreferences());
      setDeliveryRules(readDeliveryRules());
    });
  }, []);

  const branchDistancesKm = useMemo(() => {
    const out: Partial<Record<ShopKey, number | null>> = {};
    for (const b of branches) {
      if (typeof b.distanceKm === 'number' && Number.isFinite(b.distanceKm)) {
        out[b.store] = b.distanceKm;
      }
    }
    return out;
  }, [branches]);

  const plan = useMemo(
    () =>
      computeTopSplitPlan({
        needs,
        byId,
        ownedCards,
        mode: tripMode,
        deliveryRules,
        fuel,
        branchDistancesKm,
        fallbackExtraStopCost: costPerExtraStore,
      }),
    [needs, byId, ownedCards, tripMode, deliveryRules, fuel, branchDistancesKm, costPerExtraStore]
  );

  if (needs.length === 0 || !plan.cheapestSingle) return null;

  const single = plan.cheapestSingle;
  const split = plan.bestTwoStoreSplit;
  const costKind = plan.mode === 'delivery' ? 'delivery' : 'fuel';
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    buildTopSplitWhatsAppText(plan, activeListName)
  )}`;

  return (
    <section
      aria-label="Single store versus 2-store split summary"
      className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-3"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl bg-[var(--gb-surface-alt)] p-3.5 space-y-1">
          <p className="text-xs font-semibold text-[var(--gb-text-muted)]">
            Cheapest single store
          </p>
          <p className="text-sm sm:text-base font-bold text-[var(--gb-text)] gb-price tabular-nums">
            Cheapest single store: {single.label}, {formatZar(single.trueCostTotal)}
          </p>
          <p className="text-xs text-[var(--gb-text-secondary)]">
            {plan.mode === 'delivery'
              ? `Includes ${formatZar(single.tripOrDeliveryCost)} delivery`
              : branchDistancesKm[single.store]
                ? `Includes ${formatZar(single.tripOrDeliveryCost)} fuel`
                : "Travel isn't included"}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--gb-savings-bg)] border border-[var(--gb-savings)]/30 p-3.5 space-y-1">
          <p className="text-xs font-semibold text-[var(--gb-savings-on-soft)]">
            Best split across 2 stores
          </p>
          {split && split.netSaving > 0 ? (
            <>
              <p className="text-sm sm:text-base font-bold text-[var(--gb-text)] gb-price tabular-nums">
                Best split across 2 stores: {formatZar(split.trueCostTotal)}{' '}
                <span className="font-semibold text-[var(--gb-savings-on-soft)]">
                  (saves {formatZar(split.netSaving)} after {costKind})
                </span>
              </p>
              <p className="text-xs text-[var(--gb-text-secondary)]">
                {split.labels[0]} + {split.labels[1]} ({formatZar(split.tripOrDeliveryCost)}{' '}
                {plan.mode === 'delivery'
                  ? 'delivery'
                  : branchDistancesKm[split.stores[0]] && branchDistancesKm[split.stores[1]]
                    ? 'fuel'
                    : 'extra-stop cost'})
              </p>
            </>
          ) : (
            <p className="text-sm font-semibold text-[var(--gb-text)]">
              One store is best ({single.label}).
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowItems((v) => !v)}
          aria-expanded={showItems}
          className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-surface-alt)] px-4 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-brand-soft)] hover:text-[var(--gb-brand-on-soft)] transition-colors"
        >
          <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{showItems ? 'Hide items per store' : 'See items per store'}</span>
          {showItems ? (
            <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Share on WhatsApp</span>
        </a>
      </div>

      {showItems && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-[var(--gb-border)]">
          {(split ? split.stores : [single.store]).map((store) => {
            const storeItems = split ? split.itemsByStore[store] || [] : single.items;
            const subtotal = split
              ? split.subtotalsByStore[store] ?? 0
              : single.goodsTotal;
            return (
              <div
                key={store}
                className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShopLogo store={store} size="sm" />
                    <span className="text-sm font-bold text-[var(--gb-text)] truncate">
                      {getShopInfo(store).label}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-[var(--gb-text)] gb-price tabular-nums shrink-0">
                    {formatZar(subtotal)}
                  </span>
                </div>
                <ul className="space-y-1">
                  {storeItems.map((item) => (
                    <li
                      key={`${store}-${item.needId}`}
                      className="flex items-baseline justify-between gap-2 text-xs text-[var(--gb-text-secondary)]"
                    >
                      <span className="min-w-0 truncate">
                        {item.qty}x {item.name}
                      </span>
                      <span className="shrink-0 font-semibold text-[var(--gb-text)] gb-price tabular-nums">
                        {formatZar(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
