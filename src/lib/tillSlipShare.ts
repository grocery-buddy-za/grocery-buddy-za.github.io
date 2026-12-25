import {formatZar} from './format';
import {buildPersonalInflationShareSummaryText} from './personalInflation';
import {MAX_SLIP_STORES, type TillSlipSelection} from './tillSlipPicker';
import {buildShareFooterLine, SHARED_LIST_TRACKED_URL} from './shareLinks';
import type {PersonalInflationResult} from '../types/grocery';

const SHARE_APP_URL = SHARED_LIST_TRACKED_URL;

export interface ShareTillSlipResult {
  status: 'shared' | 'downloaded' | 'copied' | 'cancelled' | 'error';
  message: string;
}

export function buildTillSlipShareText(selection: TillSlipSelection): string {
  const cheapest = selection.stores[0];
  const sizePart = selection.sizeLabel ? ` (${selection.sizeLabel})` : '';
  const savePart =
    selection.savingRand > 0
      ? ` — save ${formatZar(selection.savingRand)} at ${cheapest?.storeLabel || 'the cheapest till'}`
      : '';
  return `${selection.headline.text}\n${selection.productName}${sizePart}${savePart}.\n${buildShareFooterLine('list')}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawDashedDivider(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders the daily till slip cleanly onto an offscreen canvas and encodes a PNG Blob.
 * Keeps bundle size tiny by drawing directly with 2D canvas primitives (zero dependencies).
 */
export async function renderTillSlipShareBlob(
  selection: TillSlipSelection
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const width = 760;
  const stores = selection.stores.slice(0, MAX_SLIP_STORES);
  const toothH = 14;
  const slipBodyH = 290 + stores.length * 64;
  const approxHeadlineLines = selection.headline.text.length > 28 ? 2 : 1;
  const estSlipTop = 102 + approxHeadlineLines * 50 + 26;
  const height = estSlipTop + slipBodyH + toothH + 74;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background flyer yellow
  ctx.fillStyle = '#FFD600';
  ctx.fillRect(0, 0, width, height);

  // Subtle top brand line
  ctx.fillStyle = '#111111';
  drawRoundedRectPath(ctx, 64, 44, 34, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#FFD600';
  ctx.font = '800 16px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('GB', 81, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('GROCERY BUDDY ZA · TILL CHECK', 112, 62);

  // Headline
  ctx.font = '800 44px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  const headlineLines = wrapTextLines(ctx, selection.headline.text, width - 128, 2);
  let headlineY = 102;
  for (const line of headlineLines) {
    ctx.fillText(line, 64, headlineY);
    headlineY += 50;
  }

  // Receipt paper card with sawtooth top & bottom edges
  const slipX = 72;
  const slipW = width - 144;
  const teeth = 24;
  const toothW = slipW / teeth;
  const slipTop = headlineY + 26;

  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;

  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.moveTo(slipX, slipTop + toothH);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop);
    ctx.lineTo(slipX + (i + 1) * toothW, slipTop + toothH);
  }
  ctx.lineTo(slipX + slipW, slipTop + slipBodyH);
  for (let i = teeth - 1; i >= 0; i--) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop + slipBodyH + toothH);
    ctx.lineTo(slipX + i * toothW, slipTop + slipBodyH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Inner receipt content
  const padX = slipX + 42;
  const rightX = slipX + slipW - 42;
  let y = slipTop + toothH + 34;

  ctx.font = '700 19px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#27272A';
  ctx.textAlign = 'left';
  ctx.fillText('TILL CHECK · SA', padX, y);

  ctx.textAlign = 'right';
  const statusLabel = selection.isExample
    ? 'EXAMPLE'
    : selection.validUntilLabel.toUpperCase();
  ctx.fillStyle = selection.isExample ? '#9A3412' : '#27272A';
  ctx.fillText(statusLabel, rightX, y);

  y += 38;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 28;

  // Size badge on right
  let sizeBadgeW = 0;
  if (selection.sizeLabel) {
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    sizeBadgeW = Math.ceil(ctx.measureText(selection.sizeLabel).width) + 24;
    ctx.fillStyle = '#F4F1E8';
    drawRoundedRectPath(ctx, rightX - sizeBadgeW, y - 4, sizeBadgeW, 34, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(17, 17, 17, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.fillText(selection.sizeLabel, rightX - sizeBadgeW / 2, y + 3);
  }

  // Product name
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '800 28px "JetBrains Mono", ui-monospace, monospace';
  const nameLines = wrapTextLines(
    ctx,
    selection.productName,
    slipW - 96 - sizeBadgeW,
    2
  );
  for (const line of nameLines) {
    ctx.fillText(line, padX, y);
    y += 34;
  }

  y += 18;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 28;

  // Store rows
  for (const row of stores) {
    ctx.textAlign = 'left';
    ctx.fillStyle = row.isCheapest ? '#111111' : '#52525B';
    ctx.font = row.isCheapest
      ? '800 25px "JetBrains Mono", ui-monospace, monospace'
      : '500 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(row.storeLabel, padX, y);

    if (row.isCheapest && !row.isSamePriceTie) {
      const storeW = ctx.measureText(row.storeLabel).width;
      const stampX = padX + storeW + 18;
      ctx.save();
      ctx.translate(stampX + 54, y + 12);
      ctx.rotate(-0.08);
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-54, -14, 108, 28);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '900 15px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CHEAPEST', 0, -7);
      ctx.restore();
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#111111';
    ctx.font = row.isCheapest
      ? '800 27px "JetBrains Mono", ui-monospace, monospace'
      : '600 25px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(row.formattedPrice, rightX, y);
    y += 60;
  }

  drawDashedDivider(ctx, padX, rightX, y);
  y += 26;

  // Footer YOU SAVE
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '800 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(selection.savingRand > 0 ? 'YOU SAVE' : 'PRICE MATCH', padX, y + 8);

  if (selection.savingRand > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#B91C1C';
    ctx.font = '900 42px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(formatZar(selection.savingRand), rightX, y);
  }

  // Disclaimer & URL below slip
  const bottomY = slipTop + slipBodyH + toothH + 26;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.8)';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Prices vary by store and province · www.grocerybuddyza.co.za',
    width / 2,
    Math.min(height - 38, bottomY)
  );

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareTillSlip(
  selection: TillSlipSelection
): Promise<ShareTillSlipResult> {
  const caption = buildTillSlipShareText(selection);
  const title = `${selection.productName} — Till Check`;

  try {
    const blob = await renderTillSlipShareBlob(selection);
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (blob && typeof File !== 'undefined' && nav?.share) {
      const file = new File([blob], 'grocery-buddy-till-slip.png', {
        type: 'image/png',
      });
      const canShareFiles =
        typeof nav.canShare === 'function' && nav.canShare({files: [file]});
      if (canShareFiles) {
        await nav.share({
          files: [file],
          title,
          text: caption,
          url: SHARE_APP_URL,
        });
        return {status: 'shared', message: 'Slip shared'};
      }
    }

    if (nav?.share) {
      await nav.share({
        title,
        text: caption,
        url: SHARE_APP_URL,
      });
      return {status: 'shared', message: 'Slip shared'};
    }

    // Fallback: download PNG slip image AND copy caption/link if clipboard available
    if (blob && typeof document !== 'undefined') {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'grocery-buddy-till-slip.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      if (nav?.clipboard?.writeText) {
        void nav.clipboard.writeText(caption).catch(() => {});
      }
      return {
        status: 'downloaded',
        message: 'Slip image saved to device',
      };
    }

    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(caption);
      return {status: 'copied', message: 'Link & saving copied'};
    }

    return {status: 'error', message: 'Sharing not available on this browser'};
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') {
      return {status: 'cancelled', message: ''};
    }
    return {
      status: 'error',
      message: 'Could not share slip right now',
    };
  }
}

export async function renderPersonalInflationShareBlob(
  result: PersonalInflationResult
): Promise<Blob | null> {
  if (typeof document === 'undefined' || result.status !== 'ready' || result.weightedInflationPct === null) {
    return null;
  }

  const topMovers = result.items.slice(0, 5);
  const width = 760;
  const toothH = 14;
  const slipTop = 180;
  const slipBodyH = 290 + topMovers.length * 56;
  const height = slipTop + slipBodyH + toothH + 74;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFD600';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#111111';
  drawRoundedRectPath(ctx, 64, 44, 34, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#FFD600';
  ctx.font = '800 16px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('GB', 81, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('GROCERY BUDDY ZA · BASKET INFLATION', 112, 62);

  ctx.font = '800 40px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('My Personal Basket Change', 64, 104);

  const slipX = 72;
  const slipW = width - 144;
  const teeth = 24;
  const toothW = slipW / teeth;

  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.moveTo(slipX, slipTop + toothH);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop);
    ctx.lineTo(slipX + (i + 1) * toothW, slipTop + toothH);
  }
  ctx.lineTo(slipX + slipW, slipTop + slipBodyH);
  for (let i = teeth - 1; i >= 0; i--) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop + slipBodyH + toothH);
    ctx.lineTo(slipX + i * toothW, slipTop + slipBodyH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const padX = slipX + 42;
  const rightX = slipX + slipW - 42;
  let y = slipTop + toothH + 32;

  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#27272A';
  ctx.textAlign = 'left';
  ctx.fillText(`${result.repeatProductCount} REPEAT ITEMS · ${result.monthCount} MONTHS`, padX, y);

  y += 38;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 28;

  const pct = result.weightedInflationPct;
  const sign = pct > 0 ? '+' : '';
  ctx.fillStyle = pct > 0 ? '#B91C1C' : '#047857';
  ctx.font = '900 52px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${sign}${pct.toFixed(1)}%`, padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#3F3F46';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Weighted repeat basket', rightX, y + 18);

  y += 74;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 24;

  for (const item of topMovers) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111111';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    const label = wrapTextLines(ctx, item.displayName, slipW - 260, 1)[0] || item.displayName;
    ctx.fillText(label, padX, y);

    const itemSign = item.changePct > 0 ? '+' : '';
    ctx.textAlign = 'right';
    ctx.fillStyle = item.changePct > 0 ? '#B91C1C' : item.changePct < 0 ? '#047857' : '#3F3F46';
    ctx.fillText(`${itemSign}${item.changePct.toFixed(1)}%`, rightX, y);
    y += 54;
  }

  drawDashedDivider(ctx, padX, rightX, y);
  y += 22;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Aggregate summary only · No store branch or personal details', padX, y);

  const bottomY = slipTop + slipBodyH + toothH + 26;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.8)';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Track your own slips · www.grocerybuddyza.co.za', width / 2, Math.min(height - 38, bottomY));

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function sharePersonalInflationCard(
  result: PersonalInflationResult
): Promise<ShareTillSlipResult> {
  if (result.status !== 'ready' || result.weightedInflationPct === null) {
    return {status: 'error', message: 'Not enough repeat items yet'};
  }
  const caption = buildPersonalInflationShareSummaryText(result);
  const title = 'My Personal Basket Inflation — Grocery Buddy ZA';
  try {
    const blob = await renderPersonalInflationShareBlob(result);
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (blob && typeof File !== 'undefined' && nav?.share) {
      const file = new File([blob], 'personal-basket-inflation.png', {type: 'image/png'});
      const canShareFiles = typeof nav.canShare === 'function' && nav.canShare({files: [file]});
      if (canShareFiles) {
        await nav.share({files: [file], title, text: caption, url: SHARE_APP_URL});
        return {status: 'shared', message: 'Summary card shared'};
      }
    }

    if (nav?.share) {
      await nav.share({title, text: caption, url: SHARE_APP_URL});
      return {status: 'shared', message: 'Summary shared'};
    }

    if (blob && typeof document !== 'undefined') {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'personal-basket-inflation.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      if (nav?.clipboard?.writeText) {
        void nav.clipboard.writeText(caption).catch(() => {});
      }
      return {status: 'downloaded', message: 'Inflation card image saved'};
    }

    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(caption);
      return {status: 'copied', message: 'Summary copied'};
    }

    return {status: 'error', message: 'Sharing not available on this browser'};
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') return {status: 'cancelled', message: ''};
    return {status: 'error', message: 'Could not share summary card right now'};
  }
}

