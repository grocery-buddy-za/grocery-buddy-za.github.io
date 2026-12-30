import {useEffect, useState} from 'react';
import {isImageUrlSizeCompatible} from './imageMatching';

export const IMAGE_BASE_HOST =
  'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev';
export const ONLINE_IMAGE_INDEX_BASE =
  'https://shampollionn.github.io/grocery-images/image_index/';
export const PLACEHOLDER_PNG_URL = '/placeholder.png';

export interface RawOnlineShopImageIndex {
  store?: string;
  count?: number;
  byId?: Record<string, string>;
  byBarcode?: Record<string, string>;
  byName?: Record<string, string>;
}

export interface ShopImageIndexCache {
  store: string;
  count: number;
  byId: Map<string, string>;
  byBarcode: Map<string, string>;
  byName: Map<string, string>;
}

export interface OnlineImageProduct {
  id?: string | null;
  barcode?: string | null;
  eans?: string[] | null;
  name?: string | null;
  store?: string | null;
  shop?: string | null;
  image?: string | null;
  image_web?: string | null;
  image_url?: string | null;
}

const SHOP_KEY_MAPPING: Record<string, string> = {
  shoprite: 'shoprite',
  checkers: 'checkers',
  pnp: 'pnp',
  'pick n pay': 'pnp',
  'pick & pay': 'pnp',
  "pick 'n pay": 'pnp',
  picknpay: 'pnp',
  spar: 'spar',
  'my spar': 'spar',
  myspar: 'spar',
  superspar: 'spar',
  kwikspar: 'spar',
  woolworths: 'woolworths',
  woolies: 'woolworths',
  makro: 'makro',
  clicks: 'clicks',
  dischem: 'dischem',
  'dis-chem': 'dischem',
  'dis chem': 'dischem',
  takealot: 'takealot',
};

// Exact normalisation required for byName lookup
export const norm = (s?: string | null): string =>
  (s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const LEGACY_IMAGES_CUSTOM_HOST = 'https://images.grocerybuddyza.co.za/';

// Exact value-to-URL converter (24-char Sixty60 hex id vs full URL)
export const toUrl = (v: string): string => {
  if (/^[0-9a-f]{24}$/.test(v)) {
    return `https://catalog.sixty60.co.za/v2/files/${v}?width=200&height=200`;
  }
  if (v.startsWith(LEGACY_IMAGES_CUSTOM_HOST)) {
    return `${IMAGE_BASE_HOST}/${v.slice(LEGACY_IMAGES_CUSTOM_HOST.length)}`;
  }
  return v;
};

export function normalizeShopIndexKey(shop?: string | null): string {
  const raw = String(shop || '')
    .toLowerCase()
    .trim();
  if (!raw) return '';
  return SHOP_KEY_MAPPING[raw] || raw.replace(/[^a-z0-9]+/g, '');
}

const shopIndexCache = new Map<string, ShopImageIndexCache | null>();
const inFlightShopLoads = new Map<string, Promise<ShopImageIndexCache | null>>();
const seenProductsByShop = new Map<string, Map<string, OnlineImageProduct>>();
const loggedShops = new Set<string>();
const failedImageUrls = new Set<string>();
const indexListeners = new Set<() => void>();
let imageLookupPaused = false;

function notifyIndexListeners(): void {
  for (const listener of indexListeners) {
    listener();
  }
}

export function isOnlineImageLookupPaused(): boolean {
  return imageLookupPaused;
}

export function setOnlineImageLookupPaused(paused: boolean): void {
  if (imageLookupPaused === paused) return;
  imageLookupPaused = paused;
  if (!paused) {
    notifyIndexListeners();
  }
}

export function subscribeOnlineImageIndexes(listener: () => void): () => void {
  indexListeners.add(listener);
  return () => {
    indexListeners.delete(listener);
  };
}

const R2_UNKNOWN_PREFIX = `${IMAGE_BASE_HOST}/unknown/`;

function normalizeIndexedImageUrl(url: string, shopKey?: string): string {
  let trimmed = url.trim();
  if (trimmed.startsWith(LEGACY_IMAGES_CUSTOM_HOST)) {
    trimmed = `${IMAGE_BASE_HOST}/${trimmed.slice(LEGACY_IMAGES_CUSTOM_HOST.length)}`;
  }
  if (shopKey && trimmed.startsWith(R2_UNKNOWN_PREFIX)) {
    return `${IMAGE_BASE_HOST}/${shopKey}/${trimmed.slice(R2_UNKNOWN_PREFIX.length)}`;
  }
  return trimmed;
}

function buildShopMap(
  rec?: Record<string, string>,
  shopKey?: string
): Map<string, string> {
  const map = new Map<string, string>();
  if (!rec || typeof rec !== 'object') return map;
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'string' && v.trim()) {
      map.set(k, normalizeIndexedImageUrl(v, shopKey));
    }
  }
  return map;
}

