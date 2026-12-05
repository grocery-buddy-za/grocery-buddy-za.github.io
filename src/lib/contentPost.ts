import {formatShortDate, formatZar} from './format';
import {
  cleanDisplayProductName,
  extractCanonicalSize,
  getJhbDateIso,
  isAgeRestrictedOffer,
  MAX_PLAUSIBLE_SAVING_RATIO,
  resolveSingleUnitOfferPrice,
  type CanonicalSizeInfo,
  type SpecialOfferInput,
} from './tillSlipPicker';
import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';

export type ContentStoreKey = 'checkers' | 'pnp' | 'shoprite';
export type ContentCanvasFormat = 'square' | 'story';

export const CONTENT_TARGET_STORES: readonly ContentStoreKey[] = [
  'checkers',
  'pnp',
  'shoprite',
];

export const CONTENT_STORE_LABELS: Record<ContentStoreKey, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
};

export const CONTENT_WEBSITE_URL = 'www.grocerybuddyza.co.za';

export const CANVAS_DIMENSIONS: Record<
  ContentCanvasFormat,
  {width: number; height: number; label: string; shortLabel: string; fileTag: string}
> = {
  square: {
    width: 1080,
    height: 1080,
    label: '1080×1080 (Facebook / Instagram)',
    shortLabel: '1080×1080 · FB / IG',
    fileTag: '1080x1080',
  },
  story: {
    width: 1080,
    height: 1920,
    label: '1080×1920 (TikTok / Reels)',
    shortLabel: '1080×1920 · TikTok / Reels',
    fileTag: '1080x1920',
  },
};

export interface ContentStorePriceRow {
  store: ContentStoreKey;
  storeLabel: string;
  price: number;
  formattedPrice: string;
  isCheapest: boolean;
  isTie: boolean;
}

export interface ThreeStoreSpecialItem {
  id: string;
  productName: string;
  sizeLabel: string;
  category: CategoryKey;
  stores: ContentStorePriceRow[];
  cheapestStores: ContentStorePriceRow[];
  lowestPrice: number;
  highestPrice: number;
  priceDiff: number;
  hasSingleWinner: boolean;
  isStaple: boolean;
  validUntilLabel: string;
}

export interface PlatformCaption {
  hook: string;
  caption: string;
}

export interface GeneratedCaptionsResponse {
  facebook: PlatformCaption;
  instagram: PlatformCaption;
  tiktok: PlatformCaption;
  generatedAt?: number;
}

const EXCLUDED_CATEGORIES = new Set<CategoryKey>([
  'appliances',
  'devices',
  'outdoor',
  'toys',
  'liquor',
]);

const NON_FOOD_TRAP_RE =
  /\b(bath\s*oil|skin\s*oil|body\s*oil|massage\s*oil|hair\s*oil|baby\s*oil|beard\s*oil|essential\s*oil|motor\s*oil|engine\s*oil|tanning\s*oil|tissue\s*oil|bio-?oil|truffle|nougat|perfume|eau\s*de|mascara|lipstick)\b/i;

const MULTI_ITEM_COMBO_RE =
  /\b(combo\s*pack|hamper|buy\s+all|both\s+for|starter\s*pack)\b/i;

const STAPLE_PRIORITY_RE =
  /\b(milk|bread|loaf|eggs?|maize\s*meal|maizemeal|samp|rice|sunflower(?:\s*seed)?\s*oil|cooking\s*oil|canola\s*oil|sugar|flour|butter|margarine|baked\s*beans|beans|chutney|mayonnaise|mayo|peri[- ]?peri|rusks|cheese|yoghurt|chicken|beef|mince|boerewors|pasta|spaghetti|oats|peanut\s*butter|coffee|tea|rooibos|toilet\s*(?:paper|rolls?)|washing\s*powder|soap|toothpaste)\b/i;

