import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';
import {GoogleGenAI, Type} from '@google/genai';
import {createProxyMiddleware} from 'http-proxy-middleware';
import {
  cleanHotlinkSearchTerm,
  isPrivateStoreBrandName,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
} from './src/lib/imageMatching';
import {
  buildLocalIndexLookup,
  extractHashFromLocalValue,
  mapUrlToLocalIndexAsset,
  type LocalIndexLookup,
} from './src/lib/imageIndexes';
import {sanitizeGeneratedCaptions} from './src/lib/contentPost';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
// Models are tried in order. Override with GEMINI_MODELS="modelA,modelB,modelC".
const MODEL_NAMES = (
  process.env.GEMINI_MODELS ||
  'gemini-4-hydrogen,gemini-2.5-flash,gemini-2.5-flash-lite'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isBusyError = (err: unknown) =>
  /503|UNAVAILABLE|overloaded|high demand|429|RESOURCE_EXHAUSTED|404|NOT_FOUND/i.test(
    err instanceof Error ? err.message : String(err),
  );

// Retries each model with backoff on "busy" errors, then falls back to the next model.
async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
) {
  let lastErr: unknown;
  for (const model of MODEL_NAMES) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await ai.models.generateContent({...params, model});
      } catch (err) {
        lastErr = err;
        if (!isBusyError(err)) throw err;
        const raw = err instanceof Error ? err.message : String(err);
        if (/404|NOT_FOUND/i.test(raw)) break; // bad model name: skip to next model
        await sleep(1000 * 2 ** attempt); // 1s, 2s, 4s
      }
    }
  }
  throw lastErr;
}

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const mealPlanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    planTitle: {
      type: Type.STRING,
      description: 'Short, warm title for the meal plan (max 8 words).',
    },
    summary: {
      type: Type.STRING,
      description:
        'Two-sentence overview explaining how the plan uses existing pantry items.',
    },
    estimatedSavingsNote: {
      type: Type.STRING,
      description:
        'Practical South African note on how much waste or top-up shopping is saved.',
    },
    buddyReply: {
      type: Type.STRING,
      description:
        'Friendly conversational reply when refining an existing plan, or short tip for a fresh plan.',
    },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayLabel: {
            type: Type.STRING,
            description: 'Day label like "Day 1 · Monday" or "Day 1".',
          },
          meals: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                slot: {
                  type: Type.STRING,
                  description: 'One of Breakfast, Lunch, Dinner, or Snack.',
                },
                title: {
                  type: Type.STRING,
                  description: 'Descriptive, appetizing meal name.',
                },
                prepMinutes: {
                  type: Type.INTEGER,
                  description: 'Estimated total prep and cook minutes.',
                },
                description: {
                  type: Type.STRING,
                  description: 'Short 1-sentence appetizing description.',
                },
                pantryIngredientsUsed: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description:
                    'Ingredients from the user pantry used in this meal.',
                },
                missingIngredients: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description:
                    'Additional ingredients not in the pantry (keep minimal, or empty array if pantry covers everything).',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description: '3 to 4 concise preparation steps.',
                },
              },
              required: [
                'slot',
                'title',
                'prepMinutes',
                'description',
                'pantryIngredientsUsed',
                'missingIngredients',
                'steps',
              ],
            },
          },
        },
        required: ['dayLabel', 'meals'],
      },
    },
    consolidatedShoppingList: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item: {
            type: Type.STRING,
            description:
              'Simple grocery search term suitable for Checkers/Pick n Pay/Shoprite/Woolworths/Makro/Dis-Chem/Clicks matching (e.g. "onions", "tomato paste", "garlic").',
          },
          reason: {
            type: Type.STRING,
            description: 'Which meal(s) need this item.',
          },
        },
        required: ['item', 'reason'],
      },
    },
  },
  required: [
    'planTitle',
    'summary',
    'estimatedSavingsNote',
    'buddyReply',
    'days',
    'consolidatedShoppingList',
  ],
};

const platformCaptionSchema = {
  type: Type.OBJECT,
  properties: {
    hook: {
      type: Type.STRING,
      description:
        'Scroll-stopping opening hook (max 14 words, no fake savings, Rands only if price mentioned).',
    },
    caption: {
      type: Type.STRING,
      description:
        'Short post caption in friendly South African voice, using ONLY the exact store prices provided, Rands (R), one clear CTA to www.grocerybuddyza.co.za, and max 4 hashtags.',
    },
  },
  required: ['hook', 'caption'],
};

const contentCaptionsResponseSchema = {
  type: Type.OBJECT,
  properties: {
    facebook: platformCaptionSchema,
    instagram: platformCaptionSchema,
    tiktok: platformCaptionSchema,
  },
  required: ['facebook', 'instagram', 'tiktok'],
};

function parseGeminiError(err: unknown): {status: number; message: string} {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not be verified. Please check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota reached. Please wait a moment and try again.',
    };
  }
  if (/503|UNAVAILABLE|high demand/i.test(raw)) {
    return {
      status: 503,
      message: 'The AI is very busy right now. Please try again in a minute.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate meal plan. Please try again.',
  };
}

type HotlinkStore = 'checkers' | 'pnp' | 'shoprite' | 'woolworths' | 'makro' | 'dischem' | 'clicks';

interface CachedHotlinkEntry {
  url: string | null;
  expiresAt: number;
}

const HOTLINK_CACHE = new Map<string, CachedHotlinkEntry>();
const BRAND_HOTLINK_CACHE = new Map<string, CachedHotlinkEntry>();
const HOTLINK_INFLIGHT = new Map<string, Promise<string | null>>();
const HOTLINK_STORE_BLOCKED_UNTIL: Partial<Record<HotlinkStore | 'promofomo' | 'makro_web', number>> = {};
const HOTLINK_HIT_TTL_MS = 1000 * 60 * 60 * 24;
const HOTLINK_MANIFEST_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const HOTLINK_MISS_TTL_MS = 1000 * 60 * 30;
const HOTLINK_BLOCK_COOLDOWN_MS = 1000 * 60 * 10;
const HOTLINK_CACHE_MAX = 15000;
const HOTLINK_CACHE_DISK_PATH = '/tmp/gbza-hotlink-cache-v5.json';
let hotlinkCacheSaveTimer: ReturnType<typeof setTimeout> | null = null;
let hotlinkCacheLoaded = false;
let localIndexLookup: LocalIndexLookup = buildLocalIndexLookup({}, {});

const ALLOWED_IMAGE_PROXY_HOSTS = new Set([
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

async function ensureHotlinkCacheLoaded() {
  if (hotlinkCacheLoaded) return;
  hotlinkCacheLoaded = true;
  const manifestExpiresAt = Date.now() + HOTLINK_MANIFEST_TTL_MS;
  const availableImgUrls = new Set<string>();
  const wooliesHashes = new Set<string>();
  const checkersHashes = new Set<string>();

  try {
    const [woolDir, checkersDir] = await Promise.all([
      fs.readdir(path.join(__dirname, 'public', 'img', 'woolies')).catch(() => []),
      fs.readdir(path.join(__dirname, 'public', 'img', 'checkers')).catch(() => []),
    ]);
    for (const file of woolDir) {
      const lower = file.toLowerCase();
      availableImgUrls.add(`/img/woolies/${lower}`);
      const hash = extractHashFromLocalValue(lower);
      if (hash) wooliesHashes.add(hash);
    }
    for (const file of checkersDir) {
      const lower = file.toLowerCase();
      availableImgUrls.add(`/img/checkers/${lower}`);
      const hash = extractHashFromLocalValue(lower);
      if (hash) checkersHashes.add(hash);
    }
  } catch {
    // Optional local img directories
  }

  const isUsableResolvedUrl = (url: string | null | undefined): url is string => {
    if (!url || typeof url !== 'string') return false;
    if (url.startsWith('/img/')) {
      return availableImgUrls.has(url.toLowerCase());
    }
    return /^https:\/\//i.test(url);
  };

  try {
    const [woolRaw, checkersRaw] = await Promise.all([
      fs
        .readFile(
          path.join(__dirname, 'public/assets/aistudio/images_index_6bbad947.json'),
          'utf8'
        )
        .catch(() => '{}'),
      fs
        .readFile(
          path.join(__dirname, 'public/assets/aistudio/images_index_c90e93ea.json'),
          'utf8'
        )
        .catch(() => '{}'),
    ]);
    localIndexLookup = buildLocalIndexLookup(
      JSON.parse(woolRaw) as Record<string, string>,
      JSON.parse(checkersRaw) as Record<string, string>,
      {woolies: wooliesHashes, checkers: checkersHashes}
    );
  } catch {
    // Optional local asset indexes
  }
  try {
    const manifestRaw = await fs.readFile(
      path.join(__dirname, 'public', 'product-images.json'),
      'utf8'
    );
    const manifest = JSON.parse(manifestRaw) as {
      exact?: Record<string, string>;
      brand?: Record<string, string>;
    };
    if (manifest.brand) {
      for (const [bk, url] of Object.entries(manifest.brand)) {
        if (typeof url === 'string' && /^(?:https:\/\/|\/img\/)/i.test(url)) {
          const normalized = mapUrlToLocalIndexAsset(url, localIndexLookup) || url;
          if (!isUsableResolvedUrl(normalized)) continue;
          BRAND_HOTLINK_CACHE.set(bk, {url: normalized, expiresAt: manifestExpiresAt});
        }
      }
    }
    if (manifest.exact) {
      for (const [k, url] of Object.entries(manifest.exact)) {
        if (typeof url === 'string' && /^(?:https:\/\/|\/img\/)/i.test(url)) {
          const normalized = mapUrlToLocalIndexAsset(url, localIndexLookup) || url;
          if (!isUsableResolvedUrl(normalized)) continue;
          HOTLINK_CACHE.set(k, {url: normalized, expiresAt: manifestExpiresAt});
        }
      }
    }
  } catch {
    // Manifest optional
  }
  try {
    const raw = await fs.readFile(HOTLINK_CACHE_DISK_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, CachedHotlinkEntry>;
    const now = Date.now();
    let prunedStaleDiskEntry = false;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
        if (HOTLINK_CACHE.has(k) && !v.url) continue;
        const normalizedUrl = v.url
          ? mapUrlToLocalIndexAsset(v.url, localIndexLookup) || v.url
          : null;
        if (normalizedUrl && !isUsableResolvedUrl(normalizedUrl)) {
          prunedStaleDiskEntry = true;
          continue;
        }
        HOTLINK_CACHE.set(k, {url: normalizedUrl, expiresAt: v.expiresAt});
        const colonIdx = k.indexOf(':');
        if (normalizedUrl && colonIdx > -1) {
          const itemName = k.slice(colonIdx + 1);
          if (!isPrivateStoreBrandName(itemName)) {
            const bk = makeBrandCacheKey(itemName);
            if (bk && !BRAND_HOTLINK_CACHE.has(bk)) {
              BRAND_HOTLINK_CACHE.set(bk, {
                url: normalizedUrl,
                expiresAt: v.expiresAt,
              });
            }
          }
        }
      }
    }
    if (prunedStaleDiskEntry) {
      scheduleHotlinkDiskFlush();
    }
  } catch {
    // Cache file may not exist yet
  }
}

function scheduleHotlinkDiskFlush() {
  if (hotlinkCacheSaveTimer) return;
  hotlinkCacheSaveTimer = setTimeout(() => {
    hotlinkCacheSaveTimer = null;
    const now = Date.now();
    const out: Record<string, CachedHotlinkEntry> = {};
    let count = 0;
    for (const [k, v] of HOTLINK_CACHE.entries()) {
      if (v.expiresAt > now) {
        out[k] = v;
        count++;
        if (count >= HOTLINK_CACHE_MAX) break;
      }
    }
    void fs.writeFile(HOTLINK_CACHE_DISK_PATH, JSON.stringify(out)).catch(() => {});
  }, 1500);
}

function firstValidHotlink(
  tasks: Array<Promise<string | null>>
): Promise<string | null> {
  if (tasks.length === 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    let remaining = tasks.length;
    let settled = false;
    for (const p of tasks) {
      p.then(
        (url) => {
          if (!settled && url) {
            settled = true;
            resolve(url);
            return;
          }
          remaining--;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        },
        () => {
          remaining--;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        }
      );
    }
  });
}

