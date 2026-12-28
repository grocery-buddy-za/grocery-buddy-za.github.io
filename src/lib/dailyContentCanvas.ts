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
  type DailyPackFormat,
  formatValidUntilText,
  getThemeById,
} from './dailyContentPack';

const DISPLAY_FONT = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
const BODY_FONT = '"Inter", system-ui, -apple-system, sans-serif';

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

function drawCleanProductPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: string,
  radius = 36
): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.stroke();
  ctx.restore();

  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return;
  }

  // Strictly preserve aspect ratio, never stretch, crop, cover, or recolour packaging.
  const rect = computeContainDrawRect(img.naturalWidth, img.naturalHeight, x, y, w, h, 28);
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);
}

function drawHeaderBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string
): number {
  ctx.save();
  ctx.font = `700 28px ${BODY_FONT}`;
  const metrics = ctx.measureText(text.toUpperCase());
  const padX = 26;
  const h = 54;
  const w = Math.ceil(metrics.width) + padX * 2;
  ctx.fillStyle = bg;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), x + padX, y + h / 2 + 1);
  ctx.restore();
  return w;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  shopText: string,
  validUntilLabel: string,
  x: number,
  w: number,
  bottomY: number,
  color: string,
  muted: string,
  borderColor: string
): void {
  const dividerY = bottomY - 96;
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
  ctx.fillText(shopText, x, dividerY + 18, w * 0.56);

  ctx.font = `600 26px ${BODY_FONT}`;
  ctx.fillStyle = muted;
  ctx.textAlign = 'right';
  ctx.fillText(
    validUntilLabel === '—' ? '—' : formatValidUntilText(validUntilLabel),
    x + w,
    dividerY + 19,
    w * 0.44
  );

  ctx.textAlign = 'left';
  ctx.font = `700 26px ${BODY_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(DAILY_PACK_FOOTER_URL, x, dividerY + 58, w * 0.46);

  ctx.textAlign = 'right';
  ctx.font = `500 24px ${BODY_FONT}`;
  ctx.fillStyle = muted;
  ctx.fillText(DAILY_PACK_DISCLAIMER, x + w, dividerY + 59, w * 0.52);
  ctx.restore();
}

export interface RenderDailyPackImages {
  primary?: HTMLImageElement | null;
  secondary?: HTMLImageElement | null;
  basket?: Array<HTMLImageElement | null>;
}

export function renderDailyPackCanvas(
  canvas: HTMLCanvasElement,
  card: DailyPackCardData,
  format: DailyPackFormat,
  images: RenderDailyPackImages
): void {
  const spec = DAILY_PACK_FORMATS[format];
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = getThemeById(card.themeId);
  const {safeTop, safeBottom, safeLeft, safeRight} = spec;
  const contentX = safeLeft;
  const contentW = spec.width - safeLeft - safeRight;
  const contentTop = safeTop;
  const contentBottom = spec.height - safeBottom;
  const contentH = contentBottom - contentTop;

  // Clean retail advert background with subtle full-width accent bar
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, spec.width, spec.height);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, spec.width, 16);

  if (card.status === 'empty') {
    ctx.fillStyle = theme.text;
    ctx.font = `700 54px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(card.title, contentX, contentTop + 40, contentW);
    ctx.fillStyle = theme.muted;
    ctx.font = `500 32px ${BODY_FONT}`;
    const lines = wrapCanvasTextLines((t) => ctx.measureText(t).width, card.emptyReason || 'No verified data today.', contentW, 4);
    lines.forEach((line, i) => ctx.fillText(line, contentX, contentTop + 124 + i * 44));
    drawFooter(ctx, 'Grocery Buddy ZA', '—', contentX, contentW, contentBottom, theme.text, theme.muted, theme.cardBorder);
    return;
  }

  const isEditorial = card.layoutVariant === 'editorial_split';
  const footerReserve = 120;
  const usableBottom = contentBottom - footerReserve;

  const shopLabel =
    card.slotId === 'price_gap' && card.pair
      ? `${CONTENT_STORE_LABELS[card.pair.cheaper.store]} vs ${CONTENT_STORE_LABELS[card.pair.dearer.store]}`
      : card.slotId === 'family_basket' && card.basketStore
        ? CONTENT_STORE_LABELS[card.basketStore]
        : card.primaryProduct
          ? CONTENT_STORE_LABELS[card.primaryProduct.store]
          : 'SA Stores';

  const validLabel = card.validUntilLabel || 'Check in store';

  // Top badge row
  drawHeaderBadge(
    ctx,
    `${card.time} · ${card.title}`,
    contentX,
    contentTop,
    theme.badgeBg,
    theme.badgeText
  );

  // Slot-specific compositions: ONE large photo, ONE huge price, ONE message.
  if (card.slotId === 'price_gap' && card.pair) {
    const {cheaper, dearer, cheaperTruth, dearerTruth, diff} = card.pair;
    const headlineY = contentTop + 82;
    ctx.fillStyle = theme.text;
    ctx.font = `700 ${format === 'tiktok' ? 68 : 62}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`SAVE ${formatZar(diff)}`, contentX, headlineY, contentW);

    const subY = headlineY + (format === 'tiktok' ? 84 : 76);
    ctx.fillStyle = theme.muted;
    ctx.font = `500 32px ${BODY_FONT}`;
    const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, cheaper.name, contentW, 2);
    nameLines.forEach((line, i) => ctx.fillText(line, contentX, subY + i * 40));

    const photoY = subY + nameLines.length * 40 + 28;
    const priceBlockH = format === 'tiktok' ? 250 : 210;
    const photoH = Math.max(280, usableBottom - photoY - priceBlockH - 28);
    drawCleanProductPhoto(
      ctx,
      images.primary ?? null,
      contentX,
      photoY,
      contentW,
      photoH,
      theme.cardBorder,
      36
    );

    const py = photoY + photoH + 28;
    // Left: cheaper store (huge price)
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${format === 'tiktok' ? 92 : 84}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(formatZar(cheaperTruth.displayPrice), contentX, py, contentW * 0.56);

    ctx.fillStyle = theme.text;
    ctx.font = `700 30px ${BODY_FONT}`;
    ctx.fillText(CONTENT_STORE_LABELS[cheaper.store], contentX, py + (format === 'tiktok' ? 104 : 96), contentW * 0.56);
    if (cheaperTruth.priceLabel) {
      ctx.fillStyle = theme.muted;
      ctx.font = `500 24px ${BODY_FONT}`;
      ctx.fillText(cheaperTruth.priceLabel, contentX, py + (format === 'tiktok' ? 142 : 132), contentW * 0.56);
    }

    // Right: dearer store (smaller contrast price)
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.muted;
    ctx.font = `600 44px ${DISPLAY_FONT}`;
    ctx.fillText(formatZar(dearerTruth.displayPrice), contentX + contentW, py + 24, contentW * 0.42);
    ctx.font = `500 28px ${BODY_FONT}`;
    ctx.fillText(CONTENT_STORE_LABELS[dearer.store], contentX + contentW, py + 82, contentW * 0.42);
    if (dearerTruth.priceLabel) {
      ctx.font = `500 22px ${BODY_FONT}`;
      ctx.fillText(dearerTruth.priceLabel, contentX + contentW, py + 118, contentW * 0.42);
    }
    ctx.textAlign = 'left';
  } else if (card.slotId === 'hero_deal' && card.primaryProduct && card.primaryTruth) {
    const p = card.primaryProduct;
    const tr = card.primaryTruth;
    const headlineY = contentTop + 82;

    ctx.fillStyle = theme.text;
    ctx.font = `700 ${format === 'tiktok' ? 54 : 48}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, p.name, contentW, 2);
    nameLines.forEach((line, i) => ctx.fillText(line, contentX, headlineY + i * 56));

    const afterNameY = headlineY + nameLines.length * 56 + 24;
    const priceBlockH = format === 'tiktok' ? 230 : 196;
    const photoH = Math.max(300, usableBottom - afterNameY - priceBlockH - 28);

    const comparePrice =
      tr.wasPrice !== null
        ? tr.wasPrice
        : tr.isCardPrice && tr.shelfPrice > tr.displayPrice + 0.005
          ? tr.shelfPrice
          : null;
    const compareText =
      comparePrice !== null
        ? `${tr.comparePriceLabel === 'non-member price' || tr.isCardPrice ? 'NON-MEMBER PRICE' : 'WAS'} ${formatZar(comparePrice)}`
        : null;
    const compareFontSize = tr.comparePriceLabel === 'non-member price' || tr.isCardPrice ? 30 : 44;

    if (isEditorial) {
      // Price sits right above photo
      if (compareText) {
        ctx.font = `600 ${compareFontSize}px ${DISPLAY_FONT}`;
        ctx.fillStyle = theme.muted;
        const w = Math.min(contentW, ctx.measureText(compareText).width);
        ctx.fillText(compareText, contentX, afterNameY + (compareFontSize < 40 ? 8 : 0), contentW);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        const strikeY = afterNameY + (compareFontSize < 40 ? 25 : 26);
        ctx.moveTo(contentX, strikeY);
        ctx.lineTo(contentX + w, strikeY);
        ctx.stroke();
      }
      ctx.fillStyle = theme.accent;
      ctx.font = `700 ${format === 'tiktok' ? 128 : 112}px ${DISPLAY_FONT}`;
      ctx.fillText(formatZar(tr.displayPrice), contentX, afterNameY + 52, contentW);
      if (tr.priceLabel) {
        ctx.fillStyle = theme.muted;
        ctx.font = `600 28px ${BODY_FONT}`;
        ctx.fillText(tr.priceLabel, contentX, afterNameY + (format === 'tiktok' ? 186 : 168), contentW);
      }
      drawCleanProductPhoto(
        ctx,
        images.primary ?? null,
        contentX,
        afterNameY + priceBlockH + 16,
        contentW,
        Math.max(260, usableBottom - (afterNameY + priceBlockH + 16) - 12),
        theme.cardBorder,
        36
      );
    } else {
      drawCleanProductPhoto(ctx, images.primary ?? null, contentX, afterNameY, contentW, photoH, theme.cardBorder, 36);
      const py = afterNameY + photoH + 26;
      if (compareText) {
        ctx.font = `600 ${compareFontSize}px ${DISPLAY_FONT}`;
        ctx.fillStyle = theme.muted;
        const w = Math.min(contentW, ctx.measureText(compareText).width);
        ctx.fillText(compareText, contentX, py + (compareFontSize < 40 ? 8 : 0), contentW);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        const strikeY = py + (compareFontSize < 40 ? 25 : 26);
        ctx.moveTo(contentX, strikeY);
        ctx.lineTo(contentX + w, strikeY);
        ctx.stroke();
      }
      ctx.fillStyle = theme.accent;
      ctx.font = `700 ${format === 'tiktok' ? 124 : 108}px ${DISPLAY_FONT}`;
      ctx.fillText(formatZar(tr.displayPrice), contentX, py + 50, contentW);
      if (tr.priceLabel) {
        ctx.fillStyle = theme.muted;
        ctx.font = `600 28px ${BODY_FONT}`;
        ctx.fillText(tr.priceLabel, contentX, py + (format === 'tiktok' ? 182 : 164), contentW);
      }
    }
  } else if (card.slotId === 'family_basket' && card.basketItems && card.basketItems.length > 0) {
    const headlineY = contentTop + 82;
    ctx.fillStyle = theme.text;
    ctx.font = `700 ${format === 'tiktok' ? 58 : 52}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`4 STAPLES · ${shopLabel.toUpperCase()}`, contentX, headlineY, contentW);

    const gridTop = headlineY + 78;
    const totalBlockH = 190;
    const gridH = Math.max(380, usableBottom - gridTop - totalBlockH - 24);
    const gap = 20;
    const cellW = (contentW - gap) / 2;
    const cellH = (gridH - gap) / 2;

    card.basketItems.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = contentX + col * (cellW + gap);
      const cy = gridTop + row * (cellH + gap);
      const photoH = Math.max(116, cellH - 134);
      drawCleanProductPhoto(ctx, images.basket?.[idx] ?? null, cx, cy, cellW, photoH, theme.cardBorder, 24);

      ctx.fillStyle = theme.text;
      ctx.font = `600 24px ${BODY_FONT}`;
      ctx.textBaseline = 'top';
      const lines = wrapCanvasTextLines((t) => ctx.measureText(t).width, item.product.name, cellW, 2);
      lines.forEach((line, l) => ctx.fillText(line, cx, cy + photoH + 10 + l * 28, cellW));

      ctx.fillStyle = theme.accent;
      ctx.font = `700 34px ${DISPLAY_FONT}`;
      ctx.fillText(formatZar(item.truth.displayPrice), cx, cy + photoH + 66, cellW);

      if (item.truth.priceLabel) {
        ctx.fillStyle = theme.muted;
        ctx.font = `600 19px ${BODY_FONT}`;
        ctx.fillText(item.truth.priceLabel, cx, cy + photoH + 104, cellW);
      }
    });

    const ty = gridTop + gridH + 26;
    ctx.fillStyle = theme.muted;
    ctx.font = `600 28px ${BODY_FONT}`;
    ctx.fillText('BASKET TOTAL', contentX, ty);
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${format === 'tiktok' ? 96 : 86}px ${DISPLAY_FONT}`;
    ctx.fillText(formatZar(card.basketTotal ?? 0), contentX, ty + 36, contentW * 0.65);

    if ((card.basketRealSaving ?? 0) > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.text;
      ctx.font = `700 32px ${DISPLAY_FONT}`;
      ctx.fillText(`Save ${formatZar(card.basketRealSaving ?? 0)}`, contentX + contentW, ty + 64, contentW * 0.35);
      ctx.textAlign = 'left';
    }
  } else if (card.slotId === 'guess_the_price' && card.primaryProduct && card.guessOptions) {
    const headlineY = contentTop + 82;
    ctx.fillStyle = theme.text;
    ctx.font = `700 ${format === 'tiktok' ? 62 : 56}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText('GUESS THE PRICE?', contentX, headlineY, contentW);

    ctx.fillStyle = theme.muted;
    ctx.font = `500 30px ${BODY_FONT}`;
    const nameLines = wrapCanvasTextLines((t) => ctx.measureText(t).width, card.primaryProduct.name, contentW, 2);
    nameLines.forEach((line, i) => ctx.fillText(line, contentX, headlineY + 74 + i * 38));

    const memberNote = card.primaryTruth?.priceLabel ? 36 : 0;
    if (card.primaryTruth?.priceLabel) {
      ctx.fillStyle = theme.accent;
      ctx.font = `600 24px ${BODY_FONT}`;
      ctx.fillText(
        card.primaryTruth.priceLabel,
        contentX,
        headlineY + 74 + nameLines.length * 38 + 4,
        contentW
      );
    }

    const photoY = headlineY + 74 + nameLines.length * 38 + memberNote + 26;
    const optsBlockH = 210;
    const photoH = Math.max(260, usableBottom - photoY - optsBlockH - 28);
    drawCleanProductPhoto(ctx, images.primary ?? null, contentX, photoY, contentW, photoH, theme.cardBorder, 36);

    // 3 options A / B / C — NEVER highlight or reveal the answer on the image!
    const oy = photoY + photoH + 30;
    const letters = ['A', 'B', 'C'];
    const gap = 18;
    const pillW = (contentW - gap * 2) / 3;
    const pillH = 112;
    card.guessOptions.slice(0, 3).forEach((val, idx) => {
      const px = contentX + idx * (pillW + gap);
      ctx.fillStyle = theme.bgAccent;
      roundRectPath(ctx, px, oy, pillW, pillH, 20);
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3;
      roundRectPath(ctx, px, oy, pillW, pillH, 20);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = theme.accent;
      ctx.font = `700 28px ${BODY_FONT}`;
      ctx.fillText(letters[idx], px + pillW / 2, oy + 18);
      ctx.fillStyle = theme.text;
      ctx.font = `700 40px ${DISPLAY_FONT}`;
      ctx.fillText(formatZar(val), px + pillW / 2, oy + 54, pillW - 18);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.muted;
    ctx.font = `600 28px ${BODY_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Answer in the caption 👇', contentX + contentW / 2, oy + pillH + 26);
    ctx.textAlign = 'left';
  } else if (card.slotId === 'deadline' && card.deadlineItems && card.deadlineItems.length > 0) {
    const headlineY = contentTop + 82;
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${format === 'tiktok' ? 60 : 54}px ${DISPLAY_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      card.validUntilIso ? `ENDS ${validLabel.toUpperCase()}` : 'CHECK IN STORE',
      contentX,
      headlineY,
      contentW
    );

    const lead = card.deadlineItems[0];
    ctx.fillStyle = theme.text;
    ctx.font = `600 32px ${BODY_FONT}`;
    ctx.fillText(`${card.deadlineItems.length} verified specials ending soonest`, contentX, headlineY + 72, contentW);

    const photoY = headlineY + 128;
    const shownItems = card.deadlineItems.slice(0, 3);
    const listH = Math.max(
      230,
      shownItems.reduce((sum, item, idx) => sum + (idx === 0 ? 72 : 58) + (item.truth.priceLabel ? 22 : 0), 20)
    );
    const photoH = Math.max(240, usableBottom - photoY - listH - 24);
    drawCleanProductPhoto(ctx, images.primary ?? null, contentX, photoY, contentW, photoH, theme.cardBorder, 36);

    let ry = photoY + photoH + 26;
    shownItems.forEach((item, idx) => {
      ctx.fillStyle = idx === 0 ? theme.accent : theme.text;
      ctx.font = `700 ${idx === 0 ? 48 : 34}px ${DISPLAY_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'right';
      ctx.fillText(formatZar(item.truth.displayPrice), contentX + contentW, ry, contentW * 0.34);

      ctx.textAlign = 'left';
      ctx.fillStyle = theme.text;
      ctx.font = `600 ${idx === 0 ? 30 : 26}px ${BODY_FONT}`;
      ctx.fillText(item.product.name, contentX, ry + 6, contentW * 0.63);
      if (item.truth.priceLabel) {
        ctx.fillStyle = theme.muted;
        ctx.font = `600 20px ${BODY_FONT}`;
        ctx.fillText(item.truth.priceLabel, contentX, ry + (idx === 0 ? 42 : 36), contentW * 0.63);
      }
      ry += (idx === 0 ? 68 : 54) + (item.truth.priceLabel ? 22 : 0);
    });
    void lead;
  }

  // Always include shop name, valid-until date, grocerybuddyza.co.za, and disclaimer
  drawFooter(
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

  // Subtle unused height note avoided
  void contentH;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareOrDownloadPng(
  blob: Blob,
  filename: string,
  title: string,
  caption: string
): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([blob], filename, {type: 'image/png'});
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : true;
    if (canShareFiles) {
      try {
        await navigator.share({title, text: caption, files: [file]});
        return 'shared';
      } catch (err) {
        // User cancel shouldn't force download
        if (err instanceof Error && err.name === 'AbortError') return 'shared';
      }
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
