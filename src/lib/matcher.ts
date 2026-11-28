import {
  AISLE_KEYWORDS,
  CATEGORIES,
  CLASSIFICATION_ORDER,
  SHOPS,
} from '../data/categories';
import {formatZar} from './format';
import type {
  CatalogueMeta,
  CategoryKey,
  ComboInfo,
  IndexedProduct,
  ListNeed,
  ParsedSize,
  RawCatalogueItem,
  RawCataloguePayload,
  RawCatalogueTuple,
  ShopComparisonRow,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

export function classifyProduct(name: string): CategoryKey {
  for (const key of CLASSIFICATION_ORDER) {
    const def = CATEGORIES.find((c) => c.key === key);
    if (def?.regex && def.regex.test(name)) return key;
  }
  return 'other';
}

export function normalizeProductKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(?:buy(?:\s+any)?\s+\d+|pack\s+of\s+\d+|combo|special)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join('-');
}

export function parseSize(name: string): ParsedSize | null {
  const m = name.match(
    /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i
  );
  if (!m) return null;
  const v = parseFloat(m[2].replace(',', '.')) * (Number(m[1]) || 1);
  const u = m[3].toLowerCase().replace('ℓ', 'l');
  return {
    base: u === 'kg' || u === 'l' ? v * 1000 : v,
    vol: u === 'ml' || u === 'l',
  };
}

function normalizeRawItem(entry: RawCatalogueItem | RawCatalogueTuple): RawCatalogueItem {
  if (Array.isArray(entry)) {
    const [name, price, packQty, singleEst, image] = entry;
    return {
      name: String(name || ''),
      price: Number(price) || 0,
      image: typeof image === 'string' && image.trim() ? image.trim() : undefined,
      combo:
        packQty && packQty > 1
          ? {
              packQty: Number(packQty),
              singleEst: singleEst ? Number(singleEst) : undefined,
            }
          : undefined,
    };
  }
  return entry;
}

export function computeComboInfo(item: RawCatalogueItem): ComboInfo {
  const price = Number(item.price) || 0;
  if (item.combo && item.combo.packQty > 1) {
    const qty = item.combo.packQty;
    const singleEst = Number(item.combo.singleEst) || price * 1.18;
    const saving = Math.round((singleEst - price) * 100) / 100;
    const unitPrice = price / qty;
    return {
      isCombo: true,
      packQty: qty,
      unitPrice,
      saving,
      bestChoice: saving > 0 ? 'combo' : 'single',
      badgeText: saving > 0 ? `Saves ${formatZar(saving)}` : `Combo (${qty}x)`,
      detailText:
        item.combo.note ||
        `${qty} items for ${formatZar(price)} (${formatZar(unitPrice)} each)`,
    };
  }
  const m = item.name.match(/\b(?:buy(?:\s+any)?|pack\s+of)\s+(\d+)\b/i);
  if (m && Number(m[1]) > 1) {
    const qty = Number(m[1]);
    const estSingle = (price * 1.18) / qty;
    const saving = Math.round((estSingle * qty - price) * 100) / 100;
    return {
      isCombo: true,
      packQty: qty,
      unitPrice: price / qty,
      saving,
      bestChoice: saving > 0 ? 'combo' : 'single',
      badgeText:
        saving > 0 ? `Saves ~${formatZar(saving)}` : `Multi-buy (${qty}x)`,
      detailText: `${qty} for ${formatZar(price)} (${formatZar(price / qty)} each)`,
    };
  }
  return {
    isCombo: false,
    packQty: 1,
    unitPrice: price,
    saving: 0,
    bestChoice: 'single',
    badgeText: '',
    detailText: '',
  };
}

