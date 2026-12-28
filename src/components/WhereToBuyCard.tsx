import {
  AlertTriangle,
  Bus,
  Car,
  Check,
  Clock,
  Flag,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Split,
  WifiOff,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useNearbyStores} from '../hooks/useNearbyStores';
import {formatZar} from '../lib/format';
import type {ResultsComparisonPlan} from '../lib/resultsComparison';
import {
  buildWhereToBuyRankings,
  formatSpecialsValidityFootnote,
  sortWhereToBuyRows,
  type TravelMode,
  type WhereToBuyTab,
} from '../lib/whereToBuy';
import type {
  CatalogueMeta,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopKey,
} from '../types/grocery';
import {ShopLogo} from './ShopLogo';

interface WhereToBuyCardProps {
  needs: ListNeed[];
  comparisonRows: ShopComparisonRow[];
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  catalogueMeta: CatalogueMeta | null;
  unifiedPlan?: ResultsComparisonPlan;
  onSelectStoreMode: (store: ShopKey) => void;
  onApplyTwoStoreSplit: () => void;
  onReportWrongPrice?: (product: IndexedProduct) => void;
  onNotify: (msg: string) => void;
}

const TRAVEL_MODES: Array<{key: TravelMode; label: string; Icon: typeof Car}> = [
  {key: 'car', label: 'Car', Icon: Car},
  {key: 'taxi', label: 'Taxi', Icon: Bus},
  {key: 'walking', label: 'Walking', Icon: Footprints},
];

const TABS: Array<{key: WhereToBuyTab; label: string}> = [
  {key: 'best_value', label: 'Best value'},
  {key: 'cheapest', label: 'Cheapest'},
  {key: 'nearest', label: 'Nearest'},
];