async function queryPnpHotlink(
  productName: string,
  targetStore: HotlinkStore,
  compactMode = false
): Promise<string | null> {
  const term = cleanHotlinkSearchTerm(productName, compactMode, targetStore !== 'pnp');
  if (term.length < 3) return null;
  try {
    const apiUrl = `https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/suggestions?term=${encodeURIComponent(
      term
    )}&max=6&storeCode=WC21&fields=FULL`;
    const res = await fetch(apiUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'GroceryBuddyZA/1.0',
      },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      products?: Array<{
        name?: string;
        images?: Array<{url?: string; format?: string}>;
      }>;
    };
    const candidates = data.products || [];
    const match = candidates.find(
      (p) =>
        p?.name &&
        p?.images?.[0]?.url &&
        /^https:\/\//i.test(p.images[0].url) &&
        isStrictHotlinkMatch(productName, p.name, targetStore, 'pnp')
    );
    return match?.images?.[0]?.url || null;
  } catch {
    return null;
  }
}

async function queryPromoFomoHotlink(
  productName: string,
  targetStore: HotlinkStore,
  compactMode = false
): Promise<string | null> {
  const blockedUntil = HOTLINK_STORE_BLOCKED_UNTIL.promofomo || 0;
  if (Date.now() < blockedUntil) return null;

  const term = compactMode
    ? cleanHotlinkSearchTerm(productName, true, true)
    : cleanHotlinkSearchTerm(productName, false, true);
  if (term.length < 3) return null;

  try {
    const res = await fetch('https://promofomo.co.za/search', {
      method: 'POST',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: 'https://promofomo.co.za/',
      },
      body: `search=${encodeURIComponent(term)}`,
      signal: AbortSignal.timeout(1500),
    });
    if (res.status === 403 || res.status === 429) {
      HOTLINK_STORE_BLOCKED_UNTIL.promofomo = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    const cards = [
      ...html.matchAll(
        /<a\s+href="\/product\/([^"]+)"\s+title="([^"]+)"[^>]*>\s*<img\s+src="([^"]+)"/gi
      ),
    ]
      .filter((m) => !/no[-_]?image[-_]?available|placeholder/i.test(m[3]))
      .map((m) => ({
        cardStore: m[1].split('/')[0].toLowerCase(),
        title: m[2].replace(/\s*\(\d+\)\s*$/, '').trim(),
        img: m[3].startsWith('http')
          ? m[3].replace('/thumbs/', '/')
          : `https://promofomo.co.za${m[3].replace('/thumbs/', '/')}`,
      }));

    const sorted = [...cards].sort((a, b) => {
      const aSame = a.cardStore === targetStore ? 1 : 0;
      const bSame = b.cardStore === targetStore ? 1 : 0;
      return bSame - aSame;
    });

    const match = sorted.find((c) =>
      isStrictHotlinkMatch(productName, c.title, targetStore, c.cardStore)
    );
    return match ? match.img : null;
  } catch {
    HOTLINK_STORE_BLOCKED_UNTIL.promofomo = Date.now() + 1000 * 60 * 5;
    return null;
  }
}

async function queryMakroHotlink(
  productName: string,
  targetStore: HotlinkStore
): Promise<string | null> {
  const blockedUntil = HOTLINK_STORE_BLOCKED_UNTIL.makro_web || 0;
  if (Date.now() < blockedUntil) return null;

  const term = cleanHotlinkSearchTerm(productName, false, true);
  if (term.length < 3) return null;

  try {
    const res = await fetch(
      `https://www.makro.co.za/search?q=${encodeURIComponent(term)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(900),
      }
    );
    if (res.status === 403 || res.status === 429) {
      HOTLINK_STORE_BLOCKED_UNTIL.makro_web = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    if (/are you a human\?|captcha/i.test(html)) {
      HOTLINK_STORE_BLOCKED_UNTIL.makro_web = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
      return null;
    }
    const pairs = [
      ...html.matchAll(
        /<img[^>]+alt="([^"]{4,140})"[^>]+src="(https:\/\/(?:www\.makro\.co\.za\/asset\/rukmini|rukmini\d+\.flixcart\.com)\/[^"]+)"/gi
      ),
    ]
      .filter(
        (m) =>
          !m[2].includes('favicon') &&
          !m[2].includes('cart.png') &&
          !m[2].includes('d2r_truck')
      )
      .map((m) => ({
        title: m[1].replace(/&amp;/g, '&').trim(),
        img: m[2].replace(/&amp;/g, '&'),
      }));

    const match = pairs.find((p) =>
      isStrictHotlinkMatch(productName, p.title, targetStore, 'makro')
    );
    return match ? match.img : null;
  } catch {
    HOTLINK_STORE_BLOCKED_UNTIL.makro_web = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
    return null;
  }
}

async function queryOpenFoodFactsHotlink(
  productName: string,
  targetStore: HotlinkStore
): Promise<string | null> {
  const term = cleanHotlinkSearchTerm(productName, true, true);
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(term)}&page_size=6`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GroceryBuddyZA/1.0',
        },
        signal: AbortSignal.timeout(1200),
      }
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
      const img =
        hit.image_front_url || hit.image_front_small_url || hit.image_url;
      if (
        hit.product_name &&
        img &&
        /^https:\/\/images\.openfoodfacts\.org\//i.test(img) &&
        isStrictHotlinkMatch(productName, hit.product_name, targetStore)
      ) {
        return img;
      }
    }
  } catch {
    // Ignore transient timeout
  }
  return null;
}

async function queryOpenBeautyFactsHotlink(
  productName: string,
  targetStore: HotlinkStore,
  compactMode = false
): Promise<string | null> {
  const term = cleanHotlinkSearchTerm(productName, compactMode, true);
  if (term.length < 3) return null;
  try {
    const res = await fetch(
      `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
        term
      )}&search_simple=1&action=process&json=1&page_size=5`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GroceryBuddyZA/1.0',
        },
        signal: AbortSignal.timeout(2200),
      }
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
    for (const p of data.products || []) {
      const img =
        p.image_front_url || p.image_front_small_url || p.image_url;
      if (
        p.product_name &&
        img &&
        /^https:\/\/images\.openbeautyfacts\.org\//i.test(img) &&
        isStrictHotlinkMatch(productName, p.product_name, targetStore)
      ) {
        return img;
      }
    }
  } catch {
    // Ignore transient timeout
  }
  return null;
}

