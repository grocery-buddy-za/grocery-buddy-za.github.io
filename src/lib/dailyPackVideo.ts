import {formatZar} from './format';
import {
  CONTENT_STORE_LABELS,
  computeContainDrawRect,
  wrapCanvasTextLines,
} from './contentPost';
import {
  DAILY_PACK_DISCLAIMER,
  DAILY_PACK_FOOTER_URL,
  DAILY_PACK_FORMATS,
  type DailyPackCardData,
  type OfferPriceTruth,
  type PriceGapPair,
  formatValidUntilText,
  getThemeById,
} from './dailyContentPack';
import type {IndexedProduct} from '../types/grocery';

export const DAILY_VIDEO_WIDTH = 1080;
export const DAILY_VIDEO_HEIGHT = 1920;
export const DAILY_VIDEO_FPS = 24;
export const DAILY_VIDEO_HOOK_SEC = 1.5;
export const DAILY_VIDEO_END_SEC = 2.0;
export const DAILY_VIDEO_MIN_SEC = 10.0;
export const DAILY_VIDEO_MAX_SEC = 15.0;
export const DAILY_VIDEO_DEFAULT_BEAT_SEC = 2.5;
export const DAILY_VIDEO_CTA_LINE = 'Compare before you shop';

const DISPLAY_FONT = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
const BODY_FONT = '"Inter", system-ui, -apple-system, sans-serif';

export type DailyVideoScene = 'hook' | 'item' | 'summary' | 'end';

