import {useEffect, useState, useSyncExternalStore} from 'react';
import type {ShopKey} from '../types/grocery';
import {apiUrl, postApiJson, StaticBackendUnavailableError} from './api';
import {
  cleanHotlinkSearchTerm,
  isPrivateStoreBrandName,
  makeBrandCacheKey,
  tokenizeHotlinkName,
} from './imageMatching';

const STORAGE_KEY = 'gbza_hotlink_cache_v5';
const DATA_SAVER_STORAGE_KEY = 'gb_za_data_saver_images_v1';
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MISS_TTL_MS = 1000 * 60 * 15; // 15 minutes
const MAX_CACHE_ENTRIES = 5000;
const BATCH_DELAY_MS = 5;
const BATCH_CHUNK_SIZE = 10;
const MAX_CONCURRENT_STREAMS = 4;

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
  'assets.woolworthsstatic.co.za',
  'www.woolworths.co.za',
  'media.guzzle.co.za',
  'my-catalogue.co.za',
  'eu.kimbicdn.com',
]);

// Hosts that enforce strict Referer/CORS hotlink protection in browsers:
// go directly through /api/image-proxy to avoid failing a direct <img> request first.
const PROXY_FIRST_HOSTS = new Set([
  'www.makro.co.za',
  'www.dischem.co.za',
  'cdn.dischem.co.za',
  'clicks.co.za',
  'www.clicks.co.za',
  'cdn.clicks.co.za',
  'rukmini1.flixcart.com',
  'rukmini2.flixcart.com',
  'catalog.sixty60.co.za',
  'cdn.sixty60.co.za',
  'www.checkers.co.za',
  'www.shoprite.co.za',
  'assets.woolworthsstatic.co.za',
  'www.woolworths.co.za',
  'media.guzzle.co.za',
  'my-catalogue.co.za',
  'eu.kimbicdn.com',
]);

interface CacheRecord {
  url: string | null;
  expiresAt: number;
}

interface QueuedLookup {
  key: string;
  store: ShopKey;
  name: string;
  priority: boolean;
  resolve: (url: string | null) => void;
}

const memoryCache = new Map<string, CacheRecord>();
const brandCache = new Map<string, string>();
const failedUrls = new Set<string>();
const inflightRequests = new Map<string, Promise<string | null>>();
const pendingQueue = new Map<string, QueuedLookup>();
const manifestListeners = new Set<() => void>();
const dataSaverListeners = new Set<() => void>();

let cacheHydrated = false;
let backendDisabled = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let manifestLoadPromise: Promise<void> | null = null;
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
  if (next && pendingQueue.size > 0) {
    for (const item of pendingQueue.values()) {
      item.resolve(null);
    }
    pendingQueue.clear();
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

function canLookupWithoutStore(name: string): boolean {
  if (!name.trim() || isPrivateStoreBrandName(name)) return false;
  const nonSizeTokens = tokenizeHotlinkName(name).filter(
    (t) => !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
  );
  return nonSizeTokens.length >= 2;
}

export function isValidImageUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^(https?:\/\/|\/)/i.test(trimmed);
}

export function isOwnHostedImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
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
  return failedUrls.has(url.trim());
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
    return failedUrls.has(proxied) ? null : proxied;
  } catch {
    return null;
  }
}

export function getPreferredImageSrc(
  url: string,
  bypassProxy = false
): {
  src: string;
  isProxied: boolean;
} {
  if (
    !bypassProxy &&
    !isOwnHostedImageUrl(url) &&
    !backendDisabled &&
    /^https:\/\//i.test(url)
  ) {
    try {
      const parsed = new URL(url);
      if (PROXY_FIRST_HOSTS.has(parsed.hostname)) {
        const proxied = getProxyImageUrl(url);
        if (proxied) {
          return {src: proxied, isProxied: true};
        }
      }
    } catch {
      // fall back to direct url
    }
  }
  return {src: url, isProxied: false};
}

