import {BadgeCheck} from 'lucide-react';
import {useRealDeals} from '../../hooks/useRealDeals';
import {formatZar, formatZarWhole, getShopInfo} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import {getSingleUnitPrice} from '../../lib/matcher';
import {describeVerdictShort} from '../../lib/priceHistory';
import type {CatalogueMeta, IndexedProduct, LanguageCode} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

interface VerifiedDealsShelfProps {
  language: LanguageCode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  enablePriceHistory?: boolean;
  onOpenProduct: (id: string) => void;
}

export function VerifiedDealsShelf({
  language,
  catalogue,
  catalogueMeta,
  enablePriceHistory = false,
  onOpenProduct,
}: VerifiedDealsShelfProps) {
  const deals = useRealDeals(catalogue, catalogueMeta, enablePriceHistory);

  if (deals.length < 3) return null;

  return (
    <section
      data-testid="verified-deals-shelf"
      className="space-y-2"
    >
      <div className="px-1 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <BadgeCheck
            className="h-4 w-4 shrink-0 text-[var(--gb-savings)]"
            aria-hidden="true"
          />
          <h2 className="gb-fluid-section md:text-base font-semibold text-[var(--gb-text)]">
            {t(language, 'verified_deals_title')}
          </h2>
        </div>
        <p className="text-xs text-[var(--gb-text-muted)]">
          {t(language, 'verified_deals_subtitle')}
        </p>
      </div>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-none px-1 pb-2">
        {deals.map(({product, insight, saving}) => {
          const shopLabel = getShopInfo(product.store).label;
          const verdictText = describeVerdictShort(insight, language);
          const imageWeb = product.image_web || product.image_url || product.image;
          const showSave = saving >= 1;
          const saveText = showSave
            ? tFormat(language, 'price_save_amount', {amount: formatZarWhole(saving)})
            : null;
          const metaLine = [verdictText, saveText].filter(Boolean).join(' · ');

          return (
            <button
              key={`verified-${product.id}`}
              type="button"
              data-testid="verified-deal-card"
              onClick={() => onOpenProduct(product.id)}
              className="flex w-[44%] md:w-[140px] shrink-0 snap-start flex-col rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-2.5 md:p-2 text-left transition-transform duration-150 motion-reduce:transition-none active:scale-[0.98]"
            >
              <ItemTile
                name={product.name}
                category={product.category}
                store={product.store}
                imageWeb={imageWeb}
                size="card"
                className="max-h-[140px] md:max-h-none mx-auto"
              />
              <p className="mt-2 line-clamp-2 min-h-[2rem] text-xs font-medium leading-snug text-[var(--gb-text)]">
                {product.name}
              </p>
              <p className="gb-price mt-1 gb-fluid-price md:text-sm font-medium text-[var(--gb-text)] tabular-nums">
                {formatZar(getSingleUnitPrice(product))}
              </p>
              <p className="truncate text-xs text-[var(--gb-text-muted)]">
                {shopLabel}
              </p>
              {metaLine && (
                <p className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-[var(--gb-savings)] tabular-nums">
                  {metaLine}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