export interface DailyVideoBeatRange {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface DailyVideoTimeline {
  width: number;
  height: number;
  fps: number;
  totalDurationSec: number;
  hookStartSec: number;
  hookEndSec: number;
  beats: DailyVideoBeatRange[];
  summaryStartSec: number | null;
  summaryEndSec: number | null;
  endStartSec: number;
  endEndSec: number;
  itemCount: number;
  hasRealSaving: boolean;
}

export interface DailyVideoFrameState {
  tSec: number;
  scene: DailyVideoScene;
  /** 0..1 progress inside the active scene */
  sceneProgress: number;
  /** Active product beat index (0-based) during 'item' scene */
  beatIndex: number;
  /** 0..1 progress within the active beat */
  beatProgress: number;
  /** Smooth slide-in horizontal offset in px (decays from +140 to 0) */
  photoSlideX: number;
  /** Gentle slow zoom scale (1.00 to 1.07) — never spins or flashes */
  photoZoom: number;
  /** Opacity 0..1 for product photo */
  photoAlpha: number;
  /** Price pops in AFTER the photo (0..1) */
  priceAlpha: number;
  /** Slight crisp scale settle (0.86 -> 1.0) for price pop */
  priceScale: number;
  /** Price Gap saving badge reveals last (after both shops are on screen) */
  savingAlpha: number;
  savingOffsetY: number;
  /** Family Basket running total (monotonically non-decreasing) */
  runningTotal: number;
  /** Subtle quick fade transition between beats (never flashes to white) */
  beatExitAlpha: number;
  /** Rotation is always strictly 0 (no spinning) */
  rotationDeg: 0;
}

export interface DailyVideoImages {
  pairs?: Array<{cheaper: HTMLImageElement | null; dearer: HTMLImageElement | null}>;
  basket?: Array<HTMLImageElement | null>;
  deadline?: Array<HTMLImageElement | null>;
  primary?: HTMLImageElement | null;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) ** 3;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getCardPairs(card: DailyPackCardData): PriceGapPair[] {
  if (card.pairs && card.pairs.length > 0) return card.pairs.slice(0, 3);
  if (card.pair) return [card.pair];
  return [];
}

function getBeatItemsForCard(card: DailyPackCardData): number {
  if (card.slotId === 'price_gap') return getCardPairs(card).length;
  if (card.slotId === 'family_basket') return Math.min(4, card.basketItems?.length ?? 0);
  if (card.slotId === 'deadline') return Math.min(4, card.deadlineItems?.length ?? 0);
  return 0;
}

/**
 * Pure timeline builder guaranteeing every finished reel lasts strictly 10–15 seconds:
 * - Hook: 1.5s (headline + product already on screen)
 * - 3–4 product beats: ~2.5s each (stretched cleanly if fewer verified items exist)
 * - Optional short summary beat for Family Basket verified savings (> 0)
 * - End card: 2.0s (grocerybuddyza.co.za + "Compare before you shop")
 */
export function computeDailyVideoTimeline(card: DailyPackCardData): DailyVideoTimeline {
  const itemCount = Math.max(1, getBeatItemsForCard(card));
  const hookSec = DAILY_VIDEO_HOOK_SEC;
  const endSec = DAILY_VIDEO_END_SEC;
  const hasRealSaving =
    card.slotId === 'family_basket' &&
    typeof card.basketRealSaving === 'number' &&
    card.basketRealSaving > 0.005;

  const summarySec = hasRealSaving ? 1.2 : 0;
  const minMiddleSec = DAILY_VIDEO_MIN_SEC - hookSec - endSec - summarySec;
  const maxMiddleSec = DAILY_VIDEO_MAX_SEC - hookSec - endSec - summarySec;

  const naturalMiddleSec = itemCount * DAILY_VIDEO_DEFAULT_BEAT_SEC;
  const middleSec = Math.max(minMiddleSec, Math.min(maxMiddleSec, naturalMiddleSec));
  const perBeatSec = round2(middleSec / itemCount);

  const beats: DailyVideoBeatRange[] = [];
  let cursor = hookSec;
  for (let i = 0; i < itemCount; i++) {
    const startSec = round2(cursor);
    const dur = i === itemCount - 1 ? round2(hookSec + middleSec - cursor) : perBeatSec;
    const end = round2(startSec + dur);
    beats.push({index: i, startSec, endSec: end, durationSec: round2(end - startSec)});
    cursor = end;
  }

  const summaryStartSec = summarySec > 0 ? round2(cursor) : null;
  const summaryEndSec = summarySec > 0 ? round2(cursor + summarySec) : null;
  if (summaryEndSec !== null) cursor = summaryEndSec;

  const endStartSec = round2(cursor);
  const endEndSec = round2(endStartSec + endSec);

  return {
    width: DAILY_VIDEO_WIDTH,
    height: DAILY_VIDEO_HEIGHT,
    fps: DAILY_VIDEO_FPS,
    totalDurationSec: endEndSec,
    hookStartSec: 0,
    hookEndSec: hookSec,
    beats,
    summaryStartSec,
    summaryEndSec,
    endStartSec,
    endEndSec,
    itemCount,
    hasRealSaving,
  };
}

function computeBasketRunningTotal(
  card: DailyPackCardData,
  beatIndex: number,
  beatProgress: number
): number {
  const items = (card.basketItems ?? []).slice(0, 4);
  if (items.length === 0) return 0;
  let prevSum = 0;
  for (let i = 0; i < beatIndex && i < items.length; i++) {
    prevSum += items[i].truth.displayPrice;
  }
  const currentPrice = items[beatIndex]?.truth.displayPrice ?? 0;
  // Count up smoothly in sync with the price reveal (0.20..0.72 of the beat)
  const countT = easeOutCubic((beatProgress - 0.18) / 0.54);
  return round2(prevSum + currentPrice * countT);
}

/**
 * Computes deterministic, non-flashing, non-spinning frame animation state for `tSec`.
 */
export function computeDailyVideoFrameState(
  card: DailyPackCardData,
  rawTSec: number,
  timeline: DailyVideoTimeline = computeDailyVideoTimeline(card)
): DailyVideoFrameState {
  const tSec = Math.max(0, Math.min(timeline.totalDurationSec, Number.isFinite(rawTSec) ? rawTSec : 0));

  // 1) Hook scene (0 .. 1.5s) — product already visible from frame 0
  if (tSec < timeline.hookEndSec) {
    const p = clamp01(tSec / timeline.hookEndSec);
    return {
      tSec,
      scene: 'hook',
      sceneProgress: p,
      beatIndex: 0,
      beatProgress: p,
      photoSlideX: 0,
      photoZoom: round2(1 + p * 0.05),
      photoAlpha: 1,
      priceAlpha: 1,
      priceScale: 1,
      savingAlpha: 0,
      savingOffsetY: 20,
      runningTotal: 0,
      beatExitAlpha: p > 0.88 ? clamp01((1 - p) / 0.12) : 1,
      rotationDeg: 0,
    };
  }

  // 2) Product beats
  for (const beat of timeline.beats) {
    if (tSec < beat.endSec) {
      const localSec = tSec - beat.startSec;
      const p = clamp01(localSec / Math.max(0.01, beat.durationSec));
      const slideInT = easeOutCubic(localSec / 0.36);
      const photoSlideX = Math.round((1 - slideInT) * 130);
      const photoAlpha = clamp01(0.35 + slideInT * 0.65);
      const photoZoom = Number((1 + p * 0.065).toFixed(4));

      // Price pops in AFTER the photo arrives
      const priceT = easeOutCubic((localSec - 0.36) / 0.28);
      const priceAlpha = clamp01(priceT);
      const priceScale = Number((0.88 + priceT * 0.12).toFixed(4));

      // Price Gap reveals the saving LAST (after both shops are clearly shown)
      const savingT = easeOutCubic((p - 0.56) / 0.22);
      const savingAlpha = clamp01(savingT);
      const savingOffsetY = Math.round((1 - savingT) * 24);

      const exitRemaining = beat.endSec - tSec;
      const beatExitAlpha = exitRemaining < 0.18 ? clamp01(0.2 + (exitRemaining / 0.18) * 0.8) : 1;

      const runningTotal =
        card.slotId === 'family_basket' ? computeBasketRunningTotal(card, beat.index, p) : 0;

      return {
        tSec,
        scene: 'item',
        sceneProgress: p,
        beatIndex: beat.index,
        beatProgress: p,
        photoSlideX,
        photoZoom,
        photoAlpha,
        priceAlpha,
        priceScale,
        savingAlpha,
        savingOffsetY,
        runningTotal,
        beatExitAlpha,
        rotationDeg: 0,
      };
    }
  }

  // 3) Optional Family Basket real-savings summary beat
  if (
    timeline.summaryStartSec !== null &&
    timeline.summaryEndSec !== null &&
    tSec < timeline.summaryEndSec
  ) {
    const p = clamp01(
      (tSec - timeline.summaryStartSec) / Math.max(0.01, timeline.summaryEndSec - timeline.summaryStartSec)
    );
    const reveal = easeOutCubic(p / 0.35);
    return {
      tSec,
      scene: 'summary',
      sceneProgress: p,
      beatIndex: Math.max(0, timeline.itemCount - 1),
      beatProgress: 1,
      photoSlideX: 0,
      photoZoom: 1,
      photoAlpha: 1,
      priceAlpha: 1,
      priceScale: 1,
      savingAlpha: reveal,
      savingOffsetY: Math.round((1 - reveal) * 24),
      runningTotal: round2(card.basketTotal ?? 0),
      beatExitAlpha: p > 0.85 ? clamp01((1 - p) / 0.15) : 1,
      rotationDeg: 0,
    };
  }

  // 4) End card (final 2.0s)
  const endDur = Math.max(0.01, timeline.endEndSec - timeline.endStartSec);
  const p = clamp01((tSec - timeline.endStartSec) / endDur);
  const enterT = easeOutCubic(p / 0.25);
  return {
    tSec,
    scene: 'end',
    sceneProgress: p,
    beatIndex: Math.max(0, timeline.itemCount - 1),
    beatProgress: 1,
    photoSlideX: 0,
    photoZoom: 1,
    photoAlpha: enterT,
    priceAlpha: enterT,
    priceScale: 1,
    savingAlpha: 1,
    savingOffsetY: 0,
    runningTotal: round2(card.basketTotal ?? 0),
    beatExitAlpha: 1,
    rotationDeg: 0,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  fontSize = 26
): number {
  ctx.save();
  ctx.font = `700 ${fontSize}px ${BODY_FONT}`;
  const upper = text.toUpperCase();
  const w = Math.ceil(ctx.measureText(upper).width) + 44;
  const h = 50;
  ctx.fillStyle = bg;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(upper, x + 22, y + h / 2 + 1);
  ctx.restore();
  return w;
}

/**
 * Draws an unaltered product photo inside a crisp white card with gentle slow zoom.
 * Never crops, stretches, covers, or recolours packaging.
 */
function drawZoomedProductCard(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: string,
  zoom: number,
  radius = 32,
  pad = 26
): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.stroke();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // Clip cleanly inside white card so slow zoom stays razor neat
    roundRectPath(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(8, radius - 4));
    ctx.clip();

    const base = computeContainDrawRect(img.naturalWidth, img.naturalHeight, x, y, w, h, pad);
    const zw = base.width * zoom;
    const zh = base.height * zoom;
    const zx = base.x - (zw - base.width) / 2;
    const zy = base.y - (zh - base.height) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, zx, zy, zw, zh);
  }
  ctx.restore();
}

