import {BadgeCheck} from 'lucide-react';
import {useRealDeals} from '../../hooks/useRealDeals';
import {formatZar, getShopInfo} from '../../lib/format';
import {describeVerdictShort} from '../../lib/priceHistory';
import type {CatalogueMeta, IndexedProduct} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

interface VerifiedDealsShelfProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  onOpenProduct: (id: string) => void;
}

/** Specials proven cheap against real tracked prices, not just "on special". */
export function VerifiedDealsShelf({catalogue, catalogueMeta, onOpenProduct}: VerifiedDealsShelfProps) {
  const deals = useRealDeals(catalogue, catalogueMeta);
  if (deals.length < 3) return null;

  return (
    <section data-testid="verified-deals-shelf" className="space-y-2" aria-labelledby="verified-deals-title">
      <div className="px-1">
        <h2
          id="verified-deals-title"
          className="gb-fluid-section md:text-base font-semibold text-[var(--gb-text)] inline-flex items-center gap-1.5"
        >
          <BadgeCheck className="h-4 w-4 text-[var(--gb-savings)]" aria-hidden="true" />
          Verified deals
        </h2>
        <p className="text-xs text-[var(--gb-text-muted)]">
          Checked against real prices we&apos;ve tracked, not just the flyer.
        </p>
      </div>
      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-none px-1 pb-2">
        {deals.map(({product, insight, saving}) => (
          <button
            key={product.id}
            type="button"
            onClick={() => onOpenProduct(product.id)}
            className="flex w-[44%] md:w-[132px] shrink-0 snap-start flex-col rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-2.5 md:p-2 text-left transition-transform duration-150 motion-reduce:transition-none active:scale-[0.98]"
          >
            <ItemTile
              id={product.id}
              eans={product.eans}
              name={product.name}
              category={product.category}
              store={product.store}
              image={product.image}
              imageWeb={product.image_web}
              imageUrl={product.image_url}
              size="card"
              className="max-h-[140px] md:max-h-none mx-auto"
            />
            <p className="mt-2 line-clamp-2 min-h-[2rem] text-xs font-medium leading-snug text-[var(--gb-text)]">
              {product.name}
            </p>
            <p className="gb-price mt-1 gb-fluid-price md:text-sm font-medium text-[var(--gb-text)] tabular-nums">
              {formatZar(product.price)}
            </p>
            <p className="truncate text-xs text-[var(--gb-text-muted)]">{getShopInfo(product.store).label}</p>
            <p className="mt-0.5 text-xs font-semibold text-[var(--gb-savings)] tabular-nums">
              {describeVerdictShort(insight)}
              {saving >= 1 ? ` · save ${formatZar(saving)}` : ''}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}
