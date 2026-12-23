import type {ShopKey} from '../types/grocery';
import {
  cleanHotlinkSearchTerm,
  extractPackNumber,
  extractSizeGramsOrMl,
  isPrivateStoreBrandName,
  isStrictHotlinkMatch,
  normalizeWordToken,
  tokenizeHotlinkName,
} from './imageMatching';
import {
  imgUrl,
  isHostedProductImageUrl,
  PRODUCT_IMAGES_BASE_URL,
  resolveProductImageSrc,
} from './imgUrl';

export interface WooliesSlugEntry {
  url: string;
  baseUrl: string;
  localPath: string;
  hash: string;
  slugName: string;
  canonicalKey: string;
  nonSizeKey: string;
  tokens: string[];
  nonSizeTokens: string[];
  pack: number | null;
  sizeMlOrG: number | null;
  prefersResized: boolean;
}

export interface LocalIndexLookup {
  wooliesExactUrl: Map<string, string>;
  wooliesBaseUrl: Map<string, string>;
  checkersExactUrl: Map<string, string>;
  checkersBaseUrl: Map<string, string>;
  pnpExactUrl: Map<string, string>;
  pnpBaseUrl: Map<string, string>;
}

const WOOLIES_URL_RE = /^https:\/\/assets\.woolworthsstatic\.co\.za\/([^/?#]+)\.jpg/i;
const SAFE_IMG_FILE_RE = /^(?:(images)\/)?([a-f0-9]{16}\.(?:webp|jpg|jpeg|png))$/i;

export function toLocalImgPath(
  store: 'checkers' | 'woolies' | 'pnp' | 'shoprite',
  indexValue: string
): string | null {
  const m = String(indexValue || '').trim().match(SAFE_IMG_FILE_RE);
  if (!m) return null;
  const hasImagesPrefix = Boolean(m[1]);
  const filename = m[2].toLowerCase();
  if ((store === 'pnp' || store === 'shoprite') && hasImagesPrefix) {
    return `${PRODUCT_IMAGES_BASE_URL}${store}/images/${encodeURIComponent(filename)}`;
  }
  return imgUrl(store, filename) || null;
}

export function extractHashFromLocalValue(indexValue: string): string | null {
  const m = String(indexValue || '')
    .trim()
    .match(/^(?:images\/)?([a-f0-9]{16})\.(?:webp|jpg|jpeg|png)$/i);
  return m ? m[1].toLowerCase() : null;
}

export function parseWooliesSlugFromUrl(url: string): {
  slugName: string;
  barcode?: string;
  prefersResized: boolean;
} | null {
  const m = String(url || '').match(WOOLIES_URL_RE);
  if (!m) return null;
  let stem = decodeURIComponent(m[1]);
  const barcodeMatch = stem.match(/-(\d{6,14})(?:_\d+)?$/);
  const barcode = barcodeMatch ? barcodeMatch[1] : undefined;
  if (barcodeMatch) {
    stem = stem.slice(0, barcodeMatch.index);
  }
  const slugName = stem
    .replace(/-/g, ' ')
    .replace(/\b([A-Za-z]{2,})\s+s\b/g, '$1')
    .replace(/\bl\s+or[eé]al\b/gi, 'Loreal')
    .replace(/\s+/g, ' ')
    .trim();
  if (!slugName) return null;
  return {
    slugName,
    barcode,
    prefersResized: /[?&]w=310\b/i.test(url),
  };
}

function stripDiacritics(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bl['’\s-]*oreal\b/gi, 'Loreal');
}

function makeNonSizeTokens(name: string): string[] {
  return tokenizeHotlinkName(stripDiacritics(name))
    .filter((t) => !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|s|pk|pack)?$/i.test(t))
    .map(normalizeWordToken);
}

function canonicalSlugKey(name: string): string {
  return cleanHotlinkSearchTerm(stripDiacritics(name), false, true)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildWooliesSlugEntries(
  indexMap: Record<string, string>,
  availableHashes?: Set<string>
): WooliesSlugEntry[] {
  const out: WooliesSlugEntry[] = [];
  for (const [url, rawVal] of Object.entries(indexMap || {})) {
    const hash = extractHashFromLocalValue(rawVal);
    const localPath = toLocalImgPath('woolies', rawVal);
    if (!hash || !localPath) continue;
    if (availableHashes && availableHashes.size > 0 && !availableHashes.has(hash)) {
      continue;
    }
    const parsed = parseWooliesSlugFromUrl(url);
    if (!parsed) continue;
    const tokens = tokenizeHotlinkName(parsed.slugName);
    const nonSizeTokens = makeNonSizeTokens(parsed.slugName);
    out.push({
      url,
      baseUrl: url.split('?')[0],
      localPath,
      hash,
      slugName: parsed.slugName,
      canonicalKey: canonicalSlugKey(parsed.slugName),
      nonSizeKey: nonSizeTokens.join(' '),
      tokens,
      nonSizeTokens,
      pack: extractPackNumber(parsed.slugName),
      sizeMlOrG: extractSizeGramsOrMl(parsed.slugName),
      prefersResized: parsed.prefersResized,
    });
  }

  out.sort((a, b) => (b.prefersResized ? 1 : 0) - (a.prefersResized ? 1 : 0));
  return out;
}

export function matchWooliesItemInIndex(
  itemName: string,
  entries: WooliesSlugEntry[]
): WooliesSlugEntry | null {
  const targetKey = canonicalSlugKey(itemName);
  if (!targetKey) return null;

  // Tier 1: Exact canonical slug match (handles trademark signs, apostrophes, spaced units)
  const exactHit = entries.find((e) => e.canonicalKey === targetKey);
  if (exactHit) return exactHit;

  const qNonSize = makeNonSizeTokens(itemName);
  const qNonSizeKey = qNonSize.join(' ');
  const qPack = extractPackNumber(itemName);
  const qSize = extractSizeGramsOrMl(itemName);

  // Tier 2: Identical non-size words (when no conflicting size variants exist in index)
  if (qNonSize.length >= 2) {
    const sameBase = entries.filter((e) => e.nonSizeKey === qNonSizeKey);
    if (sameBase.length > 0) {
      const exactSizeOrPack = sameBase.find((e) => {
        if (qPack && e.pack && qPack !== e.pack) return false;
        if (qSize && e.sizeMlOrG) {
          return Math.abs(qSize - e.sizeMlOrG) / Math.max(qSize, 1) <= 0.1;
        }
        return true;
      });
      if (exactSizeOrPack) return exactSizeOrPack;

      // Single unique pack/size entry (e.g., typo '4300 ml' -> '300 ml' or '1600 ml' -> '160 ml')
      const uniqueSlugs = new Set(sameBase.map((e) => e.canonicalKey));
      if (uniqueSlugs.size === 1) {
        return sameBase[0];
      }
    }
  }

  // Tier 3: High symmetric token overlap with exact pack/size guard (e.g., dropped/added minor word)
  if (qNonSize.length >= 3) {
    const qSet = new Set(qNonSize);
    let best: WooliesSlugEntry | null = null;
    let bestScore = 0;

    for (const e of entries) {
      if (e.nonSizeTokens.length < 2) continue;
      if (!isStrictHotlinkMatch(itemName, e.slugName, 'woolworths', 'woolworths')) {
        continue;
      }
      if (qPack !== e.pack && (qPack !== null || e.pack !== null)) continue;
      if (qSize && e.sizeMlOrG && Math.abs(qSize - e.sizeMlOrG) / Math.max(qSize, 1) > 0.1) {
        continue;
      }
      const cSet = new Set(e.nonSizeTokens);
      let overlap = 0;
      for (const tok of qSet) {
        if (cSet.has(tok)) overlap++;
      }
      const union = new Set([...qSet, ...cSet]).size;
      const jaccard = union > 0 ? overlap / union : 0;
      const recall = overlap / qSet.size;
      const precision = overlap / cSet.size;
      if (recall >= 0.85 && precision >= 0.8 && jaccard >= 0.72) {
        const score = jaccard + (e.prefersResized ? 0.01 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = e;
        }
      }
    }
    if (best) return best;
  }

  return null;
}

const IMAGE_PROXY_CORS_SAFE_REDIRECT_HOSTS = new Set([
  'shampollionn.github.io',
  'grocery-buddy-za.github.io',
  'images.openfoodfacts.org',
  'images.openbeautyfacts.org',
]);

/**
 * Only allow `/api/image-proxy` to 302-redirect when the destination host is
 * known to serve `Access-Control-Allow-Origin` headers for `<canvas>` exports.
 * Hosts like R2 omit ACAO, so the proxy must stream their bytes itself.
 */
export function shouldRedirectImageProxyToAsset(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      IMAGE_PROXY_CORS_SAFE_REDIRECT_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function buildLocalIndexLookup(
  wooliesIndex: Record<string, string>,
  checkersIndex: Record<string, string>,
  availableHashes?: {woolies?: Set<string>; checkers?: Set<string>; pnp?: Set<string>},
  pnpIndex: Record<string, string> = {}
): LocalIndexLookup {
  const wooliesExactUrl = new Map<string, string>();
  const wooliesBaseUrl = new Map<string, string>();
  const checkersExactUrl = new Map<string, string>();
  const checkersBaseUrl = new Map<string, string>();
  const pnpExactUrl = new Map<string, string>();
  const pnpBaseUrl = new Map<string, string>();

  for (const [url, rawVal] of Object.entries(wooliesIndex || {})) {
    const hash = extractHashFromLocalValue(rawVal);
    const localPath = toLocalImgPath('woolies', rawVal);
    if (!hash || !localPath) continue;
    if (
      availableHashes?.woolies &&
      availableHashes.woolies.size > 0 &&
      !availableHashes.woolies.has(hash)
    ) {
      continue;
    }
    wooliesExactUrl.set(url, localPath);
    const base = url.split('?')[0];
    if (!wooliesBaseUrl.has(base) || /[?&]w=310\b/i.test(url)) {
      wooliesBaseUrl.set(base, localPath);
    }
  }

  for (const [url, rawVal] of Object.entries(checkersIndex || {})) {
    const hash = extractHashFromLocalValue(rawVal);
    const localPath = toLocalImgPath('checkers', rawVal);
    if (!hash || !localPath) continue;
    if (
      availableHashes?.checkers &&
      availableHashes.checkers.size > 0 &&
      !availableHashes.checkers.has(hash)
    ) {
      continue;
    }
    checkersExactUrl.set(url, localPath);
    const base = url.split('?')[0];
    if (!checkersBaseUrl.has(base) || !url.includes('?')) {
      checkersBaseUrl.set(base, localPath);
    }
  }

  for (const [url, rawVal] of Object.entries(pnpIndex || {})) {
    const hash = extractHashFromLocalValue(rawVal);
    const localPath = toLocalImgPath('pnp', rawVal);
    if (!hash || !localPath) continue;
    if (
      availableHashes?.pnp &&
      availableHashes.pnp.size > 0 &&
      !availableHashes.pnp.has(hash)
    ) {
      continue;
    }
    pnpExactUrl.set(url, localPath);
    const base = url.split('?')[0];
    if (!pnpBaseUrl.has(base) || !url.includes('?')) {
      pnpBaseUrl.set(base, localPath);
    }
  }

  return {
    wooliesExactUrl,
    wooliesBaseUrl,
    checkersExactUrl,
    checkersBaseUrl,
    pnpExactUrl,
    pnpBaseUrl,
  };
}

export function mapUrlToLocalIndexAsset(
  url: string | null | undefined,
  lookup: LocalIndexLookup
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/img/') || isHostedProductImageUrl(trimmed)) {
    return resolveProductImageSrc(trimmed);
  }

  if (/^https:\/\/assets\.woolworthsstatic\.co\.za\//i.test(trimmed)) {
    return (
      lookup.wooliesExactUrl.get(trimmed) ||
      lookup.wooliesBaseUrl.get(trimmed.split('?')[0]) ||
      null
    );
  }
  if (/^https:\/\/catalog\.sixty60\.co\.za\//i.test(trimmed)) {
    return (
      lookup.checkersExactUrl.get(trimmed) ||
      lookup.checkersBaseUrl.get(trimmed.split('?')[0]) ||
      null
    );
  }
  if (/^https:\/\/cdn-prd-02\.pnp\.co\.za\//i.test(trimmed)) {
    return (
      lookup.pnpExactUrl.get(trimmed) ||
      lookup.pnpBaseUrl.get(trimmed.split('?')[0]) ||
      null
    );
  }
  return null;
}

export interface NationalBrandReference {
  store: ShopKey;
  name: string;
  url: string;
  tokens: Set<string>;
  leadToken: string;
}

export function buildNationalBrandReferences(
  entries: Array<{store: ShopKey; name: string; url: string}>
): Map<string, NationalBrandReference[]> {
  const byLeadToken = new Map<string, NationalBrandReference[]>();
  for (const entry of entries) {
    if (!entry.url || !entry.name || isPrivateStoreBrandName(entry.name)) {
      continue;
    }
    const tokensList = tokenizeHotlinkName(entry.name).filter(
      (t) => !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
    );
    if (tokensList.length < 2) continue;
    const leadToken = tokensList[0];
    const ref: NationalBrandReference = {
      store: entry.store,
      name: entry.name,
      url: entry.url,
      tokens: new Set(tokensList),
      leadToken,
    };
    const bucket = byLeadToken.get(leadToken);
    if (bucket) bucket.push(ref);
    else byLeadToken.set(leadToken, [ref]);
  }
  return byLeadToken;
}

export function findCrossStoreNationalBrandImage(
  itemName: string,
  targetStore: ShopKey,
  byLeadToken: Map<string, NationalBrandReference[]>
): string | null {
  if (!itemName || isPrivateStoreBrandName(itemName) || /\s\+\s/.test(itemName)) {
    return null;
  }
  const qTokens = tokenizeHotlinkName(itemName).filter(
    (t) => !/^(?:\d+x)?\d+(?:[.,]\d+)?(?:g|kg|ml|l|ℓ|s|pk)?$/i.test(t)
  );
  if (qTokens.length < 2) return null;

  const bucket = byLeadToken.get(qTokens[0]);
  if (!bucket || bucket.length === 0) return null;

  const qPack = extractPackNumber(itemName);
  const qSize = extractSizeGramsOrMl(itemName);
  let bestUrl: string | null = null;
  let bestScore = 0;

  for (const cand of bucket) {
    if (cand.store === targetStore) continue;
    if (!isStrictHotlinkMatch(itemName, cand.name, targetStore, cand.store)) {
      continue;
    }
    const cPack = extractPackNumber(cand.name);
    if (qPack && cPack && qPack !== cPack) continue;
    const cSize = extractSizeGramsOrMl(cand.name);
    if (qSize && cSize && Math.abs(qSize - cSize) / Math.max(qSize, 1) > 0.25) {
      continue;
    }

    let overlap = 0;
    for (const t of qTokens) {
      if (cand.tokens.has(t)) overlap++;
    }
    const recall = overlap / qTokens.length;
    const precision = overlap / cand.tokens.size;
    if (recall >= 0.72 && precision >= 0.65) {
      const storeBonus = cand.store === 'pnp' ? 0.05 : 0;
      const score = recall * 0.6 + precision * 0.4 + storeBonus;
      if (score > bestScore) {
        bestScore = score;
        bestUrl = cand.url;
      }
    }
  }
  return bestUrl;
}