export function indexCatalogue(
  payload: RawCataloguePayload,
  source: CatalogueMeta['source'],
  lastSyncedAt = Date.now()
): {products: IndexedProduct[]; meta: CatalogueMeta} {
  const products: IndexedProduct[] = [];
  const shopMetas = {} as Record<ShopKey, ShopMeta>;

  for (const shop of SHOPS) {
    const rawShop = payload.shops?.[shop.key];
    const items = Array.isArray(rawShop?.items) ? rawShop.items : [];
    shopMetas[shop.key] = {
      validFrom: rawShop?.validFrom || '',
      validUntil: rawShop?.validUntil || '',
      itemCount: items.length,
    };

    items.forEach((rawEntry, idx) => {
      const item = normalizeRawItem(rawEntry);
      const price = Number(item.price) || 0;
      if (!item.name || price <= 0) return;
      const size = parseSize(item.name);
      const combo = computeComboInfo(item);
      const unitDisplay =
        size && size.base > 0 && !combo.isCombo
          ? `${formatZar(price / (size.base / 1000))} / ${size.vol ? 'ℓ' : 'kg'}`
          : '';
      products.push({
        id: `${shop.key}-${idx}`,
        name: item.name,
        lowerName: item.name.toLowerCase(),
        normalizedKey: normalizeProductKey(item.name),
        price,
        store: shop.key,
        category: classifyProduct(item.name),
        size,
        combo,
        unitDisplay,
        url: item.url || shop.url,
        image: item.image,
      });
    });
  }

  return {
    products,
    meta: {
      updated: payload.updated || '',
      lastSyncedAt,
      source,
      shops: shopMetas,
    },
  };
}

const TOKEN_SYNONYMS: Record<string, string[]> = {
  boerewors: ['boerewors', 'boerwors', 'boer wors', 'braaiwors'],
  wors: ['wors', 'boerewors', 'braaiwors'],
  droewors: ['droewors', 'droëwors', 'droe wors', 'dorswors'],
  chakalaka: ['chakalaka', 'chaka laka'],
};

const wordReCache = new Map<string, RegExp>();
function wordRe(token: string): RegExp {
  let cached = wordReCache.get(token);
  if (!cached) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const extra = TOKEN_SYNONYMS[token] || [];
    const variants = [
      ...new Set(
        [token, token.replace(/es$/, ''), token.replace(/s$/, ''), ...extra].filter(
          (v) => v.length > 1
        )
      ),
    ].map(esc);
    cached = new RegExp(
      `(?:^|[^a-z0-9])(?:${variants.join('|')})(?:s|es)?(?![a-z0-9])`,
      'i'
    );
    wordReCache.set(token, cached);
  }
  return cached;
}

const OFFTOPIC_RE =
  /(?:^|[^a-z])(marshmallows?|gingerbread|cookies?|chocolates?|candy|candies|sweets|lollipops?|gummy|gummies|toffee|liquorice|milkshakes?|smoothies?|flavou?red|flavour|snacks?|banana|strawberry|nectar|condensed|evaporated|cats?|dogs?|puppy|kitten|tumbler|brownies?|cheesecake|muffins?|dainties|jelly|mageu|motoho|kitkat|slab|wafer|fingers?|nuggets?|steaklets?|pops|polony|viennas?|crumbed|bites|corn|smoked|mussels|oysters|sardines|pilchards|tuna|cocoa|lotion|balm|lip|tissue|spray|tonic|puree|dip|bread|loaf|icing|castor|caster|soya|chips|crisps|spice|seasoning|beans|ice|squish|elbow|speckled|kinder|cooker|tray|veggie|droewors|droëwors|dorswors|biltong|soup|sachet)(?![a-z])/gi;

const GENERIC_TOKENS = new Set([
  'portions',
  'portion',
  'pieces',
  'piece',
  'fresh',
  'frozen',
  'bulk',
  'pack',
  'packs',
  'large',
  'small',
  'medium',
]);

const STOP_WORDS = new Set([
  'of',
  'the',
  'for',
  'with',
  'some',
  'please',
  'need',
  'want',
  'buy',
  'get',
  'and',
  'cooking',
  'a',
  'an',
  'my',
  'our',
  'pack',
]);

const PACK_COUNT_NOUN_RE =
  /\b(eggs?|rolls?|toilet\s+(?:rolls?|paper)|tea\s*bags?|teabags?|pods?|slices?|pieces?|wipes?|napp(?:y|ies)|pads?|sachets?|capsules?|tablets?)\b/i;