const KEY_FILLER_WORDS = new Set([
  'in',
  'with',
  'and',
  'the',
  'of',
  'for',
  'a',
  'an',
  'on',
  'each',
  'per',
  'pack',
  'promo',
  'special',
  'value',
  'original',
  'classic',
  'pure',
  'bottle',
  'bottles',
  'can',
  'cans',
  'tin',
  'tins',
  'jar',
  'jars',
  'bag',
  'bags',
  'box',
  'boxes',
  'tub',
  'tubs',
  'pouch',
  'sachet',
]);

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function isContentAdminPath(pathname: string): boolean {
  return /^\/content\/?$/i.test(pathname.trim());
}

export function buildContentComparisonKey(
  name: string,
  sizeInfo: CanonicalSizeInfo
): string {
  const cleaned = cleanDisplayProductName(name)
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/\byoghurt\b/g, 'yogurt')
    .replace(/\bcreme\b/g, 'cream')
    .replace(/\bmaizemeal\b/g, 'maize meal')
    .replace(/\bwholewheat\b/g, 'whole wheat')
    .replace(/\bperiperi\b/g, 'peri peri')
    .replace(/\buht\b/g, 'long life')
    .replace(/\bmrs\s+h\s*s\s+balls?\b/g, 'mrs balls')
    .replace(/\bmrs\s+balls?\b/g, 'mrs balls')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const tokens = Array.from(
    new Set(
      cleaned
        .split(/\s+/)
        .filter((tok) => tok.length > 0 && !KEY_FILLER_WORDS.has(tok))
    )
  ).sort();

  if (tokens.length === 0) return '';
  return `${tokens.join('-')}::${sizeInfo.key}`;
}

function formatValidUntilLabel(
  offers: Partial<Record<ContentStoreKey, SpecialOfferInput>>,
  shopMeta?: Partial<Record<ShopKey, {validUntil?: string}>>
): string {
  const dates: string[] = [];
  for (const store of CONTENT_TARGET_STORES) {
    const offer = offers[store];
    const d = offer?.validTo || shopMeta?.[store]?.validUntil || '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      dates.push(d);
    }
  }
  if (dates.length === 0) return 'This week’s specials';
  dates.sort();
  const short = formatShortDate(dates[0]).replace(/^0(?=\d\s)/, '');
  return `Valid until ${short}`;
}

function pickCleanestDisplayName(variants: string[]): string {
  const cleaned = variants
    .map((v) => cleanDisplayProductName(v))
    .filter((v) => v.length > 0);
  if (cleaned.length === 0) return variants[0] || '';
  cleaned.sort((a, b) => {
    const aDirty = /\b(jar|bottle|can|tin|pouch|pack)\b/i.test(a) ? 1 : 0;
    const bDirty = /\b(jar|bottle|can|tin|pouch|pack)\b/i.test(b) ? 1 : 0;
    if (aDirty !== bDirty) return aDirty - bDirty;
    return a.length - b.length;
  });
  return cleaned[0];
}