export function WhereToBuyCard({
  needs,
  comparisonRows,
  byId,
  ownedCards,
  catalogueMeta,
  unifiedPlan,
  onSelectStoreMode,
  onApplyTwoStoreSplit,
  onReportWrongPrice,
  onNotify,
}: WhereToBuyCardProps) {
  const [activeTab, setActiveTab] = useState<WhereToBuyTab>('best_value');
  const [showTravelSettings, setShowTravelSettings] = useState(false);
  const [showAreaSearch, setShowAreaSearch] = useState(false);

  const {
    userCoords,
    activeArea,
    resolvedArea,
    areaInput,
    setAreaInput,
    locating,
    locatingHint,
    loading,
    locationIssue,
    branches,
    cachedFallback,
    setPreferAllChains,
    requestLocation,
    searchArea,
    retryLookup,
    travelPrefs,
    updateTravelPrefs,
  } = useNearbyStores();

  useEffect(() => {
    setPreferAllChains(true);
    return () => {
      setPreferAllChains(false);
    };
  }, [setPreferAllChains]);

  const isOffline = locationIssue?.kind === 'offline';
  const effectiveBranches = useMemo(() => {
    if (branches.length > 0) return branches;
    if (isOffline && cachedFallback?.branches?.length) {
      return cachedFallback.branches;
    }
    return [];
  }, [branches, isOffline, cachedFallback]);

  const ranking = useMemo(
    () =>
      buildWhereToBuyRankings({
        comparisonRows,
        branches: effectiveBranches,
        travelPrefs,
        needs,
        byId,
        ownedCards,
      }),
    [comparisonRows, effectiveBranches, travelPrefs, needs, byId, ownedCards]
  );

  const unifiedByStore = useMemo(() => {
    const map = new Map<ShopKey, ResultsComparisonPlan['storeRows'][number]>();
    if (unifiedPlan) {
      for (const r of unifiedPlan.storeRows) map.set(r.store, r);
    }
    return map;
  }, [unifiedPlan]);

  const sortedRows = useMemo(() => {
    if (!unifiedPlan || activeTab === 'nearest') {
      return sortWhereToBuyRows(ranking.rows, activeTab);
    }
    const orderMap = new Map(unifiedPlan.storeRows.map((r, i) => [r.store, i]));
    return [...ranking.rows].sort(
      (a, b) => (orderMap.get(a.store) ?? 999) - (orderMap.get(b.store) ?? 999)
    );
  }, [ranking.rows, activeTab, unifiedPlan]);

  const pickReportProductForStore = (store?: ShopKey): IndexedProduct | null => {
    if (store) {
      for (const n of needs) {
        const id = n.picks[store];
        const prod = id ? byId.get(id) : undefined;
        if (prod) return prod;
      }
    }
    for (const n of needs) {
      for (const id of Object.values(n.picks)) {
        const prod = id ? byId.get(id) : undefined;
        if (prod) return prod;
      }
    }
    return null;
  };

  const handleReportStore = (store?: ShopKey) => {
    const product = pickReportProductForStore(store);
    if (product && onReportWrongPrice) {
      onReportWrongPrice(product);
    } else {
      onNotify('Open any item to report an in-store price difference.');
    }
  };

  if (needs.length === 0 || sortedRows.length === 0) return null;

  const hasBranchDistances = sortedRows.some((r) => r.distanceKm !== null);
  const locationContextLabel = resolvedArea
    ? resolvedArea
    : activeArea
      ? activeArea
      : isOffline && cachedFallback
        ? `last cached (${cachedFallback.areaLabel})`
        : userCoords
          ? 'your approximate area'
          : '';

  const split = unifiedPlan ? null : ranking.splitSuggestion;

  return (
    <section
      id="where-to-buy-section"
      data-testid="where-to-buy-card"
      aria-labelledby="where-to-buy-heading"
      className="scroll-mt-20 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-6 shadow-[var(--gb-shadow-card)] space-y-4"
    >
      {/* Header + Privacy-first Location Trigger */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Navigation
              className="h-4 w-4 shrink-0 text-[var(--gb-brand-on-soft)]"
              aria-hidden="true"
            />
            <h2
              id="where-to-buy-heading"
              className="font-display text-base sm:text-lg font-bold text-[var(--gb-text)]"
            >
              Where to buy your basket
            </h2>
            {locationContextLabel && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--gb-surface-alt)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-text-secondary)]">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Near {locationContextLabel}</span>
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-[var(--gb-text-secondary)]">
            Chain prices, branch stock may differ · compares shelf totals with travel cost to the nearest branch per chain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="where-to-buy-find-near-me"
            onClick={() => requestLocation(onNotify)}
            disabled={locating}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs sm:text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-70 transition-colors motion-reduce:transition-none cursor-pointer whitespace-nowrap"
          >
            {locating || loading ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {locating
                ? locatingHint
                : hasBranchDistances
                  ? 'Refresh near me'
                  : 'Find near me'}
            </span>
          </button>

          {!unifiedPlan && (
            <button
              type="button"
              onClick={() => setShowTravelSettings((v) => !v)}
              aria-expanded={showTravelSettings}
              data-testid="where-to-buy-travel-toggle"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90 transition-opacity motion-reduce:transition-none cursor-pointer whitespace-nowrap"
            >
              <Car className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {travelPrefs.mode === 'car'
                  ? `Car · ${formatZar(travelPrefs.costPerKm)}/km (est.)`
                  : travelPrefs.mode === 'taxi'
                    ? `Taxi · ${formatZar(travelPrefs.taxiTripCost)}/trip (est.)`
                    : 'Walking · R0.00'}
              </span>
            </button>
          )}

          {hasBranchDistances && (
            <button
              type="button"
              onClick={() => setShowAreaSearch((v) => !v)}
              aria-expanded={showAreaSearch}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] cursor-pointer whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Change area</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Suburb Search + Privacy Notice */}
      {(!hasBranchDistances || showAreaSearch) && (
        <div className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 p-3 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchArea()) setShowAreaSearch(false);
              }}
              className="flex flex-1 gap-2 min-w-0"
            >
              <input
                type="text"
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder="Or enter suburb / postcode (e.g. Sandton, Bellville, 2196)"
                aria-label="Enter suburb or postcode to calculate travel distance"
                className="min-h-[44px] flex-1 min-w-0 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs text-[var(--gb-text)] placeholder:text-[var(--gb-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--gb-brand)]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Find</span>
              </button>
            </form>
          </div>
          <p className="text-xs text-[var(--gb-text-muted)]">
            Approximate location is checked only when you tap &ldquo;Find near me&rdquo;; GPS coordinates are never stored.
          </p>
        </div>
      )}

      {/* Existing Offline / Denied / GPS-Off States */}
      {locationIssue && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] p-3 text-xs text-[var(--gb-warning)] space-y-2"
        >
          <div className="flex items-start gap-2">
            {locationIssue.kind === 'offline' ? (
              <WifiOff className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{locationIssue.title}</p>
              <p className="mt-0.5 text-xs">{locationIssue.detail}</p>
              {locationIssue.kind === 'offline' && cachedFallback && (
                <p className="mt-1 text-xs font-semibold">
                  Showing last known branches offline ({cachedFallback.areaLabel}).
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {locationIssue.canRetryGps && (
              <button
                type="button"
                onClick={() => requestLocation(onNotify)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry location</span>
              </button>
            )}
            {locationIssue.canRetryLookup && (userCoords || activeArea) && (
              <button
                type="button"
                onClick={retryLookup}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry lookup</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Travel Mode & Estimate Settings (saved locally) */}
      {!unifiedPlan && showTravelSettings && (
        <div
          data-testid="where-to-buy-travel-settings"
          className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/70 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--gb-text)]">
              Travel mode &amp; cost estimate (saved on this device)
            </span>
            <span className="text-xs text-[var(--gb-text-muted)]">
              Estimate only
            </span>
          </div>

          <div
            role="group"
            aria-label="Travel mode"
            className="grid grid-cols-3 gap-2"
          >
            {TRAVEL_MODES.map(({key, label, Icon}) => {
              const active = travelPrefs.mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateTravelPrefs({mode: key})}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold border transition-colors motion-reduce:transition-none cursor-pointer ${
                    active
                      ? 'border-[var(--gb-brand)] bg-[var(--gb-brand)] text-[var(--gb-on-brand)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {travelPrefs.mode === 'car' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="wtb-cost-per-km"
                className="text-xs font-medium text-[var(--gb-text-secondary)]"
              >
                Running cost per km (estimate, applied to 2× round-trip distance):
              </label>
              <div className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3">
                <span className="text-xs font-bold text-[var(--gb-text)]">R</span>
                <input
                  id="wtb-cost-per-km"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={travelPrefs.costPerKm}
                  onChange={(e) =>
                    updateTravelPrefs({
                      costPerKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-20 bg-transparent text-xs font-bold text-[var(--gb-text)] tabular-nums focus:outline-none"
                />
                <span className="text-xs text-[var(--gb-text-muted)]">/ km (est.)</span>
              </div>
            </div>
          )}

          {travelPrefs.mode === 'taxi' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="wtb-taxi-flat-cost"
                className="text-xs font-medium text-[var(--gb-text-secondary)]"
              >
                Flat extra taxi/e-hailing trip cost (estimate):
              </label>
              <div className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3">
                <span className="text-xs font-bold text-[var(--gb-text)]">R</span>
                <input
                  id="wtb-taxi-flat-cost"
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={travelPrefs.taxiTripCost}
                  onChange={(e) =>
                    updateTravelPrefs({
                      taxiTripCost: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-20 bg-transparent text-xs font-bold text-[var(--gb-text)] tabular-nums focus:outline-none"
                />
                <span className="text-xs text-[var(--gb-text-muted)]">flat (est.)</span>
              </div>
            </div>
          )}

          {travelPrefs.mode === 'walking' && (
            <p className="text-xs text-[var(--gb-text-secondary)]">
              Walking adds R0.00 transport cost while still showing extra distance to each branch.
            </p>
          )}
        </div>
      )}

      {/* Sort Tabs: Best value (default), Cheapest, Nearest */}
      <div
        role="tablist"
        aria-label="Sort store options"
        className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-1"
      >
        {TABS.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`where-to-buy-tab-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[44px] rounded-lg px-2 text-xs sm:text-sm font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
                selected
                  ? 'bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-2xs'
                  : 'text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Store Rows */}
      <div className="space-y-2.5">
        {sortedRows.map((row, idx) => {
          const uRow = unifiedByStore.get(row.store);
          const displayTotal = uRow ? uRow.total : row.basketTotal;
          const displayTravelNote = uRow ? uRow.travelLabel : null;
          const isBestRow = unifiedPlan
            ? uRow?.store === unifiedPlan.bestSingle?.store
            : idx === 0 &&
              row.unmatchedCount === 0 &&
              (activeTab !== 'best_value' || row.worthTheTrip);

          return (
            <article
              key={row.store}
              data-testid={`where-to-buy-row-${row.store}`}
              className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 transition-colors motion-reduce:transition-none ${
                isBestRow
                  ? 'border-[var(--gb-savings)]/60 bg-[var(--gb-savings-bg)]/45'
                  : row.unmatchedCount > 0 || !row.worthTheTrip
                    ? 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/40'
                    : 'border-[var(--gb-border)] bg-[var(--gb-surface)]'
              }`}
            >
              {/* Top line: chain chip + distance + open status + basket total */}
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <ShopLogo store={row.store} size="sm" />
                    {isBestRow && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-[var(--gb-on-brand)]">
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {activeTab === 'best_value'
                            ? 'Best value'
                            : activeTab === 'cheapest'
                              ? 'Cheapest'
                              : 'Nearest'}
                        </span>
                      </span>
                    )}
                    {row.distanceKm !== null && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[var(--gb-surface-alt)] px-2 py-0.5 text-xs font-semibold text-[var(--gb-text)] tabular-nums">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.distanceKm.toFixed(1)} km</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                        row.openStatus.isOpen === true
                          ? 'bg-[var(--gb-savings-bg)] text-[var(--gb-savings-on-soft)]'
                          : row.openStatus.isOpen === false
                            ? 'bg-[var(--gb-warning-bg)] text-[var(--gb-warning)]'
                            : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{row.openStatus.detail}</span>
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="gb-price text-lg sm:text-xl font-bold text-[var(--gb-text)] tabular-nums">
                      {formatZar(displayTotal)}
                    </p>
                    <p className="text-xs text-[var(--gb-text-muted)] max-w-[160px] sm:max-w-none leading-tight">
                      {displayTravelNote || 'Chain prices, branch stock may differ'}
                    </p>
                  </div>
                </div>

                {row.branch && (
                  <p className="text-xs font-medium text-[var(--gb-text-secondary)] break-words">
                    {row.branch.name}
                    {row.branch.address ? ` · ${row.branch.address}` : ''}
                  </p>
                )}
              </div>

              {/* Missing items / substitutes notice (never colour alone) */}
              {uRow ? (
                uRow.missingItems.length > 0 && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--gb-warning-bg)] px-3 py-2 text-xs font-semibold text-[var(--gb-warning)]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Missing {uRow.missingItems.length}{' '}
                      {uRow.missingItems.length === 1 ? 'item' : 'items'}:{' '}
                      {uRow.missingItems.join(', ')}
                      {uRow.substitutes.length > 0
                        ? ' (optional substitutes excluded from total)'
                        : ''}
                    </span>
                  </div>
                )
              ) : (
                row.missingCount > 0 && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--gb-warning-bg)] px-3 py-2 text-xs font-semibold text-[var(--gb-warning)]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {row.unmatchedCount > 0
                        ? `Missing ${row.missingCount} ${row.missingCount === 1 ? 'item' : 'items'}: ${row.missingItems.join(', ')}`
                        : `Missing exact match for ${row.missingCount} ${row.missingCount === 1 ? 'item' : 'items'} (closest substitute total included)`}
                    </span>
                  </div>
                )
              )}

              {/* Plain Net Saving / Not Worth Trip Sentence */}
              {!unifiedPlan && (
                <p
                  className={`flex items-start gap-2 text-xs sm:text-sm font-semibold tabular-nums ${
                    row.unmatchedCount > 0 || !row.worthTheTrip
                      ? 'text-[var(--gb-warning)]'
                      : 'text-[var(--gb-savings-on-soft)]'
                  }`}
                >
                  {row.unmatchedCount > 0 || !row.worthTheTrip ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Check className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{row.summarySentence}</span>
                </p>
              )}

              {/* Action Row: Directions (Google Maps + Waze), Call to check stock, Choose Store, Report */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  href={row.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors motion-reduce:transition-none"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
                  <span>Google Maps</span>
                </a>

                <a
                  href={row.wazeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors motion-reduce:transition-none"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0 text-[var(--gb-info-on-soft)]" aria-hidden="true" />
                  <span>Waze</span>
                </a>

                <a
                  href={row.telUrl || row.phoneSearchUrl}
                  target={row.telUrl ? undefined : '_blank'}
                  rel={row.telUrl ? undefined : 'noopener noreferrer'}
                  aria-label={`Call ${row.branch?.name || row.label} to check stock`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors motion-reduce:transition-none"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[var(--gb-savings-on-soft)]" aria-hidden="true" />
                  <span>Call to check stock</span>
                </a>

                <button
                  type="button"
                  onClick={() => onSelectStoreMode(row.store)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-90 transition-opacity motion-reduce:transition-none cursor-pointer"
                >
                  <span>Shop {row.label}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleReportStore(row.store)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-text)] hover:underline ml-auto cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Report wrong price</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Split the shop? Suggestion (shown only when second store saves > extra distance cost) */}
      {split && (
        <div
          data-testid="where-to-buy-split-suggestion"
          className="rounded-2xl border border-[var(--gb-savings)]/40 bg-[var(--gb-savings-bg)]/60 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--gb-text)] flex items-center gap-1.5">
              <Split className="h-4 w-4 text-[var(--gb-savings-on-soft)] shrink-0" aria-hidden="true" />
              <span>Split the shop?</span>
            </h3>
            <span className="gb-price text-sm font-bold text-[var(--gb-savings-on-soft)] tabular-nums">
              Save {formatZar(split.netSaving)} net
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--gb-text)]">
            {split.summarySentence}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            <div className="rounded-xl bg-[var(--gb-surface)] p-2.5 border border-[var(--gb-border)]">
              <p className="font-bold text-[var(--gb-text)]">
                {split.primaryLabel} ({split.primaryItems.length}{' '}
                {split.primaryItems.length === 1 ? 'item' : 'items'})
              </p>
              <p className="mt-0.5 text-[var(--gb-text-secondary)]">
                {split.primaryItems.map((i) => i.need).join(', ')}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--gb-surface)] p-2.5 border border-[var(--gb-border)]">
              <p className="font-bold text-[var(--gb-text)]">
                {split.secondaryLabel} ({split.secondaryItems.length}{' '}
                {split.secondaryItems.length === 1 ? 'item' : 'items'})
              </p>
              <p className="mt-0.5 text-[var(--gb-text-secondary)]">
                {split.secondaryItems.map((i) => i.need).join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onApplyTwoStoreSplit}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-savings)] px-4 text-xs sm:text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-savings-hover)] transition-colors motion-reduce:transition-none cursor-pointer"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Load split basket into My Order</span>
          </button>
        </div>
      )}

      {/* Honesty Footnote: validity dates + Report wrong price link */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--gb-border)] pt-3 text-xs text-[var(--gb-text-muted)]">
        <p className="min-w-0 flex-1">
          {formatSpecialsValidityFootnote(catalogueMeta)}
        </p>
        <button
          type="button"
          onClick={() => handleReportStore()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:underline cursor-pointer"
        >
          <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Report wrong price</span>
        </button>
      </footer>
    </section>
  );
}