function maybeLogShopMatchSummary(shopKey: string): void {
  if (!shopKey || loggedShops.has(shopKey) || !shopIndexCache.has(shopKey)) {
    return;
  }
  const seenMap = seenProductsByShop.get(shopKey);
  if (!seenMap || seenMap.size === 0) return;

  loggedShops.add(shopKey);
  let matched = 0;
  for (const product of seenMap.values()) {
    if (getImage(product)) {
      matched += 1;
    }
  }
  console.log(`${shopKey}: matched ${matched} of ${seenMap.size}`);
}

export function observeShownShopProduct(product: OnlineImageProduct): void {
  const shopKey = normalizeShopIndexKey(product.store ?? product.shop);
  if (!shopKey) return;
  const dedupeKey = `${String(product.id || '').trim()}|${norm(product.name)}`;
  if (!dedupeKey || dedupeKey === '|') return;

  let seenMap = seenProductsByShop.get(shopKey);
  if (!seenMap) {
    seenMap = new Map<string, OnlineImageProduct>();
    seenProductsByShop.set(shopKey, seenMap);
  }
  if (!seenMap.has(dedupeKey)) {
    seenMap.set(dedupeKey, product);
  }
  maybeLogShopMatchSummary(shopKey);
}

const INDEX_CACHE_NAME = 'gb-online-image-index-v7';
const STALE_INDEX_CACHE_NAMES = ['gb-online-image-index-v6'];
const INDEX_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

async function fetchShopImageIndexWithCache(
  shopKey: string
): Promise<RawOnlineShopImageIndex | null> {
  const url = `${ONLINE_IMAGE_INDEX_BASE}${shopKey}.json`;
  const hasCaches = typeof window !== 'undefined' && 'caches' in window;

  if (hasCaches) {
    try {
      for (const staleName of STALE_INDEX_CACHE_NAMES) {
        void window.caches.delete(staleName);
      }
      const cache = await window.caches.open(INDEX_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        const cachedAt = Number(cached.headers.get('x-gb-cached-at') || 0);
        if (cachedAt > 0 && Date.now() - cachedAt < INDEX_CACHE_TTL_MS) {
          return (await cached.json()) as RawOnlineShopImageIndex;
        }
      }
    } catch {
      // Ignore Cache API errors in restricted browsing modes
    }
  }

  const res = await fetch(url, {cache: 'no-cache'});
  if (!res.ok) return null;

  const text = await res.text();
  if (hasCaches) {
    try {
      const cache = await window.caches.open(INDEX_CACHE_NAME);
      await cache.put(
        url,
        new Response(text, {
          headers: {
            'content-type': 'application/json',
            'x-gb-cached-at': String(Date.now()),
          },
        })
      );
    } catch {
      // Ignore Cache API quota errors
    }
  }
  return JSON.parse(text) as RawOnlineShopImageIndex;
}

export function loadShopImageIndex(
  shop?: string | null
): Promise<ShopImageIndexCache | null> {
  const shopKey = normalizeShopIndexKey(shop);
  if (!shopKey) return Promise.resolve(null);

  if (shopIndexCache.has(shopKey)) {
    maybeLogShopMatchSummary(shopKey);
    return Promise.resolve(shopIndexCache.get(shopKey) ?? null);
  }

  const existing = inFlightShopLoads.get(shopKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const raw = await fetchShopImageIndexWithCache(shopKey);
      if (!raw) {
        shopIndexCache.set(shopKey, null);
        maybeLogShopMatchSummary(shopKey);
        notifyIndexListeners();
        return null;
      }
      const cacheEntry: ShopImageIndexCache = {
        store: String(
          raw?.store && raw.store !== 'unknown' ? raw.store : shopKey
        ),
        count: Number(raw?.count) || 0,
        byId: buildShopMap(raw?.byId, shopKey),
        byBarcode: buildShopMap(raw?.byBarcode, shopKey),
        byName: buildShopMap(raw?.byName, shopKey),
      };
      shopIndexCache.set(shopKey, cacheEntry);
      maybeLogShopMatchSummary(shopKey);
      notifyIndexListeners();
      return cacheEntry;
    } catch {
      shopIndexCache.set(shopKey, null);
      maybeLogShopMatchSummary(shopKey);
      notifyIndexListeners();
      return null;
    } finally {
      inFlightShopLoads.delete(shopKey);
    }
  })();

  inFlightShopLoads.set(shopKey, promise);
  return promise;
}