export function buildThreeStoreSpecialsFromOffers(
  offers: SpecialOfferInput[],
  options?: {
    todayIso?: string;
    shopMeta?: Partial<Record<ShopKey, {validUntil?: string}>>;
  }
): ThreeStoreSpecialItem[] {
  const todayIso = options?.todayIso || getJhbDateIso();

  const groups = new Map<
    string,
    {
      names: string[];
      sizeLabel: string;
      category: CategoryKey;
      byStore: Partial<
        Record<ContentStoreKey, {offer: SpecialOfferInput; price: number}>
      >;
    }
  >();

  for (const offer of offers) {
    if (
      !offer ||
      (offer.store !== 'checkers' &&
        offer.store !== 'pnp' &&
        offer.store !== 'shoprite')
    ) {
      continue;
    }
    if (offer.inStock === false) continue;

    const category = offer.category || 'other';
    if (EXCLUDED_CATEGORIES.has(category)) continue;
    if (NON_FOOD_TRAP_RE.test(offer.name)) continue;
    if (isAgeRestrictedOffer(offer.name, category, offer.isAgeRestricted)) {
      continue;
    }

    const validTo = offer.validTo || options?.shopMeta?.[offer.store]?.validUntil;
    if (validTo && validTo < todayIso) continue;

    if (
      MULTI_ITEM_COMBO_RE.test(offer.name) ||
      (/\s\+\s/.test(offer.name) && !/\(buy\s*(?:any\s*)?\d+\)/i.test(offer.name))
    ) {
      continue;
    }

    const price = resolveSingleUnitOfferPrice(offer);
    if (price === null) continue;

    const sizeInfo = extractCanonicalSize(offer.name, offer.size);
    if (!sizeInfo) continue;

    const key = buildContentComparisonKey(offer.name, sizeInfo);
    if (!key) continue;

    let group = groups.get(key);
    if (!group) {
      group = {
        names: [],
        sizeLabel: sizeInfo.display,
        category,
        byStore: {},
      };
      groups.set(key, group);
    }
    group.names.push(offer.name);

    const store = offer.store as ContentStoreKey;
    const prev = group.byStore[store];
    if (!prev || price < prev.price) {
      group.byStore[store] = {offer, price};
    }
  }

  const results: ThreeStoreSpecialItem[] = [];

  for (const [id, group] of groups.entries()) {
    const checkers = group.byStore.checkers;
    const pnp = group.byStore.pnp;
    const shoprite = group.byStore.shoprite;
    if (!checkers || !pnp || !shoprite) continue;

    const prices = [checkers.price, pnp.price, shoprite.price];
    const lowestPrice = Math.min(...prices);
    const highestPrice = Math.max(...prices);
    const priceDiff = round2(highestPrice - lowestPrice);
    const spreadRatio = highestPrice > 0 ? priceDiff / highestPrice : 0;

    if (spreadRatio > MAX_PLAUSIBLE_SAVING_RATIO) continue;

    const cheapestCount = prices.filter((p) => p === lowestPrice).length;
    const hasSingleWinner = cheapestCount === 1;
    const isTieForLowest = cheapestCount > 1;

    const stores: ContentStorePriceRow[] = CONTENT_TARGET_STORES.map((store) => {
      const entry = group.byStore[store]!;
      const isCheapest = entry.price === lowestPrice;
      return {
        store,
        storeLabel: CONTENT_STORE_LABELS[store],
        price: entry.price,
        formattedPrice: formatZar(entry.price),
        isCheapest,
        isTie: isCheapest && isTieForLowest,
      };
    });

    const productName = pickCleanestDisplayName(group.names);
    const isStaple = STAPLE_PRIORITY_RE.test(productName);

    results.push({
      id,
      productName,
      sizeLabel: group.sizeLabel,
      category: group.category,
      stores,
      cheapestStores: stores.filter((s) => s.isCheapest),
      lowestPrice,
      highestPrice,
      priceDiff,
      hasSingleWinner,
      isStaple,
      validUntilLabel: formatValidUntilLabel(
        {
          checkers: checkers.offer,
          pnp: pnp.offer,
          shoprite: shoprite.offer,
        },
        options?.shopMeta
      ),
    });
  }

  results.sort((a, b) => {
    if (a.hasSingleWinner !== b.hasSingleWinner) {
      return a.hasSingleWinner ? -1 : 1;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    if (b.priceDiff !== a.priceDiff) {
      return b.priceDiff - a.priceDiff;
    }
    if (a.lowestPrice !== b.lowestPrice) {
      return a.lowestPrice - b.lowestPrice;
    }
    return a.productName.localeCompare(b.productName);
  });

  return results;
}

export function buildThreeStoreSpecialsFromCatalogue(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  todayIso?: string
): ThreeStoreSpecialItem[] {
  const offers: SpecialOfferInput[] = catalogue.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    cardPrice: p.cardPrice,
    card: p.card,
    store: p.store,
    category: p.category,
    aisle: p.aisle,
    multiBuy: p.multiBuy,
    size: p.size,
    url: p.url,
    validFrom: meta?.shops[p.store]?.validFrom,
    validTo: meta?.shops[p.store]?.validUntil,
  }));

  return buildThreeStoreSpecialsFromOffers(offers, {
    todayIso,
    shopMeta: meta?.shops,
  });
}

