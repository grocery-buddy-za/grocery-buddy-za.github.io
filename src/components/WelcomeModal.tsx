import {
  ArrowLeft,
  ArrowRight,
  Search,
  ShoppingBasket,
  WifiOff,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {swapToPlaceholderImage} from '../lib/imgUrl';
import {LogoChristmasHat} from './ChristmasHat';

export {
  hasSeenCurrentWelcome,
  markWelcomeSeen,
  WELCOME_MESSAGE_VERSION,
  WELCOME_STORAGE_KEY,
} from '../lib/welcomeState';

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onStartBuddy: () => void;
}

const ONBOARDING_STEPS = [
  {
    icon: Search,
    eyebrow: 'Step 1 of 3 · Instant compare',
    title: 'Compare prices across 8 SA stores in seconds',
    description:
      'Stop paging through store catalogues. Type one item or scan a barcode to see Checkers, Pick n Pay, Shoprite, SPAR, Woolworths, Makro, Dis-Chem, and Clicks side by side — with the cheapest store highlighted immediately.',
    highlights: [
      'Spots the cheapest store per item at a glance',
      'Supports Xtra Savings, Smart Shopper, WRewards, mCard, Better Rewards, ClubCard & Vitality',
    ],
  },
  {
    icon: ShoppingBasket,
    eyebrow: 'Step 2 of 3 · Smart basket',
    title: 'Find the cheapest store for your whole basket',
    description:
      'Build or speak your grocery list and watch your running total update live. Grocery Buddy ZA tells you whether one shop beats splitting across stores after petrol.',
    highlights: [
      'Shows your running total and one-stop basket winner',
      'Trim or swap pack sizes in one tap if a list runs over budget',
    ],
  },
  {
    icon: WifiOff,
    eyebrow: 'Step 3 of 3 · Built for SA data',
    title: 'Honest expiry dates, even offline',
    description:
      'Every special displays when prices are valid until so there are no surprises at the till. Your last-loaded specials and shopping list stay cached on your phone — and sync across devices when you want.',
    highlights: [
      'Works offline on the specials you already loaded',
      'Install to your Home Screen for app-like access on slow data',
    ],
  },
] as const;

export function WelcomeModal({
  open,
  onClose,
  onStartBuddy,
}: WelcomeModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const current = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const Icon = current.icon;
  const isLastStep = stepIndex === ONBOARDING_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="gb-fade-slide-in w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        {/* Header with persistent Skip + Close */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative inline-flex h-9 w-9 shrink-0">
              <img
                src="/favicon.svg"
                alt="Grocery Buddy ZA"
                width={36}
                height={36}
                onError={(e) => swapToPlaceholderImage(e.currentTarget)}
                className="h-9 w-9 rounded-xl shrink-0 shadow-xs"
              />
              <LogoChristmasHat variant="modal" />
            </span>
            <span className="truncate font-display text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Grocery Buddy ZA
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl px-3.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close onboarding guide"
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Active Step Content */}
        <div
          key={stepIndex}
          className="gb-fade-slide-in flex-1 overflow-y-auto px-5 py-6 sm:px-7 sm:py-7 space-y-5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-600 text-white shadow-xs">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">
                {current.eyebrow}
              </p>
              <h2
                id="welcome-modal-title"
                className="mt-0.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white leading-snug"
              >
                {current.title}
              </h2>
            </div>
          </div>

          <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            {current.description}
          </p>

          <ul className="space-y-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 p-4 border border-zinc-200/60 dark:border-zinc-800/80">
            {current.highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-600 dark:bg-orange-400"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Controls + Step Dots */}
        <div className="flex flex-col gap-3 px-5 py-4 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 shrink-0">
          <div
            className="flex items-center justify-center gap-2"
            role="tablist"
            aria-label="Onboarding steps"
          >
            {ONBOARDING_STEPS.map((step, idx) => {
              const active = idx === stepIndex;
              return (
                <button
                  key={step.title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to step ${idx + 1} of ${ONBOARDING_STEPS.length}`}
                  onClick={() => setStepIndex(idx)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center px-1"
                >
                  <span
                    className={`h-2 rounded-full transition-all duration-150 ${
                      active
                        ? 'w-7 bg-orange-600 dark:bg-orange-400'
                        : 'w-2 bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2.5">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-4 text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </button>
            ) : (
              <span />
            )}

            {isLastStep ? (
              <button
                type="button"
                onClick={onStartBuddy}
                className="inline-flex min-h-[48px] flex-1 sm:flex-initial sm:min-w-[200px] items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 px-5 text-sm font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
              >
                <span>Start comparing prices</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) =>
                    Math.min(ONBOARDING_STEPS.length - 1, i + 1)
                  )
                }
                className="inline-flex min-h-[48px] flex-1 sm:flex-initial sm:min-w-[160px] items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 px-5 text-sm font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
