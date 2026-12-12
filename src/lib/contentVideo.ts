import {formatZar} from './format';
import {
  CONTENT_WEBSITE_URL,
  selectDisplayStoresForSlip,
  wrapCanvasTextLines,
  type ContentSpecialItem,
} from './contentPost';

export type ContentVideoFormat = 'price-race' | 'braai-till-check';

export interface ContentVideoSpec {
  format: ContentVideoFormat;
  title: string;
  subtitle: string;
  width: number;
  height: number;
  durationSec: number;
  fps: number;
}

export const CONTENT_VIDEO_SPECS: Record<ContentVideoFormat, ContentVideoSpec> = {
  'price-race': {
    format: 'price-race',
    title: 'Price Race',
    subtitle: '1080×1920 · TikTok / Reels',
    width: 1080,
    height: 1920,
    durationSec: 5.0,
    fps: 30,
  },
  'braai-till-check': {
    format: 'braai-till-check',
    title: 'Weekend Braai Till Check',
    subtitle: '1080×1080 · FB / IG',
    width: 1080,
    height: 1080,
    durationSec: 5.0,
    fps: 30,
  },
};

export interface VideoLaneRow {
  storeLabel: string;
  price: number;
  formattedPrice: string;
  isCheapest: boolean;
  isTie: boolean;
  gapRand: number;
  formattedGap: string;
  targetRatio: number;
  stopTimeSec: number;
}

