import {
  BASKET_INDEX_SHOPS,
  type BasketIndexArchive,
  type BasketIndexSnapshot,
  type BasketIndexTier,
} from '../../lib/basketIndex';
import {t, tFormat} from '../../lib/i18n';
import type {LanguageCode} from '../../types/grocery';

interface BasketIndexChartProps {
  language: LanguageCode;
  snapshot: BasketIndexSnapshot;
  tier: BasketIndexTier;
}

export function BasketIndexBarChart({
  language,
  snapshot,
  tier,
}: BasketIndexChartProps) {
  const tierData = snapshot.tiers[tier];
  const shops = BASKET_INDEX_SHOPS.map((k) => tierData.shops[k]).filter(Boolean);
  shops.sort((a, b) => {
    if (a.complete && b.complete) return (a.basketTotal ?? 0) - (b.basketTotal ?? 0);
    if (a.complete) return -1;
    if (b.complete) return 1;
    if (b.coveredCount !== a.coveredCount) return b.coveredCount - a.coveredCount;
    return a.label.localeCompare(b.label);
  });

  const maxTotal = Math.max(
    0,
    ...shops.map((s) => (s.complete && s.basketTotal !== null ? s.basketTotal : 0))
  );
  const hasComplete = maxTotal > 0;

  const rowH = 38;
  const labelW = 86;
  const barX = labelW + 10;
  const barMaxW = hasComplete ? 200 : 264;
  const valueW = hasComplete ? 78 : 8;
  const svgW = barX + barMaxW + valueW;
  const svgH = shops.length * rowH + 12;

  return (
    <div className="space-y-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-labelledby="bi-bar-chart-title bi-bar-chart-desc"
          className="h-auto w-full max-w-3xl"
        >
          <title id="bi-bar-chart-title">{t(language, 'bi_chart_title')}</title>
          <desc id="bi-bar-chart-desc">
            {hasComplete
              ? `Horizontal bar chart of total ${tier} basket cost across South African shops on ${snapshot.date}.`
              : t(language, 'bi_chart_empty')}
          </desc>

          {shops.map((shop, idx) => {
            const y = 6 + idx * rowH;
            const isWinner =
              tierData.cheapestCompleteShop?.store === shop.store && shop.complete;
            const barW =
              shop.complete && shop.basketTotal !== null && maxTotal > 0
                ? Math.max(12, Math.round((shop.basketTotal / maxTotal) * barMaxW))
                : 0;
            const status = shop.complete
              ? `R${shop.basketTotal!.toFixed(2)}`
              : tFormat(language, 'bi_incomplete_status', {
                  covered: shop.coveredCount,
                  total: shop.totalItems,
                });

            return (
              <g key={shop.store}>
                <text
                  x={labelW}
                  y={y + 19}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill={shop.complete ? 'var(--gb-text)' : 'var(--gb-text-muted)'}
                  fontSize="14"
                  fontWeight={isWinner ? '700' : '600'}
                >
                  {shop.label}
                </text>
                <rect
                  x={barX}
                  y={y + 4}
                  width={barMaxW}
                  height={28}
                  rx={6}
                  fill="var(--gb-surface-alt)"
                />
                {barW > 0 ? (
                  <>
                    <rect
                      x={barX}
                      y={y + 4}
                      width={barW}
                      height={28}
                      rx={6}
                      fill={isWinner ? 'var(--gb-savings)' : 'var(--gb-brand)'}
                    />
                    <text
                      x={barX + barMaxW + 8}
                      y={y + 18}
                      dominantBaseline="middle"
                      fill="var(--gb-text)"
                      fontSize="13"
                      fontWeight={isWinner ? '700' : '600'}
                    >
                      {status}
                    </text>
                  </>
                ) : (
                  <text
                    x={barX + 12}
                    y={y + 18}
                    dominantBaseline="middle"
                    fill="var(--gb-text-muted)"
                    fontSize="13"
                    fontWeight="500"
                  >
                    {status}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {!hasComplete && (
        <p className="text-xs text-[var(--gb-text-muted)]">
          {t(language, 'bi_chart_empty')}
        </p>
      )}
    </div>
  );
}

interface BasketIndexTrendChartProps {
  language: LanguageCode;
  archive: BasketIndexArchive;
  tier: BasketIndexTier;
}

const TREND_COLORS = [
  'var(--gb-brand)',
  'var(--gb-savings)',
  'var(--gb-warning)',
  'var(--gb-text)',
];

export function BasketIndexTrendChart({
  language,
  archive,
  tier,
}: BasketIndexTrendChartProps) {
  if (!archive.trendsReady) {
    return (
      <div
        data-testid="bi-trends-locked"
        className="rounded-xl border border-dashed border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 py-5 text-sm text-[var(--gb-text-secondary)]"
      >
        {tFormat(language, 'bi_trends_locked', {
          min: archive.minWeeksForTrends,
          current: archive.weeksArchived,
        })}
      </div>
    );
  }

  const series = BASKET_INDEX_SHOPS.map((store) => {
    const points = archive.snapshots
      .map((snap, idx) => {
        const s = snap.tiers[tier]?.shops[store];
        return s?.complete && s.basketTotal !== null
          ? {idx, date: snap.date, total: s.basketTotal}
          : null;
      })
      .filter((p): p is {idx: number; date: string; total: number} => p !== null);
    return {
      store,
      label: archive.snapshots[archive.snapshots.length - 1]?.tiers[tier]?.shops[store]?.label || store,
      points,
    };
  }).filter((s) => s.points.length >= 2);

  if (series.length === 0) {
    return (
      <p className="text-sm text-[var(--gb-text-muted)]">
        {t(language, 'bi_chart_empty')}
      </p>
    );
  }

  const allTotals = series.flatMap((s) => s.points.map((p) => p.total));
  const minY = Math.floor(Math.min(...allTotals) * 0.96);
  const maxY = Math.ceil(Math.max(...allTotals) * 1.04);
  const rangeY = Math.max(1, maxY - minY);
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const w = 560;
  const h = 220;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const count = Math.max(2, archive.snapshots.length);

  const toX = (idx: number) => padL + (idx / (count - 1)) * innerW;
  const toY = (val: number) => padT + innerH - ((val - minY) / rangeY) * innerH;

  return (
    <div className="space-y-3" data-testid="bi-trends-chart">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label={t(language, 'bi_trends_title')}
          className="h-auto w-full max-w-2xl"
        >
          {[minY, Math.round((minY + maxY) / 2), maxY].map((tick) => (
            <g key={tick}>
              <line
                x1={padL}
                x2={w - padR}
                y1={toY(tick)}
                y2={toY(tick)}
                stroke="var(--gb-border)"
                strokeDasharray="4 4"
              />
              <text
                x={padL - 8}
                y={toY(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                fill="var(--gb-text-muted)"
                fontSize="12"
              >
                R{tick}
              </text>
            </g>
          ))}
          {series.map((s, sIdx) => {
            const color = TREND_COLORS[sIdx % TREND_COLORS.length];
            const d = s.points
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.idx).toFixed(1)},${toY(p.total).toFixed(1)}`)
              .join(' ');
            return (
              <g key={s.store}>
                <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                {s.points.map((p) => (
                  <circle key={p.date} cx={toX(p.idx)} cy={toY(p.total)} r="3.5" fill={color} />
                ))}
              </g>
            );
          })}
          <text x={padL} y={h - 10} fill="var(--gb-text-muted)" fontSize="12">
            {archive.snapshots[0]?.date}
          </text>
          <text x={w - padR} y={h - 10} textAnchor="end" fill="var(--gb-text-muted)" fontSize="12">
            {archive.snapshots[archive.snapshots.length - 1]?.date}
          </text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-[var(--gb-text-secondary)]">
        {series.map((s, sIdx) => (
          <span key={s.store} className="inline-flex items-center gap-1.5 font-medium">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{backgroundColor: TREND_COLORS[sIdx % TREND_COLORS.length]}}
              aria-hidden="true"
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
