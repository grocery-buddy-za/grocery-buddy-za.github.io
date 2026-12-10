import {Info, X} from 'lucide-react';
import {useEffect, useId, useState} from 'react';
import {createPortal} from 'react-dom';

export type SaTooltipTopic =
  | 'unitPrice'
  | 'wasNow'
  | 'loyalty'
  | 'province'
  | 'vatZero';

export interface TooltipCopy {
  title: string;
  body: string;
}

export const SA_PRICE_TOOLTIPS: Record<SaTooltipTopic, TooltipCopy> = {
  unitPrice: {
    title: 'Unit price (per 100g / 100ml / item)',
    body: 'Shows the real cost for the same amount so you can compare different pack sizes fairly — e.g. a 750g box vs a 1kg bag. Lower is better value.',
  },
  wasNow: {
    title: '“Was / Now” & multi-buy specials',
    body: 'The crossed-out price is the regular shelf price before the promo. Always check multi-buy quantities (like “2 for R60”) and the promo end date.',
  },
  loyalty: {
    title: 'Loyalty card vs normal shelf price',
    body: 'Card prices only apply when you swipe or scan your free store card at the till — Checkers/Shoprite Xtra Savings, Pick n Pay Smart Shopper, Woolworths WRewards, Makro mCard, Dis-Chem Better Rewards, or Clicks ClubCard.',
  },
  province: {
    title: 'Prices may differ by store or province',
    body: 'Flyer and online prices can vary between provinces (inland vs coastal), Hyper vs Express branches, and while stocks last. Confirm the shelf tag before paying.',
  },
  vatZero: {
    title: '0% VAT basic essentials (South Africa)',
    body: 'South Africa charges 0% VAT on essential staples including brown bread, maize meal, samp, rice, dried beans & lentils, tinned pilchards/sardines, plain milk/amasi, eggs, fresh veg & fruit, vegetable cooking oil (excl. olive oil), wheat flour, and sanitary pads.',
  },
};

const ALL_TOPICS: SaTooltipTopic[] = [
  'unitPrice',
  'wasNow',
  'loyalty',
  'vatZero',
  'province',
];

interface InfoTooltipProps {
  /** Show a single SA price explanation topic */
  topic?: SaTooltipTopic;
  /** Or show all 4 SA shopper price tips in one compact guide */
  mode?: 'single' | 'guide';
  /** Optional visible label next to the (i) icon */
  label?: string;
  /** Custom title override */
  title?: string;
  /** Custom body override */
  body?: string;
  /** Extra classes for the trigger button */
  className?: string;
  /** Accessible label for icon-only buttons */
  ariaLabel?: string;
}

/**
 * Tap-friendly accessible tooltip / quick info sheet.
 * Opens on tap/click (never hover-only), portals to document.body so parent
 * transforms/blurs never clip fixed positioning, and closes on outside click or Escape.
 */
export function InfoTooltip({
  topic = 'unitPrice',
  mode = 'single',
  label,
  title,
  body,
  className = '',
  ariaLabel,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const dialogId = useId();
  const headingId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const singleCopy = SA_PRICE_TOOLTIPS[topic];
  const resolvedTitle =
    title || (mode === 'guide' ? 'How SA grocery prices work' : singleCopy.title);
  const resolvedBody = body || singleCopy.body;
  const triggerAria =
    ariaLabel ||
    (label ? label : `About ${resolvedTitle}`);

  const modalContent =
    open && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[75] bg-black/35 backdrop-blur-[1px]"
              aria-hidden="true"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
            />
            <div
              id={dialogId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={headingId}
              onClick={(e) => e.stopPropagation()}
              className="gb-fade-slide-in fixed inset-x-3 bottom-4 z-[80] mx-auto w-auto max-w-md max-h-[82dvh] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-4 text-left shadow-2xl sm:inset-x-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Info
                    className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300"
                    aria-hidden="true"
                  />
                  <h3
                    id={headingId}
                    className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
                  >
                    {resolvedTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close price tip"
                  className="flex min-h-[44px] min-w-[44px] -mr-2 -mt-2 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {mode === 'guide' ? (
                <dl className="mt-2.5 space-y-3 text-xs leading-relaxed">
                  {ALL_TOPICS.map((tKey) => (
                    <div
                      key={tKey}
                      className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 p-2.5"
                    >
                      <dt className="font-bold text-zinc-900 dark:text-zinc-100">
                        {SA_PRICE_TOOLTIPS[tKey].title}
                      </dt>
                      <dd className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                        {SA_PRICE_TOOLTIPS[tKey].body}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {resolvedBody}
                </p>
              )}

              <div className="mt-3.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={triggerAria}
        className={`inline-flex min-h-[44px] ${
          label ? 'px-3 gap-1.5 rounded-xl' : 'min-w-[44px] justify-center rounded-full'
        } items-center text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors ${className}`}
      >
        <Info className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300" aria-hidden="true" />
        {label && <span className="whitespace-nowrap">{label}</span>}
      </button>

      {modalContent}
    </span>
  );
}
