import type {ShopKey} from '../types/grocery';

export const MAX_PRICE_CONFIRMATIONS_PER_DAY = 10;
export const MIN_SHOPPERS_FOR_CONFIRMATION = 2;

export interface PriceConfirmationRecord {
  id: string;
  store: ShopKey;
  productKey: string;
  price: number;
  sameAsListed: boolean;
  timestampMs: number;
}

export interface PriceConfirmationSummary {
  agreedPrice: number;
  count: number;
  daysAgo: number;
  label: string;
  matchesListedPrice: boolean;
}

/**
 * UTC YYYY-MM-DD key matching Firestore Security Rules `request.time` year/month/day.
 */
export function getUtcDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Builds a deterministic, anonymous product key safe for Firestore queries and rules
 * (`^[a-z0-9_-]{3,120}$`).
 */
export function buildConfirmationProductKey(
  store: ShopKey,
  productId: string,
  productName: string
): string {
  const base = `${store}-${productId || productName}`
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  if (base.length >= 3) return base;
  return `${store}-item`.slice(0, 120);
}

export function formatDaysAgoPhrase(daysAgo: number): string {
  if (daysAgo <= 0) return 'today';
  if (daysAgo === 1) return '1 day ago';
  return `${daysAgo} days ago`;
}

/**
 * Groups anonymous confirmations by price bucket (within R0.50). When 2 or more
 * shoppers agree on a price, returns the consensus summary and never overrides
 * the catalogue price automatically.
 */
export function summarizePriceConfirmations(
  records: PriceConfirmationRecord[],
  listedPrice: number,
  nowMs: number = Date.now()
): PriceConfirmationSummary | null {
  const valid = records.filter(
    (r) =>
      Number.isFinite(r.price) &&
      r.price > 0 &&
      Number.isFinite(r.timestampMs) &&
      r.timestampMs > 0
  );
  if (valid.length < MIN_SHOPPERS_FOR_CONFIRMATION) return null;

  const buckets = new Map<string, PriceConfirmationRecord[]>();
  for (const rec of valid) {
    // Group within R0.50 tolerance by rounding to nearest R0.50.
    const bucketKey = (Math.round(rec.price * 2) / 2).toFixed(2);
    const list = buckets.get(bucketKey);
    if (list) list.push(rec);
    else buckets.set(bucketKey, [rec]);
  }

  let bestBucket: PriceConfirmationRecord[] | null = null;
  let bestNewest = -1;
  for (const bucket of buckets.values()) {
    if (bucket.length < MIN_SHOPPERS_FOR_CONFIRMATION) continue;
    const newest = Math.max(...bucket.map((r) => r.timestampMs));
    if (
      !bestBucket ||
      bucket.length > bestBucket.length ||
      (bucket.length === bestBucket.length && newest > bestNewest)
    ) {
      bestBucket = bucket;
      bestNewest = newest;
    }
  }

  if (!bestBucket) return null;

  const avgPrice =
    Math.round(
      (bestBucket.reduce((sum, r) => sum + r.price, 0) / bestBucket.length) * 100
    ) / 100;
  const daysAgo = Math.max(0, Math.floor((nowMs - bestNewest) / (24 * 60 * 60 * 1000)));
  const matchesListedPrice =
    Number.isFinite(listedPrice) && Math.abs(avgPrice - listedPrice) <= 0.5;

  return {
    agreedPrice: avgPrice,
    count: bestBucket.length,
    daysAgo,
    label: `Confirmed by shoppers ${formatDaysAgoPhrase(daysAgo)}`,
    matchesListedPrice,
  };
}
