import {AlertTriangle, Car, Check, RotateCcw, Truck} from 'lucide-react';
import {useState} from 'react';
import {SHOPS} from '../../data/categories';
import {
  getTodayIsoDate,
  isDeliveryRuleStale,
  readDeliveryRules,
  readFuelPreferences,
  resetDeliveryRules,
  writeDeliveryRules,
  writeFuelPreferences,
  type FuelPreferences,
  type StoreDeliveryRule,
} from '../../lib/deliveryRules';
import type {ShopKey} from '../../types/grocery';

export function DeliveryFuelSettings() {
  const [rules, setRules] = useState<Record<ShopKey, StoreDeliveryRule>>(() =>
    readDeliveryRules()
  );
  const [fuel, setFuel] = useState<FuelPreferences>(() => readFuelPreferences());
  const [savedNote, setSavedNote] = useState('');

  const staleCount = SHOPS.filter((s) => isDeliveryRuleStale(rules[s.key])).length;

  const updateFuel = (field: keyof FuelPreferences, raw: string) => {
    const val = Math.max(0, Number(raw) || 0);
    const next = writeFuelPreferences({...fuel, [field]: val});
    setFuel(next);
    setSavedNote('Saved');
  };

  const updateRule = (
    store: ShopKey,
    patch: Partial<StoreDeliveryRule>
  ) => {
    const nextMap = writeDeliveryRules({
      ...rules,
      [store]: {
        ...rules[store],
        ...patch,
      },
    });
    setRules(nextMap);
    setSavedNote('Saved');
  };

  const handleMarkVerifiedToday = (store: ShopKey) => {
    updateRule(store, {lastVerified: getTodayIsoDate()});
  };

  const handleReset = () => {
    const reset = resetDeliveryRules();
    setRules(reset);
    setSavedNote('Defaults restored');
  };

  return (
    <details className="rounded-2xl bg-zinc-100/90 dark:bg-zinc-800/70 p-3.5 group">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
        <span className="inline-flex items-center gap-2">
          <Truck className="h-4 w-4 text-orange-700 dark:text-orange-300 shrink-0" aria-hidden="true" />
          <span>Delivery fees &amp; fuel rate (editable)</span>
        </span>
        {staleCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            <span>{staleCount} stale</span>
          </span>
        )}
      </summary>

      <div className="mt-3 space-y-4 border-t border-zinc-200/70 dark:border-zinc-700/50 pt-3">
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Store delivery fees and thresholds change regularly. Adjust any store below for your area.
        </p>

        {/* Fuel settings */}
        <div className="rounded-xl bg-white dark:bg-zinc-900 p-3 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            <Car className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
            <span>In-person trip fuel rate</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>L / 100 km</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={40}
                step={0.5}
                value={fuel.consumptionLPer100km}
                onChange={(e) => updateFuel('consumptionLPer100km', e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Fuel price (R/L)</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.5}
                value={fuel.pricePerLitre}
                onChange={(e) => updateFuel('pricePerLitre', e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* Per-store delivery rules */}
        <div className="space-y-2">
          {SHOPS.map((shop) => {
            const rule = rules[shop.key];
            const stale = isDeliveryRuleStale(rule);
            return (
              <div
                key={shop.key}
                className="rounded-xl bg-white dark:bg-zinc-900 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {shop.label} · {rule.serviceName}
                  </span>
                  {stale ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>Fees may have changed</span>
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Verified {rule.lastVerified}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>Fee (R)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1000}
                      value={rule.fee}
                      aria-label={`${shop.label} delivery fee in Rand`}
                      onChange={(e) =>
                        updateRule(shop.key, {fee: Math.max(0, Number(e.target.value) || 0)})
                      }
                      className="min-h-[44px] w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>Free from (R)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={10000}
                      placeholder="None"
                      value={rule.freeThreshold ?? ''}
                      aria-label={`${shop.label} free delivery threshold in Rand`}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateRule(shop.key, {
                          freeThreshold: val > 0 ? val : null,
                        });
                      }}
                      className="min-h-[44px] w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>Min order (R)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={5000}
                      value={rule.minOrder}
                      aria-label={`${shop.label} minimum order in Rand`}
                      onChange={(e) =>
                        updateRule(shop.key, {minOrder: Math.max(0, Number(e.target.value) || 0)})
                      }
                      className="min-h-[44px] w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <input
                    type="date"
                    value={rule.lastVerified}
                    aria-label={`${shop.label} fee last verified date`}
                    onChange={(e) => updateRule(shop.key, {lastVerified: e.target.value})}
                    className="min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-xs text-zinc-800 dark:text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={() => handleMarkVerifiedToday(shop.key)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>Mark verified today</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset fee defaults</span>
          </button>
          {savedNote && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {savedNote}
            </span>
          )}
        </div>
      </div>
    </details>
  );
}
