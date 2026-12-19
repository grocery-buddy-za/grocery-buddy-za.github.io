import {
  BASKET_INDEX_SHOPS,
  buildBasketIndexCsv,
  buildBasketIndexShareText,
  type BasketIndexSnapshot,
  type BasketIndexTier,
} from './basketIndex';

const SITE_URL = 'https://www.grocerybuddyza.co.za';

export interface BasketShareResult {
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
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

/**
 * Renders a flyer-yellow sawtooth till-slip PNG share card matching tillSlipShare.ts.
 * Only displays totals for shops with 100% verified coverage; otherwise shows coverage count.
 */
export async function renderBasketShareCardBlob(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const tierData = snapshot.tiers[tier];
  const tierLabel = tier === 'storeBrand' ? 'STORE-BRAND BASKET' : 'BRANDED BASKET';
  const orderedShops = BASKET_INDEX_SHOPS.map((k) => tierData.shops[k]).filter(Boolean);
  orderedShops.sort((a, b) => {
    if (a.complete && b.complete) return (a.basketTotal ?? 0) - (b.basketTotal ?? 0);
    if (a.complete) return -1;
    if (b.complete) return 1;
    if (b.coveredCount !== a.coveredCount) return b.coveredCount - a.coveredCount;
    return a.label.localeCompare(b.label);
  });

  const width = 760;
  const toothH = 14;
  const slipTop = 186;
  const rowH = 52;
  const slipBodyH = 216 + orderedShops.length * rowH;
  const height = slipTop + slipBodyH + toothH + 86;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Flyer yellow background (same brand language as tillSlipShare.ts)
  ctx.fillStyle = '#FFD600';
  ctx.fillRect(0, 0, width, height);

  // Header badge + wordmark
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
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`GROCERY BUDDY ZA · ${tierLabel}`, 112, 62);

  // Headline
  ctx.textBaseline = 'top';
  ctx.font = '800 36px Outfit, system-ui, sans-serif';
  if (tierData.cheapestCompleteShop && tierData.dearestCompleteShop) {
    ctx.fillText(
      `Cheapest: ${tierData.cheapestCompleteShop.label} R${tierData.cheapestCompleteShop.total.toFixed(0)}`,
      64,
      98
    );
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `vs ${tierData.dearestCompleteShop.label} R${tierData.dearestCompleteShop.total.toFixed(0)} · Gap R${(tierData.gapRand ?? 0).toFixed(2)}`,
      64,
      142
    );
  } else if (tierData.cheapestCompleteShop) {
    ctx.fillText(
      `${tierData.cheapestCompleteShop.label}: R${tierData.cheapestCompleteShop.total.toFixed(2)}`,
      64,
      98
    );
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Tracked basket · more shops completing verification', 64, 142);
  } else {
    ctx.fillText('Basket Index · 30 Staples', 64, 98);
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Owner verification in progress · totals published at 100%', 64, 142);
  }

  // Sawtooth receipt card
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

  const padX = slipX + 38;
  const rightX = slipX + slipW - 38;
  let y = slipTop + toothH + 30;

  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#27272A';
  ctx.textAlign = 'left';
  ctx.fillText(`${snapshot.totalItems} FIXED STAPLES`, padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(snapshot.date, rightX, y);

  y += 34;
  drawDashedDivider(ctx, padX, rightX, y);
  y += 22;

  for (const shop of orderedShops) {
    const isWinner =
      tierData.cheapestCompleteShop?.store === shop.store && shop.complete;
    ctx.textAlign = 'left';
    ctx.fillStyle = shop.complete ? '#111111' : '#52525B';
    ctx.font = isWinner
      ? '800 22px "JetBrains Mono", ui-monospace, monospace'
      : '600 21px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(shop.label, padX, y);

    if (isWinner) {
      const storeW = ctx.measureText(shop.label).width;
      ctx.save();
      ctx.translate(padX + storeW + 64, y + 10);
      ctx.rotate(-0.06);
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 2;
      ctx.strokeRect(-48, -12, 96, 24);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '900 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CHEAPEST', 0, 0);
      ctx.restore();
      ctx.textBaseline = 'top';
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = shop.complete ? '#111111' : '#71717A';
    ctx.font = shop.complete
      ? '800 22px "JetBrains Mono", ui-monospace, monospace'
      : '600 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(shop.statusText, rightX, shop.complete ? y : y + 3);
    y += rowH;
  }

  drawDashedDivider(ctx, padX, rightX, y);
  y += 22;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Totals shown only at 100% verified coverage.', padX, y);
  y += 24;
  ctx.fillText('SPAR2U app prices may differ by branch.', padX, y);

  // Footer disclaimer & URL
  const bottomY = slipTop + slipBodyH + toothH + 22;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.85)';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Not an official inflation measure · www.grocerybuddyza.co.za/index/',
    width / 2,
    Math.min(height - 34, bottomY)
  );

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function shareBasketIndexCard(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): Promise<BasketShareResult> {
  const caption = buildBasketIndexShareText(snapshot, tier, SITE_URL);
  const title = 'Grocery Buddy Basket Index';

  try {
    const blob = await renderBasketShareCardBlob(snapshot, tier);
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (blob && typeof File !== 'undefined' && nav?.share) {
      const file = new File([blob], `grocery-buddy-basket-index-${snapshot.date}.png`, {
        type: 'image/png',
      });
      const canShareFiles =
        typeof nav.canShare === 'function' && nav.canShare({files: [file]});
      if (canShareFiles) {
        await nav.share({files: [file], title, text: caption, url: `${SITE_URL}/index/`});
        return {status: 'shared', message: 'Basket Index card shared'};
      }
    }

    if (nav?.share) {
      await nav.share({title, text: caption, url: `${SITE_URL}/index/`});
      return {status: 'shared', message: 'Basket Index summary shared'};
    }

    if (blob && typeof document !== 'undefined') {
      triggerBlobDownload(blob, `grocery-buddy-basket-index-${snapshot.date}.png`);
      if (nav?.clipboard?.writeText) {
        void nav.clipboard.writeText(caption).catch(() => {});
      }
      return {status: 'downloaded', message: 'Share card PNG saved & caption copied'};
    }

    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(caption);
      return {status: 'copied', message: 'Summary text copied'};
    }

    return {status: 'error', message: 'Sharing not available on this browser'};
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') return {status: 'cancelled', message: ''};
    return {status: 'error', message: 'Could not share card right now'};
  }
}