function drawSafeFooter(
  ctx: CanvasRenderingContext2D,
  shopText: string,
  validLabel: string,
  x: number,
  w: number,
  bottomY: number,
  color: string,
  muted: string,
  borderColor: string
): void {
  const dividerY = bottomY - 90;
  ctx.save();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, dividerY);
  ctx.lineTo(x + w, dividerY);
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.font = `700 28px ${BODY_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(shopText, x, dividerY + 12, w * 0.56);

  ctx.textAlign = 'right';
  ctx.font = `600 26px ${BODY_FONT}`;
  ctx.fillStyle = muted;
  ctx.fillText(formatValidUntilText(validLabel), x + w, dividerY + 14, w * 0.44);

  ctx.textAlign = 'left';
  ctx.font = `700 26px ${BODY_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(DAILY_PACK_FOOTER_URL, x, dividerY + 54, w * 0.46);

  ctx.textAlign = 'right';
  ctx.font = `500 24px ${BODY_FONT}`;
  ctx.fillStyle = muted;
  ctx.fillText(DAILY_PACK_DISCLAIMER, x + w, dividerY + 55, w * 0.52);
  ctx.restore();
}

function drawProgressDots(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  totalSec: number,
  tSec: number,
  accent: string,
  trackColor: string
): void {
  const pct = clamp01(tSec / Math.max(0.01, totalSec));
  ctx.save();
  ctx.fillStyle = trackColor;
  roundRectPath(ctx, x, y, w, 8, 4);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRectPath(ctx, x, y, Math.max(10, w * pct), 8, 4);
  ctx.fill();
  ctx.restore();
}

