import {formatZar} from '../../lib/format';
import {getSingleUnitPrice} from '../../lib/matcher';
import {describeVerdict, type PriceInsight} from '../../lib/priceHistory';
import type {IndexedProduct, LoyaltyCardKey} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-ZA', {day: 'numeric', month: 'short', timeZone: 'UTC'});
}

/** Real tracked price changes only. Renders nothing when we have no record for the product. */
export function ProductPriceHistoryCard({insight}: {insight: PriceInsight | null}) {
  if (!insight || insight.points.length < 2) return null;
  const pts = insight.points;
  const verdictText = describeVerdict(insight);
  const w = 240;
  const h = 56;
  const padX = 8;
  const padY = 8;
  const t0 = Date.parse(`${pts[0].date}T00:00:00Z`);
  const t1 = Math.max(Date.parse(`${pts[pts.length - 1].date}T00:00:00Z`), t0 + 86_400_000);
  const min = Math.min(...pts.map((p) => p.price));
  const max = Math.max(...pts.map((p) => p.price));
  const span = Math.max(0.01, max - min);
  const x = (iso: string) =>
    padX + ((Date.parse(`${iso}T00:00:00Z`) - t0) / (t1 - t0)) * (w - padX * 2);
  const y = (price: number) => h - padY - ((price - min) / span) * (h - padY * 2);

  // Step chart: a price holds until the next recorded change.
  let d = `M${x(pts[0].date).toFixed(1)} ${y(pts[0].price).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` H${x(pts[i].date).toFixed(1)} V${y(pts[i].price).toFixed(1)}`;
  }
  const lastPt = pts[pts.length - 1];

  return (
    <div className="mt-4 rounded-xl bg-[var(--gb-surface-alt)] p-3.5" data-testid="product-price-history">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--gb-text)]">
          {verdictText || 'Price history'}
        </span>
        <span className="text-[var(--gb-text-secondary)] tabular-nums">
          Low {formatZar(insight.lowest)} · High {formatZar(insight.highest)}
        </span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="h-14 w-full max-w-[260px]"
          role="img"
          aria-label={`Tracked price changes since ${formatDay(pts[0].date)}`}
        >
          <path
            d={d}
            fill="none"
            stroke={insight.verdict === 'lowest' || insight.verdict === 'good' ? 'var(--gb-savings)' : 'var(--gb-brand)'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={x(lastPt.date)} cy={y(lastPt.price)} r="4" fill="var(--gb-savings)" />
        </svg>
        <div className="text-right text-xs text-[var(--gb-text-secondary)] shrink-0 tabular-nums">
          <div>Tracked since {formatDay(pts[0].date)}</div>
          <div className="font-semibold text-[var(--gb-text)]">
            Usually {formatZar(insight.typical)}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-[var(--gb-text-muted)]">
        Based on {insight.observations} recorded prices over {insight.trackedDays} days. We only show
        prices we have actually seen.
      </p>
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