export interface VideoComparisonData {
  productName: string;
  sizeLabel: string;
  validUntilLabel: string;
  isBraai: boolean;
  isAlcohol: boolean;
  lanes: VideoLaneRow[];
  minPrice: number;
  maxPrice: number;
  savingRand: number;
  savingPct: number;
  savingHeroLabel: string;
  allSamePrice: boolean;
  isSingleShop: boolean;
  cheapestStoreLabel: string;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function progressBetween(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

function easeOutCubic(u: number): number {
  const x = clamp01(u);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(u: number, overshoot = 1.70158): number {
  const x = clamp01(u) - 1;
  return 1 + (overshoot + 1) * Math.pow(x, 3) + overshoot * Math.pow(x, 2);
}

export function formatVideoRand(value: number): string {
  return `R${round2(Math.max(0, value)).toFixed(2)}`;
}

export function buildVideoComparisonData(
  item: ContentSpecialItem,
  maxStores: number
): VideoComparisonData {
  const picked = selectDisplayStoresForSlip(item.stores, Math.max(1, maxStores));
  const sorted = [...picked].sort(
    (a, b) => a.price - b.price || a.storeLabel.localeCompare(b.storeLabel)
  );

  const minPrice = sorted.length > 0 ? round2(sorted[0].price) : 0;
  const maxPrice = sorted.length > 0 ? round2(sorted[sorted.length - 1].price) : 0;
  const savingRand = round2(Math.max(0, maxPrice - minPrice));
  const savingPct = maxPrice > 0 ? Math.round((savingRand / maxPrice) * 100) : 0;
  const winnerCount = sorted.filter((s) => round2(s.price) === minPrice).length;
  const isSingleShop = sorted.length <= 1;
  const allSamePrice = !isSingleShop && savingRand <= 0.009;
  const climbSpan = 2.2; // 0.8s -> 3.0s

  const lanes: VideoLaneRow[] = sorted.map((row) => {
    const p = round2(row.price);
    const isCheapest = p === minPrice;
    const gapRand = round2(Math.max(0, p - minPrice));
    const targetRatio = maxPrice > 0 ? clamp01(p / maxPrice) : 1;
    return {
      storeLabel: row.storeLabel,
      price: p,
      formattedPrice: formatVideoRand(p),
      isCheapest,
      isTie: isCheapest && !isSingleShop && winnerCount > 1,
      gapRand,
      formattedGap: gapRand > 0 ? `+${formatVideoRand(gapRand)}` : '',
      targetRatio,
      stopTimeSec: round2(0.8 + targetRatio * climbSpan),
    };
  });

  const savingHeroLabel =
    savingRand > 0
      ? Number.isInteger(savingRand)
        ? `R${savingRand}`
        : `R${savingRand.toFixed(2)}`
      : formatVideoRand(minPrice);

  return {
    productName: item.productName,
    sizeLabel: item.sizeLabel || '',
    validUntilLabel: item.validUntilLabel || "This week's specials",
    isBraai: item.isBraai,
    isAlcohol: item.isAlcohol,
    lanes,
    minPrice,
    maxPrice,
    savingRand,
    savingPct,
    savingHeroLabel,
    allSamePrice,
    isSingleShop,
    cheapestStoreLabel: sorted[0]?.storeLabel || 'Special',
  };
}

export const PRICE_RACE_LAYOUT = {
  safeTop: 230,
  safeBottom: 320,
  sidePad: 60,
  imageBox: {
    x: 60,
    y: 300,
    width: 340,
    height: 357,
    radius: 28,
    ringWidth: 7,
  },
  textCol: {
    x: 436,
    maxWidth: 584,
    nameY: 318,
    nameFontSize: 58,
    sizeChipY: 462,
    questionY: 546,
    questionFontSize: 34,
  },
  lanesStartY: 700,
} as const;

export function computePriceRaceFrameState(
  data: VideoComparisonData,
  tSec: number
): {
  introAlpha: number;
  questionAlpha: number;
  productAlpha: number;
  productImagePop: {
    alpha: number;
    scale: number;
    rotationRad: number;
  };
  lanesAlpha: number;
  uniformPrice: number;
  savingVisible: boolean;
  savingScale: number;
  savingAlpha: number;
  ctaVisible: boolean;
  ctaSlideY: number;
  ctaAlpha: number;
  confettiAgeSec: number;
  lanes: Array<{
    lane: VideoLaneRow;
    shownPrice: number;
    fillRatio: number;
    stopped: boolean;
    turnedWinner: boolean;
    stampScale: number;
    stampAlpha: number;
    dimmed: boolean;
    gapAlpha: number;
    gapScale: number;
  }>;
} {
  const t = Math.max(0, Math.min(5.0, tSec));
  const introAlpha = easeOutCubic(progressBetween(t, 0.0, 0.32));
  const questionAlpha = easeOutCubic(progressBetween(t, 0.14, 0.5));
  const productAlpha = easeOutCubic(progressBetween(t, 0.12, 0.58));

  // Image box pops in at 0.1s over 0.6s (0.1s -> 0.7s): scale 0.5 -> 1, slight rotation, easeOutBack
  const popU = progressBetween(t, 0.1, 0.7);
  const popBack = popU > 0 ? easeOutBack(popU, 1.70158) : 0;
  const productImagePop = {
    alpha: popU <= 0 ? 0 : easeOutCubic(progressBetween(t, 0.1, 0.28)),
    scale: popU <= 0 ? 0.5 : 0.5 + 0.5 * popBack,
    rotationRad: popU <= 0 || popU >= 1 ? 0 : (1 - popBack) * -0.09,
  };

  const lanesAlpha = easeOutCubic(progressBetween(t, 0.42, 0.78));

  const climbProgress = clamp01((t - 0.8) / 2.2);
  const uniformPrice = data.maxPrice * climbProgress;

  const lanes = data.lanes.map((lane) => {
    const shownPrice =
      t < 0.8 ? 0 : Math.min(lane.price, round2(uniformPrice));
    const fillRatio =
      data.maxPrice > 0 ? clamp01(shownPrice / data.maxPrice) : 0;
    const stopped = t >= lane.stopTimeSec;
    const turnedWinner = lane.isCheapest && stopped;
    const stampU = turnedWinner
      ? progressBetween(t, lane.stopTimeSec, lane.stopTimeSec + 0.22)
      : 0;
    const stampScale = turnedWinner ? 1.48 - 0.48 * easeOutBack(stampU, 1.3) : 1.5;
    const stampAlpha = turnedWinner ? easeOutCubic(stampU) : 0;

    const revealPhase = t >= 3.0;
    const dimmed = revealPhase && !lane.isCheapest && !data.isSingleShop && !data.allSamePrice;
    const gapU = dimmed ? progressBetween(t, 3.0, 3.3) : 0;

    return {
      lane,
      shownPrice,
      fillRatio,
      stopped,
      turnedWinner,
      stampScale,
      stampAlpha,
      dimmed,
      gapAlpha: easeOutCubic(gapU),
      gapScale: dimmed ? 0.82 + 0.18 * easeOutBack(gapU, 1.4) : 0.82,
    };
  });

  const savingVisible = t >= 3.0;
  const savingU = progressBetween(t, 3.0, 3.42);
  const savingScale = savingVisible ? 1.32 - 0.32 * easeOutBack(savingU, 1.45) : 1.32;
  const savingAlpha = savingVisible ? easeOutCubic(progressBetween(t, 3.0, 3.22)) : 0;

  const ctaVisible = t >= 4.2;
  const ctaU = progressBetween(t, 4.2, 4.68);
  const ctaEase = easeOutCubic(ctaU);

  return {
    introAlpha,
    questionAlpha,
    productAlpha,
    productImagePop,
    lanesAlpha,
    uniformPrice,
    savingVisible,
    savingScale,
    savingAlpha,
    ctaVisible,
    ctaSlideY: ctaVisible ? (1 - ctaEase) * 56 : 56,
    ctaAlpha: ctaVisible ? ctaEase : 0,
    confettiAgeSec: t >= 3.02 && !data.isSingleShop && !data.allSamePrice ? t - 3.02 : -1,
    lanes,
  };
}

export function computeBraaiTillCheckFrameState(
  data: VideoComparisonData,
  tSec: number
): {
  logoSlideX: number;
  logoAlpha: number;
  titleWords: Array<{text: string; scale: number; alpha: number}>;
  slipSlideY: number;
  slipAlpha: number;
  photoScale: number;
  photoAlpha: number;
  productMetaAlpha: number;
  productMetaSlideY: number;
  rows: Array<{
    lane: VideoLaneRow;
    slideX: number;
    alpha: number;
    isWinnerYellow: boolean;
    dimmed: boolean;
    stampScale: number;
    stampAlpha: number;
  }>;
  shakeX: number;
  shakeY: number;
  confettiAgeSec: number;
  totalLineAlpha: number;
  countdownPrice: number;
  totalPulseScale: number;
  footerSlideY: number;
  footerAlpha: number;
} {
  const t = Math.max(0, Math.min(5.0, tSec));

  // 0–1s: GB logo slides in, title words pop in one by one, slip rises from bottom
  const logoU = easeOutCubic(progressBetween(t, 0.0, 0.42));
  const rawWords = data.isBraai
    ? ['WEEKEND', 'BRAAI', 'TILL', 'CHECK']
    : ['WEEKEND', 'TILL', 'PRICE', 'CHECK'];
  const titleWords = rawWords.map((text, idx) => {
    const start = 0.14 + idx * 0.14;
    const u = progressBetween(t, start, start + 0.24);
    return {
      text,
      alpha: easeOutCubic(u),
      scale: u <= 0 ? 0.65 : 0.65 + 0.35 * easeOutBack(u, 1.5),
    };
  });

  const slipU = easeOutCubic(progressBetween(t, 0.24, 0.96));
  const slipSlideY = (1 - slipU) * 760;
  const slipAlpha = easeOutCubic(progressBetween(t, 0.22, 0.55));

  // 1.3–2s: product image pops into slip, then name and size chip
  const photoU = progressBetween(t, 1.3, 1.66);
  const photoAlpha = easeOutCubic(photoU);
  const photoScale = photoU <= 0 ? 0.6 : 0.6 + 0.4 * easeOutBack(photoU, 1.5);

  const metaU = easeOutCubic(progressBetween(t, 1.56, 1.98));
  const productMetaAlpha = metaU;
  const productMetaSlideY = (1 - metaU) * 18;

  // 2–3s: price rows slide in from most expensive up to cheapest (cheapest row sits on top)
  const totalRows = Math.max(1, data.lanes.length);
  const rows = data.lanes.map((lane, idx) => {
    // Reverse arrival order: bottom row (idx = totalRows - 1, most expensive) enters at 2.0s,
    // top row (idx = 0, cheapest) enters last around 2.68s and finishes before 3.0s
    const reverseOrder = totalRows - 1 - idx;
    const step = totalRows > 1 ? 0.66 / (totalRows - 1) : 0;
    const start = 2.0 + reverseOrder * step;
    const rowU = easeOutCubic(progressBetween(t, start, start + 0.3));
    const stamped = t >= 3.0;
    const isWinnerYellow = stamped && lane.isCheapest;
    const dimmed = stamped && !lane.isCheapest && !data.isSingleShop && !data.allSamePrice;
    const stampU = isWinnerYellow ? progressBetween(t, 3.02, 3.26) : 0;

    return {
      lane,
      slideX: (1 - rowU) * 86,
      alpha: rowU,
      isWinnerYellow,
      dimmed,
      stampScale: isWinnerYellow ? 1.55 - 0.55 * easeOutBack(stampU, 1.35) : 1.55,
      stampAlpha: isWinnerYellow ? easeOutCubic(stampU) : 0,
    };
  });

  // 3–3.7s: short screen shake + confetti on stamp slam
  let shakeX = 0;
  let shakeY = 0;
  if (t >= 3.02 && t <= 3.3) {
    const u = clamp01((t - 3.02) / 0.28);
    const amp = 9 * (1 - u);
    shakeX = Math.sin(u * 46) * amp;
    shakeY = Math.cos(u * 38) * (amp * 0.75);
  }

  // 3.7–5s: CHEAPEST AT [SHOP] counts down from highest to lowest and pulses; footer bar slides up
  const totalLineAlpha = easeOutCubic(progressBetween(t, 3.68, 3.92));
  const countU = easeOutCubic(progressBetween(t, 3.7, 4.35));
  const countdownPrice = round2(
    data.maxPrice - countU * Math.max(0, data.maxPrice - data.minPrice)
  );
  let totalPulseScale = 1;
  if (t >= 4.38) {
    const pulseU = clamp01((t - 4.38) / 0.52);
    totalPulseScale = 1 + Math.sin(pulseU * Math.PI * 2) * 0.08 * (1 - pulseU * 0.35);
  }

  const footerU = easeOutCubic(progressBetween(t, 3.7, 4.24));

  return {
    logoSlideX: (1 - logoU) * -90,
    logoAlpha: logoU,
    titleWords,
    slipSlideY,
    slipAlpha,
    photoScale,
    photoAlpha,
    productMetaAlpha,
    productMetaSlideY,
    rows,
    shakeX,
    shakeY,
    confettiAgeSec: t >= 3.02 ? t - 3.02 : -1,
    totalLineAlpha,
    countdownPrice,
    totalPulseScale,
    footerSlideY: (1 - footerU) * 140,
    footerAlpha: footerU,
  };
}

export function makeVideoDownloadFilename(
  productName: string,
  format: ContentVideoFormat
): string {
  const slug =
    productName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 38) || 'weekly-special';
  if (format === 'price-race') {
    return `grocery-buddy-${slug}-price-race-1080x1920.mp4`;
  }
  return `grocery-buddy-${slug}-braai-till-check-1080x1080.mp4`;
}

// ============================================================================
// Canvas 2D Drawing Primitives (100% deterministic at any timestamp tSec)
// ============================================================================

const DISPLAY_FONT =
  '"Outfit", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

interface ConfettiSeed {
  vx: number;
  vy: number;
  dx0: number;
  w: number;
  h: number;
  rot0: number;
  vrot: number;
  color: string;
}

const CONFETTI_SEEDS: ConfettiSeed[] = Array.from({length: 64}, (_, i) => {
  // Deterministic pseudo-random spread via golden-ratio hashing
  const h1 = ((Math.sin(i * 12.9898 + 1.23) * 43758.5453) % 1 + 1) % 1;
  const h2 = ((Math.sin(i * 78.233 + 4.56) * 43758.5453) % 1 + 1) % 1;
  const h3 = ((Math.sin(i * 39.425 + 7.89) * 43758.5453) % 1 + 1) % 1;
  const angle = -Math.PI / 2 + (h1 - 0.5) * 2.25;
  const speed = 440 + h2 * 760;
  const colors = ['#FFD800', '#FFFFFF', '#ef4444', '#22c55e', '#FFE566'];
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    dx0: (h3 - 0.5) * 180,
    w: 11 + h1 * 11,
    h: 6 + h2 * 7,
    rot0: h3 * Math.PI * 2,
    vrot: (h1 - 0.5) * 11,
    color: colors[i % colors.length],
  };
});

function drawDeterministicConfetti(
  ctx: CanvasRenderingContext2D,
  ageSec: number,
  originX: number,
  originY: number,
  colorsOverride?: string[]
): void {
  if (ageSec < 0 || ageSec > 1.85) return;
  const gravity = 1340;
  const drag = 0.35;
  const fade = clamp01(1 - Math.max(0, ageSec - 0.9) / 0.85);
  if (fade <= 0.01) return;

  for (let i = 0; i < CONFETTI_SEEDS.length; i += 1) {
    const p = CONFETTI_SEEDS[i];
    const x = originX + p.dx0 + p.vx * ageSec * (1 - drag * Math.min(1, ageSec * 0.5));
    const y = originY + p.vy * ageSec + 0.5 * gravity * ageSec * ageSec;
    const rot = p.rot0 + p.vrot * ageSec;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = colorsOverride
      ? colorsOverride[i % colorsOverride.length]
      : p.color;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
}

function drawRoundedRect(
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

function drawTornSlipPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothH: number,
  teethCount: number
): void {
  const step = w / teethCount;
  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  for (let i = 0; i < teethCount; i += 1) {
    ctx.lineTo(x + i * step + step / 2, y);
    ctx.lineTo(x + (i + 1) * step, y + toothH);
  }
  ctx.lineTo(x + w, y + h - toothH);
  for (let i = teethCount - 1; i >= 0; i -= 1) {
    ctx.lineTo(x + i * step + step / 2, y + h);
    ctx.lineTo(x + i * step, y + h - toothH);
  }
  ctx.closePath();
}

function drawGbLogoMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  bgColor: string,
  fgColor: string,
  accentColor: string
): void {
  ctx.save();
  ctx.fillStyle = bgColor;
  drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.24));
  ctx.fill();

  const s = size / 100;
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(50, 40, 14, Math.PI, 0, false);
  ctx.stroke();

  ctx.fillStyle = fgColor;
  drawRoundedRect(ctx, 22, 40, 56, 42, 10);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(39, 60);
  ctx.quadraticCurveTo(50, 70, 61, 60);
  ctx.stroke();
  ctx.restore();
}