function drawPriceQualifiers(
  ctx: CanvasRenderingContext2D,
  truth: OfferPriceTruth,
  x: number,
  y: number,
  w: number,
  color: string,
  fontSize = 24
): number {
  const parts: string[] = [];
  if (truth.priceLabel) parts.push(truth.priceLabel);
  if (
    truth.multiBuyNote &&
    !truth.priceLabel?.includes('Any ') &&
    !truth.priceLabel?.includes('Multi-buy')
  ) {
    parts.push(truth.multiBuyNote);
  }
  if (parts.length === 0) return y;
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `600 ${fontSize}px ${BODY_FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(parts.join(' · '), x, y, w);
  ctx.restore();
  return y + fontSize + 10;
}

function getHookCopy(card: DailyPackCardData): {eyebrow: string; headline: string; sub: string} {
  if (card.slotId === 'price_gap') {
    const pairs = getCardPairs(card);
    const maxDiff = pairs.reduce((m, p) => Math.max(m, p.diff), 0);
    return {
      eyebrow: `${card.time} · PRICE GAP`,
      headline: maxDiff > 0 ? `SAVE UP TO ${formatZar(maxDiff)}` : 'BIG PRICE GAPS TODAY',
      sub:
        pairs.length > 1
          ? `${pairs.length} exact matches across SA shops`
          : 'Same item, two shops, one real gap',
    };
  }
  if (card.slotId === 'family_basket') {
    const shop = card.basketStore ? CONTENT_STORE_LABELS[card.basketStore] : 'One Shop';
    return {
      eyebrow: `${card.time} · FAMILY BASKET`,
      headline: `4 STAPLES AT ${shop.toUpperCase()}`,
      sub: 'Watch the real till total count up',
    };
  }
  const count = card.deadlineItems?.length ?? 0;
  return {
    eyebrow: `${card.time} · DEADLINE`,
    headline: card.validUntilIso ? `ENDS ${card.validUntilLabel?.toUpperCase() || 'SOON'}` : 'CHECK IN STORE',
    sub: `${count} verified special${count === 1 ? '' : 's'} ending soonest`,
  };
}

function drawEndCard(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  state: DailyVideoFrameState,
  contentX: number,
  contentTop: number,
  contentW: number,
  contentBottom: number
): void {
  const theme = getThemeById(card.themeId);
  const centerX = contentX + contentW / 2;
  const centerY = (contentTop + contentBottom) / 2 - 20;

  ctx.save();
  ctx.globalAlpha = state.photoAlpha;

  // Accent emblem bar
  ctx.fillStyle = theme.accent;
  roundRectPath(ctx, centerX - 64, centerY - 210, 128, 12, 6);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.text;
  ctx.font = `700 72px ${DISPLAY_FONT}`;
  const ctaLines = wrapCanvasTextLines(
    (t) => ctx.measureText(t).width,
    DAILY_VIDEO_CTA_LINE,
    contentW - 24,
    2
  );
  ctaLines.forEach((line, i) => {
    ctx.fillText(line, centerX, centerY - 150 + i * 82, contentW);
  });

  // High-contrast website badge
  const pillW = Math.min(contentW, 740);
  const pillY = centerY + ctaLines.length * 86 - 58;
  ctx.fillStyle = theme.accent;
  roundRectPath(ctx, centerX - pillW / 2, pillY, pillW, 124, 28);
  ctx.fill();
  ctx.fillStyle = theme.accentText;
  ctx.font = `700 50px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(DAILY_PACK_FOOTER_URL, centerX, pillY + 63, pillW - 44);

  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.muted;
  ctx.font = `600 32px ${BODY_FONT}`;
  ctx.fillText('Live SA supermarket prices', centerX, pillY + 170, contentW);

  ctx.font = `500 28px ${BODY_FONT}`;
  ctx.fillText(DAILY_PACK_DISCLAIMER, centerX, pillY + 224, contentW);

  ctx.restore();
}

