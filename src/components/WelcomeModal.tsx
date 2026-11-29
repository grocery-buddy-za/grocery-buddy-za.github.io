import {ChefHat, ListChecks, ShoppingCart, Tag, X} from 'lucide-react';
import {useEffect} from 'react';

/**
 * Bump this version string whenever you update the welcome message
 * and want returning users to see the pop-up once more.
 */
export const WELCOME_MESSAGE_VERSION = '2026-11-29-v1';
export const WELCOME_STORAGE_KEY = 'gb_za_welcome_version';

export function hasSeenCurrentWelcome(): boolean {
  try {
    return (
      window.localStorage.getItem(WELCOME_STORAGE_KEY) ===
      WELCOME_MESSAGE_VERSION
    );
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  try {
    window.localStorage.setItem(WELCOME_STORAGE_KEY, WELCOME_MESSAGE_VERSION);
  } catch {
    // ignore storage errors in private browsing or restricted contexts
  }
}

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onStartBuddy: () => void;
}

const OTHER_FEATURES = [
  {
    icon: ChefHat,
    title: 'Pantry & Meal Buddy',
    description:
      'Keep track of what is already in your fridge, freezer, or cupboard, scan barcodes, and build meal plans around stock you own.',
  },
  {
    icon: Tag,
    title: 'Specials & Aisles',
    description:
      'Browse live weekly deals across supermarkets, filter by specific aisles, and watch items so you know when prices drop.',
  },
  {
    icon: ShoppingCart,
    title: 'My Order & Sync',
    description:
      'Shop your finalised trolley sorted by store and aisle, log monthly savings, and sync lists via Google Sign-In or Family codes.',
  },
] as const;

export function WelcomeModal({
  open,
  onClose,
  onStartBuddy,
}: WelcomeModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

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
        className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-3 sm:pt-5 pb-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/favicon.svg"
              alt="Grocery Buddy ZA"
              className="h-10 w-10 rounded-xl shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <h2
                id="welcome-modal-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
              >
                Welcome to Grocery Buddy ZA
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Welcome to this app — plan your list and beat rising prices.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome guide"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Single-Page Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:py-5 space-y-5">
          {/* Primary Focus: List Buddy & Budget List */}
          <section
            aria-labelledby="welcome-buddy-heading"
            className="rounded-2xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/75 dark:bg-orange-950/25 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-700 text-white shadow-xs">
                <ListChecks className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <h3
                  id="welcome-buddy-heading"
                  className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Start with List Buddy — your budget list helper
                </h3>
                <p className="text-xs text-orange-800 dark:text-orange-300 font-medium">
                  Main feature · Set a budget, paste your list, see where it costs least
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              Enter your shopping budget and type or paste your grocery list.{' '}
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                List Buddy
              </strong>{' '}
              instantly compares prices across Checkers, Pick n Pay, Shoprite,
              Woolworths, and Boxer so you know what to expect at the till before
              leaving home.
            </p>

            <ul className="space-y-1.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-700 dark:bg-orange-400"
                />
                <span>
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Loyalty cards &amp; travel cost:
                  </strong>{' '}
                  Applies Xtra Savings, Smart Shopper, WRewards, and Boxer
                  specials you hold, and factors in extra-stop transport cost.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-700 dark:bg-orange-400"
                />
                <span>
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    One shop vs split basket:
                  </strong>{' '}
                  Shows whether buying everything at one cheapest store beats
                  splitting across two shops.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-700 dark:bg-orange-400"
                />
                <span>
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Fit my budget:
                  </strong>{' '}
                  If your basket runs over your budget target, one tap trims or
                  swaps to cheaper pack sizes to bring you back under limit.
                </span>
              </li>
            </ul>
          </section>

          {/* Other Features */}
          <section aria-labelledby="welcome-other-heading" className="space-y-2">
            <h3
              id="welcome-other-heading"
              className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Everything else in the app
            </h3>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40">
              {OTHER_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="flex items-start gap-3 px-4 py-3"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {feat.title}
                      </p>
                      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {feat.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 shrink-0">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center sm:text-left">
            Shown once on your first visit unless updated later.
          </p>
          <button
            type="button"
            onClick={onStartBuddy}
            className="min-h-[44px] w-full sm:w-auto rounded-xl bg-orange-700 hover:bg-orange-800 px-5 text-sm font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
          >
            Start with List Buddy
          </button>
        </div>
      </div>
    </div>
  );
}