function getExplicitProductImage(product: OnlineImageProduct): string | null {
  const itemName = String(product.name || '');
  for (const candidate of [product.image, product.image_web, product.image_url]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      const trimmed = candidate.trim();
      const resolved = toUrl(trimmed);
      if (
        !hasOnlineImageFailed(resolved) &&
        isImageUrlSizeCompatible(itemName, resolved)
      ) {
        return trimmed;
      }
    }
  }
  return null;
}

export function getImage(product: OnlineImageProduct): string | null {
  // Always prefer explicit product hotlinks/public URLs first.
  // Only fall back to the repo image index when the item has no valid picture.
  const explicit = getExplicitProductImage(product);
  if (explicit) return explicit;

  const itemName = String(product.name || '');
  const isCandidateOk = (hit: string | undefined): hit is string => {
    if (!hit) return false;
    const resolved = toUrl(hit);
    return (
      !hasOnlineImageFailed(resolved) &&
      isImageUrlSizeCompatible(itemName, resolved)
    );
  };

  const shopKey = normalizeShopIndexKey(product.store ?? product.shop);
  const idx = shopKey ? shopIndexCache.get(shopKey) : undefined;

  if (idx) {
    const id = typeof product.id === 'string' ? product.id.trim() : '';
    if (id) {
      const byIdHit = idx.byId.get(id);
      if (isCandidateOk(byIdHit)) return byIdHit;
    }

    const barcode =
      typeof product.barcode === 'string' ? product.barcode.trim() : '';
    if (barcode) {
      const byBarcodeHit = idx.byBarcode.get(barcode);
      if (isCandidateOk(byBarcodeHit)) return byBarcodeHit;
    }

    if (Array.isArray(product.eans)) {
      for (const ean of product.eans) {
        const trimmedEan = typeof ean === 'string' ? ean.trim() : '';
        if (trimmedEan) {
          const eanHit = idx.byBarcode.get(trimmedEan);
          if (isCandidateOk(eanHit)) return eanHit;
        }
      }
    }

    const normalizedName = norm(product.name);
    if (normalizedName) {
      const byNameHit = idx.byName.get(normalizedName);
      if (isCandidateOk(byNameHit)) return byNameHit;
    }
  }

  return null;
}

export function hasOnlineImageFailed(url?: string | null): boolean {
  if (!url) return false;
  return failedImageUrls.has(url.trim());
}

export function markOnlineImageFailed(url?: string | null): void {
  const trimmed = String(url || '').trim();
  if (!trimmed || trimmed === PLACEHOLDER_PNG_URL) return;
  if (failedImageUrls.size >= 5000) {
    const oldest = failedImageUrls.values().next().value;
    if (oldest) failedImageUrls.delete(oldest);
  }
  failedImageUrls.add(trimmed);
}

export function resolveOnlineProductImageSrc(
  product: OnlineImageProduct
): string {
  const raw = getImage(product);
  if (!raw) return PLACEHOLDER_PNG_URL;
  const resolved = toUrl(raw);
  if (!resolved || hasOnlineImageFailed(resolved)) {
    return PLACEHOLDER_PNG_URL;
  }
  return resolved;
}

export function useOnlineProductImage(
  product: OnlineImageProduct,
  enabled = true
): string {
  const [, setVersion] = useState(0);
  const shopKey = normalizeShopIndexKey(product.store ?? product.shop);
  const paused = imageLookupPaused;

  useEffect(() => {
    if (!enabled || !shopKey) return;
    const unsubscribe = subscribeOnlineImageIndexes(() => {
      setVersion((v) => v + 1);
    });
    if (!paused && !getExplicitProductImage(product)) {
      observeShownShopProduct(product);
      void loadShopImageIndex(shopKey);
    }
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enabled,
    paused,
    shopKey,
    product.id,
    product.barcode,
    product.name,
    product.image,
    product.image_web,
    product.image_url,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    product.eans?.join('|') || '',
  ]);

  if (!enabled || paused) {
    return PLACEHOLDER_PNG_URL;
  }
  return resolveOnlineProductImageSrc(product);
}

export function resetOnlineImageIndexStateForTest(): void {
  shopIndexCache.clear();
  inFlightShopLoads.clear();
  seenProductsByShop.clear();
  loggedShops.clear();
  failedImageUrls.clear();
  imageLookupPaused = false;
}
