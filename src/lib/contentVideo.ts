import {formatZar} from './format';
import type {CategoryKey} from '../types/grocery';
import {
  CONTENT_WEBSITE_URL,
  selectDisplayStoresForSlip,
  wrapCanvasTextLines,
  type ContentSpecialItem,
} from './contentPost';

export type ContentVideoFormat =
  | 'price-race'
  | 'braai-till-check'
  | 'price-drop'
  | 'keynote-reveal'
  | 'bento-grid'
  | 'spotlight-split'
  | 'basket-story';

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
  'price-drop': {
    format: 'price-drop',
    title: 'Price Drop',
    subtitle: '1080×1350 · 4:5 Sale',
    width: 1080,
    height: 1350,
    durationSec: 5.0,
    fps: 30,
  },
  'keynote-reveal': {
    format: 'keynote-reveal',
    title: 'Keynote Reveal',
    subtitle: '1080×1920 · 9:16 TikTok / Reels',
    width: 1080,
    height: 1920,
    durationSec: 5.0,
    fps: 30,
  },
  'bento-grid': {
    format: 'bento-grid',
    title: 'Bento Grid',
    subtitle: '1080×1080 · 1:1 IG / FB',
    width: 1080,
    height: 1080,
    durationSec: 5.0,
    fps: 30,
  },
  'spotlight-split': {
    format: 'spotlight-split',
    title: 'Spotlight Split',
    subtitle: '1920×1080 · 16:9 YT / X / FB',
    width: 1920,
    height: 1080,
    durationSec: 5.0,
    fps: 30,
  },
  'basket-story': {
    format: 'basket-story',
    title: 'Basket Story',
    subtitle: '1080×1920 · 20s · Shorts / Reels / TikTok',
    width: 1080,
    height: 1920,
    durationSec: 20,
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

export interface PriceDropSlot {
  storeLabel: string;
  price: number;
  formattedPrice: string;
  diffFromDearest: number;
  formattedDiff: string;
  isDearest: boolean;
  isCheapest: boolean;
  inSec: number;
  outSec: number | null;
}

export function computePriceDropFrameState(
  data: VideoComparisonData,
  tSec: number
): {
  t: number;
  rayRotationRad: number;
  chipAlpha: number;
  chipScale: number;
  titleAlpha: number;
  titleScale: number;
  productAlpha: number;
  productScale: number;
  productOffsetY: number;
  tagAlpha: number;
  tagOffsetY: number;
  tagSwingRad: number;
  tagScale: number;
  isFinalWinner: boolean;
  slots: PriceDropSlot[];
  activeIndex: number;
  exitingIndex: number;
  slotTransitionU: number;
  winStartSec: number;
  flashAlpha: number;
  shakeX: number;
  shakeY: number;
  stampAlpha: number;
  stampScale: number;
  savingAlpha: number;
  savingScale: number;
  productLabelAlpha: number;
  productLabelOffsetY: number;
  footerAlpha: number;
  footerSlideY: number;
  dearestPrice: number;
  cheapestPrice: number;
  savingAmount: number;
} {
  const t = Math.max(0, Math.min(5.0, tSec));
  const sortedDesc = [...data.lanes]
    .sort((a, b) => b.price - a.price || a.storeLabel.localeCompare(b.storeLabel))
    .slice(0, 5);

  const dearestPrice = sortedDesc.length > 0 ? round2(sortedDesc[0].price) : data.maxPrice;
  const cheapestPrice =
    sortedDesc.length > 0 ? round2(sortedDesc[sortedDesc.length - 1].price) : data.minPrice;
  const savingAmount = round2(Math.max(0, dearestPrice - cheapestPrice));

  const startDelay = 1.0;
  const stepDelay = 0.45;
  const slots: PriceDropSlot[] = sortedDesc.map((lane, idx) => {
    const isLast = idx === sortedDesc.length - 1;
    const diffFromDearest = round2(Math.max(0, dearestPrice - lane.price));
    return {
      storeLabel: lane.storeLabel,
      price: lane.price,
      formattedPrice: lane.formattedPrice,
      diffFromDearest,
      formattedDiff: diffFromDearest > 0 ? `-${formatVideoRand(diffFromDearest)}` : '',
      isDearest: idx === 0,
      isCheapest: isLast,
      inSec: round2(startDelay + idx * stepDelay),
      outSec: isLast ? null : round2(startDelay + (idx + 1) * stepDelay),
    };
  });

  const winStartSec =
    slots.length > 0 ? slots[slots.length - 1].inSec : startDelay;

  const chipU = progressBetween(t, 0.02, 0.44);
  const titleU = progressBetween(t, 0.18, 0.72);
  const productU = progressBetween(t, 0.5, 1.0);

  // Tag swings in with decaying oscillation from 0.7s to 1.8s
  const tagEnterU = progressBetween(t, 0.7, 1.02);
  const swingU = progressBetween(t, 0.7, 1.8);
  const tagSwingRad =
    t < 0.7 || t >= 1.8
      ? 0
      : Math.sin(swingU * Math.PI * 3.5) * 0.19 * Math.pow(1 - swingU, 1.6);

  // Active slot step from 1.0s every 0.45s
  let activeIndex = -1;
  let exitingIndex = -1;
  let slotTransitionU = 0;
  if (slots.length > 0 && t >= startDelay) {
    const rawIdx = Math.min(
      slots.length - 1,
      Math.floor((t - startDelay + 0.0001) / stepDelay)
    );
    activeIndex = rawIdx;
    if (rawIdx > 0) {
      exitingIndex = rawIdx - 1;
      slotTransitionU = clamp01((t - slots[rawIdx].inSec) / 0.24);
    } else {
      slotTransitionU = clamp01((t - slots[0].inSec) / 0.24);
    }
  }

  const isFinalWinner = slots.length > 0 && t >= winStartSec;
  const winU = isFinalWinner ? progressBetween(t, winStartSec, winStartSec + 0.36) : 0;
  const tagScale = !isFinalWinner
    ? 1
    : winU < 0.45
      ? 1 + 0.13 * easeOutCubic(winU / 0.45)
      : 1.13 - 0.07 * easeOutCubic((winU - 0.45) / 0.55);

  const flashU = isFinalWinner ? progressBetween(t, winStartSec, winStartSec + 0.34) : 0;
  const flashAlpha =
    !isFinalWinner || flashU <= 0 || flashU >= 1
      ? 0
      : flashU < 0.22
        ? (flashU / 0.22) * 0.56
        : (1 - (flashU - 0.22) / 0.78) * 0.56;

  let shakeX = 0;
  let shakeY = 0;
  if (isFinalWinner && t <= winStartSec + 0.36) {
    const su = clamp01((t - winStartSec) / 0.36);
    const amp = 11 * (1 - su);
    shakeX = Math.sin(su * 44) * amp;
    shakeY = Math.cos(su * 36) * (amp * 0.7);
  }

  const stampStart = winStartSec + 0.05;
  const stampU = progressBetween(t, stampStart, stampStart + 0.32);

  const savingU = progressBetween(t, 3.0, 3.44);
  const labelU = progressBetween(t, 3.25, 3.56);
  const footerU = easeOutCubic(progressBetween(t, 4.1, 4.58));

  return {
    t,
    rayRotationRad: (t / 24) * Math.PI * 2,
    chipAlpha: easeOutCubic(chipU),
    chipScale: chipU <= 0 ? 0.76 : 0.76 + 0.24 * easeOutBack(chipU, 1.5),
    titleAlpha: easeOutCubic(titleU),
    titleScale: titleU <= 0 ? 0.68 : 0.68 + 0.32 * easeOutBack(titleU, 1.45),
    productAlpha: easeOutCubic(productU),
    productScale: productU <= 0 ? 0.62 : 0.62 + 0.38 * easeOutBack(productU, 1.5),
    productOffsetY: productU <= 0 ? 28 : (1 - easeOutCubic(productU)) * 28,
    tagAlpha: easeOutCubic(tagEnterU),
    tagOffsetY: (1 - easeOutCubic(tagEnterU)) * -105,
    tagSwingRad,
    tagScale,
    isFinalWinner,
    slots,
    activeIndex,
    exitingIndex,
    slotTransitionU,
    winStartSec,
    flashAlpha,
    shakeX,
    shakeY,
    stampAlpha: easeOutCubic(stampU),
    stampScale: stampU <= 0 ? 2.0 : 2.0 - easeOutBack(stampU, 1.35),
    savingAlpha: easeOutCubic(savingU),
    savingScale: savingU <= 0 ? 0.68 : 0.68 + 0.32 * easeOutBack(savingU, 1.45),
    productLabelAlpha: easeOutCubic(labelU),
    productLabelOffsetY: (1 - easeOutCubic(labelU)) * 20,
    footerAlpha: footerU,
    footerSlideY: (1 - footerU) * 160,
    dearestPrice,
    cheapestPrice,
    savingAmount,
  };
}

export function buildPriceDropClipHtml(
  item: ContentSpecialItem,
  imageSrc?: string
): string {
  const data = buildVideoComparisonData(item, 5);
  const sortedDesc = [...data.lanes]
    .sort((a, b) => b.price - a.price || a.storeLabel.localeCompare(b.storeLabel))
    .slice(0, 5);
  const shopsArray =
    sortedDesc.length >= 2
      ? sortedDesc.map((row) => [row.storeLabel, row.price])
      : [
          [sortedDesc[0]?.storeLabel || 'Special', data.maxPrice],
          ['Cheapest', data.minPrice],
        ];
  const untilRaw = (item.validUntilLabel || 'SUNDAY')
    .replace(/^valid\s+until\s+/i, '')
    .replace(/^prices\s+valid\s+until\s+/i, '')
    .trim()
    .toUpperCase();
  const configObj = {
    name: item.productName,
    size: item.sizeLabel || '',
    until: untilRaw || 'THIS WEEK',
    img: imageSrc || '',
    shops: shopsArray,
  };
  const jsonProduct = JSON.stringify(configObj, null, 6)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const safeTitle = item.productName
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en-ZA">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Price Drop — ${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700;800&family=Outfit:wght@700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --sale-red-bright:#e11d2e; --sale-red-deep:#b8101c; --shadow-red:#6f060f; --yellow:#ffd800; --ink:#111216; --white:#ffffff; --win-delay:2.35s; }
    * { box-sizing: border-box; }
    html, body { margin:0; padding:0; width:100%; height:100%; background:#0a0b10; color:var(--white); font-family:"Outfit", ui-sans-serif, system-ui, sans-serif; overflow:hidden; }
    .viewer { width:100vw; height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; padding:16px; }
    .frame-host { position:relative; display:flex; align-items:center; justify-content:center; flex:1 1 auto; min-height:0; width:100%; }
    .stage-scaler { width:1080px; height:1350px; transform-origin:center center; border-radius:22px; overflow:hidden; box-shadow:0 28px 80px rgba(0,0,0,.72), 0 0 0 1px rgba(255,255,255,.12); flex:0 0 auto; }
    .stage { position:relative; width:1080px; height:1350px; overflow:hidden; background:var(--sale-red-deep); user-select:none; }
    .stage-shake { position:relative; width:100%; height:100%; animation:screenShake .36s cubic-bezier(.36,.07,.19,.97) var(--win-delay) 1 both; }
    .rays { position:absolute; left:50%; top:52%; width:2400px; height:2400px; margin:-1200px 0 0 -1200px; background:repeating-conic-gradient(from 0deg, var(--sale-red-bright) 0deg 9deg, var(--sale-red-deep) 9deg 18deg); animation:spinRays 24s linear 0s infinite; }
    .vignette { position:absolute; inset:0; background:radial-gradient(ellipse 80% 76% at 50% 48%, rgba(0,0,0,0) 36%, rgba(38,0,4,.56) 100%); pointer-events:none; }
    .header-area { position:absolute; left:48px; right:48px; top:52px; display:flex; flex-direction:column; align-items:center; z-index:6; }
    .until-chip { display:inline-flex; align-items:center; justify-content:center; padding:13px 34px; border-radius:999px; background:var(--yellow); color:var(--ink); font-family:"JetBrains Mono", monospace; font-size:27px; font-weight:800; letter-spacing:.09em; text-transform:uppercase; box-shadow:0 8px 0 var(--shadow-red), 0 16px 28px rgba(35,0,4,.45); animation:chipPop .42s cubic-bezier(.22,1.28,.36,1) .02s 1 both; }
    .headline { margin:14px 0 0; font-family:"Outfit", sans-serif; font-weight:800; font-size:160px; line-height:.94; letter-spacing:-.025em; text-align:center; text-transform:uppercase; color:var(--white); text-shadow:0 12px 0 var(--shadow-red), 0 24px 36px rgba(36,0,4,.58); animation:titlePop .54s cubic-bezier(.2,1.25,.36,1) .18s 1 both; white-space:nowrap; }
    .product-zone { position:absolute; left:72px; top:374px; width:440px; height:490px; display:flex; align-items:center; justify-content:center; z-index:5; animation:productPop .5s cubic-bezier(.22,1.28,.36,1) .5s 1 both; }
    .product-img { max-width:100%; max-height:100%; object-fit:contain; border-radius:28px; overflow:hidden; filter:drop-shadow(0 26px 32px rgba(38,0,5,.58)); display:block; }
    .cheapest-stamp { position:absolute; left:50%; top:72%; padding:14px 34px; border-radius:14px; background:#e11d2e; border:6px solid #fff; color:#fff; font-weight:900; font-size:52px; letter-spacing:.06em; text-transform:uppercase; box-shadow:0 14px 30px rgba(0,0,0,.45); animation:stampSlam .32s cubic-bezier(.18,1.38,.36,1) calc(var(--win-delay) + .05s) 1 both; }
    .tag-rig { position:absolute; right:78px; top:292px; width:430px; display:flex; flex-direction:column; align-items:center; transform-origin:50% 0%; z-index:5; animation:tagSwingIn 1.1s cubic-bezier(.25,.46,.45,.94) .7s 1 both; }
    .tag-string { width:6px; height:112px; background:#141418; border-radius:3px; }
    .tag-card { position:relative; width:430px; min-height:360px; margin-top:-18px; padding:60px 30px 38px; border-radius:28px; background:#fff; color:#141418; box-shadow:0 18px 0 rgba(105,6,14,.65), 0 32px 54px rgba(24,0,3,.55); display:flex; flex-direction:column; align-items:center; justify-content:center; overflow:hidden; animation:tagWinMorph .36s cubic-bezier(.22,1.3,.36,1) var(--win-delay) 1 both; }
    .tag-eyelet { position:absolute; top:22px; left:50%; width:28px; height:28px; margin-left:-14px; border-radius:50%; background:#b8101c; border:4px solid #141418; }
    .tag-slots { position:relative; width:100%; height:252px; }
    .price-slot { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; opacity:0; }
    .price-slot.is-intermediate { animation:slotDropIn .24s cubic-bezier(.18,1.12,.32,1) var(--in-delay) 1 forwards, slotDropOut .22s ease-in var(--out-delay) 1 forwards; }
    .price-slot.is-final { animation:slotDropIn .24s cubic-bezier(.18,1.15,.32,1) var(--in-delay) 1 forwards; }
    .slot-shop { font-family:"JetBrains Mono", monospace; font-size:32px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; color:#4b5563; margin-bottom:6px; }
    .price-slot.is-final .slot-shop { color:#7c0813; }
    .slot-price { font-size:98px; font-weight:800; line-height:1; letter-spacing:-.03em; color:#141418; font-variant-numeric:tabular-nums; }
    .price-slot.is-final .slot-price { color:#c81020; font-size:104px; }
    .slot-chip { margin-top:16px; padding:8px 20px; border-radius:10px; font-family:"JetBrains Mono", monospace; font-size:24px; font-weight:800; }
    .slot-chip.is-dearest { background:#fee2e2; color:#991b1b; }
    .slot-chip.is-drop { background:#fff3b0; color:#7c2d12; border:2px solid #facc15; }
    .slot-chip.is-cheapest { background:#c81020; color:#fff; }
    .saving-block { position:absolute; left:56px; right:56px; top:906px; display:flex; flex-direction:column; align-items:center; text-align:center; z-index:5; }
    .saving-line { margin:0; font-weight:800; font-size:128px; line-height:1.02; color:var(--white); text-shadow:0 10px 0 var(--shadow-red), 0 22px 34px rgba(36,0,4,.56); animation:savingPop .44s cubic-bezier(.2,1.32,.36,1) 3s 1 both; }
    .saving-line .saving-num { color:var(--yellow); }
    .saving-product { margin:14px 0 0; font-weight:700; font-size:36px; line-height:1.22; color:#fff; text-shadow:0 4px 0 rgba(90,4,12,.85); animation:onProductIn .32s cubic-bezier(.22,1,.36,1) 3.25s 1 both; }
    .flash-overlay { position:absolute; inset:0; background:#fff; pointer-events:none; z-index:9; opacity:0; animation:whiteFlash .34s ease-out var(--win-delay) 1 both; }
    .footer-bar { position:absolute; left:0; right:0; bottom:0; height:158px; background:#0d0e12; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; z-index:8; animation:footerSlideUp .48s cubic-bezier(.18,1,.32,1) 4.1s 1 both; }
    .footer-url { font-family:"JetBrains Mono", monospace; font-size:40px; font-weight:800; color:var(--yellow); }
    .footer-tagline { font-size:23px; font-weight:700; color:#e5e7eb; }
    .controls { width:min(640px,100%); display:flex; align-items:center; gap:12px; padding:10px 14px; border-radius:14px; background:#161a22; border:1px solid #272c37; }
    .progress-track { flex:1 1 auto; height:8px; border-radius:999px; background:#272c37; overflow:hidden; }
    .progress-fill { width:100%; height:100%; background:var(--yellow); transform-origin:left center; transform:scaleX(0); }
    .time-label { font-family:"JetBrains Mono", monospace; font-size:13px; font-weight:700; color:#d1d5db; min-width:82px; text-align:right; }
    .replay-btn { min-height:40px; padding:0 16px; border:none; border-radius:10px; background:var(--yellow); color:#111216; font-weight:800; font-size:14px; cursor:pointer; }
    @keyframes spinRays { from{transform:rotate(0)} to{transform:rotate(360deg)} }
    @keyframes chipPop { 0%{opacity:0;transform:translateY(-22px) scale(.76)} 100%{opacity:1;transform:translateY(0) scale(1)} }
    @keyframes titlePop { 0%{opacity:0;transform:scale(.68)} 68%{opacity:1;transform:scale(1.05)} 100%{opacity:1;transform:scale(1)} }
    @keyframes productPop { 0%{opacity:0;transform:scale(.62) translateY(28px)} 70%{opacity:1;transform:scale(1.05) translateY(-6px)} 100%{opacity:1;transform:scale(1) translateY(0)} }
    @keyframes tagSwingIn { 0%{opacity:0;transform:translateY(-110px) rotate(13deg)} 28%{opacity:1;transform:translateY(0) rotate(-9deg)} 52%{opacity:1;transform:translateY(0) rotate(5.2deg)} 74%{opacity:1;transform:translateY(0) rotate(-2.5deg)} 100%{opacity:1;transform:translateY(0) rotate(0)} }
    @keyframes slotDropIn { 0%{opacity:0;transform:translateY(-58px) scale(.95)} 100%{opacity:1;transform:translateY(0) scale(1)} }
    @keyframes slotDropOut { 0%{opacity:1;transform:translateY(0) scale(1)} 100%{opacity:0;transform:translateY(62px) scale(.94)} }
    @keyframes tagWinMorph { 0%{background:#fff;transform:scale(1)} 45%{background:#ffd800;transform:scale(1.13)} 100%{background:#ffd800;transform:scale(1.06)} }
    @keyframes stampSlam { 0%{opacity:0;transform:translate(-50%,-50%) rotate(-12deg) scale(2.1)} 100%{opacity:1;transform:translate(-50%,-50%) rotate(-7deg) scale(1)} }
    @keyframes whiteFlash { 0%{opacity:0} 20%{opacity:.56} 100%{opacity:0} }
    @keyframes screenShake { 0%,100%{transform:translate(0,0)} 20%{transform:translate(-12px,8px)} 45%{transform:translate(10px,-6px)} 70%{transform:translate(-7px,4px)} }
    @keyframes savingPop { 0%{opacity:0;transform:scale(.68)} 100%{opacity:1;transform:scale(1)} }
    @keyframes onProductIn { 0%{opacity:0;transform:translateY(20px)} 100%{opacity:1;transform:translateY(0)} }
    @keyframes footerSlideUp { 0%{opacity:0;transform:translateY(160px)} 100%{opacity:1;transform:translateY(0)} }
  </style>
</head>
<body>
  <div class="viewer">
    <div class="frame-host" id="frameHost">
      <div class="stage-scaler" id="stageScaler">
        <div class="stage" id="stageTemplate">
          <div class="stage-shake">
            <div class="rays"></div><div class="vignette"></div>
            <div class="header-area">
              <div class="until-chip" id="untilChip"></div>
              <h1 class="headline">PRICE DROP</h1>
            </div>
            <div class="product-zone"><img class="product-img" id="productImg" alt="" /><div class="cheapest-stamp">CHEAPEST</div></div>
            <div class="tag-rig"><div class="tag-string"></div><div class="tag-card"><div class="tag-eyelet"></div><div class="tag-slots" id="tagSlots"></div></div></div>
            <div class="saving-block"><p class="saving-line">Save <span class="saving-num" id="savingNum"></span></p><p class="saving-product" id="savingProduct"></p></div>
            <div class="flash-overlay"></div>
            <div class="footer-bar"><div class="footer-url">www.grocerybuddyza.co.za</div><div class="footer-tagline">Compare all 8 SA supermarkets in seconds</div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="controls"><div class="progress-track"><div class="progress-fill" id="progressFill"></div></div><div class="time-label" id="timeLabel">0.0s / 5.0s</div><button type="button" class="replay-btn" id="replayBtn">Replay</button></div>
  </div>
  <script>
    const PRODUCT = ${jsonProduct};
    (function () {
      const sorted = PRODUCT.shops.slice(0, 5).sort((a, b) => b[1] - a[1]);
      const dearest = sorted[0][1], cheapest = sorted[sorted.length - 1][1];
      const saving = Math.max(0, +(dearest - cheapest).toFixed(2));
      const winDelay = +(1.0 + (sorted.length - 1) * 0.45).toFixed(2);
      document.documentElement.style.setProperty('--win-delay', winDelay + 's');
      document.getElementById('untilChip').textContent = 'THIS WEEK ONLY · ENDS ' + PRODUCT.until;
      const img = document.getElementById('productImg');
      function configureProductImg(el) {
        if (!el) return;
        el.onerror = function () { el.onerror = null; el.removeAttribute('src'); el.style.visibility = 'hidden'; el.style.display = 'none'; };
        if (PRODUCT.img) {
          if (/^https:\/\/images\.grocerybuddyza\.co\.za\//i.test(PRODUCT.img)) { el.crossOrigin = 'anonymous'; }
          el.src = PRODUCT.img;
        } else {
          el.style.display = 'none';
        }
      }
      configureProductImg(img);
      img.alt = PRODUCT.name + (PRODUCT.size ? ' ' + PRODUCT.size : '');
      document.getElementById('savingNum').textContent = 'R' + saving.toFixed(2);
      document.getElementById('savingProduct').textContent = 'on ' + PRODUCT.name + (PRODUCT.size ? ' ' + PRODUCT.size : '');
      const slots = document.getElementById('tagSlots');
      sorted.forEach(([shop, price], i) => {
        const isFinal = i === sorted.length - 1;
        const div = document.createElement('div');
        div.className = 'price-slot ' + (isFinal ? 'is-final' : 'is-intermediate');
        div.style.setProperty('--in-delay', (1.0 + i * 0.45).toFixed(2) + 's');
        if (!isFinal) div.style.setProperty('--out-delay', (1.0 + (i + 1) * 0.45).toFixed(2) + 's');
        const diff = +(dearest - price).toFixed(2);
        const shopEl = document.createElement('div');
        shopEl.className = 'slot-shop';
        shopEl.textContent = shop.toUpperCase();
        const priceEl = document.createElement('div');
        priceEl.className = 'slot-price';
        priceEl.textContent = 'R' + Number(price).toFixed(2);
        const chip = document.createElement('div');
        chip.className = 'slot-chip ' + (i === 0 ? 'is-dearest' : isFinal ? 'is-cheapest' : 'is-drop');
        chip.textContent = i === 0 ? 'DEAREST' : (diff > 0 ? '-R' + diff.toFixed(2) : 'CHEAPEST');
        div.appendChild(shopEl);
        div.appendChild(priceEl);
        div.appendChild(chip);
        slots.appendChild(div);
      });
      const frameHost = document.getElementById('frameHost'), stageScaler = document.getElementById('stageScaler');
      function resize() { const r = frameHost.getBoundingClientRect(); stageScaler.style.transform = 'scale(' + Math.max(.18, Math.min(r.width / 1080, r.height / 1350, 1)).toFixed(4) + ')'; }
      window.addEventListener('resize', resize); resize();
      const fill = document.getElementById('progressFill'), label = document.getElementById('timeLabel'), stageSnapshot = document.getElementById('stageTemplate').cloneNode(true);
      let start = performance.now(), raf = 0;
      function tick(now) { const s = Math.min(5, Math.max(0, (now - start) / 1000)); fill.style.transform = 'scaleX(' + (s / 5).toFixed(4) + ')'; label.textContent = s.toFixed(1) + 's / 5.0s'; if (s < 5) raf = requestAnimationFrame(tick); }
      function run() { cancelAnimationFrame(raf); start = performance.now(); raf = requestAnimationFrame(tick); }
      document.getElementById('replayBtn').addEventListener('click', () => { stageScaler.replaceChildren(stageSnapshot.cloneNode(true)); configureProductImg(stageScaler.querySelector('#productImg')); run(); });
      run();
    })();
  </script>
</body>
</html>`;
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
  if (format === 'price-drop') {
    return `grocery-buddy-${slug}-price-drop-1080x1350.mp4`;
  }
  if (format === 'keynote-reveal') {
    return `grocery-buddy-${slug}-keynote-reveal-1080x1920.mp4`;
  }
  if (format === 'bento-grid') {
    return `grocery-buddy-${slug}-bento-grid-1080x1080.mp4`;
  }
  if (format === 'spotlight-split') {
    return `grocery-buddy-${slug}-spotlight-split-1920x1080.mp4`;
  }
  if (format === 'basket-story') {
    return `grocery-buddy-${slug}-basket-story-1080x1920.mp4`;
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

const roundedProductImageCache = new WeakMap<
  HTMLImageElement,
  Map<string, HTMLCanvasElement>
>();

function getRoundedProductCanvas(
  productImage: HTMLImageElement,
  targetW: number,
  targetH: number,
  radius: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cw = Math.max(1, Math.round(targetW));
  const ch = Math.max(1, Math.round(targetH));
  const key = `${cw}x${ch}r${Math.round(radius)}`;
  let byKey = roundedProductImageCache.get(productImage);
  if (byKey?.has(key)) {
    return byKey.get(key) || null;
  }

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const oCtx = out.getContext('2d');
  if (!oCtx) return null;

  drawRoundedRect(oCtx, 0, 0, cw, ch, radius);
  oCtx.clip();
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(productImage, 0, 0, cw, ch);

  if (!byKey) {
    byKey = new Map();
    roundedProductImageCache.set(productImage, byKey);
  }
  byKey.set(key, out);
  return out;
}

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
      'Compare all 8 SA supermarkets in seconds',
      SIZE / 2,
      fy + footerH * 0.71
    );
    ctx.restore();
  }

  ctx.restore(); // undo screen shake
}

/**
 * Renders one deterministic frame of FORMAT 3: "Price Drop" (1080x1350 4:5 sale clip).
 */
export function renderPriceDropFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const W = 1080;
  const H = 1350;
  const RED_BRIGHT = '#E11D2E';
  const RED_DEEP = '#B8101C';
  const SHADOW_RED = '#6F060F';
  const YELLOW = '#FFD800';
  const INK = '#111216';
  const WHITE = '#FFFFFF';

  const data = buildVideoComparisonData(item, 5);
  const frame = computePriceDropFrameState(data, tSec);

  ctx.save();
  ctx.translate(frame.shakeX, frame.shakeY);

  // 1. Rotating sale-red starburst rays + dark vignette
  ctx.fillStyle = RED_DEEP;
  ctx.fillRect(-30, -30, W + 60, H + 60);

  ctx.save();
  ctx.translate(W / 2, H * 0.52);
  ctx.rotate(frame.rayRotationRad);
  const rayCount = 40;
  const stepAngle = (Math.PI * 2) / rayCount;
  for (let i = 0; i < rayCount; i += 2) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 1400, i * stepAngle, (i + 1) * stepAngle);
    ctx.closePath();
    ctx.fillStyle = RED_BRIGHT;
    ctx.fill();
  }
  ctx.restore();

  const vig = ctx.createRadialGradient(W / 2, H * 0.48, 280, W / 2, H * 0.48, 860);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(38,0,4,0.56)');
  ctx.fillStyle = vig;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // 2. 0–0.8s: Yellow "THIS WEEK ONLY · ENDS [until]" chip + "PRICE DROP" headline
  if (frame.chipAlpha > 0.01) {
    const untilText = (data.validUntilLabel || 'THIS WEEK')
      .replace(/^valid\s+until\s+/i, '')
      .replace(/^prices\s+valid\s+until\s+/i, '')
      .trim()
      .toUpperCase();
    const chipLabel = `THIS WEEK ONLY · ENDS ${untilText}`;
    ctx.save();
    ctx.globalAlpha = frame.chipAlpha;
    ctx.translate(W / 2, 82);
    ctx.scale(frame.chipScale, frame.chipScale);
    ctx.font = `800 26px ${MONO_FONT}`;
    const chipW = Math.min(920, ctx.measureText(chipLabel).width + 68);
    const chipH = 56;
    ctx.fillStyle = SHADOW_RED;
    drawRoundedRect(ctx, -chipW / 2, -chipH / 2 + 8, chipW, chipH, 28);
    ctx.fill();
    ctx.fillStyle = YELLOW;
    drawRoundedRect(ctx, -chipW / 2, -chipH / 2, chipW, chipH, 28);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chipLabel, 0, 1);
    ctx.restore();
  }

  if (frame.titleAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.titleAlpha;
    ctx.translate(W / 2, 224);
    ctx.scale(frame.titleScale, frame.titleScale);
    ctx.font = `800 156px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = SHADOW_RED;
    ctx.fillText('PRICE DROP', 0, 12);
    ctx.fillStyle = WHITE;
    ctx.fillText('PRICE DROP', 0, 0);
    ctx.restore();
  }

  // 3. Left: Product image with soft drop shadow (no white card box) + CHEAPEST stamp
  if (frame.productAlpha > 0.01) {
    const px = 290;
    const py = 605 + frame.productOffsetY;
    const boxSize = 410;
    ctx.save();
    ctx.globalAlpha = frame.productAlpha;
    ctx.translate(px, py);
    ctx.scale(frame.productScale, frame.productScale);

    const hasImg =
      productImage &&
      productImage.complete &&
      productImage.naturalWidth > 0 &&
      productImage.naturalHeight > 0;
    if (hasImg && productImage) {
      const ratio = Math.min(
        boxSize / productImage.naturalWidth,
        boxSize / productImage.naturalHeight
      );
      const dw = productImage.naturalWidth * ratio;
      const dh = productImage.naturalHeight * ratio;
      const radius = Math.max(24, Math.round(Math.min(dw, dh) * 0.08));
      const roundedCanvas = getRoundedProductCanvas(productImage, dw, dh, radius);

      ctx.shadowColor = 'rgba(38, 0, 5, 0.58)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 20;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (roundedCanvas) {
        ctx.drawImage(roundedCanvas, -dw / 2, -dh / 2, dw, dh);
      } else {
        ctx.save();
        drawRoundedRect(ctx, -dw / 2, -dh / 2, dw, dh, radius);
        ctx.clip();
        ctx.drawImage(productImage, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }
    } else {
      ctx.shadowColor = 'rgba(38, 0, 5, 0.58)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 16;
      drawGbLogoMark(ctx, -135, -135, 270, '#141418', YELLOW, '#141418');
    }
    ctx.restore();

    if (frame.stampAlpha > 0.01) {
      drawRedCheapestStamp(
        ctx,
        'CHEAPEST',
        px,
        py + 125,
        frame.stampScale,
        frame.stampAlpha,
        '#E11D2E',
        42
      );
    }
  }

  // 4. Right: Swinging price tag on string + descending price drops
  if (frame.tagAlpha > 0.01) {
    const anchorX = 785;
    const anchorY = 290 + frame.tagOffsetY;
    ctx.save();
    ctx.globalAlpha = frame.tagAlpha;
    ctx.translate(anchorX, anchorY);
    ctx.rotate(frame.tagSwingRad);

    // String
    ctx.fillStyle = '#141418';
    ctx.fillRect(-3, 0, 6, 114);

    // Tag body anchored below string
    ctx.translate(0, 278);
    ctx.scale(frame.tagScale, frame.tagScale);
    const tw = 424;
    const th = 358;

    ctx.fillStyle = 'rgba(105, 6, 14, 0.65)';
    drawRoundedRect(ctx, -tw / 2, -th / 2 + 16, tw, th, 28);
    ctx.fill();

    ctx.shadowColor = 'rgba(24, 0, 3, 0.5)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = frame.isFinalWinner ? YELLOW : WHITE;
    drawRoundedRect(ctx, -tw / 2, -th / 2, tw, th, 28);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Eyelet hole
    ctx.fillStyle = RED_DEEP;
    ctx.beginPath();
    ctx.arc(0, -th / 2 + 34, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#141418';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Clipped slot window
    ctx.save();
    drawRoundedRect(ctx, -tw / 2 + 16, -th / 2 + 58, tw - 32, th - 80, 16);
    ctx.clip();

    const drawSlot = (slotIdx: number, offsetY: number, alpha: number) => {
      const slot = frame.slots[slotIdx];
      if (!slot || alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(0, offsetY + 18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `800 30px ${MONO_FONT}`;
      ctx.fillStyle = slot.isCheapest && frame.isFinalWinner ? '#7C0813' : '#4B5563';
      ctx.fillText(slot.storeLabel.toUpperCase(), 0, -68);

      ctx.font = `800 ${slot.isCheapest && frame.isFinalWinner ? 98 : 92}px ${DISPLAY_FONT}`;
      ctx.fillStyle = slot.isCheapest && frame.isFinalWinner ? '#C81020' : '#141418';
      ctx.fillText(slot.formattedPrice, 0, 8);

      const chipText = slot.isDearest
        ? 'DEAREST'
        : slot.diffFromDearest > 0
          ? slot.formattedDiff
          : 'CHEAPEST';
      ctx.font = `800 23px ${MONO_FONT}`;
      const cw = ctx.measureText(chipText).width + 38;
      const ch = 42;
      ctx.fillStyle = slot.isDearest
        ? '#FEE2E2'
        : slot.isCheapest && frame.isFinalWinner
          ? '#C81020'
          : '#FFF3B0';
      drawRoundedRect(ctx, -cw / 2, 68, cw, ch, 10);
      ctx.fill();
      ctx.fillStyle = slot.isDearest
        ? '#991B1B'
        : slot.isCheapest && frame.isFinalWinner
          ? WHITE
          : '#7C2D12';
      ctx.fillText(chipText, 0, 68 + ch / 2 + 1);
      ctx.restore();
    };

    if (frame.exitingIndex >= 0 && frame.slotTransitionU < 1) {
      const outY = easeOutCubic(frame.slotTransitionU) * 64;
      drawSlot(frame.exitingIndex, outY, 1 - frame.slotTransitionU);
    }
    if (frame.activeIndex >= 0) {
      const inY = (1 - easeOutCubic(frame.slotTransitionU)) * -58;
      drawSlot(frame.activeIndex, inY, Math.max(0.05, frame.slotTransitionU));
    }

    ctx.restore();
    ctx.restore();
  }

  // 5. 3–3.5s: "Save R[saving]" + "on [product name and size]"
  if (frame.savingAlpha > 0.01) {
    const saveText = formatVideoRand(frame.savingAmount);
    const fullLinePrefix = 'Save ';
    ctx.save();
    ctx.globalAlpha = frame.savingAlpha;
    ctx.translate(W / 2, 978);
    ctx.scale(frame.savingScale, frame.savingScale);
    ctx.font = `800 120px ${DISPLAY_FONT}`;
    const prefixW = ctx.measureText(fullLinePrefix).width;
    const numW = ctx.measureText(saveText).width;
    const startX = -(prefixW + numW) / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = SHADOW_RED;
    ctx.fillText(fullLinePrefix, startX, 10);
    ctx.fillText(saveText, startX + prefixW, 10);
    ctx.fillStyle = WHITE;
    ctx.fillText(fullLinePrefix, startX, 0);
    ctx.fillStyle = YELLOW;
    ctx.fillText(saveText, startX + prefixW, 0);
    ctx.restore();
  }

  if (frame.productLabelAlpha > 0.01) {
    const onProduct = `on ${data.productName}${data.sizeLabel ? ` ${data.sizeLabel}` : ''}`;
    ctx.save();
    ctx.globalAlpha = frame.productLabelAlpha;
    ctx.font = `700 35px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      onProduct,
      920,
      2
    );
    lines.forEach((line, idx) => {
      const ly = 1094 + frame.productLabelOffsetY + idx * 42;
      ctx.fillStyle = SHADOW_RED;
      ctx.fillText(line, W / 2, ly + 4);
      ctx.fillStyle = WHITE;
      ctx.fillText(line, W / 2, ly);
    });
    ctx.restore();
  }

  // 6. White flash on final drop
  if (frame.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frame.flashAlpha;
    ctx.fillStyle = WHITE;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.restore();
  }

  // 7. 4.1–5s: Black footer bar slides up
  if (frame.footerAlpha > 0.01) {
    const footerH = 158;
    const fy = H - footerH + frame.footerSlideY;
    ctx.save();
    ctx.globalAlpha = frame.footerAlpha;
    ctx.fillStyle = '#0D0E12';
    ctx.fillRect(-20, fy, W + 40, footerH + 20);
    ctx.fillStyle = 'rgba(255, 216, 0, 0.25)';
    ctx.fillRect(-20, fy, W + 40, 4);

    ctx.fillStyle = YELLOW;
    ctx.font = `800 40px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CONTENT_WEBSITE_URL, W / 2, fy + 62);

    ctx.fillStyle = '#E5E7EB';
    ctx.font = `700 23px ${DISPLAY_FONT}`;
    ctx.fillText('Compare all 8 SA supermarkets in seconds', W / 2, fy + 114);
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// Template 4: Keynote Reveal (1080×1920 · 9:16 TikTok / Reels · 5s)
// ============================================================================

const KEYNOTE_YELLOW = '#FFD60A';
const KEYNOTE_BG = '#09090A';
const KEYNOTE_RED = '#E53935';

function drawKeynoteStoreWord(count: number): string {
  if (count <= 1) return 'One deal.';
  if (count === 2) return 'Two prices.';
  if (count === 3) return 'Three prices.';
  return `${count} prices.`;
}

function drawKeynoteProductCard(
  ctx: CanvasRenderingContext2D,
  productImage: HTMLImageElement | null | undefined,
  productName: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  padRatio = 0.08
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const hasImg =
    productImage &&
    productImage.complete &&
    productImage.naturalWidth > 0 &&
    productImage.naturalHeight > 0;

  if (hasImg && productImage) {
    const padX = w * padRatio;
    const padY = h * padRatio;
    const availW = w - padX * 2;
    const availH = h - padY * 2;
    const ratio = Math.min(
      availW / productImage.naturalWidth,
      availH / productImage.naturalHeight
    );
    const dw = productImage.naturalWidth * ratio;
    const dh = productImage.naturalHeight * ratio;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;

    drawRoundedRect(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(8, radius - 4));
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(productImage, dx, dy, dw, dh);
  } else {
    const markSize = Math.min(w, h) * 0.42;
    drawGbLogoMark(
      ctx,
      x + (w - markSize) / 2,
      y + (h - markSize) / 2,
      markSize,
      '#111113',
      KEYNOTE_YELLOW,
      '#111113'
    );
    void productName;
  }
  ctx.restore();
}

function drawKeynoteCtaPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number,
  offsetY: number,
  darkVariant = false
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const py = y + offsetY;
  const r = h / 2;

  if (!darkVariant) {
    ctx.shadowColor = 'rgba(255, 214, 10, 0.35)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = KEYNOTE_YELLOW;
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#111113';
  }
  drawRoundedRect(ctx, x, py, w, h, r);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = darkVariant ? KEYNOTE_YELLOW : '#09090A';
  ctx.font = `800 ${Math.round(h * 0.35)}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(CONTENT_WEBSITE_URL, x + h * 0.48, py + h / 2 + 1);

  // Arrow circle on right
  const btnR = h * 0.34;
  const btnCx = x + w - h * 0.5;
  const btnCy = py + h / 2;
  ctx.fillStyle = darkVariant ? KEYNOTE_YELLOW : '#09090A';
  ctx.beginPath();
  ctx.arc(btnCx, btnCy, btnR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = darkVariant ? '#111113' : KEYNOTE_YELLOW;
  ctx.font = `900 ${Math.round(btnR * 1.15)}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('→', btnCx + 1, btnCy + 1);
  ctx.restore();
}

export function renderKeynoteRevealFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const W = 1080;
  const H = 1920;
  const t = Math.max(0, Math.min(5.0, tSec));
  const data = buildVideoComparisonData(item, 4);
  const displayLanes = data.lanes.slice(0, 3);
  const savingWhole = Math.max(0, Math.round(data.savingRand));
  const hasSaving = !data.isSingleShop && !data.allSamePrice && data.savingRand > 0;

  ctx.save();

  // 1. Deep near-black background + softly drifting warm amber corner glows
  ctx.fillStyle = KEYNOTE_BG;
  ctx.fillRect(0, 0, W, H);

  const drift = Math.sin(t * 0.85) * 42;
  const glowTop = ctx.createRadialGradient(
    W * 0.9 + drift,
    180 - drift * 0.5,
    40,
    W * 0.9 + drift,
    180 - drift * 0.5,
    720
  );
  glowTop.addColorStop(0, 'rgba(255, 196, 40, 0.22)');
  glowTop.addColorStop(1, 'rgba(255, 196, 40, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBot = ctx.createRadialGradient(
    W * 0.1 - drift * 0.7,
    H - 220 + drift * 0.4,
    40,
    W * 0.1 - drift * 0.7,
    H - 220 + drift * 0.4,
    680
  );
  glowBot.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
  glowBot.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glowBot;
  ctx.fillRect(0, 0, W, H);

  // 2. Top-left brand mark + tracked-out white caps
  const brandAlpha = easeOutCubic(progressBetween(t, 0.0, 0.35));
  ctx.save();
  ctx.globalAlpha = brandAlpha;
  drawGbLogoMark(ctx, 76, 86, 62, KEYNOTE_YELLOW, '#09090A', KEYNOTE_YELLOW);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 28px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('G R O C E R Y   B U D D Y   Z A', 158, 118);
  ctx.restore();

  // 3. Headline ("Same product." / "Two prices.") -> dissolves into giant yellow savings
  const dissolveOut = hasSaving ? easeOutCubic(progressBetween(t, 2.7, 3.15)) : 0;
  const line1In = easeOutCubic(progressBetween(t, 0.12, 0.55));
  const line2In = easeOutCubic(progressBetween(t, 0.32, 0.78));

  const headlineAlpha = 1 - dissolveOut;
  if (headlineAlpha > 0.01) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 104px ${DISPLAY_FONT}`;

    ctx.globalAlpha = line1In * headlineAlpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Same product.', 76, 206 + (1 - line1In) * 34 - dissolveOut * 18);

    ctx.globalAlpha = line2In * headlineAlpha;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(
      drawKeynoteStoreWord(displayLanes.length),
      76,
      320 + (1 - line2In) * 34 - dissolveOut * 18
    );
    ctx.restore();
  }

  // Savings reveal headline
  if (hasSaving && dissolveOut > 0.01) {
    const saveCountU = easeOutCubic(progressBetween(t, 2.85, 3.8));
    const shownSave = Math.round(savingWhole * saveCountU);
    const saveText = savingWhole > 0 ? `R${shownSave}` : formatVideoRand(data.savingRand * saveCountU);

    ctx.save();
    ctx.globalAlpha = dissolveOut;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = `700 40px ${DISPLAY_FONT}`;
    ctx.fillText('Shop smart and save', 76, 204 + (1 - dissolveOut) * 20);

    ctx.fillStyle = KEYNOTE_YELLOW;
    ctx.shadowColor = 'rgba(255, 214, 10, 0.38)';
    ctx.shadowBlur = 42;
    ctx.font = `900 168px ${DISPLAY_FONT}`;
    ctx.fillText(saveText, 72, 248 + (1 - dissolveOut) * 24);
    ctx.restore();
  }

  // 4. Floating white rounded-square product card with yellow halo glow
  const cardIn = easeOutBack(progressBetween(t, 0.32, 0.95), 1.35);
  const cardAlpha = easeOutCubic(progressBetween(t, 0.25, 0.65));
  const floatY = Math.sin(t * 2.1) * 7;
  const cardSize = displayLanes.length >= 3 ? 520 : 590;
  const cardX = (W - cardSize) / 2;
  const cardY = (displayLanes.length >= 3 ? 470 : 495) + (1 - cardIn) * 60 + floatY;

  ctx.save();
  ctx.globalAlpha = cardAlpha;
  const halo = ctx.createRadialGradient(
    W / 2,
    cardY + cardSize / 2,
    cardSize * 0.22,
    W / 2,
    cardY + cardSize / 2,
    cardSize * 0.78
  );
  halo.addColorStop(0, 'rgba(255, 214, 10, 0.30)');
  halo.addColorStop(1, 'rgba(255, 214, 10, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, cardY - 120, W, cardSize + 240);

  const scale = 0.9 + 0.1 * Math.min(1.04, cardIn);
  ctx.translate(W / 2, cardY + cardSize / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(cardY + cardSize / 2));
  drawKeynoteProductCard(ctx, productImage, data.productName, cardX, cardY, cardSize, cardSize, 46);
  ctx.restore();

  // Subtle product caption beneath card
  ctx.save();
  ctx.globalAlpha = cardAlpha * 0.85;
  ctx.fillStyle = '#E4E4E7';
  ctx.font = `700 32px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const nameLine = wrapCanvasTextLines(
    (s) => ctx.measureText(s).width,
    data.sizeLabel ? `${data.productName} · ${data.sizeLabel}` : data.productName,
    900,
    1
  )[0];
  ctx.fillText(nameLine || data.productName, W / 2, cardY + cardSize + 24);
  ctx.restore();

  // 5. Frosted-glass price cards sliding up -> winner turns solid yellow with light sweep
  const cardsStartY = cardY + cardSize + 92;
  const rowH = displayLanes.length >= 3 ? 132 : 162;
  const rowGap = displayLanes.length >= 3 ? 18 : 24;
  const revealU = easeOutCubic(progressBetween(t, 2.45, 2.9));
  const countU = easeOutCubic(progressBetween(t, 0.9, 2.35));

  displayLanes.forEach((lane, idx) => {
    const slideIn = easeOutCubic(progressBetween(t, 0.75 + idx * 0.16, 1.35 + idx * 0.16));
    const y = cardsStartY + idx * (rowH + rowGap) + (1 - slideIn) * 44;
    const x = 76;
    const cw = W - 152;
    const isWinner = lane.isCheapest && !data.allSamePrice;
    const winFill = isWinner ? revealU : 0;
    const dimLoser = !isWinner && !data.allSamePrice ? revealU * 0.42 : 0;

    ctx.save();
    ctx.globalAlpha = slideIn * (1 - dimLoser);

    // Card fill (frosted glass -> solid #FFD60A for winner)
    drawRoundedRect(ctx, x, y, cw, rowH, 28);
    if (winFill > 0.02) {
      ctx.fillStyle = `rgba(255, 255, 255, 0.08)`;
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = slideIn * winFill;
      ctx.fillStyle = KEYNOTE_YELLOW;
      ctx.shadowColor = 'rgba(255, 214, 10, 0.35)';
      ctx.shadowBlur = 32;
      drawRoundedRect(ctx, x, y, cw, rowH, 28);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
    }

    ctx.strokeStyle =
      winFill > 0.4 ? KEYNOTE_YELLOW : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, x, y, cw, rowH, 28);
    ctx.stroke();

    // Diagonal light-sweep across winner card
    if (isWinner && t >= 2.55 && t <= 3.35) {
      const sweepU = progressBetween(t, 2.55, 3.35);
      const sx = x - 180 + sweepU * (cw + 360);
      ctx.save();
      drawRoundedRect(ctx, x, y, cw, rowH, 28);
      ctx.clip();
      const grad = ctx.createLinearGradient(sx, y, sx + 150, y + rowH);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.52)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, rowH);
      ctx.restore();
    }

    // Store name
    const textInk = winFill > 0.45 ? '#09090A' : '#FFFFFF';
    ctx.fillStyle = textInk;
    ctx.font = `800 ${displayLanes.length >= 3 ? 40 : 46}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lane.storeLabel, x + 40, y + rowH / 2 - (isWinner || lane.gapRand > 0 ? 12 : 0));

    // Pills ("CHEAPEST" on winner, "+Rxx.xx" on dearer)
    if (isWinner && revealU > 0.1) {
      const pop = easeOutBack(progressBetween(t, 2.6, 2.95), 2.1);
      ctx.save();
      ctx.translate(x + 40 + 78, y + rowH / 2 + 28);
      ctx.scale(pop, pop);
      ctx.fillStyle = KEYNOTE_RED;
      drawRoundedRect(ctx, -78, -17, 156, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 18px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CHEAPEST', 0, 1);
      ctx.restore();
    } else if (!isWinner && lane.gapRand > 0 && revealU > 0.1) {
      ctx.save();
      ctx.globalAlpha = slideIn * revealU;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      drawRoundedRect(ctx, x + 40, y + rowH / 2 + 12, 148, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#F4F4F5';
      ctx.font = `800 20px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${lane.formattedGap}`, x + 114, y + rowH / 2 + 29);
      ctx.restore();
    }

    // Counting price on right
    const shownPrice = lane.price * countU;
    ctx.fillStyle = textInk;
    ctx.font = `900 ${displayLanes.length >= 3 ? 48 : 58}px ${MONO_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatVideoRand(shownPrice), x + cw - 40, y + rowH / 2 + 2);

    ctx.restore();
  });

  // 6. Small text below cards: "14% less than the dearest"
  if (hasSaving && data.savingPct > 0) {
    const pctAlpha = easeOutCubic(progressBetween(t, 2.75, 3.25));
    const lastY = cardsStartY + displayLanes.length * (rowH + rowGap);
    ctx.save();
    ctx.globalAlpha = pctAlpha;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `700 32px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${data.savingPct}% less than the dearest`, W / 2, lastY + 18);
    ctx.restore();
  }

  // 7. Bottom yellow rounded pill CTA
  const ctaU = easeOutCubic(progressBetween(t, 3.1, 3.65));
  drawKeynoteCtaPill(ctx, 76, H - 196, W - 152, 112, ctaU, (1 - ctaU) * 44, false);

  ctx.restore();
}

// ============================================================================
// Template 5: Bento Grid (1080×1080 · 1:1 IG / FB · 5s)
// ============================================================================

export function renderBentoGridFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const W = 1080;
  const H = 1080;
  const t = Math.max(0, Math.min(5.0, tSec));
  const data = buildVideoComparisonData(item, 3);
  const displayLanes = data.lanes.slice(0, 2);
  const savingWhole = Math.max(0, Math.round(data.savingRand));
  const hasSaving = !data.isSingleShop && !data.allSamePrice && data.savingRand > 0;

  ctx.save();

  // Light grey Apple bento background
  ctx.fillStyle = '#EDEDF0';
  ctx.fillRect(0, 0, W, H);

  // Subtle continuous camera push-in
  const camScale = 1 + 0.03 * (t / 5.0);
  ctx.translate(W / 2, H / 2);
  ctx.scale(camScale, camScale);
  ctx.translate(-W / 2, -H / 2);

  const pad = 42;
  const gap = 22;
  const leftW = 528;
  const rightX = pad + leftW + gap;
  const rightW = W - rightX - pad;
  const totalH = H - pad * 2;

  const drawTile = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    enterU: number,
    radius = 34
  ) => {
    const sc = 0.94 + 0.06 * Math.min(1.03, enterU);
    ctx.save();
    ctx.globalAlpha = clamp01(enterU);
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(sc, sc);
    ctx.translate(-(x + w / 2), -(y + h / 2));

    ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = fill;
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.restore();
  };

  // LEFT TALL TILE
  const leftU = easeOutBack(progressBetween(t, 0.0, 0.55), 1.25);
  drawTile(pad, pad, leftW, totalH, '#FFFFFF', leftU, 36);

  ctx.save();
  ctx.globalAlpha = clamp01(leftU);
  drawGbLogoMark(ctx, pad + 36, pad + 36, 52, KEYNOTE_YELLOW, '#111113', KEYNOTE_YELLOW);
  ctx.fillStyle = '#111113';
  ctx.font = `800 22px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GROCERY BUDDY ZA', pad + 102, pad + 62);

  // Headline
  ctx.font = `900 56px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText("Who's cheapest", pad + 36, pad + 122);
  ctx.fillText('this week?', pad + 36, pad + 184);

  // Floating product card over soft yellow glow
  const prodSize = 408;
  const prodX = pad + (leftW - prodSize) / 2;
  const prodY = pad + 278 + Math.sin(t * 2.2) * 5;
  const halo = ctx.createRadialGradient(
    pad + leftW / 2,
    prodY + prodSize / 2,
    60,
    pad + leftW / 2,
    prodY + prodSize / 2,
    250
  );
  halo.addColorStop(0, 'rgba(255, 214, 10, 0.36)');
  halo.addColorStop(1, 'rgba(255, 214, 10, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(pad + 10, prodY - 40, leftW - 20, prodSize + 80);

  drawKeynoteProductCard(ctx, productImage, data.productName, prodX, prodY, prodSize, prodSize, 32);

  // Product name + yellow size pill
  ctx.fillStyle = '#111113';
  ctx.font = `800 28px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLines = wrapCanvasTextLines(
    (s) => ctx.measureText(s).width,
    data.productName,
    leftW - 72,
    2
  );
  titleLines.forEach((line, i) => {
    ctx.fillText(line, pad + 36, prodY + prodSize + 24 + i * 34);
  });

  if (data.sizeLabel) {
    const pillY = prodY + prodSize + 28 + titleLines.length * 34;
    ctx.font = `800 20px ${MONO_FONT}`;
    const pillW = Math.max(88, ctx.measureText(data.sizeLabel).width + 32);
    ctx.fillStyle = KEYNOTE_YELLOW;
    drawRoundedRect(ctx, pad + 36, pillY, pillW, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#111113';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.sizeLabel, pad + 36 + pillW / 2, pillY + 20);
  }

  // Black pill CTA at bottom of left tile
  drawKeynoteCtaPill(ctx, pad + 32, pad + totalH - 96, leftW - 64, 68, clamp01(leftU), 0, true);
  ctx.restore();

  // RIGHT COLUMN: store tiles + bottom yellow YOU SAVE tile
  const tileCount = displayLanes.length + 1;
  const tileH = Math.floor((totalH - gap * (tileCount - 1)) / tileCount);
  const countU = easeOutCubic(progressBetween(t, 0.7, 2.25));
  const flipU = easeOutCubic(progressBetween(t, 2.4, 2.85));

  displayLanes.forEach((lane, idx) => {
    const ty = pad + idx * (tileH + gap);
    const enterU = easeOutBack(progressBetween(t, 0.22 + idx * 0.16, 0.78 + idx * 0.16), 1.25);
    const isWinner = lane.isCheapest && !data.allSamePrice;
    const isFlippedWinner = isWinner && flipU > 0.35;
    const bgColor = isFlippedWinner
      ? '#111113'
      : !isWinner && !data.allSamePrice && flipU > 0.35
        ? '#E4E4E7'
        : '#FFFFFF';

    drawTile(rightX, ty, rightW, tileH, bgColor, enterU, 34);

    ctx.save();
    ctx.globalAlpha = clamp01(enterU) * (!isWinner && !data.allSamePrice ? 1 - flipU * 0.28 : 1);

    // Store caps label
    ctx.fillStyle = isFlippedWinner ? 'rgba(255, 255, 255, 0.75)' : '#52525B';
    ctx.font = `800 26px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(lane.storeLabel.toUpperCase(), rightX + 36, ty + 34);

    // Red CHEAPEST pill on winner, grey +gap pill on dearer
    if (isWinner && flipU > 0.1) {
      const pop = easeOutBack(progressBetween(t, 2.55, 2.9), 2.1);
      ctx.save();
      ctx.translate(rightX + rightW - 108, ty + 48);
      ctx.scale(pop, pop);
      ctx.fillStyle = KEYNOTE_RED;
      drawRoundedRect(ctx, -74, -18, 148, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 18px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CHEAPEST', 0, 1);
      ctx.restore();
    } else if (!isWinner && lane.gapRand > 0 && flipU > 0.1) {
      ctx.save();
      ctx.globalAlpha = clamp01(enterU) * flipU;
      ctx.fillStyle = '#D4D4D8';
      drawRoundedRect(ctx, rightX + rightW - 168, ty + 30, 134, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#27272A';
      ctx.font = `800 18px ${MONO_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${lane.formattedGap}`, rightX + rightW - 101, ty + 49);
      ctx.restore();
    }

    // Big price counting up
    const shownPrice = lane.price * countU;
    ctx.fillStyle = isFlippedWinner ? KEYNOTE_YELLOW : '#111113';
    ctx.font = `900 84px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(formatVideoRand(shownPrice), rightX + 34, ty + tileH - 36);
    ctx.restore();
  });

  // BOTTOM YELLOW "YOU SAVE" TILE
  const saveY = pad + displayLanes.length * (tileH + gap);
  const saveEnterU = easeOutBack(progressBetween(t, 0.55, 1.1), 1.25);
  drawTile(rightX, saveY, rightW, tileH, KEYNOTE_YELLOW, saveEnterU, 34);

  ctx.save();
  ctx.globalAlpha = clamp01(saveEnterU);
  ctx.fillStyle = '#111113';
  ctx.font = `800 24px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(hasSaving ? 'YOU SAVE' : 'BEST PRICE', rightX + 36, saveY + 34);

  const saveCountU = easeOutCubic(progressBetween(t, 2.45, 3.5));
  const saveDisplay = hasSaving
    ? savingWhole > 0
      ? `R${Math.round(savingWhole * saveCountU)}`
      : formatVideoRand(data.savingRand * saveCountU)
    : formatVideoRand(data.minPrice * countU);

  ctx.font = `900 96px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(saveDisplay, rightX + 34, saveY + tileH * 0.54);

  ctx.font = `700 24px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    hasSaving && data.savingPct > 0
      ? `${data.savingPct}% less than the dearest`
      : `${data.cheapestStoreLabel} · This week`,
    rightX + 36,
    saveY + tileH - 32
  );

  // Small circular progress ring on right side of yellow tile
  const ringCx = rightX + rightW - 86;
  const ringCy = saveY + tileH * 0.5;
  const ringR = 46;
  ctx.strokeStyle = 'rgba(17, 17, 19, 0.16)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const targetFrac = hasSaving ? Math.max(0.08, Math.min(1, data.savingPct / 100)) : 1;
  const ringFrac = targetFrac * saveCountU;
  ctx.strokeStyle = '#111113';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringFrac);
  ctx.stroke();

  ctx.fillStyle = '#111113';
  ctx.font = `900 22px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    hasSaving ? `${Math.round(data.savingPct * saveCountU)}%` : 'TOP',
    ringCx,
    ringCy + 1
  );
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// Template 6: Spotlight Split (1920×1080 · 16:9 YT / X / FB · 5s)
// ============================================================================

export function renderSpotlightSplitFrame(
  ctx: CanvasRenderingContext2D,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null
): void {
  const W = 1920;
  const H = 1080;
  const t = Math.max(0, Math.min(5.0, tSec));
  const data = buildVideoComparisonData(item, 3);
  const hasSaving = !data.isSingleShop && !data.allSamePrice && data.savingRand > 0;

  ctx.save();

  // Deep near-black studio background with warm golden ambient glow on the right
  ctx.fillStyle = KEYNOTE_BG;
  ctx.fillRect(0, 0, W, H);

  const glowX = W * 0.72 + Math.sin(t * 0.7) * 40;
  const glowY = H * 0.52 + Math.cos(t * 0.6) * 24;
  const glow = ctx.createRadialGradient(glowX, glowY, 80, glowX, glowY, 760);
  glow.addColorStop(0, 'rgba(255, 214, 10, 0.24)');
  glow.addColorStop(0.55, 'rgba(245, 158, 11, 0.08)');
  glow.addColorStop(1, 'rgba(9, 9, 10, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Top-left brand mark
  const brandIn = easeOutCubic(progressBetween(t, 0.0, 0.35));
  ctx.save();
  ctx.globalAlpha = brandIn;
  drawGbLogoMark(ctx, 88, 70, 56, KEYNOTE_YELLOW, '#09090A', KEYNOTE_YELLOW);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 26px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('G R O C E R Y   B U D D Y   Z A', 162, 99);
  ctx.restore();

  // LEFT: large white rounded product card (~1/3 of frame width = 620px)
  const cardW = 620;
  const cardH = 740;
  const cardX = 88;
  const cardY = 186 + Math.sin(t * 1.9) * 8;
  const cardIn = easeOutBack(progressBetween(t, 0.12, 0.78), 1.3);

  ctx.save();
  ctx.globalAlpha = clamp01(cardIn);
  const sc = 0.92 + 0.08 * Math.min(1.03, cardIn);
  ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
  ctx.scale(sc, sc);
  ctx.translate(-(cardX + cardW / 2), -(cardY + cardH / 2));
  drawKeynoteProductCard(ctx, productImage, data.productName, cardX, cardY, cardW, cardH, 48, 0.07);
  ctx.restore();

  // RIGHT: Title + size · winning shop, giant glowing yellow price, compare line, CTA pill
  const rightX = cardX + cardW + 96;
  const rightMaxW = W - rightX - 96;
  const textIn = easeOutCubic(progressBetween(t, 0.3, 0.85));

  ctx.save();
  ctx.globalAlpha = textIn;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const labelText = [
    data.sizeLabel ? `${data.productName}, ${data.sizeLabel}` : data.productName,
    data.cheapestStoreLabel,
  ]
    .filter(Boolean)
    .join(' · ');

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 58px ${DISPLAY_FONT}`;
  const titleLines = wrapCanvasTextLines(
    (s) => ctx.measureText(s).width,
    labelText,
    rightMaxW,
    2
  );
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, rightX, 240 + (1 - textIn) * 28 + idx * 72);
  });

  // Giant glowing yellow price
  const priceY = 240 + titleLines.length * 72 + 48;
  const priceU = easeOutCubic(progressBetween(t, 0.55, 2.0));
  const shownPrice = data.minPrice * priceU;

  ctx.save();
  ctx.fillStyle = KEYNOTE_YELLOW;
  ctx.shadowColor = 'rgba(255, 214, 10, 0.52)';
  ctx.shadowBlur = 58;
  ctx.font = `900 184px ${MONO_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(formatVideoRand(shownPrice), rightX - 4, priceY);
  ctx.restore();

  // Comparison / savings row
  const metaY = priceY + 228;
  const metaIn = easeOutCubic(progressBetween(t, 1.85, 2.4));
  ctx.save();
  ctx.globalAlpha = metaIn;
  if (hasSaving) {
    const others = data.lanes
      .filter((l) => !l.isCheapest)
      .slice(0, 2)
      .map((l) => `${l.storeLabel} ${l.formattedPrice}`)
      .join('  ·  ');

    ctx.fillStyle = KEYNOTE_RED;
    drawRoundedRect(ctx, rightX, metaY, 174, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 21px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHEAPEST', rightX + 87, metaY + 23);

    ctx.fillStyle = '#D4D4D8';
    ctx.font = `700 32px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      `Save ${formatVideoRand(data.savingRand)} (${data.savingPct}% less)`,
      rightX + 196,
      metaY + 23
    );

    if (others) {
      ctx.fillStyle = '#A1A1AA';
      ctx.font = `600 28px ${MONO_FONT}`;
      ctx.textBaseline = 'top';
      ctx.fillText(others, rightX, metaY + 68);
    }
  } else {
    ctx.fillStyle = '#D4D4D8';
    ctx.font = `700 32px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      data.validUntilLabel || 'Compare all 8 SA supermarkets in seconds',
      rightX,
      metaY
    );
  }
  ctx.restore();

  // Bottom CTA pill
  const ctaU = easeOutCubic(progressBetween(t, 2.4, 3.0));
  drawKeynoteCtaPill(ctx, rightX, H - 208, 650, 96, ctaU, (1 - ctaU) * 32, false);

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// Template 7: Basket Story (1080×1920 · 20s · Shorts / Reels / TikTok)
// ============================================================================

export const BASKET_STORY_MIN_ITEMS = 3;
export const BASKET_STORY_MAX_ITEMS = 5;
export const BASKET_STORY_HOOK_SEC = 2.2;
export const BASKET_STORY_TOTAL_SEC = 2.8;
export const BASKET_STORY_CTA_SEC = 2.0;

export interface BasketStoryEntry {
  id: string;
  name: string;
  sizeLabel: string;
  price: number;
  formattedPrice: string;
  shopLabel: string;
  category: CategoryKey;
  storeCount: number;
  highestPrice: number;
  savings: number;
  isBraai?: boolean;
}

export interface BasketStoryData {
  entries: BasketStoryEntry[];
  total: number;
  formattedTotal: string;
  totalSavings: number;
  personality: string;
  shopsLabel: string;
  validUntilLabel: string;
}

export type BasketStyle = 'keynote' | 'material' | 'wrapped' | 'receipt';

export interface BasketStoryContext {
  items: ContentSpecialItem[];
  images?: Map<string, HTMLImageElement | null>;
  style?: BasketStyle;
  readyPromise?: Promise<Map<string, HTMLImageElement | null>>;
}

export type BasketStoryScene = 'hook' | 'item' | 'total' | 'cta';

export interface BasketStoryFrameState {
  scene: BasketStoryScene;
  itemIndex: number;
  sceneProgress: number;
  prevTotal: number;
  runningTotal: number;
  displayRunning: number;
  displayTotal: number;
}

export function computeBasketSavings(
  item: Pick<ContentSpecialItem, 'lowestPrice' | 'highestPrice' | 'stores'>
): {storeCount: number; highestPrice: number; savings: number} {
  const storeCount = item.stores.length;
  const maxFromStores =
    storeCount > 0 ? Math.max(...item.stores.map((s) => s.price)) : 0;
  const highestPrice = round2(Math.max(item.highestPrice, maxFromStores));
  const lowestPrice = round2(item.lowestPrice);
  const diff = round2(highestPrice - lowestPrice);
  const savings = storeCount >= 2 && diff > 0 ? diff : 0;
  return {storeCount, highestPrice, savings};
}

export function pickBasketPersonality(
  entries: ReadonlyArray<
    Pick<BasketStoryEntry, 'category' | 'shopLabel'> & {isBraai?: boolean}
  >
): string {
  if (entries.length === 0) return 'The All-Rounder';

  const threshold = Math.max(2, Math.ceil(entries.length * 0.5));
  let braaiCount = 0;
  let staplesCount = 0;
  let breakfastCount = 0;
  const uniqueShops = new Set<string>();

  for (const e of entries) {
    if (e.isBraai || e.category === 'meat' || e.category === 'outdoor') {
      braaiCount += 1;
    }
    if (e.category === 'pantry') {
      staplesCount += 1;
    }
    if (e.category === 'dairy' || e.category === 'bakery') {
      breakfastCount += 1;
    }
    const shop = e.shopLabel.trim();
    if (shop) uniqueShops.add(shop);
  }

  if (braaiCount >= threshold) return 'The Braai Legend';
  if (staplesCount >= threshold) return 'The Pantry Planner';
  if (breakfastCount >= threshold) return 'The Breakfast Club';
  if (uniqueShops.size >= 3) return 'The Shop-Hopper';
  if (uniqueShops.size === 1) return 'The One-Stop Shopper';
  return 'The All-Rounder';
}

export function buildBasketStoryData(
  items: ContentSpecialItem[]
): BasketStoryData | null {
  if (items.length < BASKET_STORY_MIN_ITEMS) {
    return null;
  }

  const picked = items.slice(0, BASKET_STORY_MAX_ITEMS);
  const entries: BasketStoryEntry[] = picked.map((item) => {
    const cheapestShop =
      item.cheapestStores[0] ??
      [...item.stores].sort((a, b) => a.price - b.price)[0];
    const price = round2(item.lowestPrice);
    const {storeCount, highestPrice, savings} = computeBasketSavings(item);
    return {
      id: item.id,
      name: item.productName,
      sizeLabel: item.sizeLabel || '',
      price,
      formattedPrice: formatVideoRand(price),
      shopLabel: cheapestShop?.storeLabel || 'Special',
      category: item.category,
      storeCount,
      highestPrice,
      savings,
      isBraai: item.isBraai,
    };
  });

  const total = round2(entries.reduce((sum, entry) => sum + entry.price, 0));
  const totalSavings = round2(
    entries.reduce((sum, entry) => sum + entry.savings, 0)
  );
  const personality = pickBasketPersonality(entries);
  const uniqueShops: string[] = [];
  for (const entry of entries) {
    if (entry.shopLabel && !uniqueShops.includes(entry.shopLabel)) {
      uniqueShops.push(entry.shopLabel);
    }
  }
  const headShops = uniqueShops.slice(0, 3).join(' · ');
  const extraShops = uniqueShops.length - 3;
  const shopsLabel = extraShops > 0 ? `${headShops} +${extraShops}` : headShops;
  const validUntilLabel =
    picked.find((it) => it.validUntilLabel.trim())?.validUntilLabel.trim() || '';

  return {
    entries,
    total,
    formattedTotal: formatVideoRand(total),
    totalSavings,
    personality,
    shopsLabel,
    validUntilLabel,
  };
}

export interface PickBasketStoryOptions {
  includeBulkPacks?: boolean;
}

const BULK_PACK_SIZE_RE =
  /\b\d+\s*[x×]\s*\d+(?:\.\d+)?\s*(?:g|kg|ml|l|pack|s|pk|rolls?|tabs?|caps?)?\b/i;

export function isBulkPackItem(
  item: Pick<ContentSpecialItem, 'lowestPrice' | 'sizeLabel'>
): boolean {
  if (item.lowestPrice > 400) return true;
  if (item.lowestPrice > 250 && BULK_PACK_SIZE_RE.test(item.sizeLabel || '')) {
    return true;
  }
  return false;
}

export function pickBasketStoryItems(
  items: ContentSpecialItem[],
  shuffle = 0,
  isCached?: (item: ContentSpecialItem) => boolean,
  pinned: ContentSpecialItem[] = [],
  options?: PickBasketStoryOptions
): ContentSpecialItem[] {
  const includeBulkPacks = Boolean(options?.includeBulkPacks);

  // Pinned items always come first in user click order and bypass realism/alcohol filters.
  const pinnedOut: ContentSpecialItem[] = [];
  const pinnedIds = new Set<string>();
  for (const p of pinned) {
    if (!p || pinnedIds.has(p.id)) continue;
    pinnedIds.add(p.id);
    pinnedOut.push(p);
    if (pinnedOut.length >= BASKET_STORY_MAX_ITEMS) {
      return pinnedOut;
    }
  }

  const remainingSlots = BASKET_STORY_MAX_ITEMS - pinnedOut.length;
  const seenFirstWords = new Set<string>();
  const deduped: ContentSpecialItem[] = [];

  for (const item of items) {
    if (pinnedIds.has(item.id)) continue;
    if (item.isAlcohol || item.lowestPrice < 5) continue;
    if (!includeBulkPacks && isBulkPackItem(item)) continue;
    const firstWord =
      item.productName
        .trim()
        .toLowerCase()
        .split(/\s+/)[0]
        ?.replace(/[^a-z0-9]/g, '') || item.id.toLowerCase();
    if (seenFirstWords.has(firstWord)) continue;
    seenFirstWords.add(firstWord);
    deduped.push(item);
  }

  const withPhotos = deduped.filter(
    (item) => (item.imageCandidates[0]?.explicitImages?.length ?? 0) > 0
  );
  const basePool =
    withPhotos.length >= remainingSlots ? withPhotos : deduped;

  if (basePool.length === 0) return pinnedOut;

  const pool = isCached
    ? [
        ...basePool.filter((item) => isCached(item)),
        ...basePool.filter((item) => !isCached(item)),
      ]
    : basePool;

  const normalizedShuffle = Number.isFinite(shuffle)
    ? Math.max(0, Math.floor(shuffle))
    : 0;
  const start = (normalizedShuffle * remainingSlots) % pool.length;
  const fillCount = Math.min(remainingSlots, pool.length);
  const out: ContentSpecialItem[] = [...pinnedOut];
  for (let i = 0; i < fillCount; i += 1) {
    out.push(pool[(start + i) % pool.length]);
  }
  return out;
}

export function computeBasketStoryFrameState(
  entries: BasketStoryEntry[],
  tSec: number,
  duration = 20
): BasketStoryFrameState {
  const n = entries.length;
  const basketTotal = round2(entries.reduce((sum, e) => sum + e.price, 0));
  const t = Math.max(0, Math.min(duration, tSec));

  if (n === 0) {
    return {
      scene: 'hook',
      itemIndex: -1,
      sceneProgress: progressBetween(t, 0, Math.min(duration, BASKET_STORY_HOOK_SEC)),
      prevTotal: 0,
      runningTotal: 0,
      displayRunning: 0,
      displayTotal: 0,
    };
  }

  const hookEnd = BASKET_STORY_HOOK_SEC;
  const itemsWindow = Math.max(
    0.1,
    duration - BASKET_STORY_HOOK_SEC - BASKET_STORY_TOTAL_SEC - BASKET_STORY_CTA_SEC
  );
  const itemsEnd = hookEnd + itemsWindow;
  const totalEnd = itemsEnd + BASKET_STORY_TOTAL_SEC;
  const itemSlot = itemsWindow / n;

  if (t < hookEnd) {
    return {
      scene: 'hook',
      itemIndex: -1,
      sceneProgress: progressBetween(t, 0, hookEnd),
      prevTotal: 0,
      runningTotal: 0,
      displayRunning: 0,
      displayTotal: basketTotal,
    };
  }

  if (t < itemsEnd) {
    const rawIdx = Math.floor((t - hookEnd) / itemSlot + 1e-9);
    const itemIndex = Math.max(0, Math.min(n - 1, rawIdx));
    const slotStart = hookEnd + itemIndex * itemSlot;
    const sceneProgress = progressBetween(t, slotStart, slotStart + itemSlot);
    const prevTotal = round2(
      entries.slice(0, itemIndex).reduce((sum, e) => sum + e.price, 0)
    );
    const runningTotal = round2(prevTotal + entries[itemIndex].price);
    const displayRunning = round2(
      prevTotal +
        (runningTotal - prevTotal) * easeOutCubic(clamp01(sceneProgress / 0.25))
    );
    return {
      scene: 'item',
      itemIndex,
      sceneProgress,
      prevTotal,
      runningTotal,
      displayRunning,
      displayTotal: runningTotal,
    };
  }

  if (t < totalEnd) {
    const sceneProgress = progressBetween(t, itemsEnd, totalEnd);
    const countU = easeOutCubic(clamp01(sceneProgress / 0.6));
    return {
      scene: 'total',
      itemIndex: n - 1,
      sceneProgress,
      prevTotal: 0,
      runningTotal: basketTotal,
      displayRunning: basketTotal,
      displayTotal: round2(basketTotal * countU),
    };
  }

  return {
    scene: 'cta',
    itemIndex: n - 1,
    sceneProgress: progressBetween(t, totalEnd, duration),
    prevTotal: 0,
    runningTotal: basketTotal,
    displayRunning: basketTotal,
    displayTotal: basketTotal,
  };
}

const BASKET_W = 1080;
const BASKET_H = 1920;
const BASKET_INK = '#141414';
const BASKET_YELLOW = '#FFD800';
const BASKET_PAPER = '#FAFAF7';
const BASKET_RED = '#D61F56';
const BASKET_GRAY = '#52525B';
const BASKET_PAL = ['#FFD800', '#38D68B', '#FF6B5E', '#4DA3FF', '#B58CFF'] as const;
const BASKET_TONE = ['#FFF1A8', '#C4F3D8', '#FFD5CF', '#CFE5FF', '#E5D9FF'] as const;
const BASKET_GRAD: ReadonlyArray<readonly [string, string]> = [
  ['#FF3D7F', '#FF9A00'],
  ['#00C2A8', '#2B5BFF'],
  ['#FF5E3A', '#FF2E93'],
  ['#7A3CFF', '#00C8FF'],
  ['#00C46A', '#E8E000'],
];

function basketHash(k: number, j: number): number {
  const x = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function basketTx(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  f: string,
  col: string | CanvasGradient,
  al?: CanvasTextAlign,
  mw?: number
): void {
  ctx.font = f;
  ctx.fillStyle = col;
  ctx.textAlign = al || 'center';
  if (mw) ctx.fillText(s, x, y, mw);
  else ctx.fillText(s, x, y);
  ctx.textAlign = 'center';
}

function basketLg(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  a: string,
  b: string
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

function basketGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  col: string,
  a: number
): void {
  ctx.save();
  ctx.globalAlpha = a;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, `${col}00`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
}

function basketBp(
  ctx: CanvasRenderingContext2D,
  v: number,
  x: number,
  y: number,
  big: number,
  col: string | CanvasGradient,
  al?: CanvasTextAlign,
  fv?: number
): void {
  const [a0, b0] = Math.max(0, fv == null ? v : fv)
    .toFixed(2)
    .split('.');
  const [a, b] = Math.max(0, v).toFixed(2).split('.');
  const sm = big * 0.45;
  const f = (q: number) => `900 ${q}px ${DISPLAY_FONT}`;
  ctx.font = f(sm);
  const w1 = ctx.measureText('R').width + big * 0.03;
  const w3 = ctx.measureText('.' + b0).width;
  ctx.font = f(big);
  const w2 = ctx.measureText(a0).width;
  const tw = w1 + w2 + w3;
  const x0 = al === 'left' ? x : al === 'right' ? x - tw : x - tw / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = col;
  ctx.font = f(sm);
  ctx.fillText('R', x0, y - big * 0.4);
  ctx.font = f(big);
  ctx.fillText(a, x0 + w1, y);
  ctx.font = f(sm);
  ctx.fillText('.' + b, x0 + w1 + w2, y - big * 0.4);
  ctx.textAlign = 'center';
}

function basketConfetti(
  ctx: CanvasRenderingContext2D,
  age: number,
  cols: readonly string[]
): void {
  if (age <= 0) return;
  for (let k = 0; k < 90; k += 1) {
    const a = -Math.PI / 2 + (basketHash(k, 1) - 0.5) * 2.6;
    const sp = 600 + basketHash(k, 2) * 1100;
    const x = 540 + Math.cos(a) * sp * age;
    const y = 1050 + Math.sin(a) * sp * age + 900 * age * age;
    const al = clamp01(1.6 - age * 0.6);
    if (al <= 0) continue;
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(x, y);
    ctx.rotate(basketHash(k, 3) * 6 + age * (6 + basketHash(k, 5) * 8));
    ctx.fillStyle = cols[k % cols.length];
    const z = 14 + basketHash(k, 4) * 20;
    ctx.fillRect(-z / 2, -z / 4, z, z / 2);
    ctx.restore();
  }
}

function basketShopsLine(data: BasketStoryData): string {
  return data.shopsLabel ? `Lowest found at ${data.shopsLabel}` : 'Lowest prices found';
}

function basketFooterLine(data: BasketStoryData): string {
  const validPrefix = data.validUntilLabel.trim()
    ? `${data.validUntilLabel.trim().replace(/\.+$/, '')}. `
    : '';
  return `${validPrefix}Prices change, check the app.`;
}

function basketBar(
  ctx: CanvasRenderingContext2D,
  s: BasketStoryFrameState,
  n: number,
  dark: boolean,
  h = 10
): void {
  const g = 12;
  const w = (960 - g * (n - 1)) / n;
  for (let k = 0; k < n; k += 1) {
    const x = 60 + k * (w + g);
    ctx.fillStyle = dark ? 'rgba(255,255,255,.22)' : 'rgba(20,20,20,.15)';
    drawRoundedRect(ctx, x, 70, w, h, h / 2);
    ctx.fill();
    const f = k < s.itemIndex ? 1 : k === s.itemIndex ? s.sceneProgress : 0;
    if (f > 0) {
      ctx.fillStyle = dark ? '#fff' : BASKET_INK;
      drawRoundedRect(ctx, x, 70, w * f, h, h / 2);
      ctx.fill();
    }
  }
}

function basketChip(
  ctx: CanvasRenderingContext2D,
  s: BasketStoryFrameState,
  x: number,
  y: number,
  bg: string,
  fg: string,
  e: BasketStoryEntry
): void {
  const p = (s.sceneProgress - 0.12) / 0.3;
  if (p <= 0 || p >= 1) return;
  const yy =
    y -
    50 * easeOutCubic(Math.min(p / 0.5, 1)) +
    (p > 0.6 ? ((p - 0.6) / 0.4) * 60 : 0);
  const sc = 0.7 + 0.3 * easeOutBack(Math.min(p / 0.25, 1));
  ctx.save();
  ctx.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
  ctx.translate(x, yy);
  ctx.scale(sc, sc);
  ctx.fillStyle = bg;
  drawRoundedRect(ctx, -135, -45, 270, 90, 45);
  ctx.fill();
  basketTx(ctx, `+${formatVideoRand(e.price)}`, 0, 20, `900 50px ${DISPLAY_FONT}`, fg);
  ctx.restore();
}

interface BasketCutoutResult {
  source: CanvasImageSource;
  width: number;
  height: number;
  knockedOut: boolean;
}

const basketCutoutCache = new WeakMap<HTMLImageElement, BasketCutoutResult>();

function trimCanvasAlphaBounds(
  work: HTMLCanvasElement,
  px: Uint8ClampedArray,
  cw: number,
  ch: number
): {canvas: HTMLCanvasElement; width: number; height: number} {
  let minX = cw;
  let minY = ch;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < ch; y += 1) {
    const row = y * cw;
    for (let x = 0; x < cw; x += 1) {
      if (px[(row + x) * 4 + 3] > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return {canvas: work, width: cw, height: ch};
  }
  const pad = 2;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(cw - 1, maxX + pad);
  maxY = Math.min(ch - 1, maxY + pad);
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw >= cw - 6 && bh >= ch - 6) {
    return {canvas: work, width: cw, height: ch};
  }
  const out = document.createElement('canvas');
  out.width = bw;
  out.height = bh;
  const oCtx = out.getContext('2d');
  if (!oCtx) return {canvas: work, width: cw, height: ch};
  oCtx.drawImage(work, minX, minY, bw, bh, 0, 0, bw, bh);
  return {canvas: out, width: bw, height: bh};
}

function getBasketProductCutout(img: HTMLImageElement): BasketCutoutResult | null {
  const nw = img.naturalWidth || img.width || 0;
  const nh = img.naturalHeight || img.height || 0;
  if (nw <= 0 || nh <= 0) return null;

  if (typeof document === 'undefined') {
    return {source: img, width: nw, height: nh, knockedOut: true};
  }

  const cached = basketCutoutCache.get(img);
  if (cached) return cached;

  const maxSide = 720;
  const workScale = Math.max(nw, nh) > maxSide ? maxSide / Math.max(nw, nh) : 1;
  const cw = Math.max(1, Math.round(nw * workScale));
  const ch = Math.max(1, Math.round(nh * workScale));

  const work = document.createElement('canvas');
  work.width = cw;
  work.height = ch;
  const wCtx = work.getContext('2d');
  if (!wCtx) {
    const fallback: BasketCutoutResult = {
      source: img,
      width: nw,
      height: nh,
      knockedOut: false,
    };
    basketCutoutCache.set(img, fallback);
    return fallback;
  }

  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = 'high';
  wCtx.drawImage(img, 0, 0, cw, ch);

  let imgData: ImageData;
  try {
    imgData = wCtx.getImageData(0, 0, cw, ch);
  } catch {
    const fallback: BasketCutoutResult = {
      source: img,
      width: nw,
      height: nh,
      knockedOut: false,
    };
    basketCutoutCache.set(img, fallback);
    return fallback;
  }

  const px = imgData.data;
  const totalPixels = cw * ch;

  const borderIndices: number[] = [];
  for (let x = 0; x < cw; x += 1) {
    borderIndices.push(x);
    if (ch > 1) borderIndices.push((ch - 1) * cw + x);
  }
  for (let y = 1; y < ch - 1; y += 1) {
    borderIndices.push(y * cw);
    if (cw > 1) borderIndices.push(y * cw + (cw - 1));
  }

  let transparentBorder = 0;
  const lightR: number[] = [];
  const lightG: number[] = [];
  const lightB: number[] = [];

  for (let i = 0; i < borderIndices.length; i += 1) {
    const off = borderIndices[i] * 4;
    if (px[off + 3] < 245) {
      transparentBorder += 1;
      continue;
    }
    const r = px[off];
    const g = px[off + 1];
    const b = px[off + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (minC >= 208 && maxC - minC <= 30) {
      lightR.push(r);
      lightG.push(g);
      lightB.push(b);
    }
  }

  // Already has transparent cutout (e.g. PNG with alpha channel)
  if (transparentBorder >= borderIndices.length * 0.25) {
    const cropped = trimCanvasAlphaBounds(work, px, cw, ch);
    const res: BasketCutoutResult = {
      source: cropped.canvas,
      width: cropped.width,
      height: cropped.height,
      knockedOut: true,
    };
    basketCutoutCache.set(img, res);
    return res;
  }

  // Non-studio background: fall back to smooth rounded edges
  if (lightR.length < borderIndices.length * 0.55) {
    const fallback: BasketCutoutResult = {
      source: img,
      width: nw,
      height: nh,
      knockedOut: false,
    };
    basketCutoutCache.set(img, fallback);
    return fallback;
  }

  lightR.sort((a, b) => a - b);
  lightG.sort((a, b) => a - b);
  lightB.sort((a, b) => a - b);
  const mid = Math.floor(lightR.length / 2);
  const bgR = lightR[mid];
  const bgG = lightG[mid];
  const bgB = lightB[mid];
  const bgLuma = (bgR + bgG + bgB) / 3;

  const bgMask = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number, refLuma: number): boolean => {
    const off = idx * 4;
    if (px[off + 3] < 245) return true;
    const r = px[off];
    const g = px[off + 1];
    const b = px[off + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (minC < 198 || maxC - minC > 28) return false;
    const diff = Math.max(Math.abs(r - bgR), Math.abs(g - bgG), Math.abs(b - bgB));
    if (diff > 28) return false;
    const luma = (r + g + b) / 3;
    return Math.abs(luma - refLuma) <= 18;
  };

  for (let i = 0; i < borderIndices.length; i += 1) {
    const idx = borderIndices[i];
    if (bgMask[idx] === 0 && isBgPixel(idx, bgLuma)) {
      bgMask[idx] = 1;
      queue[tail] = idx;
      tail += 1;
    }
  }

  while (head < tail) {
    const curr = queue[head];
    head += 1;
    const off = curr * 4;
    const currLuma = (px[off] + px[off + 1] + px[off + 2]) / 3;
    const cx = curr % cw;
    const cy = (curr - cx) / cw;

    if (cx > 0) {
      const ni = curr - 1;
      if (bgMask[ni] === 0 && isBgPixel(ni, currLuma)) {
        bgMask[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cx + 1 < cw) {
      const ni = curr + 1;
      if (bgMask[ni] === 0 && isBgPixel(ni, currLuma)) {
        bgMask[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cy > 0) {
      const ni = curr - cw;
      if (bgMask[ni] === 0 && isBgPixel(ni, currLuma)) {
        bgMask[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cy + 1 < ch) {
      const ni = curr + cw;
      if (bgMask[ni] === 0 && isBgPixel(ni, currLuma)) {
        bgMask[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }

  if (tail < Math.max(8, totalPixels * 0.01) || tail > totalPixels * 0.96) {
    const fallback: BasketCutoutResult = {
      source: img,
      width: nw,
      height: nh,
      knockedOut: false,
    };
    basketCutoutCache.set(img, fallback);
    return fallback;
  }

  for (let i = 0; i < totalPixels; i += 1) {
    if (bgMask[i] === 1) {
      px[i * 4 + 3] = 0;
    }
  }

  for (let y = 1; y < ch - 1; y += 1) {
    const row = y * cw;
    for (let x = 1; x < cw - 1; x += 1) {
      const i = row + x;
      if (bgMask[i] === 1) continue;
      let bgNeighbors = 0;
      if (bgMask[i - 1]) bgNeighbors += 1;
      if (bgMask[i + 1]) bgNeighbors += 1;
      if (bgMask[i - cw]) bgNeighbors += 1;
      if (bgMask[i + cw]) bgNeighbors += 1;
      if (bgNeighbors === 0) continue;

      const off = i * 4;
      const r = px[off];
      const g = px[off + 1];
      const b = px[off + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat <= 40 && dist < 80) {
        const aNorm = clamp01((dist - 16) / 64);
        const targetA = Math.round(px[off + 3] * aNorm);
        px[off + 3] = targetA;
        if (targetA > 0 && aNorm > 0.08 && aNorm < 0.99) {
          px[off] = Math.max(0, Math.min(255, Math.round((r - (1 - aNorm) * bgR) / aNorm)));
          px[off + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - aNorm) * bgG) / aNorm)));
          px[off + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - aNorm) * bgB) / aNorm)));
        }
      } else {
        const mult = bgNeighbors >= 3 ? 0.6 : bgNeighbors === 2 ? 0.78 : 0.9;
        px[off + 3] = Math.round(px[off + 3] * mult);
      }
    }
  }

  wCtx.putImageData(imgData, 0, 0);

  const cropped = trimCanvasAlphaBounds(work, px, cw, ch);
  const res: BasketCutoutResult = {
    source: cropped.canvas,
    width: cropped.width,
    height: cropped.height,
    knockedOut: true,
  };
  basketCutoutCache.set(img, res);
  return res;
}

export interface DominantColourResult {
  r: number;
  g: number;
  b: number;
  h: number;
  s: number;
  l: number;
  hex: string;
}

const WRAPPED_BRAND_FALLBACK: DominantColourResult = {
  r: 176,
  g: 132,
  b: 38,
  h: 41,
  s: 0.48,
  l: 0.42,
  hex: '#B08426',
};

const basketDominantColourCache = new WeakMap<
  HTMLImageElement,
  DominantColourResult
>();

function rgbToHsl(r: number, g: number, b: number): {h: number; s: number; l: number} {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return {h: 0, s: 0, l};
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return {h: h * 60, s, l};
}

function hslToRgb(h: number, s: number, l: number): {r: number; g: number; b: number} {
  const hn = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return {r: v, g: v, b: v};
  }
  const hue2rgb = (p: number, q: number, t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hslToHex(h: number, s: number, l: number): string {
  const {r, g, b} = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

export function getDominantColour(imageData: {
  data: Uint8ClampedArray | number[];
  width: number;
  height: number;
}): DominantColourResult {
  const {data, width, height} = imageData;
  const totalPixels = Math.min(
    width * height,
    Math.floor(data.length / 4)
  );
  if (totalPixels <= 0) return WRAPPED_BRAND_FALLBACK;

  const stride = Math.max(1, Math.floor(totalPixels / 1800));
  const bucketCount = 24;
  const weights = new Float64Array(bucketCount);
  const sumR = new Float64Array(bucketCount);
  const sumG = new Float64Array(bucketCount);
  const sumB = new Float64Array(bucketCount);
  let totalWeight = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const off = p * 4;
    const a = data[off + 3];
    if (a < 180) continue;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (minC > 228 || maxC < 22) continue;

    const {h, s, l} = rgbToHsl(r, g, b);
    if (l > 0.9 || l < 0.08 || s < 0.14) continue;

    const weight = s * Math.max(0.15, 1 - Math.abs(l - 0.48) * 1.4);
    const bucket = Math.min(
      bucketCount - 1,
      Math.floor((((h % 360) + 360) % 360) / (360 / bucketCount))
    );
    weights[bucket] += weight;
    sumR[bucket] += r * weight;
    sumG[bucket] += g * weight;
    sumB[bucket] += b * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return WRAPPED_BRAND_FALLBACK;
  }

  let bestIdx = 0;
  let bestWeight = -1;
  for (let i = 0; i < bucketCount; i += 1) {
    if (weights[i] > bestWeight) {
      bestWeight = weights[i];
      bestIdx = i;
    }
  }

  const r = Math.round(sumR[bestIdx] / bestWeight);
  const g = Math.round(sumG[bestIdx] / bestWeight);
  const b = Math.round(sumB[bestIdx] / bestWeight);
  const {h, s, l} = rgbToHsl(r, g, b);
  return {
    r,
    g,
    b,
    h: Math.round(h),
    s: round2(Math.min(0.5, Math.max(0.22, s))),
    l: round2(l),
    hex: rgbToHex(r, g, b),
  };
}

function getCachedBasketDominantColour(
  img: HTMLImageElement | null | undefined
): DominantColourResult {
  if (!img) return WRAPPED_BRAND_FALLBACK;
  const cached = basketDominantColourCache.get(img);
  if (cached) return cached;
  if (typeof document === 'undefined') return WRAPPED_BRAND_FALLBACK;

  try {
    const cutout = getBasketProductCutout(img);
    const src = cutout?.source ?? img;
    const sw = cutout?.width ?? (img.naturalWidth || img.width || 0);
    const sh = cutout?.height ?? (img.naturalHeight || img.height || 0);
    if (sw <= 0 || sh <= 0) {
      basketDominantColourCache.set(img, WRAPPED_BRAND_FALLBACK);
      return WRAPPED_BRAND_FALLBACK;
    }
    const sampleSize = 48;
    const work = document.createElement('canvas');
    work.width = sampleSize;
    work.height = sampleSize;
    const wCtx = work.getContext('2d');
    if (!wCtx) {
      basketDominantColourCache.set(img, WRAPPED_BRAND_FALLBACK);
      return WRAPPED_BRAND_FALLBACK;
    }
    wCtx.drawImage(src, 0, 0, sampleSize, sampleSize);
    const imgData = wCtx.getImageData(0, 0, sampleSize, sampleSize);
    const dominant = getDominantColour(imgData);
    basketDominantColourCache.set(img, dominant);
    return dominant;
  } catch {
    basketDominantColourCache.set(img, WRAPPED_BRAND_FALLBACK);
    return WRAPPED_BRAND_FALLBACK;
  }
}

export function prepareBasketImage(img: HTMLImageElement): void {
  if (!img) return;
  getBasketProductCutout(img);
  getCachedBasketDominantColour(img);
}

function drawBasketCardPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  padRatio = 0.08
): boolean {
  if (!img) return false;
  const cutout = getBasketProductCutout(img);
  if (!cutout) return false;
  const {source, width: iw, height: ih, knockedOut} = cutout;
  if (iw <= 0 || ih <= 0) return false;

  const padX = w * padRatio;
  const padY = h * padRatio;
  const boxW = Math.max(1, w - padX * 2);
  const boxH = Math.max(1, h - padY * 2);
  const scale = Math.min(boxW / iw, boxH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (!knockedOut) {
    drawRoundedRect(ctx, dx, dy, dw, dh, Math.min(dw, dh) * 0.16);
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, dx, dy, dw, dh);
  ctx.restore();
  return true;
}

function drawBasketMaterialBlobs(
  ctx: CanvasRenderingContext2D,
  pc: string,
  a: number,
  tSec: number
): void {
  ctx.globalAlpha = a;
  ctx.fillStyle = pc;
  ctx.beginPath();
  ctx.arc(930 + Math.sin(tSec) * 30, 260, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(90, 1500 + Math.cos(tSec) * 30, 300, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function basketWrappedGrad(
  ctx: CanvasRenderingContext2D,
  i: number
): CanvasGradient {
  const pair = BASKET_GRAD[((i % 5) + 5) % 5];
  return basketLg(ctx, 0, 0, BASKET_W, BASKET_H, pair[0], pair[1]);
}

function drawBasketStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  k: number,
  rot: number
): void {
  ctx.beginPath();
  for (let j = 0; j < k * 2; j += 1) {
    const a = rot + (j * Math.PI) / k;
    const d = j % 2 ? r * 0.84 : r;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (j === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function basketShadowText(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  f: string,
  col: string,
  mw?: number,
  o = 6
): void {
  basketTx(ctx, s, x + o, y + o, f, BASKET_INK, undefined, mw);
  basketTx(ctx, s, x, y, f, col, undefined, mw);
}

function drawBasketMarqueeBand(
  ctx: CanvasRenderingContext2D,
  y: number,
  rot: number,
  txt: string,
  bg: string,
  fg: string,
  dir: number,
  tSec: number
): void {
  ctx.save();
  ctx.translate(540, y);
  ctx.rotate(rot);
  ctx.fillStyle = bg;
  ctx.fillRect(-900, -52, 1800, 104);
  ctx.font = `900 54px ${DISPLAY_FONT}`;
  const w = Math.max(1, ctx.measureText(txt).width);
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  const off = (((tSec * dir * 180) % w) + w) % w;
  for (let x = -900 - off; x < 900; x += w) {
    ctx.fillText(txt, x, 19);
  }
  ctx.restore();
  ctx.textAlign = 'center';
}

function drawBasketGiantOutline(
  ctx: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  a: number
): void {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `900 1250px ${DISPLAY_FONT}`;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10;
  ctx.textAlign = 'left';
  ctx.strokeText(t, x, y);
  ctx.restore();
}

export type BasketSceneRenderer = (
  ctx: CanvasRenderingContext2D,
  state: BasketStoryFrameState,
  data: BasketStoryData,
  images: Map<string, HTMLImageElement | null> | undefined,
  tSec: number
) => void;

export interface BasketStyleRenderers {
  item: BasketSceneRenderer;
  hook: BasketSceneRenderer;
  total: BasketSceneRenderer;
  cta: BasketSceneRenderer;
}

/* ===== KEYNOTE: dark, spotlight, glass ===== */
export const KEYNOTE: BasketStyleRenderers = {
  item(ctx, s, data, images, tSec) {
    const e = data.entries[s.itemIndex];
    const n = data.entries.length;
    const u = easeOutCubic(s.sceneProgress / 0.2);
    const pc = BASKET_PAL[s.itemIndex % 5];

    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    basketGlow(ctx, 540 + Math.sin(tSec) * 70, 700, 980, pc, 0.5 * u);
    basketBar(ctx, s, n, true, 6);
    drawGbLogoMark(ctx, 60, 110, 72, BASKET_YELLOW, BASKET_INK, BASKET_YELLOW);

    ctx.save();
    ctx.globalAlpha = u;
    ctx.translate(540, 690 + Math.sin(tSec * 2.2) * 10 + (1 - u) * 120);
    const sc = 0.8 + 0.2 * easeOutBack(s.sceneProgress / 0.25);
    ctx.scale(sc, sc);
    ctx.fillStyle = basketLg(
      ctx,
      0,
      -300,
      0,
      300,
      'rgba(255,255,255,.22)',
      'rgba(255,255,255,.04)'
    );
    drawRoundedRect(ctx, -300, -300, 600, 600, 110);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.3)';
    ctx.lineWidth = 3;
    ctx.stroke();
    basketGlow(ctx, 0, 0, 260, pc, 0.6);

    const img = images?.get(e.id) ?? null;
    if (!drawBasketCardPhoto(ctx, img, -298, -298, 596, 596, 108, 0.08)) {
      drawGbLogoMark(ctx, -140, -140, 280, pc, BASKET_INK, pc);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(540, 1040);
    ctx.scale(1, 0.14);
    basketGlow(ctx, 0, 0, 380, pc, 0.7 * u);
    ctx.restore();

    ctx.globalAlpha = u;
    ctx.font = `700 64px ${DISPLAY_FONT}`;
    const lines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      e.name,
      900,
      2
    );
    lines.forEach((l, k) =>
      basketTx(ctx, l, 540, 1170 + k * 76, `700 64px ${DISPLAY_FONT}`, '#fff')
    );
    if (e.sizeLabel) {
      basketTx(
        ctx,
        e.sizeLabel,
        540,
        1170 + lines.length * 76,
        `500 36px ${DISPLAY_FONT}`,
        'rgba(255,255,255,.55)',
        undefined,
        920
      );
    }
    ctx.globalAlpha = 1;

    const pp = easeOutBack((s.sceneProgress - 0.08) / 0.3);
    const v = e.price * easeOutCubic((s.sceneProgress - 0.08) / 0.32);
    ctx.save();
    ctx.translate(540, 1480);
    ctx.scale(0.8 + 0.2 * pp, 0.8 + 0.2 * pp);
    ctx.globalAlpha = clamp01(pp);
    ctx.translate(-540, -1480);
    basketBp(
      ctx,
      v,
      540,
      1560,
      230,
      basketLg(ctx, 0, 1390, 0, 1560, '#fff', pc),
      'center',
      e.price
    );
    ctx.restore();

    ctx.globalAlpha = clamp01((s.sceneProgress - 0.35) / 0.15);
    basketTx(
      ctx,
      `Lowest at ${e.shopLabel}`,
      540,
      1640,
      `600 38px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.7)',
      undefined,
      940
    );
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255,255,255,.08)';
    drawRoundedRect(ctx, 60, 1700, 960, 120, 60);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    basketTx(
      ctx,
      'Basket',
      110,
      1772,
      `600 36px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.6)',
      'left'
    );
    basketTx(
      ctx,
      formatVideoRand(s.displayRunning),
      970,
      1776,
      `800 60px ${DISPLAY_FONT}`,
      '#fff',
      'right'
    );
    basketChip(ctx, s, 810, 1660, pc, BASKET_INK, e);
  },

  hook(ctx, s, data, _images, tSec) {
    const n = data.entries.length;
    const u = easeOutCubic(s.sceneProgress / 0.35);

    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    basketGlow(
      ctx,
      540,
      1000,
      1100,
      BASKET_YELLOW,
      0.28 + 0.06 * Math.sin(tSec * 3)
    );
    drawGbLogoMark(
      ctx,
      BASKET_W / 2 - 70,
      230,
      140,
      BASKET_YELLOW,
      BASKET_INK,
      BASKET_YELLOW
    );

    ctx.globalAlpha = u;
    basketTx(
      ctx,
      `${n} products.`,
      540,
      660 + (1 - u) * 40,
      `700 120px ${DISPLAY_FONT}`,
      '#fff',
      undefined,
      980
    );
    basketTx(
      ctx,
      'One basket.',
      540,
      800 + (1 - u) * 40,
      `700 120px ${DISPLAY_FONT}`,
      basketLg(ctx, 0, 710, 0, 800, '#fff', BASKET_YELLOW),
      undefined,
      980
    );
    ctx.globalAlpha = 1;

    const k = easeOutBack((s.sceneProgress - 0.25) / 0.5);
    ctx.save();
    ctx.translate(540, 1150);
    ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    ctx.globalAlpha = clamp01(k);
    basketBp(
      ctx,
      data.total,
      0,
      0,
      230,
      basketLg(ctx, 0, -170, 0, 0, '#fff', BASKET_YELLOW),
      'center'
    );
    ctx.restore();

    ctx.globalAlpha = clamp01((s.sceneProgress - 0.5) / 0.3);
    basketTx(
      ctx,
      'Lowest prices we found. Watch till the end.',
      540,
      1300,
      `500 44px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.75)',
      undefined,
      1000
    );
    ctx.globalAlpha = 1;
  },

  total(ctx, s, data) {
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    basketGlow(ctx, 540, 950, 1000, BASKET_YELLOW, 0.3);

    ctx.globalAlpha = clamp01(s.sceneProgress / 0.15);
    basketTx(
      ctx,
      'Basket total',
      540,
      680,
      `600 48px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.6)'
    );

    const x0 = -200 + s.sceneProgress * 1700;
    const g = ctx.createLinearGradient(x0 - 300, 0, x0 + 300, 0);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.5, BASKET_YELLOW);
    g.addColorStop(1, '#fff');
    basketBp(ctx, s.displayTotal, 540, 980, 260, g, 'center', data.total);

    basketTx(
      ctx,
      `${data.entries.length} products`,
      540,
      1090,
      `600 54px ${DISPLAY_FONT}`,
      '#fff'
    );
    basketTx(
      ctx,
      basketShopsLine(data),
      540,
      1170,
      `600 44px ${DISPLAY_FONT}`,
      BASKET_YELLOW,
      undefined,
      940
    );
    basketTx(
      ctx,
      basketFooterLine(data),
      540,
      1700,
      `500 32px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.5)',
      undefined,
      960
    );
    ctx.globalAlpha = 1;
  },

  cta(ctx, s) {
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    basketGlow(ctx, 540, 560, 700, BASKET_YELLOW, 0.35);

    const k = easeOutBack(s.sceneProgress * 3);
    ctx.save();
    ctx.translate(540, 560);
    ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    drawGbLogoMark(ctx, -100, -100, 200, BASKET_YELLOW, BASKET_INK, BASKET_YELLOW);
    ctx.restore();

    ctx.globalAlpha = clamp01(s.sceneProgress * 3);
    basketTx(
      ctx,
      'Compare your whole list',
      540,
      900,
      `700 84px ${DISPLAY_FONT}`,
      '#fff',
      undefined,
      1000
    );
    basketTx(
      ctx,
      'free in the app',
      540,
      1000,
      `700 84px ${DISPLAY_FONT}`,
      BASKET_YELLOW
    );

    ctx.fillStyle = '#fff';
    drawRoundedRect(ctx, 150, 1130, 780, 120, 60);
    ctx.fill();
    basketTx(
      ctx,
      CONTENT_WEBSITE_URL,
      540,
      1208,
      `800 52px ${MONO_FONT}`,
      BASKET_INK,
      undefined,
      720
    );
    basketTx(
      ctx,
      'Grocery Buddy ZA',
      540,
      1400,
      `600 44px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.6)'
    );
    ctx.globalAlpha = 1;
  },
};

/* ===== MATERIAL: tonal colour, big price, pill indicator ===== */
export const MATERIAL: BasketStyleRenderers = {
  item(ctx, s, data, images, tSec) {
    const e = data.entries[s.itemIndex];
    const n = data.entries.length;
    const u = easeOutCubic(s.sceneProgress / 0.2);
    const pc = BASKET_PAL[s.itemIndex % 5];

    ctx.fillStyle = s.itemIndex ? BASKET_TONE[(s.itemIndex - 1) % 5] : BASKET_PAPER;
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    ctx.save();
    ctx.beginPath();
    ctx.arc(540, 900, easeOutCubic(s.sceneProgress / 0.3) * 1700, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = BASKET_TONE[s.itemIndex % 5];
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    ctx.restore();

    drawBasketMaterialBlobs(ctx, pc, 0.5, tSec);

    const g = 14;
    const dw = 18;
    const cw = 18 + 46 * easeOutCubic(s.sceneProgress / 0.15);
    const tw = (n - 1) * (dw + g) + cw;
    let x = 540 - tw / 2;
    for (let k = 0; k < n; k += 1) {
      const w = k === s.itemIndex ? cw : dw;
      ctx.fillStyle = k <= s.itemIndex ? BASKET_INK : 'rgba(20,20,20,.22)';
      drawRoundedRect(ctx, x, 64, w, 18, 9);
      ctx.fill();
      x += w + g;
    }

    drawGbLogoMark(ctx, 60, 110, 76, BASKET_INK, pc, BASKET_INK);

    ctx.save();
    ctx.globalAlpha = u;
    ctx.translate(540, 660);
    ctx.rotate((1 - u) * -0.12);
    const sc = 0.7 + 0.3 * easeOutBack(s.sceneProgress / 0.25);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(20,20,20,.22)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = '#fff';
    drawRoundedRect(ctx, -340, -340, 680, 680, 200);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    const img = images?.get(e.id) ?? null;
    if (!drawBasketCardPhoto(ctx, img, -340, -340, 680, 680, 200, 0.08)) {
      ctx.fillStyle = pc;
      ctx.beginPath();
      ctx.arc(0, 0, 225, 0, Math.PI * 2);
      ctx.fill();
      drawGbLogoMark(ctx, -130, -130, 260, BASKET_INK, pc, BASKET_INK);
    }
    ctx.restore();

    ctx.globalAlpha = u;
    ctx.font = `800 62px ${DISPLAY_FONT}`;
    const lines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      e.name,
      920,
      2
    );
    lines.forEach((l, k) =>
      basketTx(ctx, l, 80, 1130 + k * 72, `800 62px ${DISPLAY_FONT}`, BASKET_INK, 'left')
    );
    if (e.sizeLabel) {
      basketTx(
        ctx,
        e.sizeLabel,
        80,
        1130 + lines.length * 72,
        `600 36px ${DISPLAY_FONT}`,
        BASKET_GRAY,
        'left',
        920
      );
    }
    ctx.globalAlpha = 1;

    const pp = easeOutBack((s.sceneProgress - 0.08) / 0.3);
    const v = e.price * easeOutCubic((s.sceneProgress - 0.08) / 0.32);
    ctx.save();
    ctx.globalAlpha = clamp01(pp);
    ctx.translate(80, 1360);
    ctx.scale(0.85 + 0.15 * pp, 0.85 + 0.15 * pp);
    basketBp(ctx, v, 0, 60, 250, BASKET_INK, 'left', e.price);
    ctx.restore();

    ctx.globalAlpha = clamp01((s.sceneProgress - 0.35) / 0.15);
    ctx.font = `700 36px ${DISPLAY_FONT}`;
    const sw = Math.min(920, ctx.measureText(`at ${e.shopLabel}`).width + 96);
    ctx.fillStyle = BASKET_INK;
    drawRoundedRect(ctx, 80, 1470, sw, 84, 42);
    ctx.fill();
    ctx.fillStyle = pc;
    ctx.beginPath();
    ctx.arc(124, 1512, 14, 0, Math.PI * 2);
    ctx.fill();
    basketTx(
      ctx,
      `at ${e.shopLabel}`,
      152,
      1524,
      `700 36px ${DISPLAY_FONT}`,
      '#fff',
      'left',
      sw - 96
    );
    ctx.globalAlpha = 1;

    ctx.fillStyle = BASKET_INK;
    drawRoundedRect(ctx, 60, 1690, 960, 130, 65);
    ctx.fill();
    ctx.fillStyle = BASKET_YELLOW;
    ctx.beginPath();
    ctx.arc(130, 1755, 48, 0, Math.PI * 2);
    ctx.fill();
    drawGbLogoMark(ctx, 104, 1729, 52, BASKET_INK, BASKET_YELLOW, BASKET_INK);
    basketTx(ctx, 'Basket', 210, 1748, `700 40px ${DISPLAY_FONT}`, '#fff', 'left');
    basketTx(
      ctx,
      `${s.itemIndex + 1}${s.itemIndex ? ' items' : ' item'}`,
      210,
      1790,
      `500 28px ${DISPLAY_FONT}`,
      'rgba(255,255,255,.6)',
      'left'
    );
    basketTx(
      ctx,
      formatVideoRand(s.displayRunning),
      980,
      1776,
      `800 64px ${DISPLAY_FONT}`,
      '#fff',
      'right'
    );
    basketChip(ctx, s, 810, 1640, BASKET_YELLOW, BASKET_INK, e);
  },

  hook(ctx, s, data, _images, tSec) {
    const n = data.entries.length;
    ctx.fillStyle = BASKET_PAPER;
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    drawBasketMaterialBlobs(ctx, BASKET_YELLOW, 0.6, tSec);
    drawGbLogoMark(ctx, 80, 200, 120, BASKET_INK, BASKET_YELLOW, BASKET_INK);

    basketTx(
      ctx,
      `${n} products.`,
      80,
      650,
      `800 140px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left',
      920
    );
    ctx.font = `800 140px ${DISPLAY_FONT}`;
    const mw = ctx.measureText('One basket.').width;
    const barW = (mw + 20) * easeOutCubic((s.sceneProgress - 0.15) / 0.35);
    if (barW > 0.5) {
      ctx.fillStyle = BASKET_YELLOW;
      drawRoundedRect(ctx, 70, 712, Math.min(940, barW), 84, 14);
      ctx.fill();
    }
    basketTx(
      ctx,
      'One basket.',
      80,
      800,
      `800 140px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left',
      920
    );

    const k = easeOutBack((s.sceneProgress - 0.3) / 0.5);
    ctx.save();
    ctx.globalAlpha = clamp01(k);
    ctx.translate(80, 1200);
    ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
    basketBp(ctx, data.total, 0, 0, 260, BASKET_INK, 'left');
    ctx.restore();

    ctx.globalAlpha = clamp01((s.sceneProgress - 0.5) / 0.3);
    basketTx(
      ctx,
      'Lowest prices we found. Watch till the end.',
      80,
      1320,
      `600 44px ${DISPLAY_FONT}`,
      BASKET_GRAY,
      'left',
      920
    );
    ctx.globalAlpha = 1;
  },

  total(ctx, s, data) {
    ctx.fillStyle = BASKET_YELLOW;
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(950, 250, 380, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(60, 1450, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = clamp01(s.sceneProgress / 0.15);
    basketTx(
      ctx,
      'Basket total',
      80,
      620,
      `700 54px ${DISPLAY_FONT}`,
      'rgba(20,20,20,.7)',
      'left'
    );
    basketBp(ctx, s.displayTotal, 80, 960, 300, BASKET_INK, 'left', data.total);
    basketTx(
      ctx,
      `${data.entries.length} products`,
      80,
      1080,
      `800 60px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left'
    );
    basketTx(
      ctx,
      basketShopsLine(data),
      80,
      1160,
      `600 42px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left',
      920
    );
    basketTx(
      ctx,
      basketFooterLine(data),
      80,
      1700,
      `500 32px ${DISPLAY_FONT}`,
      'rgba(20,20,20,.65)',
      'left',
      920
    );
    ctx.globalAlpha = 1;

    basketConfetti(ctx, s.sceneProgress * 2.8, [
      BASKET_INK,
      '#fff',
      BASKET_RED,
      BASKET_PAL[3],
      BASKET_PAL[1],
    ]);
  },

  cta(ctx, s, _data, _images, tSec) {
    ctx.fillStyle = BASKET_PAPER;
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    drawBasketMaterialBlobs(ctx, BASKET_YELLOW, 0.6, tSec);

    const k = easeOutBack(s.sceneProgress * 3);
    ctx.save();
    ctx.translate(140, 420);
    ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    drawGbLogoMark(ctx, -80, -80, 160, BASKET_INK, BASKET_YELLOW, BASKET_INK);
    ctx.restore();

    ctx.globalAlpha = clamp01(s.sceneProgress * 3);
    basketTx(
      ctx,
      'Compare your',
      80,
      780,
      `800 100px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left',
      920
    );
    basketTx(
      ctx,
      'whole list',
      80,
      890,
      `800 100px ${DISPLAY_FONT}`,
      BASKET_INK,
      'left',
      920
    );
    basketTx(
      ctx,
      'free in the app',
      80,
      1010,
      `800 84px ${DISPLAY_FONT}`,
      BASKET_RED,
      'left',
      920
    );

    ctx.fillStyle = BASKET_INK;
    drawRoundedRect(ctx, 80, 1110, 920, 120, 60);
    ctx.fill();
    basketTx(
      ctx,
      CONTENT_WEBSITE_URL,
      540,
      1186,
      `800 50px ${MONO_FONT}`,
      BASKET_YELLOW,
      undefined,
      840
    );
    basketTx(
      ctx,
      'Grocery Buddy ZA',
      80,
      1340,
      `700 44px ${DISPLAY_FONT}`,
      BASKET_GRAY,
      'left'
    );
    ctx.globalAlpha = 1;
  },
};

/* ===== WRAPPED: deep dominant-colour gradients, frosted cards, real savings ===== */
function wrappedGradientStops(dom: DominantColourResult): {
  top: string;
  bottom: string;
  glow: string;
} {
  const s = Math.min(0.48, Math.max(0.24, dom.s));
  return {
    top: hslToHex(dom.h, s, 0.28),
    bottom: hslToHex(dom.h, Math.max(0.18, s * 0.85), 0.12),
    glow: hslToHex(dom.h, Math.min(0.55, s + 0.08), 0.56),
  };
}

function drawWrappedBackground(
  ctx: CanvasRenderingContext2D,
  dom: DominantColourResult,
  glowX: number,
  glowY: number,
  glowRadius: number,
  glowAlpha = 0.28
): void {
  const stops = wrappedGradientStops(dom);
  ctx.fillStyle = basketLg(ctx, 0, 0, 0, BASKET_H, stops.top, stops.bottom);
  ctx.fillRect(0, 0, BASKET_W, BASKET_H);
  basketGlow(ctx, glowX, glowY, glowRadius, stops.glow, glowAlpha);
}

function drawWrappedHeader(
  ctx: CanvasRenderingContext2D,
  eyebrowSize: number,
  yTop = 114
): void {
  const markSize = 44;
  ctx.font = `700 ${eyebrowSize}px ${MONO_FONT}`;
  const label = 'GROCERY BUDDY ZA';
  const tw = ctx.measureText(label).width;
  const totalW = markSize + 16 + tw;
  const x0 = 540 - totalW / 2;
  drawGbLogoMark(
    ctx,
    x0,
    yTop,
    markSize,
    'rgba(255,255,255,0.16)',
    '#FFFFFF',
    'rgba(255,255,255,0.28)'
  );
  basketTx(
    ctx,
    label,
    x0 + markSize + 16,
    yTop + markSize * 0.72,
    `700 ${eyebrowSize}px ${MONO_FONT}`,
    'rgba(255,255,255,0.86)',
    'left'
  );
}

function drawWrappedFrostedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  tintDom?: DominantColourResult
): void {
  if (tintDom) {
    const s = Math.min(0.42, Math.max(0.2, tintDom.s));
    ctx.fillStyle = hslToHex(tintDom.h, s, 0.21);
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.fill();
  }
  const sheen = ctx.createLinearGradient(x, y, x, y + h);
  sheen.addColorStop(0, tintDom ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.16)');
  sheen.addColorStop(1, tintDom ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)');
  ctx.fillStyle = sheen;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.stroke();
}

export const WRAPPED: BasketStyleRenderers = {
  item(ctx, s, data, images, tSec) {
    const e = data.entries[s.itemIndex];
    const n = data.entries.length;
    const prevEntry = s.itemIndex > 0 ? data.entries[s.itemIndex - 1] : null;
    const curImg = images?.get(e.id) ?? null;
    const prevImg = prevEntry ? (images?.get(prevEntry.id) ?? null) : null;
    const dom = getCachedBasketDominantColour(curImg);
    const prevDom = prevEntry
      ? getCachedBasketDominantColour(prevImg)
      : WRAPPED_BRAND_FALLBACK;

    // Cross-fade smoothly from previous scene's dominant gradient
    const fadeIn = easeOutCubic(clamp01(s.sceneProgress / 0.16));
    drawWrappedBackground(ctx, prevDom, 540, 690, 560, 0.22);
    ctx.save();
    ctx.globalAlpha = fadeIn;
    drawWrappedBackground(ctx, dom, 540, 690, 600, 0.32);
    ctx.restore();

    // Story progress segments + compact brand header
    basketBar(ctx, s, n, true, 6);
    drawWrappedHeader(ctx, 26, 108);

    // Strictly 3 font sizes for item scene: 132 (price), 50 (name & running total), 26 (mono labels)
    const cardW = 720;
    const cardH = 660;
    const floatY = Math.sin(tSec * 2.1 + s.itemIndex * 1.4) * 10;
    const enter = easeOutCubic(clamp01(s.sceneProgress / 0.22));
    const cardY = 230 + (1 - enter) * 44 + floatY;

    // Soft contact shadow directly beneath the frosted card
    ctx.save();
    ctx.globalAlpha = 0.42 * enter;
    const shadowGrad = ctx.createRadialGradient(
      540,
      945,
      20,
      540,
      945,
      300
    );
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.save();
    ctx.translate(540, 945);
    ctx.scale(1, 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, 300, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Frosted-glass rounded product card
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(540, cardY + cardH / 2);
    const scale = 0.94 + 0.06 * easeOutCubic(clamp01(s.sceneProgress / 0.26));
    ctx.scale(scale, scale);
    drawWrappedFrostedCard(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 48);

    if (
      !drawBasketCardPhoto(
        ctx,
        curImg,
        -cardW / 2 + 28,
        -cardH / 2 + 28,
        cardW - 56,
        cardH - 56,
        36,
        0.08
      )
    ) {
      drawGbLogoMark(
        ctx,
        -112,
        -112,
        224,
        'transparent',
        '#FFFFFF',
        'rgba(255,255,255,0.22)'
      );
    }
    ctx.restore();

    // Product name (max 2 lines) + size label
    const textFade = easeOutCubic(clamp01((s.sceneProgress - 0.05) / 0.2));
    ctx.save();
    ctx.globalAlpha = textFade;
    ctx.font = `800 50px ${DISPLAY_FONT}`;
    const lines = wrapCanvasTextLines(
      (txt) => ctx.measureText(txt).width,
      e.name,
      880,
      2
    );
    const nameStartY = 1046;
    lines.forEach((line, idx) => {
      basketTx(
        ctx,
        line,
        540,
        nameStartY + idx * 60,
        `800 50px ${DISPLAY_FONT}`,
        '#FFFFFF',
        'center',
        900
      );
    });
    const afterNameY = nameStartY + lines.length * 60;
    if (e.sizeLabel) {
      basketTx(
        ctx,
        e.sizeLabel,
        540,
        afterNameY - 4,
        `700 26px ${MONO_FONT}`,
        'rgba(255,255,255,0.82)',
        'center',
        860
      );
    }

    // Large count-up price
    const countU = easeOutCubic(clamp01((s.sceneProgress - 0.04) / 0.34));
    const displayItemPrice = round2(e.price * countU);
    const priceY = e.sizeLabel ? afterNameY + 138 : afterNameY + 116;
    basketTx(
      ctx,
      formatVideoRand(displayItemPrice),
      540,
      priceY,
      `900 132px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );

    // "Lowest at <shop>" pill
    const shopText = `Lowest at ${e.shopLabel}`;
    ctx.font = `700 26px ${MONO_FONT}`;
    const shopPillW = Math.min(860, ctx.measureText(shopText).width + 64);
    const shopPillY = Math.min(1498, priceY + 42);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    drawRoundedRect(ctx, 540 - shopPillW / 2, shopPillY, shopPillW, 60, 30);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 540 - shopPillW / 2, shopPillY, shopPillW, 60, 30);
    ctx.stroke();
    basketTx(
      ctx,
      shopText,
      540,
      shopPillY + 39,
      `700 26px ${MONO_FONT}`,
      '#FFFFFF',
      'center',
      shopPillW - 36
    );

    // Real savings chip (only shown when comparing 2+ stores with savings > 0)
    if (e.savings > 0) {
      const saveFade = easeOutCubic(clamp01((s.sceneProgress - 0.16) / 0.2));
      ctx.save();
      ctx.globalAlpha = textFade * saveFade;
      const saveLabel = `Save ${formatVideoRand(e.savings)} vs the dearest shop`;
      ctx.font = `700 26px ${MONO_FONT}`;
      const saveW = Math.min(880, ctx.measureText(saveLabel).width + 60);
      const saveY = Math.min(1588, shopPillY + 78);
      ctx.fillStyle = '#0D6E4E';
      drawRoundedRect(ctx, 540 - saveW / 2, saveY, saveW, 56, 28);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,231,183,0.45)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 540 - saveW / 2, saveY, saveW, 56, 28);
      ctx.stroke();
      basketTx(
        ctx,
        saveLabel,
        540,
        saveY + 37,
        `700 26px ${MONO_FONT}`,
        '#FFFFFF',
        'center',
        saveW - 36
      );
      ctx.restore();
    }
    ctx.restore();

    // Slim "So far" running-total bar at bottom
    const barY = 1700;
    const barH = 92;
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    drawRoundedRect(ctx, 84, barY, 912, barH, 46);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 84, barY, 912, barH, 46);
    ctx.stroke();
    basketTx(
      ctx,
      'SO FAR',
      132,
      barY + 55,
      `700 26px ${MONO_FONT}`,
      'rgba(255,255,255,0.82)',
      'left'
    );
    basketTx(
      ctx,
      formatVideoRand(s.displayRunning),
      948,
      barY + 62,
      `800 50px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'right',
      520
    );
  },

  hook(ctx, s, data, images) {
    const firstImg = data.entries[0] ? (images?.get(data.entries[0].id) ?? null) : null;
    const dom = getCachedBasketDominantColour(firstImg);

    drawWrappedBackground(ctx, dom, 540, 620, 640, 0.34);
    drawWrappedHeader(ctx, 24, 118);

    // Strictly 3 font sizes for hook scene: 116 (headline), 44 (tagline), 24 (mono header)
    // Staggered opaque-tinted frosted product thumbnail stack (prevents bleed-through)
    const stackCount = Math.min(5, data.entries.length);
    const fanAngles = [-0.18, -0.09, 0, 0.09, 0.18];
    const fanOffsets = [-285, -148, 0, 148, 285];
    const fanY = [64, 24, 0, 24, 64];
    const order = [0, 4, 1, 3, 2].filter((idx) => idx < stackCount);

    for (const idx of order) {
      const entry = data.entries[idx];
      const staggerStart = idx * 0.08;
      const p = clamp01((s.sceneProgress - staggerStart) / 0.36);
      if (p <= 0) continue;
      const eP = easeOutBack(p, 1.3);
      const slot =
        stackCount === 5
          ? idx
          : Math.round((idx / Math.max(1, stackCount - 1)) * 4);
      const tx = 540 + fanOffsets[slot];
      const ty = 605 + fanY[slot] + (1 - easeOutCubic(p)) * 70;

      ctx.save();
      ctx.globalAlpha = easeOutCubic(p);
      ctx.translate(tx, ty);
      ctx.rotate(fanAngles[slot] * easeOutCubic(p));
      ctx.scale(0.84 + 0.16 * eP, 0.84 + 0.16 * eP);

      const tw = 276;
      const th = 316;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      drawRoundedRect(ctx, -tw / 2 + 4, -th / 2 + 20, tw, th, 36);
      ctx.fill();

      const thumbImg = images?.get(entry.id) ?? null;
      const cardDom = thumbImg ? getCachedBasketDominantColour(thumbImg) : dom;
      drawWrappedFrostedCard(ctx, -tw / 2, -th / 2, tw, th, 36, cardDom);

      if (
        !drawBasketCardPhoto(
          ctx,
          thumbImg,
          -tw / 2 + 18,
          -th / 2 + 18,
          tw - 36,
          th - 36,
          24,
          0.08
        )
      ) {
        drawGbLogoMark(
          ctx,
          -58,
          -58,
          116,
          'transparent',
          '#FFFFFF',
          'rgba(255,255,255,0.22)'
        );
      }
      ctx.restore();
    }

    // Headline + tagline
    const headAlpha = easeOutCubic(clamp01((s.sceneProgress - 0.16) / 0.28));
    const headLift = (1 - headAlpha) * 32;
    ctx.save();
    ctx.globalAlpha = headAlpha;
    ctx.translate(0, headLift);

    basketTx(
      ctx,
      `Your ${formatVideoRand(data.total)}`,
      540,
      1155,
      `900 116px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );
    basketTx(
      ctx,
      'basket',
      540,
      1277,
      `900 116px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );

    const tagAlpha = easeOutCubic(clamp01((s.sceneProgress - 0.36) / 0.28));
    ctx.globalAlpha = headAlpha * tagAlpha;
    basketTx(
      ctx,
      'Lowest prices we found today.',
      540,
      1412,
      `700 44px ${DISPLAY_FONT}`,
      'rgba(255,255,255,0.9)',
      'center',
      880
    );
    ctx.restore();
  },

  total(ctx, s, data, images, tSec) {
    const lastEntry = data.entries[data.entries.length - 1];
    const lastImg = lastEntry ? (images?.get(lastEntry.id) ?? null) : null;
    const dom = getCachedBasketDominantColour(lastImg);
    const fadeIn = easeOutCubic(clamp01(s.sceneProgress / 0.16));

    drawWrappedBackground(ctx, dom, 540, 820, 680, 0.32);

    // Subtle floating bokeh dots (no harsh confetti)
    ctx.save();
    for (let k = 0; k < 16; k += 1) {
      const bx = 120 + basketHash(k, 11) * 840;
      const by =
        220 +
        basketHash(k, 12) * 1440 -
        ((tSec * (14 + basketHash(k, 13) * 20)) % 90);
      const r = 10 + basketHash(k, 14) * 32;
      ctx.globalAlpha = (0.06 + basketHash(k, 15) * 0.09) * fadeIn;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawWrappedHeader(ctx, 26, 118);

    // Strictly 3 font sizes for total scene: 148 (total), 46 (savings + personality), 26 (mono labels)
    ctx.save();
    ctx.globalAlpha = fadeIn;

    basketTx(
      ctx,
      'BASKET TOTAL',
      540,
      580,
      `700 26px ${MONO_FONT}`,
      'rgba(255,255,255,0.84)',
      'center',
      860
    );

    basketTx(
      ctx,
      formatVideoRand(s.displayTotal),
      540,
      748,
      `900 148px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );

    let nextY = 852;
    if (data.totalSavings > 0) {
      const savAlpha = easeOutCubic(clamp01((s.sceneProgress - 0.18) / 0.24));
      ctx.save();
      ctx.globalAlpha = fadeIn * savAlpha;
      const savText = `You save ${formatVideoRand(data.totalSavings)}`;
      ctx.font = `800 46px ${DISPLAY_FONT}`;
      const savW = Math.min(880, ctx.measureText(savText).width + 88);
      ctx.fillStyle = '#0D6E4E';
      drawRoundedRect(ctx, 540 - savW / 2, nextY, savW, 92, 46);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,231,183,0.45)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 540 - savW / 2, nextY, savW, 92, 46);
      ctx.stroke();
      basketTx(
        ctx,
        savText,
        540,
        nextY + 62,
        `800 46px ${DISPLAY_FONT}`,
        '#FFFFFF',
        'center',
        savW - 44
      );
      basketTx(
        ctx,
        'vs the dearest shop we compare',
        540,
        nextY + 132,
        `700 26px ${MONO_FONT}`,
        'rgba(255,255,255,0.86)',
        'center',
        880
      );
      ctx.restore();
      nextY += 196;
    }

    // Personality badge
    const badgeAlpha = easeOutCubic(clamp01((s.sceneProgress - 0.34) / 0.26));
    ctx.save();
    ctx.globalAlpha = fadeIn * badgeAlpha;
    const personalityText = data.personality;
    ctx.font = `800 46px ${DISPLAY_FONT}`;
    const pW = Math.min(880, ctx.measureText(personalityText).width + 92);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    drawRoundedRect(ctx, 540 - pW / 2, nextY, pW, 92, 46);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 540 - pW / 2, nextY, pW, 92, 46);
    ctx.stroke();
    basketTx(
      ctx,
      personalityText,
      540,
      nextY + 62,
      `800 46px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      pW - 44
    );
    ctx.restore();

    // Supporting metadata + honest disclaimer footer
    basketTx(
      ctx,
      `${data.entries.length} products · ${basketShopsLine(data)}`,
      540,
      1540,
      `700 26px ${MONO_FONT}`,
      'rgba(255,255,255,0.86)',
      'center',
      900
    );
    basketTx(
      ctx,
      basketFooterLine(data),
      540,
      1720,
      `700 26px ${MONO_FONT}`,
      'rgba(255,255,255,0.78)',
      'center',
      900
    );
    ctx.restore();
  },

  cta(ctx, s, data, images) {
    const firstImg = data.entries[0] ? (images?.get(data.entries[0].id) ?? null) : null;
    const dom = getCachedBasketDominantColour(firstImg);
    const fadeIn = easeOutCubic(clamp01(s.sceneProgress / 0.22));

    drawWrappedBackground(ctx, dom, 540, 680, 620, 0.30);

    // Strictly 3 font sizes for cta scene: 84 (headline), 44 (URL pill + brand), 26 (mono eyebrow)
    ctx.save();
    ctx.globalAlpha = fadeIn;

    const scale = 0.92 + 0.08 * easeOutCubic(clamp01(s.sceneProgress / 0.3));
    ctx.save();
    ctx.translate(540, 560);
    ctx.scale(scale, scale);
    drawWrappedFrostedCard(ctx, -104, -104, 208, 208, 52);
    drawGbLogoMark(
      ctx,
      -68,
      -68,
      136,
      'transparent',
      '#FFFFFF',
      'rgba(255,255,255,0.22)'
    );
    ctx.restore();

    basketTx(
      ctx,
      'COMPARE PRICES DAILY',
      540,
      768,
      `700 26px ${MONO_FONT}`,
      'rgba(255,255,255,0.82)',
      'center',
      880
    );

    basketTx(
      ctx,
      'Compare your whole list',
      540,
      910,
      `900 84px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );
    basketTx(
      ctx,
      'free in the app',
      540,
      1012,
      `900 84px ${DISPLAY_FONT}`,
      '#FFFFFF',
      'center',
      900
    );

    const pillW = 760;
    const pillH = 112;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 540 - pillW / 2, 1148, pillW, pillH, 56);
    ctx.fill();
    basketTx(
      ctx,
      CONTENT_WEBSITE_URL,
      540,
      1219,
      `800 44px ${DISPLAY_FONT}`,
      '#141414',
      'center',
      pillW - 56
    );

    basketTx(
      ctx,
      'Grocery Buddy ZA',
      540,
      1390,
      `700 44px ${DISPLAY_FONT}`,
      'rgba(255,255,255,0.86)',
      'center',
      880
    );
    ctx.restore();
  },
};

const RECEIPT_SLIP_W = 820;
const RECEIPT_SLIP_X = (BASKET_W - RECEIPT_SLIP_W) / 2;
const RECEIPT_PAD_X = 56;
const RECEIPT_INNER_W = RECEIPT_SLIP_W - RECEIPT_PAD_X * 2;
const RECEIPT_PAPER = '#FFFFFF';
const RECEIPT_INK = '#141414';
const RECEIPT_GREY = '#52525B';
const RECEIPT_RULE = '#CBD5E1';
const RECEIPT_GREEN = '#047857';
const RECEIPT_GREEN_BG = '#ECFDF5';
const RECEIPT_YELLOW_RGB: readonly [number, number, number] = [255, 216, 0];

function hexToRgbTuple(hex: string): readonly [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return RECEIPT_YELLOW_RGB;
  const n = Number.parseInt(clean, 16);
  if (!Number.isFinite(n)) return RECEIPT_YELLOW_RGB;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpRgbColor(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  u: number
): string {
  const t = clamp01(u);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function getReceiptBackdropRgb(
  img: HTMLImageElement | null | undefined
): readonly [number, number, number] {
  if (!img) return RECEIPT_YELLOW_RGB;
  const dom = getCachedBasketDominantColour(img);
  if (dom === WRAPPED_BRAND_FALLBACK || dom.hex === WRAPPED_BRAND_FALLBACK.hex) {
    return RECEIPT_YELLOW_RGB;
  }
  const isYellowHue = dom.h >= 36 && dom.h <= 72;
  const sat = isYellowHue
    ? Math.max(0.76, Math.min(0.95, dom.s * 1.9))
    : Math.max(0.56, Math.min(0.78, dom.s * 1.55));
  const light = isYellowHue ? 0.52 : 0.44;
  return hexToRgbTuple(hslToHex(dom.h, sat, light));
}

function ellipsisCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || maxWidth <= 0) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  const ell = '…';
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${clean.slice(0, mid).trimEnd()}${ell}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${clean.slice(0, lo).trimEnd()}${ell}` : ell;
}

function drawReceiptZigZagPaper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothCount = 34,
  toothH = 14
): void {
  const toothW = w / toothCount;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 20;

  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  for (let i = 0; i < toothCount; i += 1) {
    const mx = x + i * toothW + toothW / 2;
    const ex = x + (i + 1) * toothW;
    ctx.lineTo(mx, y);
    ctx.lineTo(ex, y + toothH);
  }
  ctx.lineTo(x + w, y + h - toothH);
  for (let i = toothCount - 1; i >= 0; i -= 1) {
    const mx = x + i * toothW + toothW / 2;
    const sx = x + i * toothW;
    ctx.lineTo(mx, y + h);
    ctx.lineTo(sx, y + h - toothH);
  }
  ctx.closePath();
  ctx.fillStyle = RECEIPT_PAPER;
  ctx.fill();
  ctx.restore();

  // Subtle top paper fold sheen for crisp edge definition without harsh border
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  for (let i = 0; i < toothCount; i += 1) {
    const mx = x + i * toothW + toothW / 2;
    const ex = x + (i + 1) * toothW;
    ctx.lineTo(mx, y);
    ctx.lineTo(ex, y + toothH);
  }
  ctx.strokeStyle = 'rgba(20,20,20,0.06)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawReceiptDashedRule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number
): void {
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = RECEIPT_RULE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

function drawReceiptBarcode(
  ctx: CanvasRenderingContext2D,
  seed: number,
  cx: number,
  y: number,
  totalW: number,
  barH: number,
  label?: string
): void {
  const barCount = 54;
  const unitW = totalW / (barCount * 1.45);
  const startX = cx - totalW / 2;
  ctx.save();
  ctx.fillStyle = RECEIPT_INK;
  let cursor = startX;
  for (let i = 0; i < barCount; i += 1) {
    const h = basketHash(seed + i * 3, 29);
    const barW = Math.max(2, unitW * (h > 0.68 ? 1.55 : h > 0.3 ? 1.0 : 0.62));
    const gap = Math.max(2, unitW * (basketHash(seed + i, 41) > 0.6 ? 0.95 : 0.52));
    if (cursor + barW > startX + totalW) break;
    const isGuard = i < 3 || i >= barCount - 3 || i === Math.floor(barCount / 2);
    ctx.fillRect(cursor, y, barW, isGuard ? barH + 8 : barH);
    cursor += barW + gap;
  }
  if (label) {
    basketTx(
      ctx,
      label,
      cx,
      y + barH + 34,
      `600 22px ${MONO_FONT}`,
      RECEIPT_GREY,
      'center',
      totalW
    );
  }
  ctx.restore();
}

function drawReceiptHeader(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number
): void {
  const markSize = 68;
  drawGbLogoMark(
    ctx,
    cx - markSize / 2,
    topY,
    markSize,
    RECEIPT_INK,
    BASKET_YELLOW,
    RECEIPT_INK
  );
  basketTx(
    ctx,
    'GROCERY BUDDY',
    cx,
    topY + markSize + 50,
    `900 40px ${MONO_FONT}`,
    RECEIPT_INK,
    'center',
    RECEIPT_INNER_W
  );
  basketTx(
    ctx,
    'LOWEST PRICES TODAY',
    cx,
    topY + markSize + 88,
    `700 23px ${MONO_FONT}`,
    RECEIPT_GREY,
    'center',
    RECEIPT_INNER_W
  );
}

function drawReceiptLineRow(
  ctx: CanvasRenderingContext2D,
  entry: BasketStoryEntry,
  x: number,
  y: number,
  maxW: number,
  opts?: {
    revealChars?: number;
    stampProgress?: number;
    compact?: boolean;
  }
): void {
  const nameFontSize = opts?.compact ? 25 : 29;
  const subFontSize = opts?.compact ? 20 : 22;
  const priceText = entry.formattedPrice;

  ctx.font = `800 ${nameFontSize}px ${MONO_FONT}`;
  const priceW = ctx.measureText(priceText).width;
  const rawName = `1x ${entry.name}`;
  const maxNameW = Math.max(120, maxW - priceW - 44);
  const fullName = ellipsisCanvasText(ctx, rawName, maxNameW);
  const shownName =
    opts?.revealChars !== undefined
      ? fullName.slice(0, Math.max(1, opts.revealChars))
      : fullName;
  const lineFinished =
    opts?.revealChars === undefined || opts.revealChars >= fullName.length;

  // Name on left
  basketTx(
    ctx,
    shownName,
    x,
    y,
    `700 ${nameFontSize}px ${MONO_FONT}`,
    RECEIPT_INK,
    'left'
  );

  // Dot leader between name and price once name has started typing
  const nameW = ctx.measureText(shownName).width;
  const dotsStart = x + nameW + 12;
  const dotsEnd = x + maxW - priceW - 18;
  if (dotsEnd > dotsStart + 20) {
    ctx.font = `600 ${nameFontSize}px ${MONO_FONT}`;
    const dotW = Math.max(8, ctx.measureText('.').width);
    const dotCount = Math.max(0, Math.floor((dotsEnd - dotsStart) / dotW));
    if (dotCount > 0) {
      basketTx(
        ctx,
        '.'.repeat(dotCount),
        dotsStart,
        y,
        `600 ${nameFontSize}px ${MONO_FONT}`,
        '#A1A1AA',
        'left'
      );
    }
  }

  // Price right-aligned
  if (lineFinished) {
    basketTx(
      ctx,
      priceText,
      x + maxW,
      y,
      `800 ${nameFontSize}px ${MONO_FONT}`,
      RECEIPT_INK,
      'right'
    );
  }

  // Shop label in grey beneath (measure with exact sub font)
  ctx.font = `600 ${subFontSize}px ${MONO_FONT}`;
  const subText = ellipsisCanvasText(
    ctx,
    `at ${entry.shopLabel}${entry.sizeLabel ? ` · ${entry.sizeLabel}` : ''}`,
    entry.savings > 0 ? maxW - 220 : maxW - 42
  );
  basketTx(
    ctx,
    subText,
    x + 40,
    y + (opts?.compact ? 34 : 38),
    `600 ${subFontSize}px ${MONO_FONT}`,
    RECEIPT_GREY,
    'left'
  );

  // Optional tilted green SAVE stamp if multi-store savings > 0
  if (entry.savings > 0 && lineFinished) {
    const sp = opts?.stampProgress ?? 1;
    if (sp > 0) {
      const label = `SAVE ${formatVideoRand(entry.savings)}`;
      const stampFontPx = opts?.compact ? 17 : 19;
      ctx.save();
      ctx.font = `800 ${stampFontPx}px ${MONO_FONT}`;
      const badgeW = Math.min(206, ctx.measureText(label).width + 22);
      const badgeH = opts?.compact ? 29 : 34;
      const bx = x + maxW - badgeW / 2 - 4;
      const by = y + (opts?.compact ? 31 : 33);
      const sc = 0.6 + 0.4 * easeOutBack(clamp01(sp));
      ctx.globalAlpha = clamp01(sp * 2.2);
      ctx.translate(bx, by);
      ctx.rotate(-0.055);
      ctx.scale(sc, sc);
      ctx.fillStyle = RECEIPT_GREEN_BG;
      drawRoundedRect(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, 7);
      ctx.fill();
      ctx.strokeStyle = RECEIPT_GREEN;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, 7);
      ctx.stroke();
      basketTx(
        ctx,
        label,
        0,
        opts?.compact ? 6 : 7,
        `800 ${stampFontPx}px ${MONO_FONT}`,
        RECEIPT_GREEN,
        'center',
        badgeW - 14
      );
      ctx.restore();
    }
  }
}

function drawReceiptSaveStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  progress: number
): void {
  const u = clamp01(progress);
  if (u <= 0) return;
  const slam = easeOutBack(u);
  const scale = 1.45 - 0.45 * slam;
  ctx.save();
  ctx.globalAlpha = Math.min(1, u * 3);
  ctx.translate(cx, cy);
  ctx.rotate(-0.055);
  ctx.scale(scale, scale);

  ctx.font = `900 38px ${MONO_FONT}`;
  const tw = ctx.measureText(text).width;
  const w = Math.min(RECEIPT_INNER_W - 24, tw + 64);
  const h = 84;

  ctx.fillStyle = RECEIPT_GREEN;
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 10);
  ctx.stroke();
  basketTx(
    ctx,
    text,
    0,
    13,
    `900 38px ${MONO_FONT}`,
    '#FFFFFF',
    'center',
    w - 36
  );
  ctx.restore();
}

export const RECEIPT: BasketStyleRenderers = {
  hook(ctx, s, data, images) {
    const firstImg = images?.get(data.entries[0]?.id) ?? null;
    const bgRgb = getReceiptBackdropRgb(firstImg);
    ctx.fillStyle = lerpRgbColor(bgRgb, bgRgb, 1);
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    // Subtle paper slip printing rise
    const enter = easeOutCubic(clamp01(s.sceneProgress / 0.42));
    const slipW = RECEIPT_SLIP_W;
    const slipH = 1180;
    const slipX = RECEIPT_SLIP_X;
    const slipY = 360 + (1 - enter) * 140;

    drawReceiptZigZagPaper(ctx, slipX, slipY, slipW, slipH);

    const cx = BASKET_W / 2;
    const innerX = slipX + RECEIPT_PAD_X;
    drawReceiptHeader(ctx, cx, slipY + 86);
    drawReceiptDashedRule(ctx, innerX, slipY + 300, RECEIPT_INNER_W);

    basketTx(
      ctx,
      'YOUR BASKET',
      cx,
      slipY + 382,
      `800 32px ${MONO_FONT}`,
      RECEIPT_GREY,
      'center',
      RECEIPT_INNER_W
    );
    basketTx(
      ctx,
      formatVideoRand(data.total),
      cx,
      slipY + 528,
      `900 132px ${DISPLAY_FONT}`,
      RECEIPT_INK,
      'center',
      RECEIPT_INNER_W
    );

    ctx.font = `700 24px ${MONO_FONT}`;
    const meta = ellipsisCanvasText(
      ctx,
      `${data.entries.length} PRODUCTS · ${data.shopsLabel}`,
      RECEIPT_INNER_W
    );
    basketTx(
      ctx,
      meta,
      cx,
      slipY + 602,
      `700 24px ${MONO_FONT}`,
      RECEIPT_GREY,
      'center',
      RECEIPT_INNER_W
    );

    drawReceiptDashedRule(ctx, innerX, slipY + 662, RECEIPT_INNER_W);

    if (data.validUntilLabel) {
      ctx.font = `700 22px ${MONO_FONT}`;
      basketTx(
        ctx,
        ellipsisCanvasText(ctx, data.validUntilLabel.toUpperCase(), RECEIPT_INNER_W),
        cx,
        slipY + 728,
        `700 22px ${MONO_FONT}`,
        RECEIPT_GREY,
        'center',
        RECEIPT_INNER_W
      );
    }

    drawReceiptBarcode(
      ctx,
      data.entries.length * 97 + Math.round(data.total * 10),
      cx,
      slipY + 810,
      540,
      152,
      `GB-${String(Math.round(data.total * 100)).padStart(6, '0')}-${data.entries.length}`
    );
  },

  item(ctx, s, data, images, tSec) {
    const e = data.entries[s.itemIndex];
    const n = data.entries.length;
    const itemsWindow =
      CONTENT_VIDEO_SPECS['basket-story'].durationSec -
      BASKET_STORY_HOOK_SEC -
      BASKET_STORY_TOTAL_SEC -
      BASKET_STORY_CTA_SEC;
    const itemSlot = Math.max(0.5, itemsWindow / Math.max(1, n));
    const tInSlot = s.sceneProgress * itemSlot;

    const curImg = images?.get(e.id) ?? null;
    const prevEntry = s.itemIndex > 0 ? data.entries[s.itemIndex - 1] : data.entries[0];
    const prevImg = prevEntry ? (images?.get(prevEntry.id) ?? null) : null;
    const curRgb = getReceiptBackdropRgb(curImg);
    const prevRgb = getReceiptBackdropRgb(prevImg);
    const crossU = s.itemIndex === 0 ? 1 : clamp01(tInSlot / 0.4);

    ctx.fillStyle = lerpRgbColor(prevRgb, curRgb, crossU);
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    // Subtle printer-feed micro-shake while line types in
    const printing = tInSlot < 0.36;
    const shakeX = printing ? Math.sin(tSec * 92) * 3 * (1 - tInSlot / 0.36) : 0;
    const shakeY = printing ? Math.cos(tSec * 78) * 2.5 * (1 - tInSlot / 0.36) : 0;

    const slipX = RECEIPT_SLIP_X + shakeX;
    const slipY = 470 + shakeY;
    const slipW = RECEIPT_SLIP_W;
    const slipH = 1230;
    const innerX = slipX + RECEIPT_PAD_X;
    const cx = slipX + slipW / 2;

    drawReceiptZigZagPaper(ctx, slipX, slipY, slipW, slipH);

    // Compact receipt header inside slip below overlapping photo card
    basketTx(
      ctx,
      'GROCERY BUDDY',
      cx,
      slipY + 286,
      `900 32px ${MONO_FONT}`,
      RECEIPT_INK,
      'center',
      RECEIPT_INNER_W
    );
    basketTx(
      ctx,
      `ITEM ${s.itemIndex + 1} OF ${n}`,
      cx,
      slipY + 322,
      `700 22px ${MONO_FONT}`,
      RECEIPT_GREY,
      'center',
      RECEIPT_INNER_W
    );
    drawReceiptDashedRule(ctx, innerX, slipY + 356, RECEIPT_INNER_W);

    // Clip scrolling receipt lines so camera follows newest line cleanly
    const listTop = slipY + 382;
    const listH = 590;
    const rowStep = 112;
    const maxVisible = Math.floor(listH / rowStep);
    const activeRowBottom = (s.itemIndex + 1) * rowStep;
    const prevRowBottom = Math.max(0, s.itemIndex * rowStep);
    const scrollTarget = Math.max(0, activeRowBottom - listH + 20);
    const scrollFrom = Math.max(0, prevRowBottom - listH + 20);
    const scrollY =
      scrollFrom + (scrollTarget - scrollFrom) * easeOutCubic(clamp01(tInSlot / 0.3));

    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX - 6, listTop - 16, RECEIPT_INNER_W + 12, listH + 24);
    ctx.clip();

    const typeU = clamp01(tInSlot / 0.34);
    const stampU = clamp01((tInSlot - 0.38) / 0.32);

    for (let i = 0; i <= s.itemIndex; i += 1) {
      const entry = data.entries[i];
      const ry = listTop + 44 + i * rowStep - scrollY;
      if (ry < listTop - rowStep || ry > listTop + listH + rowStep) continue;
      const isCurrent = i === s.itemIndex;
      const revealChars = isCurrent
        ? Math.ceil((`1x ${entry.name}`.length + 2) * typeU)
        : undefined;
      drawReceiptLineRow(ctx, entry, innerX, ry, RECEIPT_INNER_W, {
        revealChars,
        stampProgress: isCurrent ? stampU : 1,
        compact: maxVisible < 5,
      });
    }
    ctx.restore();

    // Running subtotal footer on slip
    const footY = slipY + 1018;
    drawReceiptDashedRule(ctx, innerX, footY, RECEIPT_INNER_W);
    basketTx(
      ctx,
      'RUNNING TOTAL',
      innerX,
      footY + 68,
      `700 26px ${MONO_FONT}`,
      RECEIPT_GREY,
      'left'
    );
    basketTx(
      ctx,
      formatVideoRand(s.displayRunning),
      innerX + RECEIPT_INNER_W,
      footY + 76,
      `900 56px ${DISPLAY_FONT}`,
      RECEIPT_INK,
      'right'
    );
    basketTx(
      ctx,
      `SAVED SO FAR: ${formatVideoRand(
        data.entries
          .slice(0, s.itemIndex + 1)
          .reduce((sum, it) => sum + it.savings, 0)
      )}`,
      cx,
      footY + 132,
      `700 22px ${MONO_FONT}`,
      data.entries.slice(0, s.itemIndex + 1).some((it) => it.savings > 0)
        ? RECEIPT_GREEN
        : RECEIPT_GREY,
      'center',
      RECEIPT_INNER_W
    );

    // Rounded hero photo card (~420px) popping out of the slip's top edge
    const photoEnter = easeOutBack(clamp01(tInSlot / 0.32));
    const cardSize = 420;
    const cardCx = cx;
    const cardCy = slipY + 4 + (1 - clamp01(tInSlot / 0.32)) * 28;
    ctx.save();
    ctx.translate(cardCx, cardCy);
    ctx.scale(0.84 + 0.16 * photoEnter, 0.84 + 0.16 * photoEnter);
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = RECEIPT_PAPER;
    drawRoundedRect(ctx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, 42);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(20,20,20,0.08)';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, 42);
    ctx.stroke();

    if (
      !drawBasketCardPhoto(
        ctx,
        curImg,
        -cardSize / 2 + 16,
        -cardSize / 2 + 16,
        cardSize - 32,
        cardSize - 32,
        28,
        0.06
      )
    ) {
      drawGbLogoMark(
        ctx,
        -110,
        -110,
        220,
        RECEIPT_INK,
        BASKET_YELLOW,
        RECEIPT_INK
      );
    }
    ctx.restore();
  },

  total(ctx, s, data, images) {
    const lastImg =
      images?.get(data.entries[data.entries.length - 1]?.id) ?? null;
    const bgRgb = getReceiptBackdropRgb(lastImg);
    ctx.fillStyle = lerpRgbColor(bgRgb, bgRgb, 1);
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    const slipX = RECEIPT_SLIP_X;
    const slipY = 190;
    const slipW = RECEIPT_SLIP_W;
    const slipH = 1520;
    const innerX = slipX + RECEIPT_PAD_X;
    const cx = BASKET_W / 2;

    drawReceiptZigZagPaper(ctx, slipX, slipY, slipW, slipH);
    drawReceiptHeader(ctx, cx, slipY + 74);
    drawReceiptDashedRule(ctx, innerX, slipY + 266, RECEIPT_INNER_W);

    // Compact summary of all items
    const rowStep = data.entries.length >= 5 ? 96 : 108;
    let curY = slipY + 322;
    for (const entry of data.entries) {
      drawReceiptLineRow(ctx, entry, innerX, curY, RECEIPT_INNER_W, {
        compact: true,
        stampProgress: 1,
      });
      curY += rowStep;
    }

    const ruleY = Math.max(curY + 8, slipY + 804);
    drawReceiptDashedRule(ctx, innerX, ruleY, RECEIPT_INNER_W);

    basketTx(
      ctx,
      'TOTAL',
      cx,
      ruleY + 62,
      `800 32px ${MONO_FONT}`,
      RECEIPT_GREY,
      'center',
      RECEIPT_INNER_W
    );
    basketTx(
      ctx,
      formatVideoRand(s.displayTotal),
      cx,
      ruleY + 196,
      `900 132px ${DISPLAY_FONT}`,
      RECEIPT_INK,
      'center',
      RECEIPT_INNER_W
    );

    let nextY = ruleY + 286;
    if (data.totalSavings > 0) {
      const stampProgress = clamp01((s.sceneProgress - 0.34) / 0.24);
      drawReceiptSaveStamp(
        ctx,
        `YOU SAVED ${formatVideoRand(data.totalSavings)}`,
        cx,
        nextY,
        stampProgress
      );
      ctx.save();
      ctx.globalAlpha = clamp01((s.sceneProgress - 0.42) / 0.2);
      basketTx(
        ctx,
        'vs the dearest shop we compare',
        cx,
        nextY + 82,
        `700 24px ${MONO_FONT}`,
        RECEIPT_GREY,
        'center',
        RECEIPT_INNER_W
      );
      ctx.restore();
      nextY += 144;
    }

    // Personality badge
    const badgeAlpha = clamp01((s.sceneProgress - 0.5) / 0.22);
    ctx.save();
    ctx.globalAlpha = badgeAlpha;
    ctx.font = `800 26px ${MONO_FONT}`;
    const pText = ellipsisCanvasText(
      ctx,
      data.personality.toUpperCase(),
      RECEIPT_INNER_W - 60
    );
    const pw = Math.min(RECEIPT_INNER_W, ctx.measureText(pText).width + 52);
    const ph = 56;
    ctx.fillStyle = RECEIPT_INK;
    drawRoundedRect(ctx, cx - pw / 2, nextY - ph / 2, pw, ph, 12);
    ctx.fill();
    basketTx(
      ctx,
      pText,
      cx,
      nextY + 9,
      `800 26px ${MONO_FONT}`,
      BASKET_YELLOW,
      'center',
      pw - 24
    );
    ctx.restore();

    drawReceiptBarcode(
      ctx,
      data.entries.length * 131 + Math.round(data.totalSavings * 100),
      cx,
      slipY + slipH - 220,
      460,
      104,
      'THANK YOU FOR COMPARING'
    );
  },

  cta(ctx, s, data, images) {
    const firstImg = images?.get(data.entries[0]?.id) ?? null;
    const bgRgb = getReceiptBackdropRgb(firstImg);
    ctx.fillStyle = lerpRgbColor(bgRgb, bgRgb, 1);
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);

    // Slip tears off cleanly: subtle lift + tilt
    const tearU = easeOutCubic(clamp01(s.sceneProgress / 0.5));
    const slipW = RECEIPT_SLIP_W;
    const slipH = 1220;

    ctx.save();
    ctx.translate(BASKET_W / 2, 920 - tearU * 56);
    ctx.rotate(-0.04 * tearU);

    drawReceiptZigZagPaper(ctx, -slipW / 2, -slipH / 2, slipW, slipH);

    const cx = 0;
    const innerX = -slipW / 2 + RECEIPT_PAD_X;
    drawReceiptHeader(ctx, cx, -slipH / 2 + 96);
    drawReceiptDashedRule(ctx, innerX, -slipH / 2 + 314, RECEIPT_INNER_W);

    basketTx(
      ctx,
      'Compare your whole list',
      cx,
      -slipH / 2 + 448,
      `800 44px ${MONO_FONT}`,
      RECEIPT_INK,
      'center',
      RECEIPT_INNER_W
    );
    basketTx(
      ctx,
      'free in the app',
      cx,
      -slipH / 2 + 528,
      `700 34px ${MONO_FONT}`,
      RECEIPT_GREEN,
      'center',
      RECEIPT_INNER_W
    );

    drawReceiptDashedRule(ctx, innerX, -slipH / 2 + 602, RECEIPT_INNER_W);

    // URL pill button on slip
    const urlY = -slipH / 2 + 706;
    ctx.fillStyle = RECEIPT_INK;
    drawRoundedRect(ctx, -RECEIPT_INNER_W / 2, urlY - 48, RECEIPT_INNER_W, 96, 16);
    ctx.fill();
    basketTx(
      ctx,
      CONTENT_WEBSITE_URL,
      cx,
      urlY + 12,
      `800 34px ${MONO_FONT}`,
      BASKET_YELLOW,
      'center',
      RECEIPT_INNER_W - 40
    );

    basketTx(
      ctx,
      'Grocery Buddy ZA',
      cx,
      -slipH / 2 + 836,
      `800 32px ${MONO_FONT}`,
      RECEIPT_INK,
      'center',
      RECEIPT_INNER_W
    );

    drawReceiptBarcode(
      ctx,
      707 + data.entries.length * 17,
      cx,
      -slipH / 2 + 912,
      520,
      148,
      '8 SA SUPERMARKETS · ONE SEARCH'
    );
    ctx.restore();
  },
};

export function renderBasketStoryFrame(
  ctx: CanvasRenderingContext2D,
  data: BasketStoryData | null,
  tSec: number,
  images?: Map<string, HTMLImageElement | null>,
  style: BasketStyle = 'keynote'
): void {
  const duration = CONTENT_VIDEO_SPECS['basket-story'].durationSec;

  if (!data || data.entries.length < BASKET_STORY_MIN_ITEMS) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'transparent';
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = BASKET_INK;
    ctx.fillRect(0, 0, BASKET_W, BASKET_H);
    ctx.fillStyle = BASKET_YELLOW;
    ctx.font = `800 54px ${DISPLAY_FONT}`;
    ctx.fillText('Pick at least 3 products', BASKET_W / 2, BASKET_H / 2);
    ctx.restore();
    return;
  }

  const state = computeBasketStoryFrameState(data.entries, tSec, duration);
  const styleRenderers: Record<BasketStyle, BasketStyleRenderers> = {
    keynote: KEYNOTE,
    material: MATERIAL,
    wrapped: WRAPPED,
    receipt: RECEIPT,
  };
  const styleRenderer = styleRenderers[style] ?? KEYNOTE;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'transparent';
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  styleRenderer[state.scene](ctx, state, data, images, tSec);
  ctx.restore();
}

export function renderContentVideoFrame(
  ctx: CanvasRenderingContext2D,
  format: ContentVideoFormat,
  item: ContentSpecialItem,
  tSec: number,
  productImage?: HTMLImageElement | null,
  basket?: BasketStoryContext
): void {
  if (format === 'basket-story') {
    const data = buildBasketStoryData(basket?.items ?? []);
    renderBasketStoryFrame(ctx, data, tSec, basket?.images, basket?.style);
    return;
  }
  if (format === 'price-race') {
    renderPriceRaceFrame(ctx, item, tSec, productImage);
  } else if (format === 'price-drop') {
    renderPriceDropFrame(ctx, item, tSec, productImage);
  } else if (format === 'keynote-reveal') {
    renderKeynoteRevealFrame(ctx, item, tSec, productImage);
  } else if (format === 'bento-grid') {
    renderBentoGridFrame(ctx, item, tSec, productImage);
  } else if (format === 'spotlight-split') {
    renderSpotlightSplitFrame(ctx, item, tSec, productImage);
  } else {
    renderBraaiTillCheckFrame(ctx, item, tSec, productImage);
  }
}
