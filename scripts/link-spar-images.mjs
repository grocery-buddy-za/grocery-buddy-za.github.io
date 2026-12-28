import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeSplitProductImageManifests} from './split-product-images.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const SOURCE_STORES = [
  'pnp',
  'checkers',
  'shoprite',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
];

export const MIN_IMAGE_DIMENSION = 500;
const PROBE_CONCURRENCY = 20;
const PROBE_TIMEOUT_MS = 7000;
const PROBE_MAX_BYTES = 262144;
const FAILED_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export const SPAR_OWN_BRAND_RE =
  /\b(my\s*spar|spar2u|spar|supa\s*spar|superspar|kwik\s*spar|kwikspar|savemor|save\s*mor)\b/i;

const COMPETING_PRIVATE_BRAND_RE =
  /\b(pnp|pick\s*n\s*pay|no\s*name|live\s*well|crafted\s*collection|ritebrand|rite\s*brand|pot\s*o['’]?\s*gold|simple\s*truth|forage|housebrand|checkers|shoprite|woolworths|w\.?lab|wbeauty|wcollection|medirite|makro|taste\s*&\s*more|best\s*cook|golden\s*ray|dew\s*drop|yum\s*fun|home\s*square|shibobo|dis-?chem|biogen|lifestyle\s*food|clicks|sorbet)\b/i;

const UNIT_PATTERN =
  '(?:kg|g|mg|ml|cl|l|pk|pack|s|rolls?|tabs?|caps?|sheets?|wipes?|pads?|teabags?|bags?|eggs?|pcs?)';
const DECIMAL_COMMA_SIZE_RE = new RegExp(
  `(\\d+),(\\d+)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const MULTIPACK_SIZE_RE = new RegExp(
  `\\b(\\d+)\\s*[x×]\\s*(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const SINGLE_SIZE_RE = new RegExp(
  `\\b(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})\\b`,
  'gi'
);
const SIZE_TOKEN_RE = new RegExp(
  `^(?:\\d+x)?\\d+(?:\\.\\d+)?${UNIT_PATTERN}$`
);
const PK_SIZE_TOKEN_RE = /^((?:\d+x)?\d+(?:\.\d+)?)pk$/;

export const STRICT_MATCH_DROP_WORDS = new Set([
  'flavoured',
  'flavour',
  'flavored',
  'the',
  'with',
  'and',
  'of',
]);

const REVIEW_STOP_WORDS = new Set([
  'and',
  'the',
  'with',
  'for',
  'in',
  'of',
  'on',
  'or',
  'by',
  'a',
  'an',
  'to',
  'at',
  'is',
  'it',
  'ea',
  'each',
  'per',
  'pack',
  'pk',
  'assorted',
  'variants',
  'selected',
  'flavour',
  'flavoured',
  'flavor',
  'flavored',
  'bottle',
  'bottles',
  'can',
  'cans',
  'tin',
  'jar',
  'tub',
  'pouch',
  'bag',
  'box',
  'sachet',
  'sachets',
  'container',
  'plastic',
  'glass',
  'pet',
  'value',
  'econo',
  'everyday',
  'uht',
  'process',
  'ed',
]);

// Opposite or mutually exclusive variant pairs that must never be grouped in review suggestions.
const CONFLICTING_VARIANT_GROUPS = [
  ['white', 'brown', 'wholewheat', 'wholegrain', 'seeded', 'rye'],
  ['original', 'zero', 'sugarfree', 'diet'],
  ['full', 'low', 'fatfree', 'skim', 'skimmed'],
  ['liquid', 'powder', 'capsule', 'capsules', 'bar', 'tablet', 'tablets', 'gel'],
  ['auto', 'handwash', 'hand'],
  ['men', 'women', 'kids', 'baby'],
  ['red', 'blue', 'green', 'yellow', 'black', 'pink', 'purple', 'orange', 'gold', 'silver'],
  ['salted', 'unsalted'],
  ['still', 'sparkling'],
  ['sweet', 'unsweetened', 'dry'],
  ['mild', 'hot', 'spicy', 'medium'],
  ['scented', 'unscented', 'odourless', 'fragrancefree'],
  ['regular', 'sensitive', 'extra', 'mini', 'jumbo', 'super'],
  ['shampoo', 'conditioner'],
  ['day', 'night'],
  ['chicken', 'beef', 'lamb', 'pork', 'mutton', 'fish', 'tuna', 'salmon', 'veg', 'vegetable'],
  ['strawberry', 'banana', 'vanilla', 'chocolate', 'peach', 'mango', 'berry', 'grape', 'lemon', 'lime', 'apple', 'pear', 'pineapple', 'orange', 'cocoa', 'coconut', 'almond', 'mint', 'lavender', 'rose', 'aloe', 'cherry', 'caramel', 'coffee', 'chai', 'rooibos', 'chamomile'],
];

/**
 * Returns true for SPAR private-label / own-brand products (SPAR, MYSPAR,
 * SAVEMOR, SUPERSPAR, KWIKSPAR, SPAR2U, etc.) whose pictures must be left alone.
 */
export function isSparOwnBrandName(rawName) {
  return SPAR_OWN_BRAND_RE.test(String(rawName || ''));
}

function normalizeTextTokens(rawName) {
  let normalized = String(rawName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ℓ/g, 'l')
    .replace(DECIMAL_COMMA_SIZE_RE, '$1.$2$3')
    .replace(MULTIPACK_SIZE_RE, '$1x$2$3')
    .replace(SINGLE_SIZE_RE, '$1$2');

  // Replace punctuation with spaces while preserving decimal points between digits.
  normalized = normalized
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .trim();

  return normalized ? normalized.split(/\s+/).filter(Boolean) : [];
}

/**
 * Produces a canonical order-independent key from a product name, or null if
 * the name has no explicit size/unit token.
 */
export function makeSparMatchKey(rawName) {
  const tokens = normalizeTextTokens(rawName);
  if (tokens.length === 0) return null;
  if (!tokens.some((tok) => SIZE_TOKEN_RE.test(tok))) return null;

  tokens.sort();
  return tokens.join(' ');
}

/**
 * Produces a strict canonical word-set key for Pass 2 matching:
 * lowercases, folds accents (e.g. crème -> creme), normalises sizes
 * (300 ml -> 300ml, 8pk -> 8pack), strips punctuation, drops only
 * STRICT_MATCH_DROP_WORDS, deduplicates into a set, and requires a size token.
 */
export function makeSparStrictSetMatchKey(rawName) {
  const rawTokens = normalizeTextTokens(rawName);
  if (rawTokens.length === 0) return null;

  const tokenSet = new Set();
  let hasSize = false;

  for (const tok of rawTokens) {
    const pkMatch = PK_SIZE_TOKEN_RE.exec(tok);
    const normalizedTok = pkMatch ? `${pkMatch[1]}pack` : tok;
    if (STRICT_MATCH_DROP_WORDS.has(normalizedTok)) continue;
    if (SIZE_TOKEN_RE.test(normalizedTok)) {
      hasSize = true;
    }
    tokenSet.add(normalizedTok);
  }

  if (!hasSize || tokenSet.size === 0) return null;
  return [...tokenSet].sort().join(' ');
}

/**
 * Parses pixel dimensions from PNG, GIF, WebP (VP8/VP8L/VP8X), or JPEG headers.
 */
export function parseImageDimensions(buffer) {
  if (!buffer || buffer.length < 10) return null;

  // PNG
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return width > 0 && height > 0 ? {format: 'png', width, height} : null;
  }

  // GIF
  if (buffer.slice(0, 3).toString('ascii') === 'GIF') {
    const width = buffer.readUInt16LE(6);
    const height = buffer.readUInt16LE(8);
    return width > 0 && height > 0 ? {format: 'gif', width, height} : null;
  }

  // WebP
  if (
    buffer.length >= 25 &&
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunk = buffer.slice(12, 16).toString('ascii');
    if (chunk === 'VP8X' && buffer.length >= 30) {
      const width = 1 + buffer.readUIntLE(24, 3);
      const height = 1 + buffer.readUIntLE(27, 3);
      return width > 0 && height > 0 ? {format: 'webp', width, height} : null;
    }
    if (chunk === 'VP8 ' && buffer.length >= 30) {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? {format: 'webp', width, height} : null;
    }
    if (chunk === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? {format: 'webp', width, height} : null;
    }
    return null;
  }

  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buffer.length) {
      if (buffer[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buffer[i + 1];
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) {
        break;
      }
      const segLen = buffer.readUInt16BE(i + 2);
      if (segLen < 2) break;
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        const height = buffer.readUInt16BE(i + 5);
        const width = buffer.readUInt16BE(i + 7);
        return width > 0 && height > 0 ? {format: 'jpeg', width, height} : null;
      }
      i += 2 + segLen;
    }
  }

  return null;
}

export function isAcceptableImageDim(dim, minPx = MIN_IMAGE_DIMENSION) {
  return Boolean(
    dim &&
      dim.ok &&
      dim.width > 0 &&
      dim.height > 0 &&
      Math.max(dim.width, dim.height) >= minPx
  );
}

export function imagePixelArea(dim) {
  if (!dim || !dim.ok || dim.width <= 0 || dim.height <= 0) return 0;
  return dim.width * dim.height;
}

/**
 * Picks the highest-pixel-size unbroken image candidate >= minPx.
 * Keeps currentUrl when no candidate is strictly better.
 */
export function selectBestImageCandidate(
  candidates,
  currentUrl,
  dimCache,
  minPx = MIN_IMAGE_DIMENSION
) {
  let best = null;
  let bestDim = null;
  let bestArea = 0;

  for (const cand of candidates) {
    const dim = dimCache[cand.url];
    if (!isAcceptableImageDim(dim, minPx)) continue;
    const area = imagePixelArea(dim);
    if (area > bestArea) {
      best = cand;
      bestDim = dim;
      bestArea = area;
    }
  }

  if (!currentUrl) {
    if (!best) return {action: 'skip', chosen: null, dim: null};
    return {action: 'link', chosen: best, dim: bestDim};
  }

  if (!best) {
    return {action: 'keep', chosen: null, dim: dimCache[currentUrl] || null};
  }

  if (best.url === currentUrl) {
    return {action: 'keep', chosen: best, dim: bestDim};
  }

  const currentDim = dimCache[currentUrl];
  const currentAcceptable = isAcceptableImageDim(currentDim, minPx);
  const currentArea = currentAcceptable ? imagePixelArea(currentDim) : 0;

  if (!currentAcceptable || bestArea > currentArea) {
    return {
      action: 'upgrade',
      chosen: best,
      dim: bestDim,
      previousDim: currentDim || null,
    };
  }

  return {action: 'keep', chosen: null, dim: currentDim || null};
}

function getExactUrl(exact, store, name) {
  const key = `${store}:${String(name || '').toLowerCase().trim()}`;
  const url = exact[key];
  return typeof url === 'string' && url.trim() ? url.trim() : null;
}

function buildCandidatesByMatchKey(catalogue, manifest, keyFn = makeSparMatchKey) {
  const shops = catalogue?.shops || {};
  const exact = manifest?.exact || {};
  const index = new Map();

  for (const store of SOURCE_STORES) {
    const items = Array.isArray(shops[store]?.items) ? shops[store].items : [];
    for (const item of items) {
      const name = item?.name;
      if (typeof name !== 'string' || !name.trim()) continue;
      const url = getExactUrl(exact, store, name);
      if (!url) continue;
      const matchKey = keyFn(name);
      if (!matchKey) continue;
      let list = index.get(matchKey);
      if (!list) {
        list = [];
        index.set(matchKey, list);
      }
      if (!list.some((c) => c.url === url)) {
        list.push({store, name, url});
      }
    }
  }

  return index;
}

/**
 * Links or upgrades non-own-brand SPAR catalogue products using exact token +
 * size matching. When dimCache is supplied, selects the highest-resolution
 * unbroken candidate >= minPx and keeps current entries if nothing is better.
 */
export function linkSparImages(catalogue, manifest, options = {}) {
  const shops = catalogue?.shops || {};
  const exact = manifest?.exact || {};
  const nextExact = {...exact};
  const dimCache = options.dimCache || null;
  const minPx = options.minPx ?? MIN_IMAGE_DIMENSION;

  const index = buildCandidatesByMatchKey(catalogue, manifest, makeSparMatchKey);
  const strictSetIndex = buildCandidatesByMatchKey(
    catalogue,
    manifest,
    makeSparStrictSetMatchKey
  );
  const sparItems = Array.isArray(shops.spar?.items) ? shops.spar.items : [];

  const matches = [];
  const changes = [];
  const strictSetChanges = [];
  const byStore = {};
  const skippedSmallOrBrokenKeys = new Set();
  let linkedCount = 0;
  let strictSetLinkedCount = 0;
  let upgradedCount = 0;
  let keptCount = 0;
  let skippedOwnBrand = 0;
  let skippedSmallOrBroken = 0;

  // Pass 1: exact token + size multiset match (links missing & upgrades small/broken).
  for (const item of sparItems) {
    const name = item?.name;
    if (typeof name !== 'string' || !name.trim()) continue;

    if (isSparOwnBrandName(name)) {
      skippedOwnBrand += 1;
      continue;
    }

    const matchKey = makeSparMatchKey(name);
    if (!matchKey) continue;

    const candidates = index.get(matchKey);
    if (!candidates || candidates.length === 0) continue;

    const sparKey = `spar:${name.toLowerCase().trim()}`;
    const rawCurrent = nextExact[sparKey];
    const currentUrl =
      typeof rawCurrent === 'string' && rawCurrent.trim()
        ? rawCurrent.trim()
        : null;

    if (!dimCache) {
      if (currentUrl) {
        keptCount += 1;
        continue;
      }
      const chosen = candidates[0];
      nextExact[sparKey] = chosen.url;
      linkedCount += 1;
      byStore[chosen.store] = (byStore[chosen.store] || 0) + 1;
      const entry = {
        sparKey,
        sparName: name,
        sourceStore: chosen.store,
        sourceName: chosen.name,
        previousUrl: null,
        url: chosen.url,
        action: 'link',
        matchType: 'exact',
      };
      matches.push(entry);
      changes.push(entry);
      continue;
    }

    const decision = selectBestImageCandidate(
      candidates,
      currentUrl,
      dimCache,
      minPx
    );

    if (decision.action === 'skip') {
      if (!skippedSmallOrBrokenKeys.has(sparKey)) {
        skippedSmallOrBrokenKeys.add(sparKey);
        skippedSmallOrBroken += 1;
      }
      continue;
    }

    if (decision.action === 'keep' || !decision.chosen) {
      keptCount += 1;
      continue;
    }

    const chosen = decision.chosen;
    const prevDim = currentUrl ? dimCache[currentUrl] || null : null;
    nextExact[sparKey] = chosen.url;
    byStore[chosen.store] = (byStore[chosen.store] || 0) + 1;

    if (decision.action === 'link') {
      linkedCount += 1;
    } else {
      upgradedCount += 1;
    }

    const entry = {
      sparKey,
      sparName: name,
      sourceStore: chosen.store,
      sourceName: chosen.name,
      previousUrl: currentUrl,
      url: chosen.url,
      width: decision.dim?.width ?? null,
      height: decision.dim?.height ?? null,
      previousWidth: prevDim?.ok ? prevDim.width : null,
      previousHeight: prevDim?.ok ? prevDim.height : null,
      action: decision.action,
      matchType: 'exact',
    };
    matches.push(entry);
    changes.push(entry);
  }

  // Pass 2: strict word-set equality match for still-unmatched non-own-brand SPAR items.
  for (const item of sparItems) {
    const name = item?.name;
    if (typeof name !== 'string' || !name.trim()) continue;
    if (isSparOwnBrandName(name)) continue;

    const sparKey = `spar:${name.toLowerCase().trim()}`;
    const rawCurrent = nextExact[sparKey];
    if (typeof rawCurrent === 'string' && rawCurrent.trim()) continue;

    const strictKey = makeSparStrictSetMatchKey(name);
    if (!strictKey) continue;

    const candidates = strictSetIndex.get(strictKey);
    if (!candidates || candidates.length === 0) continue;

    if (!dimCache) {
      const chosen = candidates[0];
      nextExact[sparKey] = chosen.url;
      linkedCount += 1;
      strictSetLinkedCount += 1;
      byStore[chosen.store] = (byStore[chosen.store] || 0) + 1;
      const entry = {
        sparKey,
        sparName: name,
        sourceStore: chosen.store,
        sourceName: chosen.name,
        previousUrl: null,
        url: chosen.url,
        action: 'link',
        matchType: 'strict-set',
      };
      matches.push(entry);
      changes.push(entry);
      strictSetChanges.push(entry);
      continue;
    }

    const decision = selectBestImageCandidate(candidates, null, dimCache, minPx);
    if (decision.action !== 'link' || !decision.chosen) {
      if (!skippedSmallOrBrokenKeys.has(sparKey)) {
        skippedSmallOrBrokenKeys.add(sparKey);
        skippedSmallOrBroken += 1;
      }
      continue;
    }

    const chosen = decision.chosen;
    nextExact[sparKey] = chosen.url;
    linkedCount += 1;
    strictSetLinkedCount += 1;
    byStore[chosen.store] = (byStore[chosen.store] || 0) + 1;
    const entry = {
      sparKey,
      sparName: name,
      sourceStore: chosen.store,
      sourceName: chosen.name,
      previousUrl: null,
      url: chosen.url,
      width: decision.dim?.width ?? null,
      height: decision.dim?.height ?? null,
      previousWidth: null,
      previousHeight: null,
      action: 'link',
      matchType: 'strict-set',
    };
    matches.push(entry);
    changes.push(entry);
    strictSetChanges.push(entry);
  }

  return {
    nextExact,
    linkedCount,
    strictSetLinkedCount,
    upgradedCount,
    changedCount: linkedCount + upgradedCount,
    keptCount,
    skippedOwnBrand,
    skippedSmallOrBroken,
    byStore,
    matches,
    changes,
    strictSetChanges,
  };
}

function singularizeReviewWord(tok) {
  if (tok.length > 4 && tok.endsWith('ies')) {
    return `${tok.slice(0, -3)}y`;
  }
  if (tok.length > 4 && tok.endsWith('s') && !tok.endsWith('ss')) {
    return tok.slice(0, -1);
  }
  return tok;
}

function extractReviewFeatures(rawName) {
  const tokens = normalizeTextTokens(rawName);
  if (tokens.length === 0) return null;

  const sizes = [];
  const words = [];
  for (const tok of tokens) {
    if (SIZE_TOKEN_RE.test(tok)) {
      sizes.push(tok);
    } else {
      words.push(tok);
    }
  }
  if (sizes.length === 0 || words.length < 2) return null;
  sizes.sort();

  const brand = words[0];
  if (brand.length < 2) return null;

  const coreSet = new Set();
  for (const w of words) {
    if (REVIEW_STOP_WORDS.has(w)) continue;
    coreSet.add(singularizeReviewWord(w));
  }
  if (coreSet.size < 2) return null;

  return {
    brand: singularizeReviewWord(brand),
    sizeKey: sizes.join('+'),
    coreSet,
  };
}

function hasConflictingVariant(setA, setB) {
  for (const group of CONFLICTING_VARIANT_GROUPS) {
    const aHas = new Set();
    const bHas = new Set();
    for (const term of group) {
      if (setA.has(term)) aHas.add(term);
      if (setB.has(term)) bHas.add(term);
    }
    if (aHas.size > 0 && bHas.size > 0) {
      let overlap = false;
      for (const t of aHas) {
        if (bHas.has(t)) {
          overlap = true;
          break;
        }
      }
      if (!overlap) return true;
    }
  }

  // Reject mismatched numeric identifiers (e.g. SPF30 vs SPF50, Stage 2 vs Stage 3, 2ply vs 3ply).
  const numsA = new Set([...setA].filter((t) => /\d/.test(t)));
  const numsB = new Set([...setB].filter((t) => /\d/.test(t)));
  if (numsA.size > 0 || numsB.size > 0) {
    for (const n of numsA) {
      if (!numsB.has(n)) return true;
    }
    for (const n of numsB) {
      if (!numsA.has(n)) return true;
    }
  }

  return false;
}

/**
 * Finds likely matches (same brand, exact same size, same variant, slightly
 * different wording) for SPAR products that are still unmatched.
 * Never applies matches automatically.
 */
export function findLikelySparReviewMatches(
  catalogue,
  manifest,
  exactMap = manifest?.exact || {},
  dimCache = null,
  minPx = MIN_IMAGE_DIMENSION
) {
  const shops = catalogue?.shops || {};
  const manifestExact = manifest?.exact || {};

  // Index candidates by `${brand}|${sizeKey}`.
  const buckets = new Map();
  for (const store of SOURCE_STORES) {
    const items = Array.isArray(shops[store]?.items) ? shops[store].items : [];
    for (const item of items) {
      const name = item?.name;
      if (typeof name !== 'string' || !name.trim()) continue;
      if (COMPETING_PRIVATE_BRAND_RE.test(name)) continue;
      const url = getExactUrl(manifestExact, store, name);
      if (!url) continue;
      const feat = extractReviewFeatures(name);
      if (!feat) continue;
      const bucketKey = `${feat.brand}|${feat.sizeKey}`;
      let list = buckets.get(bucketKey);
      if (!list) {
        list = [];
        buckets.set(bucketKey, list);
      }
      if (!list.some((c) => c.url === url && c.name === name)) {
        list.push({store, name, url, coreSet: feat.coreSet});
      }
    }
  }

  const sparItems = Array.isArray(shops.spar?.items) ? shops.spar.items : [];
  const reviewItems = [];
  const seenSparKeys = new Set();

  for (const item of sparItems) {
    const name = item?.name;
    if (typeof name !== 'string' || !name.trim()) continue;
    if (isSparOwnBrandName(name)) continue;

    const sparKey = `spar:${name.toLowerCase().trim()}`;
    if (seenSparKeys.has(sparKey)) continue;
    seenSparKeys.add(sparKey);

    const existingUrl = exactMap[sparKey];
    if (typeof existingUrl === 'string' && existingUrl.trim()) continue;

    const feat = extractReviewFeatures(name);
    if (!feat) continue;

    const bucketKey = `${feat.brand}|${feat.sizeKey}`;
    const bucket = buckets.get(bucketKey);
    if (!bucket || bucket.length === 0) continue;

    const ranked = [];
    for (const cand of bucket) {
      if (hasConflictingVariant(feat.coreSet, cand.coreSet)) continue;

      let shared = 0;
      for (const tok of feat.coreSet) {
        if (cand.coreSet.has(tok)) shared += 1;
      }
      if (shared < 2) continue;

      const union = feat.coreSet.size + cand.coreSet.size - shared;
      const jaccard = union > 0 ? shared / union : 0;
      const minSize = Math.min(feat.coreSet.size, cand.coreSet.size);
      const maxSize = Math.max(feat.coreSet.size, cand.coreSet.size);
      const isCloseSubset = shared === minSize && maxSize - minSize <= 2;

      if (jaccard < 0.6 && !isCloseSubset) continue;

      // Skip known-broken or known-under-500px URLs when dimension cache has them.
      const dim = dimCache ? dimCache[cand.url] || null : null;
      if (dim && (!dim.ok || !isAcceptableImageDim(dim, minPx))) continue;

      ranked.push({
        store: cand.store,
        name: cand.name,
        url: cand.url,
        score: Number(jaccard.toFixed(2)),
        width: dim?.ok ? dim.width : null,
        height: dim?.ok ? dim.height : null,
        area: dim?.ok ? imagePixelArea(dim) : 0,
        storeRank: SOURCE_STORES.indexOf(cand.store),
      });
    }

    if (ranked.length === 0) continue;

    ranked.sort((a, b) => {
      if (a.area !== b.area) return b.area - a.area;
      if (a.score !== b.score) return b.score - a.score;
      return a.storeRank - b.storeRank;
    });

    reviewItems.push({
      sparName: name,
      sizeKey: feat.sizeKey,
      candidates: ranked.slice(0, 3).map(({storeRank: _sr, area: _a, ...rest}) => rest),
    });
  }

  return reviewItems;
}

function escapeMd(text) {
  return String(text || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function formatSparReviewMarkdown(reviewItems, generatedDate) {
  const lines = [
    '# SPAR Image Match Review',
    '',
    `Generated: ${generatedDate}`,
    '',
    '> **Review only — nothing in this file is applied automatically.**',
    '> These unmatched non-own-brand SPAR products share the same brand, exact size, and non-conflicting variant wording with existing images from other shops.',
    '',
    `Total unmatched SPAR products with likely matches: **${reviewItems.length}**`,
    '',
    '| SPAR Product | Size | Best Match Shop | Candidate Name | Match | Pixels | Image URL |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const entry of reviewItems) {
    for (const cand of entry.candidates) {
      const px = cand.width && cand.height ? `${cand.width}×${cand.height}` : 'unchecked';
      lines.push(
        `| ${escapeMd(entry.sparName)} | ${escapeMd(entry.sizeKey)} | ${cand.store} | ${escapeMd(cand.name)} | ${Math.round(cand.score * 100)}% | ${px} | ${escapeMd(cand.url)} |`
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}

async function fetchImageDimension(url) {
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        Range: 'bytes=0-65535',
        'User-Agent': 'GroceryBuddyZA-ImageCheck/1.0',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        width: 0,
        height: 0,
        status: res.status,
        error: `HTTP ${res.status}`,
        checkedAt,
      };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
      return {
        ok: false,
        width: 0,
        height: 0,
        status: res.status,
        error: `Unexpected content-type: ${contentType}`,
        checkedAt,
      };
    }

    if (!res.body) {
      return {
        ok: false,
        width: 0,
        height: 0,
        status: res.status,
        error: 'Empty response body',
        checkedAt,
      };
    }

    const reader = res.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    let dims = null;

    while (totalBytes < PROBE_MAX_BYTES) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      totalBytes += value.byteLength;
      const combined = Buffer.concat(chunks, totalBytes);
      dims = parseImageDimensions(combined);
      if (dims) {
        await reader.cancel().catch(() => {});
        break;
      }
    }

    if (!dims) {
      await reader.cancel().catch(() => {});
      return {
        ok: false,
        width: 0,
        height: 0,
        status: res.status,
        error: 'Unparseable image header',
        checkedAt,
      };
    }

    return {
      ok: true,
      width: dims.width,
      height: dims.height,
      format: dims.format,
      status: res.status,
      checkedAt,
    };
  } catch (err) {
    return {
      ok: false,
      width: 0,
      height: 0,
      error: err instanceof Error ? err.message : String(err),
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

function isCacheEntryFresh(entry, refreshAll) {
  if (refreshAll || !entry || typeof entry !== 'object') return false;
  if (entry.ok) return entry.width > 0 && entry.height > 0;
  const checkedMs = Date.parse(entry.checkedAt || '');
  if (!Number.isFinite(checkedMs)) return false;
  return Date.now() - checkedMs < FAILED_CACHE_TTL_MS;
}

async function probeUrlsWithCache(urls, dimCache, cachePath, refreshAll) {
  const toProbe = [];
  for (const url of urls) {
    if (!isCacheEntryFresh(dimCache[url], refreshAll)) {
      toProbe.push(url);
    }
  }

  if (toProbe.length === 0) {
    return 0;
  }

  let cursor = 0;
  const workerCount = Math.min(PROBE_CONCURRENCY, toProbe.length);
  const workers = Array.from({length: workerCount}, async () => {
    while (cursor < toProbe.length) {
      const idx = cursor;
      cursor += 1;
      const url = toProbe[idx];
      dimCache[url] = await fetchImageDimension(url);
    }
  });

  await Promise.all(workers);

  await fs.mkdir(path.dirname(cachePath), {recursive: true});
  await fs.writeFile(cachePath, JSON.stringify(dimCache, null, 2));
  return toProbe.length;
}

async function loadJsonIfExists(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function collectUrlsToProbe(catalogue, manifest) {
  const index = buildCandidatesByMatchKey(catalogue, manifest, makeSparMatchKey);
  const strictSetIndex = buildCandidatesByMatchKey(
    catalogue,
    manifest,
    makeSparStrictSetMatchKey
  );
  const sparItems = Array.isArray(catalogue?.shops?.spar?.items)
    ? catalogue.shops.spar.items
    : [];
  const exact = manifest?.exact || {};
  const urls = new Set();

  for (const item of sparItems) {
    const name = item?.name;
    if (typeof name !== 'string' || !name.trim()) continue;
    if (isSparOwnBrandName(name)) continue;

    const currentUrl = getExactUrl(exact, 'spar', name);
    const matchKey = makeSparMatchKey(name);
    const pass1Candidates = matchKey ? index.get(matchKey) : null;
    if (pass1Candidates && pass1Candidates.length > 0) {
      for (const c of pass1Candidates) {
        urls.add(c.url);
      }
      if (currentUrl) {
        urls.add(currentUrl);
      }
    }

    if (!currentUrl) {
      const strictKey = makeSparStrictSetMatchKey(name);
      const pass2Candidates = strictKey ? strictSetIndex.get(strictKey) : null;
      if (pass2Candidates && pass2Candidates.length > 0) {
        for (const c of pass2Candidates) {
          urls.add(c.url);
        }
      }
    }
  }

  return [...urls];
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const cataloguePath = path.join(publicDir, 'catalogue.json');
  const manifestPath = path.join(publicDir, 'product-images.json');
  const cachePath = path.join(ROOT, 'data', 'image-dimensions-cache.json');
  const reviewPath = path.join(ROOT, 'spar-image-review.md');
  const refreshDims = process.argv.includes('--refresh-dims');
  const skipProbe = process.argv.includes('--skip-probe');

  const [catalogueRaw, manifestRaw, dimCache] = await Promise.all([
    fs.readFile(cataloguePath, 'utf8'),
    fs.readFile(manifestPath, 'utf8'),
    loadJsonIfExists(cachePath, {}),
  ]);

  const catalogue = JSON.parse(catalogueRaw);
  const manifest = JSON.parse(manifestRaw);

  let probedCount = 0;
  if (!skipProbe) {
    const urlsToProbe = collectUrlsToProbe(catalogue, manifest);
    probedCount = await probeUrlsWithCache(
      urlsToProbe,
      dimCache,
      cachePath,
      refreshDims
    );
  }

  const result = linkSparImages(catalogue, manifest, {
    dimCache: skipProbe ? null : dimCache,
    minPx: MIN_IMAGE_DIMENSION,
  });

  const payload = {
    ...manifest,
    updated:
      result.changedCount > 0
        ? new Date().toISOString().slice(0, 10)
        : manifest.updated || new Date().toISOString().slice(0, 10),
    exactCount: Object.keys(result.nextExact).length,
    brandCount: Object.keys(manifest.brand || {}).length,
    exact: result.nextExact,
  };

  if (result.changedCount > 0) {
    await fs.writeFile(manifestPath, JSON.stringify(payload));
  }
  await writeSplitProductImageManifests(payload, publicDir);

  const reviewItems = findLikelySparReviewMatches(
    catalogue,
    manifest,
    result.nextExact,
    dimCache,
    MIN_IMAGE_DIMENSION
  );
  const today = new Date().toISOString().slice(0, 10);
  await fs.writeFile(reviewPath, formatSparReviewMarkdown(reviewItems, today));

  const totalSparEntries = Object.keys(result.nextExact).filter((k) =>
    k.startsWith('spar:')
  ).length;

  console.log(
    `SPAR images: ${result.changedCount} changed (${result.linkedCount} new [${result.strictSetLinkedCount} strict-set], ${result.upgradedCount} upgraded), ${result.keptCount} kept, ${result.skippedOwnBrand} own-brand protected, ${result.skippedSmallOrBroken} skipped (<${MIN_IMAGE_DIMENSION}px or broken). Total spar: entries: ${totalSparEntries}.`
  );
  console.log(
    `Dimension cache: ${probedCount} newly checked, ${Object.keys(dimCache).length} cached.`
  );
  console.log(
    `Review file: ${reviewItems.length} unmatched SPAR products with likely matches written to spar-image-review.md (not applied).`
  );
  if (result.changedCount > 0) {
    console.log('By source store:', result.byStore);
  }
  if (process.argv.includes('--examples') && result.changes.length > 0) {
    console.log('Examples:');
    for (const m of result.changes.slice(0, 10)) {
      const fromDim =
        m.previousWidth && m.previousHeight
          ? `${m.previousWidth}x${m.previousHeight}`
          : m.previousUrl
            ? 'broken/<500px'
            : 'none';
      const toDim = m.width && m.height ? `${m.width}x${m.height}` : 'unknown';
      console.log(
        `  [${m.action}/${m.matchType}] "${m.sparName}" (${fromDim} -> ${toDim}) [${m.sourceStore}] "${m.sourceName}" (${m.url})`
      );
    }
  }
  if (process.argv.includes('--examples') && result.strictSetChanges.length > 0) {
    console.log(`Strict-set pass added ${result.strictSetLinkedCount}. Examples (up to 10):`);
    for (const m of result.strictSetChanges.slice(0, 10)) {
      const toDim = m.width && m.height ? `${m.width}x${m.height}` : 'unknown';
      console.log(
        `  [strict-set] "${m.sparName}" (none -> ${toDim}) [${m.sourceStore}] "${m.sourceName}" (${m.url})`
      );
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
