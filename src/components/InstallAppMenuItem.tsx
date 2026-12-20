import {Download, ExternalLink, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {PLAY_STORE_URL} from '../config';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {trackEvent} from '../lib/analytics';
import {t} from '../lib/i18n';
import type {LanguageCode} from '../types/grocery';
import {IOSInstallGuideModal} from './IOSInstallGuideModal';

export interface InstallAppMenuItemProps {
  language: LanguageCode;
  variant: 'menu-row' | 'header-button';
  onAfterTrigger?: () => void;
}

export function InstallAppMenuItem({
  language,
  variant,
  onAfterTrigger,
}: InstallAppMenuItemProps) {
  const {
    isInstallable,
    isInstalled,
    inTwa,
    platform,
    isIOS,
    isIOSInAppBrowser,
    isMacOSSafari,
    canShowInstallFlow,
    install,
  } = usePWAInstall();

  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showMacHint, setShowMacHint] = useState(false);
  const macCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!showMacHint) return;
    const frame = window.requestAnimationFrame(() => macCloseRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMacHint(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showMacHint]);

  if (isInstalled || inTwa || !canShowInstallFlow) {
    return null;
  }

  const playStoreUrl = PLAY_STORE_URL.trim();
  const isPlayStoreLink =
    platform === 'android' && !inTwa && Boolean(playStoreUrl);
  const label = isPlayStoreLink
    ? t(language, 'install_card_play_cta')
    : t(language, 'install_menu_label');

  const rowClass =
    'flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none cursor-pointer';
  const headerClass =
    'hidden md:inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--gb-border)] bg-[var(--gb-brand-soft)] px-3.5 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-opacity motion-reduce:transition-none whitespace-nowrap shrink-0 cursor-pointer';

  const handleClick = async () => {
    trackEvent('install_clicked');
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    if (isMacOSSafari) {
      setShowMacHint(true);
      return;
    }
    if (isInstallable) {
      await install();
      onAfterTrigger?.();
    }
  };

  return (
    <>
      {isPlayStoreLink ? (
        <a
          href={playStoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          data-testid={variant === 'menu-row' ? 'menu-install-app' : 'header-install-app'}
          onClick={() => {
            trackEvent('install_clicked');
            onAfterTrigger?.();
          }}
          className={variant === 'menu-row' ? rowClass : headerClass}
        >
          <ExternalLink
            className={
              variant === 'menu-row'
                ? 'h-5 w-5 text-[var(--gb-brand)] shrink-0'
                : 'h-3.5 w-3.5 shrink-0'
            }
            aria-hidden="true"
          />
          <span>{label}</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label={label}
          data-testid={variant === 'menu-row' ? 'menu-install-app' : 'header-install-app'}
          className={variant === 'menu-row' ? rowClass : headerClass}
        >
          <Download
            className={
              variant === 'menu-row'
                ? 'h-5 w-5 text-[var(--gb-brand)] shrink-0'
                : 'h-3.5 w-3.5 shrink-0'
            }
            aria-hidden="true"
          />
          <span>{label}</span>
        </button>
      )}

      <IOSInstallGuideModal
        open={showIOSGuide}
        onClose={() => {
          setShowIOSGuide(false);
          onAfterTrigger?.();
        }}
        isInAppBrowser={isIOSInAppBrowser}
        language={language}
      />

      {showMacHint && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="macos-install-hint-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => {
            setShowMacHint(false);
            onAfterTrigger?.();
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 shadow-2xl text-[var(--gb-text)] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="macos-install-hint-title"
                className="font-display text-base font-bold text-[var(--gb-text)]"
              >
                {t(language, 'install_card_heading')}
              </h3>
              <button
                ref={macCloseRef}
                type="button"
                aria-label={t(language, 'install_close')}
                onClick={() => {
                  setShowMacHint(false);
                  onAfterTrigger?.();
                }}
                className="flex h-11 w-11 -mr-2 -mt-2 items-center justify-center rounded-xl text-[var(--gb-text-muted)] hover:bg-[var(--gb-surface-alt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm text-[var(--gb-text-secondary)]">
              {t(language, 'install_macos_safari_hint')}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowMacHint(false);
                onAfterTrigger?.();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[var(--gb-brand)] text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none"
            >
              {t(language, 'install_ios_done')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
