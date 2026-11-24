import {RunningShopperSvg} from './RunningShopperTrack';

interface SplashScreenProps {
  fading: boolean;
  onDismiss: () => void;
}

export function SplashScreen({fading, onDismiss}: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Grocery Buddy ZA"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-orange-50 via-[#FAFAF8] to-amber-50 dark:from-[#18121B] dark:via-[#121016] dark:to-[#1D1310] px-6 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-md flex flex-col items-center text-center">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="Grocery Buddy ZA logo"
            className="h-12 w-12 rounded-2xl shadow-md"
          />
          <div className="text-left">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
              Grocery Buddy ZA
            </h1>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              Checkers · Pick n Pay · Shoprite
            </p>
          </div>
        </div>

        {/* Running Guy with Shopping Cart Stage */}
        <div className="relative mt-8 h-20 w-full overflow-hidden rounded-2xl border border-orange-200/80 dark:border-orange-900/50 bg-white/80 dark:bg-zinc-900/70 shadow-sm">
          <div className="gb-splash-runner absolute bottom-1.5 flex items-end">
            <RunningShopperSvg className="h-16 w-auto" />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0.5 h-0.5 overflow-hidden"
          >
            <div className="gb-road-dashes h-full w-[calc(100%+64px)] bg-[repeating-linear-gradient(to_right,#EA580C_0px,#EA580C_16px,transparent_16px,transparent_32px)] opacity-45" />
          </div>
        </div>

        {/* Loading Bar */}
        <div className="mt-5 w-full max-w-xs overflow-hidden rounded-full bg-orange-100 dark:bg-zinc-800 h-1.5">
          <div className="gb-splash-progress h-full rounded-full bg-orange-600" />
        </div>

        <p className="mt-3 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Fetching this week&apos;s South African specials &amp; setting up List Buddy...
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="mt-5 rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
