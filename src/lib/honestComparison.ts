import {getShopInfo, formatShortDate, formatZar, getStoreLoyaltyProgram} from './format';
import {
  ALL_LOYALTY_CARDS,
  compareOffersByValue,
  computeUnitPrice,
  getEffectiveUnitCost,
  getSingleUnitPrice,
  parseSize,
} from './matcher';
import {formatMultiBuyLabel} from './promoNormalizer';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';
import type {FeedbackPrefill} from '../components/FeedbackSection';

export interface CheapestQualifierInfo {
  label: string;
  qualifier: string;
  validToLabel: string | null;
  summary: string;
}

export function formatValidToLabel(
  product: Pick<IndexedProduct, 'store' | 'validUntil'>,
  meta?: CatalogueMeta | null
): string | null {
  const iso =
    (typeof product.validUntil === 'string' && product.validUntil.trim()) ||
    meta?.shops?.[product.store]?.validUntil ||
    '';
  if (!iso) return null;
  const formatted = formatShortDate(iso);
  return formatted ? `Valid to ${formatted}` : null;
}

export function formatCheapestQualifier(
  product: Pick<IndexedProduct, 'store' | 'validUntil'>,
  meta?: CatalogueMeta | null
): CheapestQualifierInfo {
  const validToLabel = formatValidToLabel(product, meta);
  const label = 'Cheapest';
  const qualifier = 'among current specials';
  const summary = validToLabel
    ? `${label} ${qualifier} · ${validToLabel}`
    : `${label} ${qualifier}`;
  return {label, qualifier, validToLabel, summary};
}

export function extractPackSizeDisplay(name: string): string | null {
  const m = name.match(
    /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i
  );
  if (m) {
    const mult = m[1] ? `${m[1]} x ` : '';
    const num = m[2].replace(',', '.');
    const unit = m[3] === 'ℓ' ? 'L' : m[3].toLowerCase() === 'l' ? 'L' : m[3].toLowerCase();
    return `${mult}${num}${unit}`;
  }
  const packMatch = name.match(/\b(\d+)\s*(?:-?\s*pack|pk|rolls?|eggs?)\b/i);
  if (packMatch) {
    return `${packMatch[1]} pack`;
  }
  return null;
}

function normalizeMatchTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|ℓ)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export interface MatchPrecisionBadge {
  kind: 'exact' | 'similar';
  label: string;
  sizeLabel: string | null;
}

export function getMatchPrecisionBadge(
  query: string,
  product: Pick<IndexedProduct, 'name' | 'size' | 'packCount'>
): MatchPrecisionBadge {
  const sizeLabel = extractPackSizeDisplay(product.name);
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {kind: 'exact', label: 'Exact match', sizeLabel};
  }

  const qSize = parseSize(cleanQuery);
  const pSize = product.size ?? parseSize(product.name);
  if (qSize && pSize) {
    const ratio = Math.abs(qSize.base - pSize.base) / Math.max(qSize.base, 1);
    const samePack =
      !qSize.packCount ||
      !pSize.packCount ||
      qSize.packCount === pSize.packCount;
    if (ratio > 0.1 || !samePack) {
      return {
        kind: 'similar',
        label: sizeLabel ? `Similar item · ${sizeLabel}` : 'Similar item',
        sizeLabel,
      };
    }
  } else if (qSize && !pSize) {
    return {
      kind: 'similar',
      label: sizeLabel ? `Similar item · ${sizeLabel}` : 'Similar item',
      sizeLabel,
    };
  }

  const qTokens = normalizeMatchTokens(cleanQuery);
  const pTokens = normalizeMatchTokens(product.name);
  const pSet = new Set(pTokens);

  const allQueryCovered =
    qTokens.length > 0 &&
    qTokens.every(
      (qt) =>
        pSet.has(qt) ||
        pTokens.some(
          (pt) => pt.length >= 4 && qt.length >= 4 && (pt.startsWith(qt) || qt.startsWith(pt))
        )
    );

  // If the product introduces several extra qualifying tokens (e.g. flavour/pack variant
  // the user didn't type) and differs noticeably in length, mark as Similar item.
  const extraTokens = pTokens.filter(
    (pt) =>
      !qTokens.includes(pt) &&
      !qTokens.some((qt) => qt.length >= 4 && (pt.startsWith(qt) || qt.startsWith(pt)))
  );

  if (!allQueryCovered || extraTokens.length >= 3) {
    return {
      kind: 'similar',
      label: sizeLabel ? `Similar item · ${sizeLabel}` : 'Similar item',
      sizeLabel,
    };
  }

  return {
    kind: 'exact',
    label: 'Exact match',
    sizeLabel,
  };
}

