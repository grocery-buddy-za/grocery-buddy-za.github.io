import {Clock} from 'lucide-react';
import {endsSoonDays, endsSoonLabel} from '../lib/endsSoon';
import {
  EXPIRED_SHOP_NOTICE,
  formatShortDate,
  getJhbTodayIso,
  isShopCatalogueExpired,
  STALE_PRICE_DAYS,
} from '../lib/format';
import {tFormat} from '../lib/i18n';
import type {
  CatalogueMeta,
  LanguageCode,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface TrustLineProps {
  language?: LanguageCode;
  catalogueMeta?: CatalogueMeta | null;
  catalogueUpdated?: string;
  shopMetas?: Partial<Record<ShopKey, ShopMeta>>;
  selectedShop?: 'all' | ShopKey;
  fullCatalogueLoaded?: boolean;
  className?: string;
}

function getRelativeDayLabel(dateIso: string, todayIso: string): {label: string; daysAgo: number | null} {
  const clean = dateIso.trim();
  if (!ISO_DATE_RE.test(clean)) {
    return {label: clean, daysAgo: null};
  }
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const dateMs = Date.parse(`${clean}T00:00:00Z`);
  if (!Number.isFinite(todayMs) || !Number.isFinite(dateMs)) {
    return {label: formatShortDate(clean), daysAgo: null};
  }
  const daysAgo = Math.round((todayMs - dateMs) / 86_400_000);
  if (daysAgo === 0) return {label: 'today', daysAgo};
  if (daysAgo === 1) return {label: 'yesterday', daysAgo};
  if (daysAgo > 1) return {label: `${daysAgo} days ago`, daysAgo};
  return {label: formatShortDate(clean), daysAgo};
}

function resolveValidUntil(
  shops: Partial<Record<ShopKey, ShopMeta>> | undefined,
  selectedShop: 'all' | ShopKey | undefined,
  todayIso: string
): string {
  if (!shops) return '';
  if (selectedShop && selectedShop !== 'all') {
    const raw = shops[selectedShop]?.validUntil?.trim() || '';
    return ISO_DATE_RE.test(raw) ? raw : '';
  }
  const dates = Object.values(shops)
    .map((m) => m?.validUntil?.trim() || '')
    .filter((d) => ISO_DATE_RE.test(d))
    .sort();
  if (dates.length === 0) return '';
  return dates.find((d) => d >= todayIso) || dates[dates.length - 1];
}

export function TrustLine({
  language = 'en',
  catalogueMeta,
  catalogueUpdated,
  shopMetas,
  selectedShop = 'all',
  fullCatalogueLoaded = true,
  className = '',
}: TrustLineProps) {
  const todayIso = getJhbTodayIso();
  const updatedDate = (catalogueUpdated || catalogueMeta?.updated || '').trim();
  const validUntilDate = resolveValidUntil(
    shopMetas || catalogueMeta?.shops,
    selectedShop,
    todayIso
  );

  if (!updatedDate && !validUntilDate) return null;

  const updatedInfo = updatedDate
    ? getRelativeDayLabel(updatedDate, todayIso)
    : null;
  const isStale =
    updatedInfo !== null &&
    updatedInfo.daysAgo !== null &&
    updatedInfo.daysAgo > STALE_PRICE_DAYS;

  const parts: string[] = [];
  if (updatedInfo?.label) {
    parts.push(tFormat(language, 'trust_prices_updated', {date: updatedInfo.label}));
  }
  const activeShops = shopMetas || catalogueMeta?.shops;
  const selectedExpired =
    fullCatalogueLoaded &&
    selectedShop !== 'all' &&
    isShopCatalogueExpired(activeShops?.[selectedShop], todayIso);
  const soonDays =
    !selectedExpired && validUntilDate
      ? endsSoonDays(validUntilDate, todayIso)
      : null;
  if (selectedExpired) {
    parts.push(EXPIRED_SHOP_NOTICE);
  } else if (validUntilDate) {
    parts.push(
      tFormat(language, 'trust_valid_until', {
        date: formatShortDate(validUntilDate),
      })
    );
    // English only until the other languages have reviewed wording.
    if (soonDays !== null && language === 'en') {
      // With all shops selected the date is the earliest one, not every shop's.
      const label = endsSoonLabel(soonDays);
      parts.push(selectedShop === 'all' ? `some ${label.replace('ends', 'end')}` : label);
    }
  }
  if (parts.length === 0) return null;

  return (
    <p
      className={`inline-flex items-center gap-1.5 text-xs ${
        isStale || soonDays !== null
          ? 'text-[var(--gb-warning)]'
          : 'text-[var(--gb-text-muted)]'
      } ${className}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{parts.join(' · ')}</span>
    </p>
  );
}