function hydrateCache() {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheRecord>;
    const now = Date.now();
    for (const [k, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.expiresAt === 'number' && rec.expiresAt > now) {
        memoryCache.set(k, rec);
        const colonIdx = k.indexOf(':');
        if (rec.url && colonIdx > -1) {
          const itemName = k.slice(colonIdx + 1);
          if (!isPrivateStoreBrandName(itemName)) {
            const bk = makeBrandCacheKey(itemName);
            if (bk && !brandCache.has(bk)) {
              brandCache.set(bk, rec.url);
            }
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
      const obj: Record<string, CacheRecord> = {};
      const entries = Array.from(memoryCache.entries());
      const start = Math.max(0, entries.length - MAX_CACHE_ENTRIES);
      for (let i = start; i < entries.length; i++) {
        const [k, rec] = entries[i];
        if (rec.expiresAt > now) {
          obj[k] = rec;
        }
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota exceeded on localStorage
    }
  }, 400);
}

function setCachedEntry(
  key: string,
  url: string | null,
  nameForBrand?: string,
  persist = true
) {
  hydrateCache();
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, {
    url,
    expiresAt: Date.now() + (url ? HIT_TTL_MS : MISS_TTL_MS),
  });
  if (url && nameForBrand && !isPrivateStoreBrandName(nameForBrand)) {
    const bk = makeBrandCacheKey(nameForBrand);
    if (bk) {
      brandCache.set(bk, url);
    }
  }
  if (persist) {
    scheduleSaveCache();
  }
}

function lookupCachedUrl(store: ShopKey, name: string): string | null {
  hydrateCache();
  const key = makeImageCacheKey(store, name);
  const now = Date.now();
  const exact = memoryCache.get(key);
  if (exact && exact.expiresAt > now) {
    if (exact.url && !failedUrls.has(exact.url)) {
      return exact.url;
    }
    if (exact.url === null) {
      return null;
    }
  }
  if (!isPrivateStoreBrandName(name)) {
    const bk = makeBrandCacheKey(name);
    if (bk) {
      const shared = brandCache.get(bk);
      if (shared && !failedUrls.has(shared)) {
        return shared;
      }
    }
  }
  return null;
}

function hasFreshCacheEntry(store: ShopKey, name: string): boolean {
  hydrateCache();
  const key = makeImageCacheKey(store, name);
  const now = Date.now();
  const exact = memoryCache.get(key);
  if (exact && exact.expiresAt > now) {
    if (!exact.url || !failedUrls.has(exact.url)) {
      return true;
    }
  }
  if (!isPrivateStoreBrandName(name)) {
    const bk = makeBrandCacheKey(name);
    if (bk) {
      const shared = brandCache.get(bk);
      if (shared && !failedUrls.has(shared)) {
        return true;
      }
    }
  }
  return false;
}

export function preloadProductImagesManifest(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (manifestLoadPromise) return manifestLoadPromise;

  manifestLoadPromise = (async () => {
    try {
      const res = await fetch('/product-images.json', {cache: 'default'});
      if (!res.ok) return;
      const data = (await res.json()) as {
        exact?: Record<string, string>;
        brand?: Record<string, string>;
      };
      hydrateCache();
      const now = Date.now();
      const expiresAt = now + HIT_TTL_MS;
      if (data.brand) {
        for (const [bk, url] of Object.entries(data.brand)) {
          if (isValidImageUrl(url) && !failedUrls.has(url)) {
            brandCache.set(bk, url);
          }
        }
      }
      if (data.exact) {
        for (const [k, url] of Object.entries(data.exact)) {
          if (isValidImageUrl(url) && !failedUrls.has(url)) {
            const existing = memoryCache.get(k);
            if (!existing || !existing.url || existing.expiresAt <= now) {
              memoryCache.set(k, {url, expiresAt});
            }
          }
        }
      }
      for (const listener of manifestListeners) {
        listener();
      }
    } catch {
      // Optional warm manifest may not exist in dev/offline edge cases
    }
  })();

  return manifestLoadPromise;
}

export function markHotlinkFailed(url: string, cacheKey?: string) {
  failedUrls.add(url);
  if (cacheKey) {
    setCachedEntry(cacheKey, null);
  }
}

function cleanStaticSearchName(raw: string): string {
  return cleanHotlinkSearchTerm(raw, false, true).slice(0, 60);
}

async function queryStaticOpenFoodFactsFallback(name: string): Promise<string | null> {
  if (/\s\+\s/.test(name) || isPrivateStoreBrandName(name)) {
    return null;
  }
  const cleaned = cleanStaticSearchName(name);
  if (cleaned.length < 3) return null;

  const qTokens = cleaned
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+(?:g|kg|ml|l|ℓ|pk|s)?$/i.test(t));
  if (!qTokens.length) return null;

  try {
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(cleaned)}&page_size=5`,
      {signal: AbortSignal.timeout(2500)}
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hits?: Array<{
        product_name?: string;
        image_front_url?: string;
        image_front_small_url?: string;
        image_url?: string;
      }>;
    };
    for (const hit of data.hits || []) {
      const candidate =
        hit.image_front_url || hit.image_front_small_url || hit.image_url;
      if (
        !hit.product_name ||
        !candidate ||
        !/^https:\/\/images\.openfoodfacts\.org\//i.test(candidate)
      ) {
        continue;
      }
      const cLower = hit.product_name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!cLower.includes(qTokens[0])) continue;
      const hits = qTokens.filter((t) => cLower.includes(t)).length;
      if (hits >= Math.min(2, qTokens.length) && hits / qTokens.length >= 0.55) {
        return candidate;
      }
    }
  } catch {
    // Offline or timeout — fall back silently to SVG tile
  }
  return null;
}

async function queryStaticOpenBeautyFactsFallback(name: string): Promise<string | null> {
  if (/\s\+\s/.test(name) || isPrivateStoreBrandName(name)) {
    return null;
  }
  const cleaned = cleanStaticSearchName(name);
  if (cleaned.length < 3) return null;

  const qTokens = cleaned
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+(?:g|kg|ml|l|ℓ|pk|s)?$/i.test(t));
  if (!qTokens.length) return null;

  try {
    const res = await fetch(
      `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
        cleaned
      )}&search_simple=1&action=process&json=1&page_size=5`,
      {signal: AbortSignal.timeout(2500)}
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      products?: Array<{
        product_name?: string;
        image_front_url?: string;
        image_front_small_url?: string;
        image_url?: string;
      }>;
    };
    for (const hit of data.products || []) {
      const candidate =
        hit.image_front_url || hit.image_front_small_url || hit.image_url;
      if (
        !hit.product_name ||
        !candidate ||
        !/^https:\/\/images\.openbeautyfacts\.org\//i.test(candidate)
      ) {
        continue;
      }
      const cLower = hit.product_name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!cLower.includes(qTokens[0])) continue;
      const hits = qTokens.filter((t) => cLower.includes(t)).length;
      if (hits >= Math.min(2, qTokens.length) && hits / qTokens.length >= 0.55) {
        return candidate;
      }
    }
  } catch {
    // Offline or timeout — fall back silently to SVG tile
  }
  return null;
}

async function resolveEntriesViaStaticFallback(entries: QueuedLookup[]) {
  const CONCURRENCY = 4;
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const slice = entries.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async (entry) => {
        const isPharmacy = entry.store === 'dischem' || entry.store === 'clicks';
        const url = isPharmacy
          ? (await queryStaticOpenBeautyFactsFallback(entry.name)) ||
            (await queryStaticOpenFoodFactsFallback(entry.name))
          : (await queryStaticOpenFoodFactsFallback(entry.name)) ||
            (await queryStaticOpenBeautyFactsFallback(entry.name));
        const safeUrl =
          isValidImageUrl(url) && !failedUrls.has(url) ? url : null;
        setCachedEntry(entry.key, safeUrl, entry.name);
        entry.resolve(safeUrl);
      })
    );
  }
}

async function resolveChunkViaJsonFallback(chunk: QueuedLookup[]) {
  try {
    const response = await postApiJson<{
      images?: Record<string, string | null>;
    }>('/api/product-images', {
      items: chunk.map((c) => ({
        key: c.key,
        store: c.store,
        name: c.name,
      })),
    });

    const resolvedMap = response?.images || {};
    for (const item of chunk) {
      const candidate = resolvedMap[item.key] ?? null;
      const safeUrl =
        isValidImageUrl(candidate) && !failedUrls.has(candidate)
          ? candidate
          : null;
      setCachedEntry(item.key, safeUrl, item.name);
      item.resolve(safeUrl);
    }
  } catch (err) {
    if (err instanceof StaticBackendUnavailableError) {
      backendDisabled = true;
      await resolveEntriesViaStaticFallback(chunk);
      return;
    }
    for (const item of chunk) {
      item.resolve(null);
    }
  }
}

async function processStreamChunk(chunk: QueuedLookup[]) {
  const itemByKey = new Map<string, QueuedLookup>();
  const unresolvedKeys = new Set<string>();
  for (const item of chunk) {
    itemByKey.set(item.key, item);
    unresolvedKeys.add(item.key);
  }

  try {
    const res = await fetch(apiUrl('/api/product-images-stream'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        items: chunk.map((c) => ({
          key: c.key,
          store: c.store,
          name: c.name,
        })),
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw new StaticBackendUnavailableError();
    }

    if (!res.ok || !res.body) {
      await resolveChunkViaJsonFallback(chunk);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const parsed = JSON.parse(trimmed) as {
          key?: string;
          url?: string | null;
        };
        if (!parsed.key) return;
        const item = itemByKey.get(parsed.key);
        if (!item || !unresolvedKeys.has(parsed.key)) return;
        unresolvedKeys.delete(parsed.key);
        const safeUrl =
          isValidImageUrl(parsed.url) && !failedUrls.has(parsed.url)
            ? parsed.url
            : null;
        setCachedEntry(item.key, safeUrl, item.name);
        item.resolve(safeUrl);
      } catch {
        // Ignore malformed partial line
      }
    };

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      let newlineIdx = buffer.indexOf('\n');
      while (newlineIdx !== -1) {
        handleLine(buffer.slice(0, newlineIdx));
        buffer = buffer.slice(newlineIdx + 1);
        newlineIdx = buffer.indexOf('\n');
      }
    }
    if (buffer.trim()) {
      handleLine(buffer);
    }

    for (const remainingKey of unresolvedKeys) {
      const item = itemByKey.get(remainingKey);
      if (item) {
        setCachedEntry(item.key, null, item.name);
        item.resolve(null);
      }
    }
  } catch (err) {
    if (err instanceof StaticBackendUnavailableError) {
      backendDisabled = true;
      await resolveEntriesViaStaticFallback(
        chunk.filter((item) => unresolvedKeys.has(item.key))
      );
      return;
    }
    const remaining = chunk.filter((item) => unresolvedKeys.has(item.key));
    if (remaining.length > 0) {
      await resolveChunkViaJsonFallback(remaining);
    }
  }
}

async function flushQueue() {
  flushTimer = null;
  if (pendingQueue.size === 0) return;

  const entries = Array.from(pendingQueue.values()).sort((a, b) =>
    a.priority === b.priority ? 0 : a.priority ? -1 : 1
  );
  pendingQueue.clear();

  if (backendDisabled) {
    await resolveEntriesViaStaticFallback(entries);
    return;
  }

  const chunks: QueuedLookup[][] = [];
  for (let i = 0; i < entries.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(entries.slice(i, i + BATCH_CHUNK_SIZE));
  }

  let cursor = 0;
  const workerCount = Math.min(MAX_CONCURRENT_STREAMS, chunks.length);
  await Promise.all(
    Array.from({length: workerCount}, async () => {
      while (cursor < chunks.length) {
        const nextChunk = chunks[cursor++];
        if (nextChunk) {
          await processStreamChunk(nextChunk);
        }
      }
    })
  );
}

export function resolveProductImage(
  store: ShopKey,
  name: string,
  priority = false
): Promise<string | null> {
  if (hasFreshCacheEntry(store, name)) {
    return Promise.resolve(lookupCachedUrl(store, name));
  }

  const key = makeImageCacheKey(store, name);
  const inflight = inflightRequests.get(key);
  if (inflight) {
    if (priority) {
      const queued = pendingQueue.get(key);
      if (queued) queued.priority = true;
    }
    return inflight;
  }

  const promise = new Promise<string | null>((resolve) => {
    pendingQueue.set(key, {
      key,
      store,
      name,
      priority,
      resolve: (url) => {
        inflightRequests.delete(key);
        resolve(url);
      },
    });
    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        void flushQueue();
      }, BATCH_DELAY_MS);
    }
  });

  inflightRequests.set(key, promise);
  return promise;
}

export function prefetchProductImages(
  items: Array<{
    store: ShopKey;
    name: string;
    image?: string;
    image_web?: string;
    image_url?: string;
  }>,
  priority = true
): void {
  if (typeof window === 'undefined' || getDataSaverImages()) return;
  for (const item of items) {
    if (
      isValidImageUrl(item.image_web) ||
      isValidImageUrl(item.image_url) ||
      isValidImageUrl(item.image)
    ) {
      continue;
    }
    if (!hasFreshCacheEntry(item.store, item.name)) {
      void resolveProductImage(item.store, item.name, priority);
    }
  }
}

export function useProductImage(
  name: string,
  store?: ShopKey,
  explicitImage?: string,
  skipLookup = false,
  priority = false
): {
  imageUrl: string | null;
  cacheKey?: string;
} {
  const validExplicit =
    isValidImageUrl(explicitImage) && !failedUrls.has(explicitImage.trim())
      ? explicitImage.trim()
      : null;

  const effectiveStore: ShopKey | undefined =
    store ?? (canLookupWithoutStore(name) ? 'pnp' : undefined);

  const cacheKey =
    effectiveStore && name.trim()
      ? makeImageCacheKey(effectiveStore, name)
      : undefined;

  const getImmediate = (): string | null => {
    if (validExplicit) return validExplicit;
    if (skipLookup) return null;
    if (effectiveStore && cacheKey) {
      return lookupCachedUrl(effectiveStore, name);
    }
    if (!store && name.trim() && !isPrivateStoreBrandName(name)) {
      const bk = makeBrandCacheKey(name);
      if (bk) {
        const shared = brandCache.get(bk);
        if (shared && !failedUrls.has(shared)) return shared;
      }
    }
    return null;
  };

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(getImmediate);
  const [manifestTick, setManifestTick] = useState(0);

  useEffect(() => {
    if (skipLookup || validExplicit || !name.trim()) return;
    const onManifest = () => setManifestTick((t) => t + 1);
    manifestListeners.add(onManifest);
    return () => {
      manifestListeners.delete(onManifest);
    };
  }, [skipLookup, validExplicit, name]);

  useEffect(() => {
    if (validExplicit) {
      setResolvedUrl(validExplicit);
      return;
    }
    if (skipLookup || !name.trim()) {
      setResolvedUrl(null);
      return;
    }

    const immediate = getImmediate();
    if (immediate) {
      setResolvedUrl(immediate);
      return;
    }

    if (!effectiveStore) {
      setResolvedUrl(null);
      return;
    }

    let cancelled = false;
    void resolveProductImage(effectiveStore, name, priority).then((url) => {
      if (!cancelled) {
        setResolvedUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [name, store, effectiveStore, validExplicit, skipLookup, priority, manifestTick]);

  return {imageUrl: resolvedUrl, cacheKey};
}
