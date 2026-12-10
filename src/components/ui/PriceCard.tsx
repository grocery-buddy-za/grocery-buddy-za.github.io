import {ChevronRight} from 'lucide-react';
import type {ReactNode} from 'react';
import type {ShopKey} from '../../types/grocery';
import {StoreBadge} from './StoreBadge';

export interface PriceCardProps {
  store: ShopKey;
  showStoreName?: boolean;
  isCheapest?: boolean;
  loyaltyTag?: string;
  selected?: boolean;
  title: string;
  price: string;
  unitPriceText?: string;
  secondaryPriceText?: string;
  promoText?: string;
  validityText?: string;
  validityTone?: 'normal' | 'warning' | 'danger';
  media?: ReactNode;
  topRightAction?: ReactNode;
  footer?: ReactNode;
  onInspect?: () => void;
  className?: string;
}

export function PriceCard({
  store,
  showStoreName = false,
  isCheapest = false,
  loyaltyTag,
  selected = false,
  title,
  price,
  unitPriceText,
  secondaryPriceText,
  promoText,
  validityText,
  validityTone = 'normal',
  media,
  topRightAction,
  footer,
  onInspect,
  className = '',
}: PriceCardProps) {
  const surfaceClass = selected
    ? 'bg-[var(--gb-savings-bg)] ring-1 ring-[var(--gb-savings)]/30'
    : 'bg-[var(--gb-surface)] shadow-[var(--gb-shadow-card)]';

  const validityClass =
    validityTone === 'danger'
      ? 'text-[var(--gb-danger)] font-semibold'
      : validityTone === 'warning'
        ? 'text-[var(--gb-warning)] font-semibold'
        : 'text-[var(--gb-text-muted)] font-medium';

  const bodyContent = (
    <>
      {media}
      <div className="mt-2.5 flex items-center justify-between gap-1.5">
        <StoreBadge
          store={store}
          size="sm"
          showName={showStoreName}
          isCheapest={isCheapest}
          loyaltyTag={loyaltyTag}
        />
        {topRightAction}
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="gb-price text-lg sm:text-xl font-extrabold text-[var(--gb-text)] shrink-0">
          {price}
        </span>
        {unitPriceText && (
          <span className="gb-price text-[11px] font-medium text-[var(--gb-text-muted)] whitespace-nowrap">
            ({unitPriceText})
          </span>
        )}
        {secondaryPriceText && (
          <span className="text-[11px] font-semibold text-[var(--gb-info-on-soft)] whitespace-nowrap">
            {secondaryPriceText}
          </span>
        )}
      </div>

      {promoText && (
        <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-[var(--gb-radius-control)] bg-[var(--gb-info-bg)] px-2 py-0.5 text-[11px] font-semibold italic text-[var(--gb-info-on-soft)] gb-price">
          <span className="truncate">{promoText}</span>
          <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        </div>
      )}

      {validityText && (
        <p className={`mt-1 text-[11px] ${validityClass}`}>{validityText}</p>
      )}

      <h3 className="mt-1 line-clamp-2 min-h-[2.35rem] text-xs sm:text-sm font-medium leading-snug text-[var(--gb-text)]">
        {title}
      </h3>
    </>
  );

  return (
    <article
      className={`group flex flex-col justify-between overflow-hidden rounded-[var(--gb-radius-card)] p-3 transition-colors duration-150 motion-reduce:transition-none ${surfaceClass} ${className}`}
    >
      <div>
        {onInspect ? (
          <button
            type="button"
            onClick={onInspect}
            className="w-full text-left rounded-[var(--gb-radius-control)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gb-brand)]"
          >
            {bodyContent}
          </button>
        ) : (
          <div>{bodyContent}</div>
        )}
      </div>
      {footer && <div className="mt-2.5 pt-1">{footer}</div>}
    </article>
  );
}
