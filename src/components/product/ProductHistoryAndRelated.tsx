import {formatZar} from '../../lib/format';
import type {ProductPriceHistorySummary} from '../../lib/insights';
import {getSingleUnitPrice} from '../../lib/matcher';
import type {IndexedProduct, LoyaltyCardKey} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

export function ProductPriceHistoryCard({
  history,
}: {
  history: ProductPriceHistorySummary | null;
}) {
  if (!history || history.points.length < 2) return null;
  const pts = history.points;
  const w = 220;
  const h = 44;
  const min = Math.min(...pts.map((p) => p.price)) * 0.96;
  const max = Math.max(...pts.map((p) => p.price)) * 1.03;
  const span = Math.max(1, max - min);
  const coords = pts.map((p, idx) => {
    const x = Math.round((idx / (pts.length - 1)) * (w - 16) + 8);
    const y = Math.round(h - 8 - ((p.price - min) / span) * (h - 16));
    return {x, y, label: p.label, price: p.price};
  });
  const pathD = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x} ${c.y}`).join(' ');

  return (
    <div className="mt-4 rounded-xl bg-[var(--gb-surface-alt)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--gb-text)]">{history.verdictLabel}</span>
        <span className="text-[var(--gb-text-secondary)] tabular-nums">
          Avg {formatZar(history.avgPrice)} · Low {formatZar(history.minPrice)}
        </span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="h-11 w-full max-w-[240px]"
          role="img"
          aria-label="6-week price history trend"
        >
          <path
            d={pathD}
            fill="none"
            stroke={history.verdict === 'real_special' ? 'var(--gb-savings)' : 'var(--gb-brand)'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {coords.map((pt, i) => (
            <circle
              key={pt.label + i}
              cx={pt.x}
              cy={pt.y}
              r={i === coords.length - 1 ? 4 : 2.5}
              fill={i === coords.length - 1 ? 'var(--gb-savings)' : 'var(--gb-text-muted)'}
            />
          ))}
        </svg>
        <div className="text-right text-xs text-[var(--gb-text-secondary)] shrink-0 tabular-nums">
          <div>6-week trend</div>
          <div className="font-semibold text-[var(--gb-text)]">
            Peak {formatZar(history.maxPrice)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductRelatedGrid({
  related,
  ownedCards,
  onSelectProduct,
}: {
  related: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  onSelectProduct: (id: string) => void;
}) {
  if (related.length === 0) return null;
  return (
    <div className="mt-6 pt-2">
      <h3 className="text-sm font-bold text-[var(--gb-text)]">
        Similar specials across stores
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {related.map((rel) => (
          <button
            key={rel.id}
            type="button"
            onClick={() => onSelectProduct(rel.id)}
            className="flex items-center justify-between gap-2.5 rounded-xl bg-[var(--gb-surface-alt)] p-2.5 text-left hover:opacity-90 min-h-[56px] transition-opacity cursor-pointer"
          >
            <ItemTile
              id={rel.id}
              eans={rel.eans}
              name={rel.name}
              category={rel.category}
              store={rel.store}
              image={rel.image}
              imageWeb={rel.image_web}
              imageUrl={rel.image_url}
              fallbackImage={rel.fallbackImage}
              size="xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--gb-text)]">{rel.name}</p>
              <div className="mt-1 flex items-center gap-2 min-w-0">
                <ShopLogo store={rel.store} size="sm" />
                <span className="text-xs text-[var(--gb-text-muted)] truncate">{rel.aisle}</span>
              </div>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <span className="text-xs font-bold text-[var(--gb-text)]">
                {formatZar(getSingleUnitPrice(rel, ownedCards))}
              </span>
              {rel.multiBuy && (
                <p className="text-xs font-medium text-[var(--gb-savings)]">
                  {rel.multiBuy.qty} for {formatZar(rel.multiBuy.bundlePrice)}
                </p>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
