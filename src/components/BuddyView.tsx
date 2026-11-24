import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  ListChecks,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {QUICK_PRESETS} from '../data/categories';
import {formatZar, getShopFreshness, getShopInfo} from '../lib/format';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  ListNeed,
  ShopComparisonRow,
  ShopMode,
} from '../types/grocery';
import {ItemTile} from './ItemTile';
import {ShopLogo} from './ShopLogo';

interface BuddyViewProps {
  budget: number;
  onBudgetChange: (next: number) => void;
  spent: number;
  needs: ListNeed[];
  mode: ShopMode;
  onSelectMode: (mode: ShopMode) => void;
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  byId: Map<string, IndexedProduct>;
  orderCount: number;
  catalogueMeta: CatalogueMeta | null;
  onSearchList: (rawText: string, append: boolean) => {
    matched: number;
    missed: string[];
  };
  onSmartFill: () => {total: number; dropped: number};
  onClearList: () => void;
  onNavigate: (view: AppView) => void;
  onOpenProduct: (id: string) => void;
  onNotify: (msg: string) => void;
}

const BUDGET_PRESETS = [500, 1000, 1500, 2000];

export function BuddyView({
  budget,
  onBudgetChange,
  spent,
  needs,
  mode,
  onSelectMode,
  comparison,
  byId,
  orderCount,
  catalogueMeta,
  onSearchList,
  onSmartFill,
  onClearList,
  onNavigate,
  onOpenProduct,
  onNotify,
}: BuddyViewProps) {
  const [inputText, setInputText] = useState('');
  const [lastSummary, setLastSummary] = useState<{
    matched: number;
    missed: string[];
    note?: string;
  } | null>(null);
  const [pendingReplaceText, setPendingReplaceText] = useState<string | null>(
    null
  );

  const remaining = budget - spent;
  const pct =
    budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const overBudget = remaining < 0;

  const bestSingleShop = useMemo(() => {
    return comparison.rows.find((r) => r.missing.length === 0) || null;
  }, [comparison.rows]);

  const handleRunSearch = (append = false, overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    if (!raw) {
      onNotify('Type a few items separated by commas first.');
      return;
    }
    if (needs.length > 0 && overrideText === undefined && !pendingReplaceText) {
      setPendingReplaceText(raw);
      return;
    }
    const result = onSearchList(raw, append);
    setPendingReplaceText(null);
    setInputText('');
    setLastSummary({
      matched: result.matched,
      missed: result.missed,
    });
  };

  const handlePreset = (text: string) => {
    setInputText(text);
    setPendingReplaceText(null);
  };

  const handleSmartFillClick = () => {
    if (!needs.length) {
      onNotify('Build a shopping list first.');
      return;
    }
    if (budget <= 0) {
      onNotify('Set a budget above R0 first.');
      return;
    }
    const res = onSmartFill();
    const left = budget - res.total;
    setLastSummary({
      matched: needs.length - res.dropped,
      missed: [],
      note:
        left >= 0
          ? `Smart fill fit ${needs.length - res.dropped} items within budget (${formatZar(left)} left).`
          : `Lowest available prices total ${formatZar(res.total)}.`,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Budget + List Composer */}
      <div className="space-y-6 lg:col-span-5">
        {/* Budget Card */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <Wallet
                  className="h-4 w-4 text-orange-600 dark:text-orange-400"
                  aria-hidden="true"
                />
                <span>Grocery budget</span>
              </div>
              <div className="mt-2 flex items-baseline gap-1 font-mono text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
                <span className="text-orange-600 dark:text-orange-400">R</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  aria-label="Grocery budget in Rand"
                  value={budget || ''}
                  onChange={(e) =>
                    onBudgetChange(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-36 bg-transparent font-mono text-3xl font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-0 border-b border-transparent focus:border-orange-500 tabular-nums"
                />
              </div>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Order total
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {formatZar(spent)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {BUDGET_PRESETS.map((preset) => {
              const active = budget === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onBudgetChange(preset)}
                  className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  R{preset.toLocaleString('en-ZA')}
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-medium tabular-nums">
              <span className="text-zinc-600 dark:text-zinc-400">
                {pct}% allocated
              </span>
              <span
                className={
                  overBudget
                    ? 'font-semibold text-red-600 dark:text-red-400'
                    : 'font-semibold text-emerald-700 dark:text-emerald-400'
                }
              >
                {overBudget
                  ? `${formatZar(Math.abs(remaining))} over budget`
                  : `${formatZar(remaining)} remaining`}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  overBudget
                    ? 'bg-red-500'
                    : 'bg-emerald-600 dark:bg-emerald-500'
                }`}
                style={{width: `${pct}%`}}
              />
            </div>
          </div>
        </section>

        {/* List Composer */}
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <ListChecks
                className="h-5 w-5 text-orange-600 dark:text-orange-400"
                aria-hidden="true"
              />
              <span>Build your grocery list</span>
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Enter items separated by commas, or tap a quick South African starter
            list.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePreset(p.text)}
                className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-orange-400 dark:hover:border-orange-500 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleRunSearch(false);
              }
            }}
            rows={3}
            placeholder="e.g. maize meal 5kg, milk 2L, cooking oil 2L, chicken portions, bread"
            aria-label="Grocery list items"
            className="mt-4 w-full resize-none rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
          />

          {pendingReplaceText && (
            <div className="mt-3 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50 dark:bg-orange-950/40 p-3 text-xs">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                You already have {needs.length} items in your list.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleRunSearch(true, pendingReplaceText)}
                  className="min-h-[44px] rounded-lg bg-orange-600 px-3 py-2 font-semibold text-white hover:bg-orange-700"
                >
                  Add to current list
                </button>
                <button
                  type="button"
                  onClick={() => handleRunSearch(false, pendingReplaceText)}
                  className="min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Start fresh
                </button>
                <button
                  type="button"
                  onClick={() => setPendingReplaceText(null)}
                  className="min-h-[44px] px-3 py-2 font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleRunSearch(false)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-700 active:scale-[0.99]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Find best prices</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSmartFillClick}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                <Sparkles
                  className="h-4 w-4 text-orange-600 dark:text-orange-400"
                  aria-hidden="true"
                />
                <span>Fit my budget</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearList();
                  setLastSummary(null);
                  setPendingReplaceText(null);
                }}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 px-3 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Clear list</span>
              </button>
            </div>
          </div>

          {lastSummary && (
            <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 text-xs text-zinc-700 dark:text-zinc-300">
              {lastSummary.note ? (
                <p className="font-medium">{lastSummary.note}</p>
              ) : (
                <p className="font-medium">
                  Matched {lastSummary.matched} item
                  {lastSummary.matched === 1 ? '' : 's'} across this week&apos;s
                  specials.
                </p>
              )}
              {lastSummary.missed.length > 0 && (
                <p className="mt-1 text-amber-700 dark:text-amber-400">
                  Not on special right now: {lastSummary.missed.join(', ')} (you
                  can still add them manually in My Order).
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Multi-Shop Price Comparison + Matched Items */}
      <div className="space-y-6 lg:col-span-7">
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Store
                  className="h-5 w-5 text-orange-600 dark:text-orange-400"
                  aria-hidden="true"
                />
                <span>Where should you shop?</span>
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Tap an option to populate your order from that strategy.
              </p>
            </div>
            {orderCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('order')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
              >
                <span>Open Order ({orderCount})</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {needs.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                No items compared yet
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Add items on the left (or tap &ldquo;Staples &amp; combos&rdquo;)
                to compare Checkers, Pick n Pay, and Shoprite prices.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {/* Mix & Match Option */}
              <button
                type="button"
                onClick={() => onSelectMode('mix')}
                className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                  mode === 'mix'
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {mode === 'mix' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Mix &amp; Match Across Stores
                    </span>
                    <span className="font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {formatZar(comparison.mixTotal)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Automatically picks the cheapest special for every item
                    across Checkers, Pick n Pay &amp; Shoprite.
                  </p>
                </div>
              </button>

              {/* Single Store Options */}
              {comparison.rows.map((row) => {
                const selected = mode === row.store;
                const isBestSingle =
                  bestSingleShop && bestSingleShop.store === row.store;
                const info = getShopInfo(row.store);
                const fresh = getShopFreshness(catalogueMeta?.shops[row.store]);

                return (
                  <div
                    key={row.store}
                    onClick={() => onSelectMode(row.store)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectMode(row.store);
                      }
                    }}
                    className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {selected ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-zinc-400 dark:text-zinc-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <ShopLogo store={row.store} size="md" />
                          <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                            Only {row.label}
                          </span>
                          {isBestSingle && (
                            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              · Lowest 1-stop total
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatZar(row.total)}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span
                          className={
                            row.missing.length > 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-zinc-600 dark:text-zinc-400'
                          }
                        >
                          {row.missing.length > 0
                            ? `Missing ${row.missing.length}: ${row.missing.join(', ')}`
                            : `Has all ${row.totalNeeds} items on your list`}
                        </span>
                        <span
                          aria-hidden="true"
                          className="text-zinc-300 dark:text-zinc-700"
                        >
                          ·
                        </span>
                        <span className="text-zinc-500 dark:text-zinc-400">
                          {fresh.label}
                        </span>
                      </div>

                      {row.comboWins.length > 0 && (
                        <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Combo savings available on:{' '}
                          {row.comboWins.slice(0, 3).join(', ')}
                        </p>
                      )}

                      <div className="mt-2">
                        <a
                          href={info.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-orange-600 dark:hover:text-orange-400 underline-offset-4 hover:underline"
                        >
                          <span>Visit {row.label} specials</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Matched Items Preview with Illustrated ItemTiles */}
        {needs.length > 0 && (
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Matched specials ({needs.length})
              </h3>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Tap an item for details &amp; alternatives
              </span>
            </div>

            <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
              {needs.map((n) => {
                const chosenId =
                  mode === 'mix'
                    ? Object.values(n.picks)
                        .map((id) => (id ? byId.get(id) : undefined))
                        .filter((p): p is IndexedProduct => Boolean(p))
                        .sort((a, b) => a.price - b.price)[0]?.id
                    : n.picks[mode];
                const item = chosenId ? byId.get(chosenId) : undefined;
                if (!item) {
                  return (
                    <div
                      key={n.id}
                      className="flex items-center justify-between py-3 text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      <span>
                        {n.qty > 1 ? `${n.qty} × ` : ''}
                        {n.need}
                      </span>
                      <span>Not stocked in selected shop</span>
                    </div>
                  );
                }

                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onOpenProduct(item.id)}
                    className="flex min-h-[58px] w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ItemTile
                        name={item.name}
                        category={item.category}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {n.qty > 1 ? `${n.qty} × ` : ''}
                          {item.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <ShopLogo store={item.store} size="sm" />
                          <span>for &ldquo;{n.need}&rdquo;</span>
                          {item.combo.isCombo && item.combo.saving > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                {item.combo.badgeText}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatZar(item.price * n.qty)}
                      </p>
                      {n.qty > 1 && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatZar(item.price)} each
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
