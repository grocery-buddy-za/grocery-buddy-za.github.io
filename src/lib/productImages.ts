import {useEffect, useState, useSyncExternalStore} from 'react';
import type {ShopKey} from '../types/grocery';
import {apiUrl} from './api';
import {
  hasCompetingStoreUrlHost,
  isGenericUnbrandedItemName,
  isImageUrlSizeCompatible,
  isPrivateStoreBrandName,
  isSizeAndPackCompatible,
  isSparOwnBrandName,
  makeBrandCacheKey,
  tokenizeHotlinkName,
} from './imageMatching';
import {
  buildRepoFallbackUrl,
  hideBrokenImage,
  imgUrl,
  isHostedProductImageUrl,
  PLACEHOLDER_IMAGE_URL,
  PRODUCT_IMAGES_BASE_URL,
  PRODUCT_IMAGES_HOST,
  resolveFallbackImageSrc,
  resolveProductImageSrc,
  rewriteLegacyProductImageUrl,
  SHOP_FOLDERS,
  swapToPlaceholderImage,
} from './imgUrl';

export {
  buildRepoFallbackUrl,
  hideBrokenImage,
  imgUrl,
  isHostedProductImageUrl,
  PLACEHOLDER_IMAGE_URL,
  PRODUCT_IMAGES_BASE_URL,
  PRODUCT_IMAGES_HOST,
  resolveFallbackImageSrc,
  resolveProductImageSrc,
  rewriteLegacyProductImageUrl,
  SHOP_FOLDERS,
  swapToPlaceholderImage,
};

const STORAGE_KEY = 'gbza_hotlink_cache_v8';
const STALE_STORAGE_KEYS = [
  'gbza_hotlink_cache_v3',
  'gbza_hotlink_cache_v5',
  'gbza_hotlink_cache_v6',
  'gbza_hotlink_cache_v7',
];
const DATA_SAVER_STORAGE_KEY = 'gb_za_data_saver_images_v1';
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_MEMORY_CACHE_ENTRIES = 35000;
const MAX_PERSISTED_CACHE_ENTRIES = 4000;
const MAX_SESSION_FAILED_URLS = 2000;

const PROXY_ALLOWLIST_HOSTS = new Set([
  'cdn-prd-02.pnp.co.za',
  'media.takealot.com',
  'promofomo.co.za',
  'www.promofomo.co.za',
  'www.makro.co.za',
  'www.dischem.co.za',
  'cdn.dischem.co.za',
  'clicks.co.za',
  'www.clicks.co.za',
  'cdn.clicks.co.za',
  'rukmini1.flixcart.com',
  'rukmini2.flixcart.com',
  'images.openfoodfacts.org',
  'images.openbeautyfacts.org',
  'catalog.sixty60.co.za',
  'cdn.sixty60.co.za',
  'www.checkers.co.za',
  'www.shoprite.co.za',
  'www.spar.co.za',
  'spar.co.za',
  'assets.woolworthsstatic.co.za',
  'www.woolworths.co.za',
  'media.guzzle.co.za',
  'my-catalogue.co.za',
  'eu.kimbicdn.com',
  PRODUCT_IMAGES_HOST,
  'shampollionn.github.io',
  'grocery-buddy-za.github.io',
  'pub-68ada4a1b5094bbe9709740628f15c68.r2.dev',
]);

interface CacheRecord {
  url: string | null;
  expiresAt: number;
  fromManifest?: boolean;
}

const memoryCache = new Map<string, CacheRecord>();
const brandCache = new Map<string, string>();
// Session-only failure memory so broken CDN URLs do not retry repeatedly within a session,
// while transient hiccups automatically recover on the next reload.
const sessionFailedUrls = new Set<string>();
const manifestListeners = new Set<() => void>();
const dataSaverListeners = new Set<() => void>();

