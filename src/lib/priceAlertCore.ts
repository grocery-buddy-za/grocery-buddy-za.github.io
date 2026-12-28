export const ALERT_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

export interface AlertWatchedItem {
  id: string;
  query: string;
  targetPrice?: number;
}

export interface AlertCatalogueProduct {
  id: string;
  name: string;
  lowerName?: string;
  store: string;
  price: number;
}

export interface PriceDropAlertMatch {
  watchId: string;
  query: string;
  product: AlertCatalogueProduct;
  price: number;
  reason: 'target_price' | 'lowest_tracked';
  targetPrice?: number;
  lowestTracked?: number;
}

export function normalizeAlertKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function productMatchesWatchQuery(prod: AlertCatalogueProduct, queryLower: string): boolean {
  const hay = (prod.lowerName ?? prod.name.toLowerCase());
  const tokens = queryLower.split(/\s+/).filter((t) => t.length > 1);
  if (tokens.length === 0) return false;
  return tokens.every((tok) => hay.includes(tok));
}

export function findBestProductForWatch(
  watch: AlertWatchedItem,
  catalogue: AlertCatalogueProduct[]
): AlertCatalogueProduct | null {
  const q = normalizeAlertKey(watch.query);
  if (!q) return null;

  let best: AlertCatalogueProduct | null = null;
  for (const prod of catalogue) {
    if (!Number.isFinite(prod.price) || prod.price <= 0) continue;
    if (!productMatchesWatchQuery(prod, q)) continue;
    if (!best || prod.price < best.price) {
      best = prod;
    }
  }
  return best;
}

/**
 * Evaluates a user's watched items against the latest catalogue and optional
 * lowest tracked prices. Emits at most one alert per watched item when it hits
 * the user's target price OR its lowest tracked price, respecting the 3-day
 * cooldown per item.
 */
export function evaluatePriceDropAlerts(options: {
  watchedItems: AlertWatchedItem[];
  catalogue: AlertCatalogueProduct[];
  lowestTrackedByKey?: Record<string, number>;
  lastNotifiedByWatchId?: Record<string, number>;
  nowMs?: number;
  cooldownMs?: number;
}): PriceDropAlertMatch[] {
  const {
    watchedItems,
    catalogue,
    lowestTrackedByKey = {},
    lastNotifiedByWatchId = {},
    nowMs = Date.now(),
    cooldownMs = ALERT_COOLDOWN_MS,
  } = options;

  const alerts: PriceDropAlertMatch[] = [];

  for (const watch of watchedItems) {
    const watchId = watch.id?.trim();
    const query = watch.query?.trim();
    if (!watchId || !query) continue;

    const lastSent = lastNotifiedByWatchId[watchId] ?? 0;
    if (Number.isFinite(lastSent) && lastSent > 0 && nowMs - lastSent < cooldownMs) {
      continue;
    }

    const best = findBestProductForWatch(watch, catalogue);
    if (!best) continue;

    const hasTarget =
      typeof watch.targetPrice === 'number' &&
      Number.isFinite(watch.targetPrice) &&
      watch.targetPrice > 0;
    const hitTarget = hasTarget && best.price <= (watch.targetPrice as number);

    const keyByName = normalizeAlertKey(best.name);
    const keyByQuery = normalizeAlertKey(query);
    const trackedCandidate =
      lowestTrackedByKey[best.id] ??
      lowestTrackedByKey[keyByName] ??
      lowestTrackedByKey[keyByQuery];
    const hasTracked =
      typeof trackedCandidate === 'number' &&
      Number.isFinite(trackedCandidate) &&
      trackedCandidate > 0;
    const hitLowest = hasTracked && best.price <= trackedCandidate;

    if (!hitTarget && !hitLowest) continue;

    alerts.push({
      watchId,
      query,
      product: best,
      price: best.price,
      reason: hitTarget ? 'target_price' : 'lowest_tracked',
      ...(hasTarget ? {targetPrice: watch.targetPrice} : {}),
      ...(hasTracked ? {lowestTracked: trackedCandidate} : {}),
    });
  }

  return alerts;
}

export function formatPriceAlertNotification(alert: PriceDropAlertMatch): {
  title: string;
  body: string;
  tag: string;
  url: string;
} {
  const rand = `R${alert.price.toFixed(2)}`;
  const storeLabel = alert.product.store
    ? alert.product.store.charAt(0).toUpperCase() + alert.product.store.slice(1)
    : 'Store';
  const reasonText =
    alert.reason === 'target_price' && alert.targetPrice
      ? `At or below your R${alert.targetPrice.toFixed(2)} target`
      : 'Matches its lowest tracked price';

  return {
    title: `Price drop: ${alert.query} is ${rand}`,
    body: `${storeLabel}: ${alert.product.name} — ${reasonText}.`,
    tag: `gb-watch-${alert.watchId}`,
    url: `/?q=${encodeURIComponent(alert.query)}`,
  };
}
