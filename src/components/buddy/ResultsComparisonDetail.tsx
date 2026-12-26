import {
  AlertTriangle,
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  Circle,
  CreditCard,
  ExternalLink,
  Flag,
  Plus,
  Route,
  Settings2,
  Split,
  Store,
  Truck,
} from 'lucide-react';
import {
  formatZar,
  formatZarWhole,
  getShopFreshness,
  getShopInfo,
  getStoreLoyaltyProgram,
} from '../../lib/format';
import {t} from '../../lib/i18n';
import type {
  FuelPreferences,
  ShoppingTripMode,
} from '../../lib/deliveryRules';
import type {ResultsComparisonPlan} from '../../lib/resultsComparison';
import {TRAVEL_DELIVERY_PRESETS} from '../../lib/saShopper';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopKey,
  ShopMode,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {NearbyStoresCard} from '../NearbyStoresCard';
import {ShopLogo} from '../ShopLogo';
import {WhereToBuyCard} from '../WhereToBuyCard';

interface ResultsComparisonDetailProps {
  language: LanguageCode;
  plan: ResultsComparisonPlan;
  needs: ListNeed[];
  mode: ShopMode;
  ownedCards: LoyaltyCardKey[];
  comparisonRows: ShopComparisonRow[];
  byId: Map<string, IndexedProduct>;
  catalogueMeta: CatalogueMeta | null;
  activeArea: string;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  onTripModeChange: (nextMode: ShoppingTripMode) => void;
  onFuelChange: (field: keyof FuelPreferences, value: number) => void;
  onCostPerExtraStoreChange: (next: number) => void;
  onRequestLocation: () => void;
  onToggleCard: (card: LoyaltyCardKey) => void;
  onSelectMode: (mode: ShopMode) => void;
  onApplySubstitute: (needId: string, substituteProduct: IndexedProduct) => void;
  onQuickAddProduct: (product: IndexedProduct) => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onReportWrongPrice: (product: IndexedProduct) => void;
  onOpenSettings?: () => void;
  onNotify: (msg: string) => void;
}