let cacheHydrated = false;
let backendDisabled = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const storeManifestPromises = new Map<ShopKey, Promise<void>>();
const storeShardPromises = new Map<string, Promise<void>>();
const storeManifestLoaded = new Set<ShopKey>();
const storeShardLoaded = new Set<string>();
const brandManifestPromises = new Map<string, Promise<void>>();
let brandManifestPromise: Promise<void> | null = null;
let manifestLookupPaused = false;
let dataSaverState: boolean | null = null;

function readInitialDataSaver(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(DATA_SAVER_STORAGE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
    const conn = (
      navigator as Navigator & {connection?: {saveData?: boolean}}
    )?.connection;
    return conn?.saveData === true;
  } catch {
    return false;
  }
}

export function getDataSaverImages(): boolean {
  if (dataSaverState === null) {
    dataSaverState = readInitialDataSaver();
  }
  return dataSaverState;
}

export function setDataSaverImages(next: boolean): void {
  dataSaverState = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DATA_SAVER_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }
  for (const listener of dataSaverListeners) {
    listener();
  }
}

function subscribeDataSaver(listener: () => void): () => void {
  dataSaverListeners.add(listener);
  return () => {
    dataSaverListeners.delete(listener);
  };
}

export function useDataSaverImages(): boolean {
  return useSyncExternalStore(
    subscribeDataSaver,
    getDataSaverImages,
    () => false
  );
}

export function makeImageCacheKey(store: ShopKey, name: string): string {
  return `${store}:${name.toLowerCase().trim()}`;
}

export function isGenericOrPrivateItem(name: string): boolean {
  return isPrivateStoreBrandName(name) || isGenericUnbrandedItemName(name);
}

function isUrlSafeForProduct(
  url: string,
  name: string,
  store?: ShopKey
): boolean {
  if (!url) return false;
  if (!isImageUrlSizeCompatible(name, url)) return false;
  if (store && isGenericOrPrivateItem(name)) {
    if (hasCompetingStoreUrlHost(url, store)) return false;
  }
  return true;
}

function canUseSharedBrandCache(name: string): boolean {
  if (!name.trim() || isGenericOrPrivateItem(name)) return false;
  const nonSizeTokens = tokenizeHotlinkName(name).filter(
    (t) => !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
  );
  return nonSizeTokens.length >= 2;
}

