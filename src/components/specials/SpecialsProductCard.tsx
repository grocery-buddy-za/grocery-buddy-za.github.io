import {memo} from 'react';
import {Check, Plus, Share2} from 'lucide-react';
import {formatZar, getShopInfo} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import {getSingleUnitPrice, parseSize} from '../../lib/matcher';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';

export interface SpecialsProductCardOtherOffer {
  store: ShopKey;
  price: number;
}

export interface SpecialsProductCardProps {
  item: IndexedProduct;
  itemIdx: number;
  qty: number;
  watched: boolean;
  shopMetaForItem?: CatalogueMeta['shops'][ShopKey];
  ownedCards: LoyaltyCardKey[];
  unitPricesEnabled: boolean;
  language?: LanguageCode;
  otherOffers?: SpecialsProductCardOtherOffer[];
  onShare?: (item: IndexedProduct) => void;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (item: IndexedProduct) => void;
}

function getReadableSizeLabel(item: IndexedProduct): string {
  const parsed = parseSize(item.name);
  if (!parsed) return '';
  if (parsed.vol) {
    return parsed.base >= 1000
      ? `${Number((parsed.base / 1000).toFixed(2))}L`
      : `${Math.round(parsed.base)}ml`;
  }
  return parsed.base >= 1000
    ? `${Number((parsed.base / 1000).toFixed(2))}kg`
    : `${Math.round(parsed.base)}g`;
}

export const SpecialsProductCard = memo(function SpecialsProductCard({
  item,
  itemIdx,
  qty,
  ownedCards,
  language = 'en',
  otherOffers = [],
  onShare,
  onOpenProduct,
  onToggleOrder,
}: SpecialsProductCardProps) {
  const inOrder = qty > 0;
  const shopLabel = getShopInfo(item.store).label;
  const cheapestPrice = getSingleUnitPrice(item, ownedCards);
  const sizeLabel = getReadableSizeLabel(item);

  const sortedOthers = otherOffers
    .filter((o) => o.store !== item.store && Number.isFinite(o.price) && o.price > 0)
    .sort((a, b) => a.price - b.price);

  const hasMultipleShops = sortedOthers.length > 0;
  const dearestPrice = hasMultipleShops
    ? Math.max(...sortedOthers.map((o) => o.price))
    : cheapestPrice;
  const savingVsDearest = hasMultipleShops ? dearestPrice - cheapestPrice : 0;

  const alsoText = hasMultipleShops
    ? sortedOthers
        .slice(0, 3)
        .map((o) => `${getShopInfo(o.store).label} ${formatZar(o.price)}`)
        .join(' · ')
    : '';

  const handleShare = () => {
    if (onShare) {
      onShare(item);
      return;
    }
    const shareText = `${item.name} — ${formatZar(cheapestPrice)} (${shopLabel})`;
    const shareUrl =
      typeof window !== 'undefined' ? window.location.href : 'https://www.grocerybuddyza.co.za';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      void navigator.share({title: item.name, text: shareText, url: shareUrl}).catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${shareText} ${shareUrl}`).catch(() => {});
    }
  };

  return (
    <article
      className={`[content-visibility:auto] [contain-intrinsic-size:auto_248px] flex flex-col justify-between overflow-hidden rounded-2xl p-3 sm:p-4 transition-colors duration-150 motion-reduce:transition-none ${
        inOrder
          ? 'bg-[var(--gb-savings-bg)] shadow-sm'
          : 'bg-[var(--gb-surface)] shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenProduct(item.id)}
        className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
      >
        {/* 4. Product name and size stay at the top next to the photo */}
        <div className="flex items-start gap-3">
          <ItemTile
            id={item.id}
            eans={item.eans}
            name={item.name}
            category={item.category}
            store={item.store}
            image={item.image}
            imageWeb={item.image_web}
            imageUrl={item.image_url}
            size="md"
            priority={itemIdx < 8}
          />
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-base font-medium leading-snug text-[var(--gb-text)]">
              {item.name}
            </h3>
            {sizeLabel && (
              <p className="mt-1 text-xs text-[var(--gb-text-muted)]">
                {sizeLabel}
              </p>
            )}
          </div>
        </div>

        {/* 1. Small label "Cheapest at <shop>" (or shop only for single-shop), then ~28px medium price */}
        <div className="mt-3">
          <p className="text-xs font-medium text-[var(--gb-text-muted)]">
            {hasMultipleShops
              ? tFormat(language, 'card_cheapest_at', {store: shopLabel})
              : shopLabel}
          </p>
          {typeof item.wasPrice === 'number' &&
            Number.isFinite(item.wasPrice) &&
            item.wasPrice > cheapestPrice && (
              <p className="mt-1 text-xs text-[var(--gb-text-muted)] line-through tabular-nums">
                {tFormat(language, 'card_was_price', {
                  price: formatZar(item.wasPrice),
                })}
              </p>
            )}
          <p className="gb-price mt-1 text-[28px] leading-tight font-medium tracking-tight text-[var(--gb-text)] tabular-nums">
            {formatZar(cheapestPrice)}
          </p>
          {typeof item.wasPrice === 'number' &&
            Number.isFinite(item.wasPrice) &&
            item.wasPrice > cheapestPrice && (
              <p className="mt-1 text-xs font-medium text-[var(--gb-savings)] tabular-nums">
                {tFormat(language, 'card_save_amount', {
                  amount: formatZar(item.wasPrice - cheapestPrice),
                })}
              </p>
            )}

          {/* 2. Saving vs dearest shop only when 2+ shops and gap > 0 */}
          {hasMultipleShops && savingVsDearest > 0 && (
            <p className="mt-1 text-sm font-medium text-[var(--gb-savings)] tabular-nums">
              {tFormat(language, 'card_save_vs_dearest', {
                amount: formatZar(savingVsDearest),
              })}
            </p>
          )}

          {/* 3. Other shops as one small muted line */}
          {hasMultipleShops && alsoText && (
            <p className="mt-1 line-clamp-1 text-xs text-[var(--gb-text-muted)] tabular-nums">
              {tFormat(language, 'card_also_at', {stores: alsoText})}
            </p>
          )}
        </div>
      </button>

      {/* 5. Share and Add to list as two equal buttons at the bottom */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] whitespace-nowrap transition-opacity duration-150 motion-reduce:transition-none hover:opacity-85"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t(language, 'card_share')}</span>
        </button>
        <button
          type="button"
          onClick={() => onToggleOrder(item.id)}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${
            inOrder
              ? 'bg-[var(--gb-savings)] text-[var(--gb-on-brand)] hover:opacity-95'
              : 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]'
          }`}
        >
          {inOrder ? (
            <>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {tFormat(language, 'card_added_qty', {qty})}
              </span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(language, 'card_add_to_list')}</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
});
