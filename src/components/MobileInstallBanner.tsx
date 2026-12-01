import {Download, X} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {IOSInstallGuideModal} from './IOSInstallGuideModal';

interface MobileInstallBannerProps {
  splashDone: boolean;
  anyModalOpen: boolean;
  onInstalled: () => void;
}

const DWELL_DELAY_MS = 4000;

export function MobileInstallBanner({
  splashDone,
  anyModalOpen,
  onInstalled,
}: MobileInstallBannerProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isIOSInAppBrowser,
    isMobileOrTablet,
    isDismissed,
    install,
    dismissFor14Days,
  } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [dwellReady, setDwellReady] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  const canPromptAndroid = isInstallable && isMobileOrTablet;
  const canPromptIOS = isIOS;
  const eligible =
    !isInstalled && !isDismissed && (canPromptAndroid || canPromptIOS);

  useEffect(() => {
    if (!splashDone || !eligible) {
      setDwellReady(false);
      return;
    }
    const timer = setTimeout(() => {
      setDwellReady(true);
    }, DWELL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [splashDone, eligible]);

  const showBanner = eligible && dwellReady && !anyModalOpen && isOnline;

  const handlePrimaryAction = async () => {
    if (canPromptAndroid) {
      if (installing) return;
      setInstalling(true);
      try {
        const accepted = await install();
        if (accepted) {
          onInstalled();
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowIOSGuide(true);
  };

  return (
    <>
      {showBanner && (
        <motion.aside
          aria-label="Install Grocery Buddy ZA app"
          initial={{opacity: 0, y: 12}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
          className="fixed bottom-[76px] md:bottom-5 inset-x-3 md:left-auto md:right-5 md:w-[380px] z-30 flex items-center justify-between gap-2.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-2.5 pl-3 shadow-lg motion-reduce:transition-none"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/icon-48.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Install Grocery Buddy ZA
              </p>
              <p className="truncate text-[11px] text-zinc-600 dark:text-zinc-400">
                {canPromptAndroid
                  ? 'One-tap access & offline specials'
                  : isIOSInAppBrowser
                    ? 'Open in Safari to add to Home Screen'
                    : 'Add to your iPhone Home Screen'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handlePrimaryAction()}
              disabled={installing}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-orange-700 hover:bg-orange-800 disabled:opacity-60 px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{canPromptAndroid ? 'Install' : 'Add app'}</span>
            </button>
            <button
              type="button"
              onClick={dismissFor14Days}
              aria-label="Dismiss install prompt"
              title="Not now"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.aside>
      )}

      <IOSInstallGuideModal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        isInAppBrowser={isIOSInAppBrowser}
      />
    </>
  );
}
