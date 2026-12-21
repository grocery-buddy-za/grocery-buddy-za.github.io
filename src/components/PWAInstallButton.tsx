import {Download} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {trackEvent} from '../lib/analytics';
import type {LanguageCode} from '../types/grocery';
import {IOSInstallGuideModal} from './IOSInstallGuideModal';

interface PWAInstallButtonProps {
  onInstalled?: () => void;
  fullWidth?: boolean;
  language?: LanguageCode;
}

export function PWAInstallButton({
  onInstalled,
  fullWidth = false,
  language = 'en',
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, inTwa, isIOS, isIOSInAppBrowser, install} =
    usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || inTwa) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          trackEvent('install_clicked');
          const accepted = await install();
          if (accepted) {
            onInstalled?.();
          }
        }}
        aria-label="Install app"
        title="Install app"
        className={
          fullWidth
            ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-[var(--gb-on-brand)] shadow-xs hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none whitespace-nowrap'
            : 'inline-flex min-h-[44px] min-w-[44px] sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand)] sm:px-3 text-xs font-semibold text-[var(--gb-on-brand)] shadow-xs hover:bg-[var(--gb-brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-colors motion-reduce:transition-none whitespace-nowrap shrink-0'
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
          onClick={() => {
            trackEvent('install_clicked');
            setShowIOSGuide(true);
          }}
          aria-label="Install app"
          title="Install app"
          className={
            fullWidth
              ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand-soft)] px-4 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-opacity motion-reduce:transition-opacity whitespace-nowrap'
              : 'inline-flex min-h-[44px] min-w-[44px] sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[var(--gb-brand-soft)] sm:px-3 text-xs font-semibold text-[var(--gb-brand-on-soft)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gb-brand)] transition-opacity motion-reduce:transition-opacity whitespace-nowrap shrink-0'
          }
        >
          <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className={fullWidth ? 'inline' : 'hidden sm:inline'}>
            Install on iPhone / iPad
          </span>
        </button>

        <IOSInstallGuideModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          isInAppBrowser={isIOSInAppBrowser}
          language={language}
        />
      </>
    );
  }

  return null;
}