async function tryRetailerEndpointIfUnblocked(
  store: 'checkers' | 'shoprite',
  productName: string
): Promise<string | null> {
  const blockedUntil = HOTLINK_STORE_BLOCKED_UNTIL[store] || 0;
  if (Date.now() < blockedUntil) return null;

  const domain = store === 'checkers' ? 'www.checkers.co.za' : 'www.shoprite.co.za';
  const term = cleanHotlinkSearchTerm(productName, false);
  if (term.length < 3) return null;

  try {
    const res = await fetch(
      `https://${domain}/search/all?q=${encodeURIComponent(term)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/json',
        },
        signal: AbortSignal.timeout(900),
      }
    );
    if (res.status === 403 || res.status === 429) {
      HOTLINK_STORE_BLOCKED_UNTIL[store] = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(
      /https:\/\/(?:www\.(?:checkers|shoprite)\.co\.za\/medias|catalog\.sixty60\.co\.za\/v2\/files)\/[^"'\s<>]+/i
    );
    return match ? match[0] : null;
  } catch {
    HOTLINK_STORE_BLOCKED_UNTIL[store] = Date.now() + HOTLINK_BLOCK_COOLDOWN_MS;
    return null;
  }
}

const TAKEALOT_MAX_CONCURRENT = 4;
let takealotInFlight = 0;
const takealotWaiters: Array<() => void> = [];

function acquireTakealotSlot(): Promise<void> {
  if (takealotInFlight < TAKEALOT_MAX_CONCURRENT) {
    takealotInFlight++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    takealotWaiters.push(resolve);
  });
}

function releaseTakealotSlot(): void {
  takealotInFlight = Math.max(0, takealotInFlight - 1);
  const next = takealotWaiters.shift();
  if (next) {
    takealotInFlight++;
    next();
  }
}

async function queryTakealotHotlink(
  productName: string,
  targetStore: HotlinkStore,
  compactMode = false
): Promise<string | null> {
  const term = cleanHotlinkSearchTerm(productName, compactMode, true);
  if (term.length < 3) return null;
  await acquireTakealotSlot();
  try {
    const apiUrl = `https://api.takealot.com/rest/v-1-11-0/searches/products,filters?qsearch=${encodeURIComponent(
      term
    )}`;
    const reqInit = {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'GroceryBuddyZA/1.0',
      },
    };
    let res = await fetch(apiUrl, {
      ...reqInit,
      signal: AbortSignal.timeout(2000),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 250));
      res = await fetch(apiUrl, {
        ...reqInit,
        signal: AbortSignal.timeout(2000),
      });
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      sections?: {
        products?: {
          results?: Array<{
            product_views?: {
              core?: {title?: string};
              gallery?: {images?: string[]};
            };
          }>;
        };
      };
    };
    const results = data.sections?.products?.results || [];
    for (const entry of results.slice(0, 8)) {
      const title = entry.product_views?.core?.title;
      const rawImg = entry.product_views?.gallery?.images?.[0];
      if (!title || !rawImg) continue;
      const finalImg = rawImg.replace(/\{size\}/g, 'fb');
      if (
        /^https:\/\/media\.takealot\.com\//i.test(finalImg) &&
        isStrictHotlinkMatch(productName, title, targetStore)
      ) {
        return finalImg;
      }
    }
  } catch {
    // Timeout or transient failure — ignore cleanly
  } finally {
    releaseTakealotSlot();
  }
  return null;
}

async function resolveStoreProductHotlink(
  store: HotlinkStore,
  name: string
): Promise<string | null> {
  await ensureHotlinkCacheLoaded();
  const key = `${store}:${name.toLowerCase().trim()}`;
  const now = Date.now();
  const cached = HOTLINK_CACHE.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const privateBrand = isPrivateStoreBrandName(name);
  const brandKey = !privateBrand ? makeBrandCacheKey(name) : '';
  if (brandKey) {
    const brandCached = BRAND_HOTLINK_CACHE.get(brandKey);
    if (brandCached && brandCached.expiresAt > now && brandCached.url) {
      HOTLINK_CACHE.set(key, {
        url: brandCached.url,
        expiresAt: now + HOTLINK_HIT_TTL_MS,
      });
      return brandCached.url;
    }
  }

  const inflight = HOTLINK_INFLIGHT.get(key);
  if (inflight) {
    return inflight;
  }

  const task = (async (): Promise<string | null> => {
    let resolvedUrl: string | null = null;

    // Skip multi-item "+" combos so they render clean category placeholders
    if (!/\s\+\s/.test(name)) {
      const primaryTasks: Array<Promise<string | null>> = [];

      if (store === 'pnp') {
        primaryTasks.push(queryPnpHotlink(name, 'pnp', false));
        primaryTasks.push(queryPromoFomoHotlink(name, 'pnp', false));
        if (!privateBrand) {
          primaryTasks.push(queryTakealotHotlink(name, 'pnp'));
        }
      } else if (store === 'makro') {
        primaryTasks.push(queryMakroHotlink(name, 'makro'));
        primaryTasks.push(queryPromoFomoHotlink(name, 'makro', false));
        if (!privateBrand) {
          primaryTasks.push(queryPnpHotlink(name, 'makro', false));
          primaryTasks.push(queryTakealotHotlink(name, 'makro'));
        }
      } else if (store === 'checkers' || store === 'shoprite') {
        primaryTasks.push(queryPromoFomoHotlink(name, store, false));
        primaryTasks.push(tryRetailerEndpointIfUnblocked(store, name));
        if (!privateBrand) {
          primaryTasks.push(queryPnpHotlink(name, store, false));
          primaryTasks.push(queryTakealotHotlink(name, store));
        }
      } else if (store === 'woolworths') {
        primaryTasks.push(queryPromoFomoHotlink(name, 'woolworths', false));
        if (!privateBrand) {
          primaryTasks.push(queryPnpHotlink(name, 'woolworths', false));
          primaryTasks.push(queryTakealotHotlink(name, 'woolworths'));
        }
      } else if (store === 'dischem' || store === 'clicks') {
        primaryTasks.push(queryPromoFomoHotlink(name, store, false));
        if (!privateBrand) {
          primaryTasks.push(queryTakealotHotlink(name, store, false));
          primaryTasks.push(queryPnpHotlink(name, store, false));
          primaryTasks.push(queryOpenBeautyFactsHotlink(name, store, false));
        }
      }

      resolvedUrl = await firstValidHotlink(primaryTasks);

      // Compact fallback tier only if all parallel primary providers missed
      if (!resolvedUrl) {
        const fallbackTasks: Array<Promise<string | null>> = [
          queryPromoFomoHotlink(name, store, true),
        ];
        if (store === 'pnp' || !privateBrand) {
          fallbackTasks.push(queryPnpHotlink(name, store, true));
        }
        if (!privateBrand) {
          fallbackTasks.push(queryTakealotHotlink(name, store, true));
          fallbackTasks.push(queryOpenFoodFactsHotlink(name, store));
          if (store === 'dischem' || store === 'clicks') {
            fallbackTasks.push(queryOpenBeautyFactsHotlink(name, store, true));
          }
        }
        resolvedUrl = await firstValidHotlink(fallbackTasks);
      }
    }

    if (resolvedUrl) {
      resolvedUrl = mapUrlToLocalIndexAsset(resolvedUrl, localIndexLookup) || resolvedUrl;
    }

    if (HOTLINK_CACHE.size >= HOTLINK_CACHE_MAX) {
      const firstKey = HOTLINK_CACHE.keys().next().value;
      if (firstKey) HOTLINK_CACHE.delete(firstKey);
    }
    const expiresAt =
      Date.now() + (resolvedUrl ? HOTLINK_HIT_TTL_MS : HOTLINK_MISS_TTL_MS);
    HOTLINK_CACHE.set(key, {
      url: resolvedUrl,
      expiresAt,
    });
    if (resolvedUrl && brandKey) {
      BRAND_HOTLINK_CACHE.set(brandKey, {url: resolvedUrl, expiresAt});
    }
    scheduleHotlinkDiskFlush();
    return resolvedUrl;
  })();

  HOTLINK_INFLIGHT.set(key, task);
  try {
    return await task;
  } finally {
    HOTLINK_INFLIGHT.delete(key);
  }
}

interface OsmNearbyStoreBranch {
  store: HotlinkStore;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  openingHoursRaw?: string;
  todayHoursLabel?: string;
  isOpenNow?: boolean | null;
  statusLabel?: string;
  directionsUrl: string;
}

const NOMINATIM_USER_AGENT = 'GroceryBuddyZA/1.0 (https://www.grocerybuddyza.co.za)';
const NEARBY_STORES_CACHE = new Map<
  string,
  {branches: OsmNearbyStoreBranch[]; resolvedArea?: string; expiresAt: number}
>();
const NEARBY_STORES_TTL_MS = 1000 * 60 * 15;

const OSM_STORE_META: Record<HotlinkStore, {queryTerm: string; label: string}> = {
  checkers: {queryTerm: 'Checkers', label: 'Checkers'},
  pnp: {queryTerm: 'Pick n Pay', label: 'Pick n Pay'},
  shoprite: {queryTerm: 'Shoprite', label: 'Shoprite'},
  woolworths: {queryTerm: 'Woolworths', label: 'Woolworths'},
  makro: {queryTerm: 'Makro', label: 'Makro'},
  dischem: {queryTerm: 'Dis-Chem', label: 'Dis-Chem'},
  clicks: {queryTerm: 'Clicks', label: 'Clicks'},
};

const WEEKDAY_TOKENS: Record<string, number> = {
  su: 0,
  sun: 0,
  sunday: 0,
  mo: 1,
  mon: 1,
  monday: 1,
  tu: 2,
  tue: 2,
  tues: 2,
  tuesday: 2,
  we: 3,
  wed: 3,
  wednesday: 3,
  th: 4,
  thu: 4,
  thur: 4,
  thursday: 4,
  fr: 5,
  fri: 5,
  friday: 5,
  sa: 6,
  sat: 6,
  saturday: 6,
};

function getJhbWeekdayAndMinutes(): {dayIndex: number; minutesOfDay: number} {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Johannesburg',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const wk = (byType.get('weekday') || 'mon').toLowerCase().slice(0, 2);
  const dayIndex = WEEKDAY_TOKENS[wk] ?? now.getDay();
  const hourRaw = Number(byType.get('hour') || 0);
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(byType.get('minute') || 0);
  return {dayIndex, minutesOfDay: hour * 60 + minute};
}

function expandDaySelector(selector: string): Set<number> {
  const days = new Set<number>();
  const cleaned = selector.trim();
  if (!cleaned) {
    for (let d = 0; d < 7; d++) days.add(d);
    return days;
  }
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (/^ph$/i.test(part)) continue;
    const range = part.match(/^([A-Za-z]+)\s*[-–]\s*([A-Za-z]+)$/);
    if (range) {
      const start = WEEKDAY_TOKENS[range[1].toLowerCase()];
      const end = WEEKDAY_TOKENS[range[2].toLowerCase()];
      if (start !== undefined && end !== undefined) {
        let cur = start;
        for (let guard = 0; guard < 7; guard++) {
          days.add(cur);
          if (cur === end) break;
          cur = (cur + 1) % 7;
        }
      }
    } else {
      const single = WEEKDAY_TOKENS[part.toLowerCase()];
      if (single !== undefined) days.add(single);
    }
  }
  return days;
}

function parseOsmOpeningHours(rawHours?: string): {
  openingHoursRaw?: string;
  todayHoursLabel?: string;
  isOpenNow?: boolean | null;
  statusLabel?: string;
} {
  const raw = rawHours?.trim();
  if (!raw) return {};

  if (/^24\/7$/i.test(raw)) {
    return {
      openingHoursRaw: raw,
      todayHoursLabel: 'Open 24 hours',
      isOpenNow: true,
      statusLabel: 'Open 24 hours',
    };
  }

  const {dayIndex, minutesOfDay} = getJhbWeekdayAndMinutes();
  const segments = raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  let matchedIntervals: Array<{openMin: number; closeMin: number; label: string}> = [];
  let explicitlyClosedToday = false;

  for (const seg of segments) {
    const isOff = /\boff\b|\bclosed\b/i.test(seg);
    const timeMatches = [...seg.matchAll(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/g)];
    const firstTimeIdx = timeMatches.length
      ? seg.search(/\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/)
      : seg.search(/\boff\b|\bclosed\b/i);
    const dayPrefix = firstTimeIdx > 0 ? seg.slice(0, firstTimeIdx).trim() : '';
    const days = expandDaySelector(dayPrefix);
    if (!days.has(dayIndex)) continue;

    if (isOff) {
      explicitlyClosedToday = true;
      matchedIntervals = [];
      continue;
    }

    if (timeMatches.length > 0) {
      explicitlyClosedToday = false;
      matchedIntervals = timeMatches.map((m) => {
        const oh = Number(m[1]);
        const om = Number(m[2]);
        const ch = Number(m[3]);
        const cm = Number(m[4]);
        const openMin = oh * 60 + om;
        let closeMin = ch * 60 + cm;
        if (closeMin <= openMin) closeMin += 24 * 60;
        const pad = (n: number) => String(n).padStart(2, '0');
        return {
          openMin,
          closeMin,
          label: `${pad(oh)}:${pad(om)} – ${pad(ch === 24 ? 0 : ch)}:${pad(cm)}`,
        };
      });
    }
  }

  if (explicitlyClosedToday) {
    return {
      openingHoursRaw: raw,
      todayHoursLabel: 'Closed today',
      isOpenNow: false,
      statusLabel: 'Closed today',
    };
  }

  if (matchedIntervals.length === 0) {
    return {
      openingHoursRaw: raw,
      todayHoursLabel: raw,
      isOpenNow: null,
      statusLabel: raw,
    };
  }

  const todayHoursLabel = matchedIntervals.map((i) => i.label).join(', ');
  const active = matchedIntervals.find(
    (i) => minutesOfDay >= i.openMin && minutesOfDay < i.closeMin
  );
  if (active) {
    const closeTime = active.label.split('–')[1]?.trim() || '';
    return {
      openingHoursRaw: raw,
      todayHoursLabel,
      isOpenNow: true,
      statusLabel: closeTime ? `Open · Closes ${closeTime}` : 'Open now',
    };
  }

  const nextOpen = matchedIntervals.find((i) => minutesOfDay < i.openMin);
  if (nextOpen) {
    const openTime = nextOpen.label.split('–')[0]?.trim() || '';
    return {
      openingHoursRaw: raw,
      todayHoursLabel,
      isOpenNow: false,
      statusLabel: openTime ? `Closed · Opens ${openTime}` : 'Closed',
    };
  }

  return {
    openingHoursRaw: raw,
    todayHoursLabel,
    isOpenNow: false,
    statusLabel: `Closed · Hours ${todayHoursLabel}`,
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function reverseGeocodeAreaZa(lat: number, lng: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(
      lat.toFixed(5)
    )}&lon=${encodeURIComponent(lng.toFixed(5))}&format=jsonv2&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      address?: {
        suburb?: string;
        town?: string;
        city?: string;
        municipality?: string;
      };
    };
    const a = data.address;
    return a?.suburb || a?.town || a?.city || a?.municipality || null;
  } catch {
    return null;
  }
}

async function searchNominatimStoreBranch(
  store: HotlinkStore,
  coords: {lat: number; lng: number} | null,
  area: string
): Promise<OsmNearbyStoreBranch | null> {
  const meta = OSM_STORE_META[store];
  const q = area ? `${meta.queryTerm}, ${area}, South Africa` : `${meta.queryTerm}, South Africa`;
  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
    countrycodes: 'za',
    limit: '5',
  });
  if (coords) {
    const delta = 0.25;
    params.set(
      'viewbox',
      `${(coords.lng - delta).toFixed(4)},${(coords.lat + delta).toFixed(4)},${(
        coords.lng + delta
      ).toFixed(4)},${(coords.lat - delta).toFixed(4)}`
    );
  }

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const hits = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      class?: string;
      type?: string;
      extratags?: {
        opening_hours?: string;
        brand?: string;
      };
      address?: {
        road?: string;
        suburb?: string;
        city?: string;
        town?: string;
      };
    }>;
    if (!Array.isArray(hits) || hits.length === 0) return null;

    const scored = hits
      .map((h) => {
        const hLat = Number(h.lat);
        const hLng = Number(h.lon);
        if (!Number.isFinite(hLat) || !Number.isFinite(hLng)) return null;
        const dist = coords ? haversineKm(coords.lat, coords.lng, hLat, hLng) : undefined;
        const isSupermarket =
          h.class === 'shop' ||
          h.type === 'supermarket' ||
          /supermarket|convenience|department_store/i.test(h.type || '');
        const hasHours = Boolean(h.extratags?.opening_hours);
        const score =
          (isSupermarket ? 50 : 0) +
          (hasHours ? 15 : 0) -
          (dist !== undefined ? Math.min(dist, 50) : 0);
        return {h, hLat, hLng, dist, score};
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    if (!best) return null;
    const {h, hLat, hLng, dist} = best;
    const parsedHours = parseOsmOpeningHours(h.extratags?.opening_hours);
    const addrParts = [
      h.address?.road,
      h.address?.suburb,
      h.address?.city || h.address?.town,
    ].filter(Boolean);
    const address =
      addrParts.join(', ') ||
      (h.display_name ? h.display_name.split(',').slice(0, 3).join(',').trim() : area || 'South Africa');

    return {
      store,
      name: h.name?.trim() || `${meta.label}${area ? ` ${area}` : ''}`,
      address,
      lat: hLat,
      lng: hLng,
      distanceKm: dist !== undefined ? Number(dist.toFixed(1)) : undefined,
      ...parsedHours,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${hLat},${hLng}`,
    };
  } catch {
    return null;
  }
}