function drawPriceGapBeat(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  state: DailyVideoFrameState,
  pair: PriceGapPair,
  imgs: {cheaper: HTMLImageElement | null; dearer: HTMLImageElement | null},
  totalPairs: number,
  contentX: number,
  contentTop: number,
  contentW: number,
  usableBottom: number
): void {
  const theme = getThemeById(card.themeId);
  const {cheaper, dearer, cheaperTruth, dearerTruth, diff, matchBasis} = pair;

  // Badge + counter
  drawBadge(
    ctx,
    `${state.beatIndex + 1}/${totalPairs} · ${matchBasis === 'barcode' ? 'Same barcode' : 'Same brand & size'}`,
    contentX,
    contentTop + 26,
    theme.badgeBg,
    theme.badgeText,
    24
  );

  // Product title
  ctx.fillStyle = theme.text;
  ctx.font = `700 46px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, cheaper.name, contentW, 2);
  nameLines.forEach((line, i) => ctx.fillText(line, contentX, contentTop + 100 + i * 54, contentW));

  const cardsTop = contentTop + 100 + nameLines.length * 54 + 34;
  const saveAreaH = 190;
  const cardGap = 20;
  const colW = (contentW - cardGap) / 2;
  const maxCardH = Math.max(460, usableBottom - cardsTop - saveAreaH - 28);
  const photoH = Math.max(270, maxCardH - 210);

  // Left card: CHEAPER shop
  const drawShopSide = (
    x: number,
    product: IndexedProduct,
    truth: OfferPriceTruth,
    img: HTMLImageElement | null,
    isWinner: boolean
  ) => {
    ctx.save();
    ctx.globalAlpha = state.photoAlpha;
    drawZoomedProductCard(
      ctx,
      img,
      x + (isWinner ? state.photoSlideX * 0.65 : state.photoSlideX),
      cardsTop,
      colW,
      photoH,
      isWinner ? theme.accent : theme.cardBorder,
      state.photoZoom,
      28,
      22
    );
    ctx.restore();

    // Store text header + price popping in after photo
    const tx = x + 6;
    const textTop = cardsTop + photoH + 22;
    ctx.save();
    ctx.globalAlpha = state.priceAlpha;
    ctx.translate(x + colW / 2, textTop + 56);
    ctx.scale(state.priceScale, state.priceScale);
    ctx.translate(-(x + colW / 2), -(textTop + 56));

    ctx.fillStyle = isWinner ? theme.accent : theme.muted;
    ctx.font = `700 28px ${BODY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(CONTENT_STORE_LABELS[product.store].toUpperCase(), tx, textTop, colW - 12);

    ctx.fillStyle = isWinner ? theme.accent : theme.text;
    ctx.font = `700 ${isWinner ? 74 : 58}px ${DISPLAY_FONT}`;
    ctx.fillText(formatZar(truth.displayPrice), tx, textTop + 38, colW - 12);

    drawPriceQualifiers(
      ctx,
      truth,
      tx,
      textTop + (isWinner ? 118 : 104),
      colW - 12,
      theme.muted,
      20
    );
    ctx.restore();
  };

  drawShopSide(contentX, cheaper, cheaperTruth, imgs.cheaper, true);
  drawShopSide(contentX + colW + cardGap, dearer, dearerTruth, imgs.dearer, false);

  // Saving revealed LAST (after both shops are shown side by side)
  if (state.savingAlpha > 0.01) {
    const sy = usableBottom - saveAreaH + 16 + state.savingOffsetY;
    ctx.save();
    ctx.globalAlpha = state.savingAlpha;
    ctx.fillStyle = theme.accent;
    roundRectPath(ctx, contentX, sy, contentW, 146, 28);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.accentText;
    ctx.font = `700 26px ${BODY_FONT}`;
    ctx.fillText('REAL PRICE GAP · SAVE', contentX + contentW / 2, sy + 20, contentW - 36);
    ctx.font = `700 72px ${DISPLAY_FONT}`;
    ctx.fillText(formatZar(diff), contentX + contentW / 2, sy + 54, contentW - 36);
    ctx.restore();
  }
}