export function countStoresWithOffers(
  perStore: Partial<Record<ShopKey, unknown[]>>
): number {
  let count = 0;
  for (const list of Object.values(perStore)) {
    if (Array.isArray(list) && list.length > 0) count++;
  }
  return count;
}

export function getSingleStoreMessage(storeOrLabel: ShopKey | string): string {
  const isKnownKey =
    storeOrLabel === 'checkers' ||
    storeOrLabel === 'pnp' ||
    storeOrLabel === 'shoprite' ||
    storeOrLabel === 'spar' ||
    storeOrLabel === 'woolworths' ||
    storeOrLabel === 'makro' ||
    storeOrLabel === 'dischem' ||
    storeOrLabel === 'clicks';
  const label = isKnownKey
    ? getShopInfo(storeOrLabel).label
    : String(storeOrLabel);
  return `Only ${label} has this on special right now`;
}

export interface PackUnitPriceDisplay {
  unitCost: number;
  unitMetric: '100g' | '100ml' | 'each';
  label: string;
}

export function formatPackUnitPrice(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): PackUnitPriceDisplay {
  const unitInfo =
    product.unitPrice ??
    computeUnitPrice(
      product.name,
      product.price,
      product.cardPrice,
      product.size,
      product.multiBuy,
      product.packCount ?? null
    );
  if (unitInfo) {
    const cost = getEffectiveUnitCost({...product, unitPrice: unitInfo}, ownedCards);
    const metricLabel = unitInfo.unitMetric === 'item' ? 'each' : unitInfo.unitMetric;
    const label =
      metricLabel === 'each'
        ? `${formatZar(cost)} each`
        : `${formatZar(cost)} per ${metricLabel}`;
    return {
      unitCost: cost,
      unitMetric: metricLabel,
      label,
    };
  }
  const singleCost = getSingleUnitPrice(product, ownedCards);
  return {
    unitCost: singleCost,
    unitMetric: 'each',
    label: `${formatZar(singleCost)} each`,
  };
}

export function hasDifferingPackSizes(
  products: Array<Pick<IndexedProduct, 'name' | 'size' | 'packCount'>>
): boolean {
  if (products.length < 2) return false;
  const sigs = new Set<string>();
  for (const p of products) {
    const size = p.size ?? parseSize(p.name);
    if (!size) continue;
    sigs.add(`${size.vol ? 'v' : 'm'}:${Math.round(size.base)}:${size.packCount || p.packCount || 1}`);
  }
  return sigs.size > 1;
}

export type ComparisonSortMode = 'price' | 'unitPrice';

export function sortComparisonProducts(
  products: IndexedProduct[],
  ownedCards: LoyaltyCardKey[],
  mode: ComparisonSortMode
): IndexedProduct[] {
  const copy = [...products];
  if (mode === 'unitPrice') {
    return copy.sort((a, b) => compareOffersByValue(a, b, ownedCards));
  }
  return copy.sort(
    (a, b) =>
      getSingleUnitPrice(a, ownedCards) - getSingleUnitPrice(b, ownedCards) ||
      compareOffersByValue(a, b, ownedCards)
  );
}