const crispCoverImageCache = new WeakMap<
  HTMLImageElement,
  Map<string, HTMLCanvasElement>
>();

/**
 * Scales a product image using object-fit: cover with progressive high-quality smoothing
 * and a light sharpening pass when upscaling smaller source photos so they stay crisp.
 */
function getCrispCoverProductCanvas(
  productImage: HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${targetW}x${targetH}`;
  let bySize = crispCoverImageCache.get(productImage);
  if (bySize?.has(key)) {
    return bySize.get(key) || null;
  }

  const nw = productImage.naturalWidth;
  const nh = productImage.naturalHeight;
  if (nw <= 0 || nh <= 0) return null;

  // Render at 1x exact target box with high-quality progressive upscaling if smaller
  const ratio = Math.max(targetW / nw, targetH / nh);
  let source: CanvasImageSource = productImage;
  let sw = nw;
  let sh = nh;

  // Multi-step progressive upscale when source is significantly smaller than target
  if (ratio > 1.45) {
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = Math.round(nw * Math.min(ratio, 2));
    stepCanvas.height = Math.round(nh * Math.min(ratio, 2));
    const sCtx = stepCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, stepCanvas.width, stepCanvas.height);
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(productImage, 0, 0, stepCanvas.width, stepCanvas.height);
      source = stepCanvas;
      sw = stepCanvas.width;
      sh = stepCanvas.height;
    }
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const oCtx = out.getContext('2d');
  if (!oCtx) return null;

  oCtx.fillStyle = '#FFFFFF';
  oCtx.fillRect(0, 0, targetW, targetH);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';

  const coverRatio = Math.max(targetW / sw, targetH / sh);
  const dw = sw * coverRatio;
  const dh = sh * coverRatio;
  const dx = (targetW - dw) / 2;
  const dy = (targetH - dh) / 2;
  oCtx.drawImage(source, dx, dy, dw, dh);

  // Subtle unsharp-mask kernel when upscaling so smaller retailer photos stay crisp
  const sharpenWeight = ratio > 1.2 ? 0.2 : 0.1;
  try {
    const imgData = oCtx.getImageData(0, 0, targetW, targetH);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    const center = 1 + 4 * sharpenWeight;
    for (let y = 1; y < targetH - 1; y += 1) {
      const rowOffset = y * targetW;
      for (let x = 1; x < targetW - 1; x += 1) {
        const idx = (rowOffset + x) * 4;
        const up = idx - targetW * 4;
        const down = idx + targetW * 4;
        const left = idx - 4;
        const right = idx + 4;
        for (let c = 0; c < 3; c += 1) {
          const val =
            src[idx + c] * center -
            (src[up + c] + src[down + c] + src[left + c] + src[right + c]) * sharpenWeight;
          dst[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
        }
      }
    }
    oCtx.putImageData(imgData, 0, 0);
  } catch {
    // Graceful fallback if canvas pixel read is ever blocked
  }

  if (!bySize) {
    bySize = new Map();
    crispCoverImageCache.set(productImage, bySize);
  }
  bySize.set(key, out);
  return out;
}

function drawHeroPriceRaceProductBox(
  ctx: CanvasRenderingContext2D,
  productImage: HTMLImageElement | null | undefined,
  productName: string,
  pop: {alpha: number; scale: number; rotationRad: number}
): void {
  if (pop.alpha <= 0.01) return;
  const {x, y, width, height, radius, ringWidth} = PRICE_RACE_LAYOUT.imageBox;
  const cx = x + width / 2;
  const cy = y + height / 2;

  ctx.save();
  ctx.globalAlpha = pop.alpha;
  ctx.translate(cx, cy);
  ctx.rotate(pop.rotationRad);
  ctx.scale(pop.scale, pop.scale);
  ctx.translate(-cx, -cy);

  // Soft dark drop shadow behind white rounded card
  ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Inner image clipped strictly to rounded box using object-fit: cover + crisp upscaling
  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.clip();

  const hasImg =
    productImage &&
    productImage.complete &&
    productImage.naturalWidth > 0 &&
    productImage.naturalHeight > 0;

  if (hasImg && productImage) {
    const crispCanvas = getCrispCoverProductCanvas(productImage, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (crispCanvas) {
      ctx.drawImage(crispCanvas, x, y, width, height);
    } else {
      const ratio = Math.max(
        width / productImage.naturalWidth,
        height / productImage.naturalHeight
      );
      const dw = productImage.naturalWidth * ratio;
      const dh = productImage.naturalHeight * ratio;
      ctx.drawImage(
        productImage,
        x + (width - dw) / 2,
        y + (height - dh) / 2,
        dw,
        dh
      );
    }
  } else {
    drawGbLogoMark(
      ctx,
      x + (width - 190) / 2,
      y + (height - 190) / 2,
      190,
      '#141414',
      '#FFD800',
      '#141414'
    );
    void productName;
  }
  ctx.restore();

  // 7px yellow (#FFD800) ring around the rounded card
  ctx.strokeStyle = '#FFD800';
  ctx.lineWidth = ringWidth;
  drawRoundedRect(
    ctx,
    x - ringWidth / 2,
    y - ringWidth / 2,
    width + ringWidth,
    height + ringWidth,
    radius + ringWidth / 2
  );
  ctx.stroke();

  ctx.restore();
}

function drawFramedProductImageOrFallback(
  ctx: CanvasRenderingContext2D,
  productImage: HTMLImageElement | null | undefined,
  productName: string,
  x: number,
  y: number,
  boxSize: number,
  radius: number,
  borderColor: string,
  scale = 1,
  alpha = 1
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + boxSize / 2, y + boxSize / 2);
  ctx.scale(scale, scale);
  ctx.translate(-(x + boxSize / 2), -(y + boxSize / 2));

  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, boxSize, boxSize, radius);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, x, y, boxSize, boxSize, radius);
  ctx.stroke();

  const hasImg =
    productImage &&
    productImage.complete &&
    productImage.naturalWidth > 0 &&
    productImage.naturalHeight > 0;

  if (hasImg && productImage) {
    const pad = Math.round(boxSize * 0.09);
    const avail = boxSize - pad * 2;
    const ratio = Math.min(
      avail / productImage.naturalWidth,
      avail / productImage.naturalHeight
    );
    const dw = productImage.naturalWidth * ratio;
    const dh = productImage.naturalHeight * ratio;
    const dx = x + (boxSize - dw) / 2;
    const dy = y + (boxSize - dh) / 2;

    drawRoundedRect(ctx, x + 2, y + 2, boxSize - 4, boxSize - 4, Math.max(4, radius - 2));
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(productImage, dx, dy, dw, dh);
  } else {
    // Crisp dark bag initials emblem fallback
    drawGbLogoMark(
      ctx,
      x + boxSize * 0.2,
      y + boxSize * 0.2,
      boxSize * 0.6,
      '#141414',
      '#FFD800',
      '#141414'
    );
    void productName;
  }

  ctx.restore();
}

function drawRedCheapestStamp(
  ctx: CanvasRenderingContext2D,
  label: string,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  bgColor = '#ef4444',
  fontSize = 18
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(-0.065);
  ctx.scale(scale, scale);

  ctx.font = `900 ${fontSize}px ${DISPLAY_FONT}`;
  const tw = ctx.measureText(label).width;
  const sw = tw + 30;
  const sh = Math.round(fontSize * 1.82);

  ctx.shadowColor = 'rgba(239, 68, 68, 0.42)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = bgColor;
  drawRoundedRect(ctx, -sw / 2, -sh / 2, sw, sh, 8);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, -sw / 2, -sh / 2, sw, sh, 8);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

/**
 * Renders one deterministic frame of FORMAT 1: "Price Race" (1080×1920 vertical Reels/TikTok).
 * Strictly keeps all key content outside the top 230px and bottom 320px safe zones.
 */
export function renderPriceRaceFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const W = 1080;
  const H = 1920;
  const SAFE_TOP = PRICE_RACE_LAYOUT.safeTop;
  const SAFE_BOTTOM = PRICE_RACE_LAYOUT.safeBottom;
  const SIDE_PAD = PRICE_RACE_LAYOUT.sidePad; // 60px -> lanes & CTA align with x=60..1020
  const INNER_W = W - SIDE_PAD * 2; // 960px

  const BG = '#141414';
  const YELLOW = '#FFD800';
  const RED = '#ef4444';
  const WHITE = '#FFFFFF';
  const MUTED = '#A1A1AA';

  const data = buildVideoComparisonData(item, 5);
  const frame = computePriceRaceFrameState(data, tSec);

  // 1. Background (#141414 + soft yellow radial glow)
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(230, 480, 30, 230, 480, 560);
  glow1.addColorStop(0, 'rgba(255, 216, 0, 0.20)');
  glow1.addColorStop(0.5, 'rgba(255, 216, 0, 0.06)');
  glow1.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W / 2, H * 0.72, 20, W / 2, H * 0.72, 480);
  glow2.addColorStop(0, 'rgba(255, 216, 0, 0.11)');
  glow2.addColorStop(1, 'rgba(20, 20, 20, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient dots
  ctx.save();
  ctx.fillStyle = 'rgba(255, 216, 0, 0.05)';
  for (let gx = 36; gx < W; gx += 42) {
    for (let gy = 36; gy < H; gy += 42) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  ctx.restore();

  // Safe zone starts strictly at y >= 230 and ends strictly at y <= 1600
  // 0–0.8s: GB Logo lockup at y = 238..282 (clears image box top at y=300)
  if (frame.introAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.introAlpha;
    const logoSlide = (1 - frame.introAlpha) * 14;
    const badgeW = 44;
    ctx.font = `800 22px ${MONO_FONT}`;
    const brandText = 'GROCERY BUDDY ZA';
    const lockupX = SIDE_PAD;
    const lockupY = SAFE_TOP + 8 + logoSlide; // 238..282

    drawGbLogoMark(ctx, lockupX, lockupY, badgeW, YELLOW, '#141414', YELLOW);

    ctx.fillStyle = YELLOW;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText, lockupX + badgeW + 14, lockupY + badgeW / 2 + 1);
    ctx.restore();
  }

  // 0.1–0.7s: Large Hero Product Image Box (x=60, y=300, 340x357, 28px radius, 7px #FFD800 ring, object-fit cover + sharpen)
  drawHeroPriceRaceProductBox(
    ctx,
    productImage,
    data.productName,
    frame.productImagePop
  );

  // Right of image (x=436, width=584): Product Name (58px bold, 2 lines at y=318), Size Chip (y=462)
  const {x: textX, maxWidth: textMaxW, nameY, nameFontSize, sizeChipY, questionY, questionFontSize} =
    PRICE_RACE_LAYOUT.textCol;

  if (frame.productAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.productAlpha;
    const slideY = (1 - frame.productAlpha) * 16;

    ctx.font = `800 ${nameFontSize}px ${DISPLAY_FONT}`;
    const lines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      data.productName,
      textMaxW,
      2
    );
    const lineH = 66;
    ctx.fillStyle = WHITE;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, textX, nameY + slideY + idx * lineH, textMaxW);
    });

    if (data.sizeLabel) {
      const chipY = sizeChipY + slideY;
      ctx.font = `800 24px ${MONO_FONT}`;
      const chipW = Math.min(
        textMaxW,
        Math.ceil(ctx.measureText(data.sizeLabel).width) + 34
      );
      const chipH = 46;
      ctx.fillStyle = YELLOW;
      drawRoundedRect(ctx, textX, chipY, chipW, chipH, 12);
      ctx.fill();

      ctx.fillStyle = BG;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        data.sizeLabel,
        textX + chipW / 2,
        chipY + chipH / 2 + 1,
        chipW - 16
      );
    }

    ctx.restore();
  }

  // Question "Who's cheapest this week?" at x=436, y=546, 34px bold
  if (frame.questionAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.questionAlpha;
    const qY = questionY + (1 - frame.questionAlpha) * 14;
    ctx.fillStyle = WHITE;
    ctx.font = `800 ${questionFontSize}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      data.isSingleShop ? "This week's spotlight deal" : "Who's cheapest this week?",
      textX,
      qY,
      textMaxW
    );
    ctx.restore();
  }

  // 0.8–3s: Shop Race Lanes strictly starting at y=700 (supports 1..5 shops without overlapping hero or savings)
  const lanesStartY = PRICE_RACE_LAYOUT.lanesStartY; // 700
  const nLanes = Math.max(1, frame.lanes.length);
  const laneGap = nLanes >= 5 ? 13 : nLanes === 4 ? 16 : 20;
  const laneH =
    nLanes <= 2 ? 152 : nLanes === 3 ? 132 : nLanes === 4 ? 114 : 98;

  if (frame.lanesAlpha > 0.01) {
    frame.lanes.forEach((itemLane, idx) => {
      const ly = lanesStartY + idx * (laneH + laneGap) + (1 - frame.lanesAlpha) * 18;
      const isWinner = itemLane.turnedWinner;
      const dimOpacity = itemLane.dimmed ? 0.36 : 1;

      ctx.save();
      ctx.globalAlpha = frame.lanesAlpha;

      // Lane container
      if (isWinner) {
        ctx.shadowColor = 'rgba(255, 216, 0, 0.25)';
        ctx.shadowBlur = 28;
        ctx.fillStyle = 'rgba(255, 216, 0, 0.16)';
        ctx.strokeStyle = YELLOW;
        ctx.lineWidth = 3.5;
      } else if (itemLane.dimmed) {
        ctx.fillStyle = 'rgba(24, 24, 24, 0.72)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 2;
      } else {
        ctx.fillStyle = 'rgba(32, 32, 32, 0.94)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 2.5;
      }
      drawRoundedRect(ctx, SIDE_PAD, ly, INNER_W, laneH, 20);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();

      const padX = 28;
      const topY = ly + (nLanes >= 5 ? 28 : 38);
      const barY = ly + laneH - (nLanes >= 5 ? 28 : 34);
      const barH = nLanes >= 5 ? 14 : 18;
      const shopFont = nLanes >= 5 ? 25 : 29;
      const priceFont = nLanes >= 5 ? 29 : 34;

      // Dimmed elements: Shop name, Price counter, Meter bar
      ctx.save();
      ctx.globalAlpha = frame.lanesAlpha * dimOpacity;

      ctx.fillStyle = isWinner ? YELLOW : WHITE;
      ctx.font = `800 ${shopFont}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(itemLane.lane.storeLabel, SIDE_PAD + padX, topY);
      const shopW = ctx.measureText(itemLane.lane.storeLabel).width;

      // Live climbing price counter
      ctx.fillStyle = isWinner ? YELLOW : WHITE;
      ctx.font = `800 ${priceFont}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(
        formatVideoRand(itemLane.shownPrice),
        SIDE_PAD + INNER_W - padX,
        topY
      );
      const priceW = ctx.measureText(formatVideoRand(itemLane.shownPrice)).width;

      // Meter bar track
      const trackW = INNER_W - padX * 2;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      drawRoundedRect(ctx, SIDE_PAD + padX, barY, trackW, barH, barH / 2);
      ctx.fill();

      // Meter bar fill
      const fillW = Math.max(
        itemLane.fillRatio > 0 ? barH : 0,
        trackW * itemLane.fillRatio
      );
      if (fillW > 0) {
        if (isWinner) {
          ctx.fillStyle = YELLOW;
          ctx.shadowColor = 'rgba(255, 216, 0, 0.55)';
          ctx.shadowBlur = 14;
        } else {
          const grad = ctx.createLinearGradient(SIDE_PAD + padX, 0, SIDE_PAD + padX + fillW, 0);
          grad.addColorStop(0, '#52525B');
          grad.addColorStop(1, '#E4E4E7');
          ctx.fillStyle = grad;
        }
        drawRoundedRect(ctx, SIDE_PAD + padX, barY, fillW, barH, barH / 2);
        ctx.fill();
        ctx.shadowColor = 'transparent';
      }

      ctx.restore();

      // Red CHEAPEST stamp (un-dimmed, slams onto winner lane)
      if (isWinner && itemLane.stampAlpha > 0.01) {
        const stampLabel = data.isSingleShop
          ? 'SPECIAL'
          : itemLane.lane.isTie
            ? 'TIED CHEAPEST'
            : 'CHEAPEST';
        const stampFont = nLanes >= 5 ? 17 : 19;
        ctx.font = `900 ${stampFont}px ${DISPLAY_FONT}`;
        const approxStampW = ctx.measureText(stampLabel).width + 30;
        const stampCx = SIDE_PAD + padX + shopW + 18 + approxStampW / 2;
        if (stampCx + approxStampW / 2 < SIDE_PAD + INNER_W - padX - priceW - 12) {
          drawRedCheapestStamp(
            ctx,
            stampLabel,
            stampCx,
            topY,
            itemLane.stampScale,
            itemLane.stampAlpha,
            RED,
            stampFont
          );
        }
      }

      // Red +R gap pill on dimmed losing lanes (always crisp opacity, never overlaps price)
      if (itemLane.dimmed && itemLane.gapAlpha > 0.01 && itemLane.lane.formattedGap) {
        ctx.save();
        ctx.globalAlpha = frame.lanesAlpha * itemLane.gapAlpha;
        const gapFont = nLanes >= 5 ? 19 : 22;
        ctx.font = `800 ${gapFont}px ${MONO_FONT}`;
        const tw = ctx.measureText(itemLane.lane.formattedGap).width;
        const gw = tw + 24;
        const gh = nLanes >= 5 ? 34 : 38;
        const gcx = SIDE_PAD + INNER_W - padX - priceW - 16 - gw / 2;
        const gcy = topY;

        ctx.translate(gcx, gcy);
        ctx.scale(itemLane.gapScale, itemLane.gapScale);

        ctx.fillStyle = RED;
        ctx.shadowColor = 'rgba(239, 68, 68, 0.45)';
        ctx.shadowBlur = 14;
        drawRoundedRect(ctx, -gw / 2, -gh / 2, gw, gh, 9);
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.fillStyle = WHITE;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(itemLane.lane.formattedGap, 0, 1);
        ctx.restore();
      }

      ctx.restore();
    });
  }

  // 3–4s: Huge savings reveal ("Shop smart and save up to" / "R8.96" / "32% less than the dearest") + confetti
  const savingsCenterY = 1362;
  if (frame.savingAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.savingAlpha;
    ctx.translate(W / 2, savingsCenterY);
    ctx.scale(frame.savingScale, frame.savingScale);
    ctx.textAlign = 'center';

    if (data.isSingleShop) {
      ctx.fillStyle = '#E4E4E7';
      ctx.font = `700 26px ${DISPLAY_FONT}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(`Weekend special at ${data.cheapestStoreLabel}`, 0, -68);

      ctx.fillStyle = YELLOW;
      ctx.font = `900 102px ${DISPLAY_FONT}`;
      ctx.fillText(formatVideoRand(data.minPrice), 0, 2);

      ctx.fillStyle = MUTED;
      ctx.font = `700 22px ${MONO_FONT}`;
      ctx.fillText(data.validUntilLabel, 0, 72);
    } else if (data.allSamePrice) {
      ctx.fillStyle = '#E4E4E7';
      ctx.font = `700 26px ${DISPLAY_FONT}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('Same shelf price across all shops', 0, -68);

      ctx.fillStyle = YELLOW;
      ctx.font = `900 96px ${DISPLAY_FONT}`;
      ctx.fillText(formatVideoRand(data.minPrice), 0, 2);

      ctx.fillStyle = MUTED;
      ctx.font = `700 22px ${MONO_FONT}`;
      ctx.fillText(`Matched across ${data.lanes.length} stores`, 0, 72);
    } else {
      ctx.fillStyle = '#F4F4F5';
      ctx.font = `700 27px ${DISPLAY_FONT}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('Shop smart and save up to', 0, -76);

      ctx.fillStyle = YELLOW;
      ctx.shadowColor = 'rgba(255, 216, 0, 0.36)';
      ctx.shadowBlur = 28;
      ctx.font = `900 108px ${DISPLAY_FONT}`;
      ctx.fillText(data.savingHeroLabel, 0, -2);
      ctx.shadowColor = 'transparent';

      ctx.font = `700 25px ${MONO_FONT}`;
      const pctPart = `${data.savingPct}% less`;
      const restPart = ' than the dearest';
      const pctW = ctx.measureText(pctPart).width;
      const restW = ctx.measureText(restPart).width;
      const subX = -(pctW + restW) / 2;

      ctx.textAlign = 'left';
      ctx.fillStyle = YELLOW;
      ctx.fillText(pctPart, subX, 74);
      ctx.fillStyle = '#E4E4E7';
      ctx.fillText(restPart, subX + pctW, 74);
    }

    ctx.restore();
  }

  // Confetti burst centered around savings slam
  drawDeterministicConfetti(ctx, frame.confettiAgeSec, W / 2, savingsCenterY);

  // 4.2–5s: Yellow CTA button slides up strictly above bottom 320px safe zone (y <= 1600)
  if (frame.ctaAlpha > 0.01) {
    const ctaH = 100;
    const ctaY = H - SAFE_BOTTOM - ctaH - 22 + frame.ctaSlideY; // 1478..1578
    ctx.save();
    ctx.globalAlpha = frame.ctaAlpha;
    ctx.shadowColor = 'rgba(255, 216, 0, 0.36)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = YELLOW;
    drawRoundedRect(ctx, SIDE_PAD, ctaY, INNER_W, ctaH, 24);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = BG;
    ctx.font = `800 32px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CONTENT_WEBSITE_URL, W / 2 - 22, ctaY + ctaH / 2 + 1);

    // Arrow badge
    const arrowX = SIDE_PAD + INNER_W - 64;
    const arrowY = ctaY + ctaH / 2;
    ctx.fillStyle = BG;
    ctx.beginPath();
    ctx.arc(arrowX, arrowY, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = YELLOW;
    ctx.font = `900 24px ${DISPLAY_FONT}`;
    ctx.fillText('→', arrowX, arrowY + 1);
    ctx.restore();
  }
}

