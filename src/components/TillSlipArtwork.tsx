import {ArrowRight, Check, Share2, WifiOff} from 'lucide-react';
import {formatZar} from '../lib/format';
import type {TillSlipSelection} from '../lib/tillSlipPicker';
import {MAX_SLIP_STORES} from '../lib/tillSlipPicker';
import {LogoChristmasHat} from './ChristmasHat';
import {ItemTile} from './ItemTile';

function TornEdgeSvg({position}: {position: 'top' | 'bottom'}) {
  const teeth = 24;
  const width = 240;
  const step = width / teeth;
  const points: string[] = [];

  if (position === 'top') {
    points.push('0,10');
    for (let i = 0; i < teeth; i += 1) {
      const xMid = i * step + step / 2;
      const xEnd = (i + 1) * step;
      points.push(`${xMid},0`, `${xEnd},10`);
    }
    points.push(`${width},10`);
  } else {
    points.push('0,0');
    for (let i = 0; i < teeth; i += 1) {
      const xMid = i * step + step / 2;
      const xEnd = (i + 1) * step;
      points.push(`${xMid},10`, `${xEnd},0`);
    }
    points.push(`${width},0`);
  }

  return (
    <svg
      viewBox={`0 0 ${width} 10`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block h-2 w-full fill-[#FFFDF7]"
    >
      <polygon points={points.join(' ')} />
    </svg>
  );
}

interface TillSlipArtworkProps {
  selection: TillSlipSelection;
  showOfflineBadge: boolean;
  prefersReducedMotion: boolean;
  sharePending: boolean;
  shareStatusText: string | null;
  onPauseChange: (paused: boolean) => void;
  onInspectProduct?: (selection: TillSlipSelection) => void;
  onShareSlip: () => void;
}

export function TillSlipArtwork({
  selection,
  showOfflineBadge,
  prefersReducedMotion,
  sharePending,
  shareStatusText,
  onPauseChange,
  onInspectProduct,
  onShareSlip,
}: TillSlipArtworkProps) {
  return (
    <section
      aria-label="Daily till comparison spotlight"
      className="flex flex-col items-center justify-center px-4 pt-5 pb-7 sm:px-8 sm:py-6 lg:col-span-7 lg:items-start lg:p-2"
    >
      <div className="w-full max-w-[390px] lg:max-w-lg text-center lg:text-left space-y-1.5">
        <div className="inline-flex items-center gap-2">
          <span className="relative inline-flex h-6 w-6 shrink-0">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#111111] text-xs font-black tracking-tight text-[#FFD600]">
              GB
            </span>
            <LogoChristmasHat variant="badge" />
          </span>
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#111111]">
            Checkers · Pick n Pay · Shoprite &amp; more
          </span>
        </div>

        <h2
          style={{fontFamily: 'var(--font-flyer)'}}
          className="line-clamp-2 text-[clamp(1.25rem,4.5vw,2.4rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#111111] text-balance"
        >
          {selection.headline.text}
        </h2>
      </div>

      <div className="mt-3 sm:mt-5 w-full max-w-[348px] sm:max-w-[360px] lg:mx-0">
        <div
          data-testid="till-slip-card"
          role="region"
          aria-label={selection.screenReaderSummary}
          onMouseEnter={() => onPauseChange(true)}
          onMouseLeave={() => onPauseChange(false)}
          onFocusCapture={() => onPauseChange(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              onPauseChange(false);
            }
          }}
          className={`${
            prefersReducedMotion ? '-rotate-1' : 'gb-receipt-print-in'
          } drop-shadow-[0_12px_20px_rgba(17,17,17,0.2)]`}
        >
          <TornEdgeSvg position="top" />
          <div className="bg-[#FFFDF7] px-4 py-2.5 sm:px-5 sm:py-3.5 font-mono text-[#111111]">
            <button
              type="button"
              data-testid="till-slip-compare-button"
              onClick={() => onInspectProduct?.(selection)}
              aria-label={`Compare prices for ${selection.productName}. ${selection.screenReaderSummary}`}
              className="block w-full text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] cursor-pointer group"
            >
              <div
                key={selection.itemId}
                className={prefersReducedMotion ? '' : 'gb-fade-slide-in'}
              >
                <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-[#111111]/25 pb-2 text-xs font-bold uppercase tracking-wider text-[#27272A]">
                  <span>TILL CHECK · SA</span>
                  {selection.isExample ? (
                    <span
                      data-testid="till-slip-example-label"
                      className="font-extrabold text-[#9A3412]"
                    >
                      Example
                    </span>
                  ) : showOfflineBadge ? (
                    <span className="inline-flex items-center gap-1 text-[#9A3412]">
                      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{selection.validUntilLabel}</span>
                    </span>
                  ) : (
                    <span data-testid="till-slip-date-label">
                      {selection.validUntilLabel}
                    </span>
                  )}
                </div>

                <div className="py-2 sm:py-2.5 flex items-center gap-2.5">
                  <ItemTile
                    id={selection.primaryProductId}
                    name={
                      selection.rawProductName ||
                      (selection.sizeLabel
                        ? `${selection.productName} ${selection.sizeLabel}`
                        : selection.productName)
                    }
                    category={selection.category}
                    store={selection.primaryStore}
                    image={selection.image}
                    imageWeb={selection.imageWeb}
                    imageUrl={selection.imageUrl}
                    fallbackImage={selection.fallbackImage}
                    size="xs"
                    priority={true}
                    forceLoad={true}
                    className="rounded-md border border-[#111111]/12 bg-[#F4F1E8]"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      title={selection.productName}
                      className="line-clamp-2 text-sm font-extrabold leading-tight tracking-tight text-[#111111] break-words group-hover:underline decoration-[#111111]/40 underline-offset-2"
                    >
                      {selection.productName}
                    </p>
                  </div>
                  {selection.sizeLabel && (
                    <span className="shrink-0 rounded border border-[#111111]/35 bg-[#F4F1E8] px-1.5 py-0.5 text-xs font-bold text-[#111111]">
                      {selection.sizeLabel}
                    </span>
                  )}
                </div>

                <div className="border-t-2 border-b-2 border-dashed border-[#111111]/25 py-2 space-y-1.5">
                  {selection.stores
                    .slice(0, MAX_SLIP_STORES)
                    .map((row) => {
                      const showCheapestStamp =
                        selection.kind === 'multi_store' &&
                        row.isCheapest &&
                        !row.isSamePriceTie;
                      const showTieStamp =
                        selection.kind === 'multi_store' && row.isSamePriceTie;

                      return (
                        <div
                          key={row.store}
                          className={`flex items-center justify-between gap-2 ${
                            row.isCheapest
                              ? 'font-extrabold'
                              : 'font-medium text-[#3F3F46]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate text-[13px] tracking-tight">
                              {row.storeLabel}
                            </span>
                            {showCheapestStamp && (
                              <span className="-rotate-2 shrink-0 rounded-sm border-2 border-[#B91C1C] bg-[#FFFDF7] px-1.5 py-0.5 text-xs font-black uppercase tracking-wider text-[#B91C1C]">
                                CHEAPEST
                              </span>
                            )}
                            {showTieStamp && (
                              <span className="-rotate-1 shrink-0 rounded-sm border-2 border-[#111111] bg-[#FFD600] px-1.5 py-0.5 text-xs font-black uppercase tracking-wider text-[#111111]">
                                SAME PRICE
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-sm tabular-nums text-[#111111]">
                            {row.formattedPrice}
                          </span>
                        </div>
                      );
                    })}
                </div>

                <div className="pt-2 flex items-baseline justify-between gap-2">
                  {selection.savingRand > 0 ? (
                    <>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                        YOU SAVE
                      </span>
                      <span
                        data-testid="till-slip-saving"
                        className="text-xl sm:text-2xl font-black tracking-tight text-[#B91C1C] tabular-nums"
                      >
                        {formatZar(selection.savingRand)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                        PRICE MATCH
                      </span>
                      <span className="text-sm font-extrabold text-[#111111] tabular-nums">
                        Same price
                      </span>
                    </>
                  )}
                </div>
              </div>
            </button>

            <div className="mt-2 pt-2 border-t border-dashed border-[#111111]/20 flex items-center justify-between gap-2 font-sans">
              <button
                type="button"
                onClick={() => onInspectProduct?.(selection)}
                className="inline-flex min-h-[44px] min-w-0 items-center gap-1 text-xs font-semibold text-[#52525B] hover:text-[#111111] transition-colors cursor-pointer"
              >
                <span className="truncate">Tap slip to compare</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="till-slip-share-button"
                disabled={sharePending}
                onClick={(e) => {
                  e.stopPropagation();
                  onShareSlip();
                }}
                aria-label="Share this till slip"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#111111]/20 bg-[#F4F1E8]/80 px-3 text-xs font-bold text-[#111111] hover:bg-[#111111] hover:text-[#FFD600] active:scale-[0.98] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {shareStatusText ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{shareStatusText}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Share</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <TornEdgeSvg position="bottom" />
        </div>

        <p className="mt-2 text-center lg:text-left text-xs font-semibold text-[#111111]/80">
          Prices vary by store and province.
        </p>
      </div>
    </section>
  );
}
