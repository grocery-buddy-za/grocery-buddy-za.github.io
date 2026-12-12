import {
  selectDisplayStoresForSlip,
  type ContentCanvasFormat,
  type ContentSpecialItem,
} from './contentPost';
import type {CategoryKey} from '../types/grocery';

export interface PriceRaceProductConfig {
  name: string;
  size: string;
  img: string;
  shops: Array<[string, number]>;
}

export interface PriceRaceLaneMetrics {
  shop: string;
  price: number;
  formattedPrice: string;
  isCheapest: boolean;
  isTie: boolean;
  gapRand: number;
  formattedGap: string;
  targetPct: number;
  stopTimeSec: number;
}

export interface PriceRaceAnalysis {
  lanes: PriceRaceLaneMetrics[];
  shopCount: number;
  minPrice: number;
  maxPrice: number;
  savingRand: number;
  savingPct: number;
  allSamePrice: boolean;
  isSingleShop: boolean;
  winnerCount: number;
}

export const PRICE_RACE_DURATION_SEC = 5.0;
export const PRICE_RACE_INTRO_END_SEC = 0.8;
export const PRICE_RACE_CLIMB_END_SEC = 3.0;
export const PRICE_RACE_REVEAL_END_SEC = 4.0;
export const PRICE_RACE_CTA_START_SEC = 4.2;

export const PRICE_RACE_SAFE_ZONES: Record<
  ContentCanvasFormat,
  {width: number; height: number; topPx: number; bottomPx: number; sidePx: number}
> = {
  story: {
    width: 1080,
    height: 1920,
    topPx: 230,
    bottomPx: 320,
    sidePx: 84,
  },
  square: {
    width: 1080,
    height: 1080,
    topPx: 54,
    bottomPx: 54,
    sidePx: 68,
  },
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatRaceRand(value: number): string {
  const rounded = round2(Math.max(0, value));
  return `R${rounded.toFixed(2)}`;
}

export function formatRaceSavingsHero(value: number): string {
  const rounded = round2(Math.max(0, value));
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    return `R${Math.round(rounded)}`;
  }
  return `R${rounded.toFixed(2)}`;
}

/**
 * Pure calculation mirroring the exact runtime logic embedded in the exported
 * standalone HTML clip so unit tests and previews match pixel-for-pixel.
 */
export function computePriceRaceAnalysis(
  product: Pick<PriceRaceProductConfig, 'shops'>
): PriceRaceAnalysis {
  const valid = (product.shops || [])
    .filter(
      (entry): entry is [string, number] =>
        Array.isArray(entry) &&
        typeof entry[0] === 'string' &&
        entry[0].trim().length > 0 &&
        Number.isFinite(Number(entry[1])) &&
        Number(entry[1]) > 0
    )
    .slice(0, 5)
    .map(([shop, price]) => ({
      shop: shop.trim(),
      price: round2(Number(price)),
    }));

  valid.sort((a, b) => a.price - b.price || a.shop.localeCompare(b.shop));

  if (valid.length === 0) {
    return {
      lanes: [],
      shopCount: 0,
      minPrice: 0,
      maxPrice: 0,
      savingRand: 0,
      savingPct: 0,
      allSamePrice: true,
      isSingleShop: false,
      winnerCount: 0,
    };
  }

  const minPrice = valid[0].price;
  const maxPrice = valid[valid.length - 1].price;
  const savingRand = round2(Math.max(0, maxPrice - minPrice));
  const savingPct =
    maxPrice > 0 ? Math.round((savingRand / maxPrice) * 100) : 0;
  const winnerCount = valid.filter((s) => s.price === minPrice).length;
  const isSingleShop = valid.length === 1;
  const allSamePrice = !isSingleShop && savingRand <= 0.009;
  const climbSpan = PRICE_RACE_CLIMB_END_SEC - PRICE_RACE_INTRO_END_SEC;

  const lanes: PriceRaceLaneMetrics[] = valid.map((entry) => {
    const isCheapest = entry.price === minPrice;
    const gapRand = round2(Math.max(0, entry.price - minPrice));
    const ratio = maxPrice > 0 ? entry.price / maxPrice : 1;
    return {
      shop: entry.shop,
      price: entry.price,
      formattedPrice: formatRaceRand(entry.price),
      isCheapest,
      isTie: isCheapest && !isSingleShop && winnerCount > 1,
      gapRand,
      formattedGap: gapRand > 0 ? `+${formatRaceRand(gapRand)}` : '',
      targetPct: round2(ratio * 100),
      stopTimeSec: round2(PRICE_RACE_INTRO_END_SEC + ratio * climbSpan),
    };
  });

  return {
    lanes,
    shopCount: valid.length,
    minPrice,
    maxPrice,
    savingRand,
    savingPct,
    allSamePrice,
    isSingleShop,
    winnerCount,
  };
}