export function parsePackCount(name: string): number | null {
  const multiBox = name.match(/\b(\d+)\s*[x×]\s*(\d+)\s*(?:pack|pk|s)?\b/i);
  if (multiBox) {
    const a = Number(multiBox[1]);
    const b = Number(multiBox[2]);
    if (a > 1 && b > 1 && !/\b(?:ml|l|g|kg)\b/i.test(name.slice(multiBox.index || 0, (multiBox.index || 0) + multiBox[0].length + 6))) {
      return a * b;
    }
  }
  const direct = name.match(
    /\b(\d+)\s*(?:-?\s*pack|pk|per\s+pack|'?s\b|eggs\b|rolls\b)/i
  );
  if (direct) {
    const n = Number(direct[1]);
    if (n >= 2 && n <= 200) return n;
  }
  return null;
}

function parseSingleQuery(raw: string) {
  let qty = 1;
  let rest = raw.trim();
  let wantPackCount: number | null = null;

  const explicitMult =
    rest.match(/^(\d+)\s*[x×]\s*(.+)$/i) ||
    rest.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if (explicitMult) {
    if (/^\d/.test(explicitMult[1])) {
      qty = Math.min(99, Number(explicitMult[1]) || 1);
      rest = explicitMult[2].trim();
    } else {
      qty = Math.min(99, Number(explicitMult[2]) || 1);
      rest = explicitMult[1].trim();
    }
  }

  // Detect leading pack-count queries like "30 eggs", "18 toilet rolls", "6 eggs"
  const packPrefix = rest.match(/^(\d+)\s+(?![x×]\b)(.+)$/i);
  if (packPrefix) {
    const leadingNum = Number(packPrefix[1]);
    const afterNum = packPrefix[2].trim();
    const startsWithUnit = /^(kg|g|ml|l|ℓ)\b/i.test(afterNum);
    if (!startsWithUnit) {
      if (PACK_COUNT_NOUN_RE.test(afterNum) || leadingNum >= 6) {
        wantPackCount = leadingNum;
        rest = afterNum;
      } else if (!explicitMult) {
        qty = Math.min(99, leadingNum || 1);
        rest = afterNum;
      }
    }
  }

  // Also detect trailing or inline pack count like "eggs 30" or "eggs 30 pack"
  if (!wantPackCount) {
    const inlinePack = rest.match(/\b(\d+)\s*(?:pack|pk|s|eggs|rolls)?\b/i);
    if (
      inlinePack &&
      !/\d+\s*(?:kg|g|ml|l|ℓ)\b/i.test(inlinePack[0]) &&
      PACK_COUNT_NOUN_RE.test(rest)
    ) {
      const n = Number(inlinePack[1]);
      if (n >= 2 && n <= 200) {
        wantPackCount = n;
      }
    }
  }

  const sizeM = rest.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i);
  let wantSize: ParsedSize | null = null;
  if (sizeM) {
    const v = parseFloat(sizeM[1].replace(',', '.'));
    const u = sizeM[2].toLowerCase().replace('ℓ', 'l');
    wantSize = {
      base: u === 'kg' || u === 'l' ? v * 1000 : v,
      vol: u === 'ml' || u === 'l',
    };
  }

  const normalizedRest = rest
    .toLowerCase()
    .replace(/\bboer\s*worse?\b/g, 'boerewors')
    .replace(/\bboerie\b/g, 'boerewors')
    .replace(/\bdro[eë]\s*wors\b|\bdorswors\b/g, 'droewors')
    .replace(/\bchaka\s*laka\b/g, 'chakalaka');

  const tokens = normalizedRest
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t &&
        !STOP_WORDS.has(t) &&
        !/^\d+$/.test(t) &&
        !/^\d+(kg|g|ml|l)$/.test(t)
    )
    .slice(0, 8);

  return {qty, rest, normalizedRest, tokens, wantSize, wantPackCount};
}

function offTopicPenalty(name: string, tokens: string[]): number {
  const found = new Set(
    (name.match(OFFTOPIC_RE) || []).map((w) =>
      w.replace(/^[^a-z]/i, '').toLowerCase()
    )
  );
  let count = 0;
  found.forEach((w) => {
    if (!tokens.some((t) => t === w || t.startsWith(w) || w.startsWith(t))) {
      count++;
    }
  });
  return count ? -7 * Math.min(count, 2) : 0;
}

