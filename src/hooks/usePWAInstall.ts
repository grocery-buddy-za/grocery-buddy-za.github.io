import {useCallback, useEffect, useSyncExternalStore} from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

const DISMISS_STORAGE_KEY = 'gb_za_pwa_install_dismissed_until_v1';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

interface PWAInstallSnapshot {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isIOSInAppBrowser: boolean;
  isMobileOrTablet: boolean;
  isDismissed: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let ios = false;
let iosInApp = false;
let mobileOrTablet = false;
let dismissed = false;
let initialized = false;

const listeners = new Set<() => void>();
let cachedSnapshot: PWAInstallSnapshot = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
  isIOSInAppBrowser: false,
  isMobileOrTablet: false,
  isDismissed: false,
};

function readDismissedState(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (Number.isFinite(until) && until > Date.now()) {
      return true;
    }
    window.localStorage.removeItem(DISMISS_STORAGE_KEY);
    return false;
  } catch {
    return false;
  }
}

function updateSnapshot() {
  cachedSnapshot = {
    isInstallable: Boolean(deferredPrompt),
    isInstalled: installed,
    isIOS: ios,
    isIOSInAppBrowser: iosInApp,
    isMobileOrTablet: mobileOrTablet,
    isDismissed: dismissed,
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
  installed = isStandalone;

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const isTouchMac =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1;
  ios = /iphone|ipad|ipod/.test(uaLower) || isTouchMac;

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

  const isAndroid = /android/.test(uaLower);
  const narrowViewport = window.matchMedia('(max-width: 767px)').matches;
  mobileOrTablet = ios || isAndroid || narrowViewport;

  dismissed = readDismissedState();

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
  isIOS: false,
  isIOSInAppBrowser: false,
  isMobileOrTablet: false,
  isDismissed: false,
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
    dismissed = true;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          DISMISS_STORAGE_KEY,
          String(Date.now() + DISMISS_COOLDOWN_MS)
        );
      } catch {
        // ignore storage errors
      }
    }
    updateSnapshot();
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const {outcome} = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      installed = true;
      deferredPrompt = null;
      updateSnapshot();
      return true;
    }
    dismissFor14Days();
    return false;
  }, [dismissFor14Days]);

  return {
    ...snap,
    install,
    dismissFor14Days,
  };
}