function drawFamilyBasketBeat(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  state: DailyVideoFrameState,
  item: {product: IndexedProduct; truth: OfferPriceTruth},
  img: HTMLImageElement | null,
  totalItems: number,
  contentX: number,
  contentTop: number,
  contentW: number,
  usableBottom: number
): void {
  const theme = getThemeById(card.themeId);
  const storeName = card.basketStore ? CONTENT_STORE_LABELS[card.basketStore] : 'One Shop';

  drawBadge(
    ctx,
    `Item ${state.beatIndex + 1}/${totalItems} · ${storeName}`,
    contentX,
    contentTop + 26,
    theme.badgeBg,
    theme.badgeText,
    24
  );

  ctx.fillStyle = theme.text;
  ctx.font = `700 46px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, item.product.name, contentW, 2);
  nameLines.forEach((line, i) => ctx.fillText(line, contentX, contentTop + 100 + i * 54, contentW));

  const photoTop = contentTop + 100 + nameLines.length * 54 + 26;
  const priceAreaH = 152;
  const runningBarH = 148;
  const photoH = Math.max(360, usableBottom - photoTop - priceAreaH - runningBarH - 36);

  ctx.save();
  ctx.globalAlpha = state.photoAlpha;
  drawZoomedProductCard(
    ctx,
    img,
    contentX + state.photoSlideX,
    photoTop,
    contentW,
    photoH,
    theme.cardBorder,
    state.photoZoom,
    34,
    28
  );
  ctx.restore();

  // Item price pops in after photo
  const py = photoTop + photoH + 22;
  ctx.save();
  ctx.globalAlpha = state.priceAlpha;
  ctx.translate(contentX + 200, py + 44);
  ctx.scale(state.priceScale, state.priceScale);
  ctx.translate(-(contentX + 200), -(py + 44));
  ctx.fillStyle = theme.text;
  ctx.font = `700 84px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(formatZar(item.truth.displayPrice), contentX, py, contentW);
  drawPriceQualifiers(ctx, item.truth, contentX, py + 94, contentW, theme.muted, 24);
  ctx.restore();

  // Running total bar counting up smoothly
  const barY = usableBottom - runningBarH + 4;
  ctx.save();
  ctx.fillStyle = theme.bgAccent;
  roundRectPath(ctx, contentX, barY, contentW, runningBarH - 8, 26);
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  roundRectPath(ctx, contentX, barY, contentW, runningBarH - 8, 26);
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.muted;
  ctx.font = `700 24px ${BODY_FONT}`;
  ctx.fillText(`RUNNING TOTAL (${state.beatIndex + 1} OF ${totalItems})`, contentX + 28, barY + 20, contentW - 56);

  ctx.fillStyle = theme.accent;
  ctx.font = `700 68px ${DISPLAY_FONT}`;
  ctx.fillText(formatZar(state.runningTotal), contentX + 28, barY + 52, contentW - 56);
  ctx.restore();
}

function drawFamilyBasketSummary(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  state: DailyVideoFrameState,
  contentX: number,
  contentTop: number,
  contentW: number,
  usableBottom: number
): void {
  const theme = getThemeById(card.themeId);
  const storeName = card.basketStore ? CONTENT_STORE_LABELS[card.basketStore] : 'One Shop';
  const centerY = (contentTop + usableBottom) / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.muted;
  ctx.font = `700 32px ${BODY_FONT}`;
  ctx.fillText(`4 STAPLES AT ${storeName.toUpperCase()}`, contentX + contentW / 2, centerY - 220, contentW);

  ctx.fillStyle = theme.text;
  ctx.font = `700 112px ${DISPLAY_FONT}`;
  ctx.fillText(formatZar(card.basketTotal ?? 0), contentX + contentW / 2, centerY - 160, contentW);

  const hasMemberPrice = Boolean(card.basketItems?.some((i) => i.truth.isCardPrice));
  if (hasMemberPrice) {
    ctx.fillStyle = theme.muted;
    ctx.font = `600 26px ${BODY_FONT}`;
    ctx.fillText('Includes member / card prices', contentX + contentW / 2, centerY - 34, contentW);
  }

  if ((card.basketRealSaving ?? 0) > 0.005) {
    const sy = centerY + (hasMemberPrice ? 20 : 12) + state.savingOffsetY;
    ctx.globalAlpha = state.savingAlpha;
    ctx.fillStyle = theme.accent;
    roundRectPath(ctx, contentX + 24, sy, contentW - 48, 162, 30);
    ctx.fill();

    ctx.fillStyle = theme.accentText;
    ctx.font = `700 28px ${BODY_FONT}`;
    ctx.fillText('VERIFIED CATALOGUE SAVING', contentX + contentW / 2, sy + 24, contentW - 88);
    ctx.font = `700 78px ${DISPLAY_FONT}`;
    ctx.fillText(`SAVE ${formatZar(card.basketRealSaving ?? 0)}`, contentX + contentW / 2, sy + 64, contentW - 88);
  }
  ctx.restore();
}