function scoreCandidatesForQuery(
  parsed: ReturnType<typeof parseSingleQuery>,
  catalogue: IndexedProduct[],
  strict: boolean
) {
  const {tokens, wantSize, wantPackCount} = parsed;
  const queryAisle = classifyProduct(tokens.join(' '));
  const core = tokens.filter((t) => !GENERIC_TOKENS.has(t));
  const mustHave = core.length ? core : tokens;

  return catalogue
    .map((c) => {
      let score = 0;
      let hits = 0;
      let coreHits = 0;
      for (const t of tokens) {
        const hit = strict
          ? wordRe(t).test(c.lowerName)
          : c.lowerName.includes(t);
        if (hit) {
          hits++;
          if (mustHave.includes(t)) coreHits++;
          score += GENERIC_TOKENS.has(t) ? 1 : t.length > 3 ? 3 : 2;
        }
      }
      if (hits === 0) return {c, score: 0, hits: 0, coreHits: 0, offTopic: 0};
      if (hits === tokens.length) score += 8;
      else if (hits >= Math.ceil(tokens.length * 0.6)) score += 3;
      let offTopic = 0;
      if (strict) {
        offTopic = offTopicPenalty(c.lowerName, tokens);
        score += offTopic;
        if (queryAisle !== 'other') {
          score += c.category === queryAisle ? 4 : -5;
        }
      }
      if (wantSize && c.size) {
        const diff =
          Math.abs(c.size.base - wantSize.base) / Math.max(wantSize.base, 1);
        if (diff < 0.05) score += 12;
        else if (diff < 0.25) score += 6;
        else if (diff < 0.6) score += 2;
        else score -= 4;
        if (c.size.vol === wantSize.vol) score += 2;
      }
      if (wantPackCount) {
        const cPack = parsePackCount(c.name);
        if (cPack === wantPackCount) {
          score += 18;
        } else if (cPack !== null) {
          const ratio = Math.abs(cPack - wantPackCount) / wantPackCount;
          if (ratio <= 0.25) score += 4;
          else score -= 9;
        } else {
          score -= 4;
        }
      }
      return {c, score, hits, coreHits, offTopic};
    })
    .filter((x) => x.score > 0 && x.hits > 0 && (x.coreHits > 0 || !strict))
    .sort((a, b) => b.score - a.score || a.c.price - b.c.price);
}

