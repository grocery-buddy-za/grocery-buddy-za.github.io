/**
 * Pure install-promo eligibility rules and cookieless localStorage/sessionStorage tracking.
 * Never uses cookies and never transmits personal data.
 */

export const INSTALL_DISMISS_STORAGE_KEY = 'gb_za_pwa_install_dismissed_until_v1';
export const INSTALL_DISMISS_COUNT_KEY = 'gb_za_pwa_install_dismiss_count_v1';
export const INSTALL_VISIT_COUNT_KEY = 'gb_za_pwa_visit_count_v1';
export const INSTALL_VISIT_SESSION_KEY = 'gb_za_pwa_visit_counted_session_v1';
export const INSTALL_MEANINGFUL_ACTIONS_KEY = 'gb_za_pwa_meaningful_actions_v1';

export const INSTALL_DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const MAX_INSTALL_DISMISSALS = 3;

export type InstallPlatform =
  | 'android'
  | 'ios'
  | 'macos-safari'
  | 'desktop-chromium'
  | 'unsupported';

export interface InstallPromoInput {
  installed: boolean;
  inTwa: boolean;
  dismissedUntil: number | null;
  dismissCount: number;
  visitCount: number;
  meaningfulActions: number;
  platform: InstallPlatform;
  route?: string;
  hasNativePrompt?: boolean;
  hasPlayStoreUrl?: boolean;
  now?: number;
}

export interface InstallPromoState {
  dismissedUntil: number | null;
  dismissCount: number;
  visitCount: number;
  meaningfulActions: number;
}

export function isInTwaReferrer(referrer?: string): boolean {
  if (typeof referrer !== 'string') return false;
  return referrer.trim().toLowerCase().startsWith('android-app://');
}

export function isSignInRoute(route?: string): boolean {
  if (typeof route !== 'string') return false;
  const clean = route.trim().toLowerCase().replace(/\/+$/, '');
  if (!clean) return false;
  if (clean === 'signin' || clean === '/signin' || clean.endsWith('/signin')) {
    return true;
  }
  return /[?&]view=signin(?:&|$)/.test(clean);
}

export function detectInstallPlatform(
  userAgent: string,
  navPlatform = '',
  maxTouchPoints = 0
): InstallPlatform {
  const ua = userAgent || '';
  const uaLower = ua.toLowerCase();

  const isTouchMac = navPlatform === 'MacIntel' && maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(uaLower) || isTouchMac) {
    return 'ios';
  }
  if (/android/.test(uaLower)) {
    return 'android';
  }

  const isMac = /macintosh|mac os x/.test(uaLower) || navPlatform.startsWith('Mac');
  const isSafari = /safari/.test(uaLower);
  const isOtherBrowser =
    /chrome|crios|chromium|edg|edgios|opr|opera|firefox|fxios|brave|vivaldi|samsungbrowser/i.test(
      ua
    );
  if (isMac && isSafari && !isOtherBrowser) {
    return 'macos-safari';
  }

  const isFirefox = /firefox|fxios/i.test(ua);
  if (!isFirefox && /(chrome|chromium|edg|opr)/i.test(ua)) {
    return 'desktop-chromium';
  }

  return 'unsupported';
}

export function canInstallOnPlatform(
  platform: InstallPlatform,
  hasNativePrompt = false,
  hasPlayStoreUrl = false
): boolean {
  if (platform === 'ios' || platform === 'macos-safari') {
    return true;
  }
  if (platform === 'android') {
    return hasNativePrompt || hasPlayStoreUrl;
  }
  if (platform === 'desktop-chromium') {
    return hasNativePrompt;
  }
  return false;
}