function drawDeadlineBeat(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  state: DailyVideoFrameState,
  item: {product: IndexedProduct; truth: OfferPriceTruth},
  img: HTMLImageElement | null,
  totalItems: number,
  contentX: number,
  contentTop: number,
  contentW: number,
  usableBottom: number
): void {
  const theme = getThemeById(card.themeId);
  const storeName = CONTENT_STORE_LABELS[item.product.store];

  drawBadge(
    ctx,
    item.truth.validUntilIso
      ? `${state.beatIndex + 1}/${totalItems} · ENDS ${item.truth.validUntilLabel}`
      : `${state.beatIndex + 1}/${totalItems} · CHECK IN STORE`,
    contentX,
    contentTop + 26,
    theme.badgeBg,
    theme.badgeText,
    24
  );

  ctx.fillStyle = theme.text;
  ctx.font = `700 48px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, item.product.name, contentW, 2);
  nameLines.forEach((line, i) => ctx.fillText(line, contentX, contentTop + 100 + i * 56, contentW));

  const photoTop = contentTop + 100 + nameLines.length * 56 + 28;
  const priceBlockH = 228;
  const photoH = Math.max(380, usableBottom - photoTop - priceBlockH - 28);

  ctx.save();
  ctx.globalAlpha = state.photoAlpha;
  drawZoomedProductCard(
    ctx,
    img,
    contentX + state.photoSlideX,
    photoTop,
    contentW,
    photoH,
    theme.cardBorder,
    state.photoZoom,
    36,
    30
  );
  ctx.restore();

  const py = photoTop + photoH + 30;
  ctx.save();
  ctx.globalAlpha = state.priceAlpha;
  ctx.translate(contentX + 220, py + 58);
  ctx.scale(state.priceScale, state.priceScale);
  ctx.translate(-(contentX + 220), -(py + 58));

  ctx.fillStyle = theme.accent;
  ctx.font = `700 108px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(formatZar(item.truth.displayPrice), contentX, py, contentW);

  ctx.fillStyle = theme.text;
  ctx.font = `700 32px ${BODY_FONT}`;
  ctx.fillText(storeName, contentX, py + 120, contentW);

  drawPriceQualifiers(ctx, item.truth, contentX, py + 162, contentW, theme.muted, 24);
  ctx.restore();
}

/**
 * Renders one 1080×1920 silent-ready video frame for Price Gap, Family Basket, or Deadline.
 * Strictly keeps text inside TikTok safe zones, uses Space Grotesk / Inter, unaltered photos,
 * and text-only store names with valid-until date and disclaimer.
 */