interface LiveStoreCatalogue {
  storeKey: HotlinkStore;
  store: string;
  title: string;
  validLabel: string;
  url: string;
  color: string;
  image?: string;
  expiresOn?: string;
  source: 'live';
}

const LIVE_CATALOGUE_CACHE_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours
let liveCatalogueCache: {
  data: LiveStoreCatalogue[];
  expiresAt: number;
} | null = null;

const MONTH_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const SHORT_MONTHS = [
  '',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getJhbNowInfo(): {year: number; isoDate: string} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date());
  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const year = Number(byType.get('year'));
  const month = Number(byType.get('month'));
  const day = Number(byType.get('day'));
  return {
    year,
    isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

function parseCatalogueDateRange(
  rawText: string,
  refYear: number
): {validLabel: string; expiresOn?: string} {
  const clean = decodeHtmlEntities(rawText).replace(/^valid\s+(?:from\s+)?/i, '').trim();

  const slashRange = clean.match(
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*[-–to]+\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/i
  );
  if (slashRange) {
    const startDay = Number(slashRange[1]);
    const startMonth = Number(slashRange[2]);
    const endDay = Number(slashRange[4]);
    const endMonth = Number(slashRange[5]);
    let endYear = slashRange[6]
      ? Number(slashRange[6])
      : slashRange[3]
        ? Number(slashRange[3])
        : refYear;
    if (!slashRange[6] && slashRange[3] && endMonth < startMonth) {
      endYear += 1;
    }
    if (
      startMonth >= 1 &&
      startMonth <= 12 &&
      endMonth >= 1 &&
      endMonth <= 12
    ) {
      const expiresOn = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
      const validLabel =
        startMonth === endMonth
          ? `${startDay} – ${endDay} ${SHORT_MONTHS[endMonth]} ${endYear}`
          : `${startDay} ${SHORT_MONTHS[startMonth]} – ${endDay} ${SHORT_MONTHS[endMonth]} ${endYear}`;
      return {validLabel, expiresOn};
    }
  }

  const rangeMatch = clean.match(
    /(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?\s*[-–to]+\s*(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/i
  );
  if (!rangeMatch) {
    return {validLabel: clean || 'Weekly specials'};
  }
  const startDay = Number(rangeMatch[1]);
  const startMonth = MONTH_MAP[rangeMatch[2].toLowerCase()];
  const startYear = rangeMatch[3] ? Number(rangeMatch[3]) : refYear;
  const endDay = Number(rangeMatch[4]);
  const endMonth = MONTH_MAP[rangeMatch[5].toLowerCase()];
  let endYear = rangeMatch[6] ? Number(rangeMatch[6]) : startYear;
  if (!rangeMatch[6] && startMonth && endMonth && endMonth < startMonth) {
    endYear += 1;
  }
  if (!startMonth || !endMonth) {
    return {validLabel: clean};
  }
  const expiresOn = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
  const validLabel =
    startMonth === endMonth
      ? `${startDay} – ${endDay} ${SHORT_MONTHS[endMonth]} ${endYear}`
      : `${startDay} ${SHORT_MONTHS[startMonth]} – ${endDay} ${SHORT_MONTHS[endMonth]} ${endYear}`;
  return {validLabel, expiresOn};
}

async function fetchLivePnpCatalogue(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch(
      'https://www.pnp.co.za/pnphybris/v2/pnp-spa/cms/pages?pageType=ContentPage&pageLabelOrId=/catalogues&fields=FULL',
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      contentSlots?: {
        contentSlot?: Array<{
          components?: {
            component?: Array<{
              typeCode?: string;
              styleClassOverride?: string;
              media?: {url?: string};
              content?: string;
            }>;
          };
        }>;
      };
    };
    const components =
      json.contentSlots?.contentSlot?.flatMap(
        (s) => s.components?.component || []
      ) || [];

    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];
    for (const comp of components) {
      if (
        comp.typeCode !== 'BannerComponent' ||
        !/catalog/i.test(comp.styleClassOverride || '')
      ) {
        continue;
      }
      const imageUrl = comp.media?.url;
      if (
        !imageUrl ||
        !/^https:\/\/cdn-prd-02\.pnp\.co\.za\//i.test(imageUrl)
      ) {
        continue;
      }
      const html = comp.content || '';
      const rawTitle = decodeHtmlEntities(
        html.match(/<h2[^>]*>(.*?)<\/h2>/i)?.[1] || 'Weekly specials'
      );
      const rawValidity = decodeHtmlEntities(
        html.match(/cat-validity-date[^>]*>(.*?)<\/p>/i)?.[1] || ''
      );
      const {validLabel, expiresOn} = parseCatalogueDateRange(
        rawValidity,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/featured/i.test(comp.styleClassOverride || '')) score += 20;
      if (/weekly specials/i.test(rawTitle)) score += 15;
      if (/black friday/i.test(rawTitle)) score += 12;
      if (!/hyper|cellular|liquor|health|beauty/i.test(rawTitle)) score += 10;

      candidates.push({
        storeKey: 'pnp',
        store: 'Pick n Pay',
        title: rawTitle,
        validLabel,
        url: 'https://www.pnp.co.za',
        color: '#003876',
        image: imageUrl,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function fetchLiveGuzzleCatalogues(
  todayInfo: {year: number; isoDate: string}
): Promise<Partial<Record<'shoprite' | 'checkers' | 'woolworths', LiveStoreCatalogue>>> {
  const out: Partial<Record<'shoprite' | 'checkers' | 'woolworths', LiveStoreCatalogue>> = {};
  try {
    const res = await fetch(
      'https://www.guzzle.co.za/specials/latest-online-catalogues',
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return out;
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/media\.guzzle\.co\.za\/thumbnails\/catalogue-pages\/[^"']+)["'][^>]*alt=["']([^"']+)["']/gi
      ),
    ];

    for (const storeKey of ['shoprite', 'checkers', 'woolworths'] as const) {
      const label =
        storeKey === 'shoprite'
          ? 'Shoprite'
          : storeKey === 'checkers'
            ? 'Checkers'
            : 'Woolworths';
      const color =
        storeKey === 'shoprite'
          ? '#D9261C'
          : storeKey === 'checkers'
            ? '#007B7F'
            : '#18181B';
      const url =
        storeKey === 'shoprite'
          ? 'https://www.shoprite.co.za'
          : storeKey === 'checkers'
            ? 'https://www.checkers.co.za'
            : 'https://www.woolworths.co.za';

      const candidates: Array<LiveStoreCatalogue & {score: number}> = [];
      for (const m of matches) {
        const image = m[1];
        const alt = decodeHtmlEntities(m[2]);
        if (!new RegExp(`^${label}\\b`, 'i').test(alt)) continue;

        const dateParen = alt.match(/\(([^)]+)\)\s*$/)?.[1] || '';
        const {validLabel, expiresOn} = parseCatalogueDateRange(
          dateParen,
          todayInfo.year
        );
        if (expiresOn && expiresOn < todayInfo.isoDate) continue;

        let score = 0;
        if (/gauteng|national/i.test(alt)) score += 20;
        if (/food|grocery|wrewards|black friday|weekly|month end|specials/i.test(alt)) score += 10;
        if (!/liquor|outdoor|little me|medirite|petshop|country road|trenery|witchery/i.test(alt)) score += 10;

        const cleanTitle = alt
          .replace(new RegExp(`^${label}\\s+`, 'i'), '')
          .replace(/\s*\([^)]+\)\s*$/, '')
          .split(':')
          .pop()
          ?.trim() || 'Weekly specials';

        candidates.push({
          storeKey,
          store: label,
          title: cleanTitle,
          validLabel,
          url,
          color,
          image,
          expiresOn,
          source: 'live',
          score,
        });
      }

      candidates.sort((a, b) => b.score - a.score);
      if (candidates.length > 0) {
        const {score: _score, ...best} = candidates[0];
        out[storeKey] = best;
      }
    }
  } catch {
    // Graceful empty fallback if external host is unreachable
  }
  return out;
}

async function fetchLiveMyCatalogueWoolworths(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://my-catalogue.co.za/woolworths', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];

    for (const block of blocks) {
      const chunk = block.slice(0, 2400);
      const rawImg = chunk.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (!rawImg || /logo/i.test(rawImg)) continue;
      const image = rawImg.startsWith('/')
        ? `https://my-catalogue.co.za${rawImg}`
        : rawImg;
      if (!/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(image)) {
        continue;
      }

      const rawName = decodeHtmlEntities(
        chunk.match(/leaflet-title-2-lines[^>]*>([\s\S]*?)<\/div>/i)?.[1] || ''
      )
        .replace(/^Woolworths\s+catalogue\s*[-–:]\s*/i, '')
        .trim();
      const title = rawName || 'Daily Difference';

      const smallDate = decodeHtmlEntities(
        chunk.match(/<small>([\s\S]*?)<\/small>/i)?.[1] || ''
      );
      const titleAttrDate = decodeHtmlEntities(
        chunk.match(/title=["']([^"']+)["']/i)?.[1] || ''
      );
      const dateSource = /\d{1,2}\/\d{1,2}/.test(smallDate)
        ? smallDate
        : titleAttrDate;

      const {validLabel, expiresOn} = parseCatalogueDateRange(
        dateSource,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/daily difference/i.test(title)) score += 30;
      if (/food|specials|wrewards|black friday/i.test(title)) score += 15;
      if (/-600-100000\./i.test(image)) score += 10;
      if (expiresOn) score += 10;
      if (/taste/i.test(title)) score -= 10;

      candidates.push({
        storeKey: 'woolworths',
        store: 'Woolworths',
        title,
        validLabel: validLabel || 'Weekly specials',
        url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
        color: '#18181B',
        image,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function fetchLiveKimbinoWoolworths(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://www.kimbino.co.za/woolworths/', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/eu\.kimbicdn\.com\/[^"']+)["'][^>]*alt=["']([^"']*Woolworths[^"']*)["']/gi
      ),
    ];

    for (const m of matches) {
      const image = m[1];
      const alt = decodeHtmlEntities(m[2]);
      if (/logo\.png/i.test(image) || alt === 'Woolworths') continue;
      const dateMatch = alt.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      let validLabel = 'Weekly specials';
      if (dateMatch) {
        const [d, mo, y] = dateMatch[1].split('/').map(Number);
        if (mo >= 1 && mo <= 12) {
          validLabel = `From ${d} ${SHORT_MONTHS[mo]} ${y}`;
        }
      }
      return {
        storeKey: 'woolworths',
        store: 'Woolworths',
        title: 'Daily Difference',
        validLabel,
        url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
        color: '#18181B',
        image,
        expiresOn: todayInfo.isoDate,
        source: 'live',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchLiveMyCatalogueMakro(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://my-catalogue.co.za/makro', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];

    for (const block of blocks) {
      const chunk = block.slice(0, 2400);
      const rawImg = chunk.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (!rawImg || /logo/i.test(rawImg)) continue;
      const image = rawImg.startsWith('/')
        ? `https://my-catalogue.co.za${rawImg}`
        : rawImg;
      if (!/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(image)) {
        continue;
      }

      const rawName = decodeHtmlEntities(
        chunk.match(/leaflet-title-2-lines[^>]*>([\s\S]*?)<\/div>/i)?.[1] || ''
      )
        .replace(/^Makro\s+catalogue\s*[-–:]\s*/i, '')
        .trim();
      const title = rawName || 'Specials';

      const smallDate = decodeHtmlEntities(
        chunk.match(/<small>([\s\S]*?)<\/small>/i)?.[1] || ''
      );
      const titleAttrDate = decodeHtmlEntities(
        chunk.match(/title=["']([^"']+)["']/i)?.[1] || ''
      );
      const dateSource = /\d{1,2}\/\d{1,2}/.test(smallDate)
        ? smallDate
        : titleAttrDate;

      const {validLabel, expiresOn} = parseCatalogueDateRange(
        dateSource,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/grocery|food|liquor|butchery|specials|deals|black friday|month/i.test(title)) {
        score += 25;
      }
      if (!/liquor\s+only/i.test(title)) score += 10;
      if (/-600-100000\./i.test(image)) score += 10;
      if (expiresOn) score += 10;

      candidates.push({
        storeKey: 'makro',
        store: 'Makro',
        title,
        validLabel: validLabel || 'Weekly specials',
        url: 'https://www.makro.co.za',
        color: '#004B93',
        image,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function fetchLiveKimbinoMakro(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://www.kimbino.co.za/makro/', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/eu\.kimbicdn\.com\/[^"']+)["'][^>]*alt=["']([^"']*Makro[^"']*)["']/gi
      ),
    ];

    for (const m of matches) {
      const image = m[1];
      const alt = decodeHtmlEntities(m[2]);
      if (/logo\.png/i.test(image) || alt === 'Makro') continue;
      const dateMatch = alt.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      let validLabel = 'Weekly specials';
      if (dateMatch) {
        const [d, mo, y] = dateMatch[1].split('/').map(Number);
        if (mo >= 1 && mo <= 12) {
          validLabel = `From ${d} ${SHORT_MONTHS[mo]} ${y}`;
        }
      }
      return {
        storeKey: 'makro',
        store: 'Makro',
        title: 'Makro Specials',
        validLabel,
        url: 'https://www.makro.co.za',
        color: '#004B93',
        image,
        expiresOn: todayInfo.isoDate,
        source: 'live',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchLiveMyCatalogueDischem(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://my-catalogue.co.za/dis-chem', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];

    for (const block of blocks) {
      const chunk = block.slice(0, 2400);
      const rawImg = chunk.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (!rawImg || /logo/i.test(rawImg)) continue;
      const image = rawImg.startsWith('/')
        ? `https://my-catalogue.co.za${rawImg}`
        : rawImg;
      if (!/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(image)) {
        continue;
      }

      const rawName = decodeHtmlEntities(
        chunk.match(/leaflet-title-2-lines[^>]*>([\s\S]*?)<\/div>/i)?.[1] || ''
      )
        .replace(/^Dis-?Chem\s+catalogue\s*[-–:]\s*/i, '')
        .replace(/^Dis-?Chem\s+catalogue$/i, '')
        .trim();
      const title = rawName || 'Dis-Chem Specials';

      const smallDate = decodeHtmlEntities(
        chunk.match(/<small>([\s\S]*?)<\/small>/i)?.[1] || ''
      );
      const titleAttrDate = decodeHtmlEntities(
        chunk.match(/title=["']([^"']+)["']/i)?.[1] || ''
      );
      const dateSource = /\d{1,2}\/\d{1,2}/.test(smallDate)
        ? smallDate
        : titleAttrDate;

      const {validLabel, expiresOn} = parseCatalogueDateRange(
        dateSource,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/save|specials|deals|health|wellness|beauty|festive|summer|month|pharmacy|gifting/i.test(title)) {
        score += 25;
      }
      if (rawName) score += 10;
      if (/-600-100000\./i.test(image)) score += 10;
      if (expiresOn) score += 10;

      candidates.push({
        storeKey: 'dischem',
        store: 'Dis-Chem',
        title,
        validLabel: validLabel || 'Specials catalogue',
        url: 'https://www.dischem.co.za',
        color: '#007A33',
        image,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function fetchLiveKimbinoDischem(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://www.kimbino.co.za/dis-chem/', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/eu\.kimbicdn\.com\/[^"']+)["'][^>]*alt=["']([^"']*Dis-?Chem[^"']*)["']/gi
      ),
    ];

    for (const m of matches) {
      const image = m[1];
      const alt = decodeHtmlEntities(m[2]);
      if (/logo\.png/i.test(image) || /^Dis-?Chem$/i.test(alt.trim())) continue;
      const dateMatch = alt.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      let validLabel = 'Specials catalogue';
      if (dateMatch) {
        const [d, mo, y] = dateMatch[1].split('/').map(Number);
        if (mo >= 1 && mo <= 12) {
          validLabel = `From ${d} ${SHORT_MONTHS[mo]} ${y}`;
        }
      }
      return {
        storeKey: 'dischem',
        store: 'Dis-Chem',
        title: 'Dis-Chem Specials',
        validLabel,
        url: 'https://www.dischem.co.za',
        color: '#007A33',
        image,
        expiresOn: todayInfo.isoDate,
        source: 'live',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchLiveMyCatalogueClicks(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://my-catalogue.co.za/clicks', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];

    for (const block of blocks) {
      const chunk = block.slice(0, 2400);
      const rawImg = chunk.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (!rawImg || /logo/i.test(rawImg)) continue;
      const image = rawImg.startsWith('/')
        ? `https://my-catalogue.co.za${rawImg}`
        : rawImg;
      if (!/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(image)) {
        continue;
      }

      const rawName = decodeHtmlEntities(
        chunk.match(/leaflet-title-2-lines[^>]*>([\s\S]*?)<\/div>/i)?.[1] || ''
      )
        .replace(/^Clicks\s+catalogue\s*[-–:]\s*/i, '')
        .replace(/^Clicks\s+catalogue$/i, '')
        .trim();
      const title = rawName || 'Clicks Specials';

      const smallDate = decodeHtmlEntities(
        chunk.match(/<small>([\s\S]*?)<\/small>/i)?.[1] || ''
      );
      const titleAttrDate = decodeHtmlEntities(
        chunk.match(/title=["']([^"']+)["']/i)?.[1] || ''
      );
      const dateSource = /\d{1,2}\/\d{1,2}/.test(smallDate)
        ? smallDate
        : titleAttrDate;

      const {validLabel, expiresOn} = parseCatalogueDateRange(
        dateSource,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/save|specials|deals|health|wellness|beauty|festive|summer|month|pharmacy|gift|3\s*for\s*2/i.test(title)) {
        score += 25;
      }
      if (rawName) score += 10;
      if (/-600-100000\./i.test(image)) score += 10;
      if (expiresOn) score += 10;

      candidates.push({
        storeKey: 'clicks',
        store: 'Clicks',
        title,
        validLabel: validLabel || 'Specials catalogue',
        url: 'https://clicks.co.za',
        color: '#11468F',
        image,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function fetchLiveKimbinoClicks(
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  try {
    const res = await fetch('https://www.kimbino.co.za/clicks/', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/eu\.kimbicdn\.com\/[^"']+)["'][^>]*alt=["']([^"']*Clicks[^"']*)["']/gi
      ),
    ];

    for (const m of matches) {
      const image = m[1];
      const alt = decodeHtmlEntities(m[2]);
      if (/logo\.png/i.test(image) || /^Clicks$/i.test(alt.trim())) continue;
      const dateMatch = alt.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      let validLabel = 'Specials catalogue';
      if (dateMatch) {
        const [d, mo, y] = dateMatch[1].split('/').map(Number);
        if (mo >= 1 && mo <= 12) {
          validLabel = `From ${d} ${SHORT_MONTHS[mo]} ${y}`;
        }
      }
      return {
        storeKey: 'clicks',
        store: 'Clicks',
        title: 'Clicks Specials',
        validLabel,
        url: 'https://clicks.co.za',
        color: '#11468F',
        image,
        expiresOn: todayInfo.isoDate,
        source: 'live',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchLiveMyCatalogueFallback(
  storeKey: 'pnp' | 'shoprite' | 'checkers',
  todayInfo: {year: number; isoDate: string}
): Promise<LiveStoreCatalogue | null> {
  const meta: Record<
    'pnp' | 'shoprite' | 'checkers',
    {slug: string; store: string; url: string; color: string; stripPrefix: RegExp}
  > = {
    pnp: {
      slug: 'pick-n-pay',
      store: 'Pick n Pay',
      url: 'https://www.pnp.co.za',
      color: '#003876',
      stripPrefix: /^Pick\s*n\s*Pay\s+catalogue\s*[-–:]\s*/i,
    },
    shoprite: {
      slug: 'shoprite',
      store: 'Shoprite',
      url: 'https://www.shoprite.co.za',
      color: '#D9261C',
      stripPrefix: /^Shoprite\s+catalogue\s*[-–:]\s*/i,
    },
    checkers: {
      slug: 'checkers',
      store: 'Checkers',
      url: 'https://www.checkers.co.za',
      color: '#007B7F',
      stripPrefix: /^Checkers\s+catalogue\s*[-–:]\s*/i,
    },
  };
  const cfg = meta[storeKey];
  try {
    const res = await fetch(`https://my-catalogue.co.za/${cfg.slug}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: Array<LiveStoreCatalogue & {score: number}> = [];

    for (const block of blocks) {
      const chunk = block.slice(0, 2400);
      const rawImg = chunk.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (!rawImg || /logo/i.test(rawImg)) continue;
      const image = rawImg.startsWith('/')
        ? `https://my-catalogue.co.za${rawImg}`
        : rawImg;
      if (!/^https:\/\/my-catalogue\.co\.za\/public\/gimg\//i.test(image)) {
        continue;
      }

      const rawName = decodeHtmlEntities(
        chunk.match(/leaflet-title-2-lines[^>]*>([\s\S]*?)<\/div>/i)?.[1] || ''
      )
        .replace(cfg.stripPrefix, '')
        .trim();
      const title = rawName || 'Weekly specials';

      const smallDate = decodeHtmlEntities(
        chunk.match(/<small>([\s\S]*?)<\/small>/i)?.[1] || ''
      );
      const titleAttrDate = decodeHtmlEntities(
        chunk.match(/title=["']([^"']+)["']/i)?.[1] || ''
      );
      const dateSource = /\d{1,2}\/\d{1,2}/.test(smallDate)
        ? smallDate
        : titleAttrDate;

      const {validLabel, expiresOn} = parseCatalogueDateRange(
        dateSource,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;

      let score = 0;
      if (/weekly|grocery|savings|month|specials|gauteng|festive/i.test(title)) {
        score += 20;
      }
      if (!/liquor|outdoor|petshop|medirite|cellular|chanukah/i.test(title)) {
        score += 12;
      }
      if (/-600-100000\./i.test(image)) score += 10;
      if (expiresOn) score += 10;

      candidates.push({
        storeKey,
        store: cfg.store,
        title,
        validLabel: validLabel || 'Weekly specials',
        url: cfg.url,
        color: cfg.color,
        image,
        expiresOn,
        source: 'live',
        score,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) return null;
    const {score: _score, ...best} = candidates[0];
    return best;
  } catch {
    return null;
  }
}

async function getLiveStoreCatalogues(): Promise<LiveStoreCatalogue[]> {
  const now = Date.now();
  if (liveCatalogueCache && liveCatalogueCache.expiresAt > now) {
    return liveCatalogueCache.data;
  }
  const todayInfo = getJhbNowInfo();
  const [pnpDirect, guzzleMap, myCatWoolworths, myCatMakro, myCatDischem, myCatClicks] = await Promise.all([
    fetchLivePnpCatalogue(todayInfo),
    fetchLiveGuzzleCatalogues(todayInfo),
    fetchLiveMyCatalogueWoolworths(todayInfo),
    fetchLiveMyCatalogueMakro(todayInfo),
    fetchLiveMyCatalogueDischem(todayInfo),
    fetchLiveMyCatalogueClicks(todayInfo),
  ]);

  const [pnpFallback, shopriteFallback, checkersFallback] = await Promise.all([
    pnpDirect ? Promise.resolve(null) : fetchLiveMyCatalogueFallback('pnp', todayInfo),
    guzzleMap.shoprite
      ? Promise.resolve(null)
      : fetchLiveMyCatalogueFallback('shoprite', todayInfo),
    guzzleMap.checkers
      ? Promise.resolve(null)
      : fetchLiveMyCatalogueFallback('checkers', todayInfo),
  ]);

  const pnp = pnpDirect || pnpFallback;
  const shoprite = guzzleMap.shoprite || shopriteFallback;
  const checkers = guzzleMap.checkers || checkersFallback;

  const woolworths =
    myCatWoolworths ||
    guzzleMap.woolworths ||
    (await fetchLiveKimbinoWoolworths(todayInfo));

  const makro = myCatMakro || (await fetchLiveKimbinoMakro(todayInfo));
  const dischem = myCatDischem || (await fetchLiveKimbinoDischem(todayInfo));
  const clicks = myCatClicks || (await fetchLiveKimbinoClicks(todayInfo));

  const ordered: LiveStoreCatalogue[] = [];
  if (pnp) ordered.push(pnp);
  if (shoprite) ordered.push(shoprite);
  if (checkers) ordered.push(checkers);
  if (woolworths) ordered.push(woolworths);
  if (makro) ordered.push(makro);
  if (dischem) ordered.push(dischem);
  if (clicks) ordered.push(clicks);

  if (ordered.length > 0) {
    liveCatalogueCache = {
      data: ordered,
      expiresAt: now + LIVE_CATALOGUE_CACHE_TTL_MS,
    };
  }
  return ordered;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct client IPs

  app.use(
    createProxyMiddleware({
      target: 'https://gen-lang-client-0582290167.firebaseapp.com',
      changeOrigin: true,
      pathFilter: (pathname) =>
        pathname === '/__/auth' ||
        pathname.startsWith('/__/auth/') ||
        pathname === '/__/firebase/init.json',
    })
  );

  // Allowed browser origins. Set ALLOWED_ORIGINS="https://your-site.com,https://you.github.io"
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const isSameHostOrigin = (origin: string, host?: string): boolean => {
    if (!origin || !host) return false;
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  };

  app.use('/api', (req, res, next) => {
    const rawOrigin = req.headers.origin;
    const origin =
      typeof rawOrigin === 'string'
        ? rawOrigin.trim().replace(/\/+$/, '')
        : '';
    if (
      origin &&
      (allowedOrigins.length === 0 ||
        allowedOrigins.includes(origin) ||
        isSameHostOrigin(origin, req.get('host')))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // Simple in-memory rate limiter (no extra dependency).
  const hits = new Map<string, {count: number; reset: number}>();
  const rateLimit =
    (
      max: number,
      windowMs: number,
      options?: {bucket?: string; message?: string}
    ) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const key = `${req.ip}:${options?.bucket ?? req.path}`;
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || entry.reset < now) {
        hits.set(key, {count: 1, reset: now + windowMs});
        return next();
      }
      entry.count += 1;
      if (entry.count > max) {
        res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
        return res.status(429).json({
          error:
            options?.message ||
            'Too many requests. Please wait a minute and try again.',
        });
      }
      return next();
    };
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, 60_000).unref();

  const requireMealPlanOrigin: express.RequestHandler = (req, res, next) => {
    const rawOrigin = req.headers.origin;
    const origin =
      typeof rawOrigin === 'string'
        ? rawOrigin.trim().replace(/\/+$/, '')
        : '';
    const host = req.get('host');
    const sameOrigin = host ? `${req.protocol}://${host}` : '';
    const isAllowed =
      isSameHostOrigin(origin, host) ||
      (allowedOrigins.length > 0
        ? Boolean(origin && allowedOrigins.includes(origin))
        : Boolean(origin && sameOrigin && origin === sameOrigin));

    if (!isAllowed) {
      return res.status(403).json({error: 'Origin not allowed.'});
    }
    return next();
  };

  app.use(
    ['/api/meal-plan', '/api/meal-plan/refine', '/api/content-captions'],
    requireMealPlanOrigin,
    rateLimit(20, 60 * 60_000, {
      bucket: 'meal-plan',
      message: 'Too many AI requests. Please try again later.',
    }),
    express.json({limit: '48kb'}),
    (
      err: {status?: number; type?: string},
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({error: 'Request body too large.'});
      }
      return next(err);
    }
  );

  app.use(express.json({limit: '100kb'}));

  app.use('/api/feedback', rateLimit(5, 60_000));
  app.use(['/api/product-images', '/api/product-images-stream'], rateLimit(160, 60_000));
  app.use('/api/image-proxy', rateLimit(360, 60_000));
  app.use('/api/store-catalogues', rateLimit(30, 60_000));
  app.use('/api/nearby-stores', rateLimit(30, 60_000));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.get('/api/store-catalogues', async (_req, res) => {
    const catalogues = await getLiveStoreCatalogues();
    return res.json({catalogues});
  });

  app.get('/api/nearby-stores', async (req, res) => {
    const rawLat = Number(req.query.lat);
    const rawLng = Number(req.query.lng);
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng);
    const coords = hasCoords ? {lat: rawLat, lng: rawLng} : null;
    let area = String(req.query.area || '').trim().slice(0, 80);

    const requestedStores = String(
      req.query.stores || 'checkers,pnp,shoprite,woolworths,makro,dischem,clicks'
    )
      .split(',')
      .map((s) => s.trim() as HotlinkStore)
      .filter((s): s is HotlinkStore =>
        ['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'].includes(s)
      );

    const stores = requestedStores.length
      ? Array.from(new Set(requestedStores))
      : (['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'] as HotlinkStore[]);

    if (!coords && !area) {
      return res.status(400).json({error: 'Location coordinates or suburb/area name required.'});
    }

    const cacheKey = `${
      coords ? `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}` : ''
    }|${area.toLowerCase()}|${stores.join(',')}`;
    const now = Date.now();
    const cached = NEARBY_STORES_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return res.json({
        branches: cached.branches,
        area: cached.resolvedArea || area,
        source: 'osm-nominatim',
      });
    }

    if (coords && !area) {
      area = (await reverseGeocodeAreaZa(coords.lat, coords.lng)) || '';
    }

    const branches: OsmNearbyStoreBranch[] = [];
    // Respect Nominatim rate limits: run 2 queries at a time
    for (let i = 0; i < stores.length; i += 2) {
      const slice = stores.slice(i, i + 2);
      const found = await Promise.all(
        slice.map((store) => searchNominatimStoreBranch(store, coords, area))
      );
      for (const b of found) {
        if (b) branches.push(b);
      }
    }

    branches.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    if (NEARBY_STORES_CACHE.size > 400) {
      const oldest = NEARBY_STORES_CACHE.keys().next().value;
      if (oldest) NEARBY_STORES_CACHE.delete(oldest);
    }
    NEARBY_STORES_CACHE.set(cacheKey, {
      branches,
      resolvedArea: area || undefined,
      expiresAt: now + NEARBY_STORES_TTL_MS,
    });

    return res.json({
      branches,
      area: area || undefined,
      source: 'osm-nominatim',
    });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    res.json({apiKey});
  });

  app.get('/api/product-image', async (req, res) => {
    const rawStore = String(req.query.store || '').trim() as HotlinkStore;
    const rawName = String(req.query.name || '').trim().slice(0, 140);
    if (!['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'].includes(rawStore) || !rawName) {
      return res.status(400).json({error: 'Valid store and name are required.'});
    }
    const url = await resolveStoreProductHotlink(rawStore, rawName);
    return res.json({url});
  });

  app.post('/api/product-images', async (req, res) => {
    const rawItems: unknown[] = Array.isArray(req.body?.items)
      ? (req.body.items as unknown[])
      : [];
    const items = rawItems
      .slice(0, 30)
      .filter(
        (x): x is {key?: string; store: HotlinkStore; name: string} =>
          Boolean(
            x &&
              typeof x === 'object' &&
              ['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'].includes((x as {store?: string}).store || '') &&
              typeof (x as {name?: unknown}).name === 'string' &&
              (x as {name: string}).name.trim().length > 1
          )
      );

    const results: Record<string, string | null> = {};
    const CONCURRENCY = 12;
    for (let i = 0; i < items.length; i += CONCURRENCY) {
      const slice = items.slice(i, i + CONCURRENCY);
      await Promise.all(
        slice.map(async (item) => {
          const safeName = item.name.trim().slice(0, 140);
          const key = item.key || `${item.store}:${safeName.toLowerCase()}`;
          results[key] = await resolveStoreProductHotlink(item.store, safeName);
        })
      );
    }

    return res.json({images: results});
  });

  app.post('/api/product-images-stream', async (req, res) => {
    const rawItems: unknown[] = Array.isArray(req.body?.items)
      ? (req.body.items as unknown[])
      : [];
    const items = rawItems
      .slice(0, 24)
      .filter(
        (x): x is {key?: string; store: HotlinkStore; name: string} =>
          Boolean(
            x &&
              typeof x === 'object' &&
              ['checkers', 'pnp', 'shoprite', 'woolworths', 'makro', 'dischem', 'clicks'].includes((x as {store?: string}).store || '') &&
              typeof (x as {name?: unknown}).name === 'string' &&
              (x as {name: string}).name.trim().length > 1
          )
      );

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.flushHeaders();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const CONCURRENCY = 12;
    let cursor = 0;
    const workerCount = Math.min(CONCURRENCY, items.length);

    await Promise.all(
      Array.from({length: workerCount}, async () => {
        while (!closed && cursor < items.length) {
          const item = items[cursor++];
          if (!item) break;
          const safeName = item.name.trim().slice(0, 140);
          const key = item.key || `${item.store}:${safeName.toLowerCase()}`;
          const url = await resolveStoreProductHotlink(item.store, safeName);
          if (!closed && !res.writableEnded) {
            res.write(`${JSON.stringify({key, url})}\n`);
          }
        }
      })
    );

    if (!res.writableEnded) {
      res.end();
    }
  });

  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 600) {
      return res.status(400).send('Invalid image URL.');
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).send('Invalid image URL.');
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_PROXY_HOSTS.has(parsed.hostname)) {
      return res.status(403).send('Image host not allowlisted.');
    }
    try {
      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Referer: `${parsed.origin}/`,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) {
        return res.status(502).send('Upstream image unavailable.');
      }
      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        return res.status(415).send('Upstream response is not an image.');
      }
      const lenHeader = Number(upstream.headers.get('content-length') || '0');
      if (lenHeader > 5 * 1024 * 1024) {
        return res.status(413).send('Image too large.');
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 5 * 1024 * 1024) {
        return res.status(502).send('Invalid upstream image payload.');
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return res.send(buf);
    } catch {
      return res.status(504).send('Image proxy timeout.');
    }
  });

  app.post('/api/meal-plan', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const {
      pantryItems = [],
      days = 3,
      servings = 2,
      dietaryFocus = 'Family & Budget-friendly',
      preferences = '',
      specialsSample = [],
    } = req.body || {};

    if (!Array.isArray(pantryItems) || pantryItems.length === 0) {
      return res.status(400).json({
        error: 'Add at least one item to your pantry before creating a meal plan.',
      });
    }

    const safeDays = Math.min(7, Math.max(1, Number(days) || 3));
    const safeServings = Math.min(10, Math.max(1, Number(servings) || 2));

    const pantrySummary = pantryItems
      .slice(0, 60)
      .map((item: {name?: string; quantity?: string; storage?: string}) => {
        const qty = item.quantity ? ` (${item.quantity})` : '';
        const storage = item.storage ? ` [${item.storage}]` : '';
        return `- ${String(item.name || '').trim()}${qty}${storage}`;
      })
      .join('\n');

    const specialsHint =
      Array.isArray(specialsSample) && specialsSample.length > 0
        ? `\nOptional current South African store specials if top-up items are needed:\n${specialsSample
            .slice(0, 18)
            .map((s) => `- ${s}`)
            .join('\n')}`
        : '';

    const prompt = `Create a practical ${safeDays}-day South African meal plan for ${safeServings} people using the pantry items already on hand.

Pantry items available right now:
${pantrySummary}

Meal style / dietary focus: ${String(dietaryFocus || 'Family & Budget-friendly')}
Extra user notes: ${String(preferences || 'None')}${specialsHint}

Rules:
1. Prioritize using the pantry items listed above so the user buys as few extra groceries as possible.
2. Include Breakfast, Lunch, and Dinner for each day (and optionally a Snack if helpful).
3. Use natural South African everyday food terms where appropriate (e.g., pap, boerewors, chakalaka, sarmies, pilchards, samp, mince, vetkoek, etc. when ingredients match).
4. List exact pantry items used in pantryIngredientsUsed, and only genuinely missing items in missingIngredients.
5. Keep consolidatedShoppingList concise with clean grocery item names so they match South African supermarket searches.`;

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner, a warm, practical South African home-cook assistant. You maximize ingredients already in the user pantry, minimize grocery spend, and give clear step-by-step home recipes.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json({...parsed, generatedAt: Date.now()});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  });

  app.post('/api/meal-plan/refine', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const {currentPlan, pantryItems = [], instruction = ''} = req.body || {};
    if (!currentPlan || !String(instruction).trim()) {
      return res.status(400).json({
        error: 'Provide an existing meal plan and a refinement request.',
      });
    }

    const pantrySummary = Array.isArray(pantryItems)
      ? pantryItems
          .slice(0, 60)
          .map(
            (i: {name?: string; quantity?: string}) =>
              `- ${i.name}${i.quantity ? ` (${i.quantity})` : ''}`
          )
          .join('\n')
      : '';

    const prompt = `Update this existing meal plan according to the user's request while continuing to prioritize their pantry items.

User request: "${String(instruction).trim()}"

Current pantry:
${pantrySummary}

Current meal plan JSON:
${JSON.stringify(currentPlan)}

Return the complete updated meal plan JSON and explain what changed in buddyReply.`;

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner. Update the meal plan accurately according to the user feedback while keeping pantry-first cooking and clear South African supermarket ingredient names.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json({...parsed, generatedAt: Date.now()});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  });

  app.post('/api/content-captions', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const {
      productName = '',
      sizeLabel = '',
      validUntilLabel = '',
      stores = [],
    } = req.body || {};

    const cleanName = String(productName).trim().slice(0, 140);
    const cleanSize = String(sizeLabel || '').trim().slice(0, 40);
    const cleanValid = String(validUntilLabel || '').trim().slice(0, 60);

    const safeStores = Array.isArray(stores)
      ? stores
          .slice(0, 3)
          .filter(
            (s): s is {storeLabel: string; price: number; isCheapest?: boolean} =>
              Boolean(
                s &&
                  typeof s === 'object' &&
                  typeof (s as {storeLabel?: unknown}).storeLabel === 'string' &&
                  Number.isFinite(Number((s as {price?: unknown}).price)) &&
                  Number((s as {price?: unknown}).price) > 0
              )
          )
      : [];

    if (!cleanName || safeStores.length !== 3) {
      return res.status(400).json({
        error:
          'Provide a valid product name and all 3 store prices (Checkers, Pick n Pay, Shoprite).',
      });
    }

    const priceLines = safeStores
      .map(
        (s) =>
          `- ${s.storeLabel.trim()}: R${Number(s.price).toFixed(2)}${
            s.isCheapest ? ' (CHEAPEST)' : ''
          }`
      )
      .join('\n');

    const prompt = `Write one hook and one caption for Facebook, one hook and one caption for Instagram, and one hook and one caption for TikTok for this real weekly special on Grocery Buddy ZA (www.grocerybuddyza.co.za).

Product: ${cleanName}${cleanSize ? ` (${cleanSize})` : ''}
Validity: ${cleanValid || "This week's specials"}
Store prices:
${priceLines}

Strict rules:
1. Friendly, local, witty South African voice (never corporate). Light SA slang sparingly (e.g. "lekker", "sharp", "braai" only if natural).
2. Always use Rands (R), never dollars ($).
3. Use ONLY the exact store names and prices shown above.
4. NEVER invent savings amounts, percentages, "was" prices, or fake stats (do not say "save R20" or "25% off" — only quote the actual store prices shown).
5. Core message: stop checking three catalogues, compare in seconds on www.grocerybuddyza.co.za.
6. One clear call to action per post.
7. MAX 4 hashtags per platform (count combined hashtags across hook + caption; never exceed 4).
8. Tailor each platform cleanly:
   - facebook: conversational everyday SA family/budget shopper tone
   - instagram: punchy, crisp scannable lines with price breakdown
   - tiktok: 2-second spoken/text-on-screen opening hook + snappy short caption`;

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are the social media content writer for Grocery Buddy ZA (www.grocerybuddyza.co.za). You write warm, witty South African copy in Rands using strictly verified prices, never inventing savings or fake stats, with max 4 hashtags per platform.',
          responseMimeType: 'application/json',
          responseSchema: contentCaptionsResponseSchema,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const sanitized = sanitizeGeneratedCaptions(parsed);
      return res.json({...sanitized, generatedAt: Date.now()});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  });

  const feedbackFile = path.resolve(__dirname, 'data', 'feedback.json');
  const allowedCategories = new Set([
    'bug',
    'missing_item',
    'tile_issue',
    'meal_plan',
    'suggestion',
  ]);

  app.post('/api/feedback', async (req, res) => {
    const {
      category = 'bug',
      page = 'buddy',
      summary = '',
      details = '',
      contact = '',
    } = req.body || {};

    const cleanSummary = String(summary).trim().slice(0, 140);
    const cleanDetails = String(details).trim().slice(0, 2000);
    const cleanContact = String(contact).trim().slice(0, 140);
    const safeCategory = allowedCategories.has(String(category))
      ? String(category)
      : 'bug';

    if (!cleanSummary && !cleanDetails) {
      return res.status(400).json({
        error: 'Please enter a short summary or details before submitting.',
      });
    }

    const entry = {
      id: `fb-${Date.now().toString(36)}`,
      category: safeCategory,
      page: String(page).slice(0, 32),
      summary: cleanSummary || cleanDetails.slice(0, 80),
      details: cleanDetails,
      contact: cleanContact || undefined,
      createdAt: Date.now(),
    };

    try {
      await fs.mkdir(path.dirname(feedbackFile), {recursive: true});
      let existing: unknown[] = [];
      try {
        const raw = await fs.readFile(feedbackFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed;
      } catch {
        // file does not exist yet
      }
      const updated = [entry, ...existing].slice(0, 200);
      await fs.writeFile(feedbackFile, JSON.stringify(updated, null, 2));
      return res.status(201).json({ok: true, entry});
    } catch {
      return res.status(500).json({
        error: 'Unable to save feedback right now. Please try again.',
      });
    }
  });

  app.get('/api/catalogue/download', async (_req, res) => {
    const prodPath = path.resolve(__dirname, 'dist', 'catalogue.json');
    const publicPath = path.resolve(__dirname, 'public', 'catalogue.json');
    try {
      await fs.access(publicPath);
      return res.download(publicPath, 'catalogue.json');
    } catch {
      try {
        await fs.access(prodPath);
        return res.download(prodPath, 'catalogue.json');
      } catch {
        return res.status(404).json({error: 'catalogue.json not found.'});
      }
    }
  });

  app.get('/api/logos/download', async (_req, res) => {
    const prodPath = path.resolve(
      __dirname,
      'dist',
      'grocery-buddy-za-logos.zip'
    );
    const publicPath = path.resolve(
      __dirname,
      'public',
      'grocery-buddy-za-logos.zip'
    );
    try {
      await fs.access(publicPath);
      return res.download(publicPath, 'grocery-buddy-za-logos.zip');
    } catch {
      try {
        await fs.access(prodPath);
        return res.download(prodPath, 'grocery-buddy-za-logos.zip');
      } catch {
        return res
          .status(404)
          .json({error: 'grocery-buddy-za-logos.zip not found.'});
      }
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  const isProd = process.env.NODE_ENV === 'production';

  app.get('/img/:store/:file', async (req, res, next) => {
    const rawStore = String(req.params.store || '').toLowerCase();
    const safeStore = rawStore === 'woolworths' ? 'woolies' : rawStore;
    const file = String(req.params.file || '');
    if (
      !['checkers', 'woolies', 'shoprite', 'pnp', 'makro', 'dischem', 'clicks'].includes(safeStore) ||
      !/^[a-f0-9]{16}\.(?:webp|jpg|jpeg|png)$/i.test(file)
    ) {
      return next();
    }

    const localCandidates = [
      path.resolve(__dirname, isProd ? 'dist' : 'public', 'img', safeStore, file),
      path.resolve(__dirname, 'public', 'img', safeStore, file),
    ];
    for (const candidate of localCandidates) {
      try {
        await fs.access(candidate);
        return res.sendFile(candidate);
      } catch {
        // try next candidate or GitHub raw fallback
      }
    }

    try {
      const upstream = await fetch(
        `https://raw.githubusercontent.com/grocery-buddy-za/grocery-buddy-za.github.io/main/public/img/${safeStore}/${file}`,
        {signal: AbortSignal.timeout(5000)}
      );
      if (!upstream.ok) {
        return res.sendStatus(404);
      }
      const ext = path.extname(file).toLowerCase();
      const contentType =
        ext === '.webp'
          ? 'image/webp'
          : ext === '.png'
            ? 'image/png'
            : 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength === 0) {
        return res.sendStatus(404);
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      return res.send(buf);
    } catch {
      return res.sendStatus(504);
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.path.startsWith('/__/')) {
        return res.sendStatus(404);
      }
      return vite.middlewares(req, res, next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        dotfiles: 'allow',
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('assetlinks.json')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/__/')) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grocery Buddy ZA running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Grocery Buddy ZA server:', err);
  process.exit(1);
});
