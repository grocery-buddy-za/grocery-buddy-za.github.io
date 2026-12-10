import {
  Check,
  Compass,
  Copy,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {swapToPlaceholderImage} from '../lib/imgUrl';

interface IOSInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isInAppBrowser?: boolean;
}

export function IOSInstallGuideModal({
  open,
  onClose,
  isInAppBrowser = false,
}: IOSInstallGuideModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    const shareUrl = `${window.location.origin}/`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      try {
        const input = document.createElement('input');
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        setTimeout(() => setCopied(false), 2400);
      } catch {
        // Ignore clipboard failure cleanly
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pb-2 flex justify-center">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/apple-touch-icon.png"
              alt="Grocery Buddy ZA app icon"
              width={44}
              height={44}
              onError={(e) => swapToPlaceholderImage(e.currentTarget)}
              className="h-11 w-11 rounded-xl shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <h3
                id="ios-install-title"
                className="font-display text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-100"
              >
                Install Grocery Buddy ZA
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                iPhone &amp; iPad Home Screen app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isInAppBrowser && (
          <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-950 dark:text-amber-100 space-y-2.5">
            <div className="flex items-start gap-2">
              <Compass
                className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">Open in Safari first</p>
                <p className="mt-0.5 leading-relaxed text-amber-900 dark:text-amber-200">
                  In-app browsers (like WhatsApp or Instagram) hide Apple&apos;s
                  Add to Home Screen option. Tap the{' '}
                  <strong>Safari / Open in browser</strong> button, or copy the
                  link below into Safari.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100 shadow-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Link copied — paste in Safari</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy app link for Safari</span>
                </>
              )}
            </button>
          </div>
        )}

        <p className="mt-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
          Add Grocery Buddy ZA to your Home Screen for full-screen browsing and
          offline access to specials, lists, and your pantry:
        </p>

        <ol className="mt-3.5 space-y-3 text-sm text-zinc-800 dark:text-zinc-200">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-100 dark:bg-orange-950/60 text-xs font-bold text-orange-800 dark:text-orange-300">
              1
            </span>
            <span className="pt-0.5 text-xs sm:text-sm leading-snug">
              In Safari, tap the{' '}
              <strong className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100">
                Share <Share className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
              </strong>{' '}
              button in the toolbar.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-100 dark:bg-orange-950/60 text-xs font-bold text-orange-800 dark:text-orange-300">
              2
            </span>
            <span className="pt-0.5 text-xs sm:text-sm leading-snug">
              Scroll down and tap{' '}
              <strong className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100">
                Add to Home Screen{' '}
                <PlusSquare className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
              </strong>
              .
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-100 dark:bg-orange-950/60 text-xs font-bold text-orange-800 dark:text-orange-300">
              3
            </span>
            <span className="pt-0.5 text-xs sm:text-sm leading-snug">
              Tap{' '}
              <strong className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100">
                Add <Smartphone className="h-3.5 w-3.5 text-orange-700 dark:text-orange-300" aria-hidden="true" />
              </strong>{' '}
              in the top corner to install it as an app icon.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-orange-700 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
