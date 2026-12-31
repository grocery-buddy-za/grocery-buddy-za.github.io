import express from 'express';
import compression from 'compression';
import fs from 'fs/promises';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';
import {GoogleGenAI, Type} from '@google/genai';
import {createProxyMiddleware} from 'http-proxy-middleware';
import {
  cleanHotlinkSearchTerm,
  isImageUrlSizeCompatible,
  isPrivateStoreBrandName,
  isSizeAndPackCompatible,
  isStrictHotlinkMatch,
  makeBrandCacheKey,
} from './src/lib/imageMatching';
import {
  buildLocalIndexLookup,
  mapUrlToLocalIndexAsset,
  shouldRedirectImageProxyToAsset,
  type LocalIndexLookup,
} from './src/lib/imageIndexes';
import {imgUrl, resolveProductImageSrc} from './src/lib/imgUrl';
import {
  createBoundedTtlSet,
  shouldRunCompactFallbackQuery,
} from './src/lib/imageCache';
import {
  buildSuggestedHashtags,
  sanitizeGeneratedCaptions,
} from './src/lib/contentPost';
import {validateContentCaptionsBasket} from './src/lib/contentCaptionsValidation';
import {createHash, randomBytes} from 'crypto';
import {spawn} from 'child_process';
import os from 'os';
import {MAX_TOTAL_FRAMES_BYTES, parseJpegFramesBinary} from './src/lib/mp4Binary';
import {createSignedAiToken, verifySignedAiToken} from './src/lib/aiToken';
import {validateListPhotoResponse} from './src/lib/listPhotoParse';
import {
  buildCompactRefinePlan,
  createTtlCache,
} from './src/lib/aiHelpers';
import {
  dedupeAndOrderFlyerSlides,
  type ScoredFlyerSlide,
} from './src/lib/storeFlyers';
import {
  computeFlyerSchedule,
  FLYER_DISK_CACHE_MAX_AGE_MS,
  FLYER_DISK_CACHE_PATH,
  FLYER_INITIAL_WARMUP_DELAY_MS,
  FLYER_REFRESH_INTERVAL_MS,
  isCompleteLiveFlyerSnapshot,
  isValidLiveFlyerSnapshot,
  type LiveFlyerCacheSnapshot,
  type LiveFlyerEntry,
} from './src/lib/flyerRefresh';
import {createImageFinderRouter} from './server/imageFinderRoutes';
import {createAnalyticsRouter} from './server/analyticsRoutes';
import {createAskBuddyRouter} from './server/askBuddy';
import {
  asyncHandler,
  createErrorHandler,
  formatShortErrorMessage,
} from './server/errorHandling';
import {
  PUSH_CHECK_INTERVAL_MS,
  registerPushRoutes,
  sendDuePriceDropAlerts,
} from './server/priceAlerts';
import {
  getJhbTodayIso,
  verifyCatalogueFiles,
  type CatalogueVerifyReport,
} from './scripts/verify-catalogue.mjs';
import {
  buildCspHeader,
  isFirebaseAuthProxyPath,
  validateFeedbackPayload,
} from './src/lib/security';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
// Cheapest suitable model tried first. Override with GEMINI_MODELS="modelA,modelB".
const MODEL_NAMES = (
  process.env.GEMINI_MODELS || 'gemini-3.1-flash-lite,gemini-4-hydrogen'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);

const AI_RESPONSE_CACHE = createTtlCache<Record<string, unknown>>({
  ttlMs: 1000 * 60 * 15,
  maxEntries: 200,
});

function makeAiCacheKey(route: string, payload: unknown): string {
  return `${route}:${createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')}`;
}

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
              'Simple grocery search term suitable for Checkers/Pick n Pay/Shoprite/SPAR/Woolworths/Makro/Dis-Chem/Clicks matching (e.g. "onions", "tomato paste", "garlic").',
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

const receiptParseResponseSchema = {
  type: Type.OBJECT,
  properties: {
    store: {
      type: Type.STRING,
      description:
        'Retailer name detected on the till slip (e.g. Checkers, Pick n Pay, Shoprite, Woolworths, Makro, Dis-Chem, Clicks, or other).',
    },
    branch: {
      type: Type.STRING,
      description: 'Optional store branch/suburb line if clearly visible, otherwise empty string.',
    },
    date: {
      type: Type.STRING,
      description: 'Receipt purchase date formatted as YYYY-MM-DD.',
    },
    lines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description: 'Clean product description from the till slip line.',
          },
          qty: {
            type: Type.NUMBER,
            description: 'Quantity purchased (default 1 if single item).',
          },
          unitPrice: {
            type: Type.NUMBER,
            description: 'Price per unit in South African Rands (ZAR).',
          },
          lineTotal: {
            type: Type.NUMBER,
            description: 'Total charged for this line in Rands (ZAR).',
          },
        },
        required: ['name', 'qty', 'unitPrice', 'lineTotal'],
      },
    },
    total: {
      type: Type.NUMBER,
      description: 'Grand total printed on the till slip in Rands (ZAR).',
    },
  },
  required: ['store', 'date', 'lines', 'total'],
};

const listPhotoParseResponseSchema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      description: 'Individual grocery items read from the list photo or screenshot.',
      items: {
        type: Type.OBJECT,
        properties: {
          text: {
            type: Type.STRING,
            description:
              'Clean grocery item line translated or kept in plain South African grocery wording (include size/brand/descriptor if written, e.g. "2l milk", "bread (brown)", "5kg maize meal").',
          },
          qty: {
            type: Type.NUMBER,
            description:
              'Optional positive numeric quantity to buy if written (omit if single item).',
          },
          unit: {
            type: Type.STRING,
            description:
              'Optional unit or pack size if separate from text (e.g. "2l", "kg", "pack", "dozen").',
          },
        },
        required: ['text'],
      },
    },
  },
  required: ['items'],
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

type HotlinkStore = 'checkers' | 'pnp' | 'shoprite' | 'spar' | 'woolworths' | 'makro' | 'dischem' | 'clicks';

interface CachedHotlinkEntry {
  url: string | null;
  expiresAt: number;
}

const HOTLINK_CACHE = new Map<string, CachedHotlinkEntry>();
const BRAND_HOTLINK_CACHE = new Map<string, CachedHotlinkEntry>();
const HOTLINK_INFLIGHT = new Map<string, Promise<string | null>>();
const BRAND_HOTLINK_INFLIGHT = new Map<string, Promise<string | null>>();
const IMAGE_PROXY_FAIL_CACHE = createBoundedTtlSet({
  maxEntries: 2000,
  defaultTtlMs: 1000 * 60 * 30, // 30 minutes
});
const HOTLINK_STORE_BLOCKED_UNTIL: Partial<Record<HotlinkStore | 'promofomo' | 'makro_web', number>> = {};
const HOTLINK_HIT_TTL_MS = 1000 * 60 * 60 * 24;
const HOTLINK_MANIFEST_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const HOTLINK_MISS_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const HOTLINK_BLOCK_COOLDOWN_MS = 1000 * 60 * 15; // 15 minutes
const HOTLINK_CACHE_MAX = 35000;
const HOTLINK_CACHE_DISK_PATH = '/tmp/gbza-hotlink-cache-v8.json';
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
  'www.spar.co.za',
  'spar.co.za',
  'assets.woolworthsstatic.co.za',
  'www.woolworths.co.za',
  'media.guzzle.co.za',
  'my-catalogue.co.za',
  'eu.kimbicdn.com',
  'grocery-buddy-za.github.io',
  'images.grocerybuddyza.co.za',
]);