export function matchShoppingList(
  inputText: string,
  catalogue: IndexedProduct[]
): {needs: ListNeed[]; missed: string[]} {
  const parts = inputText
    .split(/[,\n;]+|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  const needs: ListNeed[] = [];
  const missed: string[] = [];

  parts.forEach((raw, index) => {
    const parsed = parseSingleQuery(raw);
    if (!parsed.tokens.length) return;

    let scored = scoreCandidatesForQuery(parsed, catalogue, true);
    if (!scored.length) scored = scoreCandidatesForQuery(parsed, catalogue, false);
    if (!scored.length) {
      missed.push(raw);
      return;
    }

    const cleanMatches = scored.filter((x) => x.offTopic === 0);
    const pool = cleanMatches.length ? cleanMatches : scored;

    const picks: Partial<Record<ShopKey, string>> = {};
    for (const shop of SHOPS) {
      const best = pool.find((x) => x.c.store === shop.key);
      if (best) picks[shop.key] = best.c.id;
    }
    if (!Object.keys(picks).length) {
      missed.push(raw);
      return;
    }

    needs.push({
      id: `need-${Date.now()}-${index}`,
      need: parsed.wantPackCount
        ? `${parsed.wantPackCount} ${parsed.tokens.join(' ')}`
        : parsed.tokens.join(' '),
      raw,
      qty: parsed.qty,
      picks,
    });
  });

  return {needs, missed};
}

export interface SingleItemStoreResult {
  store: ShopKey;
  label: string;
  loyaltyProgram: 'Xtra Savings' | 'Smart Shopper' | 'WRewards' | 'Boxer Specials';
  best: IndexedProduct | null;
  alternatives: IndexedProduct[];
  bestSaving: number;
  vsDearestSaving: number;
}

export interface SingleItemSearchResult {
  query: string;
  cheapestProduct: IndexedProduct | null;
  dearestPrice: number;
  saveVsDearest: number;
  xtraSavingsAmount: number;
  smartShopperAmount: number;
  wRewardsAmount: number;
  boxerSpecialsAmount: number;
  perStore: SingleItemStoreResult[];
  allMatches: IndexedProduct[];
}

export function searchSingleItemComparison(
  rawQuery: string,
  catalogue: IndexedProduct[]
): SingleItemSearchResult | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const parsed = parseSingleQuery(trimmed);
  if (!parsed.tokens.length) return null;

  let scored = scoreCandidatesForQuery(parsed, catalogue, true);
  if (!scored.length) scored = scoreCandidatesForQuery(parsed, catalogue, false);

  const cleanMatches = scored.filter((x) => x.offTopic === 0);
  const pool = cleanMatches.length ? cleanMatches : scored;

  const topScore = pool[0]?.score ?? 0;
  // Keep close relevance tier so unrelated multi-item hampers don't dilute store cards
  const threshold = parsed.wantPackCount
    ? Math.max(4, topScore - 8)
    : Math.max(2, topScore - 9);
  const relevant = pool.filter(
    (x) =>
      x.score >= threshold &&
      (pool[0]?.hits === parsed.tokens.length
        ? x.hits === parsed.tokens.length
        : true)
  );

  const perStoreRaw = SHOPS.map((shop) => {
    const storeHits = relevant
      .filter((x) => x.c.store === shop.key)
      .sort((a, b) => b.score - a.score || a.c.price - b.c.price)
      .map((x) => x.c);
    // Deduplicate identical names within the same store
    const seenNames = new Set<string>();
    const uniqueHits: IndexedProduct[] = [];
    for (const item of storeHits) {
      if (seenNames.has(item.lowerName)) continue;
      seenNames.add(item.lowerName);
      uniqueHits.push(item);
    }
    const loyaltyProgram:
      | 'Xtra Savings'
      | 'Smart Shopper'
      | 'WRewards'
      | 'Boxer Specials' =
      shop.key === 'pnp'
        ? 'Smart Shopper'
        : shop.key === 'woolworths'
          ? 'WRewards'
          : shop.key === 'boxer'
            ? 'Boxer Specials'
            : 'Xtra Savings';
    const topOffers = uniqueHits.slice(0, 4);
    const maxComboSave = topOffers.reduce(
      (max, item) => Math.max(max, item.combo.saving > 0 ? item.combo.saving : 0),
      0
    );
    return {
      store: shop.key,
      label: shop.label,
      loyaltyProgram,
      best: topOffers[0] || null,
      alternatives: topOffers.slice(1, 4),
      bestSaving: Math.round(maxComboSave * 100) / 100,
      vsDearestSaving: 0,
    };
  });

  const bestUnitPrices = perStoreRaw
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .map((p) => p.combo.unitPrice);
  const dearestUnitPrice = bestUnitPrices.length
    ? Math.max(...bestUnitPrices)
    : 0;
  const cheapestUnitPrice = bestUnitPrices.length
    ? Math.min(...bestUnitPrices)
    : 0;

  const perStore: SingleItemStoreResult[] = perStoreRaw
    .map((row) => {
      const unitP = row.best ? row.best.combo.unitPrice : 0;
      const vsDearest =
        row.best && dearestUnitPrice > unitP + 0.01
          ? Math.round((dearestUnitPrice - unitP) * 100) / 100
          : 0;
      const bestSaving = Math.max(row.bestSaving, vsDearest);
      return {
        ...row,
        bestSaving: Math.round(bestSaving * 100) / 100,
        vsDearestSaving: vsDearest,
      };
    })
    .sort((a, b) => {
      if (a.best && b.best) return a.best.combo.unitPrice - b.best.combo.unitPrice || a.best.price - b.best.price;
      if (a.best) return -1;
      if (b.best) return 1;
      return 0;
    });

  const bestPrices = perStore
    .map((r) => r.best)
    .filter((p): p is IndexedProduct => Boolean(p))
    .sort((a, b) => a.combo.unitPrice - b.combo.unitPrice || a.price - b.price);

  const cheapestProduct = bestPrices[0] || null;
  const saveVsDearest =
    cheapestProduct && dearestUnitPrice > cheapestUnitPrice + 0.01
      ? Math.round((dearestUnitPrice - cheapestUnitPrice) * 100) / 100
      : 0;

  const xtraSavingsAmount = Math.round(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Xtra Savings')
        .map((r) => r.bestSaving)
    ) * 100
  ) / 100;

  const smartShopperAmount = Math.round(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Smart Shopper')
        .map((r) => r.bestSaving)
    ) * 100
  ) / 100;

  const wRewardsAmount = Math.round(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'WRewards')
        .map((r) => r.bestSaving)
    ) * 100
  ) / 100;

  const boxerSpecialsAmount = Math.round(
    Math.max(
      0,
      ...perStore
        .filter((r) => r.loyaltyProgram === 'Boxer Specials')
        .map((r) => r.bestSaving)
    ) * 100
  ) / 100;

  return {
    query: trimmed,
    cheapestProduct,
    dearestPrice: Math.round(dearestUnitPrice * 100) / 100,
    saveVsDearest,
    xtraSavingsAmount,
    smartShopperAmount,
    wRewardsAmount,
    boxerSpecialsAmount,
    perStore,
    allMatches: relevant.slice(0, 12).map((x) => x.c),
  };
}

