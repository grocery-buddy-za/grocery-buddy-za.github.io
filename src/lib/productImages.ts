import {useEffect, useState} from 'react';
import type {ShopKey} from '../types/grocery';
import {apiUrl, postApiJson, StaticBackendUnavailableError} from './api';

const STORAGE_KEY = 'gbza_hotlink_cache_v3';
const HIT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MISS_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours
const MAX_CACHE_ENTRIES = 1200;
const BATCH_DELAY_MS = 20;
const BATCH_CHUNK_SIZE = 15;

const PROXY_ALLOWLIST_HOSTS = new Set([
  'cdn-prd-02.pnp.co.za',
  'media.takealot.com',
  'promofomo.co.za',
  'www.promofomo.co.za',
  'www.makro.co.za',
  'rukmini1.flixcart.com',
  'rukmini2.flixcart.com',
  'images.openfoodfacts.org',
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

const PRIVATE_BRAND_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold|simple\s*truth|forage|housebrand|checkers|shoprite|spar|woolworths|w\.?lab|wbeauty|wcollection|medirite|makro)\b/i;

interface CacheRecord {
  url: string | null;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheRecord>();
const failedUrls = new Set<string>();
const inflightRequests = new Map<string, Promise<string | null>>();

let cacheHydrated = false;
let backendDisabled = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

interface QueuedLookup {
  key: string;
  store: ShopKey;
  name: string;
  resolve: (url: string | null) => void;
}

const pendingQueue = new Map<string, QueuedLookup>();

export function makeImageCacheKey(store: ShopKey, name: string): string {
  return `${store}:${name.toLowerCase().trim()}`;
}

export function isValidImageUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^(https?:\/\/|\/)/i.test(trimmed);
}

export function isImageBackendUnavailable(): boolean {
  return backendDisabled;
}

export function getProxyImageUrl(url: string): string | null {
  if (backendDisabled) return null;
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
      let count = 0;
      for (const [k, rec] of memoryCache.entries()) {
        if (rec.expiresAt > now) {
          obj[k] = rec;
          count++;
          if (count >= MAX_CACHE_ENTRIES) break;
        }
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota exceeded on localStorage
    }
  }, 400);
}

function setCachedEntry(key: string, url: string | null) {
  hydrateCache();
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, {
    url,
    expiresAt: Date.now() + (url ? HIT_TTL_MS : MISS_TTL_MS),
  });
  scheduleSaveCache();
}

export function markHotlinkFailed(url: string, cacheKey?: string) {
  failedUrls.add(url);
  if (cacheKey) {
    setCachedEntry(cacheKey, null);
  }
}

function cleanStaticSearchName(raw: string): string {
  return raw
    .replace(/[™®©]/g, '')
    .replace(/^medirite\+?[:\s-]+/i, '')
    .replace(/^(?:woolworths|checkers|shoprite|pick\s*n\s*pay|pnp|makro)\s+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:all variants|selected variants|assorted|per kg|buy any \d+|value pack|combo)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

async function queryStaticOpenFoodFactsFallback(name: string): Promise<string | null> {
  if (/\s\+\s/.test(name) || PRIVATE_BRAND_RE.test(name)) {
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
      {signal: AbortSignal.timeout(3500)}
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
      const cLower = hit.product_name.toLowerCase();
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
        const url = await queryStaticOpenFoodFactsFallback(entry.name);
        const safeUrl =
          isValidImageUrl(url) && !failedUrls.has(url) ? url : null;
        setCachedEntry(entry.key, safeUrl);
        entry.resolve(safeUrl);
      })
    );
  }
}

async function flushQueue() {
  flushTimer = null;
  if (pendingQueue.size === 0) return;

  const entries = Array.from(pendingQueue.values());
  pendingQueue.clear();

  if (backendDisabled) {
    await resolveEntriesViaStaticFallback(entries);
    return;
  }

  const chunks: QueuedLookup[][] = [];
  for (let i = 0; i < entries.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(entries.slice(i, i + BATCH_CHUNK_SIZE));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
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
          setCachedEntry(item.key, safeUrl);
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
    })
  );
}

export function resolveProductImage(
  store: ShopKey,
  name: string
): Promise<string | null> {
  hydrateCache();
  const key = makeImageCacheKey(store, name);
  const now = Date.now();
  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > now) {
    if (cached.url && failedUrls.has(cached.url)) {
      return Promise.resolve(null);
    }
    return Promise.resolve(cached.url);
  }

  const inflight = inflightRequests.get(key);
  if (inflight) return inflight;

  const promise = new Promise<string | null>((resolve) => {
    pendingQueue.set(key, {
      key,
      store,
      name,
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

export function useProductImage(
  name: string,
  store?: ShopKey,
  explicitImage?: string,
  skipLookup = false
): {
  imageUrl: string | null;
  cacheKey?: string;
} {
  const validExplicit =
    isValidImageUrl(explicitImage) && !failedUrls.has(explicitImage.trim())
      ? explicitImage.trim()
      : null;

  const cacheKey = store && name.trim() ? makeImageCacheKey(store, name) : undefined;

  const getInitial = (): string | null => {
    if (validExplicit) return validExplicit;
    if (!store || skipLookup || !cacheKey) return null;
    hydrateCache();
    const cached = memoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() && cached.url && !failedUrls.has(cached.url)) {
      return cached.url;
    }
    return null;
  };

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(getInitial);

  useEffect(() => {
    if (validExplicit) {
      setResolvedUrl(validExplicit);
      return;
    }
    if (!store || skipLookup || !name.trim()) {
      setResolvedUrl(null);
      return;
    }

    const immediate = getInitial();
    if (immediate) {
      setResolvedUrl(immediate);
      return;
    }

    let cancelled = false;
    void resolveProductImage(store, name).then((url) => {
      if (!cancelled) {
        setResolvedUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [name, store, validExplicit, skipLookup]);

  return {imageUrl: resolvedUrl, cacheKey};
}