export function renderDailyPackVideoFrame(
  ctx: CanvasRenderingContext2D,
  card: DailyPackCardData,
  tSec: number,
  images: DailyVideoImages,
  timeline: DailyVideoTimeline = computeDailyVideoTimeline(card)
): void {
  const spec = DAILY_PACK_FORMATS.tiktok;
  const theme = getThemeById(card.themeId);
  const state = computeDailyVideoFrameState(card, tSec, timeline);

  const contentX = spec.safeLeft;
  const contentW = spec.width - spec.safeLeft - spec.safeRight;
  const contentTop = spec.safeTop;
  const contentBottom = spec.height - spec.safeBottom;
  const usableBottom = contentBottom - 112;

  // Clean background + top accent bar
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, spec.width, spec.height);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, spec.width, 16);

  if (card.status === 'empty') {
    ctx.fillStyle = theme.text;
    ctx.font = `700 56px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(card.title, contentX, contentTop + 80, contentW);
    ctx.fillStyle = theme.muted;
    ctx.font = `500 32px ${BODY_FONT}`;
    const lines = wrapCanvasTextLines(
      (t) => ctx.measureText(t).width,
      card.emptyReason || 'No verified catalogue data today.',
      contentW,
      4
    );
    lines.forEach((line, i) => ctx.fillText(line, contentX, contentTop + 170 + i * 44, contentW));
    drawSafeFooter(ctx, 'Grocery Buddy ZA', '—', contentX, contentW, contentBottom, theme.text, theme.muted, theme.cardBorder);
    return;
  }

  // Smooth thin timeline progress bar inside top safe zone
  drawProgressDots(
    ctx,
    contentX,
    contentTop,
    contentW,
    timeline.totalDurationSec,
    state.tSec,
    theme.accent,
    theme.cardBorder
  );

  if (state.scene === 'end') {
    drawEndCard(ctx, card, state, contentX, contentTop + 20, contentW, contentBottom);
    return;
  }

  const shopLabel =
    card.slotId === 'price_gap' && card.pair
      ? `${CONTENT_STORE_LABELS[card.pair.cheaper.store]} vs ${CONTENT_STORE_LABELS[card.pair.dearer.store]}`
      : card.slotId === 'family_basket' && card.basketStore
        ? CONTENT_STORE_LABELS[card.basketStore]
        : card.deadlineItems?.[state.beatIndex]
          ? CONTENT_STORE_LABELS[card.deadlineItems[state.beatIndex].product.store]
          : 'SA Stores';
  const validLabel = card.validUntilLabel || 'Check in store';

  ctx.save();
  ctx.globalAlpha = state.beatExitAlpha;

  if (state.scene === 'hook') {
    const hook = getHookCopy(card);
    drawBadge(ctx, hook.eyebrow, contentX, contentTop + 28, theme.badgeBg, theme.badgeText, 24);

    ctx.fillStyle = theme.text;
    ctx.font = `700 72px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    const headlineLines = wrapCanvasTextLines(
      (t) => ctx.measureText(t).width,
      hook.headline,
      contentW,
      2
    );
    headlineLines.forEach((line, i) =>
      ctx.fillText(line, contentX, contentTop + 106 + i * 82, contentW)
    );

    const subY = contentTop + 106 + headlineLines.length * 82 + 12;
    ctx.fillStyle = theme.muted;
    ctx.font = `600 32px ${BODY_FONT}`;
    ctx.fillText(hook.sub, contentX, subY, contentW);

    // Product already visible on frame 0 with gentle drift zoom
    const photoY = subY + 64;
    const photoH = Math.max(460, usableBottom - photoY - 24);
    const heroImg =
      images.primary ??
      images.pairs?.[0]?.cheaper ??
      images.basket?.[0] ??
      images.deadline?.[0] ??
      null;
    drawZoomedProductCard(
      ctx,
      heroImg,
      contentX,
      photoY,
      contentW,
      photoH,
      theme.accent,
      state.photoZoom,
      36,
      32
    );
  } else if (state.scene === 'summary' && card.slotId === 'family_basket') {
    drawFamilyBasketSummary(ctx, card, state, contentX, contentTop, contentW, usableBottom);
  } else if (card.slotId === 'price_gap') {
    const pairs = getCardPairs(card);
    const pair = pairs[Math.min(state.beatIndex, pairs.length - 1)];
    if (pair) {
      const pairImgs = images.pairs?.[Math.min(state.beatIndex, Math.max(0, (images.pairs?.length ?? 1) - 1))] ?? {
        cheaper: images.primary ?? null,
        dearer: null,
      };
      drawPriceGapBeat(
        ctx,
        card,
        state,
        pair,
        pairImgs,
        pairs.length,
        contentX,
        contentTop,
        contentW,
        usableBottom
      );
    }
  } else if (card.slotId === 'family_basket') {
    const items = (card.basketItems ?? []).slice(0, 4);
    const item = items[Math.min(state.beatIndex, items.length - 1)];
    if (item) {
      const img = images.basket?.[state.beatIndex] ?? images.primary ?? null;
      drawFamilyBasketBeat(
        ctx,
        card,
        state,
        item,
        img,
        items.length,
        contentX,
        contentTop,
        contentW,
        usableBottom
      );
    }
  } else if (card.slotId === 'deadline') {
    const items = (card.deadlineItems ?? []).slice(0, 4);
    const item = items[Math.min(state.beatIndex, items.length - 1)];
    if (item) {
      const img = images.deadline?.[state.beatIndex] ?? images.primary ?? null;
      drawDeadlineBeat(
        ctx,
        card,
        state,
        item,
        img,
        items.length,
        contentX,
        contentTop,
        contentW,
        usableBottom
      );
    }
  }

  ctx.restore();

  drawSafeFooter(
    ctx,
    shopLabel,
    validLabel,
    contentX,
    contentW,
    contentBottom,
    theme.text,
    theme.muted,
    theme.cardBorder
  );
}

export async function shareOrDownloadMp4(
  blob: Blob,
  filename: string,
  title: string,
  caption: string
): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([blob], filename, {type: 'video/mp4'});
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : true;
    if (canShareFiles) {
      try {
        await navigator.share({title, text: caption, files: [file]});
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return 'shared';
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
