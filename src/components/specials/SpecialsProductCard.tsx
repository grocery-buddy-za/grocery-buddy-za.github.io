import {memo} from 'react';
import {Bell, BellRing, Check, ChevronRight, ExternalLink, Plus} from 'lucide-react';
import {formatZar, getShopFreshness, getShopInfo, getStoreLoyaltyProgram} from '../../lib/format';
import {
  formatEffectiveUnitPrice,
  getEffectiveMultiBuyBundlePrice,
  getSingleUnitPrice,
} from '../../lib/matcher';
import {isVatZeroRatedItem} from '../../lib/saShopper';
import type {
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

export interface SpecialsProductCardProps {
  item: IndexedProduct;
  itemIdx: number;
  qty: number;
  watched: boolean;
  shopMetaForItem?: CatalogueMeta['shops'][ShopKey];
  ownedCards: LoyaltyCardKey[];
  unitPricesEnabled: boolean;
  onOpenProduct: (id: string) => void;
  onToggleOrder: (id: string) => void;
  onToggleWatch: (item: IndexedProduct) => void;
}

export const SpecialsProductCard = memo(function SpecialsProductCard({
  item,
  itemIdx,
  qty,
  watched,
  shopMetaForItem,
  ownedCards,
  unitPricesEnabled,
  onOpenProduct,
  onToggleOrder,
  onToggleWatch,
}: SpecialsProductCardProps) {
  const inOrder = qty > 0;
  const fresh = getShopFreshness(shopMetaForItem, item);
  const isVatZero = isVatZeroRatedItem(item);
  const unitText = unitPricesEnabled
    ? formatEffectiveUnitPrice(item, ownedCards)
    : '';

  return (
    <article
      className={`[content-visibility:auto] [contain-intrinsic-size:auto_330px] group flex flex-col justify-between overflow-hidden rounded-2xl p-2.5 sm:p-3 transition-all ${
        inOrder
          ? 'bg-[var(--gb-savings-bg)] shadow-sm'
          : fresh.ended
            ? 'bg-[var(--gb-surface)] ring-1 ring-red-200/80 dark:ring-red-900/50'
            : 'bg-[var(--gb-surface)] shadow-[0_2px_10px_rgba(15,23,42,0.05)] dark:shadow-none'
      }`}
    >
      <div>
        <button
          type="button"
          onClick={() => onOpenProduct(item.id)}
          aria-label={`View ${item.name} details`}
          className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
        >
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
            priority={itemIdx < 12}
            className="group-hover:scale-[1.01]"
          />
        </button>
        <div className="mt-2 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onOpenProduct(item.id)}
            aria-label={`Compare ${item.name} at ${getShopInfo(item.store).label}`}
            className="inline-flex min-h-[44px] items-center rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)]"
          >
            <ShopLogo store={item.store} size="sm" />
          </button>
          {item.url && /^https?:\/\//i.test(item.url) && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${item.name} at retailer`}
              className="-mr-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenProduct(item.id)}
          className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
        >
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="gb-price text-lg sm:text-xl font-extrabold text-[var(--gb-text)] shrink-0">
              {formatZar(getSingleUnitPrice(item, ownedCards))}
            </span>
            {unitText && (
              <span className="text-xs font-medium text-[var(--gb-text-muted)] tabular-nums whitespace-nowrap">
                ({unitText})
              </span>
            )}
            {!item.multiBuy &&
              (item.card && item.cardPrice < item.price ? (
                <span className="text-xs font-semibold text-[var(--gb-info)]">
                  {ownedCards.includes(item.card)
                    ? `${getStoreLoyaltyProgram(item.store).name} · Was ${formatZar(item.price)}`
                    : `${getStoreLoyaltyProgram(item.store).name}: ${formatZar(item.cardPrice)}`}
                </span>
              ) : (
                item.combo.regularPrice &&
                item.combo.regularPrice > item.price && (
                  <span className="text-xs font-medium text-[var(--gb-text-muted)] line-through tabular-nums whitespace-nowrap">
                    {formatZar(item.combo.regularPrice)}
                  </span>
                )
              ))}
          </div>

          {item.multiBuy ? (
            (() => {
              const bundleTotal = getEffectiveMultiBuyBundlePrice(
                item,
                ownedCards
              );
              const eachPrice = bundleTotal / item.multiBuy.qty;
              const needsCard =
                Boolean(item.card) && !ownedCards.includes(item.card!);
              return (
                <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[var(--gb-info-bg)] px-2 py-0.5 text-xs font-semibold italic text-[var(--gb-info-on-soft)] tabular-nums">
                  <span className="truncate">
                    {needsCard ? 'Card: ' : ''}
                    {item.multiBuy.qty} For {formatZar(bundleTotal)} ·{' '}
                    {formatZar(eachPrice)} ea
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </div>
              );
            })()
          ) : item.combo.isCombo ? (
            <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[var(--gb-info-bg)] px-2 py-0.5 text-xs font-semibold italic text-[var(--gb-info-on-soft)]">
              <span className="truncate">{item.combo.badgeText}</span>
              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            </div>
          ) : (
            (item.combo.saving > 0 || Boolean(item.combo.detailText)) && (
              <div
                title={item.combo.detailText || undefined}
                className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[var(--gb-savings-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--gb-savings-on-soft)] tabular-nums"
              >
                <span className="truncate">
                  {item.combo.badgeText || item.combo.detailText}
                </span>
                <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </div>
            )
          )}

          <p
            className={`mt-1 flex flex-wrap items-center gap-1 text-xs font-medium ${
              fresh.ended
                ? 'text-[var(--gb-danger)] font-semibold'
                : fresh.expiringSoon
                  ? 'text-[var(--gb-warning)] font-semibold'
                  : 'text-[var(--gb-text-muted)]'
            }`}
          >
            {fresh.ended && (
              <span className="rounded bg-[var(--gb-danger-bg)] px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-[var(--gb-danger)]">
                Ended
              </span>
            )}
            <span>{fresh.label}</span>
            {isVatZero && (
              <span className="font-semibold text-[var(--gb-savings)]">
                · 0% VAT
              </span>
            )}
          </p>

          <h3 className="mt-1 line-clamp-2 min-h-[2.35rem] text-xs sm:text-sm font-medium leading-snug text-[var(--gb-text)]">
            {item.name}
          </h3>
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => onToggleOrder(item.id)}
          className={`flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            inOrder
              ? 'bg-[var(--gb-savings)] text-[var(--gb-on-brand)] hover:opacity-95'
              : 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)]'
          }`}
        >
          {inOrder ? (
            <>
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Added ({qty})</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Add</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => onToggleWatch(item)}
          aria-label={
            watched
              ? `Remove ${item.name} from watchlist`
              : `Watch ${item.name} for specials`
          }
          title={watched ? 'Watching price' : 'Watch for specials'}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
            watched
              ? 'bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]'
              : 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:opacity-80'
          }`}
        >
          {watched ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        </button>
      </div>
    </article>
  );
});