async function ensureHotlinkCacheLoaded() {
  if (hotlinkCacheLoaded) return;
  hotlinkCacheLoaded = true;
  const manifestExpiresAt = Date.now() + HOTLINK_MANIFEST_TTL_MS;

  const normalizeCachedUrl = (
    url: string | null | undefined,
    store?: string
  ): string | null => {
    if (!url || typeof url !== 'string') return null;
    const mapped = mapUrlToLocalIndexAsset(url, localIndexLookup);
    const resolved = resolveProductImageSrc(mapped || url, store);
    if (!resolved || !/^https:\/\//i.test(resolved)) return null;
    return resolved;
  };

  const readIndexJson = async (filename: string): Promise<string> => {
    for (const dir of ['data/indexes', 'public/assets/aistudio']) {
      try {
        return await fs.readFile(path.join(__dirname, dir, filename), 'utf8');
      } catch {
        // try next directory
      }
    }
    return '{}';
  };

  try {
    const [woolRaw, checkersRaw, pnpRaw] = await Promise.all([
      readIndexJson('images_index_6bbad947.json'),
      readIndexJson('images_index_c90e93ea.json'),
      readIndexJson('images_index_e7696499.json'),
    ]);
    localIndexLookup = buildLocalIndexLookup(
      JSON.parse(woolRaw) as Record<string, string>,
      JSON.parse(checkersRaw) as Record<string, string>,
      undefined,
      JSON.parse(pnpRaw) as Record<string, string>
    );
  } catch {
    // Optional asset indexes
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
        const normalized = normalizeCachedUrl(url);
        if (!normalized || !isImageUrlSizeCompatible(bk, normalized)) continue;
        BRAND_HOTLINK_CACHE.set(bk, {url: normalized, expiresAt: manifestExpiresAt});
      }
    }
    if (manifest.exact) {
      for (const [k, url] of Object.entries(manifest.exact)) {
        const colonIdx = k.indexOf(':');
        const storeKey = colonIdx > -1 ? k.slice(0, colonIdx) : undefined;
        const itemName = colonIdx > -1 ? k.slice(colonIdx + 1) : k;
        const normalized = normalizeCachedUrl(url, storeKey);
        if (!normalized || !isImageUrlSizeCompatible(itemName, normalized)) continue;
        HOTLINK_CACHE.set(k, {url: normalized, expiresAt: manifestExpiresAt});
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
        const colonIdx = k.indexOf(':');
        const storeKey = colonIdx > -1 ? k.slice(0, colonIdx) : undefined;
        const itemName = colonIdx > -1 ? k.slice(colonIdx + 1) : k;
        const normalizedUrl = v.url ? normalizeCachedUrl(v.url, storeKey) : null;
        if (
          v.url &&
          (!normalizedUrl || !isImageUrlSizeCompatible(itemName, normalizedUrl))
        ) {
          prunedStaleDiskEntry = true;
          continue;
        }
        HOTLINK_CACHE.set(k, {url: normalizedUrl, expiresAt: v.expiresAt});
        if (normalizedUrl && colonIdx > -1) {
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
    if (!match?.[0]) return null;
    return isImageUrlSizeCompatible(productName, match[0]) ? match[0] : null;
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
    if (!cached.url || isImageUrlSizeCompatible(name, cached.url)) {
      return cached.url;
    }
  }

  const privateBrand = isPrivateStoreBrandName(name);
  const brandKey = !privateBrand ? makeBrandCacheKey(name) : '';
  if (brandKey && isSizeAndPackCompatible(name, brandKey)) {
    const brandCached = BRAND_HOTLINK_CACHE.get(brandKey);
    if (
      brandCached &&
      brandCached.expiresAt > now &&
      (!brandCached.url || isImageUrlSizeCompatible(name, brandCached.url))
    ) {
      HOTLINK_CACHE.set(key, {
        url: brandCached.url,
        expiresAt: brandCached.expiresAt,
      });
      return brandCached.url;
    }
    const brandInflight = BRAND_HOTLINK_INFLIGHT.get(brandKey);
    if (brandInflight) {
      const sharedUrl = await brandInflight;
      const safeSharedUrl =
        sharedUrl && isImageUrlSizeCompatible(name, sharedUrl)
          ? sharedUrl
          : null;
      HOTLINK_CACHE.set(key, {
        url: safeSharedUrl,
        expiresAt:
          Date.now() + (safeSharedUrl ? HOTLINK_HIT_TTL_MS : HOTLINK_MISS_TTL_MS),
      });
      return safeSharedUrl;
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
      } else if (store === 'spar') {
        primaryTasks.push(queryPromoFomoHotlink(name, 'spar', false));
        if (!privateBrand) {
          primaryTasks.push(queryPnpHotlink(name, 'spar', false));
          primaryTasks.push(queryTakealotHotlink(name, 'spar'));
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

      // Compact fallback tier only when the shortened query actually differs
      if (!resolvedUrl) {
        const primaryTerm = cleanHotlinkSearchTerm(name, false, false);
        const compactTerm = cleanHotlinkSearchTerm(name, true, false);
        const runCompact = shouldRunCompactFallbackQuery(primaryTerm, compactTerm);
        const fallbackTasks: Array<Promise<string | null>> = [];
        if (runCompact) {
          fallbackTasks.push(queryPromoFomoHotlink(name, store, true));
          if (store === 'pnp' || !privateBrand) {
            fallbackTasks.push(queryPnpHotlink(name, store, true));
          }
          if (!privateBrand) {
            fallbackTasks.push(queryTakealotHotlink(name, store, true));
          }
        }
        if (!privateBrand) {
          fallbackTasks.push(queryOpenFoodFactsHotlink(name, store));
          if (runCompact && (store === 'dischem' || store === 'clicks')) {
            fallbackTasks.push(queryOpenBeautyFactsHotlink(name, store, true));
          }
        }
        if (fallbackTasks.length > 0) {
          resolvedUrl = await firstValidHotlink(fallbackTasks);
        }
      }
    }

    if (resolvedUrl) {
      resolvedUrl = mapUrlToLocalIndexAsset(resolvedUrl, localIndexLookup) || resolvedUrl;
      if (!isImageUrlSizeCompatible(name, resolvedUrl)) {
        resolvedUrl = null;
      }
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
    if (brandKey) {
      if (BRAND_HOTLINK_CACHE.size >= HOTLINK_CACHE_MAX) {
        const firstBrandKey = BRAND_HOTLINK_CACHE.keys().next().value;
        if (firstBrandKey) BRAND_HOTLINK_CACHE.delete(firstBrandKey);
      }
      BRAND_HOTLINK_CACHE.set(brandKey, {url: resolvedUrl, expiresAt});
    }
    scheduleHotlinkDiskFlush();
    return resolvedUrl;
  })();

  HOTLINK_INFLIGHT.set(key, task);
  if (brandKey) {
    BRAND_HOTLINK_INFLIGHT.set(brandKey, task);
  }
  try {
    return await task;
  } finally {
    HOTLINK_INFLIGHT.delete(key);
    if (brandKey && BRAND_HOTLINK_INFLIGHT.get(brandKey) === task) {
      BRAND_HOTLINK_INFLIGHT.delete(brandKey);
    }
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
  phone?: string;
  directionsUrl: string;
}

const NOMINATIM_USER_AGENT = 'GroceryBuddyZA/1.0 (https://www.grocerybuddyza.co.za)';
const NEARBY_STORES_CACHE = new Map<
  string,
  {branches: OsmNearbyStoreBranch[]; resolvedArea?: string; expiresAt: number}
>();
const AREA_CENTER_CACHE = new Map<string, {lat: number; lng: number; expiresAt: number}>();
const NEARBY_STORES_TTL_MS = 1000 * 60 * 15;

const OSM_STORE_META: Record<HotlinkStore, {queryTerm: string; label: string}> = {
  checkers: {queryTerm: 'Checkers', label: 'Checkers'},
  pnp: {queryTerm: 'Pick n Pay', label: 'Pick n Pay'},
  shoprite: {queryTerm: 'Shoprite', label: 'Shoprite'},
  spar: {queryTerm: 'SPAR', label: 'SPAR'},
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
      lat.toFixed(2)
    )}&lon=${encodeURIComponent(lng.toFixed(2))}&format=jsonv2&addressdetails=1`;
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

async function geocodeAreaCenterZa(
  area: string
): Promise<{lat: number; lng: number} | null> {
  const clean = area.trim();
  if (!clean) return null;
  const key = clean.toLowerCase();
  const now = Date.now();
  const cached = AREA_CENTER_CACHE.get(key);
  if (cached && cached.expiresAt > now) {
    return {lat: cached.lat, lng: cached.lng};
  }
  try {
    const params = new URLSearchParams({
      q: `${clean}, South Africa`,
      format: 'jsonv2',
      countrycodes: 'za',
      limit: '1',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const hits = (await res.json()) as Array<{lat?: string; lon?: string}>;
    const first = hits?.[0];
    const lat = Number(first?.lat);
    const lng = Number(first?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (AREA_CENTER_CACHE.size > 300) {
      const oldest = AREA_CENTER_CACHE.keys().next().value;
      if (oldest) AREA_CENTER_CACHE.delete(oldest);
    }
    AREA_CENTER_CACHE.set(key, {lat, lng, expiresAt: now + 1000 * 60 * 60 * 6});
    return {lat, lng};
  } catch {
    return null;
  }
}

async function searchNominatimStoreBranch(
  store: HotlinkStore,
  coords: {lat: number; lng: number} | null,
  area: string,
  timeoutMs = 4000
): Promise<{branch: OsmNearbyStoreBranch | null; failed: boolean}> {
  const meta = OSM_STORE_META[store];
  const isPostcode = /^\d{4}$/.test(area.trim());
  const q = area
    ? isPostcode
      ? `${meta.queryTerm}, ${area.trim()}, South Africa`
      : `${meta.queryTerm}, ${area}, South Africa`
    : `${meta.queryTerm}, South Africa`;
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
      signal: AbortSignal.timeout(Math.max(1200, timeoutMs)),
    });
    if (!res.ok) return {branch: null, failed: true};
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
        phone?: string;
        'contact:phone'?: string;
      };
      address?: {
        road?: string;
        suburb?: string;
        city?: string;
        town?: string;
      };
    }>;
    if (!Array.isArray(hits) || hits.length === 0) return {branch: null, failed: false};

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
    if (!best) return {branch: null, failed: false};
    const {h, hLat, hLng, dist} = best;
    const parsedHours = parseOsmOpeningHours(h.extratags?.opening_hours);
    const phone = (h.extratags?.phone || h.extratags?.['contact:phone'] || '').trim() || undefined;
    const addrParts = [
      h.address?.road,
      h.address?.suburb,
      h.address?.city || h.address?.town,
    ].filter(Boolean);
    const address =
      addrParts.join(', ') ||
      (h.display_name ? h.display_name.split(',').slice(0, 3).join(',').trim() : area || 'South Africa');

    return {
      branch: {
        store,
        name: h.name?.trim() || `${meta.label}${area ? ` ${area}` : ''}`,
        address,
        lat: hLat,
        lng: hLng,
        distanceKm: dist !== undefined ? Number(dist.toFixed(1)) : undefined,
        ...parsedHours,
        phone,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${hLat},${hLng}`,
      },
      failed: false,
    };
  } catch {
    return {branch: null, failed: true};
  }
}

type LiveStoreCatalogue = LiveFlyerEntry;

const LIVE_CATALOGUE_CACHE_TTL_MS = FLYER_REFRESH_INTERVAL_MS;
const MANUAL_FLYER_REFRESH_COOLDOWN_MS = 60_000;
let liveCatalogueCache: {
  data: LiveStoreCatalogue[];
  expiresAt: number;
  refreshedAt: string;
  nextRefreshAt: string;
  refreshedAtMs: number;
} | null = null;
let inFlightLiveCatalogueFetch: Promise<{
  catalogues: LiveStoreCatalogue[];
  refreshedAt: string | null;
  nextRefreshAt: string | null;
  cached: boolean;
}> | null = null;