export interface StokvelShareCardInput {
  stokvelName: string;
  dateLabel: string;
  buyingModeLabel: string;
  memberCount: number;
  hamperLineLabels: string[];
  totalCost: number;
  perMemberCost: number;
  bestShopLabel: string;
  potPaidSoFar: number;
  includeWhoPaid: boolean;
  paidMemberNames?: string[];
  captionText: string;
}

export async function renderStokvelShareBlob(
  input: StokvelShareCardInput
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const lines = input.hamperLineLabels.slice(0, 8);
  const extraLineCount = Math.max(0, input.hamperLineLabels.length - lines.length);
  const paidRowHeight =
    input.includeWhoPaid && (input.paidMemberNames?.length || 0) > 0 ? 74 : 0;

  const width = 760;
  const toothH = 14;
  const slipTop = 178;
  const slipBodyH =
    330 +
    Math.max(1, lines.length) * 40 +
    (extraLineCount > 0 ? 32 : 0) +
    paidRowHeight;
  const height = slipTop + slipBodyH + toothH + 78;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFD600';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#111111';
  drawRoundedRectPath(ctx, 64, 44, 34, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#FFD600';
  ctx.font = '800 16px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('GB', 81, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('GROCERY BUDDY ZA · STOKVEL SUMMARY', 112, 62);

  ctx.font = '800 38px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  const titleLine =
    wrapTextLines(ctx, input.stokvelName || 'Stokvel Plan', width - 128, 1)[0] ||
    'Stokvel Plan';
  ctx.fillText(titleLine, 64, 102);

  const slipX = 72;
  const slipW = width - 144;
  const teeth = 24;
  const toothW = slipW / teeth;

  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.moveTo(slipX, slipTop + toothH);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop);
    ctx.lineTo(slipX + (i + 1) * toothW, slipTop + toothH);
  }
  ctx.lineTo(slipX + slipW, slipTop + slipBodyH);
  for (let i = teeth - 1; i >= 0; i--) {
    ctx.lineTo(slipX + i * toothW + toothW / 2, slipTop + slipBodyH + toothH);
    ctx.lineTo(slipX + i * toothW, slipTop + slipBodyH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const padX = slipX + 42;
  const rightX = slipX + slipW - 42;
  let y = slipTop + toothH + 30;

  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#27272A';
  ctx.textAlign = 'left';
  ctx.fillText(`${input.memberCount} MEMBERS · ${input.buyingModeLabel}`, padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(input.dateLabel.toUpperCase(), rightX, y);

  y += 34;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 24;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
  if (lines.length === 0) {
    ctx.fillText('No hamper items added yet', padX, y);
    y += 40;
  } else {
    for (const itemLabel of lines) {
      const clipped = wrapTextLines(ctx, itemLabel, slipW - 96, 1)[0] || itemLabel;
      ctx.fillText(`• ${clipped}`, padX, y);
      y += 40;
    }
    if (extraLineCount > 0) {
      ctx.fillStyle = '#52525B';
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`+ ${extraLineCount} more items`, padX, y);
      y += 32;
    }
  }

  y += 8;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 26;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#3F3F46';
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`BEST SHOP: ${input.bestShopLabel.toUpperCase()}`, padX, y);
  y += 36;

  ctx.fillStyle = '#111111';
  ctx.font = '800 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('ALL HAMPERS TOTAL', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(formatZar(input.totalCost), rightX, y);
  y += 38;

  ctx.textAlign = 'left';
  ctx.fillText('PER MEMBER SHARE', padX, y + 6);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#B91C1C';
  ctx.font = '900 36px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(formatZar(input.perMemberCost), rightX, y);
  y += 48;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#047857';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`POT SAVED SO FAR: ${formatZar(input.potPaidSoFar)}`, padX, y);
  y += 30;

  if (input.includeWhoPaid && (input.paidMemberNames?.length || 0) > 0) {
    drawDashedDivider(ctx, padX, rightX, y);
    y += 18;
    ctx.fillStyle = '#27272A';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    const namesText = `Contributions recorded: ${input.paidMemberNames!.join(', ')}`;
    const wrapped = wrapTextLines(ctx, namesText, slipW - 84, 2);
    for (const wLine of wrapped) {
      ctx.fillText(wLine, padX, y);
      y += 24;
    }
  }

  const bottomY = slipTop + slipBodyH + toothH + 24;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.85)';
  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Planning & record-keeping only · No payments handled · www.grocerybuddyza.co.za',
    width / 2,
    Math.min(height - 36, bottomY)
  );

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareStokvelCard(
  input: StokvelShareCardInput
): Promise<ShareTillSlipResult> {
  const title = `${input.stokvelName || 'Stokvel'} — Group Grocery Summary`;
  const caption = input.captionText;
  try {
    const blob = await renderStokvelShareBlob(input);
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (blob && typeof File !== 'undefined' && nav?.share) {
      const file = new File([blob], 'grocery-buddy-stokvel-summary.png', {
        type: 'image/png',
      });
      const canShareFiles =
        typeof nav.canShare === 'function' && nav.canShare({files: [file]});
      if (canShareFiles) {
        await nav.share({files: [file], title, text: caption, url: SHARE_APP_URL});
        return {status: 'shared', message: 'Stokvel summary shared'};
      }
    }

    if (blob && typeof document !== 'undefined') {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'grocery-buddy-stokvel-summary.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      if (nav?.clipboard?.writeText) {
        void nav.clipboard.writeText(caption).catch(() => {});
      }
      return {status: 'downloaded', message: 'Stokvel slip image downloaded'};
    }

    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(caption);
      return {status: 'copied', message: 'Summary text copied'};
    }

    return {status: 'error', message: 'Sharing not available on this browser'};
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') return {status: 'cancelled', message: ''};
    return {status: 'error', message: 'Could not share Stokvel summary'};
  }
}
