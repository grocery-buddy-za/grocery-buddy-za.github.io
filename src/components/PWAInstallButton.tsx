import {Download} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {IOSInstallGuideModal} from './IOSInstallGuideModal';

interface PWAInstallButtonProps {
  onInstalled?: () => void;
  fullWidth?: boolean;
}

export function PWAInstallButton({
  onInstalled,
  fullWidth = false,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, isIOSInAppBrowser, install} =
    usePWAInstall();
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
            : 'inline-flex min-h-[44px] min-w-[44px] sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-orange-700 sm:px-3 text-xs font-semibold text-white shadow-xs hover:bg-orange-800 transition-colors whitespace-nowrap shrink-0'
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
              : 'inline-flex min-h-[44px] min-w-[44px] sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 sm:px-3 text-xs font-semibold text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/70 transition-colors whitespace-nowrap shrink-0'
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
        />
      </>
    );
  }

  return null;
}
