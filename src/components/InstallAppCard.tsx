import {Bell, Download, ExternalLink, WifiOff, Zap} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {PLAY_STORE_URL} from '../config';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {trackEvent} from '../lib/analytics';
import {t} from '../lib/i18n';
import {swapToPlaceholderImage} from '../lib/imgUrl';
import {shouldShowInstallCard} from '../lib/installPromo';
import {PRICE_DROP_PUSH_ALERTS_ENABLED} from '../lib/webPush';
import type {LanguageCode} from '../types/grocery';
import {IOSInstallGuideModal} from './IOSInstallGuideModal';

export interface InstallAppCardProps {
  language: LanguageCode;
  route?: string;
}

export function InstallAppCard({language, route = 'buddy'}: InstallAppCardProps) {
  const {
    isInstallable,
    isInstalled,
    inTwa,
    platform,
    isIOS,
    isIOSInAppBrowser,
    isMacOSSafari,
    dismissedUntil,
    dismissCount,
    visitCount,
    meaningfulActions,
    install,
    dismissFor14Days,
  } = usePWAInstall();

  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const shownTrackedRef = useRef(false);

  const playStoreUrl = PLAY_STORE_URL.trim();
  const showPlayStoreCta =
    platform === 'android' && !inTwa && Boolean(playStoreUrl);

  const visible = shouldShowInstallCard({
    installed: isInstalled,
    inTwa,
    dismissedUntil,
    dismissCount,
    visitCount,
    meaningfulActions,
    platform,
    route,
    hasNativePrompt: isInstallable,
    hasPlayStoreUrl: Boolean(playStoreUrl),
  });

  useEffect(() => {
    if (visible && !shownTrackedRef.current) {
      shownTrackedRef.current = true;
      trackEvent('install_card_shown');
    }
  }, [visible]);

  if (!visible) return null;

  const handlePrimaryInstall = async () => {
    trackEvent('install_clicked');
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    if (isInstallable) {
      await install();
    }
  };

  const handleDismiss = () => {
    trackEvent('install_dismissed');
    dismissFor14Days();
  };

  const renderPrimaryAction = (compact: boolean) => {
    if (showPlayStoreCta) {
      return (
        <a
          href={playStoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('install_clicked')}
          aria-label={t(language, 'install_card_play_cta')}
          data-testid={compact ? 'install-banner-play-link' : 'install-card-play-link'}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-semibold text-[var(--gb-on-brand)] shadow-xs hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] focus-visible:ring-offset-2 transition-colors motion-reduce:transition-none whitespace-nowrap ${
            compact ? '' : 'w-full'
          }`}
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t(language, 'install_card_play_cta')}</span>
        </a>
      );
    }

    if (isMacOSSafari) {
      return (
        <p
          data-testid={compact ? 'install-banner-macos-hint' : 'install-card-macos-hint'}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--gb-text)]"
        >
          {t(language, 'install_macos_safari_hint')}
        </p>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void handlePrimaryInstall()}
        aria-label={t(language, 'install_card_cta')}
        data-testid={compact ? 'install-banner-cta' : 'install-card-cta'}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-semibold text-[var(--gb-on-brand)] shadow-xs hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] focus-visible:ring-offset-2 transition-colors motion-reduce:transition-none cursor-pointer whitespace-nowrap ${
          compact ? '' : 'w-full'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t(language, 'install_card_cta')}</span>
      </button>
    );
  };

  return (
    <>
      {/* Mobile card variant (< 768px) */}
      <section
        aria-labelledby="install-app-card-heading"
        data-testid="install-app-card"
        className="md:hidden w-full rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 shadow-[var(--gb-shadow-card)] space-y-3.5 text-[var(--gb-text)]"
      >
        <div className="flex items-start gap-3">
          <img
            src="/apple-touch-icon.png"
            alt="Grocery Buddy ZA app icon"
            width={44}
            height={44}
            onError={(e) => swapToPlaceholderImage(e.currentTarget)}
            className="h-11 w-11 rounded-xl shrink-0 shadow-xs"
          />
          <div className="min-w-0 flex-1">
            <h2
              id="install-app-card-heading"
              className="font-display text-base font-bold leading-snug text-[var(--gb-text)]"
            >
              {t(language, 'install_card_heading')}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--gb-text-secondary)]">
              {t(language, 'install_card_subline')}
            </p>
          </div>
        </div>

        <ul className="space-y-2 text-xs text-[var(--gb-text-secondary)]">
          <li className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{t(language, 'install_card_benefit_instant')}</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{t(language, 'install_card_benefit_offline')}</span>
          </li>
          {PRICE_DROP_PUSH_ALERTS_ENABLED && (
            <li className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-brand-soft)] text-[var(--gb-brand-on-soft)]">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>{t(language, 'install_card_benefit_alerts')}</span>
            </li>
          )}
        </ul>

        <div className="flex flex-col gap-2 pt-0.5">
          {renderPrimaryAction(false)}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t(language, 'install_card_not_now')}
            data-testid="install-card-dismiss"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 text-sm font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none cursor-pointer"
          >
            {t(language, 'install_card_not_now')}
          </button>
        </div>
      </section>

      {/* Desktop slim banner variant (>= 768px) */}
      <section
        aria-label={t(language, 'install_card_heading')}
        data-testid="install-app-banner"
        className="hidden md:flex w-full items-center justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 py-3 shadow-[var(--gb-shadow-card)] text-[var(--gb-text)]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/apple-touch-icon.png"
            alt="Grocery Buddy ZA app icon"
            width={40}
            height={40}
            onError={(e) => swapToPlaceholderImage(e.currentTarget)}
            className="h-10 w-10 rounded-xl shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold leading-tight text-[var(--gb-text)] truncate">
              {t(language, 'install_card_heading')}
            </h2>
            <p className="text-xs text-[var(--gb-text-secondary)] truncate">
              {t(language, 'install_card_subline')} ·{' '}
              {t(language, 'install_card_benefit_offline')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {renderPrimaryAction(true)}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t(language, 'install_card_not_now')}
            data-testid="install-banner-dismiss"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3.5 text-sm font-semibold text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none cursor-pointer whitespace-nowrap"
          >
            {t(language, 'install_card_not_now')}
          </button>
        </div>
      </section>

      <IOSInstallGuideModal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        isInAppBrowser={isIOSInAppBrowser}
        language={language}
      />
    </>
  );
}