export function shouldShowInstallCard({
  installed,
  inTwa,
  dismissedUntil,
  dismissCount,
  visitCount,
  meaningfulActions,
  platform,
  route,
  hasNativePrompt = false,
  hasPlayStoreUrl = false,
  now = Date.now(),
}: InstallPromoInput): boolean {
  if (installed || inTwa) return false;
  if (isSignInRoute(route)) return false;
  if (dismissCount >= MAX_INSTALL_DISMISSALS) return false;
  if (
    typeof dismissedUntil === 'number' &&
    Number.isFinite(dismissedUntil) &&
    dismissedUntil > now
  ) {
    return false;
  }
  if (visitCount < 2 && meaningfulActions < 1) return false;
  return canInstallOnPlatform(platform, hasNativePrompt, hasPlayStoreUrl);
}

export function computeNextDismissState(
  currentDismissCount: number,
  now = Date.now()
): {dismissedUntil: number; dismissCount: number} {
  const safeCount =
    Number.isFinite(currentDismissCount) && currentDismissCount > 0
      ? Math.floor(currentDismissCount)
      : 0;
  return {
    dismissedUntil: now + INSTALL_DISMISS_COOLDOWN_MS,
    dismissCount: safeCount + 1,
  };
}

// ---------------------------------------------------------------------------
// Browser storage helpers (localStorage + sessionStorage only, zero cookies)
// ---------------------------------------------------------------------------

const promoListeners = new Set<() => void>();

function notifyPromoListeners() {
  for (const listener of promoListeners) {
    listener();
  }
}

export function subscribeInstallPromoState(listener: () => void): () => void {
  promoListeners.add(listener);
  return () => {
    promoListeners.delete(listener);
  };
}

function readSafeNonNegativeInt(key: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

function readSafeTimestamp(key: string, now = Date.now()): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const ts = Number(raw);
    if (Number.isFinite(ts) && ts > now) {
      return ts;
    }
    if (Number.isFinite(ts) && ts <= now) {
      window.localStorage.removeItem(key);
    }
    return null;
  } catch {
    return null;
  }
}

export function readInstallPromoState(now = Date.now()): InstallPromoState {
  return {
    dismissedUntil: readSafeTimestamp(INSTALL_DISMISS_STORAGE_KEY, now),
    dismissCount: readSafeNonNegativeInt(INSTALL_DISMISS_COUNT_KEY),
    visitCount: readSafeNonNegativeInt(INSTALL_VISIT_COUNT_KEY),
    meaningfulActions: readSafeNonNegativeInt(INSTALL_MEANINGFUL_ACTIONS_KEY),
  };
}

export function recordInstallVisitOncePerSession(): number {
  if (typeof window === 'undefined') return 0;
  try {
    if (window.sessionStorage.getItem(INSTALL_VISIT_SESSION_KEY) === '1') {
      return readSafeNonNegativeInt(INSTALL_VISIT_COUNT_KEY);
    }
    window.sessionStorage.setItem(INSTALL_VISIT_SESSION_KEY, '1');
    const next = readSafeNonNegativeInt(INSTALL_VISIT_COUNT_KEY) + 1;
    window.localStorage.setItem(INSTALL_VISIT_COUNT_KEY, String(next));
    notifyPromoListeners();
    return next;
  } catch {
    return readSafeNonNegativeInt(INSTALL_VISIT_COUNT_KEY);
  }
}

export function recordMeaningfulInstallAction(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const next = readSafeNonNegativeInt(INSTALL_MEANINGFUL_ACTIONS_KEY) + 1;
    window.localStorage.setItem(INSTALL_MEANINGFUL_ACTIONS_KEY, String(next));
    notifyPromoListeners();
    return next;
  } catch {
    return readSafeNonNegativeInt(INSTALL_MEANINGFUL_ACTIONS_KEY);
  }
}

export function recordInstallDismissal(
  now = Date.now()
): {dismissedUntil: number; dismissCount: number} {
  const currentCount = readSafeNonNegativeInt(INSTALL_DISMISS_COUNT_KEY);
  const next = computeNextDismissState(currentCount, now);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        INSTALL_DISMISS_STORAGE_KEY,
        String(next.dismissedUntil)
      );
      window.localStorage.setItem(
        INSTALL_DISMISS_COUNT_KEY,
        String(next.dismissCount)
      );
    } catch {
      // ignore storage errors
    }
  }
  notifyPromoListeners();
  return next;
}
