import {CATEGORIES} from '../data/categories';
import type {
  CategoryKey,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
} from '../types/grocery';
import {
  ALL_LOYALTY_CARDS,
  classifyProduct,
  getSingleUnitPrice,
  searchSingleItemComparison,
} from './matcher';

export interface DraftItem {
  id: string;
  label: string;
  qty: number;
  isCustom?: boolean;
}

const CATEGORY_SHORT_LABELS = new Map(
  CATEGORIES.map((c) => [c.key, c.shortLabel])
);

const KEEP_LOWER_WORDS = new Set(['and', 'or', 'in', 'of', 'with', 'for', 'n']);
const BRAND_CASE_MAP: Record<string, string> = {
  'coca-cola': 'Coca-Cola',
  pnp: 'PnP',
  uht: 'UHT',
  sa: 'SA',
};

export function makeDraftId(seed = ''): string {
  return `draft-${Date.now().toString(36)}-${seed}-${Math.random().toString(36).slice(2, 6)}`;
}

export function parseEntryToDraftItem(raw: string, idx = 0): DraftItem | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let qty = 1;
  let label = trimmed;
  const multMatch =
    trimmed.match(/^(\d+)\s*[x×]\s*(.+)$/i) ||
    trimmed.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if (multMatch) {
    if (/^\d+$/.test(multMatch[1])) {
      qty = Math.max(1, Math.min(99, Number(multMatch[1]) || 1));
      label = multMatch[2].trim();
    } else {
      qty = Math.max(1, Math.min(99, Number(multMatch[2]) || 1));
      label = multMatch[1].trim();
    }
  }
  if (!label) return null;
  return {
    id: makeDraftId(String(idx)),
    label,
    qty,
  };
}

export function parseListTextToDraft(text: string): DraftItem[] {
  return text
    .split(/[,\n;]+/)
    .map((part, i) => parseEntryToDraftItem(part, i))
    .filter((x): x is DraftItem => Boolean(x));
}

export function needsToDraft(needs: ListNeed[]): DraftItem[] {
  return needs.map((n, i) => ({
    id: n.id || makeDraftId(String(i)),
    label: n.need,
    qty: Math.max(1, n.qty || 1),
  }));
}

export function draftToSearchString(items: DraftItem[]): string {
  return items
    .map((item) =>
      item.qty > 1 ? `${item.qty}x ${item.label}` : item.label
    )
    .join(', ');
}

function toDisplayTitle(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (BRAND_CASE_MAP[lower]) return BRAND_CASE_MAP[lower];
      if (idx > 0 && KEEP_LOWER_WORDS.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function normalizeSizeToken(raw: string): string {
  return raw
    .trim()
    .replace(/\s*[x×]\s*/gi, ' × ')
    .replace(/(\d)\s*(kg)\b/gi, '$1kg')
    .replace(/(\d)\s*(?:gr|g)\b/gi, '$1g')
    .replace(/(\d)\s*(?:ltr|lt|l|ℓ)\b/gi, '$1L')
    .replace(/(\d)\s*(ml)\b/gi, '$1ml')
    .replace(/(\d)\s*(?:pk|pack)\b/gi, '$1 pack');
}

export function formatDraftItemDisplay(label: string): {
  title: string;
  subLabel: string;
  category: CategoryKey;
} {
  const cleaned = label.trim().replace(/\s+/g, ' ');
  const category = classifyProduct(cleaned);

  const multiSizeMatch = cleaned.match(
    /\b(\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ|pk|pack))\b/i
  );
  const singleSizeMatch = !multiSizeMatch
    ? cleaned.match(/\b(\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ltr|lt|ml|l|ℓ))\b/i)
    : null;
  const countMatch =
    !multiSizeMatch && !singleSizeMatch
      ? cleaned.match(
          /(?:^|\b)(\d{1,3})\s+(?=(?:large\s+|medium\s+|extra\s+large\s+)?(?:eggs|toilet\s*rolls?|rolls?|tins?|cans?|sachets?|bags?)\b)/i
        ) || cleaned.match(/\b(\d{1,3}\s*(?:pk|pack))\b/i)
      : null;

  let extractedSize = '';
  let remainder = cleaned;

  if (multiSizeMatch) {
    extractedSize = normalizeSizeToken(multiSizeMatch[1]);
    remainder = cleaned.replace(multiSizeMatch[0], ' ');
  } else if (singleSizeMatch) {
    extractedSize = normalizeSizeToken(singleSizeMatch[1]);
    remainder = cleaned.replace(singleSizeMatch[0], ' ');
  } else if (countMatch) {
    extractedSize = /^\d+$/.test(countMatch[1])
      ? `${countMatch[1]} pack`
      : normalizeSizeToken(countMatch[1]);
    remainder = cleaned.replace(countMatch[0], ' ');
  }

  remainder = remainder.replace(/\s+/g, ' ').trim();
  const title = toDisplayTitle(remainder || cleaned);
  const fallbackCategory =
    CATEGORY_SHORT_LABELS.get(category) || 'Grocery staple';

  return {
    title,
    subLabel: extractedSize || fallbackCategory,
    category,
  };
}

export function normalizeDraftPriceKey(label: string): string {
  return label.trim().toLowerCase();
}

export function buildDraftPriceMapFromLabels(
  labels: string[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): Map<string, number> {
  const prices = new Map<string, number>();
  if (catalogue.length === 0) return prices;
  for (const raw of labels) {
    const key = normalizeDraftPriceKey(raw);
    if (!key || prices.has(key)) continue;
    const res = searchSingleItemComparison(raw, catalogue, ownedCards);
    if (res?.cheapestProduct) {
      prices.set(key, getSingleUnitPrice(res.cheapestProduct, ownedCards));
    }
  }
  return prices;
}

export function buildDraftPriceMap(
  items: Pick<DraftItem, 'label'>[],
  catalogue: IndexedProduct[],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): Map<string, number> {
  return buildDraftPriceMapFromLabels(
    items.map((item) => item.label),
    catalogue,
    ownedCards
  );
}

export function getDraftItemUnitPrice(
  label: string,
  priceMap: Map<string, number>
): number | null {
  const unitPrice = priceMap.get(normalizeDraftPriceKey(label));
  return typeof unitPrice === 'number' ? unitPrice : null;
}

export function computeDraftBasketEstimate(
  items: Pick<DraftItem, 'label' | 'qty'>[],
  priceMap: Map<string, number>
): {total: number; matchedCount: number; unmatchedCount: number; totalUnits: number} {
  let total = 0;
  let matchedCount = 0;
  let unmatchedCount = 0;
  let totalUnits = 0;
  for (const item of items) {
    totalUnits += item.qty;
    const unitPrice = getDraftItemUnitPrice(item.label, priceMap);
    if (unitPrice !== null) {
      matchedCount += 1;
      total += unitPrice * item.qty;
    } else {
      unmatchedCount += 1;
    }
  }
  return {
    total: Math.round(total * 100) / 100,
    matchedCount,
    unmatchedCount,
    totalUnits,
  };
}