export function downloadBasketIndexCsv(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): void {
  const csv = buildBasketIndexCsv(snapshot, tier);
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  triggerBlobDownload(blob, `grocery-buddy-basket-index-${tier}-${snapshot.date}.csv`);
}

/**
 * Generates a clean 1200x675 PNG horizontal bar chart for journalists and embeds.
 */
export async function renderBasketChartPngBlob(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const tierData = snapshot.tiers[tier];
  const tierName = tier === 'storeBrand' ? 'Store-brand basket' : 'Branded basket';
  const shops = BASKET_INDEX_SHOPS.map((k) => tierData.shops[k]).filter(Boolean);
  shops.sort((a, b) => {
    if (a.complete && b.complete) return (a.basketTotal ?? 0) - (b.basketTotal ?? 0);
    if (a.complete) return -1;
    if (b.complete) return 1;
    return a.label.localeCompare(b.label);
  });

  // Clean editorial white surface
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Brand top rule
  ctx.fillStyle = '#0F766E';
  ctx.fillRect(0, 0, width, 10);

  // Title & subtitle
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '800 34px Outfit, system-ui, sans-serif';
  ctx.fillText(`Grocery Buddy Basket Index — ${tierName}`, 64, 42);

  ctx.fillStyle = '#475569';
  ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${snapshot.totalItems} fixed-size packaged staples · Catalogue date ${snapshot.date} · Totals published only at 100% coverage`,
    64,
    88
  );

  // Chart area
  const chartLeft = 240;
  const chartRight = width - 190;
  const barMaxW = chartRight - chartLeft;
  const startY = 148;
  const rowStep = 52;
  const maxTotal = Math.max(
    0,
    ...shops.map((s) => (s.complete && s.basketTotal !== null ? s.basketTotal : 0))
  );

  for (let i = 0; i < shops.length; i++) {
    const shop = shops[i];
    const y = startY + i * rowStep;
    const isWinner = tierData.cheapestCompleteShop?.store === shop.store && shop.complete;

    // Shop label
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = shop.complete ? '#0F172A' : '#64748B';
    ctx.font = isWinner
      ? '800 20px "Plus Jakarta Sans", system-ui, sans-serif'
      : '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(shop.label, chartLeft - 22, y + 16);

    // Track
    ctx.fillStyle = '#F1F5F9';
    drawRoundedRectPath(ctx, chartLeft, y, barMaxW, 32, 6);
    ctx.fill();

    if (shop.complete && shop.basketTotal !== null && maxTotal > 0) {
      const barW = Math.max(24, (shop.basketTotal / maxTotal) * barMaxW);
      ctx.fillStyle = isWinner ? '#047857' : '#0F766E';
      drawRoundedRectPath(ctx, chartLeft, y, barW, 32, 6);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`R${shop.basketTotal.toFixed(2)}`, chartRight + 16, y + 16);
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(shop.statusText, chartLeft + 14, y + 16);
    }
  }

  // Footer
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(64, height - 92, width - 128, 1);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Not an official inflation measure or CPI. SPAR2U app prices may differ by branch.',
    64,
    height - 72
  );
  ctx.fillStyle = '#0F766E';
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Source: grocerybuddyza.co.za/index/', 64, height - 46);

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export async function downloadBasketChartPng(
  snapshot: BasketIndexSnapshot,
  tier: BasketIndexTier
): Promise<boolean> {
  const blob = await renderBasketChartPngBlob(snapshot, tier);
  if (!blob) return false;
  triggerBlobDownload(blob, `grocery-buddy-basket-chart-${tier}-${snapshot.date}.png`);
  return true;
}
