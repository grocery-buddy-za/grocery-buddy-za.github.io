import {memo} from 'react';
import {Check, Plus, Share2} from 'lucide-react';
import {trackEvent} from '../../lib/analytics';
import {formatShortDate, formatZar, getShopInfo, getStoreLoyaltyProgram} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import {getSingleUnitPrice, parseSize} from '../../lib/matcher';
import {formatMultiBuyLabel} from '../../lib/promoNormalizer';
import {buildShareFooterLine, SHARED_LIST_TRACKED_URL} from '../../lib/shareLinks';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';
import {usePriceInsight} from '../../hooks/usePriceInsight';
import {describeVerdict} from '../../lib/priceHistory';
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
  onToggleCard?: (card: LoyaltyCardKey) => void;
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
  shopMetaForItem,
  ownedCards,
  unitPricesEnabled,
  language = 'en',
  otherOffers = [],
  onShare,
  onOpenProduct,
  onToggleOrder,
  onToggleCard,
}: SpecialsProductCardProps) {
  const inOrder = qty > 0;
  const shopInfo = getShopInfo(item.store);
  const shopLabel = shopInfo.label;
  const insight = usePriceInsight(item);
  const priceNote: {text: string; tone: 'good' | 'warn'} | null =
    insight && (insight.verdict === 'lowest' || insight.verdict === 'good')
      ? {text: describeVerdict(insight) || '', tone: 'good'}
      : insight && insight.verdict === 'high'
        ? {text: describeVerdict(insight) || '', tone: 'warn'}
        : null;
  const cheapestPrice = getSingleUnitPrice(item, ownedCards);
  const sizeLabel = getReadableSizeLabel(item);
  const loyaltyProgram = item.card ? getStoreLoyaltyProgram(item.store) : null;

  const hasCardSpecial =
    Boolean(item.card) &&
    item.cardPrice > 0 &&
    item.cardPrice < item.price;

  const rawWasPrice =
    typeof item.wasPrice === 'number' &&
    Number.isFinite(item.wasPrice) &&
    item.wasPrice > cheapestPrice
      ? item.wasPrice
      : undefined;

  const comboRegularPrice =
    typeof item.combo?.regularPrice === 'number' &&
    Number.isFinite(item.combo.regularPrice) &&
    item.combo.regularPrice > cheapestPrice
      ? item.combo.regularPrice
      : undefined;

  const regularPrice =
    rawWasPrice ??
    comboRegularPrice ??
    (hasCardSpecial && item.price > cheapestPrice ? item.price : undefined);

  const promoSaving =
    regularPrice !== undefined
      ? regularPrice - cheapestPrice
      : item.combo?.saving > 0
        ? item.combo.saving
        : 0;

  const multiBuyText = item.multiBuy
    ? formatMultiBuyLabel(item.multiBuy, item.card, item.store)
    : '';

  const promoNoteText =
    multiBuyText ||
    item.combo?.detailText?.trim() ||
    item.combo?.badgeText?.trim() ||
    '';

  const isOnSpecial = Boolean(
    hasCardSpecial ||
      regularPrice !== undefined ||
      promoSaving > 0 ||
      item.multiBuy ||
      item.combo?.isCombo ||
      promoNoteText
  );

  const validUntilDate = item.validUntil || shopMetaForItem?.validUntil || '';
  const validUntilFormatted = validUntilDate
    ? formatShortDate(validUntilDate)
    : '';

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
    trackEvent('item_shared');
    if (onShare) {
      onShare(item);
      return;
    }
    const shareText = `${item.name} — ${formatZar(cheapestPrice)} (${shopLabel})\n${buildShareFooterLine('list')}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      void navigator.share({title: item.name, text: shareText, url: SHARED_LIST_TRACKED_URL}).catch(() => {});
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareText).catch(() => {});
    }
  };

  return (
    <article
      className={`[content-visibility:auto] [contain-intrinsic-size:auto_380px] flex h-full flex-col justify-between overflow-hidden rounded-2xl p-3 sm:p-4 transition-colors duration-150 motion-reduce:transition-none ${
        inOrder
          ? 'bg-[var(--gb-savings-bg)] shadow-sm'
          : 'bg-[var(--gb-surface)] shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenProduct(item.id)}
        className="flex flex-1 flex-col w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
      >
        {/* Photo on top so the product name gets the full card width */}
        <div className="w-full overflow-hidden rounded-xl">
          <ItemTile
            id={item.id}
            eans={item.eans}
            name={item.name}
            category={item.category}
            store={item.store}
            image={item.image}
            imageWeb={item.image_web}
            imageUrl={item.image_url}
            size="card"
            priority={itemIdx < 8}
            className="max-h-36 mx-auto"
          />
        </div>

        {/* Full untruncated product name + size + unit price */}
        <div className="mt-3 w-full">
          <h3 className="text-sm sm:text-[15px] font-medium leading-snug text-[var(--gb-text)] break-words">
            {item.name}
          </h3>
          {(sizeLabel || (unitPricesEnabled && item.unitDisplay)) && (
            <p className="mt-1 text-xs text-[var(--gb-text-muted)] tabular-nums">
              {[sizeLabel, unitPricesEnabled ? item.unitDisplay : '']
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        {/* Shop label, special status, regular price, main price, savings & promo details */}
        <div className="mt-3 w-full space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
            <p className="text-xs font-medium text-[var(--gb-text-muted)]">
              {hasMultipleShops
                ? tFormat(language, 'card_cheapest_at', {store: shopLabel})
                : shopLabel}
            </p>
            {isOnSpecial && (
              <span className="text-xs font-semibold text-[var(--gb-savings)]">
                {loyaltyProgram ? loyaltyProgram.name : 'Special'}
              </span>
            )}
          </div>
          {shopInfo.onlineOnly && (
            <p className="text-xs font-medium text-[var(--gb-text-muted)]">
              Online only · excludes delivery
            </p>
          )}

          {regularPrice !== undefined && (
            <p className="text-xs text-[var(--gb-text-muted)] line-through tabular-nums">
              {tFormat(language, 'card_was_price', {
                price: formatZar(regularPrice),
              })}
            </p>
          )}

          <p className="gb-price text-[26px] leading-tight font-medium tracking-tight text-[var(--gb-text)] tabular-nums">
            {formatZar(cheapestPrice)}
          </p>

          {priceNote && (
            <p
              data-testid="card-price-history-note"
              className={`text-xs font-semibold ${
                priceNote.tone === 'good' ? 'text-[var(--gb-savings)]' : 'text-[var(--gb-warning)]'
              }`}
            >
              {priceNote.text}
            </p>
          )}

          {promoSaving > 0 && (
            <p className="text-xs font-medium text-[var(--gb-savings)] tabular-nums">
              {tFormat(language, 'card_save_amount', {
                amount: formatZar(promoSaving),
              })}
            </p>
          )}

          {promoNoteText && (
            <p className="text-xs leading-snug text-[var(--gb-text-secondary)] break-words">
              {promoNoteText}
            </p>
          )}

          {hasCardSpecial && (
            <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
              Shelf price {formatZar(getSingleUnitPrice(item, []))}
            </p>
          )}

          {hasMultipleShops && savingVsDearest > 0 && (
            <p className="text-xs font-medium text-[var(--gb-savings)] tabular-nums">
              {tFormat(language, 'card_save_vs_dearest', {
                amount: formatZar(savingVsDearest),
              })}
            </p>
          )}

          {hasMultipleShops && alsoText && (
            <p className="text-xs text-[var(--gb-text-muted)] tabular-nums break-words">
              {tFormat(language, 'card_also_at', {stores: alsoText})}
            </p>
          )}

          {validUntilFormatted && (
            <p className="pt-0.5 text-xs text-[var(--gb-text-muted)]">
              Until {validUntilFormatted}
            </p>
          )}
        </div>
      </button>

      {/* Add to list and Share as full-width buttons so labels never truncate */}
      <div className="mt-auto pt-4 flex flex-col gap-2">
        {item.card &&
          item.card !== 'vitality' &&
          !ownedCards.includes(item.card) &&
          (hasCardSpecial || Boolean(item.multiBuy && item.multiBuy.qty > 1)) &&
          onToggleCard && (
            <button
              type="button"
              data-testid="specials-have-card-btn"
              onClick={() => onToggleCard(item.card!)}
              className="inline-flex min-h-[36px] w-full items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--gb-info-on-soft)] hover:border-[var(--gb-info)]/50 transition-colors cursor-pointer"
            >
              {t(language, 'compare_have_card')}
            </button>
          )}
        <button
          type="button"
          onClick={() => onToggleOrder(item.id)}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer ${
            inOrder
              ? 'bg-[var(--gb-savings)] text-[var(--gb-on-brand)] hover:opacity-95'
              : 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]'
          }`}
        >
          {inOrder ? (
            <>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tFormat(language, 'card_added_qty', {qty})}</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'card_add_to_list')}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--gb-text)] transition-opacity duration-150 motion-reduce:transition-none hover:opacity-85 cursor-pointer"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t(language, 'card_share')}</span>
        </button>
      </div>
    </article>
  );
});
