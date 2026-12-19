import {Scale, Store, Truck} from 'lucide-react';
import {formatZar, getShopInfo} from '../../lib/format';
import type {HamperCostAnalysis} from '../../lib/stokvel';
import type {Stokvel} from '../../types/grocery';

export interface HamperCostProps {
  stokvel: Stokvel;
  cost: HamperCostAnalysis;
}

export function HamperCost({stokvel, cost}: HamperCostProps) {
  if (!cost.cheapestSingleStore) {
    return (
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 text-center text-sm text-[var(--gb-text-muted)]">
        Add items in the Hamper tab to compare bulk-aware prices across all 8 South African stores.
      </div>
    );
  }

  const bestSingle = cost.cheapestSingleStore;
  const activeTotal = cost.splitWinsAfterTravel
    ? cost.splitTrueTotal
    : bestSingle.total;

  return (
    <div className="space-y-4">
      {/* Winner callout */}
      <div
        data-testid="stokvel-cost-summary"
        className="rounded-2xl border border-[var(--gb-brand)]/35 bg-[var(--gb-brand-soft)]/45 p-4 space-y-2"
      >
        <p className="text-sm font-bold text-[var(--gb-text)]">{cost.summarySentence}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
          <div className="rounded-xl bg-[var(--gb-surface)] px-3 py-2 border border-[var(--gb-border)]">
            <p className="text-xs text-[var(--gb-text-muted)]">
              Total ({cost.hamperCount} {cost.hamperCount === 1 ? 'hamper' : 'hampers'})
            </p>
            <p className="text-base font-extrabold text-[var(--gb-text)] tabular-nums">
              {formatZar(activeTotal)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--gb-surface)] px-3 py-2 border border-[var(--gb-border)]">
            <p className="text-xs text-[var(--gb-text-muted)]">Cost per member</p>
            <p className="text-base font-extrabold text-[var(--gb-brand)] tabular-nums">
              {formatZar(cost.splitPerMemberShares[0] ?? 0)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--gb-surface)] px-3 py-2 border border-[var(--gb-border)] col-span-2 sm:col-span-1">
            <p className="text-xs text-[var(--gb-text-muted)]">Split vs 1-stop</p>
            <p className="text-xs font-bold text-[var(--gb-text)] mt-0.5 flex items-center gap-1">
              <Truck className="h-3.5 w-3.5 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
              <span>
                {cost.splitSecondStoreLabel
                  ? cost.splitWinsAfterTravel
                    ? `Split wins after ${formatZar(cost.splitExtraTripCost)} trip`
                    : `1-stop wins (+${formatZar(cost.splitExtraTripCost)} trip)`
                  : '1-stop best'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Exact-cent member share breakdown */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2.5 shadow-[var(--gb-shadow-card)]">
        <h3 className="text-sm font-bold text-[var(--gb-text)]">
          Exact-cent split per member (reconciles to {formatZar(activeTotal)})
        </h3>
        <div className="flex flex-wrap gap-2">
          {stokvel.members.map((member, idx) => (
            <span
              key={member.id}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--gb-text)] tabular-nums"
            >
              <span>{member.firstName}:</span>
              <strong>{formatZar(cost.splitPerMemberShares[idx] ?? 0)}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* All-store ranking */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3 shadow-[var(--gb-shadow-card)]">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--gb-text)]">Store ranking (all matched items)</h3>
        </div>
        <div className="space-y-2">
          {cost.storeTotals.map((st, idx) => (
            <div
              key={st.store}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                idx === 0
                  ? 'border-[var(--gb-brand)]/40 bg-[var(--gb-brand-soft)]/35'
                  : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-[var(--gb-text)]">
                  {idx + 1}. {st.label}
                </p>
                <p className="text-xs text-[var(--gb-text-muted)]">
                  {st.matchedCount}/{st.totalLines} lines matched
                  {st.missingQueries.length > 0 ? ` · Missing: ${st.missingQueries.slice(0, 2).join(', ')}` : ''}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-sm font-extrabold text-[var(--gb-text)]">{formatZar(st.total)}</p>
                <p className="text-xs text-[var(--gb-text-muted)]">
                  {formatZar(st.perMemberEstimate)}/member
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bulk unit pricing highlights */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2.5 shadow-[var(--gb-shadow-card)]">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--gb-text)]">
            Bulk-aware unit picks (per 100g / 100ml)
          </h3>
        </div>
        <ul className="divide-y divide-[var(--gb-border)]">
          {cost.lineMatches.map((lm) => (
            <li key={lm.line.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--gb-text)]">
                  {lm.totalQty}x {lm.line.query}
                </p>
                {lm.cheapestProduct ? (
                  <p className="text-[var(--gb-text-muted)] truncate">
                    Best unit value: {lm.cheapestProduct.name} ({getShopInfo(lm.cheapestProduct.store).label})
                    {lm.cheapestProduct.unitPrice?.display ? ` · ${lm.cheapestProduct.unitPrice.display}` : ''}
                  </p>
                ) : (
                  <p className="text-amber-700 dark:text-amber-400">No live match found yet</p>
                )}
              </div>
              {lm.cheapestProduct && (
                <span className="font-bold text-[var(--gb-text)] tabular-nums">
                  {formatZar(lm.cheapestLineCost)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