export function ResultsComparisonDetail({
  language,
  plan,
  needs,
  mode,
  ownedCards,
  comparisonRows,
  byId,
  catalogueMeta,
  activeArea,
  mapsApiKey,
  mapsQuotaExceeded,
  onTripModeChange,
  onFuelChange,
  onCostPerExtraStoreChange,
  onRequestLocation,
  onToggleCard,
  onSelectMode,
  onApplySubstitute,
  onQuickAddProduct,
  onNavigate,
  onOpenProduct,
  onReportWrongPrice,
  onOpenSettings,
  onNotify,
}: ResultsComparisonDetailProps) {
  const unownedWithSavings = plan.unownedCardSavings.filter((c) => c.potentialSaving > 0);
  const splitWins = plan.recommendedStrategy === 'split' && Boolean(plan.bestSplit);
  const singleWins = plan.recommendedStrategy === 'single' && Boolean(plan.bestSingle);

  return (
    <div data-testid="results-comparison-detail" className="space-y-5">
      {/* Unified Travel / Extra-Stop / Delivery Control */}
      <section
        aria-label="Travel and extra-stop cost settings"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--gb-text)]">
              Comparison details
            </h2>
            <p className="text-xs text-[var(--gb-text-secondary)]">
              Active cost basis:{' '}
              <strong className="font-semibold text-[var(--gb-text)]">
                {plan.travelBasisLabel}
              </strong>
              . Changing this updates every figure above and below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Shopping mode"
              className="inline-flex rounded-xl bg-[var(--gb-surface-alt)] p-1"
            >
              <button
                type="button"
                data-testid="true-cost-mode-in-person"
                aria-pressed={plan.mode === 'in_person'}
                onClick={() => onTripModeChange('in_person')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  plan.mode === 'in_person'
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
                aria-pressed={plan.mode === 'delivery'}
                onClick={() => onTripModeChange('delivery')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  plan.mode === 'delivery'
                    ? 'bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-xs'
                    : 'text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
                }`}
              >
                <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Delivery</span>
              </button>
            </div>

            {onOpenSettings && plan.mode === 'delivery' && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Edit delivery fees"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-85"
              >
                <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Edit fees</span>
              </button>
            )}
          </div>
        </div>

        {/* ONE active cost input matching plan.travelBasis */}
        {plan.travelBasis === 'extra_stop' && (
          <div className="rounded-xl bg-[var(--gb-surface-alt)] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--gb-text)]">
                Extra-stop cost (used because travel distance is unknown)
              </p>
              <button
                type="button"
                onClick={onRequestLocation}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)]"
              >
                <Route className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{activeArea ? `Distances for ${activeArea}` : 'Add location for fuel cost'}</span>
              </button>
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Extra-stop cost presets"
            >
              {TRAVEL_DELIVERY_PRESETS.map((preset) => {
                const active = plan.costPerExtraStore === preset.amount;
                return (
                  <button
                    key={preset.amount}
                    type="button"
                    data-testid={`extra-stop-preset-${preset.amount}`}
                    aria-pressed={active}
                    title={`${preset.label} (${preset.hint} per extra store)`}
                    onClick={() => onCostPerExtraStoreChange(preset.amount)}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-[var(--gb-brand)] text-white shadow-2xs'
                        : 'bg-[var(--gb-surface)] text-[var(--gb-text)] hover:opacity-90'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
              <label className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--gb-surface)] px-2.5 focus-within:ring-2 focus-within:ring-[var(--gb-brand)]">
                <span className="gb-price text-xs text-[var(--gb-text-muted)] mr-0.5">R</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={plan.costPerExtraStore}
                  onChange={(e) =>
                    onCostPerExtraStoreChange(
                      Math.max(0, Math.min(500, Math.round(Number(e.target.value) || 0)))
                    )
                  }
                  aria-label="Custom extra-stop cost in Rand"
                  className="w-14 bg-transparent gb-price text-xs font-semibold text-[var(--gb-text)] focus:outline-none tabular-nums"
                />
              </label>
            </div>
          </div>
        )}

        {plan.travelBasis === 'fuel' && (
          <div className="rounded-xl bg-[var(--gb-surface-alt)] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 font-medium text-[var(--gb-text-secondary)]">
                <span>Fuel (L/100km):</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={40}
                  step={0.5}
                  value={plan.fuel.consumptionLPer100km}
                  onChange={(e) =>
                    onFuelChange('consumptionLPer100km', Math.max(0, Number(e.target.value) || 0))
                  }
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
                  value={plan.fuel.pricePerLitre}
                  onChange={(e) =>
                    onFuelChange('pricePerLitre', Math.max(0, Number(e.target.value) || 0))
                  }
                  aria-label="Fuel price in Rand per litre"
                  className="min-h-[44px] w-16 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-semibold text-[var(--gb-text)] tabular-nums"
                />
              </label>
            </div>
            {!plan.allMatchedHaveDistances && (
              <p className="text-xs text-[var(--gb-text-muted)]">
                Stores without a known distance use {formatZarWhole(plan.costPerExtraStore)} extra-stop cost in splits.
              </p>
            )}
          </div>
        )}

        {plan.travelBasis === 'delivery' && plan.anyRuleStale && (
          <p className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gb-warning-bg)] px-3 py-2 text-xs font-semibold text-[var(--gb-warning)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Some delivery fee estimates are over 60 days old — fees may have changed.</span>
          </p>
        )}

        {/* Side-by-side: Best Single Store vs Best 2-Store Split */}
        {plan.bestSingle && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              data-testid="comparison-single-card"
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                singleWins
                  ? 'border-[var(--gb-savings)]/40 bg-[var(--gb-savings-bg)]'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gb-text)]">
                    <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Best single store</span>
                  </span>
                  {singleWins && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>One store is best</span>
                    </span>
                  )}
                </div>
                <p className="font-display text-base font-bold text-[var(--gb-text)]">
                  {plan.bestSingle.label}
                </p>
                <p className="gb-price text-xl font-bold text-[var(--gb-text)] tabular-nums">
                  {formatZar(plan.bestSingle.total)}
                </p>
                <p className="text-xs text-[var(--gb-text-secondary)] tabular-nums">
                  {plan.bestSingle.matchedCount} of {plan.bestSingle.totalNeeds} items found · Goods{' '}
                  {formatZar(plan.bestSingle.goodsTotal)}
                </p>
                <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                  {plan.bestSingle.travelLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectMode(plan.bestSingle!.store);
                  onNotify(`Loaded ${plan.bestSingle!.label} plan into My Order`);
                  onNavigate('order');
                }}
                className="min-h-[44px] w-full rounded-xl bg-[var(--gb-text)] px-3 text-xs font-semibold text-[var(--gb-surface)] hover:opacity-90"
              >
                Use {plan.bestSingle.label}
              </button>
            </div>

            <div
              data-testid="comparison-split-card"
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                splitWins
                  ? 'border-[var(--gb-savings)]/40 bg-[var(--gb-savings-bg)]'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50'
              }`}
            >
              {plan.bestSplit ? (
                <>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gb-text)]">
                        <Split className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Best 2-store split</span>
                      </span>
                      {splitWins && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {plan.bestSplit.coversMoreItems
                              ? 'Covers more items'
                              : `Saves ${formatZar(plan.bestSplit.netSaving)}`}
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="font-display text-base font-bold text-[var(--gb-text)]">
                      {plan.bestSplit.labels[0]} + {plan.bestSplit.labels[1]}
                    </p>
                    <p className="gb-price text-xl font-bold text-[var(--gb-text)] tabular-nums">
                      {formatZar(plan.bestSplit.total)}
                    </p>
                    <p className="text-xs text-[var(--gb-text-secondary)] tabular-nums">
                      {plan.bestSplit.matchedCount} of {plan.bestSplit.totalNeeds} items found · Goods{' '}
                      {formatZar(plan.bestSplit.goodsTotal)}
                    </p>
                    <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
                      {plan.bestSplit.travelLabel}
                    </p>
                    <p
                      className={`text-xs font-semibold tabular-nums ${
                        plan.bestSplit.netSaving > 0
                          ? 'text-[var(--gb-savings-on-soft)]'
                          : 'text-[var(--gb-text-secondary)]'
                      }`}
                    >
                      {plan.bestSplit.netSaving > 0
                        ? `Saves ${formatZar(plan.bestSplit.netSaving)} vs ${plan.bestSingle.label} (goods save ${formatZar(plan.bestSplit.rawGoodsSaving)})`
                        : plan.bestSplit.netSaving === 0
                          ? `Same total as ${plan.bestSingle.label} — one store is best`
                          : `${formatZar(Math.abs(plan.bestSplit.netSaving))} more than ${plan.bestSingle.label} — one store is best`}
                    </p>
                  </div>
                  {splitWins ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMode('mix');
                        onNotify(`Applied ${plan.bestSplit!.labels.join(' + ')} split to My Order`);
                        onNavigate('order');
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                    >
                      Use 2-store split
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMode('mix');
                        onNotify(`Applied ${plan.bestSplit!.labels.join(' + ')} split to My Order`);
                        onNavigate('order');
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90"
                    >
                      Still use 2-store split
                    </button>
                  )}
                </>
              ) : (
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gb-text)]">
                    <Split className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Best 2-store split</span>
                  </span>
                  <p className="text-sm font-semibold text-[var(--gb-text)]">
                    One store is best
                  </p>
                  <p className="text-xs text-[var(--gb-text-secondary)]">
                    Splitting your list across 2 stores does not beat {plan.bestSingle.label}.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Per-store split buckets when split exists */}
        {plan.bestSplit && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {plan.bestSplit.stores.map((store) => {
              const items = plan.bestSplit!.itemsByStore[store] ?? [];
              const subtotal = plan.bestSplit!.subtotalsByStore[store] ?? 0;
              return (
                <div
                  key={`split-bucket-${store}`}
                  className="rounded-xl bg-[var(--gb-surface-alt)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShopLogo store={store} size="sm" />
                    <span className="gb-price text-xs font-bold text-[var(--gb-text)] tabular-nums">
                      {formatZar(subtotal)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--gb-text-secondary)]">
                    {items.length} {items.length === 1 ? 'item' : 'items'}:{' '}
                    {items.map((x) => (x.qty > 1 ? `${x.qty}× ${x.need}` : x.need)).join(', ')}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ranked Stores Breakdown — reads strictly from plan.storeRows */}
      <section
        id="where-to-shop-section"
        aria-label="Ranked store totals"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--gb-text)]">
            {t(language, 'where_to_shop')}
          </h3>
          <span className="text-xs text-[var(--gb-text-muted)]">
            Ranked by items found, then lowest total
          </span>
        </div>

        <div className="space-y-2.5">
          {plan.storeRows.map((row, idx) => {
            const isWinner = idx === 0;
            const selected = mode === row.store;
            const info = getShopInfo(row.store);
            const fresh = getShopFreshness(catalogueMeta?.shops[row.store]);
            const hint = row.freeDeliveryHint;

            const handleSelectStoreOrder = () => {
              onSelectMode(row.store);
              onNotify(`Loaded ${row.label} items in My Order`);
              onNavigate('order');
            };

            return (
              <article
                key={row.store}
                data-testid={`true-cost-row-${row.store}`}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  isWinner || selected
                    ? 'border-[var(--gb-savings)]/40 bg-[var(--gb-savings-bg)]/50'
                    : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={handleSelectStoreOrder}
                  className="flex w-full items-start gap-3 text-left cursor-pointer"
                >
                  <div className="mt-0.5 shrink-0" aria-hidden="true">
                    {selected ? (
                      <CheckCircle2 className="h-5 w-5 text-[var(--gb-savings)]" />
                    ) : (
                      <Circle className="h-5 w-5 text-[var(--gb-text-muted)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <ShopLogo store={row.store} size="sm" />
                        <span className="text-sm font-bold text-[var(--gb-text)]">
                          #{idx + 1} {row.label}
                        </span>
                        {isWinner && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-1.5 py-0.5 text-xs font-bold text-white">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Best single</span>
                          </span>
                        )}
                      </div>
                      <span className="gb-price text-lg font-bold text-[var(--gb-text)] tabular-nums shrink-0">
                        {formatZar(row.total)}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--gb-text-secondary)] tabular-nums">
                      {row.matchedCount} of {row.totalNeeds} items found · Goods{' '}
                      {formatZar(row.goodsTotal)} · {row.travelLabel}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {row.missingItems.length > 0 && (
                        <span className="font-semibold text-[var(--gb-warning)]">
                          Missing {row.missingItems.length}: {row.missingItems.join(', ')}
                        </span>
                      )}
                      {row.diffVsBestSingle > 0 && row.matchedCount === plan.bestSingle?.matchedCount && (
                        <span className="text-[var(--gb-text-muted)] tabular-nums">
                          +{formatZar(row.diffVsBestSingle)} vs {plan.bestSingle.label}
                        </span>
                      )}
                      <span
                        className={
                          fresh.ended || fresh.expiringSoon
                            ? 'font-semibold text-[var(--gb-warning)]'
                            : 'text-[var(--gb-text-muted)]'
                        }
                      >
                        {fresh.ended
                          ? row.matchedCount > 0
                            ? 'Showing extended specials only'
                            : 'New specials coming'
                          : fresh.label}
                      </span>
                    </div>

                    {row.ownedCardSaving > 0 && (
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          getStoreLoyaltyProgram(row.store).textClass
                        }`}
                      >
                        Your {row.loyaltyProgram} card saves {formatZar(row.ownedCardSaving)}
                      </p>
                    )}

                    {row.belowMinOrder && (
                      <p className="text-xs font-medium text-[var(--gb-warning)] tabular-nums">
                        {row.serviceName} min order is {formatZar(row.minOrder)} (add{' '}
                        {formatZar(row.minOrderShortfall)} more to check out).
                      </p>
                    )}
                  </div>
                </button>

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
                    {hint.suggestedItems[0] && byId.get(hint.suggestedItems[0].productId) && (
                      <button
                        type="button"
                        onClick={() => {
                          for (const si of hint.suggestedItems) {
                            const prod = byId.get(si.productId);
                            if (prod) {
                              for (let q = 0; q < si.qty; q++) onQuickAddProduct(prod);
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

                {row.substitutes.length > 0 && (
                  <div className="rounded-xl bg-[var(--gb-warning-bg)] p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--gb-warning)]">
                      <span>Optional substitutes for missing items (not in total above):</span>
                      <span className="gb-price tabular-nums">
                        With substitutes: {formatZar(row.totalWithSubstitutes)}
                      </span>
                    </div>
                    {row.substitutes.slice(0, 3).map((sub) => (
                      <div
                        key={`${row.store}-${sub.needId}-${sub.product.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--gb-text)]"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <span className="text-[var(--gb-text-muted)]">{sub.needName}:</span>{' '}
                          <strong className="font-medium">{sub.product.name}</strong>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="gb-price text-xs font-semibold tabular-nums">
                            {formatZar(sub.costForQty)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onApplySubstitute(sub.needId, sub.product)}
                            className="min-h-[44px] rounded-lg bg-[var(--gb-brand)] px-3 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
                          >
                            Use substitute
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                  <a
                    href={info.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-brand-on-soft)] hover:underline underline-offset-4"
                  >
                    <span>Visit {row.label} specials</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={handleSelectStoreOrder}
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>Open {row.label} order</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Matched items for the recommended plan — sums strictly to plan.recommendedGoodsTotal */}
      {plan.recommendedLines.length > 0 && (
        <section
          aria-label="Items in recommended plan"
          className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--gb-text)]">
              Items in recommended plan ({plan.recommendedLines.length})
            </h3>
            <span className="gb-price text-sm font-bold text-[var(--gb-text)] tabular-nums">
              Goods: {formatZar(plan.recommendedGoodsTotal)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {plan.recommendedLines.map((line) => {
              const item = byId.get(line.productId);
              if (!item) return null;
              return (
                <div
                  key={`${line.needId}-${line.productId}`}
                  className="flex min-h-[64px] items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2.5 text-left"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <ItemTile
                        id={item.id}
                        eans={item.eans}
                        name={item.name}
                        category={item.category}
                        store={item.store}
                        image={item.image}
                        imageWeb={item.image_web}
                        imageUrl={item.image_url}
                        fallbackImage={item.fallbackImage}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--gb-text)]">
                          {line.qty > 1 ? `${line.qty} × ` : ''}
                          {line.productName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[var(--gb-text-muted)]">
                          <ShopLogo store={item.store} size="sm" />
                          <span>for &ldquo;{line.need}&rdquo;</span>
                          {line.multiBuyLabel && (
                            <span className="font-medium text-[var(--gb-savings)]">
                              · {line.multiBuyLabel}
                            </span>
                          )}
                          {line.hasCardDeal && (
                            <span className="font-medium text-[var(--gb-info-on-soft)]">
                              · {line.hasOwnedCardDeal ? 'Card price' : 'Card promo'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="gb-price text-xs sm:text-sm font-bold text-[var(--gb-text)] tabular-nums shrink-0">
                      {formatZar(line.lineTotal)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReportWrongPrice(item)}
                    aria-label={`${t(language, 'compare_report_wrong_price')} — ${item.name}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface)]"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Loyalty Card Wallet (owned vs unowned strictly separated) */}
      <section
        data-testid="true-cost-card-wallet"
        className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5 shadow-[var(--gb-shadow-card)] space-y-3"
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
            {plan.ownedCardSavings.length === 0 ? (
              <p className="text-xs text-[var(--gb-text-muted)]">
                None selected yet — store totals use standard shelf prices only.
              </p>
            ) : (
              <ul className="space-y-1">
                {plan.ownedCardSavings.map((entry) => (
                  <li
                    key={entry.card}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--gb-surface-alt)] px-2.5 py-1.5 text-xs tabular-nums"
                  >
                    <span className="font-semibold text-[var(--gb-text)]">{entry.label}</span>
                    <span className="font-bold text-[var(--gb-savings)]">
                      {entry.potentialSaving > 0 ? `-${formatZar(entry.potentialSaving)}` : 'R0.00'}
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
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--gb-surface-alt)] px-2.5 py-1.5 text-xs"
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
      </section>

      {/* Nearest Branches & Directions (totals synced strictly to `plan`) */}
      <WhereToBuyCard
        needs={needs}
        comparisonRows={comparisonRows}
        byId={byId}
        ownedCards={ownedCards}
        catalogueMeta={catalogueMeta}
        unifiedPlan={plan}
        onSelectStoreMode={(store) => {
          onSelectMode(store);
          onNotify(`Loaded ${getShopInfo(store).label} plan into My Order`);
          onNavigate('order');
        }}
        onApplyTwoStoreSplit={() => {
          onSelectMode('mix');
          onNotify('Loaded 2-store split into My Order');
          onNavigate('order');
        }}
        onReportWrongPrice={onReportWrongPrice}
        onNotify={onNotify}
      />

      <NearbyStoresCard
        language={language}
        mapsApiKey={mapsApiKey}
        mapsQuotaExceeded={mapsQuotaExceeded}
        mode={mode}
        activeSplitStores={plan.recommendedStores}
        onNotify={onNotify}
      />
    </div>
  );
}
