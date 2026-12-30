import type {LoyaltyCardKey, RawCatalogueItem, ShopKey} from '../types/grocery';

export type InferredLoyaltyCard = Exclude<LoyaltyCardKey, 'vitality'>;

export const MEMBER_CARD_NOTE_RE =
  /\b(xtra\s*savings?|smart\s*(?:shopper|price)|wrewards|mydifference|my\s*difference|mcard|better\s*rewards?|club\s*card|benefit\s*card|for\s+members|members?\s+only|member\s+price|card\s+price|rewards?\s+price|loyalty\s+price|with\s+(?:your\s+)?(?:card|app)|members?)\b/i;

const STORE_LOYALTY_CARD_KEY: Partial<Record<ShopKey, InferredLoyaltyCard>> = {
  checkers: 'xtra',
  shoprite: 'xtra',
  pnp: 'smart_shopper',
  woolworths: 'wrewards',
  makro: 'mcard',
  dischem: 'better_rewards',
  clicks: 'clubcard',
};

/**
 * Infers a store loyalty card key whenever promo/multi-buy text mentions
 * members or names a loyalty card/program (e.g. "Xtra Savings Members",
 * "Smart Price", "MyDifference", "20% Off for members").
 */
export function inferCardFromPromoText(
  store: ShopKey,
  ...texts: Array<string | null | undefined>
): InferredLoyaltyCard | null {
  const combined = texts
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .join(' | ');
  if (!combined) return null;

  if (/\bxtra\s*savings?\b/i.test(combined)) return 'xtra';
  if (/\bsmart\s*(?:shopper|price)\b/i.test(combined)) return 'smart_shopper';
  if (/\b(?:wrewards|my\s*difference|mydifference)\b/i.test(combined)) return 'wrewards';
  if (/\b(?:makro\s+)?mcard\b/i.test(combined)) return 'mcard';
  if (/\bbetter\s*rewards?\b/i.test(combined)) return 'better_rewards';
  if (/\bclub\s*card\b/i.test(combined)) return 'clubcard';

  if (MEMBER_CARD_NOTE_RE.test(combined)) {
    return STORE_LOYALTY_CARD_KEY[store] ?? null;
  }

  return null;
}

export function getCardDisplayName(
  card?: LoyaltyCardKey | null,
  store?: ShopKey
): string {
  switch (card) {
    case 'xtra':
      return 'Xtra Savings';
    case 'smart_shopper':
      return 'Smart Shopper';
    case 'wrewards':
      return 'WRewards';
    case 'mcard':
      return 'Makro mCard';
    case 'better_rewards':
      return 'Better Rewards';
    case 'clubcard':
      return 'ClubCard';
    case 'vitality':
      return 'Vitality';
    default:
      if (store === 'checkers' || store === 'shoprite') return 'Xtra Savings';
      if (store === 'pnp') return 'Smart Shopper';
      if (store === 'woolworths') return 'WRewards';
      if (store === 'makro') return 'Makro mCard';
      if (store === 'dischem') return 'Better Rewards';
      if (store === 'clicks') return 'ClubCard';
      if (store === 'spar') return 'SPAR Rewards';
      if (store === 'takealot') return 'No loyalty card';
      return 'loyalty card';
  }
}

function formatZarPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixed = Math.abs(safe).toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const spacedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${safe < 0 ? '-' : ''}R${spacedInt}.${decPart}`;
}

/**
 * Formats a multi-buy rule consistently across UI, share text, and daily posts,
 * e.g. "Any 2 for R127.48 with Xtra Savings" or "Any 2 for R32.00".
 */
export function formatMultiBuyLabel(
  multiBuy: {qty: number; bundlePrice: number},
  card?: LoyaltyCardKey | null,
  store?: ShopKey
): string {
  const base = `Any ${multiBuy.qty} for ${formatZarPlain(multiBuy.bundlePrice)}`;
  return card ? `${base} with ${getCardDisplayName(card, store)}` : base;
}

export interface NormalizePromoStats {
  multiBuyFixed: number;
  smartPriceSingles: number;
  inflatedMultiBuyDropped: number;
  bogusNowStripped: number;
  singleEstClamped: number;
  notesDeduplicated: number;
}

export function createEmptyPromoStats(): NormalizePromoStats {
  return {
    multiBuyFixed: 0,
    smartPriceSingles: 0,
    inflatedMultiBuyDropped: 0,
    bogusNowStripped: 0,
    singleEstClamped: 0,
    notesDeduplicated: 0,
  };
}

type RawCandidate =
  | {kind: 'forR'; qty: number; bundlePrice: number; segmentIdx: number}
  | {kind: 'freeItem'; qty: number; paid: number; segmentIdx: number}
  | {kind: 'saveR'; qty: number; save: number; segmentIdx: number}
  | {kind: 'savePct'; qty: number; pct: number; segmentIdx: number};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseNum(raw: string): number {
  const n = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function normalizeWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function canonicalClauseKey(s: string): string {
  return normalizeWs(s).toLowerCase().replace(/[.:]+$/, '');
}

function isMultiItemBundleName(name: string): boolean {
  if (/\b(?:all\s+\d+|both|hamper)\b/i.test(name)) return true;
  if (/^(?:staples|fruit|veg|braai|breakfast)\s+combo:/i.test(name)) return true;
  if (/\s\+\s/.test(name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(name)) return true;
  return false;
}

function isMixedBundleClauseText(text: string): boolean {
  return (
    /^bundle\s+deal\s*:/i.test(text) ||
    /^combo\s+for\s+r\s*\d/i.test(text) ||
    /\bbuy\s+all\s+\d+\b/i.test(text) ||
    /\bselected\s+grocery\s+items?\b/i.test(text) ||
    /\bbuy\s+all\s+per\s+combo\b/i.test(text)
  );
}

interface ParsedSegment {
  raw: string;
  display: string;
  body: string;
  isMixedBundle: boolean;
  isNowClause: boolean;
  nowPrice: number;
  hasForR: boolean;
}

/**
 * Splits pipe-delimited scraper promo notes, removes exact and prefix-doubled
 * duplicate clauses (e.g. "Buy 5 For R5: Buy 5 X For R5 | Buy 5 X For R5"),
 * and flags mixed-item bundle clauses ("Bundle Deal: Buy Any 3 Selected...").
 */
function parseAndDedupeNote(rawNote: string): {
  segments: ParsedSegment[];
  deduplicated: boolean;
} {
  const parts = rawNote
    .split('|')
    .map((p) => normalizeWs(p))
    .filter(Boolean);

  const mixedBundleBodies = new Set<string>();
  for (const part of parts) {
    const bm = part.match(/^bundle\s+deal\s*:\s*(.+)$/i);
    if (bm) {
      mixedBundleBodies.add(canonicalClauseKey(bm[1]));
    }
  }

  const seenKeys = new Set<string>();
  const segments: ParsedSegment[] = [];
  let deduplicated = false;

  for (const part of parts) {
    const colonMatch = part.match(
      /^(buy\s+(?:any\s+)?\d+\s+(?:for\s+r?\s*\d+(?:[.,]\d+)?|&\s*save\s+r?\s*\d+(?:[.,]\d+)?%?))\s*:\s*(.+)$/i
    );
    const body = colonMatch ? normalizeWs(colonMatch[2]) : part;

    // Prefer the informative body when it already contains the full deal wording
    // (e.g. "Buy 5 Jaba Stock Powder 15g For R5" instead of doubling "Buy 5 For R5: ...").
    let display = part;
    if (colonMatch) {
      const bodyHasDeal =
        /\bfor\s+r\s*\d/i.test(body) ||
        /\bsave\s+r?\s*\d/i.test(body) ||
        /\bfree\b/i.test(body);
      if (bodyHasDeal) {
        display = body;
        deduplicated = true;
      }
    }

    const partKey = canonicalClauseKey(part);
    const bodyKey = canonicalClauseKey(body);
    const displayKey = canonicalClauseKey(display);

    // Strip redundant bare duplicate of a "Bundle Deal: <body>" clause
    const bundleMatch = part.match(/^bundle\s+deal\s*:\s*(.+)$/i);
    if (bundleMatch) {
      const bKey = canonicalClauseKey(bundleMatch[1]);
      if (seenKeys.has(partKey) || seenKeys.has(bKey)) {
        deduplicated = true;
        continue;
      }
      seenKeys.add(partKey);
      seenKeys.add(bKey);
    } else if (mixedBundleBodies.has(partKey)) {
      if (seenKeys.has(partKey)) {
        deduplicated = true;
        continue;
      }
      seenKeys.add(partKey);
    } else if (
      seenKeys.has(partKey) ||
      seenKeys.has(bodyKey) ||
      seenKeys.has(displayKey)
    ) {
      deduplicated = true;
      continue;
    } else {
      seenKeys.add(partKey);
      seenKeys.add(bodyKey);
      seenKeys.add(displayKey);
    }

    const isMixedBundle =
      isMixedBundleClauseText(part) || mixedBundleBodies.has(partKey);
    const nowMatch = part.match(/^now\s+r\s*(\d+(?:[.,]\d+)?)\s*$/i);
    const isNowClause = Boolean(nowMatch);
    const nowPrice = nowMatch ? parseNum(nowMatch[1]) : 0;

    segments.push({
      raw: part,
      display,
      body,
      isMixedBundle,
      isNowClause,
      nowPrice,
      hasForR: false,
    });
  }

  return {segments, deduplicated};
}

function extractCandidates(segments: ParsedSegment[]): RawCandidate[] {
  const candidates: RawCandidate[] = [];

  segments.forEach((seg, idx) => {
    if (seg.isMixedBundle || seg.isNowClause) return;
    const text = seg.raw;

    // 1) "Buy [Any] N ... For R<B>" (prefix or full sentence)
    const buyForR =
      text.match(
        /^(?:(?:coffee|wine|baby|pet)\s+club\s*:\s*)?buy\s+(?:any\s+)?(\d{1,2})\s+for\s+r\s*(\d+(?:[.,]\d+)?)\b/i
      ) ||
      text.match(
        /^(?:(?:coffee|wine|baby|pet)\s+club\s*:\s*)?buy\s+(?:any\s+)?(\d{1,2})\b[^|]*?\bfor\s+r\s*(\d+(?:[.,]\d+)?)\b/i
      );
    if (buyForR) {
      const qty = parseInt(buyForR[1], 10);
      const bundlePrice = parseNum(buyForR[2]);
      if (qty > 1 && bundlePrice > 0) {
        seg.hasForR = true;
        candidates.push({kind: 'forR', qty, bundlePrice, segmentIdx: idx});
        return;
      }
    }

    // 2) "N For R<B>" (Pick n Pay: "2 For R125.00", "4 For R50.00 (Smart Price)", "Coffee Club: 2 For R99")
    const nForR = text.match(
      /^(?:(?:coffee|wine|baby|pet)\s+club\s*:\s*)?(\d{1,2})\s+for\s+r\s*(\d+(?:[.,]\d+)?)\b/i
    );
    if (nForR) {
      const qty = parseInt(nForR[1], 10);
      const bundlePrice = parseNum(nForR[2]);
      if (qty > 1 && bundlePrice > 0) {
        seg.hasForR = true;
        candidates.push({kind: 'forR', qty, bundlePrice, segmentIdx: idx});
        return;
      }
    }

    // 3) "Buy N For P" (no R) e.g. "Buy 3 For 2: Buy 2 ... And Add 1 Free"
    const buyNForP = text.match(
      /^buy\s+(?:any\s+)?(\d{1,2})\s+for\s+(\d{1,2})(?:\s*:|$|\s*\()/i
    );
    if (buyNForP) {
      const qty = parseInt(buyNForP[1], 10);
      const paid = parseInt(buyNForP[2], 10);
      if (qty > paid && paid >= 1) {
        candidates.push({kind: 'freeItem', qty, paid, segmentIdx: idx});
        return;
      }
    }

    // 4) "Buy P ... And Add F Free" / "Buy P ... Get F Free"
    const buyGetFree = text.match(
      /^buy\s+(?:any\s+)?(\d{1,2})\b[^|]*?\b(?:and\s+add|get)\s+(\d{1,2})\s+free\b/i
    );
    if (buyGetFree) {
      const paid = parseInt(buyGetFree[1], 10);
      const free = parseInt(buyGetFree[2], 10);
      if (paid >= 1 && free >= 1) {
        candidates.push({
          kind: 'freeItem',
          qty: paid + free,
          paid,
          segmentIdx: idx,
        });
        return;
      }
    }

    // 5) "Buy N, Pay For P" (Pick n Pay: "Buy 3, Pay For 2 (Smart Price)")
    const buyPayFor = text.match(
      /^buy\s+(?:any\s+)?(\d{1,2})\s*,?\s*pay\s+for\s+(\d{1,2})\b/i
    );
    if (buyPayFor) {
      const qty = parseInt(buyPayFor[1], 10);
      const paid = parseInt(buyPayFor[2], 10);
      if (qty > paid && paid >= 1) {
        candidates.push({kind: 'freeItem', qty, paid, segmentIdx: idx});
        return;
      }
    }

    // 6) "Buy N & Save R<S>" / "Buy N, Save R<S>" / "Buy Any N ... And Save R<S>"
    const buySaveR =
      text.match(
        /^buy\s+(?:any\s+)?(\d{1,2})\s*(?:&|,)?\s*save\s+r\s*(\d+(?:[.,]\d+)?)\b/i
      ) ||
      text.match(
        /^buy\s+(?:any\s+)?(\d{1,2})\b[^|]*?\band\s+save\s+r\s*(\d+(?:[.,]\d+)?)\b/i
      );
    if (buySaveR) {
      const qty = parseInt(buySaveR[1], 10);
      const save = parseNum(buySaveR[2]);
      if (qty > 1 && save > 0) {
        candidates.push({kind: 'saveR', qty, save, segmentIdx: idx});
        return;
      }
    }

    // 7) "Buy N Save <P>%" (Pick n Pay: "Buy 2 Save 10%")
    const buySavePct =
      text.match(
        /^buy\s+(?:any\s+)?(\d{1,2})\s*(?:&|,)?\s*save\s+(\d+(?:[.,]\d+)?)\s*%/i
      ) ||
      text.match(
        /^buy\s+(?:any\s+)?(\d{1,2})\b[^|]*?\band\s+save\s+(\d+(?:[.,]\d+)?)\s*%/i
      );
    if (buySavePct) {
      const qty = parseInt(buySavePct[1], 10);
      const pct = parseNum(buySavePct[2]);
      if (qty > 1 && pct > 0 && pct < 100) {
        candidates.push({kind: 'savePct', qty, pct, segmentIdx: idx});
      }
    }
  });

  return candidates;
}

function approxEq(a: number, b: number, tolerance = 0.05): boolean {
  return Math.abs(a - b) <= tolerance;
}

/**
 * Normalizes upstream scraper catalogue items so divided per-unit multi-buy rows
 * (e.g. Shoprite/PnP `price: 1, singleEst: 1.99, note: "Buy 5 For R5"`) become
 * proper structured `multiBuy` rules matching Checkers/Woolworths
 * (`price: 5, multiBuy: {qty: 5, bundlePrice: 5, singlePrice: 1.99}`),
 * while deduplicating pipe notes, clamping stale `singleEst < price`,
 * and stripping bogus inflated `Buy N For R...` / `Now R...` notes.
 *
 * Safe & idempotent: items that already have valid `multiBuy` are preserved untouched.
 */
export function normalizeCataloguePromoItem(
  item: RawCatalogueItem,
  store: ShopKey,
  stats?: NormalizePromoStats
): RawCatalogueItem {
  const rawPrice = round2(Number(item.price) || 0);
  if (!item.name || rawPrice <= 0) return item;

  const isPharmacy = store === 'dischem' || store === 'clicks';
  const isTakealot = store === 'takealot';
  const rawSingleEst =
    typeof item.combo?.singleEst === 'number' &&
    Number.isFinite(item.combo.singleEst) &&
    item.combo.singleEst > 0
      ? round2(item.combo.singleEst)
      : 0;

  // Already has an explicit multiBuy rule (Checkers, Woolworths, store_09d1 deals) — preserve prices & attach card if note names members/card.
  if (item.multiBuy && item.multiBuy.qty > 1 && item.multiBuy.bundlePrice > 0) {
    if (!item.card) {
      const inferred = inferCardFromPromoText(
        store,
        item.multiBuy.note,
        item.combo?.note
      );
      if (inferred) {
        return {...item, card: inferred};
      }
    }
    return item;
  }

  // Takealot uses `price` as the price everyone pays: no loyalty card price, no multi-buy.
  // "Deal: ..." in combo.note is a discount already included in price — keep it as a label only.
  if (isTakealot) {
    const cleanNote =
      typeof item.combo?.note === 'string' && item.combo.note.trim()
        ? item.combo.note.trim()
        : undefined;
    const cleaned = {...item};
    delete cleaned.card;
    delete cleaned.cardPrice;
    delete cleaned.multiBuy;
    if (cleanNote) {
      cleaned.combo = {
        packQty: 1,
        note: cleanNote,
      };
    } else if (cleaned.combo) {
      delete cleaned.combo;
    }
    return cleaned;
  }

  // Pharmacy stores intentionally stay single-unit without cardPrice/multiBuy overrides,
  // but explicit member/card notes still get tagged with their store card key.
  if (isPharmacy) {
    const inferredCard =
      item.card || inferCardFromPromoText(store, item.combo?.note, item.multiBuy?.note);
    const needsClamp = rawSingleEst > 0 && rawSingleEst < rawPrice && Boolean(item.combo);
    if (needsClamp && stats) stats.singleEstClamped += 1;
    if (!needsClamp && (!inferredCard || item.card)) return item;
    return {
      ...item,
      ...(inferredCard && !item.card ? {card: inferredCard} : {}),
      ...(needsClamp && item.combo
        ? {
            combo: {
              ...item.combo,
              singleEst: rawPrice,
            },
          }
        : {}),
    };
  }

  const rawNote =
    typeof item.combo?.note === 'string' ? item.combo.note.trim() : '';

  if (!rawNote) {
    if (rawSingleEst > 0 && rawSingleEst < rawPrice && item.combo) {
      if (stats) stats.singleEstClamped += 1;
      return {
        ...item,
        combo: {
          ...item.combo,
          singleEst: rawPrice,
        },
      };
    }
    return item;
  }

  const {segments, deduplicated} = parseAndDedupeNote(rawNote);
  let noteChanged = deduplicated;
  if (deduplicated && stats) stats.notesDeduplicated += 1;

  // Multi-item bundle names stay single rows (only clean note / clamp singleEst).
  if (isMultiItemBundleName(item.name)) {
    const cleanNote = segments.map((s) => s.display).join(' | ');
    const needsClamp = rawSingleEst > 0 && rawSingleEst < rawPrice;
    if (needsClamp && stats) stats.singleEstClamped += 1;
    if (!noteChanged && !needsClamp) return item;
    return {
      ...item,
      combo: {
        packQty: item.combo?.packQty || 1,
        ...(rawSingleEst > 0
          ? {singleEst: Math.max(rawSingleEst, rawPrice)}
          : {}),
        ...(cleanNote ? {note: cleanNote} : {}),
      },
    };
  }

  // PnP "1 For R<X> (Smart Price)" single-unit loyalty deal
  const isPnpSmartPrice =
    store === 'pnp' && /\(\s*smart\s+price\s*\)/i.test(rawNote);
  const singleSmartMatch =
    isPnpSmartPrice &&
    !item.card &&
    !item.cardPrice &&
    rawNote.match(/^1\s+for\s+r\s*(\d+(?:[.,]\d+)?)\s*\(\s*smart\s+price\s*\)$/i);
  if (singleSmartMatch) {
    const promoVal = round2(parseNum(singleSmartMatch[1]));
    if (
      promoVal > 0 &&
      approxEq(promoVal, rawPrice, 0.05) &&
      rawSingleEst > rawPrice + 0.01
    ) {
      if (stats) stats.smartPriceSingles += 1;
      return {
        ...item,
        price: rawSingleEst,
        cardPrice: rawPrice,
        card: 'smart_shopper',
        combo: {
          packQty: 1,
          singleEst: rawSingleEst,
          note: segments.map((s) => s.display).join(' | '),
        },
      };
    }
  }

  const candidates = extractCandidates(segments);

  // Detect whether the upstream scraper divided `item.price` down to the per-unit bundle rate.
  const wasDivided =
    rawSingleEst > rawPrice + 0.01 &&
    candidates.some((c) => {
      if (c.kind === 'forR') {
        return (
          approxEq(rawPrice, c.bundlePrice / c.qty, 0.05) ||
          approxEq(rawPrice, round2(c.bundlePrice / c.qty), 0.05)
        );
      }
      if (c.kind === 'freeItem') {
        return approxEq(rawPrice, (rawSingleEst * c.paid) / c.qty, 0.05);
      }
      if (c.kind === 'saveR') {
        return approxEq(rawPrice, (rawSingleEst * c.qty - c.save) / c.qty, 0.05);
      }
      if (c.kind === 'savePct') {
        return approxEq(rawPrice, rawSingleEst * (1 - c.pct / 100), 0.05);
      }
      return false;
    });

  // Also detect dual Shoprite promo clauses like "Buy 4 For R58 | Now R15.99"
  // where `price` was divided (14.50), `singleEst` is 16.99, and buying 1 costs 15.99.
  const validSingleNowPrices = segments
    .filter((s) => s.isNowClause && s.nowPrice > 0)
    .map((s) => round2(s.nowPrice));

  let singlePrice = rawPrice;
  if (wasDivided) {
    const intermediateNows = validSingleNowPrices.filter(
      (n) => n > rawPrice + 0.01 && n < rawSingleEst - 0.01
    );
    singlePrice =
      intermediateNows.length > 0 ? Math.min(...intermediateNows) : rawSingleEst;
  }

  // Evaluate candidates against the true single-unit shelf/promo price.
  interface ResolvedCandidate {
    qty: number;
    bundlePrice: number;
    unitPrice: number;
    segmentIdx: number;
  }

  const validResolved: ResolvedCandidate[] = [];
  const inflatedSegmentIdxs = new Set<number>();

  for (const c of candidates) {
    let bundlePrice = 0;
    if (c.kind === 'forR') {
      bundlePrice = round2(c.bundlePrice);
    } else if (c.kind === 'freeItem') {
      bundlePrice = round2(c.paid * singlePrice);
    } else if (c.kind === 'saveR') {
      bundlePrice = round2(c.qty * singlePrice - c.save);
    } else if (c.kind === 'savePct') {
      bundlePrice = round2(c.qty * singlePrice * (1 - c.pct / 100));
    }

    const regularBundle = round2(c.qty * singlePrice);
    if (bundlePrice > 0 && bundlePrice < regularBundle - 0.01) {
      validResolved.push({
        qty: c.qty,
        bundlePrice,
        unitPrice: bundlePrice / c.qty,
        segmentIdx: c.segmentIdx,
      });
    } else if (c.kind === 'forR') {
      inflatedSegmentIdxs.add(c.segmentIdx);
    }
  }

  if (validResolved.length > 0) {
    validResolved.sort(
      (a, b) => a.unitPrice - b.unitPrice || a.qty - b.qty
    );
    const best = validResolved[0];

    const keptSegments = segments.filter(
      (_, idx) => !inflatedSegmentIdxs.has(idx)
    );
    if (inflatedSegmentIdxs.size > 0 && stats) {
      stats.inflatedMultiBuyDropped += 1;
    }
    const cleanNote = keptSegments.map((s) => s.display).join(' | ');

    if (stats) stats.multiBuyFixed += 1;

    const inferredCard =
      item.card || inferCardFromPromoText(store, cleanNote, rawNote);

    return {
      ...item,
      price: best.bundlePrice,
      ...(inferredCard && !item.card ? {card: inferredCard} : {}),
      multiBuy: {
        qty: best.qty,
        bundlePrice: best.bundlePrice,
        singlePrice: round2(singlePrice),
        ...(cleanNote ? {note: cleanNote} : {}),
      },
      combo: {
        packQty: best.qty,
        singleEst: round2(best.qty * singlePrice),
        ...(cleanNote ? {note: cleanNote} : {}),
      },
    };
  }

  // No valid multi-buy candidate — check single-unit member-only deals where upstream
  // stored the member price in `price` and the regular price in `combo.singleEst`
  // (e.g. Checkers Xtra Savings "Now R149.99 (Xtra Savings Members)").
  const rawMemberPriceCheck =
    !item.cardPrice &&
    rawSingleEst > rawPrice + 0.01 &&
    !/\ball\s+customers\b/i.test(rawNote) &&
    /(?:\bnow\s+r\s*\d|\bsave\s+(?:r\s*\d|\d+(?:\.\d+)?%))/i.test(rawNote) &&
    MEMBER_CARD_NOTE_RE.test(rawNote);

  const memberCardKey =
    item.card || (rawMemberPriceCheck ? inferCardFromPromoText(store, rawNote) : null);

  if (rawMemberPriceCheck && memberCardKey) {
    if (stats) stats.smartPriceSingles += 1;
    const cleanNote = segments.map((s) => s.display).join(' | ');
    return {
      ...item,
      price: rawSingleEst,
      cardPrice: rawPrice,
      card: memberCardKey,
      combo: {
        packQty: 1,
        singleEst: rawSingleEst,
        ...(cleanNote ? {note: cleanNote} : {}),
      },
    };
  }

  // Strip inflated "Buy N For R..." and bogus higher "Now R..." clauses.
  let droppedInflated = false;
  let droppedBogusNow = false;
  const cleanedSegments = segments.filter((seg, idx) => {
    if (inflatedSegmentIdxs.has(idx)) {
      droppedInflated = true;
      noteChanged = true;
      return false;
    }
    if (seg.isNowClause && seg.nowPrice > rawPrice + 0.01) {
      droppedBogusNow = true;
      noteChanged = true;
      return false;
    }
    return true;
  });

  if (droppedInflated && stats) stats.inflatedMultiBuyDropped += 1;
  if (droppedBogusNow && stats) stats.bogusNowStripped += 1;

  const needsClamp = rawSingleEst > 0 && rawSingleEst < rawPrice;
  if (needsClamp && stats) stats.singleEstClamped += 1;

  const cleanNote = cleanedSegments.map((s) => s.display).join(' | ');
  const inferredCard =
    item.card || inferCardFromPromoText(store, cleanNote, rawNote);
  const cardChanged = Boolean(inferredCard && !item.card);

  if (!noteChanged && !needsClamp && !cardChanged) return item;

  const finalSingleEst =
    rawSingleEst > 0 ? Math.max(rawSingleEst, rawPrice) : undefined;

  if (!cleanNote && (!finalSingleEst || finalSingleEst <= rawPrice)) {
    const rest = {
      ...item,
      ...(inferredCard && !item.card ? {card: inferredCard} : {}),
    };
    delete rest.combo;
    return rest;
  }

  return {
    ...item,
    ...(inferredCard && !item.card ? {card: inferredCard} : {}),
    combo: {
      packQty: item.combo?.packQty || 1,
      ...(finalSingleEst ? {singleEst: finalSingleEst} : {}),
      ...(cleanNote ? {note: cleanNote} : {}),
    },
  };
}
