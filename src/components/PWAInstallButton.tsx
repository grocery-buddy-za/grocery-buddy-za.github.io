import {Download, Share, X} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onInstalled?: () => void;
  fullWidth?: boolean;
}

export function PWAInstallButton({
  onInstalled,
  fullWidth = false,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          const accepted = await install();
          if (accepted) {
            onInstalled?.();
          }
        }}
        aria-label="Install app"
        title="Install app"
        className={
          fullWidth
            ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white shadow-xs hover:bg-orange-800 transition-colors whitespace-nowrap'
            : 'inline-flex h-10 w-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-orange-700 sm:px-3 text-xs font-semibold text-white shadow-xs hover:bg-orange-800 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        <span className={fullWidth ? 'inline' : 'hidden sm:inline'}>
          Install Grocery Buddy ZA
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install app"
          title="Install app"
          className={
            fullWidth
              ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-50 dark:bg-orange-950/45 px-4 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition-colors whitespace-nowrap'
              : 'inline-flex h-10 w-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 sm:px-3 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className={fullWidth ? 'inline' : 'hidden sm:inline'}>
            Install on iPhone / iPad
          </span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Install Grocery Buddy ZA
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                Add Grocery Buddy ZA to your iPhone or iPad home screen for fast
                offline access to specials, shopping lists, and your pantry:
              </p>
              <ol className="mt-4 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-200">
                <li className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-100 dark:bg-orange-950/60 text-xs font-bold text-orange-800 dark:text-orange-300">
                    1
                  </span>
                  <span>
                    Tap{' '}
                    <strong className="inline-flex items-center gap-1">
                      Share <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    </strong>{' '}
                    in the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-100 dark:bg-orange-950/60 text-xs font-bold text-orange-800 dark:text-orange-300">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-orange-700 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