export interface PricingConditionDetails {
  shelfPrice: number;
  shelfPriceText: string;
  hasCardOffer: boolean;
  cardProgramName: string | null;
  cardPriceLabel: string | null;
  cardPrice: number | null;
  cardPriceText: string | null;
  cardApplied: boolean;
  hasMultiBuy: boolean;
  multiBuyLabel: string | null;
  multiBuyBundleText: string | null;
  effectiveDisplayPrice: number;
  effectiveDisplayPriceText: string;
}

export function describePricingConditions(
  product: IndexedProduct,
  ownedCards: LoyaltyCardKey[]
): PricingConditionDetails {
  const shelfPrice = product.price;
  const shelfPriceText = formatZar(shelfPrice);

  const hasMultiBuy = Boolean(product.multiBuy && product.multiBuy.qty > 1);
  const hasCardMultiBuy = Boolean(product.card && hasMultiBuy);
  const hasCardOffer = Boolean(
    product.card &&
      ((product.cardPrice > 0 && product.cardPrice < product.price) || hasCardMultiBuy)
  );
  const hasSingleCardPrice = Boolean(
    product.card && product.cardPrice > 0 && product.cardPrice < product.price
  );
  const programName = hasCardOffer
    ? getStoreLoyaltyProgram(product.store).name
    : null;
  const cardApplied = Boolean(hasCardOffer && product.card && ownedCards.includes(product.card));
  const cardPrice = hasSingleCardPrice ? product.cardPrice : null;
  const cardPriceText = cardPrice !== null ? formatZar(cardPrice) : null;
  const cardPriceLabel = hasSingleCardPrice && programName ? `${programName} card price` : null;

  const multiBuyBundleText =
    hasMultiBuy && product.multiBuy ? formatZar(product.multiBuy.bundlePrice) : null;
  const multiBuyLabel =
    hasMultiBuy && product.multiBuy && multiBuyBundleText
      ? formatMultiBuyLabel(product.multiBuy, product.card, product.store)
      : null;

  const effectiveDisplayPrice = cardApplied && cardPrice !== null ? cardPrice : shelfPrice;

  return {
    shelfPrice,
    shelfPriceText,
    hasCardOffer,
    cardProgramName: programName,
    cardPriceLabel,
    cardPrice,
    cardPriceText,
    cardApplied,
    hasMultiBuy,
    multiBuyLabel,
    multiBuyBundleText,
    effectiveDisplayPrice,
    effectiveDisplayPriceText: formatZar(effectiveDisplayPrice),
  };
}

export function formatSaNumber(count: number): string {
  const safe = Number.isFinite(count) ? Math.round(count) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatCurrentSpecialsCount(count: number): string {
  return `${formatSaNumber(count)} current specials`;
}

export function buildWrongPriceReportPrefill(
  product: Pick<IndexedProduct, 'name' | 'store' | 'price' | 'cardPrice' | 'card' | 'validUntil'>,
  page: AppView,
  observedNote = ''
): FeedbackPrefill {
  const storeInfo = getShopInfo(product.store);
  const parts = [
    `Store: ${storeInfo.label}`,
    `Item: ${product.name}`,
    `Listed shelf price: ${formatZar(product.price)}`,
  ];
  if (product.card && product.cardPrice > 0 && product.cardPrice < product.price) {
    parts.push(
      `${getStoreLoyaltyProgram(product.store).name} card price: ${formatZar(product.cardPrice)}`
    );
  }
  if (product.validUntil) {
    parts.push(`Promo end date shown: ${product.validUntil}`);
  }
  if (observedNote.trim()) {
    parts.push(`Shopper note: ${observedNote.trim()}`);
  }
  return {
    key: Date.now(),
    category: 'bug',
    page,
    summary: `Wrong price: ${product.name} (${storeInfo.label})`,
    details: parts.join('\n'),
  };
}