export function pickCheapestOfTheWeek(
  items: ThreeStoreSpecialItem[]
): ThreeStoreSpecialItem | null {
  if (!items || items.length === 0) return null;
  const sorted = [...items].sort((a, b) => {
    if (a.hasSingleWinner !== b.hasSingleWinner) {
      return a.hasSingleWinner ? -1 : 1;
    }
    if (a.isStaple !== b.isStaple) {
      return a.isStaple ? -1 : 1;
    }
    if (b.priceDiff !== a.priceDiff) {
      return b.priceDiff - a.priceDiff;
    }
    if (a.lowestPrice !== b.lowestPrice) {
      return a.lowestPrice - b.lowestPrice;
    }
    return a.productName.localeCompare(b.productName);
  });
  return sorted[0] || null;
}

export function extractHashtags(text: string): string[] {
  return text.match(/#[A-Za-z0-9_]+/g) || [];
}

export function enforceMaxHashtags(text: string, maxHashtags = 4): string {
  let count = 0;
  return text
    .replace(/#[A-Za-z0-9_]+/g, (tag) => {
      count += 1;
      return count <= maxHashtags ? tag : '';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatPlatformCopyText(copy: PlatformCaption): string {
  const hook = copy.hook.trim();
  const caption = copy.caption.trim();
  if (!hook) return caption;
  if (!caption) return hook;
  return `${hook}\n\n${caption}`;
}

export function sanitizeGeneratedCaptions(raw: unknown): GeneratedCaptionsResponse {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;

  const sanitizePlatform = (key: 'facebook' | 'instagram' | 'tiktok'): PlatformCaption => {
    const entry = (obj[key] && typeof obj[key] === 'object'
      ? obj[key]
      : {}) as Record<string, unknown>;
    const hook = enforceMaxHashtags(
      typeof entry.hook === 'string' ? entry.hook : '',
      2
    );
    const caption = enforceMaxHashtags(
      typeof entry.caption === 'string' ? entry.caption : '',
      4
    );

    // Also enforce max 4 hashtags combined across hook + caption
    const hookTags = extractHashtags(hook);
    const remaining = Math.max(0, 4 - hookTags.length);
    return {
      hook,
      caption: enforceMaxHashtags(caption, remaining),
    };
  };

  return {
    facebook: sanitizePlatform('facebook'),
    instagram: sanitizePlatform('instagram'),
    tiktok: sanitizePlatform('tiktok'),
    generatedAt:
      typeof obj.generatedAt === 'number' ? obj.generatedAt : Date.now(),
  };
}

export function makePostDownloadFilename(
  productName: string,
  format: ContentCanvasFormat
): string {
  const slug =
    productName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'weekly-special';
  return `grocery-buddy-${slug}-${CANVAS_DIMENSIONS[format].fileTag}.png`;
}

export function wrapCanvasTextLines(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        if (measureWidth(rest) <= maxWidth) {
          lines.push(rest);
        } else {
          let trimmed = rest;
          while (trimmed.length > 3 && measureWidth(`${trimmed}…`) > maxWidth) {
            trimmed = trimmed.slice(0, -1).trimEnd();
          }
          lines.push(`${trimmed}…`);
        }
        return lines;
      }
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTornReceiptPaper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothHeight: number,
  teethCount: number
): void {
  const step = w / teethCount;
  ctx.beginPath();
  ctx.moveTo(x, y + toothHeight);
  for (let i = 0; i < teethCount; i += 1) {
    ctx.lineTo(x + i * step + step / 2, y);
    ctx.lineTo(x + (i + 1) * step, y + toothHeight);
  }
  ctx.lineTo(x + w, y + h - toothHeight);
  for (let i = teethCount - 1; i >= 0; i -= 1) {
    ctx.lineTo(x + i * step + step / 2, y + h);
    ctx.lineTo(x + i * step, y + h - toothHeight);
  }
  ctx.closePath();
}

function drawDashedDivider(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
  lineWidth: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

export function renderTillSlipPostCanvas(
  canvas: HTMLCanvasElement,
  item: ThreeStoreSpecialItem | null,
  format: ContentCanvasFormat
): void {
  const {width, height} = CANVAS_DIMENSIONS[format];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = format === 'story';
  const YELLOW = '#FFD600';
  const INK = '#111111';
  const PAPER = '#FFFDF7';
  const PAPER_BADGE = '#F4F1E8';
  const CRIMSON = '#B91C1C';
  const MUTED_INK = '#3F3F46';

  const DISPLAY_FONT =
    '"Bricolage Grotesque", "Outfit", ui-sans-serif, system-ui, sans-serif';
  const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  const SANS_FONT =
    '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

  // 1. Yellow flyer canvas background
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative receipt grid marks along side margins for crisp print texture
  ctx.save();
  ctx.fillStyle = 'rgba(17, 17, 17, 0.06)';
  const dotStep = 44;
  for (let gx = 28; gx < width; gx += dotStep) {
    for (let gy = 28; gy < height; gy += dotStep) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  ctx.restore();

  // Outer crisp ink frame inset
  const frameInset = 24;
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.14)';
  ctx.lineWidth = 3;
  drawRoundedRectPath(
    ctx,
    frameInset,
    frameInset,
    width - frameInset * 2,
    height - frameInset * 2,
    24
  );
  ctx.stroke();
  ctx.restore();

  // Footer band geometry (fixed at bottom)
  const footerHeight = isStory ? 180 : 126;
  const footerY = height - footerHeight;

  // Top header block
  const headerTop = isStory ? 148 : 54;
  const contentPadX = 76;

  // GB mark + brand tagline
  ctx.save();
  const badgeSize = isStory ? 54 : 46;
  ctx.fillStyle = INK;
  drawRoundedRectPath(ctx, contentPadX, headerTop, badgeSize, badgeSize, 12);
  ctx.fill();

  ctx.fillStyle = YELLOW;
  ctx.font = `900 ${isStory ? 24 : 21}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GB', contentPadX + badgeSize / 2, headerTop + badgeSize / 2 + 1);

  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = `700 ${isStory ? 24 : 20}px ${MONO_FONT}`;
  ctx.fillText(
    'GROCERY BUDDY ZA · WEEKLY TILL CHECK',
    contentPadX + badgeSize + 18,
    headerTop + badgeSize / 2 + 1
  );
  ctx.restore();

  // Punchy yellow-sheet flyer headline
  const headlineY = headerTop + (isStory ? 84 : 68);
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = `800 ${isStory ? 62 : 48}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const headlineLine =
    item && item.priceDiff === 0
      ? 'SAME TILL PRICE CHECK'
      : "WHO'S CHEAPEST THIS WEEK?";
  ctx.fillText(headlineLine, contentPadX, headlineY);
  ctx.restore();

  // Till-slip receipt geometry
  const slipX = isStory ? 72 : 78;
  const slipW = width - slipX * 2;
  const slipTop = headlineY + (isStory ? 102 : 76);
  const slipBottomGap = isStory ? 110 : 40;
  const slipH = footerY - slipTop - slipBottomGap;
  const toothH = 18;
  const teethCount = 26;

  // Draw till-slip shadow + warm thermal paper
  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.24)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = PAPER;
  drawTornReceiptPaper(ctx, slipX, slipTop, slipW, slipH, toothH, teethCount);
  ctx.fill();
  ctx.restore();

  // Crisp subtle paper border
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.12)';
  ctx.lineWidth = 2;
  drawTornReceiptPaper(ctx, slipX, slipTop, slipW, slipH, toothH, teethCount);
  ctx.stroke();
  ctx.restore();

  const innerPadX = 48;
  const innerX = slipX + innerPadX;
  const innerRight = slipX + slipW - innerPadX;
  const innerW = innerRight - innerX;

  if (!item) {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = `700 34px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Loading weekly specials…',
      width / 2,
      slipTop + slipH / 2
    );
    ctx.restore();
  } else {
    // Slip header strip
    const metaY = slipTop + toothH + (isStory ? 44 : 30);
    ctx.save();
    ctx.fillStyle = MUTED_INK;
    ctx.font = `700 ${isStory ? 22 : 19}px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('CHECKERS · PNP · SHOPRITE', innerX, metaY);

    ctx.textAlign = 'right';
    ctx.fillText(item.validUntilLabel.toUpperCase(), innerRight, metaY);
    ctx.restore();

    const div1Y = metaY + (isStory ? 44 : 34);
    drawDashedDivider(ctx, innerX, innerRight, div1Y, 'rgba(17, 17, 17, 0.25)', 3);

    // Product Name + Size badge
    const titleY = div1Y + (isStory ? 40 : 24);
    const sizeFontSize = isStory ? 26 : 22;
    let reservedSizeW = 0;
    if (item.sizeLabel) {
      ctx.save();
      ctx.font = `700 ${sizeFontSize}px ${MONO_FONT}`;
      reservedSizeW = Math.ceil(ctx.measureText(item.sizeLabel).width) + 38;
      ctx.restore();
    }

    const titleFontSize = isStory ? 46 : 38;
    const titleLineHeight = isStory ? 56 : 46;
    ctx.save();
    ctx.font = `800 ${titleFontSize}px ${DISPLAY_FONT}`;
    const titleLines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      item.productName,
      innerW - (reservedSizeW > 0 ? reservedSizeW + 18 : 0),
      isStory ? 3 : 2
    );

    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, innerX, titleY + idx * titleLineHeight);
    });
    ctx.restore();

    const pillH = isStory ? 52 : 44;
    if (item.sizeLabel && reservedSizeW > 0) {
      const pillW = reservedSizeW;
      const pillX = innerRight - pillW;
      const pillY = titleY + 2;
      ctx.save();
      ctx.fillStyle = PAPER_BADGE;
      ctx.strokeStyle = 'rgba(17, 17, 17, 0.35)';
      ctx.lineWidth = 2.5;
      drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.font = `700 ${sizeFontSize}px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.sizeLabel, pillX + pillW / 2, pillY + pillH / 2 + 1);
      ctx.restore();
    }

    const titleBlockBottom =
      titleY +
      Math.max(
        titleLines.length * titleLineHeight,
        item.sizeLabel ? pillH + 6 : titleLineHeight
      );
    const div2Y = titleBlockBottom + (isStory ? 28 : 16);
    drawDashedDivider(ctx, innerX, innerRight, div2Y, 'rgba(17, 17, 17, 0.25)', 3);

    // Three store rows: Checkers, Pick n Pay, Shoprite
    const slipFooterAreaH = isStory ? 168 : 112;
    const rowsStartY = div2Y + (isStory ? 44 : 24);
    const rowsEndY = slipTop + slipH - toothH - slipFooterAreaH;
    const availableRowsH = Math.max(240, rowsEndY - rowsStartY);
    const rowGap = isStory ? 26 : 16;
    const rowH = Math.floor((availableRowsH - rowGap * 2) / 3);

    item.stores.forEach((row, idx) => {
      const ry = rowsStartY + idx * (rowH + rowGap);

      if (row.isCheapest) {
        // Highlight cheapest store row in signature Flyer Yellow + crisp ink border
        ctx.save();
        ctx.fillStyle = YELLOW;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        drawRoundedRectPath(ctx, innerX - 6, ry, innerW + 12, rowH, 18);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#F7F4EC';
        ctx.strokeStyle = 'rgba(17, 17, 17, 0.14)';
        ctx.lineWidth = 2;
        drawRoundedRectPath(ctx, innerX, ry, innerW, rowH, 16);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const rowCenterY = ry + rowH / 2;
      const storeFontSize = isStory ? 36 : 30;
      const priceFontSize = isStory ? 44 : 36;

      // Store label
      ctx.save();
      ctx.fillStyle = row.isCheapest ? INK : MUTED_INK;
      ctx.font = `${row.isCheapest ? 800 : 700} ${storeFontSize}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.storeLabel, innerX + 26, rowCenterY + 1);
      const storeLabelW = ctx.measureText(row.storeLabel).width;
      ctx.restore();

      // Cheapest / Tie stamp next to store name
      if (row.isCheapest) {
        const badgeText = row.isTie ? 'SAME PRICE' : 'CHEAPEST';
        const stampX = innerX + 26 + storeLabelW + 20;
        ctx.save();
        ctx.font = `900 ${isStory ? 20 : 17}px ${MONO_FONT}`;
        const textW = ctx.measureText(badgeText).width;
        const stampW = textW + 26;
        const stampH = isStory ? 42 : 34;
        const stampY = rowCenterY - stampH / 2;

        ctx.translate(stampX + stampW / 2, rowCenterY);
        ctx.rotate(row.isTie ? -0.02 : -0.045);
        ctx.fillStyle = row.isTie ? INK : PAPER;
        ctx.strokeStyle = row.isTie ? INK : CRIMSON;
        ctx.lineWidth = 3.5;
        drawRoundedRectPath(ctx, -stampW / 2, -stampH / 2, stampW, stampH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = row.isTie ? YELLOW : CRIMSON;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, 0, 1);
        ctx.restore();
      }

      // Price on right
      ctx.save();
      ctx.fillStyle = INK;
      ctx.font = `${row.isCheapest ? 900 : 700} ${priceFontSize}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.formattedPrice, innerRight - 24, rowCenterY + 1);
      ctx.restore();
    });

    // Bottom till-slip summary inside receipt
    const div3Y = rowsEndY + (isStory ? 28 : 16);
    drawDashedDivider(ctx, innerX, innerRight, div3Y, 'rgba(17, 17, 17, 0.25)', 3);

    const slipBottomY = div3Y + (slipTop + slipH - toothH - div3Y) / 2;
    ctx.save();
    ctx.textBaseline = 'middle';
    if (item.hasSingleWinner && item.cheapestStores[0]) {
      const winner = item.cheapestStores[0];
      ctx.fillStyle = INK;
      ctx.font = `800 ${isStory ? 26 : 22}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        `CHEAPEST AT ${winner.storeLabel.toUpperCase()}`,
        innerX,
        slipBottomY
      );

      ctx.fillStyle = CRIMSON;
      ctx.font = `900 ${isStory ? 50 : 40}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(winner.formattedPrice, innerRight, slipBottomY);
    } else {
      ctx.fillStyle = INK;
      ctx.font = `800 ${isStory ? 26 : 22}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        item.priceDiff === 0 ? 'ALL 3 STORES SAME PRICE' : 'TIED CHEAPEST TILL',
        innerX,
        slipBottomY
      );

      ctx.fillStyle = INK;
      ctx.font = `900 ${isStory ? 44 : 36}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(formatZar(item.lowestPrice), innerRight, slipBottomY);
    }
    ctx.restore();
  }

  // Ink-black bottom bar with website URL
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, footerY, width, footerHeight);

  ctx.fillStyle = YELLOW;
  ctx.font = `800 ${isStory ? 40 : 34}px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    CONTENT_WEBSITE_URL,
    width / 2,
    footerY + (isStory ? footerHeight * 0.38 : footerHeight * 0.39)
  );

  ctx.fillStyle = '#E4E4E7';
  ctx.font = `600 ${isStory ? 22 : 18}px ${SANS_FONT}`;
  ctx.fillText(
    'Compare Checkers · Pick n Pay · Shoprite in seconds',
    width / 2,
    footerY + (isStory ? footerHeight * 0.68 : footerHeight * 0.7)
  );
  ctx.restore();
}
