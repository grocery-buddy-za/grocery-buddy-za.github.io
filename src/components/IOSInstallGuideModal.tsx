import {
  Check,
  Compass,
  Copy,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {t} from '../lib/i18n';
import {swapToPlaceholderImage} from '../lib/imgUrl';
import type {LanguageCode} from '../types/grocery';

interface IOSInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isInAppBrowser?: boolean;
  language?: LanguageCode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function IOSInstallGuideModal({
  open,
  onClose,
  isInAppBrowser = false,
  language = 'en',
}: IOSInstallGuideModalProps) {
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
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
      data-testid="ios-install-guide-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 motion-reduce:backdrop-blur-none"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 shadow-2xl text-[var(--gb-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pb-2 flex justify-center">
          <span
            aria-hidden="true"
            className="h-1.5 w-10 rounded-full bg-[var(--gb-border)]"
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
                className="font-display text-lg font-bold leading-snug text-[var(--gb-text)]"
              >
                {t(language, 'install_ios_title')}
              </h3>
              <p className="text-xs text-[var(--gb-text-muted)]">
                {t(language, 'install_ios_subtitle')}
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t(language, 'install_close')}
            className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isInAppBrowser && (
          <div className="mt-4 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] p-3.5 text-xs text-[var(--gb-warning)] space-y-2.5">
            <div className="flex items-start gap-2">
              <Compass
                className="h-4 w-4 shrink-0 mt-0.5 text-[var(--gb-warning)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">
                  {t(language, 'install_ios_inapp_title')}
                </p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  {t(language, 'install_ios_inapp_body')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              aria-label={t(language, 'install_ios_copy_link')}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)] shadow-xs hover:bg-[var(--gb-surface-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none"
            >
              {copied ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-[var(--gb-savings)]"
                    aria-hidden="true"
                  />
                  <span>{t(language, 'install_ios_copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t(language, 'install_ios_copy_link')}</span>
                </>
              )}
            </button>
          </div>
        )}

        <p className="mt-4 text-xs sm:text-sm text-[var(--gb-text-secondary)]">
          {t(language, 'install_ios_intro')}
        </p>

        <ol className="mt-3.5 space-y-3 text-sm text-[var(--gb-text)]">
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-xs font-bold text-[var(--gb-brand-on-soft)]">
              1
            </span>
            <span className="pt-0.5 flex items-start gap-1.5 text-xs sm:text-sm leading-snug">
              <Share
                className="h-4 w-4 shrink-0 mt-0.5 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'install_ios_step1')}</span>
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-xs font-bold text-[var(--gb-brand-on-soft)]">
              2
            </span>
            <span className="pt-0.5 flex items-start gap-1.5 text-xs sm:text-sm leading-snug">
              <PlusSquare
                className="h-4 w-4 shrink-0 mt-0.5 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'install_ios_step2')}</span>
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-xs font-bold text-[var(--gb-brand-on-soft)]">
              3
            </span>
            <span className="pt-0.5 flex items-start gap-1.5 text-xs sm:text-sm leading-snug">
              <Smartphone
                className="h-4 w-4 shrink-0 mt-0.5 text-[var(--gb-brand-on-soft)]"
                aria-hidden="true"
              />
              <span>{t(language, 'install_ios_step3')}</span>
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-[var(--gb-brand)] py-2.5 text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] focus-visible:ring-offset-2 transition-colors motion-reduce:transition-none"
        >
          {t(language, 'install_ios_done')}
        </button>
      </div>
    </div>
  );
}