async function readLiveCatalogueDiskSnapshot(): Promise<LiveFlyerCacheSnapshot | null> {
  try {
    const raw = await fs.readFile(FLYER_DISK_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (
      isCompleteLiveFlyerSnapshot(parsed, Date.now(), FLYER_DISK_CACHE_MAX_AGE_MS)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeLiveCatalogueDiskSnapshot(
  snapshot: LiveFlyerCacheSnapshot
): Promise<void> {
  try {
    await fs.writeFile(
      FLYER_DISK_CACHE_PATH,
      JSON.stringify(snapshot),
      'utf8'
    );
  } catch {
    // Non-fatal if container tmpfs is read-only
  }
}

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
  const clean = decodeHtmlEntities(rawText)
    .replace(/^valid\s+(?:from\s+)?/i, '')
    .replace(/\s*[.,;:]+\s*$/g, '')
    .trim();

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

const STORE_CATALOGUE_META: Record<
  HotlinkStore,
  {
    slug: string;
    store: string;
    url: string;
    color: string;
    defaultTitle: string;
    defaultValidLabel: string;
    stripPrefix: RegExp;
    kimbinoAltRe: RegExp;
  }
> = {
  pnp: {
    slug: 'pick-n-pay',
    store: 'Pick n Pay',
    url: 'https://www.pnp.co.za',
    color: '#003876',
    defaultTitle: 'Pick n Pay Weekly Specials',
    defaultValidLabel: 'Weekly specials',
    stripPrefix: /^Pick\s*n\s*Pay\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Pick\s*n\s*Pay/i,
  },
  shoprite: {
    slug: 'shoprite',
    store: 'Shoprite',
    url: 'https://www.shoprite.co.za',
    color: '#D9261C',
    defaultTitle: 'Shoprite Specials',
    defaultValidLabel: 'Weekly specials',
    stripPrefix: /^Shoprite\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Shoprite/i,
  },
  spar: {
    slug: 'spar',
    store: 'SPAR',
    url: 'https://www.spar.co.za',
    color: '#00843D',
    defaultTitle: 'SPAR Specials',
    defaultValidLabel: 'Weekly specials',
    stripPrefix: /^SPAR\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /SPAR/i,
  },
  checkers: {
    slug: 'checkers',
    store: 'Checkers',
    url: 'https://www.checkers.co.za',
    color: '#007B7F',
    defaultTitle: 'Checkers Specials',
    defaultValidLabel: 'Weekly specials',
    stripPrefix: /^Checkers\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Checkers/i,
  },
  woolworths: {
    slug: 'woolworths',
    store: 'Woolworths',
    url: 'https://www.woolworths.co.za/content/look/wconnect-store-catalogue/_/A-cmp216143',
    color: '#18181B',
    defaultTitle: 'Daily Difference',
    defaultValidLabel: 'Weekly specials',
    stripPrefix: /^Woolworths\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Woolworths/i,
  },
  makro: {
    slug: 'makro',
    store: 'Makro',
    url: 'https://www.makro.co.za',
    color: '#004B93',
    defaultTitle: 'Makro Specials',
    defaultValidLabel: 'Specials catalogue',
    stripPrefix: /^Makro\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Makro/i,
  },
  dischem: {
    slug: 'dis-chem',
    store: 'Dis-Chem',
    url: 'https://www.dischem.co.za',
    color: '#007A33',
    defaultTitle: 'Dis-Chem Specials',
    defaultValidLabel: 'Specials catalogue',
    stripPrefix: /^Dis-?Chem\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Dis-?Chem/i,
  },
  clicks: {
    slug: 'clicks',
    store: 'Clicks',
    url: 'https://clicks.co.za',
    color: '#11468F',
    defaultTitle: 'Clicks Specials',
    defaultValidLabel: 'Specials catalogue',
    stripPrefix: /^Clicks\s+catalogue\s*[-–:]?\s*/i,
    kimbinoAltRe: /Clicks/i,
  },
};

const STORE_CATALOGUE_ORDER: HotlinkStore[] = [
  'pnp',
  'shoprite',
  'spar',
  'checkers',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

const FLYER_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';

async function fetchLivePnpSlides(
  todayInfo: {year: number; isoDate: string}
): Promise<ScoredFlyerSlide[]> {
  try {
    const res = await fetch(
      'https://www.pnp.co.za/pnphybris/v2/pnp-spa/cms/pages?pageType=ContentPage&pageLabelOrId=/catalogues&fields=FULL',
      {
        headers: {Accept: 'application/json', 'User-Agent': 'GroceryBuddyZA/1.0'},
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return [];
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

    const candidates: ScoredFlyerSlide[] = [];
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
      )
        .replace(/^Pick\s*n\s*Pay\s+/i, '')
        .trim() || 'Weekly specials';
      const rawValidity = decodeHtmlEntities(
        html.match(/cat-validity-date[^>]*>(.*?)<\/p>/i)?.[1] || ''
      );
      const {validLabel, expiresOn} = parseCatalogueDateRange(
        rawValidity,
        todayInfo.year
      );
      if (expiresOn && expiresOn < todayInfo.isoDate) continue;
      if (/\bcellular\b/i.test(rawTitle)) continue;

      let score = 40;
      if (/featured/i.test(comp.styleClassOverride || '')) score += 20;
      if (/weekly specials/i.test(rawTitle)) score += 30;
      if (/festive specials/i.test(rawTitle) && !/hyper/i.test(rawTitle)) score += 24;
      if (/gifting/i.test(rawTitle) && !/hyper/i.test(rawTitle)) score += 18;
      if (/hypermarket festive/i.test(rawTitle)) score += 14;
      if (/liquor/i.test(rawTitle)) score += 10;
      if (/bulk|outdoor/i.test(rawTitle)) score += 6;
      if (/\bday\s+specials\b/i.test(rawTitle)) score += 2;

      candidates.push({
        title: rawTitle,
        validLabel,
        url: STORE_CATALOGUE_META.pnp.url,
        image: imageUrl,
        expiresOn,
        score,
      });
    }

    return candidates;
  } catch {
    return [];
  }
}

async function fetchLiveGuzzleSlides(
  todayInfo: {year: number; isoDate: string}
): Promise<Partial<Record<HotlinkStore, ScoredFlyerSlide[]>>> {
  const out: Partial<Record<HotlinkStore, ScoredFlyerSlide[]>> = {};
  try {
    const res = await fetch(
      'https://www.guzzle.co.za/specials/latest-online-catalogues',
      {
        headers: {'User-Agent': FLYER_BROWSER_UA, Accept: 'text/html'},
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

    const narrowRegionalBrandRe =
      /\b(?:northern cape|eastern cape|kwazulu-?natal|free state)\b/i;
    const narrowSingleBrandRe =
      /\b(?:maggi|english blazer|white star|gillette|fair cape|alette'?s rusks|krush|old spice|golden cloud|darling olives|rhodes jelly|sir fruit|vocca|pro2|steri stumpie|cherry|farm yard|hamba)\b/i;

    for (const storeKey of STORE_CATALOGUE_ORDER) {
      if (storeKey === 'pnp') continue;
      const cfg = STORE_CATALOGUE_META[storeKey];
      const prefixRe =
        storeKey === 'dischem'
          ? /^Dis-?Chem\b/i
          : storeKey === 'spar'
            ? /^(?:SPAR|SUPERSPAR|KWIKSPAR|TOPS\s+AT\s+SPAR)\b/i
            : new RegExp(`^${cfg.store}\\b`, 'i');

      const general: ScoredFlyerSlide[] = [];
      const secondary: ScoredFlyerSlide[] = [];

      for (const m of matches) {
        const image = m[1];
        const alt = decodeHtmlEntities(m[2]);
        if (!prefixRe.test(alt)) continue;

        const dateParen = alt.match(/\(([^)]+)\)\s*$/)?.[1] || '';
        const {validLabel, expiresOn} = parseCatalogueDateRange(
          dateParen,
          todayInfo.year
        );
        if (expiresOn && expiresOn < todayInfo.isoDate) continue;

        const cleanTitle =
          alt
            .replace(prefixRe, '')
            .replace(/\s*\([^)]+\)\s*$/, '')
            .replace(/^\s*(?:western cape|gauteng|eastern cape|kwazulu-?natal|northern cape(?:\s*&\s*free state)?)\s*[:|-]?\s*/i, '')
            .split(':')
            .pop()
            ?.trim() || cfg.defaultTitle;

        const isOutOfRegionSingleBrand =
          narrowSingleBrandRe.test(alt) ||
          (narrowRegionalBrandRe.test(alt) && !/stokvel|festive|christmas|hyper value|bulk|liquor|month[- ]?end|clover/i.test(alt));

        let score = 20;
        if (/gauteng|national/i.test(alt) || !/western cape|eastern cape|kwazulu-?natal|northern cape/i.test(alt)) {
          score += 22;
        }
        if (/christmas|festive entertaining|save more|daily difference|weekly|month[- ]?end/i.test(alt)) {
          score += 22;
        }
        if (/stokvel|cash\s*&\s*carry|mid[- ]?month|bulk|hyper/i.test(alt)) {
          score += 14;
        }
        if (/gifting|glow up|clover|dairy|cheese/i.test(alt)) {
          score += 12;
        }
        if (/liquor/i.test(alt)) {
          score += 10;
        }
        if (/country road|trenery|witchery|little me/i.test(alt)) {
          continue;
        }

        const slide: ScoredFlyerSlide = {
          title: cleanTitle,
          validLabel,
          url: cfg.url,
          image,
          expiresOn,
          score,
        };
        if (isOutOfRegionSingleBrand) {
          secondary.push({...slide, score: score - 25});
        } else {
          general.push(slide);
        }
      }

      if (general.length > 0) {
        out[storeKey] = general;
      } else if (secondary.length > 0) {
        out[storeKey] = secondary.slice(0, 2);
      }
    }
  } catch {
    // Graceful empty fallback if external host is unreachable
  }
  return out;
}

async function fetchLiveMyCatalogueSlides(
  storeKey: HotlinkStore,
  todayInfo: {year: number; isoDate: string}
): Promise<ScoredFlyerSlide[]> {
  const cfg = STORE_CATALOGUE_META[storeKey];
  try {
    const res = await fetch(`https://my-catalogue.co.za/${cfg.slug}`, {
      headers: {'User-Agent': FLYER_BROWSER_UA, Accept: 'text/html'},
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class=["']leaflet-detail["'][^>]*>/i).slice(1);
    const candidates: ScoredFlyerSlide[] = [];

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
        .replace(/([A-Za-z])&\s+([A-Za-z])/g, '$1 & $2')
        .replace(/([A-Za-z])\s+&([A-Za-z])/g, '$1 & $2')
        .replace(/\s+/g, ' ')
        .trim();
      const title = rawName || cfg.defaultTitle;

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
      if (/\bcellular|chanukah\b/i.test(title)) continue;

      let score = 20;
      if (storeKey === 'shoprite') {
        if (/christmas favourites|christmas guaranteed/i.test(title)) score += 35;
        else if (/clover|dairy|cheese/i.test(title)) score += 30;
        else if (/stokvel|mid[- ]?month/i.test(title)) score += 26;
        else if (/cash\s*&\s*carry|weekend rush/i.test(title)) score += 22;
        else if (/liquorshop festive savings/i.test(title)) score += 20;
        else if (/liquor/i.test(title)) score += 16;
      } else if (storeKey === 'woolworths') {
        if (/daily difference/i.test(title)) score += 35;
        else if (/food|specials|wrewards|festive/i.test(title)) score += 20;
        else if (/taste/i.test(title)) score -= 5;
      } else {
        if (/weekly|from start to festive|save more|festive specials|month[- ]?end|gift/i.test(title)) {
          score += 28;
        }
        if (/savings|grocery|food|gauteng|bulk|liquor|toast|specials/i.test(title)) {
          score += 14;
        }
      }
      if (rawName) score += 6;
      if (/-600-100000\./i.test(image)) score += 4;
      if (expiresOn) score += 8;

      // Skip year-long generic Dis-Chem/Makro placeholder brochures when real dated promos exist
      const isYearLong =
        /23\/01\s*-\s*31\/12/i.test(dateSource) ||
        (!expiresOn && storeKey === 'dischem' && /summer/i.test(title));
      if (isYearLong) score -= 20;

      candidates.push({
        title,
        validLabel: validLabel || cfg.defaultValidLabel,
        url: cfg.url,
        image,
        expiresOn,
        score,
      });
    }

    return candidates;
  } catch {
    return [];
  }
}

async function fetchLiveKimbinoFallback(
  storeKey: HotlinkStore,
  todayInfo: {year: number; isoDate: string}
): Promise<ScoredFlyerSlide[]> {
  const cfg = STORE_CATALOGUE_META[storeKey];
  try {
    const res = await fetch(`https://www.kimbino.co.za/${cfg.slug}/`, {
      headers: {'User-Agent': FLYER_BROWSER_UA, Accept: 'text/html'},
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<img[^>]+src=["'](https:\/\/eu\.kimbicdn\.com\/[^"']+)["'][^>]*alt=["']([^"']+)["']/gi
      ),
    ];

    const out: ScoredFlyerSlide[] = [];
    for (const m of matches) {
      const image = m[1];
      const alt = decodeHtmlEntities(m[2]);
      if (/logo\.png/i.test(image) || !cfg.kimbinoAltRe.test(alt)) continue;
      if (alt.trim().toLowerCase() === cfg.store.toLowerCase()) continue;
      const dateMatch = alt.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      let validLabel = cfg.defaultValidLabel;
      if (dateMatch) {
        const [d, mo, y] = dateMatch[1].split('/').map(Number);
        if (mo >= 1 && mo <= 12) {
          validLabel = `From ${d} ${SHORT_MONTHS[mo]} ${y}`;
        }
      }
      out.push({
        title: cfg.defaultTitle,
        validLabel,
        url: cfg.url,
        image,
        expiresOn: todayInfo.isoDate,
        score: 5,
      });
      if (out.length >= 4) break;
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Store Flyers Convention (saved user preference):
 * Whenever a store has multiple active flyers (especially Shoprite: Christmas
 * Favourites, Clover Dairy, Cash & Carry Stokvel/Mid-Month/Weekend Rush, and
 * LiquorShop leaflets), keep all distinct active flyers in `flyers[]` so the
 * Specials view rotates through them automatically. Keep top-level `title`,
 * `validLabel`, `image`, and `expiresOn` pointing to `flyers[0]`.
 */
async function fetchFreshLiveStoreCatalogues(): Promise<LiveStoreCatalogue[]> {
  const todayInfo = getJhbNowInfo();
  const [pnpDirect, guzzleMap, myCatResults] = await Promise.all([
    fetchLivePnpSlides(todayInfo),
    fetchLiveGuzzleSlides(todayInfo),
    Promise.all(
      STORE_CATALOGUE_ORDER.map(async (storeKey) => {
        const slides = await fetchLiveMyCatalogueSlides(storeKey, todayInfo);
        return [storeKey, slides] as const;
      })
    ),
  ]);

  const myCatMap = Object.fromEntries(myCatResults) as Record<
    HotlinkStore,
    ScoredFlyerSlide[]
  >;

  const ordered: LiveStoreCatalogue[] = [];
  for (const storeKey of STORE_CATALOGUE_ORDER) {
    const cfg = STORE_CATALOGUE_META[storeKey];
    let combined: ScoredFlyerSlide[] = [];

    if (storeKey === 'pnp') {
      // Official PnP CMS API carries full-res verified flyers with exact dates
      combined = pnpDirect.length > 0 ? [...pnpDirect] : [...(myCatMap.pnp || [])];
    } else {
      combined = [
        ...(myCatMap[storeKey] || []),
        ...(guzzleMap[storeKey] || []),
      ];
    }

    let flyers = dedupeAndOrderFlyerSlides(combined, todayInfo.isoDate, 6);
    if (flyers.length === 0) {
      const kimbinoSlides = await fetchLiveKimbinoFallback(storeKey, todayInfo);
      flyers = dedupeAndOrderFlyerSlides(kimbinoSlides, todayInfo.isoDate, 4);
    }

    if (flyers.length > 0) {
      const primary = flyers[0];
      ordered.push({
        storeKey,
        store: cfg.store,
        title: primary.title,
        validLabel: primary.validLabel,
        url: cfg.url,
        color: cfg.color,
        image: primary.image,
        expiresOn: primary.expiresOn,
        flyers,
        source: 'live',
      });
    } else if (storeKey === 'spar') {
      const fallbackSlide: NonNullable<LiveStoreCatalogue['flyers']>[number] = {
        title: cfg.defaultTitle,
        validLabel: cfg.defaultValidLabel,
        url: cfg.url,
        image: '/catalogue-spar.svg',
      };
      ordered.push({
        storeKey,
        store: cfg.store,
        title: cfg.defaultTitle,
        validLabel: cfg.defaultValidLabel,
        url: cfg.url,
        color: cfg.color,
        image: fallbackSlide.image,
        flyers: [fallbackSlide],
        source: 'live',
      });
    }
  }
  return ordered;
}

async function getLiveStoreCatalogues(options?: {
  forceRefresh?: boolean;
}): Promise<{
  catalogues: LiveStoreCatalogue[];
  refreshedAt: string | null;
  nextRefreshAt: string | null;
  cached: boolean;
}> {
  const now = Date.now();
  const forceRefresh = Boolean(options?.forceRefresh);

  if (
    forceRefresh &&
    liveCatalogueCache &&
    now - liveCatalogueCache.refreshedAtMs < MANUAL_FLYER_REFRESH_COOLDOWN_MS
  ) {
    return {
      catalogues: liveCatalogueCache.data,
      refreshedAt: liveCatalogueCache.refreshedAt,
      nextRefreshAt: liveCatalogueCache.nextRefreshAt,
      cached: true,
    };
  }

  const hasSparInMem = Boolean(
    liveCatalogueCache?.data?.some((entry) => entry.storeKey === 'spar')
  );

  if (
    !forceRefresh &&
    liveCatalogueCache &&
    hasSparInMem &&
    liveCatalogueCache.expiresAt > now
  ) {
    return {
      catalogues: liveCatalogueCache.data,
      refreshedAt: liveCatalogueCache.refreshedAt,
      nextRefreshAt: liveCatalogueCache.nextRefreshAt,
      cached: true,
    };
  }

  if (!forceRefresh && (!liveCatalogueCache || !hasSparInMem)) {
    const diskSnapshot = await readLiveCatalogueDiskSnapshot();
    if (diskSnapshot) {
      const diskRefreshedMs = Date.parse(diskSnapshot.refreshedAt);
      const diskExpiresMs =
        Date.parse(diskSnapshot.nextRefreshAt) ||
        diskRefreshedMs + LIVE_CATALOGUE_CACHE_TTL_MS;
      liveCatalogueCache = {
        data: diskSnapshot.catalogues,
        expiresAt: diskExpiresMs,
        refreshedAt: diskSnapshot.refreshedAt,
        nextRefreshAt: diskSnapshot.nextRefreshAt,
        refreshedAtMs: diskRefreshedMs,
      };
      if (diskExpiresMs > now) {
        return {
          catalogues: diskSnapshot.catalogues,
          refreshedAt: diskSnapshot.refreshedAt,
          nextRefreshAt: diskSnapshot.nextRefreshAt,
          cached: true,
        };
      }
    }
  }

  if (inFlightLiveCatalogueFetch) {
    return inFlightLiveCatalogueFetch;
  }

  inFlightLiveCatalogueFetch = (async () => {
    try {
      const ordered = await fetchFreshLiveStoreCatalogues();
      if (ordered.length > 0) {
        const fetchedAtMs = Date.now();
        const schedule = computeFlyerSchedule(
          fetchedAtMs,
          LIVE_CATALOGUE_CACHE_TTL_MS
        );
        liveCatalogueCache = {
          data: ordered,
          expiresAt: schedule.expiresAtMs,
          refreshedAt: schedule.refreshedAtIso,
          nextRefreshAt: schedule.nextRefreshAtIso,
          refreshedAtMs: fetchedAtMs,
        };
        void writeLiveCatalogueDiskSnapshot({
          refreshedAt: schedule.refreshedAtIso,
          nextRefreshAt: schedule.nextRefreshAtIso,
          catalogues: ordered,
        });
        return {
          catalogues: ordered,
          refreshedAt: schedule.refreshedAtIso,
          nextRefreshAt: schedule.nextRefreshAtIso,
          cached: false,
        };
      }

      if (liveCatalogueCache) {
        return {
          catalogues: liveCatalogueCache.data,
          refreshedAt: liveCatalogueCache.refreshedAt,
          nextRefreshAt: liveCatalogueCache.nextRefreshAt,
          cached: true,
        };
      }
      return {
        catalogues: [],
        refreshedAt: null,
        nextRefreshAt: null,
        cached: false,
      };
    } finally {
      inFlightLiveCatalogueFetch = null;
    }
  })();

  return inFlightLiveCatalogueFetch;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct client IPs

  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.path === '/api/product-images-stream') {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  let canonicalOriginUrl: URL | null = null;
  if (process.env.CANONICAL_ORIGIN) {
    try {
      const parsed = new URL(process.env.CANONICAL_ORIGIN.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        canonicalOriginUrl = parsed;
      }
    } catch {
      canonicalOriginUrl = null;
    }
  }

  const isProd = process.env.NODE_ENV === 'production';

  app.use((req, res, next) => {
    const isFirebaseProxyPath =
      isFirebaseAuthProxyPath(req.path) || req.path === '/__/firebase';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), geolocation=(self), microphone=(self)'
    );

    if (!isFirebaseProxyPath) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      if (isProd) {
        res.setHeader('Content-Security-Policy', buildCspHeader({isProd: true}));
      }
    }

    if (
      process.env.NODE_ENV === 'production' &&
      (req.secure || req.headers['x-forwarded-proto'] === 'https')
    ) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }

    if (
      isProd &&
      canonicalOriginUrl &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      req.path !== '/api/health' &&
      !req.path.startsWith('/.well-known/') &&
      !isFirebaseProxyPath
    ) {
      const reqHost = (req.get('host') || '').trim();
      if (reqHost && !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(reqHost)) {
        const reqProto =
          req.headers['x-forwarded-proto']?.toString().split(',')[0].trim() ||
          req.protocol;
        const targetProto = canonicalOriginUrl.protocol.replace(/:$/, '');
        if (
          reqHost.toLowerCase() !== canonicalOriginUrl.host.toLowerCase() ||
          reqProto !== targetProto
        ) {
          const safePath = /^\/(?:[^/\\]|$)/.test(req.originalUrl)
            ? req.originalUrl
            : '/';
          return res.redirect(301, `${canonicalOriginUrl.origin}${safePath}`);
        }
      }
    }

    return next();
  });

  app.use(
    createProxyMiddleware({
      target: 'https://gen-lang-client-0582290167.firebaseapp.com',
      changeOrigin: true,
      pathFilter: (pathname) =>
        isFirebaseAuthProxyPath(pathname) || pathname === '/__/firebase',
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
    const isAdminRoute =
      req.path.startsWith('/admin/') || req.path.startsWith('/content-');
    const originAllowed =
      Boolean(origin) &&
      (allowedOrigins.includes(origin) ||
        isSameHostOrigin(origin, req.get('host')));
    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      isAdminRoute
        ? 'Content-Type,Authorization,X-AI-Token'
        : 'Content-Type,X-AI-Token'
    );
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

  const imageFinderRouter = createImageFinderRouter({
    rootDir: __dirname,
    createGeminiClient,
    modelNames: MODEL_NAMES,
  });

  const AI_TOKEN_SECRET =
    (process.env.AI_TOKEN_SECRET || '').trim() || randomBytes(32).toString('hex');

  const getAiClientKey = (req: express.Request): string => {
    const originHeader =
      typeof req.headers.origin === 'string' && req.headers.origin.trim()
        ? req.headers.origin.trim().replace(/\/+$/, '')
        : `${req.protocol}://${req.get('host') || 'localhost'}`;
    return `${req.ip || 'unknown'}|${originHeader.toLowerCase()}`;
  };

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

  const requireAiSessionToken: express.RequestHandler = (req, res, next) => {
    const rawToken = String(req.headers['x-ai-token'] || '').trim();
    if (!verifySignedAiToken(AI_TOKEN_SECRET, rawToken, getAiClientKey(req))) {
      return res.status(401).json({
        error: 'Session token missing or expired. Please try again.',
      });
    }
    return next();
  };

  app.get(
    '/api/ai-token',
    requireMealPlanOrigin,
    rateLimit(30, 60_000, {bucket: 'ai-token'}),
    (req, res) => {
      const issued = createSignedAiToken(AI_TOKEN_SECRET, getAiClientKey(req));
      return res.json(issued);
    }
  );

  let cachedCatalogueReport: {
    key: string;
    report: CatalogueVerifyReport;
  } | null = null;

  const getCachedCatalogueReport = async (): Promise<CatalogueVerifyReport | null> => {
    try {
      const masterPath = path.resolve(__dirname, 'public', 'catalogue.json');
      const indexPath = path.resolve(__dirname, 'public', 'catalogue-index.json');
      const [masterStat, indexStat] = await Promise.all([
        fs.stat(masterPath),
        fs.stat(indexPath),
      ]);
      const today = getJhbTodayIso();
      const key = `${masterStat.mtimeMs}:${indexStat.mtimeMs}:${today}`;
      if (cachedCatalogueReport && cachedCatalogueReport.key === key) {
        return cachedCatalogueReport.report;
      }
      const report = verifyCatalogueFiles({masterPath, indexPath, today});
      cachedCatalogueReport = {key, report};
      return report;
    } catch {
      return null;
    }
  };

  app.get('/api/admin/status', rateLimit(30, 60_000), asyncHandler(async (req, res) => {
    const verified = await imageFinderRouter.verifyAdminBearerToken(
      String(req.headers.authorization || '')
    );
    if (!verified.ok) {
      return res.json({isAdmin: false});
    }
    const catalogue = await getCachedCatalogueReport();
    return res.json({isAdmin: true, catalogue});
  }));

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

  app.use(
    '/api/receipt-parse',
    requireMealPlanOrigin,
    rateLimit(15, 60 * 60_000, {
      bucket: 'receipt-parse',
      message: 'Too many till slip scans. Please try again later.',
    }),
    express.json({limit: '4mb'}),
    (
      err: {status?: number; type?: string},
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({
          error: 'Receipt image is too large (max 4MB). Try a closer or clearer photo.',
        });
      }
      return next(err);
    }
  );

  app.use(
    '/api/list-photo-parse',
    requireMealPlanOrigin,
    rateLimit(15, 60 * 60_000, {
      bucket: 'list-photo-parse',
      message: 'Too many list photo scans. Please try again later.',
    }),
    express.json({limit: '4mb'}),
    (
      err: {status?: number; type?: string},
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({
          error: 'List photo is too large (max 4MB). Try a closer or clearer photo.',
        });
      }
      return next(err);
    }
  );

  const analyticsRouter = createAnalyticsRouter({
    rootDir: __dirname,
    verifyAdminBearerToken: imageFinderRouter.verifyAdminBearerToken,
    rateLimit,
  });
  app.use('/api', analyticsRouter);

  const askBuddyRouter = createAskBuddyRouter({
    rootDir: __dirname,
    createGeminiClient,
    modelNames: MODEL_NAMES,
    getClientKey: getAiClientKey,
  });
  app.use(
    '/api/ask-buddy',
    requireMealPlanOrigin,
    rateLimit(15, 60_000, {
      bucket: 'ask-buddy-min',
      message: 'Please wait a moment before asking another question.',
    }),
    express.json({limit: '24kb'}),
    (
      err: {status?: number; type?: string},
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        return res.status(413).json({error: 'Question payload too large.'});
      }
      return next(err);
    },
    requireAiSessionToken,
    askBuddyRouter
  );

  app.use(express.json({limit: '100kb'}));

  app.use('/api/feedback', rateLimit(5, 60_000));
  app.use(['/api/product-images', '/api/product-images-stream'], rateLimit(160, 60_000));
  app.use('/api/image-proxy', rateLimit(360, 60_000));
  app.use('/api/store-catalogues', rateLimit(30, 60_000));
  app.use('/api/nearby-stores', rateLimit(30, 60_000));
  app.use('/api/catalogue/download', rateLimit(15, 60_000));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ok: true, uptimeSec: Math.round(process.uptime())});
  });

  registerPushRoutes(app, rateLimit);

  app.get('/api/store-catalogues', asyncHandler(async (req, res) => {
    const forceRefresh =
      req.query.refresh === '1' ||
      req.query.refresh === 'true' ||
      req.query.force === '1';
    const result = await getLiveStoreCatalogues({forceRefresh});
    return res.json({
      ...result,
      refreshing: Boolean(inFlightLiveCatalogueFetch),
    });
  }));

  app.post('/api/store-catalogues/refresh', asyncHandler(async (_req, res) => {
    const result = await getLiveStoreCatalogues({forceRefresh: true});
    return res.json({
      ...result,
      refreshing: Boolean(inFlightLiveCatalogueFetch),
    });
  }));

  app.get('/api/nearby-stores', asyncHandler(async (req, res) => {
    const rawLat = Number(req.query.lat);
    const rawLng = Number(req.query.lng);
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng);
    const coords = hasCoords ? {lat: rawLat, lng: rawLng} : null;
    let area = String(req.query.area || '').trim().slice(0, 80);

    const requestedStores = String(
      req.query.stores || 'checkers,pnp,shoprite,spar,woolworths,makro,dischem,clicks'
    )
      .split(',')
      .map((s) => s.trim() as HotlinkStore)
      .filter((s): s is HotlinkStore =>
        ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'].includes(s)
      );

    const stores = requestedStores.length
      ? Array.from(new Set(requestedStores))
      : (['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'] as HotlinkStore[]);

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

    const deadlineAt = Date.now() + 8500;
    if (coords && !area) {
      area = (await reverseGeocodeAreaZa(coords.lat, coords.lng)) || '';
    }
    const distanceOrigin = coords || (area ? await geocodeAreaCenterZa(area) : null);

    const branches: OsmNearbyStoreBranch[] = [];
    const failedStores: HotlinkStore[] = [];
    // Respect Nominatim rate limits (2 queries at a time) while honoring an overall 8.5s deadline
    for (let i = 0; i < stores.length; i += 2) {
      const slice = stores.slice(i, i + 2);
      const remaining = deadlineAt - Date.now();
      if (remaining < 1000) {
        failedStores.push(...stores.slice(i));
        break;
      }
      const perQueryTimeout = Math.min(3500, remaining);
      const found = await Promise.all(
        slice.map(async (store) => ({
          store,
          result: await searchNominatimStoreBranch(store, distanceOrigin, area, perQueryTimeout),
        }))
      );
      for (const entry of found) {
        if (entry.result.branch) {
          branches.push(entry.result.branch);
        } else if (entry.result.failed) {
          failedStores.push(entry.store);
        }
      }
    }

    branches.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    if (failedStores.length === 0) {
      if (NEARBY_STORES_CACHE.size > 400) {
        const oldest = NEARBY_STORES_CACHE.keys().next().value;
        if (oldest) NEARBY_STORES_CACHE.delete(oldest);
      }
      NEARBY_STORES_CACHE.set(cacheKey, {
        branches,
        resolvedArea: area || undefined,
        expiresAt: now + NEARBY_STORES_TTL_MS,
      });
    }

    return res.json({
      branches,
      failedStores,
      partial: failedStores.length > 0,
      area: area || undefined,
      source: 'osm-nominatim',
    });
  }));

  app.get('/api/maps-config', (_req, res) => {
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    res.json({apiKey});
  });

  app.get('/api/product-image', asyncHandler(async (req, res) => {
    const rawStore = String(req.query.store || '').trim() as HotlinkStore;
    const rawName = String(req.query.name || '').trim().slice(0, 140);
    if (!['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'].includes(rawStore) || !rawName) {
      return res.status(400).json({error: 'Valid store and name are required.'});
    }
    const url = await resolveStoreProductHotlink(rawStore, rawName);
    return res.json({url});
  }));

  app.post('/api/product-images', asyncHandler(async (req, res) => {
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
              ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'].includes((x as {store?: string}).store || '') &&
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
  }));

  app.post('/api/product-images-stream', asyncHandler(async (req, res) => {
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
              ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths', 'makro', 'dischem', 'clicks'].includes((x as {store?: string}).store || '') &&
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
  }));

  app.get('/api/image-proxy', asyncHandler(async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 1024) {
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
    let targetUrl = parsed.toString();
    await ensureHotlinkCacheLoaded();
    const hosted = mapUrlToLocalIndexAsset(targetUrl, localIndexLookup);
    if (hosted) {
      if (shouldRedirectImageProxyToAsset(hosted)) {
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.redirect(302, hosted);
      }
      try {
        const hostedUrl = new URL(hosted);
        if (
          hostedUrl.protocol === 'https:' &&
          ALLOWED_IMAGE_PROXY_HOSTS.has(hostedUrl.hostname)
        ) {
          parsed = hostedUrl;
          targetUrl = hostedUrl.toString();
        }
      } catch {
        // Keep original parsed URL if mapped asset URL is invalid
      }
    }
    if (IMAGE_PROXY_FAIL_CACHE.has(targetUrl)) {
      res.setHeader('Cache-Control', 'public, max-age=1800');
      return res.status(404).send('Upstream image unavailable.');
    }
    const ALLOWED_RASTER_TYPES = new Set([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
    ]);
    try {
      let currentUrl = parsed;
      let upstream: Response | null = null;
      const MAX_REDIRECTS = 2;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        upstream = await fetch(currentUrl.toString(), {
          redirect: 'manual',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Referer: `${currentUrl.origin}/`,
            Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/gif;q=0.8',
          },
          signal: AbortSignal.timeout(10000),
        });
        if (
          upstream.status >= 300 &&
          upstream.status < 400 &&
          upstream.headers.get('location')
        ) {
          if (hop === MAX_REDIRECTS) {
            return res.status(502).send('Too many image redirects.');
          }
          let nextUrl: URL;
          try {
            nextUrl = new URL(upstream.headers.get('location')!, currentUrl);
          } catch {
            return res.status(502).send('Invalid image redirect.');
          }
          if (
            nextUrl.protocol !== 'https:' ||
            !ALLOWED_IMAGE_PROXY_HOSTS.has(nextUrl.hostname)
          ) {
            return res.status(403).send('Redirected image host not allowlisted.');
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }
      if (!upstream || !upstream.ok) {
        if (
          upstream &&
          (upstream.status === 403 || upstream.status === 404 || upstream.status === 410)
        ) {
          IMAGE_PROXY_FAIL_CACHE.add(targetUrl);
          res.setHeader('Cache-Control', 'public, max-age=1800');
        }
        return res.status(502).send('Upstream image unavailable.');
      }
      const rawContentType = (upstream.headers.get('content-type') || '').trim();
      const mimeOnly = rawContentType.split(';')[0].trim().toLowerCase();
      if (!ALLOWED_RASTER_TYPES.has(mimeOnly)) {
        IMAGE_PROXY_FAIL_CACHE.add(targetUrl);
        res.setHeader('Cache-Control', 'public, max-age=1800');
        return res.status(415).send('Unsupported upstream image format.');
      }
      const lenHeader = Number(upstream.headers.get('content-length') || '0');
      if (lenHeader > 5 * 1024 * 1024) {
        return res.status(413).send('Image too large.');
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 5 * 1024 * 1024) {
        IMAGE_PROXY_FAIL_CACHE.add(targetUrl);
        return res.status(502).send('Invalid upstream image payload.');
      }
      res.setHeader('Content-Type', mimeOnly);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return res.send(buf);
    } catch {
      IMAGE_PROXY_FAIL_CACHE.add(targetUrl, Date.now(), 1000 * 15);
      return res.status(504).send('Image proxy timeout.');
    }
  }));

  app.post('/api/meal-plan', requireAiSessionToken, asyncHandler(async (req, res) => {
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

    const cleanFocus = String(dietaryFocus || 'Family & Budget-friendly')
      .trim()
      .slice(0, 80);
    const cleanPrefs = String(preferences || 'None').trim().slice(0, 300);
    const cacheKey = makeAiCacheKey('meal-plan', {
      safeDays,
      safeServings,
      cleanFocus,
      cleanPrefs,
      pantrySummary,
      specialsHint,
    });
    const cached = AI_RESPONSE_CACHE.get(cacheKey);
    if (cached) {
      return res.json({...cached, cached: true});
    }

    const prompt = `Create a practical ${safeDays}-day South African meal plan for ${safeServings} people using the pantry items already on hand.

Pantry items available right now:
${pantrySummary}

Meal style / dietary focus: ${cleanFocus}
Extra user notes: ${cleanPrefs}${specialsHint}

Rules:
1. Prioritize using the pantry items listed above so the user buys as few extra groceries as possible.
2. Include Breakfast, Lunch, and Dinner for each day (and optionally a Snack if helpful).
3. Use natural South African everyday food terms where appropriate (e.g., pap, boerewors, chakalaka, sarmies, pilchards, samp, mince, vetkoek, etc. when ingredients match).
4. List exact pantry items used in pantryIngredientsUsed, and only genuinely missing items in missingIngredients.
5. Keep consolidatedShoppingList concise with clean grocery item names so they match South African supermarket searches.`;

    const maxOutputTokens = Math.min(2800, 700 + safeDays * 320);

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner, a warm, practical South African home-cook assistant. You maximize ingredients already in the user pantry, minimize grocery spend, and give clear step-by-step home recipes.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
          maxOutputTokens,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const result = {...parsed, generatedAt: Date.now()};
      AI_RESPONSE_CACHE.set(cacheKey, result);
      return res.json(result);
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  }));

  app.post('/api/meal-plan/refine', requireAiSessionToken, asyncHandler(async (req, res) => {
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

    const cleanInstruction = String(instruction).trim().slice(0, 400);
    const compactPlan = buildCompactRefinePlan(currentPlan);
    const planDays = Math.min(7, Math.max(1, compactPlan.days.length || 3));
    const cacheKey = makeAiCacheKey('meal-plan-refine', {
      cleanInstruction,
      pantrySummary,
      compactPlan,
    });
    const cached = AI_RESPONSE_CACHE.get(cacheKey);
    if (cached) {
      return res.json({...cached, cached: true});
    }

    const prompt = `Update this existing meal plan according to the user's request while continuing to prioritize their pantry items.

User request: "${cleanInstruction}"

Current pantry:
${pantrySummary}

Current meal plan summary (JSON):
${JSON.stringify(compactPlan)}

Return the complete updated meal plan JSON (concise 3-step recipes) and explain what changed in buddyReply.`;

    const maxOutputTokens = Math.min(2800, 700 + planDays * 320);

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner. Update the meal plan accurately according to the user feedback while keeping pantry-first cooking and clear South African supermarket ingredient names.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
          maxOutputTokens,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const result = {...parsed, generatedAt: Date.now()};
      AI_RESPONSE_CACHE.set(cacheKey, result);
      return res.json(result);
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  }));

  app.post('/api/receipt-parse', requireAiSessionToken, asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const rawDataUrl = typeof req.body?.imageDataUrl === 'string'
      ? req.body.imageDataUrl.trim()
      : '';
    const match = rawDataUrl.match(/^data:image\/(jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return res.status(400).json({
        error: 'Please upload a valid JPEG receipt image.',
      });
    }

    const base64Data = match[2];
    const buf = Buffer.from(base64Data, 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 2_500_000) {
      return res.status(413).json({
        error: 'Receipt image is too large after compression (max 2.5MB).',
      });
    }
    if (buf.byteLength < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return res.status(400).json({
        error: 'Uploaded image failed JPEG validation.',
      });
    }

    try {
      const response = await generateWithFallback(ai, {
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: base64Data,
                },
              },
              {
                text: 'Extract the store name, optional branch, purchase date (YYYY-MM-DD), purchased grocery line items (name, qty, unitPrice, lineTotal), and receipt total in ZAR from this South African supermarket till slip. Exclude tender/change/VAT/subtotal summary rows from lines. If quantity is omitted, use 1 and set unitPrice equal to lineTotal.',
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'You are a careful South African grocery till slip parser. Extract only printed line items, prices in Rands (ZAR), store name, and date. Never invent items or prices that are not printed on the slip.',
          responseMimeType: 'application/json',
          responseSchema: receiptParseResponseSchema,
          maxOutputTokens: 2048,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        store?: unknown;
        branch?: unknown;
        date?: unknown;
        lines?: Array<{
          name?: unknown;
          qty?: unknown;
          unitPrice?: unknown;
          lineTotal?: unknown;
        }>;
        total?: unknown;
      };

      const cleanStore = String(parsed.store || 'Unknown Store').trim().slice(0, 60) || 'Unknown Store';
      const cleanBranch = typeof parsed.branch === 'string'
        ? parsed.branch.trim().slice(0, 80)
        : undefined;
      const rawDate = String(parsed.date || '').trim();
      const fallbackDate = new Date().toISOString().slice(0, 10);
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;

      const rawLines = Array.isArray(parsed.lines) ? parsed.lines.slice(0, 150) : [];
      const sanitizedLines = rawLines
        .map((line, index) => {
          const name = String(line?.name || '').trim().slice(0, 140);
          const rawQty = Number(line?.qty);
          const qty = Number.isFinite(rawQty) && rawQty > 0
            ? Math.round(rawQty * 100) / 100
            : 1;
          const rawUnit = Number(line?.unitPrice);
          const rawTotal = Number(line?.lineTotal);
          let unitPrice = Number.isFinite(rawUnit) && rawUnit >= 0 ? Math.round(rawUnit * 100) / 100 : 0;
          let lineTotal = Number.isFinite(rawTotal) && rawTotal >= 0 ? Math.round(rawTotal * 100) / 100 : 0;
          if (unitPrice === 0 && lineTotal > 0) {
            unitPrice = Math.round((lineTotal / qty) * 100) / 100;
          } else if (lineTotal === 0 && unitPrice > 0) {
            lineTotal = Math.round(qty * unitPrice * 100) / 100;
          }
          const confidenceFlag = Math.abs(qty * unitPrice - lineTotal) > 0.05;
          return {
            id: `line-${index + 1}`,
            name,
            qty,
            unitPrice,
            lineTotal,
            confidenceFlag,
          };
        })
        .filter((l) => l.name.length > 0 && (l.lineTotal > 0 || l.unitPrice > 0));

      const rawTotal = Number(parsed.total);
      const linesSum = Math.round(
        sanitizedLines.reduce((acc, item) => acc + item.lineTotal, 0) * 100
      ) / 100;
      const total = Number.isFinite(rawTotal) && rawTotal > 0
        ? Math.round(rawTotal * 100) / 100
        : linesSum;

      return res.json({
        store: cleanStore,
        ...(cleanBranch ? {branch: cleanBranch} : {}),
        date: cleanDate,
        lines: sanitizedLines,
        total,
      });
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  }));

  app.post('/api/list-photo-parse', requireAiSessionToken, asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Photo list scanning is unavailable right now. Please add your items manually.',
      });
    }

    const rawDataUrl =
      typeof req.body?.imageDataUrl === 'string'
        ? req.body.imageDataUrl.trim()
        : '';
    const match = rawDataUrl.match(
      /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/
    );
    if (!match) {
      return res.status(400).json({
        error: 'Please upload a valid JPEG, PNG, or WebP image of your list.',
      });
    }

    const rawSubtype = match[1];
    const mimeType =
      rawSubtype === 'jpg' || rawSubtype === 'jpeg'
        ? 'image/jpeg'
        : `image/${rawSubtype}`;
    const base64Data = match[2];
    const buf = Buffer.from(base64Data, 'base64');
    if (buf.byteLength === 0 || buf.byteLength > 2_500_000) {
      return res.status(413).json({
        error: 'List image is too large after compression (max 2.5MB).',
      });
    }

    // In-memory magic-byte validation; image bytes are never stored or logged.
    const isValidJpeg =
      mimeType === 'image/jpeg' &&
      buf.byteLength >= 4 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff;
    const isValidPng =
      mimeType === 'image/png' &&
      buf.byteLength >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47;
    const isValidWebp =
      mimeType === 'image/webp' &&
      buf.byteLength >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isValidJpeg && !isValidPng && !isValidWebp) {
      return res.status(400).json({
        error: 'Uploaded image failed format validation.',
      });
    }

    try {
      const response = await generateWithFallback(ai, {
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              {
                text: 'Read every shopping list line from this handwritten note, printed list, or WhatsApp screenshot. Support English, Afrikaans, isiZulu, isiXhosa, Sesotho, Setswana, Sepedi, Xitsonga, siSwati, Tshivenda, and isiNdebele. Return ONLY a JSON object matching the schema {items:[{text, qty?, unit?}]}. Preserve written sizes/brands (e.g. "2x 2l milk", "bread (brown)"). Translate non-English grocery words to common South African English grocery names when clear (e.g. "melk" -> "milk", "brood" -> "bread", "eiers" -> "eggs", "suiker" -> "sugar", "ubisi" -> "milk", "isinkwa" -> "bread"). Do not invent items.',
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'You are a careful South African shopping list reader. Extract only items visibly written in the image. Never invent items, prices, or store names. Return strictly valid JSON matching the requested schema.',
          responseMimeType: 'application/json',
          responseSchema: listPhotoParseResponseSchema,
          maxOutputTokens: 1536,
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'Could not read a valid item list from that photo. Please try a clearer image or add items manually.',
        });
      }

      const validated = validateListPhotoResponse(parsed);
      if (!validated.ok) {
        return res.status(502).json({
          error: 'Could not read a valid item list from that photo. Please try a clearer image or add items manually.',
        });
      }

      return res.json({items: validated.items});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  }));

  app.get('/api/content-auth/status', asyncHandler(async (req, res) => {
    const verifiedAdmin = await imageFinderRouter.verifyAdminBearerToken(
      String(req.headers.authorization || '')
    );
    return res.json({
      authorized: verifiedAdmin.ok,
      actor: verifiedAdmin.actor || null,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  }));

  app.post('/api/content-captions', asyncHandler(async (req, res) => {
    const verifiedAdmin = await imageFinderRouter.verifyAdminBearerToken(
      String(req.headers.authorization || '')
    );
    if (!verifiedAdmin.ok) {
      return res.status(401).json({
        error: 'Admin authorization required to generate social captions.',
      });
    }
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    if (req.body && req.body.basket !== undefined) {
      const validated = validateContentCaptionsBasket(req.body);
      if (!validated.ok) {
        return res.status(400).json({error: validated.error});
      }
      const {
        items: basketItems,
        total,
        totalSavings,
        personality,
        validUntilLabel,
        hasAlcohol,
        hasBraai,
      } = validated.value;

      const basketLines = basketItems
        .map(
          (item, idx) =>
            `${idx + 1}. ${item.productName}${item.sizeLabel ? ` (${item.sizeLabel})` : ''} — R${item.lowestPrice.toFixed(2)} at ${item.cheapestStoreLabel}${
              item.savings > 0
                ? ` (R${item.savings.toFixed(2)} less than dearest shop)`
                : ''
            }`
        )
        .join('\n');

      const shopLabels = Array.from(
        new Set(basketItems.map((item) => item.cheapestStoreLabel))
      );
      const leadCategory =
        basketItems.find((item) => item.category)?.category || 'pantry';
      const suggestedBasketTags = buildSuggestedHashtags({
        productName: basketItems[0].productName,
        category: leadCategory,
        storeLabels: shopLabels,
        isAlcohol: hasAlcohol,
        isBraai: hasBraai,
      });

      const basketExtraRules: string[] = [];
      if (hasAlcohol) {
        basketExtraRules.push(
          'Include a brief responsible drinking note ("18+ Enjoy responsibly") naturally at the end of each caption.'
        );
      }
      if (hasBraai) {
        basketExtraRules.push(
          'Lean naturally into weekend braai vibes where appropriate.'
        );
      }

      const savingsLine =
        totalSavings > 0
          ? `Real basket saving: R${totalSavings.toFixed(2)} vs the dearest shop we compare`
          : 'No multi-store saving amount provided — do NOT invent any savings amount or percentage.';

      const basketPrompt = `Write one hook and one caption for Facebook, one hook and one caption for Instagram, and one hook and one caption for TikTok for this whole Grocery Buddy ZA basket story (www.grocerybuddyza.co.za).

Basket personality: ${personality}
Validity: ${validUntilLabel || "This week's specials"}
Basket items (${basketItems.length} products):
${basketLines}
Basket total (at lowest prices shown): R${total.toFixed(2)}
${savingsLine}
Suggested popular hashtags: ${suggestedBasketTags.join(' ')}

Strict rules:
1. Write about the WHOLE basket — not just one item.
2. Friendly, local, witty South African voice (never corporate). Light SA slang sparingly (e.g. "lekker", "sharp", "braai" only if natural).
3. Always use Rands (R), never dollars ($).
4. Use ONLY the exact product names, store names, prices, and total shown above.
5. NEVER invent savings amounts, percentages, "was" prices, or fake stats.${
        totalSavings > 0
          ? ' Only quote the exact saving vs the dearest shop shown above.'
          : ' Do NOT claim any rand saving or percentage off.'
      }
6. Core message: stop checking eight flyers separately, compare your whole list across all 8 SA supermarkets in seconds on www.grocerybuddyza.co.za.
7. One clear call to action per post.
8. MAX 4 hashtags per platform (count combined hashtags across hook + caption; never exceed 4).
9. Tailor each platform cleanly:
   - facebook: conversational everyday SA family/budget shopper tone
   - instagram: punchy, crisp scannable lines with the basket breakdown and total
   - tiktok: 2-second spoken/text-on-screen opening hook + snappy short caption${
     basketExtraRules.length > 0 ? `\n10. ${basketExtraRules.join(' ')}` : ''
   }`;

      const basketCacheKey = makeAiCacheKey('content-captions-basket', {
        basketItems,
        total,
        totalSavings,
        personality,
        validUntilLabel,
        suggestedBasketTags,
      });
      const cachedBasket = AI_RESPONSE_CACHE.get(basketCacheKey);
      if (cachedBasket) {
        return res.json({...cachedBasket, cached: true});
      }

      try {
        const response = await generateWithFallback(ai, {
          contents: basketPrompt,
          config: {
            systemInstruction:
              'You are the social media content writer for Grocery Buddy ZA (www.grocerybuddyza.co.za). You write warm, witty South African copy in Rands about an entire grocery basket using strictly verified prices, never inventing savings or fake stats, with max 4 hashtags per platform.',
            responseMimeType: 'application/json',
            responseSchema: contentCaptionsResponseSchema,
            maxOutputTokens: 700,
          },
        });

        const rawText = (response.text ?? '{}').trim();
        const parsed = JSON.parse(rawText);
        const sanitized = sanitizeGeneratedCaptions(parsed);
        const result = {...sanitized, generatedAt: Date.now()};
        AI_RESPONSE_CACHE.set(basketCacheKey, result);
        return res.json(result);
      } catch (err) {
        const {status, message} = parseGeminiError(err);
        return res.status(status).json({error: message});
      }
    }

    const {
      productName = '',
      sizeLabel = '',
      validUntilLabel = '',
      category = '',
      isAlcohol = false,
      isBraai = false,
      stores = [],
    } = req.body || {};

    const cleanName = String(productName).trim().slice(0, 140);
    const cleanSize = String(sizeLabel || '').trim().slice(0, 40);
    const cleanValid = String(validUntilLabel || '').trim().slice(0, 60);
    const alcoholPost = Boolean(isAlcohol) || String(category).toLowerCase() === 'liquor';
    const braaiPost = Boolean(isBraai);

    const safeStores = Array.isArray(stores)
      ? stores
          .slice(0, 7)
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

    if (!cleanName || safeStores.length === 0) {
      return res.status(400).json({
        error:
          'Provide a valid product name and at least 1 store price.',
      });
    }

    const priceLines = safeStores
      .map(
        (s) =>
          `- ${s.storeLabel.trim()}: R${Number(s.price).toFixed(2)}${
            s.isCheapest && safeStores.length > 1 ? ' (CHEAPEST)' : ''
          }`
      )
      .join('\n');

    const extraRules: string[] = [];
    if (alcoholPost) {
      extraRules.push(
        'Include a brief responsible drinking note ("18+ Enjoy responsibly") naturally at the end of each caption.'
      );
    }
    if (braaiPost) {
      extraRules.push(
        'Lean naturally into weekend braai vibes where appropriate.'
      );
    }

    const suggestedHashtags = buildSuggestedHashtags({
      productName: cleanName,
      category: String(category || ''),
      storeLabels: safeStores
        .slice()
        .sort((a, b) => Number(a.price) - Number(b.price))
        .map((s) => s.storeLabel),
      isAlcohol: alcoholPost,
      isBraai: braaiPost,
    });

    const prompt = `Write one hook and one caption for Facebook, one hook and one caption for Instagram, and one hook and one caption for TikTok for this real ${
      safeStores.length === 1 ? 'weekend spotlight special' : 'special comparison'
    } on Grocery Buddy ZA (www.grocerybuddyza.co.za).

Product: ${cleanName}${cleanSize ? ` (${cleanSize})` : ''}
Validity: ${cleanValid || "This week's specials"}
Store prices (${safeStores.length} ${safeStores.length === 1 ? 'store' : 'stores'}):
${priceLines}
Suggested popular hashtags (include the brand, shop, and food/category tag): ${suggestedHashtags.join(' ')}

Strict rules:
1. Friendly, local, witty South African voice (never corporate). Light SA slang sparingly (e.g. "lekker", "sharp", "braai" only if natural).
2. Always use Rands (R), never dollars ($).
3. Use ONLY the exact store names and prices shown above.
4. NEVER invent savings amounts, percentages, "was" prices, or fake stats (do not say "save R20" or "25% off" — only quote the actual store prices shown).
5. Core message: stop checking eight flyers separately, compare all 8 SA supermarkets in seconds on www.grocerybuddyza.co.za.
6. One clear call to action per post.
7. MAX 4 hashtags per platform (count combined hashtags across hook + caption; never exceed 4). Use popular, searchable South African hashtags based on the suggested list above covering the brand, the shop, the food/category, and #GroceryBuddyZA.
8. Tailor each platform cleanly:
   - facebook: conversational everyday SA family/budget shopper tone
   - instagram: punchy, crisp scannable lines with price breakdown
   - tiktok: 2-second spoken/text-on-screen opening hook + snappy short caption${
     extraRules.length > 0 ? `\n9. ${extraRules.join(' ')}` : ''
   }`;

    const cacheKey = makeAiCacheKey('content-captions', {
      cleanName,
      cleanSize,
      cleanValid,
      category: String(category || ''),
      alcoholPost,
      braaiPost,
      priceLines,
      suggestedHashtags,
    });
    const cached = AI_RESPONSE_CACHE.get(cacheKey);
    if (cached) {
      return res.json({...cached, cached: true});
    }

    try {
      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are the social media content writer for Grocery Buddy ZA (www.grocerybuddyza.co.za). You write warm, witty South African copy in Rands using strictly verified prices, never inventing savings or fake stats, with max 4 hashtags per platform.',
          responseMimeType: 'application/json',
          responseSchema: contentCaptionsResponseSchema,
          maxOutputTokens: 650,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const sanitized = sanitizeGeneratedCaptions(parsed);
      const result = {...sanitized, generatedAt: Date.now()};
      AI_RESPONSE_CACHE.set(cacheKey, result);
      return res.json(result);
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  }));

  const feedbackFile = path.resolve(__dirname, 'data', 'feedback.json');

  app.post('/api/feedback', asyncHandler(async (req, res) => {
    const validated = validateFeedbackPayload(req.body);
    if (!validated.ok) {
      return res.status(400).json({error: validated.error});
    }

    if (validated.honeypotHit) {
      return res.status(202).json({ok: true, ignored: true});
    }

    const entry = {
      id: `fb-${Date.now().toString(36)}`,
      category: validated.category,
      page: validated.page,
      summary: validated.summary,
      details: validated.details,
      contact: validated.contact || undefined,
      createdAt: Date.now(),
      deliveredVia: 'mailto' as const,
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
      return res.status(201).json({ok: true, savedLocally: true, entry});
    } catch {
      return res.status(200).json({ok: true, savedLocally: false, entry});
    }
  }));

  app.get('/api/catalogue/download', asyncHandler(async (_req, res) => {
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
  }));

  app.get('/api/logos/download', (_req, res) => {
    return res.status(410).json({error: 'Logo archive retired.'});
  });

  app.post(
    '/api/render-mp4',
    requireMealPlanOrigin,
    rateLimit(20, 60_000, {
      bucket: 'render-mp4',
      message: 'Too many video renders. Please wait a minute and try again.',
    }),
    express.raw({
      type: 'application/octet-stream',
      limit: MAX_TOTAL_FRAMES_BYTES,
    }),
    asyncHandler(async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({error: 'Missing JPEG frame stream.'});
      }

      const rawFps = Number(req.query.fps);
      const fps = Number.isFinite(rawFps)
        ? Math.max(24, Math.min(60, Math.round(rawFps)))
        : 30;

      let frames: Uint8Array[];
      try {
        frames = parseJpegFramesBinary(
          new Uint8Array(req.body.buffer, req.body.byteOffset, req.body.byteLength)
        );
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid video frame stream.',
        });
      }

      const tmpOut = path.join(
        os.tmpdir(),
        `gb-video-${process.pid}-${Date.now()}-${randomBytes(6).toString('hex')}.mp4`
      );

      let aborted = false;
      const ffmpegArgs = [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-framerate',
        String(fps),
        '-i',
        'pipe:0',
        '-c:v',
        'libx264',
        '-profile:v',
        'main',
        '-level',
        '4.0',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-f',
        'mp4',
        tmpOut,
      ];

      try {
        const ff = spawn('ffmpeg', ffmpegArgs, {stdio: ['pipe', 'ignore', 'pipe']});
        let stderrText = '';
        ff.stderr.on('data', (chunk: Buffer) => {
          if (stderrText.length < 2000) {
            stderrText += chunk.toString('utf8');
          }
        });
        ff.stdin.on('error', () => {
          // Handled via process close/exit code
        });

        const onClientClose = () => {
          if (!res.writableEnded) {
            aborted = true;
            try {
              ff.kill('SIGKILL');
            } catch {
              // ignore kill errors
            }
          }
        };
        res.on('close', onClientClose);

        const exitPromise = new Promise<number>((resolve, reject) => {
          ff.once('error', reject);
          ff.once('close', (code) => resolve(code ?? 1));
        });

        for (const frame of frames) {
          if (aborted) break;
          const ok = ff.stdin.write(
            Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)
          );
          if (!ok) {
            await new Promise<void>((resolve) => {
              ff.stdin.once('drain', resolve);
              ff.once('close', resolve);
            });
          }
        }
        ff.stdin.end();

        const exitCode = await exitPromise;
        res.off('close', onClientClose);

        if (aborted) {
          return;
        }
        if (exitCode !== 0) {
          console.error('[render-mp4 ffmpeg failed]', stderrText.trim());
          return res.status(500).json({
            error: 'Video encoder could not process these frames. Please try again.',
          });
        }

        const mp4Buffer = await fs.readFile(tmpOut);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Length', String(mp4Buffer.byteLength));
        return res.send(mp4Buffer);
      } catch (err) {
        console.error('[render-mp4 error]', err);
        if (!res.headersSent) {
          return res.status(500).json({
            error: 'Could not render MP4 video right now.',
          });
        }
        return;
      } finally {
        await fs.unlink(tmpOut).catch(() => undefined);
      }
    })
  );

  app.use('/api/admin/image-finder', imageFinderRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  app.get('/img/:store/images/:file', (req, res) => {
    const store = String(req.params.store || '');
    const file = String(req.params.file || '');
    const target = resolveProductImageSrc(`/img/${store}/images/${file}`, store);
    if (!target) {
      return res.sendStatus(404);
    }
    return res.redirect(302, target);
  });

  app.get('/img/:store/:file', (req, res) => {
    const target = imgUrl(String(req.params.store || ''), String(req.params.file || ''));
    if (!target) {
      return res.sendStatus(404);
    }
    return res.redirect(302, target);
  });

  app.get('/.well-known/assetlinks.json', asyncHandler(async (_req, res, next) => {
    try {
      const baseDir = isProd
        ? path.resolve(__dirname, 'dist')
        : path.resolve(__dirname, 'public');
      const assetLinksPath = path.join(baseDir, '.well-known', 'assetlinks.json');
      const raw = await fs.readFile(assetLinksPath, 'utf8');
      const extraSha = (process.env.ANDROID_TWA_SHA256 || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/.test(s));

      res.setHeader('Cache-Control', 'no-cache');
      res.type('application/json; charset=utf-8');
      if (extraSha.length === 0) {
        return res.send(raw);
      }
      const parsed = JSON.parse(raw) as Array<{
        relation?: string[];
        target?: {
          namespace?: string;
          package_name?: string;
          sha256_cert_fingerprints?: string[];
        };
      }>;
      if (Array.isArray(parsed) && parsed[0]?.target) {
        const existing = new Set(parsed[0].target.sha256_cert_fingerprints || []);
        for (const fp of extraSha) existing.add(fp);
        parsed[0].target.sha256_cert_fingerprints = Array.from(existing);
      }
      return res.json(parsed);
    } catch {
      return next();
    }
  }));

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
    const distAssetsPrefix = path.join(distDir, 'assets') + path.sep;
    app.use(
      '/.well-known',
      express.static(path.join(distDir, '.well-known'), {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('assetlinks.json')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use(
      express.static(distDir, {
        dotfiles: 'ignore',
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.startsWith(distAssetsPrefix)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable'
            );
          } else if (filePath.endsWith('price-drop-clip.html')) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          } else if (/[/\\]catalogue[^/\\]*\.json$/i.test(filePath)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=60, stale-while-revalidate=300'
            );
          } else if (filePath.endsWith('product-images.json')) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=3600, stale-while-revalidate=86400'
            );
          } else if (/\.(?:png|webp|jpg|jpeg|svg|ico)$/i.test(filePath)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=86400, stale-while-revalidate=604800'
            );
          }
        },
      })
    );
    app.get('*', asyncHandler(async (req, res, next) => {
      if (
        req.path.startsWith('/__/') ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/.well-known/')
      ) {
        return next();
      }
      if (path.extname(req.path)) {
        return res.status(404).send('Not found');
      }
      // Serve pre-rendered static SEO pages (e.g. /specials/spar/, /category/dairy/, /cheapest/2l-full-cream-milk/, /index/)
      if (
        req.path === '/index' ||
        req.path === '/index/' ||
        req.path.startsWith('/specials/') ||
        req.path.startsWith('/category/') ||
        req.path.startsWith('/cheapest/')
      ) {
        const cleanRel = req.path.replace(/^\/+/, '').replace(/\/+$/, '');
        const candidate = path.resolve(distDir, cleanRel, 'index.html');
        if (candidate.startsWith(distDir + path.sep)) {
          try {
            await fs.access(candidate);
            res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
            return res.sendFile(candidate);
          } catch {
            // Fall through to SPA index.html when static page does not exist
          }
        }
      }
      if (
        /^\/(?:content|image-finder|metrics)\/?$/i.test(req.path)
      ) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    }));
  }

  // Final Express error-handling middleware (no stack traces, body, or personal data).
  app.use(createErrorHandler());

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grocery Buddy ZA running on http://0.0.0.0:${PORT}`);

    // Non-blocking warm-up + 6h scheduled background refresh for live weekly flyers
    setTimeout(() => {
      void getLiveStoreCatalogues().catch(() => {});
    }, FLYER_INITIAL_WARMUP_DELAY_MS).unref();

    setInterval(() => {
      void getLiveStoreCatalogues({forceRefresh: true}).catch(() => {});
    }, FLYER_REFRESH_INTERVAL_MS).unref();

    setInterval(() => {
      void sendDuePriceDropAlerts().catch((err) => {
        console.warn(`[push] scheduled check failed: ${formatShortErrorMessage(err)}`);
      });
    }, PUSH_CHECK_INTERVAL_MS).unref();
  });

  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

process.on('unhandledRejection', (reason) => {
  console.error(`[process] unhandledRejection: ${formatShortErrorMessage(reason)}`);
});

process.on('uncaughtException', (err) => {
  console.error(`[process] uncaughtException: ${formatShortErrorMessage(err)}`);
  process.exit(1);
});

startServer().catch((err) => {
  console.error('Failed to start Grocery Buddy ZA server:', err);
  process.exit(1);
});
