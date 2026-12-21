import {useCallback, useEffect, useSyncExternalStore} from 'react';
import {PLAY_STORE_URL} from '../config';
import {trackEvent} from '../lib/analytics';
import {
  canInstallOnPlatform,
  detectInstallPlatform,
  isInTwaReferrer,
  readInstallPromoState,
  recordInstallDismissal,
  subscribeInstallPromoState,
  type InstallPlatform,
} from '../lib/installPromo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

interface PWAInstallSnapshot {
  isInstallable: boolean;
  isInstalled: boolean;
  inTwa: boolean;
  platform: InstallPlatform;
  isIOS: boolean;
  isIOSInAppBrowser: boolean;
  isMacOSSafari: boolean;
  isMobileOrTablet: boolean;
  isDismissed: boolean;
  dismissedUntil: number | null;
  dismissCount: number;
  visitCount: number;
  meaningfulActions: number;
  canShowInstallFlow: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let inTwa = false;
let platform: InstallPlatform = 'unsupported';
let ios = false;
let iosInApp = false;
let macOSSafari = false;
let mobileOrTablet = false;
let initialized = false;

const listeners = new Set<() => void>();
let cachedSnapshot: PWAInstallSnapshot = {
  isInstallable: false,
  isInstalled: false,
  inTwa: false,
  platform: 'unsupported',
  isIOS: false,
  isIOSInAppBrowser: false,
  isMacOSSafari: false,
  isMobileOrTablet: false,
  isDismissed: false,
  dismissedUntil: null,
  dismissCount: 0,
  visitCount: 0,
  meaningfulActions: 0,
  canShowInstallFlow: false,
};

function updateSnapshot() {
  const promoState = readInstallPromoState();
  const hasNativePrompt = Boolean(deferredPrompt);
  const hasPlayStoreUrl = Boolean(PLAY_STORE_URL.trim());
  const isDismissed =
    promoState.dismissedUntil !== null && promoState.dismissedUntil > Date.now();
  const canShowInstallFlow =
    !installed &&
    !inTwa &&
    canInstallOnPlatform(platform, hasNativePrompt, hasPlayStoreUrl);

  cachedSnapshot = {
    isInstallable: hasNativePrompt,
    isInstalled: installed,
    inTwa,
    platform,
    isIOS: ios,
    isIOSInAppBrowser: iosInApp,
    isMacOSSafari: macOSSafari,
    isMobileOrTablet: mobileOrTablet,
    isDismissed,
    dismissedUntil: promoState.dismissedUntil,
    dismissCount: promoState.dismissCount,
    visitCount: promoState.visitCount,
    meaningfulActions: promoState.meaningfulActions,
    canShowInstallFlow,
  };
  for (const listener of listeners) {
    listener();
  }
}

function initListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;
  inTwa = isInTwaReferrer(document.referrer);
  installed = isStandalone;

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const navPlatform = window.navigator.platform || '';
  const maxTouchPoints = window.navigator.maxTouchPoints || 0;

  platform = detectInstallPlatform(ua, navPlatform, maxTouchPoints);
  ios = platform === 'ios';
  macOSSafari = platform === 'macos-safari';

  const isInEmbeddedWebview =
    /whatsapp|fban|fbav|fb_iab|instagram|bytedancewebview|musical_ly|tiktok|line\/|gsa\/|linkedinapp|snapchat/i.test(
      ua
    );
  let insideIframe = false;
  try {
    insideIframe = window.self !== window.top;
  } catch {
    insideIframe = true;
  }
  iosInApp = ios && !isStandalone && (isInEmbeddedWebview || insideIframe);

  const isAndroid = platform === 'android' || /android/.test(uaLower);
  const narrowViewport = window.matchMedia('(max-width: 767px)').matches;
  mobileOrTablet = ios || isAndroid || narrowViewport;

  subscribeInstallPromoState(updateSnapshot);
  updateSnapshot();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    updateSnapshot();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    updateSnapshot();
  });
}

function subscribe(listener: () => void): () => void {
  initListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PWAInstallSnapshot {
  initListeners();
  return cachedSnapshot;
}

const SERVER_SNAPSHOT: PWAInstallSnapshot = {
  isInstallable: false,
  isInstalled: false,
  inTwa: false,
  platform: 'unsupported',
  isIOS: false,
  isIOSInAppBrowser: false,
  isMacOSSafari: false,
  isMobileOrTablet: false,
  isDismissed: false,
  dismissedUntil: null,
  dismissCount: 0,
  visitCount: 0,
  meaningfulActions: 0,
  canShowInstallFlow: false,
};

export function usePWAInstall() {
  const snap = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    initListeners();
  }, []);

  const dismissFor14Days = useCallback(() => {
    recordInstallDismissal();
    updateSnapshot();
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const {outcome} = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      installed = true;
      deferredPrompt = null;
      trackEvent('install_accepted');
      updateSnapshot();
      return true;
    }
    trackEvent('install_dismissed');
    dismissFor14Days();
    return false;
  }, [dismissFor14Days]);

  return {
    ...snap,
    install,
    dismissFor14Days,
  };
}