export function isValidImageUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return true;
  return /\.(?:webp|png|jpe?g|gif|avif|svg)(?:[?#].*)?$/i.test(trimmed);
}

export function isOwnHostedImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (isHostedProductImageUrl(trimmed)) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'grocery-buddy-za.github.io' ||
      host === 'www.grocerybuddyza.co.za' ||
      host === 'grocerybuddyza.co.za'
    ) {
      return true;
    }
    if (
      typeof window !== 'undefined' &&
      host === window.location.hostname.toLowerCase()
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function hasImageFailed(url?: string | null): boolean {
  if (!url) return false;
  return sessionFailedUrls.has(url.trim());
}

export function clearSessionFailedImages(): void {
  sessionFailedUrls.clear();
}

export function isImageBackendUnavailable(): boolean {
  return backendDisabled;
}

export function getProxyImageUrl(url: string): string | null {
  if (backendDisabled) return null;
  if (isOwnHostedImageUrl(url)) return null;
  if (!/^https:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (!PROXY_ALLOWLIST_HOSTS.has(parsed.hostname)) return null;
    const proxied = apiUrl(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    return hasImageFailed(proxied) ? null : proxied;
  } catch {
    return null;
  }
}

export function getCanvasProxyImageUrl(url: string): string | null {
  if (backendDisabled) return null;
  if (!/^https:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (!PROXY_ALLOWLIST_HOSTS.has(parsed.hostname)) return null;
    const proxied = apiUrl(`/api/image-proxy?url=${encodeURIComponent(url)}`);
    return hasImageFailed(proxied) ? null : proxied;
  } catch {
    return null;
  }
}

/**
 * Always resolves Tier-1 direct HTTPS URL first with `referrerPolicy="no-referrer"`
 * before any fallback, keeping shopper views fast and zero-proxy-overhead.
 */
export function getPreferredImageSrc(url: string): {
  src: string;
  isProxied: boolean;
} {
  return {src: url, isProxied: false};
}

function hydrateCache() {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  const now = Date.now();
  try {
    for (const staleKey of STALE_STORAGE_KEYS) {
      window.localStorage.removeItem(staleKey);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheRecord>;
    for (const [k, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.expiresAt === 'number' && rec.expiresAt > now) {
        const colonIdx = k.indexOf(':');
        const storeKey =
          colonIdx > -1 ? (k.slice(0, colonIdx) as ShopKey) : undefined;
        const itemName = colonIdx > -1 ? k.slice(colonIdx + 1) : k;
        const normalizedUrl = rec.url
          ? resolveProductImageSrc(rec.url, storeKey)
          : null;
        if (rec.url && !normalizedUrl) continue;
        if (
          normalizedUrl &&
          !isUrlSafeForProduct(normalizedUrl, itemName, storeKey)
        ) {
          continue;
        }
        if (normalizedUrl && sessionFailedUrls.has(normalizedUrl)) continue;
        memoryCache.set(k, {url: normalizedUrl, expiresAt: rec.expiresAt});
        if (
          colonIdx > -1 &&
          normalizedUrl &&
          canUseSharedBrandCache(itemName) &&
          !isOwnHostedImageUrl(normalizedUrl)
        ) {
          const bk = makeBrandCacheKey(itemName);
          if (bk && !brandCache.has(bk)) {
            brandCache.set(bk, normalizedUrl);
          }
        }
      }
    }
  } catch {
    // Ignore corrupt localStorage entries
  }
}

function scheduleSaveCache() {
  if (typeof window === 'undefined' || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const now = Date.now();
      const dynamicEntries: Array<[string, CacheRecord]> = [];
      for (const [k, rec] of memoryCache.entries()) {
        if (!rec.fromManifest && rec.expiresAt > now && rec.url) {
          dynamicEntries.push([k, rec]);
        }
      }
      const start = Math.max(
        0,
        dynamicEntries.length - MAX_PERSISTED_CACHE_ENTRIES
      );
      const obj: Record<string, {url: string | null; expiresAt: number}> = {};
      for (let i = start; i < dynamicEntries.length; i++) {
        const [k, rec] = dynamicEntries[i];
        obj[k] = {url: rec.url, expiresAt: rec.expiresAt};
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota exceeded on localStorage
    }
  }, 500);
}

function setCachedEntry(key: string, url: string | null, persist = true) {
  hydrateCache();
  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  const now = Date.now();
  memoryCache.set(key, {
    url,
    expiresAt: now + HIT_TTL_MS,
  });
  if (persist) {
    scheduleSaveCache();
  }
}

function lookupCachedUrl(store: ShopKey, name: string): string | null {
  hydrateCache();
  const key = makeImageCacheKey(store, name);
  const now = Date.now();
  const exact = memoryCache.get(key);
  if (exact && exact.expiresAt > now && exact.url) {
    if (
      !sessionFailedUrls.has(exact.url) &&
      isUrlSafeForProduct(exact.url, name, store)
    ) {
      return exact.url;
    }
  }
  if (canUseSharedBrandCache(name)) {
    const bk = makeBrandCacheKey(name);
    if (bk && isSizeAndPackCompatible(name, bk)) {
      const shared = brandCache.get(bk);
      if (
        shared &&
        !sessionFailedUrls.has(shared) &&
        isUrlSafeForProduct(shared, name, store)
      ) {
        return shared;
      }
    }
  }
  return null;
}

function notifyManifestListeners() {
  for (const listener of manifestListeners) {
    listener();
  }
}

function ingestExactManifestEntries(exact?: Record<string, string>) {
  if (!exact) return;
  hydrateCache();
  const now = Date.now();
  const expiresAt = now + HIT_TTL_MS;
  for (const [k, url] of Object.entries(exact)) {
    const colonIdx = k.indexOf(':');
    const storeKey =
      colonIdx > -1 ? (k.slice(0, colonIdx) as ShopKey) : undefined;
    const itemName = colonIdx > -1 ? k.slice(colonIdx + 1) : k;
    const normalized = resolveProductImageSrc(url, storeKey);
    if (
      normalized &&
      !sessionFailedUrls.has(normalized) &&
      isUrlSafeForProduct(normalized, itemName, storeKey)
    ) {
      const existing = memoryCache.get(k);
      const isSparLinkedOverride =
        storeKey === 'spar' && !isSparOwnBrandName(itemName);
      if (
        !existing ||
        !existing.url ||
        existing.expiresAt <= now ||
        isSparLinkedOverride
      ) {
        if (
          isSparLinkedOverride &&
          existing?.url &&
          existing.url !== normalized
        ) {
          const bk = makeBrandCacheKey(itemName);
          if (bk && brandCache.get(bk) === existing.url) {
            brandCache.delete(bk);
          }
        }
        memoryCache.set(k, {
          url: normalized,
          expiresAt,
          fromManifest: true,
        });
      }
    }
  }
}

function ingestBrandManifestEntries(brand?: Record<string, string>) {
  if (!brand) return;
  hydrateCache();
  for (const [bk, url] of Object.entries(brand)) {
    if (!canUseSharedBrandCache(bk)) continue;
    const normalized = resolveProductImageSrc(url);
    if (
      normalized &&
      !isOwnHostedImageUrl(normalized) &&
      !sessionFailedUrls.has(normalized) &&
      isImageUrlSizeCompatible(bk, normalized)
    ) {
      brandCache.set(bk, normalized);
    }
  }
}

export function isProductImageManifestLookupPaused(): boolean {
  return manifestLookupPaused;
}

export function setProductImageManifestLookupPaused(paused: boolean): void {
  if (manifestLookupPaused === paused) return;
  manifestLookupPaused = paused;
  if (!paused) {
    notifyManifestListeners();
  }
}

export function getStoreManifestBucket(nameOrKey: string): string {
  const normalized = String(nameOrKey || '').toLowerCase().trim();
  const match = normalized.match(/[a-z0-9]/);
  if (!match) return '0';
  return /[a-z]/.test(match[0]) ? match[0] : '0';
}

export function preloadStoreProductImagesManifest(
  store: ShopKey,
  nameOrBucket?: string
): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();

  if (nameOrBucket) {
    const bucket = getStoreManifestBucket(nameOrBucket);
    const shardKey = `${store}:${bucket}`;
    const existingShard = storeShardPromises.get(shardKey);
    if (existingShard) return existingShard;

    const promise = (async () => {
      try {
        const res = await fetch(`/product-images-${store}-${bucket}.json`, {
          cache: 'default',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          exact?: Record<string, string>;
        };
        ingestExactManifestEntries(data.exact);
        notifyManifestListeners();
      } catch {
        // Optional sharded store manifest may not exist in offline/edge cases
      } finally {
        storeShardLoaded.add(shardKey);
        notifyManifestListeners();
      }
    })();

    storeShardPromises.set(shardKey, promise);
    return promise;
  }

  const existing = storeManifestPromises.get(store);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`/product-images-${store}.json`, {
        cache: 'default',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        exact?: Record<string, string>;
      };
      ingestExactManifestEntries(data.exact);
      notifyManifestListeners();
    } catch {
      // Optional per-store manifest may not exist in offline/edge cases
    } finally {
      storeManifestLoaded.add(store);
      notifyManifestListeners();
    }
  })();

  storeManifestPromises.set(store, promise);
  return promise;
}

