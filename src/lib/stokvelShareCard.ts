import type {Stokvel} from '../types/grocery';
import {formatZar} from './format';
import type {HamperCostAnalysis, StokvelPotProjection} from './stokvel';

const SHARE_APP_URL = 'https://www.grocerybuddyza.co.za';

export interface ShareStokvelResult {
  status: 'shared' | 'downloaded' | 'copied' | 'cancelled' | 'error';
  message: string;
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
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.22)';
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

export interface RenderStokvelCardParams {
  stokvel: Stokvel;
  cost: HamperCostAnalysis;
  pot: StokvelPotProjection;
  /** Defaults to false: NO member amounts or payment status are rendered on the card. */
  includeWhoHasPaid?: boolean;
}

/**
 * Renders a branded PNG summary card for a stokvel group using the Till Slip 2D canvas style.
 * By default, member amounts and payment standings are omitted for privacy.
 */
export async function renderStokvelShareBlob({
  stokvel,
  cost,
  pot,
  includeWhoHasPaid = false,
}: RenderStokvelCardParams): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const width = 780;
  const visibleItems = (stokvel.hamperLines || []).slice(0, 14);
  const extraItemsCount = Math.max(0, (stokvel.hamperLines || []).length - visibleItems.length);
  const paidRows = includeWhoHasPaid ? pot.memberStandings.slice(0, 16) : [];
  const headerBlockH = 192;
  const itemsBlockH = 74 + Math.max(1, visibleItems.length) * 34 + (extraItemsCount > 0 ? 30 : 0);
  const summaryBlockH = 160;
  const paidBlockH = includeWhoHasPaid ? 76 + Math.max(1, paidRows.length) * 32 : 0;
  const footerH = 88;
  const height = headerBlockH + itemsBlockH + summaryBlockH + paidBlockH + footerH + 80;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Brand yellow background matching TillSlipArtwork
  ctx.fillStyle = '#FFD600';
  ctx.fillRect(0, 0, width, height);

  // Top brand badge
  ctx.fillStyle = '#111111';
  drawRoundedRectPath(ctx, 56, 40, 36, 36, 9);
  ctx.fill();
  ctx.fillStyle = '#FFD600';
  ctx.font = '800 17px Outfit, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('GB', 74, 59);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('GROCERY BUDDY ZA · STOKVEL PLAN', 106, 59);

  // Title
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#111111';
  ctx.font = '800 40px Outfit, system-ui, sans-serif';
  const nameLines = wrapTextLines(ctx, stokvel.name || 'Stokvel Group', width - 112, 2);
  let y = 96;
  for (const line of nameLines) {
    ctx.fillText(line, 56, y);
    y += 46;
  }

  // Receipt-style white card
  const cardX = 56;
  const cardW = width - 112;
  const cardTop = headerBlockH;
  const cardH = height - cardTop - footerH;

  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 17, 0.2)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#FFFDF7';
  drawRoundedRectPath(ctx, cardX, cardTop, cardW, cardH, 20);
  ctx.fill();
  ctx.restore();

  const padX = cardX + 36;
  const rightX = cardX + cardW - 36;
  let cy = cardTop + 34;

  const bestStore = cost.splitWinsAfterTravel
    ? `${cost.cheapestSingleStore?.label ?? 'Cheapest store'} + ${cost.splitSecondStoreLabel ?? ''}`
    : cost.cheapestSingleStore?.label ?? 'Compare stores';
  const total = cost.splitWinsAfterTravel
    ? cost.splitTrueTotal
    : cost.cheapestSingleStore?.total ?? 0;
  const perMember = cost.splitPerMemberShares[0] ?? 0;

  // Key metadata row
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    stokvel.targetDate ? `TARGET: ${stokvel.targetDate}` : 'TARGET: FLEXIBLE',
    padX,
    cy
  );
  ctx.textAlign = 'right';
  ctx.fillText(
    `${cost.hamperCount} ${cost.hamperCount === 1 ? 'HAMPER' : 'HAMPERS'} · ${cost.memberCount} MEMBERS`,
    rightX,
    cy
  );

  cy += 34;
  drawDashedDivider(ctx, padX, rightX, cy);
  cy += 24;

  // Total & per-member summary
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('TOTAL ESTIMATE', padX, cy);
  ctx.textAlign = 'right';
  ctx.fillText('PER MEMBER', rightX, cy);

  cy += 26;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '900 38px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(formatZar(total), padX, cy);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9E0B38';
  ctx.font = '900 38px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(formatZar(perMember), rightX, cy);

  cy += 52;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27272A';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Where to buy: ${bestStore}`, padX, cy);

  cy += 34;
  drawDashedDivider(ctx, padX, rightX, cy);
  cy += 24;

  // Hamper contents
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111111';
  ctx.font = '800 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('HAMPER CONTENTS', padX, cy);
  cy += 32;

  if (visibleItems.length === 0) {
    ctx.fillStyle = '#71717A';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('No hamper items added yet', padX, cy);
    cy += 34;
  } else {
    for (const line of visibleItems) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
      const label = wrapTextLines(ctx, line.query, cardW - 180, 1)[0] || line.query;
      ctx.fillText(`• ${label}`, padX, cy);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#52525B';
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`${line.qtyPerHamper}x / hamper`, rightX, cy);
      cy += 34;
    }
    if (extraItemsCount > 0) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#71717A';
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`+ ${extraItemsCount} more items`, padX, cy);
      cy += 30;
    }
  }

  // Optional paid status section (ONLY when user opts in — no amounts shown on card)
  if (includeWhoHasPaid) {
    cy += 10;
    drawDashedDivider(ctx, padX, rightX, cy);
    cy += 24;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#111111';
    ctx.font = '800 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('WHO HAS PAID', padX, cy);
    cy += 32;

    if (paidRows.length === 0) {
      ctx.fillStyle = '#71717A';
      ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('No members listed yet', padX, cy);
    } else {
      for (const ms of paidRows) {
        const upToDate = ms.behindAmount <= 0;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#18181B';
        ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(ms.firstName, padX, cy);

        ctx.textAlign = 'right';
        ctx.fillStyle = upToDate ? '#047857' : '#B45309';
        ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(upToDate ? 'UP TO DATE' : 'BEHIND', rightX, cy);
        cy += 32;
      }
    }
  }

  // Footer disclaimer
  const footerY = height - footerH + 20;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.85)';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Planning & record-keeping only · No payments handled in app', width / 2, footerY);
  ctx.fillStyle = 'rgba(17, 17, 17, 0.7)';
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('www.grocerybuddyza.co.za', width / 2, footerY + 26);

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareStokvelCardImage(
  params: RenderStokvelCardParams,
  caption: string
): Promise<ShareStokvelResult> {
  const safeSlug = (params.stokvel.name || 'stokvel')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'stokvel';
  const fileName = `${safeSlug}-plan.png`;

  try {
    const blob = await renderStokvelShareBlob(params);
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (blob && typeof File !== 'undefined' && nav?.share) {
      const file = new File([blob], fileName, {type: 'image/png'});
      const canShareFiles =
        typeof nav.canShare === 'function' && nav.canShare({files: [file]});
      if (canShareFiles) {
        await nav.share({
          files: [file],
          title: `${params.stokvel.name} — Stokvel Plan`,
          text: caption,
          url: SHARE_APP_URL,
        });
        return {status: 'shared', message: 'Plan card shared'};
      }
    }

    if (blob && typeof document !== 'undefined') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return {status: 'downloaded', message: 'Plan image downloaded'};
    }

    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(caption);
      return {status: 'copied', message: 'Summary copied'};
    }

    return {status: 'error', message: 'Could not share image on this browser'};
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {status: 'cancelled', message: ''};
    }
    return {status: 'error', message: 'Could not share plan card right now'};
  }
}
