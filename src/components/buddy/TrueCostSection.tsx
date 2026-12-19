import {
  AlertTriangle,
  Car,
  Check,
  CreditCard,
  Plus,
  Route,
  Settings2,
  Truck,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useNearbyStores} from '../../hooks/useNearbyStores';
import {
  readDeliveryRules,
  readFuelPreferences,
  readShoppingTripMode,
  subscribeTrueCostSettings,
  writeFuelPreferences,
  writeShoppingTripMode,
  type FuelPreferences,
  type ShoppingTripMode,
  type StoreDeliveryRule,
} from '../../lib/deliveryRules';
import {formatZar} from '../../lib/format';
import {calculateTrueCost} from '../../lib/trueCost';
import type {
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';
import {ShopLogo} from '../ShopLogo';

interface TrueCostSectionProps {
  needs: ListNeed[];
  byId: Map<string, IndexedProduct>;
  catalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
  onToggleCard: (card: LoyaltyCardKey) => void;
  onQuickAddProduct?: (product: IndexedProduct) => void;
  onOpenSettings?: () => void;
}

export function TrueCostSection({
  needs,
  byId,
  catalogue,
  ownedCards,
  costPerExtraStore,
  onToggleCard,
  onQuickAddProduct,
  onOpenSettings,
}: TrueCostSectionProps) {
  const {branches, activeArea, requestLocation} = useNearbyStores();
  const [tripMode, setTripMode] = useState<ShoppingTripMode>(() => readShoppingTripMode());
  const [fuel, setFuel] = useState<FuelPreferences>(() => readFuelPreferences());
  const [deliveryRules, setDeliveryRules] = useState<Record<ShopKey, StoreDeliveryRule>>(() =>
    readDeliveryRules()
  );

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

  const analysis = useMemo(
    () =>
      calculateTrueCost({
        needs,
        byId,
        catalogue,
        ownedCards,
        mode: tripMode,
        deliveryRules,
        fuel,
        branchDistancesKm,
        fallbackExtraStopCost: costPerExtraStore,
      }),
    [
      needs,
      byId,
      catalogue,
      ownedCards,
      tripMode,
      deliveryRules,
      fuel,
      branchDistancesKm,
      costPerExtraStore,
    ]
  );

  if (needs.length === 0 || analysis.rankedRows.length === 0) {
    return null;
  }

  const handleModeChange = (nextMode: ShoppingTripMode) => {
    setTripMode(nextMode);
    writeShoppingTripMode(nextMode);
  };

  const handleFuelChange = (field: keyof FuelPreferences, raw: string) => {
    const val = Math.max(0, Number(raw) || 0);
    const next = writeFuelPreferences({...fuel, [field]: val});
    setFuel(next);
  };

  const hasAnyDistance = Object.keys(branchDistancesKm).length > 0;
  const unownedWithSavings = analysis.unownedCardSavings.filter(
    (c) => c.potentialSaving > 0
  );

  return (
    <section
      aria-labelledby="true-cost-heading"
      data-testid="true-cost-section"
      className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-6 shadow-[var(--gb-shadow-card)] space-y-4"
    >
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="true-cost-heading"
              className="font-display text-base sm:text-lg font-bold text-[var(--gb-text)]"
            >
              True cost per store
            </h2>
            {analysis.anyRuleStale && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-warning)]/15 px-2 py-0.5 text-xs font-semibold text-[var(--gb-warning)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Fees may have changed</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--gb-text-muted)]">
            Ranks shops by groceries + owned cards +{' '}
            {tripMode === 'delivery' ? 'delivery fees' : 'return trip fuel'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Shopping mode for true cost"
            className="inline-flex rounded-xl bg-[var(--gb-surface-alt)] p-1"
          >
            <button
              type="button"
              data-testid="true-cost-mode-in-person"
              aria-pressed={tripMode === 'in_person'}
              onClick={() => handleModeChange('in_person')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tripMode === 'in_person'
                  ? 'bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-xs'
                  : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
              }`}
            >
              <Car className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>In person</span>
            </button>
            <button
              type="button"
              data-testid="true-cost-mode-delivery"
              aria-pressed={tripMode === 'delivery'}
              onClick={() => handleModeChange('delivery')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tripMode === 'delivery'
                  ? 'bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-xs'
                  : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
              }`}
            >
              <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Delivery</span>
            </button>
          </div>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Edit delivery fees and fuel settings"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-85"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Edit fees</span>
            </button>
          )}
        </div>
      </div>

      {/* Plain-English Winner Sentence */}
      <div className="rounded-2xl border border-[var(--gb-savings)]/30 bg-[var(--gb-savings-bg)] p-3.5">
        <p className="text-sm font-semibold text-[var(--gb-text)] tabular-nums">
          {analysis.winnerSentence}
        </p>
      </div>

      {/* Trip Fuel Inputs (when In Person) */}
      {tripMode === 'in_person' && (
        <div className="rounded-2xl bg-[var(--gb-surface-alt)] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 font-medium text-[var(--gb-text-secondary)]">
              <span>Fuel (L/100km):</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={40}
                step={0.5}
                value={fuel.consumptionLPer100km}
                onChange={(e) => handleFuelChange('consumptionLPer100km', e.target.value)}
                aria-label="Fuel consumption litres per 100 kilometres"
                className="min-h-[44px] w-16 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-semibold text-[var(--gb-text)] tabular-nums"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 font-medium text-[var(--gb-text-secondary)]">
              <span>Fuel (R/L):</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.5}
                value={fuel.pricePerLitre}
                onChange={(e) => handleFuelChange('pricePerLitre', e.target.value)}
                aria-label="Fuel price in Rand per litre"
                className="min-h-[44px] w-16 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-semibold text-[var(--gb-text)] tabular-nums"
              />
            </label>
          </div>
          {!hasAnyDistance && (
            <button
              type="button"
              onClick={() => void requestLocation()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)]"
            >
              <Route className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{activeArea ? `Distances for ${activeArea}` : 'Use my location for trip fuel'}</span>
            </button>
          )}
        </div>
      )}

      {/* Ranked Stores Breakdown */}
      <div className="space-y-2.5">
        {analysis.rankedRows.map((row, idx) => {
          const isWinner = idx === 0;
          const hint = row.freeDeliveryHint;

          return (
            <div
              key={row.store}
              data-testid={`true-cost-row-${row.store}`}
              className={`rounded-2xl border p-3.5 space-y-2 ${
                isWinner
                  ? 'border-[var(--gb-savings)]/40 bg-[var(--gb-surface)]'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShopLogo store={row.store} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[var(--gb-text)]">
                        #{idx + 1} {row.label}
                      </span>
                      {isWinner && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--gb-savings)] px-1.5 py-0.5 text-xs font-bold text-white">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Lowest true cost</span>
                        </span>
                      )}
                      {row.matchedCount < row.totalNeeds && (
                        <span className="text-xs font-medium text-[var(--gb-warning)]">
                          ({row.matchedCount}/{row.totalNeeds} items)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                      Items {formatZar(row.itemsTotal)}
                      {row.ownedCardSaving > 0
                        ? ` (saved ${formatZar(row.ownedCardSaving)} w/ your cards)`
                        : ''}
                      {' · '}
                      {tripMode === 'delivery'
                        ? row.deliveryFee === 0
                          ? row.freeThreshold
                            ? `Free delivery (≥ ${formatZar(row.freeThreshold)})`
                            : 'R0.00 delivery'
                          : `${row.serviceName} ${formatZar(row.deliveryFee)}`
                        : row.distanceKm !== null
                        ? `Return trip ${formatZar(row.tripCost)} (${row.distanceKm} km)`
                        : 'Distance not set (R0.00 fuel added)'}
                    </p>
                  </div>
                </div>

                <div className="text-right ml-auto">
                  <p className="gb-price text-lg font-bold text-[var(--gb-text)] tabular-nums">
                    {formatZar(row.trueCostTotal)}
                  </p>
                  {tripMode === 'delivery' && (
                    <p className="text-xs text-[var(--gb-text-muted)]">
                      {row.isRuleStale ? 'Fees may have changed' : `Verified ${row.lastVerified}`}
                    </p>
                  )}
                </div>
              </div>

              {row.belowMinOrder && (
                <p className="text-xs font-medium text-[var(--gb-warning)] tabular-nums">
                  {row.serviceName} min order is {formatZar(row.minOrder)} (add{' '}
                  {formatZar(row.minOrderShortfall)} more to check out).
                </p>
              )}

              {hint && (
                <div
                  data-testid={`unlock-free-delivery-${row.store}`}
                  className="rounded-xl border border-[var(--gb-brand)]/25 bg-[var(--gb-brand-soft)]/50 p-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <p className="text-xs font-medium text-[var(--gb-text)] tabular-nums">
                    <strong>Unlock free delivery:</strong> add{' '}
                    {hint.suggestedItems
                      .map((s) => `${s.qty > 1 ? `${s.qty}× ` : ''}${s.name} (${formatZar(s.price)})`)
                      .join(' + ')}{' '}
                    for {formatZar(hint.addedItemsCost)} to waive{' '}
                    {formatZar(hint.deliveryFeeSaved)} delivery — net saving{' '}
                    <strong className="text-[var(--gb-savings)]">
                      {formatZar(hint.netSaving)}
                    </strong>
                    .
                  </p>
                  {onQuickAddProduct &&
                    hint.suggestedItems[0] &&
                    byId.get(hint.suggestedItems[0].productId) && (
                      <button
                        type="button"
                        onClick={() => {
                          for (const si of hint.suggestedItems) {
                            const prod = byId.get(si.productId);
                            if (prod) {
                              for (let q = 0; q < si.qty; q++) {
                                onQuickAddProduct(prod);
                              }
                            }
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add top-up</span>
                      </button>
                    )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Split Basket After Travel Verdict */}
      {analysis.splitComparison.storesUsed.length >= 2 && (
        <div
          data-testid="true-cost-split-verdict"
          className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3.5 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--gb-text-muted)]">
              Split vs 1-stop after travel
            </span>
            <span className="text-xs font-bold tabular-nums text-[var(--gb-text)]">
              Split true total: {formatZar(analysis.splitComparison.splitTrueCostTotal)}
            </span>
          </div>
          <p className="text-xs font-medium text-[var(--gb-text-secondary)] tabular-nums">
            {analysis.splitComparison.summarySentence}
          </p>
        </div>
      )}

      {/* Card Wallet: Owned vs Unowned Savings */}
      <div
        data-testid="true-cost-card-wallet"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 p-3.5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--gb-text)]">
            Loyalty card wallet (this basket)
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[var(--gb-text)]">
              Cards you own (included in totals)
            </p>
            {analysis.ownedCardSavings.length === 0 ? (
              <p className="text-xs text-[var(--gb-text-muted)]">
                None selected yet — store totals reflect standard shelf prices only.
              </p>
            ) : (
              <ul className="space-y-1">
                {analysis.ownedCardSavings.map((entry) => (
                  <li
                    key={entry.card}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--gb-surface)] px-2.5 py-1.5 text-xs tabular-nums"
                  >
                    <span className="font-semibold text-[var(--gb-text)]">
                      {entry.label}
                    </span>
                    <span className="font-bold text-[var(--gb-savings)]">
                      {entry.potentialSaving > 0
                        ? `-${formatZar(entry.potentialSaving)}`
                        : 'R0.00'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[var(--gb-text)]">
              Unowned cards (not in your totals)
            </p>
            {unownedWithSavings.length === 0 ? (
              <p className="text-xs text-[var(--gb-text-muted)]">
                No extra unowned card discounts apply to these items.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {unownedWithSavings.map((entry) => (
                  <li
                    key={entry.card}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--gb-surface)] px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-[var(--gb-text-secondary)] tabular-nums">
                      {entry.message}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCard(entry.card)}
                      className="min-h-[44px] shrink-0 rounded-lg bg-[var(--gb-brand-soft)] px-2.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-85"
                    >
                      Add card
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