export function isStoreManifestLoaded(store?: ShopKey, name?: string): boolean {
  if (!store) return true;
  if (storeManifestLoaded.has(store)) return true;
  if (name) {
    return storeShardLoaded.has(`${store}:${getStoreManifestBucket(name)}`);
  }
  return false;
}

export function getBrandManifestBucket(nameOrKey: string): string {
  const bk = makeBrandCacheKey(nameOrKey) || String(nameOrKey || '').toLowerCase().trim();
  const match = bk.match(/[a-z0-9]/);
  if (!match) return '0';
  return /[a-z]/.test(match[0]) ? match[0] : '0';
}

export function preloadBrandProductImagesManifest(bucket?: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const normalizedBucket = bucket
    ? getBrandManifestBucket(bucket)
    : undefined;

  if (normalizedBucket) {
    const existing = brandManifestPromises.get(normalizedBucket);
    if (existing) return existing;
    const promise = (async () => {
      try {
        const res = await fetch(`/product-images-brand-${normalizedBucket}.json`, {
          cache: 'default',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          brand?: Record<string, string>;
        };
        ingestBrandManifestEntries(data.brand);
        notifyManifestListeners();
      } catch {
        // Optional sharded brand manifest may not exist in offline/edge cases
      }
    })();
    brandManifestPromises.set(normalizedBucket, promise);
    return promise;
  }

  if (brandManifestPromise) return brandManifestPromise;

  brandManifestPromise = (async () => {
    try {
      const res = await fetch('/product-images-brand.json', {
        cache: 'default',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        brand?: Record<string, string>;
      };
      ingestBrandManifestEntries(data.brand);
      notifyManifestListeners();
    } catch {
      // Optional shared-brand manifest may not exist in offline/edge cases
    }
  })();

  return brandManifestPromise;
}

export function preloadProductImagesManifest(store?: ShopKey): Promise<void> {
  if (store) {
    return preloadStoreProductImagesManifest(store);
  }
  return preloadBrandProductImagesManifest();
}

export function resetProductImageManifestStateForTest(): void {
  storeManifestPromises.clear();
  storeShardPromises.clear();
  storeManifestLoaded.clear();
  storeShardLoaded.clear();
  brandManifestPromises.clear();
  brandManifestPromise = null;
  manifestLookupPaused = false;
  memoryCache.clear();
  brandCache.clear();
  sessionFailedUrls.clear();
  cacheHydrated = false;
}

export function markHotlinkFailed(url: string, cacheKey?: string) {
  const trimmed = url.trim();
  if (!trimmed) return;
  if (sessionFailedUrls.size >= MAX_SESSION_FAILED_URLS) {
    const oldest = sessionFailedUrls.values().next().value;
    if (oldest) sessionFailedUrls.delete(oldest);
  }
  sessionFailedUrls.add(trimmed);
  if (cacheKey) {
    const existing = memoryCache.get(cacheKey);
    if (existing?.url === trimmed) {
      setCachedEntry(cacheKey, null, false);
    }
  }
}

export function markImageBackendUnavailable(): void {
  backendDisabled = true;
}

/**
 * Ensures the warm static per-store product-image manifests are preloaded when
 * data-saver is off; never loads the monolithic 4.9MB manifest or live scraping endpoints.
 */
export function prefetchProductImages(
  items?: Array<{
    store?: ShopKey;
    name: string;
    image?: string;
    image_web?: string;
    image_url?: string;
  }>,
  _priority = true
): void {
  if (typeof window === 'undefined' || getDataSaverImages()) return;
  if (!items || items.length === 0) {
    void preloadBrandProductImagesManifest();
    return;
  }
  const stores = new Set<ShopKey>();
  let needsBrand = false;
  for (const item of items) {
    if (item.store) {
      stores.add(item.store);
    } else {
      needsBrand = true;
    }
  }
  for (const store of stores) {
    void preloadStoreProductImagesManifest(store);
  }
  if (needsBrand) {
    void preloadBrandProductImagesManifest();
  }
}

export function useProductImage(
  name: string,
  store?: ShopKey,
  explicitImage?: string,
  skipLookup = false,
  _priority = false
): {
  imageUrl: string | null;
  cacheKey?: string;
} {
  const resolvedExplicit = resolveProductImageSrc(explicitImage, store);
  const validExplicit =
    resolvedExplicit &&
    !hasImageFailed(resolvedExplicit) &&
    isUrlSafeForProduct(resolvedExplicit, name, store)
      ? resolvedExplicit
      : null;

  const cacheKey =
    store && name.trim() ? makeImageCacheKey(store, name) : undefined;

  const getImmediate = (): string | null => {
    if (validExplicit) return validExplicit;
    if (skipLookup || !name.trim()) return null;
    if (store) {
      return lookupCachedUrl(store, name);
    }
    if (canUseSharedBrandCache(name)) {
      hydrateCache();
      const bk = makeBrandCacheKey(name);
      if (bk && isSizeAndPackCompatible(name, bk)) {
        const shared = brandCache.get(bk);
        if (
          shared &&
          !hasImageFailed(shared) &&
          isUrlSafeForProduct(shared, name, store)
        ) {
          return shared;
        }
      }
    }
    return null;
  };

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(getImmediate);
  const [manifestTick, setManifestTick] = useState(0);

  useEffect(() => {
    if (skipLookup || validExplicit || !name.trim() || manifestLookupPaused) return;
    let active = true;
    const onManifest = () => setManifestTick((t) => t + 1);
    manifestListeners.add(onManifest);

    if (store) {
      void preloadStoreProductImagesManifest(store, name).then(() => {
        if (!active) return;
        if (!lookupCachedUrl(store, name) && canUseSharedBrandCache(name)) {
          void preloadBrandProductImagesManifest(getBrandManifestBucket(name));
        }
      });
    } else if (canUseSharedBrandCache(name)) {
      void preloadBrandProductImagesManifest(getBrandManifestBucket(name));
    }

    return () => {
      active = false;
      manifestListeners.delete(onManifest);
    };
  }, [skipLookup, validExplicit, name, store, manifestLookupPaused]);

  useEffect(() => {
    if (validExplicit) {
      setResolvedUrl(validExplicit);
      return;
    }
    if (skipLookup || !name.trim()) {
      setResolvedUrl(null);
      return;
    }
    setResolvedUrl(getImmediate());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, store, validExplicit, skipLookup, manifestTick]);

  return {imageUrl: resolvedUrl, cacheKey};
}

export function subscribeProductImagesManifest(
  listener: () => void
): () => void {
  manifestListeners.add(listener);
  return () => {
    manifestListeners.delete(listener);
  };
}

export interface ProductImageLookupCandidate {
  store?: ShopKey;
  name: string;
  explicitImages?: string[];
}

export function findProductImageUrls(
  candidates: ProductImageLookupCandidate[]
): string[] {
  hydrateCache();
  const urls: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (
    rawUrl: string | null | undefined,
    name: string,
    store?: ShopKey
  ) => {
    const resolved = resolveProductImageSrc(rawUrl, store);
    if (!resolved) return;
    if (seen.has(resolved) || hasImageFailed(resolved)) return;
    if (!isUrlSafeForProduct(resolved, name, store)) return;
    seen.add(resolved);
    urls.push(resolved);
  };

  for (const c of candidates) {
    if (!c.explicitImages) continue;
    for (const raw of c.explicitImages) {
      pushIfValid(raw, c.name, c.store);
    }
  }

  for (const c of candidates) {
    if (!c.store || !c.name.trim()) continue;
    const exact = memoryCache.get(makeImageCacheKey(c.store, c.name));
    if (exact && exact.expiresAt > Date.now() && exact.url) {
      pushIfValid(exact.url, c.name, c.store);
    }
  }

  for (const c of candidates) {
    if (!c.name.trim() || !canUseSharedBrandCache(c.name)) continue;
    const bk = makeBrandCacheKey(c.name);
    if (!bk || !isSizeAndPackCompatible(c.name, bk)) continue;
    const shared = brandCache.get(bk);
    if (shared) {
      pushIfValid(shared, c.name, c.store);
    }
  }

  return urls;
}

