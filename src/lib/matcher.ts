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
    const [name, price, packQty, singleEst] = entry;
    return {
      name: String(name || ''),
      price: Number(price) || 0,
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

const wordReCache = new Map<string, RegExp>();
function wordRe(token: string): RegExp {
  let cached = wordReCache.get(token);
  if (!cached) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const variants = [
      ...new Set(
        [token, token.replace(/es$/, ''), token.replace(/s$/, '')].filter(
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
  /(?:^|[^a-z])(marshmallows?|gingerbread|cookies?|chocolates?|candy|candies|sweets|lollipops?|gummy|gummies|toffee|liquorice|milkshakes?|smoothies?|flavou?red|banana|strawberry|nectar|condensed|evaporated|cats?|dogs?|puppy|kitten|tumbler|brownies?|cheesecake|muffins?|dainties|jelly|mageu|motoho|kitkat|slab|wafer|fingers?|nuggets?|steaklets?|pops|polony|viennas?|crumbed|bites|corn|smoked|mussels|oysters|sardines|pilchards|tuna|cocoa|lotion|balm|lip|tissue|spray|tonic|puree|dip|bread|loaf|icing|castor|caster|soya|chips|crisps|spice|seasoning|beans|ice|squish|elbow)(?![a-z])/gi;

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
    let qty = 1;
    let rest = raw;
    const qm =
      raw.match(/^(\d+)\s*[x×]?\s+(.+)$/i) ||
      raw.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
    if (qm) {
      if (/^\d/.test(qm[1])) {
        qty = Math.min(99, Number(qm[1]) || 1);
        rest = qm[2];
      } else {
        qty = Math.min(99, Number(qm[2]) || 1);
        rest = qm[1];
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

    const tokens = rest
      .toLowerCase()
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

    if (!tokens.length) return;
    const queryAisle = classifyProduct(tokens.join(' '));
    const core = tokens.filter((t) => !GENERIC_TOKENS.has(t));
    const mustHave = core.length ? core : tokens;

    const scoreAll = (strict: boolean) => {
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
          if (hits === 0) return {c, score: 0, hits: 0, coreHits: 0};
          if (hits === tokens.length) score += 8;
          else if (hits >= Math.ceil(tokens.length * 0.6)) score += 3;
          if (strict) {
            score += offTopicPenalty(c.lowerName, tokens);
            if (queryAisle !== 'other') {
              score += c.category === queryAisle ? 4 : -5;
            }
          }
          if (wantSize && c.size) {
            const diff =
              Math.abs(c.size.base - wantSize.base) /
              Math.max(wantSize.base, 1);
            if (diff < 0.05) score += 12;
            else if (diff < 0.25) score += 6;
            else if (diff < 0.6) score += 2;
            else score -= 4;
            if (c.size.vol === wantSize.vol) score += 2;
          }
          return {c, score, hits, coreHits};
        })
        .filter((x) => x.score > 0 && x.hits > 0 && (x.coreHits > 0 || !strict))
        .sort((a, b) => b.score - a.score || a.c.price - b.c.price);
    };

    let scored = scoreAll(true);
    if (!scored.length) scored = scoreAll(false);
    if (!scored.length) {
      missed.push(raw);
      return;
    }

    const picks: Partial<Record<ShopKey, string>> = {};
    for (const shop of SHOPS) {
      const best = scored.find((x) => x.c.store === shop.key);
      if (best) picks[shop.key] = best.c.id;
    }
    if (!Object.keys(picks).length) {
      missed.push(raw);
      return;
    }

    needs.push({
      id: `need-${Date.now()}-${index}`,
      need: tokens.join(' '),
      raw,
      qty,
      picks,
    });
  });

  return {needs, missed};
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
  for (const n of needs) {
    const candidates = Object.values(n.picks)
      .map((id) => (id ? byId.get(id) : undefined))
      .filter((p): p is IndexedProduct => Boolean(p));
    if (candidates.length) {
      const minPrice = Math.min(...candidates.map((c) => c.price));
      mixTotal += minPrice * (n.qty || 1);
    }
  }

  const rows: ShopComparisonRow[] = SHOPS.map((shop) => {
    let total = 0;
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
        total += item.price * (n.qty || 1);
        if (item.combo.isCombo && item.combo.saving > 0) {
          comboWins.push(n.need);
        }
      }
    }
    return {
      store: shop.key,
      label: shop.label,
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
