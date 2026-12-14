import type {ShopKey} from '../../types/grocery';
import {getShopInfo} from '../../lib/format';
import {ShopLogo} from '../ShopLogo';

export interface StoreBadgeProps {
  store: ShopKey;
  size?: 'sm' | 'md';
  showName?: boolean;
  isCheapest?: boolean;
  loyaltyTag?: string;
  className?: string;
}

export function StoreBadge({
  store,
  size = 'sm',
  showName = false,
  isCheapest = false,
  loyaltyTag,
  className = '',
}: StoreBadgeProps) {
  const info = getShopInfo(store);

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-1.5 ${
        !loyaltyTag && !showName ? 'shrink-0' : 'min-w-0'
      } ${className}`}
    >
      <ShopLogo store={store} size={size} />
      {showName && (
        <span className="text-xs font-semibold text-[var(--gb-text)]">
          {info.label}
        </span>
      )}
      {isCheapest && (
        <span className="inline-flex items-center rounded-[var(--gb-radius-control)] bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
          Cheapest
        </span>
      )}
      {loyaltyTag && (
        <span
          className={`inline-flex items-center rounded-[var(--gb-radius-control)] px-2 py-0.5 text-xs font-semibold ${
            loyaltyTag === 'No card needed'
              ? 'bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] border border-[var(--gb-border)]'
              : 'bg-[var(--gb-info-bg)] text-[var(--gb-info-on-soft)]'
          }`}
        >
          {loyaltyTag}
        </span>
      )}
    </span>
  );
}