/**
 * Renders one deterministic frame of FORMAT 2: "Weekend Braai Till Check" (1080×1080 square).
 */
export function renderBraaiTillCheckFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const SIZE = 1080;
  const YELLOW = '#FFD800';
  const INK = '#161616';
  const RED = '#b91c1c';
  const PAPER = '#fdfcf6';
  const MUTED = '#3F3F46';

  const data = buildVideoComparisonData(item, 4);
  const frame = computeBraaiTillCheckFrameState(data, tSec);

  // Fill yellow backdrop before applying screen shake so edges never reveal black gaps
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.save();
  ctx.translate(frame.shakeX, frame.shakeY);

  // Yellow background with subtle dot texture + thin darker border
  ctx.fillStyle = YELLOW;
  ctx.fillRect(-20, -20, SIZE + 40, SIZE + 40);

  ctx.save();
  ctx.fillStyle = 'rgba(22, 22, 22, 0.06)';
  for (let gx = 28; gx < SIZE; gx += 42) {
    for (let gy = 28; gy < SIZE; gy += 42) {
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  ctx.restore();

  // Thin darker border
  ctx.save();
  ctx.strokeStyle = 'rgba(22, 22, 22, 0.24)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 22, 22, SIZE - 44, SIZE - 44, 24);
  ctx.stroke();
  ctx.restore();

  const headerTop = 52;
  const padX = 72;

  // 0–1s: GB Logo slides in
  if (frame.logoAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.logoAlpha;
    const badgeSize = 46;
    const lx = padX + frame.logoSlideX;
    drawGbLogoMark(ctx, lx, headerTop, badgeSize, INK, '#FFFFFF', YELLOW);

    ctx.fillStyle = INK;
    ctx.font = `700 19px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const subTag = data.isBraai
      ? 'GROCERY BUDDY ZA · WEEKEND BRAAI CHECK'
      : 'GROCERY BUDDY ZA · WEEKEND TILL CHECK';
    ctx.fillText(subTag, lx + badgeSize + 16, headerTop + badgeSize / 2 + 1);
    ctx.restore();
  }

  // 0.14–0.85s: Title words pop in one by one
  const titleY = headerTop + 66;
  ctx.save();
  ctx.font = `900 46px ${DISPLAY_FONT}`;
  const spaceW = ctx.measureText(' ').width;
  let wordCursorX = padX;
  frame.titleWords.forEach((word) => {
    const wordW = ctx.measureText(word.text).width;
    if (word.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = word.alpha;
      const cx = wordCursorX + wordW / 2;
      const cy = titleY + 26;
      ctx.translate(cx, cy);
      ctx.scale(word.scale, word.scale);
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word.text, 0, 0);
      ctx.restore();
    }
    wordCursorX += wordW + spaceW;
  });
  ctx.restore();

  // Slip geometry
  const footerH = 122;
  const footerFinalY = SIZE - footerH;
  const slipX = 74;
  const slipW = SIZE - slipX * 2;
  const slipTopBase = titleY + 72; // 190
  const slipH = footerFinalY - slipTopBase - 34; // 734
  const slipY = slipTopBase + frame.slipSlideY;
  const toothH = 16;
  const teethCount = 26;

  // 0.24–1s: Zig-zag torn till slip rises from bottom
  if (frame.slipAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.slipAlpha;

    ctx.shadowColor = 'rgba(22, 22, 22, 0.24)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = PAPER;
    drawTornSlipPath(ctx, slipX, slipY, slipW, slipH, toothH, teethCount);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(22, 22, 22, 0.14)';
    ctx.lineWidth = 2;
    drawTornSlipPath(ctx, slipX, slipY, slipW, slipH, toothH, teethCount);
    ctx.stroke();

    const innerPadX = 46;
    const innerX = slipX + innerPadX;
    const innerRight = slipX + slipW - innerPadX;
    const innerW = innerRight - innerX;

    // Receipt meta header
    const metaY = slipY + toothH + 26;
    ctx.save();
    ctx.fillStyle = MUTED;
    ctx.font = `700 17px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const storesSummary = data.lanes
      .slice(0, 4)
      .map((l) => l.storeLabel.toUpperCase())
      .join(' · ');
    ctx.fillText(storesSummary, innerX, metaY);

    ctx.textAlign = 'right';
    ctx.fillText(data.validUntilLabel.toUpperCase(), innerRight, metaY);
    ctx.restore();

    const div1Y = metaY + 32;
    ctx.save();
    ctx.strokeStyle = 'rgba(22, 22, 22, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([11, 9]);
    ctx.beginPath();
    ctx.moveTo(innerX, div1Y);
    ctx.lineTo(innerRight, div1Y);
    ctx.stroke();
    ctx.restore();

    // 1.3–2s: Product image pops into slip, then name & size chip
    const imgSize = 128;
    const imgX = innerX;
    const imgY = div1Y + 20;
    drawFramedProductImageOrFallback(
      ctx,
      productImage,
      data.productName,
      imgX,
      imgY,
      imgSize,
      16,
      'rgba(22, 22, 22, 0.18)',
      frame.photoScale,
      frame.photoAlpha
    );

    if (frame.productMetaAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = frame.slipAlpha * frame.productMetaAlpha;
      const textX = imgX + imgSize + 22;
      const textW = innerRight - textX;
      const nameY = imgY + 4 + frame.productMetaSlideY;

      ctx.font = `800 33px ${DISPLAY_FONT}`;
      const lines = wrapCanvasTextLines(
        (txt) => ctx.measureText(txt).width,
        data.productName,
        textW,
        2
      );
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      lines.forEach((line, i) => {
        ctx.fillText(line, textX, nameY + i * 40);
      });

      if (data.sizeLabel) {
        const chipY = nameY + lines.length * 40 + 10;
        ctx.font = `700 19px ${MONO_FONT}`;
        const chipW = Math.ceil(ctx.measureText(data.sizeLabel).width) + 26;
        const chipH = 36;
        ctx.fillStyle = '#F4F1E8';
        ctx.strokeStyle = 'rgba(22, 22, 22, 0.35)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, textX, chipY, chipW, chipH, 9);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(data.sizeLabel, textX + chipW / 2, chipY + chipH / 2 + 1);
      }
      ctx.restore();
    }

    const div2Y = imgY + imgSize + 18;
    ctx.save();
    ctx.strokeStyle = 'rgba(22, 22, 22, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([11, 9]);
    ctx.beginPath();
    ctx.moveTo(innerX, div2Y);
    ctx.lineTo(innerRight, div2Y);
    ctx.stroke();
    ctx.restore();

    // 2–3s: Price rows slide in from most expensive up to cheapest (cheapest on top)
    // 3–3.7s: Cheapest turns yellow, others dim, red CHEAPEST stamp slams in
    const rowsStartY = div2Y + 18;
    const footerSlipReserve = 104;
    const rowsEndY = slipY + slipH - toothH - footerSlipReserve;
    const availH = Math.max(180, rowsEndY - rowsStartY);
    const nRows = Math.max(1, frame.rows.length);
    const rowGap = nRows >= 4 ? 10 : 14;
    const maxRowH = 122;
    const rowH = Math.min(
      maxRowH,
      Math.floor((availH - rowGap * (nRows - 1)) / nRows)
    );
    const blockH = rowH * nRows + rowGap * (nRows - 1);
    const vOffset = nRows < 3 ? Math.max(0, Math.floor((availH - blockH) / 2)) : 0;

    frame.rows.forEach((rowState, idx) => {
      if (rowState.alpha <= 0.01) return;
      const ry = rowsStartY + vOffset + idx * (rowH + rowGap);
      const rx = innerX + rowState.slideX;
      const dimAlpha = rowState.dimmed ? 0.44 : 1;

      ctx.save();
      ctx.globalAlpha = frame.slipAlpha * rowState.alpha * dimAlpha;

      if (rowState.isWinnerYellow) {
        ctx.fillStyle = YELLOW;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        drawRoundedRect(ctx, rx - 4, ry, innerW + 8, rowH, 16);
      } else {
        ctx.fillStyle = '#F5F2EA';
        ctx.strokeStyle = 'rgba(22, 22, 22, 0.14)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, rx, ry, innerW, rowH, 14);
      }
      ctx.fill();
      ctx.stroke();

      const cy = ry + rowH / 2;
      const compact = nRows >= 4;
      const storeFont = compact ? 24 : 28;
      const priceFont = compact ? 29 : 34;

      ctx.fillStyle = INK;
      ctx.font = `${rowState.isWinnerYellow ? 800 : 700} ${storeFont}px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(rowState.lane.storeLabel, rx + 22, cy + 1);
      const storeW = ctx.measureText(rowState.lane.storeLabel).width;

      ctx.font = `${rowState.isWinnerYellow ? 900 : 700} ${priceFont}px ${MONO_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(rowState.lane.formattedPrice, rx + innerW - 22, cy + 1);
      const priceW = ctx.measureText(rowState.lane.formattedPrice).width;

      ctx.restore();

      // Red CHEAPEST stamp on winner (drawn crisp above dim opacity)
      if (rowState.isWinnerYellow && rowState.stampAlpha > 0.01) {
        const label = data.isSingleShop
          ? 'SPECIAL'
          : rowState.lane.isTie
            ? 'SAME PRICE'
            : 'CHEAPEST';
        const stampFont = compact ? 16 : 18;
        ctx.font = `900 ${stampFont}px ${DISPLAY_FONT}`;
        const approxW = ctx.measureText(label).width + 30;
        const stampCx = rx + 22 + storeW + 16 + approxW / 2;
        if (stampCx + approxW / 2 < rx + innerW - 22 - priceW - 12) {
          drawRedCheapestStamp(
            ctx,
            label,
            stampCx,
            cy,
            rowState.stampScale,
            rowState.stampAlpha,
            RED,
            stampFont
          );
        }
      }
    });

    // 3.7–5s: Total line "CHEAPEST AT [SHOP]" counts down from highest price to lowest & pulses
    const div3Y = rowsEndY + 12;
    ctx.save();
    ctx.strokeStyle = 'rgba(22, 22, 22, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([11, 9]);
    ctx.beginPath();
    ctx.moveTo(innerX, div3Y);
    ctx.lineTo(innerRight, div3Y);
    ctx.stroke();
    ctx.restore();

    if (frame.totalLineAlpha > 0.01) {
      const totalCenterY = div3Y + (slipY + slipH - toothH - div3Y) / 2;
      ctx.save();
      ctx.globalAlpha = frame.slipAlpha * frame.totalLineAlpha;
      ctx.textBaseline = 'middle';

      const leftLabel = data.isSingleShop
        ? `${data.cheapestStoreLabel.toUpperCase()} SPECIAL`
        : data.allSamePrice
          ? `ALL ${data.lanes.length} STORES SAME PRICE`
          : `CHEAPEST AT ${data.cheapestStoreLabel.toUpperCase()}`;

      ctx.fillStyle = INK;
      ctx.font = `800 21px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(leftLabel, innerX, totalCenterY);

      const formattedCount = formatZar(frame.countdownPrice);
      ctx.font = `900 38px ${MONO_FONT}`;
      const priceW = ctx.measureText(formattedCount).width;
      const pCx = innerRight - priceW / 2;
      ctx.translate(pCx, totalCenterY);
      ctx.scale(frame.totalPulseScale, frame.totalPulseScale);
      ctx.fillStyle = RED;
      ctx.textAlign = 'center';
      ctx.fillText(formattedCount, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  // Confetti burst when CHEAPEST stamp slams in (3–3.7s+)
  drawDeterministicConfetti(
    ctx,
    frame.confettiAgeSec,
    SIZE / 2,
    SIZE * 0.56,
    ['#b91c1c', '#161616', '#FFFFFF', '#FFD800', '#22c55e']
  );

  // 3.7–5s: Black footer bar slides up
  if (frame.footerAlpha > 0.01) {
    const fy = footerFinalY + frame.footerSlideY;
    ctx.save();
    ctx.globalAlpha = frame.footerAlpha;
    ctx.fillStyle = INK;
    ctx.fillRect(-20, fy, SIZE + 40, footerH + 20);

    ctx.fillStyle = YELLOW;
    ctx.font = `800 34px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CONTENT_WEBSITE_URL, SIZE / 2, fy + footerH * 0.39);

    ctx.fillStyle = '#E4E4E7';
    ctx.font = `600 18px ${DISPLAY_FONT}`;
    ctx.fillText(
      'Compare all 7 SA supermarkets in seconds',
      SIZE / 2,
      fy + footerH * 0.71
    );
    ctx.restore();
  }

  ctx.restore(); // undo screen shake
}

export function renderContentVideoFrame(
  ctx: CanvasRenderingContext2D,
  format: ContentVideoFormat,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  if (format === 'price-race') {
    renderPriceRaceFrame(ctx, item, tSec, productImage);
  } else {
    renderBraaiTillCheckFrame(ctx, item, tSec, productImage);
  }
}