export function buildOrderFromMode(
  needs: ListNeed[],
  mode: 'mix' | ShopKey,
  byId: Map<string, IndexedProduct>
): Record<string, number> {
  const nextOrder: Record<string, number> = {};
  for (const n of needs) {
    let chosen: IndexedProduct | undefined;
    if (mode === 'mix') {
      const options = Object.values(n.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort((a, b) => a.price - b.price);
      chosen = options[0];
    } else {
      const id = n.picks[mode];
      if (id) chosen = byId.get(id);
    }
    if (chosen) {
      nextOrder[chosen.id] = (nextOrder[chosen.id] || 0) + (n.qty || 1);
    }
  }
  return nextOrder;
}

export function compareShopsForNeeds(
  needs: ListNeed[],
  byId: Map<string, IndexedProduct>
): {mixTotal: number; rows: ShopComparisonRow[]} {
  let mixTotal = 0;
  const maxPriceByNeed = new Map<string, number>();

  for (const n of needs) {
    const candidates = Object.values(n.picks)
      .map((id) => (id ? byId.get(id) : undefined))
      .filter((p): p is IndexedProduct => Boolean(p));
    if (candidates.length) {
      const minPrice = Math.min(...candidates.map((c) => c.price));
      const maxPrice = Math.max(...candidates.map((c) => c.price));
      mixTotal += minPrice * (n.qty || 1);
      maxPriceByNeed.set(n.id, maxPrice);
    }
  }

  const rows: ShopComparisonRow[] = SHOPS.map((shop) => {
    let total = 0;
    let loyaltySaved = 0;
    const missing: string[] = [];
    const comboWins: string[] = [];
    let matchedCount = 0;
    for (const n of needs) {
      const id = n.picks[shop.key];
      const item = id ? byId.get(id) : undefined;
      if (!item) {
        missing.push(n.need);
      } else {
        matchedCount++;
        const qty = n.qty || 1;
        total += item.price * qty;
        const maxPeerPrice = maxPriceByNeed.get(n.id) ?? item.price;
        const vsDearest = Math.max(0, maxPeerPrice - item.price) * qty;
        const comboSave =
          item.combo.isCombo && item.combo.saving > 0
            ? item.combo.saving * qty
            : 0;
        loyaltySaved += comboSave > 0 ? comboSave : vsDearest;
        if (comboSave > 0) {
          comboWins.push(n.need);
        }
      }
    }
    return {
      store: shop.key,
      label: shop.label,
      loyaltyProgram:
        shop.key === 'pnp'
          ? ('Smart Shopper' as const)
          : shop.key === 'woolworths'
            ? ('WRewards' as const)
            : shop.key === 'boxer'
              ? ('Boxer Specials' as const)
              : ('Xtra Savings' as const),
      loyaltySaved: Math.round(loyaltySaved * 100) / 100,
      total,
      missing,
      comboWins,
      matchedCount,
      totalNeeds: needs.length,
    };
  }).sort((a, b) => a.missing.length - b.missing.length || a.total - b.total);

  return {mixTotal, rows};
}

export function smartFillUnderBudget(
  needs: ListNeed[],
  budget: number,
  byId: Map<string, IndexedProduct>
): {order: Record<string, number>; total: number; droppedCount: number} {
  const candidates = needs
    .map((n) => {
      const options = Object.values(n.picks)
        .map((id) => (id ? byId.get(id) : undefined))
        .filter((p): p is IndexedProduct => Boolean(p))
        .sort((a, b) => a.price - b.price);
      return {n, chosen: options[0] || null};
    })
    .filter(
      (x): x is {n: ListNeed; chosen: IndexedProduct} => x.chosen !== null
    );

  let total = candidates.reduce(
    (sum, x) => sum + x.chosen.price * (x.n.qty || 1),
    0
  );
  let droppedCount = 0;
  while (total > budget && candidates.length > 1) {
    candidates.sort(
      (a, b) =>
        b.chosen.price * (b.n.qty || 1) - a.chosen.price * (a.n.qty || 1)
    );
    const dropped = candidates.shift();
    if (dropped) {
      total -= dropped.chosen.price * (dropped.n.qty || 1);
      droppedCount++;
    }
  }
  const order: Record<string, number> = {};
  for (const x of candidates) {
    order[x.chosen.id] = (order[x.chosen.id] || 0) + (x.n.qty || 1);
  }
  return {order, total, droppedCount};
}

export function inferAisleForQuery(
  query: string,
  pool: IndexedProduct[]
): CategoryKey | null {
  const s = query.toLowerCase().trim();
  if (s.length < 2) return null;
  const hasItems = (k: CategoryKey) => pool.some((c) => c.category === k);
  const searchable = CATEGORIES.filter(
    (c) => c.key !== 'all' && c.key !== 'other'
  );
  for (const c of searchable) {
    const kw = AISLE_KEYWORDS[c.key];
    if (kw && kw.test(s) && hasItems(c.key)) return c.key;
  }
  for (const c of searchable) {
    if (c.regex && c.regex.test(s) && hasItems(c.key)) return c.key;
  }
  return null;
}

function tokenizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

const PAIRS: Array<[RegExp, RegExp]> = [
  [/bread|roll|\bbun/, /butter|margarine|rama|jam|cheese|polony|egg|milk/],
  [/milk/, /cereal|oats|coffee|tea|cremora|creamer|custard|bread|egg|flour/],
  [/\btea\b|coffee/, /milk|sugar|creamer|cremora|biscuit|rusk/],
  [
    /flour|baking|yeast/,
    /butter|egg|sugar|yeast|milk|condensed|cream|icing|flour/,
  ],
  [
    /chicken|steak|wors|rib|chop|mince|rasher/,
    /braai|sauce|spice|\bpap\b|maize|rice|potato|beer|cider|stir fry|noodle/,
  ],
  [
    /\bpap\b|maize|\brice\b/,
    /chicken|wors|beef|mince|sauce|tomato|beans|stir fry/,
  ],
  [
    /beer|cider|vodka|brandy|whisky|\bgin\b|wine|aperol/,
    /soda|schweppes|coke|ice|chips|crisps|snack|biscuit/,
  ],
  [/\btv\b|qled|smart/, /\btv\b|router|wi-?fi|phone|device/],
  [/fridge|freezer/, /freezer|fridge|microwave|oven|air fryer|washing/],
  [
    /air fryer|oven|microwave|mixer|scale/,
    /oven|mixer|scale|air fryer|microwave|flour|butter|egg/,
  ],
  [
    /chips|crisps|snack|chocolate|biscuit/,
    /cooldrink|coca|fanta|sprite|juice|drink|energy|stoney/,
  ],
  [
    /washing|omo|powder|soap/,
    /bleach|softener|dishwash|toilet|sponge|detergent/,
  ],
  [/\begg/, /bread|butter|bacon|rasher|cheese|milk|rama/],
];

export function rankRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[]
): IndexedProduct[] {
  const baseTokens = new Set(tokenizeName(base.name));
  const pair = PAIRS.find(([a]) => a.test(base.lowerName));
  return catalogue
    .filter((c) => c.id !== base.id)
    .map((c) => {
      let score = c.category === base.category ? 3 : 0;
      if (pair && pair[1].test(c.lowerName)) score += 4;
      let shared = 0;
      for (const t of tokenizeName(c.name)) {
        if (baseTokens.has(t)) shared++;
      }
      score += Math.min(shared, 4) * 1.4;
      score += Math.max(
        0,
        1.5 - Math.abs(Math.log((c.price || 1) / (base.price || 1)))
      );
      if (c.store !== base.store) score += 0.5;
      return {c, score};
    })
    .sort((a, b) => b.score - a.score || a.c.price - b.c.price)
    .map((x) => x.c);
}

export function getRelatedProducts(
  base: IndexedProduct,
  catalogue: IndexedProduct[],
  limit = 6
): IndexedProduct[] {
  const out: IndexedProduct[] = [];
  const seen = new Set<string>();
  for (const item of rankRelatedProducts(base, catalogue)) {
    const sig = tokenizeName(item.name).slice(0, 3).join(' ') + '|' + item.store;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