const CATEGORY_ACCENT_SVG: Record<string, {bg: string; glyph: string}> = {
  meat: {bg: '#FEE2E2', glyph: 'BRAAI & MEAT'},
  liquor: {bg: '#FEF3C7', glyph: '18+ SPECIAL'},
  dairy: {bg: '#E0F2FE', glyph: 'DAIRY'},
  bakery: {bg: '#FEF3C7', glyph: 'BAKERY'},
  drinks: {bg: '#DBEAFE', glyph: 'DRINKS'},
  produce: {bg: '#DCFCE7', glyph: 'FRESH'},
  appliances: {bg: '#E4E4E7', glyph: 'APPLIANCES'},
  devices: {bg: '#E0E7FF', glyph: 'TECH'},
  toys: {bg: '#FCE7F3', glyph: 'TOYS'},
  personal: {bg: '#F3E8FF', glyph: 'PERSONAL'},
  health: {bg: '#CCFBF1', glyph: 'HEALTH'},
};

/**
 * Produces a 100% self-contained inline SVG data URI (`data:image/svg+xml`) so
 * the exported HTML never contains external `http(s)` image URLs even when a
 * product lacks a catalogue photo.
 */
export function makeFallbackProductSvgDataUrl(
  productName: string,
  category?: CategoryKey
): string {
  const palette = CATEGORY_ACCENT_SVG[category || ''] || {
    bg: '#FFF8D6',
    glyph: 'WEEKLY SPECIAL',
  };
  const initials =
    productName
      .replace(/[^A-Za-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'GB';

  const safeLabel = palette.glyph.replace(/[<>&"']/g, '');
  const safeInitials = initials.replace(/[<>&"']/g, '');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">`,
    `<rect width="240" height="240" rx="28" fill="#FFFDF7"/>`,
    `<rect x="18" y="18" width="204" height="204" rx="22" fill="${palette.bg}" stroke="#141414" stroke-opacity="0.12" stroke-width="3"/>`,
    `<path d="M84 82V68a36 36 0 0 1 72 0v14" fill="none" stroke="#141414" stroke-width="11" stroke-linecap="round"/>`,
    `<rect x="54" y="80" width="132" height="106" rx="20" fill="#141414"/>`,
    `<text x="120" y="138" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="44" fill="#FFD800">${safeInitials}</text>`,
    `<text x="120" y="206" text-anchor="middle" font-family="monospace" font-weight="700" font-size="14" letter-spacing="1.5" fill="#141414">${safeLabel}</text>`,
    `</svg>`,
  ].join('');

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Safely sanitizes an image URL for the self-contained Price Race HTML:
 * only `data:image/...` URIs are retained; any external URL is replaced by the
 * inline SVG fallback so zero external images ever appear.
 */
export function ensureSelfContainedImageDataUrl(
  candidateDataUrl: string | null | undefined,
  productName: string,
  category?: CategoryKey
): string {
  if (
    typeof candidateDataUrl === 'string' &&
    /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);/i.test(
      candidateDataUrl.trim()
    )
  ) {
    return candidateDataUrl.trim();
  }
  return makeFallbackProductSvgDataUrl(productName, category);
}

/**
 * Converts a loaded same-origin/CORS-safe HTMLImageElement to a compressed
 * inline data URL suitable for embedding directly inside `PRODUCT.img`.
 */
export function convertLoadedImageToDataUrl(
  img: HTMLImageElement | null | undefined,
  maxEdge = 320
): string | null {
  if (
    !img ||
    !img.complete ||
    img.naturalWidth <= 0 ||
    img.naturalHeight <= 0 ||
    typeof document === 'undefined'
  ) {
    return null;
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    try {
      const webp = offscreen.toDataURL('image/webp', 0.86);
      if (webp.startsWith('data:image/webp')) {
        return webp;
      }
    } catch {
      // Fall back to JPEG below
    }
    return offscreen.toDataURL('image/jpeg', 0.86);
  } catch {
    return null;
  }
}

export function buildPriceRaceConfigFromSpecial(
  item: ContentSpecialItem,
  embeddedImgDataUrl?: string | null
): PriceRaceProductConfig {
  const pickedStores = selectDisplayStoresForSlip(item.stores, 5);
  return {
    name: item.productName,
    size: item.sizeLabel || '',
    img: ensureSelfContainedImageDataUrl(
      embeddedImgDataUrl,
      item.productName,
      item.category
    ),
    shops: pickedStores.map((row) => [row.storeLabel, row.price]),
  };
}

export function makePriceRaceFilename(
  productName: string,
  format: ContentCanvasFormat
): string {
  const slug =
    productName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 38) || 'weekly-special';
  const dimTag = format === 'story' ? '1080x1920' : '1080x1080';
  return `grocery-buddy-${slug}-price-race-${dimTag}.html`;
}

function safeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildPriceRaceHtml(
  config: PriceRaceProductConfig,
  format: ContentCanvasFormat = 'story'
): string {
  const safeZone = PRICE_RACE_SAFE_ZONES[format];
  const isStory = format === 'story';
  const safeConfig: PriceRaceProductConfig = {
    name: String(config.name || 'Weekly Special').trim() || 'Weekly Special',
    size: String(config.size || '').trim(),
    img: ensureSelfContainedImageDataUrl(config.img, config.name || 'Weekly Special'),
    shops: (config.shops || [])
      .filter(
        (entry): entry is [string, number] =>
          Array.isArray(entry) &&
          typeof entry[0] === 'string' &&
          entry[0].trim().length > 0 &&
          Number.isFinite(Number(entry[1])) &&
          Number(entry[1]) > 0
      )
      .slice(0, 5)
      .map(([shop, price]) => [shop.trim(), round2(Number(price))]),
  };

  const productJson = safeJsonForHtmlScript(safeConfig);
  const titleEscaped = safeConfig.name
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en-ZA">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Price Race — ${titleEscaped} | Grocery Buddy ZA</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700;800&family=Outfit:wght@600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #141414;
      --surface: #1E1E1E;
      --surface-soft: #262626;
      --yellow: #FFD800;
      --red: #FF4D4D;
      --ink: #FFFFFF;
      --muted: #A1A1AA;
      --stage-w: ${safeZone.width}px;
      --stage-h: ${safeZone.height}px;
      --safe-top: ${safeZone.topPx}px;
      --safe-bottom: ${safeZone.bottomPx}px;
      --safe-side: ${safeZone.sidePx}px;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0B0B0B;
      color: var(--ink);
      font-family: 'Outfit', ui-sans-serif, system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }

    .viewer-shell {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 8px 10px 10px;
      background: radial-gradient(circle at 50% 35%, #201E12 0%, #0B0B0B 72%);
    }

    .stage-wrap {
      position: relative;
      overflow: hidden;
      border-radius: 18px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 216, 0, 0.16);
      flex-shrink: 0;
    }

    .stage {
      position: absolute;
      left: 0;
      top: 0;
      width: var(--stage-w);
      height: var(--stage-h);
      transform-origin: top left;
      background-color: var(--bg);
      overflow: hidden;
    }

    .ambient-glow {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 84% 52% at 50% 42%, rgba(255, 216, 0, 0.17) 0%, rgba(255, 216, 0, 0.06) 44%, rgba(20, 20, 20, 0) 76%),
        radial-gradient(ellipse 68% 34% at 50% 78%, rgba(255, 216, 0, 0.10) 0%, rgba(20, 20, 20, 0) 72%);
    }

    .ambient-grid {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0.06;
      background-image: radial-gradient(#FFD800 1.5px, transparent 1.5px);
      background-size: 36px 36px;
    }

    .confetti-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 25;
    }

    /* Safe-zone stage content strictly avoids top 230px & bottom 320px in 9:16 */
    .safe-zone {
      position: relative;
      z-index: 10;
      width: 100%;
      height: 100%;
      padding: var(--safe-top) var(--safe-side) var(--safe-bottom);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: ${isStory ? '26px' : '18px'};
    }

    /* PHASE 1 (0–0.8s): Logo + Question + Product Card */
    .intro-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: ${isStory ? '18px' : '12px'};
      opacity: 0;
      transform: translateY(22px);
      transition: opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1), transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .intro-header.visible {
      opacity: 1;
      transform: translateY(0);
    }

    .brand-lockup {
      display: inline-flex;
      align-items: center;
      gap: 14px;
    }

    .brand-badge {
      width: ${isStory ? '58px' : '48px'};
      height: ${isStory ? '58px' : '48px'};
      border-radius: 14px;
      background: var(--yellow);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 24px rgba(255, 216, 0, 0.28);
      flex-shrink: 0;
    }

    .brand-name {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: ${isStory ? '24px' : '20px'};
      font-weight: 800;
      letter-spacing: 0.12em;
      color: var(--yellow);
      text-transform: uppercase;
    }

    .question-heading {
      font-family: 'Outfit', ui-sans-serif, system-ui, sans-serif;
      font-size: ${isStory ? '56px' : '42px'};
      font-weight: 900;
      line-height: 1.04;
      letter-spacing: -0.025em;
      color: #FFFFFF;
      text-wrap: balance;
    }

    .product-hero {
      display: flex;
      align-items: center;
      gap: ${isStory ? '26px' : '20px'};
      background: rgba(30, 30, 30, 0.92);
      border: 2px solid rgba(255, 216, 0, 0.24);
      border-radius: 26px;
      padding: ${isStory ? '22px 26px' : '16px 22px'};
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.42);
      opacity: 0;
      transform: translateY(20px) scale(0.96);
      transition: opacity 0.38s cubic-bezier(0.16, 1, 0.3, 1), transform 0.38s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .product-hero.visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    .product-img-frame {
      width: ${isStory ? '148px' : '116px'};
      height: ${isStory ? '148px' : '116px'};
      border-radius: 20px;
      background: #FFFFFF;
      padding: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
    }

    .product-img-frame img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }

    .product-meta {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: ${isStory ? '12px' : '8px'};
    }

    .product-title {
      font-family: 'Outfit', ui-sans-serif, system-ui, sans-serif;
      font-size: ${isStory ? '36px' : '29px'};
      font-weight: 800;
      line-height: 1.14;
      color: #FFFFFF;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .product-size {
      display: inline-block;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: ${isStory ? '22px' : '18px'};
      font-weight: 700;
      color: #141414;
      background: var(--yellow);
      border-radius: 10px;
      padding: ${isStory ? '6px 14px' : '4px 12px'};
      letter-spacing: 0.03em;
    }

    /* PHASE 2 & 3: Price Race Lanes */
    .lanes-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--lane-gap, 16px);
      min-height: 0;
      opacity: 0;
      transform: translateY(14px);
      transition: opacity 0.3s ease, transform 0.3s ease;
    }

    .lanes-wrap.visible {
      opacity: 1;
      transform: translateY(0);
    }

    .lane {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--lane-inner-gap, 10px);
      height: var(--lane-h, 114px);
      padding: 0 26px;
      border-radius: 22px;
      background: rgba(32, 32, 32, 0.94);
      border: 2.5px solid rgba(255, 255, 255, 0.12);
      transition:
        background-color 0.25s ease,
        border-color 0.25s ease,
        box-shadow 0.25s ease,
        opacity 0.35s ease,
        transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .lane.is-winner {
      background: linear-gradient(135deg, rgba(255, 216, 0, 0.22) 0%, rgba(255, 216, 0, 0.08) 100%);
      border-color: var(--yellow);
      box-shadow: 0 0 38px rgba(255, 216, 0, 0.24), inset 0 0 0 1px rgba(255, 216, 0, 0.25);
      transform: scale(1.015);
      z-index: 2;
    }

    .lane.is-dimmed .lane-shop,
    .lane.is-dimmed .lane-price,
    .lane.is-dimmed .meter-track {
      opacity: 0.36;
    }

    .lane.is-dimmed {
      border-color: rgba(255, 255, 255, 0.06);
      background: rgba(24, 24, 24, 0.72);
    }

    .lane-main {
      display: flex;
      flex-direction: column;
      gap: var(--lane-inner-gap, 10px);
      transition: opacity 0.35s ease;
    }

    .lane-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .lane-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }

    .lane-shop {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: var(--shop-font, 28px);
      font-weight: 800;
      color: #F4F4F5;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .lane.is-winner .lane-shop {
      color: var(--yellow);
    }

    .cheapest-stamp {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: var(--stamp-font, 18px);
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #141414;
      background: var(--yellow);
      border: 2.5px solid #141414;
      box-shadow: 0 4px 14px rgba(255, 216, 0, 0.42);
      border-radius: 9px;
      padding: 4px 12px;
      text-transform: uppercase;
      opacity: 0;
      transform: scale(1.45) rotate(-5deg);
      transition: opacity 0.18s ease, transform 0.24s cubic-bezier(0.22, 1.3, 0.36, 1);
      flex-shrink: 0;
    }

    .lane.is-winner .cheapest-stamp.stamped {
      opacity: 1;
      transform: scale(1) rotate(-3deg);
    }

    .lane-right {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-shrink: 0;
    }

    .lane-price {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: var(--price-font, 34px);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      color: #FFFFFF;
    }

    .lane.is-winner .lane-price {
      color: var(--yellow);
    }

    .lane-shop,
    .lane-price,
    .meter-track {
      transition: opacity 0.35s ease;
    }

    .gap-pill {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: var(--gap-font, 22px);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      color: #FFFFFF;
      background: #DC2626;
      border: 2px solid #FF6B6B;
      box-shadow: 0 6px 18px rgba(220, 38, 38, 0.45);
      border-radius: 10px;
      padding: 4px 12px;
      opacity: 0;
      transform: scale(0.84);
      pointer-events: none;
      transition: opacity 0.24s ease, transform 0.28s cubic-bezier(0.22, 1.3, 0.36, 1);
      white-space: nowrap;
      flex-shrink: 0;
    }

    .gap-pill.visible {
      opacity: 1;
      transform: scale(1);
    }

    .meter-track {
      width: 100%;
      height: var(--meter-h, 16px);
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.10);
      overflow: hidden;
      position: relative;
    }

    .meter-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #52525B 0%, #D4D4D8 100%);
      transition: background 0.2s ease;
    }

    .lane.is-winner .meter-fill {
      background: linear-gradient(90deg, #F59E0B 0%, #FFD800 100%);
      box-shadow: 0 0 18px rgba(255, 216, 0, 0.55);
    }

    /* PHASE 3 (3–4s): Large Savings Slam */
    .savings-hero {
      min-height: ${isStory ? '176px' : '128px'};
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 8px;
      opacity: 0;
      transform: scale(1.26);
      transition: opacity 0.24s ease, transform 0.36s cubic-bezier(0.18, 1.38, 0.36, 1);
    }

    .savings-hero.visible {
      opacity: 1;
      transform: scale(1);
    }

    .savings-amount {
      font-family: 'Outfit', ui-sans-serif, system-ui, sans-serif;
      font-size: ${isStory ? '96px' : '68px'};
      font-weight: 900;
      line-height: 0.96;
      letter-spacing: -0.03em;
      color: var(--yellow);
      text-shadow: 0 10px 36px rgba(255, 216, 0, 0.34);
    }

    .savings-sub {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: ${isStory ? '26px' : '20px'};
      font-weight: 700;
      color: #F4F4F5;
      letter-spacing: 0.02em;
    }

    .savings-sub strong {
      color: var(--yellow);
    }

    /* PHASE 4 (4.2–5s): CTA Button */
    .cta-wrap {
      display: flex;
      justify-content: center;
      opacity: 0;
      transform: translateY(24px) scale(0.94);
      transition: opacity 0.32s ease, transform 0.36s cubic-bezier(0.18, 1.3, 0.36, 1);
    }

    .cta-wrap.visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    .cta-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      width: 100%;
      padding: ${isStory ? '24px 36px' : '18px 28px'};
      border-radius: 22px;
      background: var(--yellow);
      color: #141414;
      text-decoration: none;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: ${isStory ? '30px' : '24px'};
      font-weight: 800;
      letter-spacing: 0.01em;
      box-shadow: 0 16px 42px rgba(255, 216, 0, 0.35);
      overflow: hidden;
    }

    .cta-arrow {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 38px;
      height: 38px;
      border-radius: 999px;
      background: #141414;
      color: var(--yellow);
      font-family: 'Outfit', sans-serif;
      font-size: 22px;
      font-weight: 900;
    }

    /* External Player HUD (Progress bar + Replay button) */
    .player-hud {
      width: 100%;
      max-width: 560px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px 14px 10px;
      border-radius: 14px;
      background: rgba(24, 24, 27, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }

    .progress-track {
      width: 100%;
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      overflow: hidden;
    }

    .progress-fill {
      width: 0%;
      height: 100%;
      border-radius: 999px;
      background: var(--yellow);
      transform-origin: left center;
    }

    .hud-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .time-readout {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #D4D4D8;
    }

    .replay-btn {
      appearance: none;
      border: 1.5px solid var(--yellow);
      background: var(--yellow);
      color: #141414;
      font-family: 'Outfit', ui-sans-serif, system-ui, sans-serif;
      font-size: 13px;
      font-weight: 800;
      padding: 6px 14px;
      border-radius: 9px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: transform 0.12s ease, background-color 0.15s ease;
    }

    .replay-btn:hover {
      background: #FFE54D;
    }

    .replay-btn:active {
      transform: scale(0.97);
    }

    @media (prefers-reduced-motion: reduce) {
      .intro-header,
      .product-hero,
      .lanes-wrap,
      .lane,
      .cheapest-stamp,
      .gap-pill,
      .savings-hero,
      .cta-wrap {
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <div class="viewer-shell">
    <div class="stage-wrap" id="stageWrap">
      <div class="stage" id="stage" data-format="${format}">
        <div class="ambient-glow"></div>
        <div class="ambient-grid"></div>
        <canvas class="confetti-canvas" id="confettiCanvas" width="${safeZone.width}" height="${safeZone.height}"></canvas>

        <div class="safe-zone" id="safeZone">
          <div class="intro-header" id="introHeader">
            <div class="brand-lockup">
              <div class="brand-badge" aria-hidden="true">
                <svg viewBox="0 0 100 100" width="${isStory ? 38 : 32}" height="${isStory ? 38 : 32}">
                  <path d="M36 42V32a14 14 0 0 1 28 0v10" fill="none" stroke="#141414" stroke-width="8" stroke-linecap="round"/>
                  <rect x="20" y="40" width="60" height="44" rx="11" fill="#141414"/>
                  <path d="M39 62q11 10 22 0" fill="none" stroke="#FFD800" stroke-width="6.5" stroke-linecap="round"/>
                </svg>
              </div>
              <span class="brand-name">Grocery Buddy ZA</span>
            </div>
            <h1 class="question-heading" id="questionHeading">Who's cheapest this week?</h1>
          </div>

          <div class="product-hero" id="productHero">
            <div class="product-img-frame">
              <img id="productImg" alt="" />
            </div>
            <div class="product-meta">
              <h2 class="product-title" id="productName"></h2>
              <span class="product-size" id="productSize"></span>
            </div>
          </div>

          <div class="lanes-wrap" id="lanesWrap"></div>

          <div class="savings-hero" id="savingsHero">
            <div class="savings-amount" id="savingsAmount"></div>
            <div class="savings-sub" id="savingsSub"></div>
          </div>

          <div class="cta-wrap" id="ctaWrap">
            <a class="cta-btn" href="https://www.grocerybuddyza.co.za" target="_blank" rel="noopener noreferrer">
              <span>www.grocerybuddyza.co.za</span>
              <span class="cta-arrow" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
    </div>

    <div class="player-hud" id="playerHud">
      <div class="progress-track">
        <div class="progress-fill" id="progressFill"></div>
      </div>
      <div class="hud-row">
        <span class="time-readout" id="timeReadout">0.0s / 5.0s · Price Race</span>
        <button type="button" class="replay-btn" id="replayBtn" data-testid="price-race-replay-btn">
          <span>↻</span>
          <span>Replay</span>
        </button>
      </div>
    </div>
  </div>

  <script>
    // Single Product Config Object (edit only this block to swap product)
    const PRODUCT = ${productJson};

    (function () {
      const DURATION = 5.0;
      const INTRO_END = 0.8;
      const CLIMB_END = 3.0;
      const CTA_START = 4.2;
      const STAGE_W = ${safeZone.width};
      const STAGE_H = ${safeZone.height};
      const IS_STORY = ${isStory ? 'true' : 'false'};

      const round2 = (n) => Math.round(n * 100) / 100;
      const fmtRand = (n) => 'R' + round2(Math.max(0, n)).toFixed(2);
      const fmtHeroSave = (n) => {
        const r = round2(Math.max(0, n));
        return Math.abs(r - Math.round(r)) < 0.005 ? 'R' + Math.round(r) : 'R' + r.toFixed(2);
      };

      // Calculate everything dynamically from PRODUCT
      const rawShops = Array.isArray(PRODUCT.shops) ? PRODUCT.shops : [];
      const sorted = rawShops
        .filter((pair) => Array.isArray(pair) && pair[0] && Number(pair[1]) > 0)
        .slice(0, 5)
        .map(([shop, price]) => ({
          shop: String(shop).trim(),
          price: round2(Number(price)),
        }))
        .sort((a, b) => a.price - b.price || a.shop.localeCompare(b.shop));

      const minPrice = sorted.length ? sorted[0].price : 0;
      const maxPrice = sorted.length ? sorted[sorted.length - 1].price : 0;
      const saving = round2(Math.max(0, maxPrice - minPrice));
      const savingPct = maxPrice > 0 ? Math.round((saving / maxPrice) * 100) : 0;
      const isSingleShop = sorted.length === 1;
      const winnerCount = sorted.filter((s) => s.price === minPrice).length;
      const allSamePrice = !isSingleShop && saving <= 0.009;
      const climbSpan = CLIMB_END - INTRO_END;

      const lanesData = sorted.map((entry) => {
        const ratio = maxPrice > 0 ? entry.price / maxPrice : 1;
        const gap = round2(Math.max(0, entry.price - minPrice));
        return {
          shop: entry.shop,
          price: entry.price,
          isCheapest: entry.price === minPrice,
          isTie: entry.price === minPrice && !isSingleShop && winnerCount > 1,
          gap,
          targetPct: ratio * 100,
          stopTime: INTRO_END + ratio * climbSpan,
        };
      });

      // Populate product elements
      const imgEl = document.getElementById('productImg');
      imgEl.src = PRODUCT.img;
      imgEl.alt = PRODUCT.name || 'Product';
      document.getElementById('productName').textContent = PRODUCT.name || 'Weekly Special';
      const sizeEl = document.getElementById('productSize');
      if (PRODUCT.size) {
        sizeEl.textContent = PRODUCT.size;
        sizeEl.style.display = 'inline-block';
      } else {
        sizeEl.style.display = 'none';
      }

      document.getElementById('questionHeading').textContent = isSingleShop
        ? "This week's spotlight deal"
        : "Who's cheapest this week?";

      // Dynamic lane density so 2..5 shops always fit safely inside the stage
      const lanesWrap = document.getElementById('lanesWrap');
      const n = Math.max(1, lanesData.length);
      const laneH = IS_STORY
        ? (n <= 2 ? 168 : n === 3 ? 148 : n === 4 ? 126 : 108)
        : (n <= 2 ? 124 : n === 3 ? 108 : n === 4 ? 86 : 70);
      const laneGap = IS_STORY ? (n >= 5 ? 14 : 20) : (n >= 5 ? 10 : 14);
      const shopFont = IS_STORY ? (n >= 5 ? 25 : 29) : (n >= 5 ? 21 : 25);
      const priceFont = IS_STORY ? (n >= 5 ? 30 : 35) : (n >= 5 ? 25 : 30);
      const meterH = IS_STORY ? (n >= 5 ? 14 : 18) : (n >= 5 ? 11 : 14);

      lanesWrap.style.setProperty('--lane-h', laneH + 'px');
      lanesWrap.style.setProperty('--lane-gap', laneGap + 'px');
      lanesWrap.style.setProperty('--lane-inner-gap', (n >= 5 && !IS_STORY ? 6 : 10) + 'px');
      lanesWrap.style.setProperty('--shop-font', shopFont + 'px');
      lanesWrap.style.setProperty('--price-font', priceFont + 'px');
      lanesWrap.style.setProperty('--stamp-font', (n >= 5 && !IS_STORY ? 14 : 17) + 'px');
      lanesWrap.style.setProperty('--gap-font', (n >= 5 && !IS_STORY ? 19 : 23) + 'px');
      lanesWrap.style.setProperty('--meter-h', meterH + 'px');

      const laneNodes = lanesData.map((lane) => {
        const el = document.createElement('div');
        el.className = 'lane';

        const main = document.createElement('div');
        main.className = 'lane-main';

        const top = document.createElement('div');
        top.className = 'lane-top';

        const left = document.createElement('div');
        left.className = 'lane-left';

        const shopEl = document.createElement('span');
        shopEl.className = 'lane-shop';
        shopEl.textContent = lane.shop;
        left.appendChild(shopEl);

        if (lane.isCheapest) {
          const stamp = document.createElement('span');
          stamp.className = 'cheapest-stamp';
          stamp.textContent = isSingleShop ? 'SPECIAL' : lane.isTie ? 'TIED CHEAPEST' : 'CHEAPEST';
          left.appendChild(stamp);
        }

        const right = document.createElement('div');
        right.className = 'lane-right';

        let gapEl = null;
        if (!lane.isCheapest && lane.gap > 0) {
          gapEl = document.createElement('span');
          gapEl.className = 'gap-pill';
          gapEl.textContent = '+' + fmtRand(lane.gap);
          right.appendChild(gapEl);
        }

        const priceEl = document.createElement('span');
        priceEl.className = 'lane-price';
        priceEl.textContent = fmtRand(0);
        right.appendChild(priceEl);

        top.appendChild(left);
        top.appendChild(right);

        const track = document.createElement('div');
        track.className = 'meter-track';
        const fill = document.createElement('div');
        fill.className = 'meter-fill';
        track.appendChild(fill);

        main.appendChild(top);
        main.appendChild(track);
        el.appendChild(main);

        lanesWrap.appendChild(el);
        return {
          data: lane,
          el,
          priceEl,
          fill,
          stamp: el.querySelector('.cheapest-stamp'),
          gapEl,
        };
      });

      const savingsAmountEl = document.getElementById('savingsAmount');
      const savingsSubEl = document.getElementById('savingsSub');
      if (isSingleShop && sorted[0]) {
        savingsAmountEl.textContent = fmtRand(sorted[0].price);
        savingsSubEl.innerHTML = 'This week at <strong>' + sorted[0].shop.replace(/</g, '&lt;') + '</strong>';
      } else if (allSamePrice) {
        savingsAmountEl.textContent = fmtRand(minPrice);
        savingsSubEl.innerHTML = 'Same price across all <strong>' + sorted.length + '</strong> shops';
      } else {
        savingsAmountEl.textContent = 'SAVE ' + fmtHeroSave(saving);
        savingsSubEl.innerHTML = '<strong>' + savingPct + '% less</strong> than the dearest';
      }

      // Scale stage to always fit screen
      const stageWrap = document.getElementById('stageWrap');
      const stage = document.getElementById('stage');
      function fitStage() {
        const hudEl = document.getElementById('playerHud');
        const hudH = hudEl ? hudEl.offsetHeight : 64;
        const availW = Math.max(200, window.innerWidth - 20);
        const availH = Math.max(200, window.innerHeight - hudH - 28);
        const scale = Math.min(availW / STAGE_W, availH / STAGE_H);
        stageWrap.style.width = Math.round(STAGE_W * scale) + 'px';
        stageWrap.style.height = Math.round(STAGE_H * scale) + 'px';
        stage.style.transform = 'scale(' + scale + ')';
      }
      fitStage();
      window.addEventListener('resize', fitStage);

      // Lightweight celebratory confetti (starts at t >= 3.0s)
      const confettiCanvas = document.getElementById('confettiCanvas');
      const cctx = confettiCanvas.getContext('2d');
      const CONFETTI_COLORS = ['#FFD800', '#FFFFFF', '#FF4D4D', '#22C55E', '#FFE966'];
      let particles = [];
      let confettiFired = false;

      function spawnConfetti() {
        particles = [];
        const originY = IS_STORY ? STAGE_H * 0.66 : STAGE_H * 0.68;
        for (let i = 0; i < 68; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
          const speed = 420 + Math.random() * 680;
          particles.push({
            x: STAGE_W * 0.5 + (Math.random() - 0.5) * 140,
            y: originY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            w: 10 + Math.random() * 12,
            h: 6 + Math.random() * 8,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 10,
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            alpha: 1,
          });
        }
      }

      function renderConfetti(dt) {
        if (!cctx) return;
        cctx.clearRect(0, 0, STAGE_W, STAGE_H);
        if (particles.length === 0) return;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.vy += 1280 * dt;
          p.vx *= 0.992;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          p.alpha = Math.max(0, p.alpha - dt * 0.42);
          if (p.alpha <= 0) continue;
          cctx.save();
          cctx.globalAlpha = p.alpha;
          cctx.translate(p.x, p.y);
          cctx.rotate(p.rot);
          cctx.fillStyle = p.color;
          cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          cctx.restore();
        }
      }

      const introHeader = document.getElementById('introHeader');
      const productHero = document.getElementById('productHero');
      const savingsHero = document.getElementById('savingsHero');
      const ctaWrap = document.getElementById('ctaWrap');
      const progressFill = document.getElementById('progressFill');
      const timeReadout = document.getElementById('timeReadout');

      const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let startTs = null;
      let lastFrameTs = null;
      let rafId = null;

      function applyTimeline(t) {
        // 0–0.8s: Logo, question, product hero, race tracks appear
        introHeader.classList.toggle('visible', t >= 0.02);
        productHero.classList.toggle('visible', t >= 0.14);
        lanesWrap.classList.toggle('visible', t >= 0.38);

        // 0.8–3.0s: All meters climb at the exact same speed so cheapest stops first
        const elapsedClimb = Math.max(0, t - INTRO_END);
        const uniformPrice = maxPrice > 0 ? Math.min(maxPrice, (elapsedClimb / climbSpan) * maxPrice) : 0;

        for (let i = 0; i < laneNodes.length; i++) {
          const node = laneNodes[i];
          const lane = node.data;
          const shownPrice = t < INTRO_END ? 0 : Math.min(lane.price, uniformPrice);
          const pct = maxPrice > 0 ? (shownPrice / maxPrice) * 100 : 100;
          node.fill.style.width = pct.toFixed(2) + '%';
          node.priceEl.textContent = fmtRand(shownPrice);

          const finished = t >= lane.stopTime;
          if (lane.isCheapest && finished) {
            node.el.classList.add('is-winner');
            if (node.stamp) node.stamp.classList.add('stamped');
          } else {
            node.el.classList.remove('is-winner');
            if (node.stamp) node.stamp.classList.remove('stamped');
          }

          // 3.0–4.0s: Other lanes dim and reveal red +R gap
          const revealPhase = t >= CLIMB_END;
          if (revealPhase && !lane.isCheapest && !isSingleShop && !allSamePrice) {
            node.el.classList.add('is-dimmed');
            if (node.gapEl) node.gapEl.classList.add('visible');
          } else {
            node.el.classList.remove('is-dimmed');
            if (node.gapEl) node.gapEl.classList.remove('visible');
          }
        }

        // 3.0–4.0s: Savings slam + confetti
        if (t >= CLIMB_END) {
          savingsHero.classList.add('visible');
          if (!confettiFired && !reducedMotion && !isSingleShop && !allSamePrice) {
            confettiFired = true;
            spawnConfetti();
          }
        } else {
          savingsHero.classList.remove('visible');
        }

        // 4.2–5.0s: CTA appears
        ctaWrap.classList.toggle('visible', t >= CTA_START);

        const clamped = Math.min(DURATION, Math.max(0, t));
        progressFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
        timeReadout.textContent = clamped.toFixed(1) + 's / ' + DURATION.toFixed(1) + 's · Price Race';
      }

      function tick(ts) {
        if (startTs === null) {
          startTs = ts;
          lastFrameTs = ts;
        }
        const elapsed = (ts - startTs) / 1000;
        const dt = Math.min(0.05, Math.max(0.001, (ts - (lastFrameTs || ts)) / 1000));
        lastFrameTs = ts;

        applyTimeline(elapsed);
        renderConfetti(dt);

        if (elapsed < DURATION + 0.1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          applyTimeline(DURATION);
          if (cctx) cctx.clearRect(0, 0, STAGE_W, STAGE_H);
          rafId = null;
        }
      }

      function startReplay() {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        confettiFired = false;
        particles = [];
        if (cctx) cctx.clearRect(0, 0, STAGE_W, STAGE_H);
        startTs = null;
        lastFrameTs = null;

        if (reducedMotion) {
          applyTimeline(DURATION);
          return;
        }
        applyTimeline(0);
        rafId = window.requestAnimationFrame(tick);
      }

      document.getElementById('replayBtn').addEventListener('click', startReplay);
      window.__PRICE_RACE_API__ = {
        seek: (sec) => {
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
          confettiFired = sec >= CLIMB_END;
          applyTimeline(sec);
        },
        replay: startReplay,
        product: PRODUCT,
      };

      startReplay();
    })();
  </script>
</body>
</html>`;
}
