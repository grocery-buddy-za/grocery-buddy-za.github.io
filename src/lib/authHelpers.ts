export function shouldProbeSameOriginAuthDomain(
  hostname: string,
  protocol = 'https:'
): boolean {
  if (protocol !== 'https:') return false;
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  return host === 'www.grocerybuddyza.co.za' || host === 'grocerybuddyza.co.za';
}

export function isFirebaseAuthHandlerHtml(body: string): boolean {
  if (!body) return false;
  return (
    body.includes('fireauth.oauthhelper') ||
    (body.includes('handler.js') && body.includes('firebase'))
  );
}

/**
 * Firebase Hosting's /__/auth/handler embeds an inline script:
 *   <script type="text/javascript" nonce="firebase-auth-helper">
 * If the reverse proxy or host attaches a Content-Security-Policy whose
 * script-src (or default-src fallback) omits both 'unsafe-inline' and
 * 'nonce-firebase-auth-helper', the browser blocks widget initialization
 * and leaves the Google sign-in popup permanently blank white.
 */
export function doesCspBlockFirebaseAuthHandler(
  cspHeader: string | null | undefined
): boolean {
  if (!cspHeader || !cspHeader.trim()) return false;
  const directives = cspHeader
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean);

  let scriptDirective: string | null = null;
  let defaultDirective: string | null = null;

  for (const dir of directives) {
    const spaceIdx = dir.search(/\s/);
    const name = (spaceIdx === -1 ? dir : dir.slice(0, spaceIdx)).toLowerCase();
    const rest = spaceIdx === -1 ? '' : dir.slice(spaceIdx + 1).trim();
    if (name === 'script-src') {
      scriptDirective = rest;
      break;
    }
    if (name === 'default-src') {
      defaultDirective = rest;
    }
  }

  const effective = scriptDirective ?? defaultDirective;
  if (effective === null) return false;

  const tokens = effective
    .split(/\s+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (
    tokens.includes("'unsafe-inline'") ||
    tokens.includes("'nonce-firebase-auth-helper'")
  ) {
    return false;
  }

  return true;
}

export function isSameOriginAuthHandlerUsable(
  body: string,
  cspHeader?: string | null
): boolean {
  return (
    isFirebaseAuthHandlerHtml(body) &&
    !doesCspBlockFirebaseAuthHandler(cspHeader)
  );
}

export function getFallbackFirebaseAuthDomain(
  projectId?: string,
  configuredDomain?: string
): string {
  const cleanProject = (projectId || '').trim();
  if (cleanProject) {
    return `${cleanProject}.firebaseapp.com`;
  }
  return (configuredDomain || '').trim();
}

export function extractFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as {code?: unknown}).code || '');
  }
  return '';
}

export function isPopupCancelledCode(code: string): boolean {
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  );
}

export function isPopupFallbackToRedirectCode(code: string): boolean {
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  );
}

export function formatGoogleSignInError(
  err: unknown,
  options?: {hostname?: string; isEmbeddedIframe?: boolean}
): string {
  const code = extractFirebaseErrorCode(err);
  const host =
    options?.hostname ||
    (typeof window !== 'undefined' ? window.location.hostname : 'this domain');
  const isEmbeddedIframe =
    options?.isEmbeddedIframe ??
    (typeof window !== 'undefined' && window.self !== window.top);

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Sign-in blocked: ${host} is not in Firebase Authorized Domains.`;
    case 'auth/popup-blocked':
      return isEmbeddedIframe
        ? 'Pop-up was blocked in this embedded preview. Open the app in a new tab to sign in.'
        : 'Pop-up was blocked by your browser. Allow pop-ups for this site and tap "Try again".';
    case 'auth/popup-closed-by-user':
      return isEmbeddedIframe
        ? 'Sign-in could not finish inside the embedded preview after picking your account. Open the app in a new tab to sign in.'
        : 'Sign-in window was closed before completing. Tap "Try again" to continue with Google.';
    case 'auth/cancelled-popup-request':
      return 'Previous sign-in request was cancelled. Tap "Try again" to continue.';
    case 'auth/web-storage-unsupported':
      return isEmbeddedIframe
        ? 'Browser storage is restricted inside this embedded view. Open the app in a new tab to sign in.'
        : 'Browser cookies or storage are blocked for sign-in. Allow site data and tap "Try again".';
    case 'auth/operation-not-supported-in-this-environment':
      return isEmbeddedIframe
        ? 'Sign-in pop-up is not supported in this embedded frame. Open the app in a new tab.'
        : 'Pop-up sign-in is not supported in this browser. Tap "Try again" or use redirect sign-in below.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in the Firebase project.';
    case 'auth/network-request-failed':
      return 'Network error during Google Sign-In. Check your connection and try again.';
    default:
      if (code) return `Sign-in failed (${code}).`;
      if (err instanceof Error && err.message.trim()) {
        return err.message.trim();
      }
      return 'Sign-in failed. Please try again.';
  }
}

export type EntryAppView = 'buddy' | 'pantry' | 'specials' | 'order' | 'stokvel' | 'tech' | 'signin';

export function parseValidAppView(raw: string | null): EntryAppView | null {
  if (
    raw === 'buddy' ||
    raw === 'pantry' ||
    raw === 'specials' ||
    raw === 'order' ||
    raw === 'stokvel' ||
    raw === 'tech' ||
    raw === 'signin'
  ) {
    return raw;
  }
  return null;
}

export type EntryOpenParam = 'budget' | 'ask';

export function parseValidOpenParam(raw: string | null): EntryOpenParam | null {
  if (raw === 'budget' || raw === 'ask') {
    return raw;
  }
  return null;
}

export function stripOpenParamFromUrl(url: {
  pathname: string;
  search: string;
  hash: string;
}): string {
  const params = new URLSearchParams(url.search);
  params.delete('open');
  const qs = params.toString();
  return `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`;
}

export interface InitialAppViewInput {
  search: string;
  hash: string;
  isSignedIn: boolean;
  hasDismissedSignIn: boolean;
  savedView: EntryAppView | null;
}

export function resolveInitialAppView(input: InitialAppViewInput): EntryAppView {
  const params = new URLSearchParams(input.search);
  const explicitView = parseValidAppView(params.get('view'));
  if (explicitView) {
    return explicitView;
  }

  if (params.get('q')?.trim()) {
    return 'specials';
  }

  const fallbackMainView: EntryAppView =
    input.savedView && input.savedView !== 'signin' ? input.savedView : 'buddy';

  const autostart = params.get('autostart') === '1';
  const legal = params.get('legal');
  const hasLegalDeepLink =
    legal === 'terms' ||
    legal === 'privacy' ||
    legal === 'disclaimers' ||
    /^#(terms|privacy|disclaimers)$/i.test(input.hash);
  const hasShareOrSyncDeepLink =
    params.has('list') ||
    params.has('family') ||
    input.hash.includes('list=') ||
    input.hash.startsWith('#sync=');

  if (autostart || hasLegalDeepLink || hasShareOrSyncDeepLink) {
    return fallbackMainView;
  }

  return fallbackMainView;
}

export interface FirebaseBootDecisionInput {
  hasStoredUser: boolean;
  search: string;
  hash: string;
  view: EntryAppView;
}

export function shouldBootstrapFirebaseOnBoot(
  input: FirebaseBootDecisionInput
): boolean {
  if (input.hasStoredUser) return true;
  if (input.view === 'signin' || input.view === 'tech') return true;
  const params = new URLSearchParams(input.search);
  if (params.has('family') || params.get('view') === 'signin') return true;
  if (input.hash.includes('family=')) return true;
  return false;
}

export interface NetworkConnectionHint {
  online: boolean;
  saveData: boolean;
  effectiveType?: string;
  downlink?: number;
}

const SLOW_EFFECTIVE_TYPES = new Set(['slow-2g', '2g', '3g']);

export function shouldBackgroundLoadHeavyAssets(
  params: NetworkConnectionHint
): boolean {
  if (!params.online || params.saveData) return false;
  const eff = String(params.effectiveType || '').trim().toLowerCase();
  if (eff && SLOW_EFFECTIVE_TYPES.has(eff)) return false;
  if (
    typeof params.downlink === 'number' &&
    Number.isFinite(params.downlink) &&
    params.downlink > 0 &&
    params.downlink < 1.5
  ) {
    return false;
  }
  return true;
}

export function shouldPrefetchSecondaryViews(
  params: NetworkConnectionHint
): boolean {
  return shouldBackgroundLoadHeavyAssets(params);
}

export interface InAppBrowserDetection {
  isInApp: boolean;
  appName: string | null;
}

export function detectInAppBrowser(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): InAppBrowserDetection {
  const ua = String(userAgent || '');
  if (!ua) return {isInApp: false, appName: null};

  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return {isInApp: true, appName: 'Facebook'};
  if (/Instagram/i.test(ua)) return {isInApp: true, appName: 'Instagram'};
  if (/BytedanceWebview|TikTok|musical_ly/i.test(ua)) {
    return {isInApp: true, appName: 'TikTok'};
  }
  if (/WhatsApp/i.test(ua)) return {isInApp: true, appName: 'WhatsApp'};
  if (/\bLine\//i.test(ua)) return {isInApp: true, appName: 'Line'};
  if (/LinkedInApp/i.test(ua)) return {isInApp: true, appName: 'LinkedIn'};
  if (/MicroMessenger/i.test(ua)) return {isInApp: true, appName: 'WeChat'};
  if (/; wv\)/i.test(ua) && /Android/i.test(ua)) {
    return {isInApp: true, appName: 'in-app browser'};
  }
  return {isInApp: false, appName: null};
}

export function isAuthStorageBlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.cookieEnabled === false) {
      return true;
    }
    const probeKey = '__gb_auth_probe__';
    window.localStorage.setItem(probeKey, '1');
    const localOk = window.localStorage.getItem(probeKey) === '1';
    window.localStorage.removeItem(probeKey);

    window.sessionStorage.setItem(probeKey, '1');
    const sessionOk = window.sessionStorage.getItem(probeKey) === '1';
    window.sessionStorage.removeItem(probeKey);

    return !localOk || !sessionOk;
  } catch {
    return true;
  }
}

export function isMissingInitialStateError(err: unknown): boolean {
  const code = extractFirebaseErrorCode(err).toLowerCase();
  if (
    code === 'auth/missing-or-invalid-nonce' ||
    code === 'auth/no-auth-event' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return true;
  }
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as {message?: unknown}).message || '')
          : '';
  return /missing initial state/i.test(msg);
}

export function getOpenInChromeHref(
  currentUrl: string,
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): string {
  const safeUrl = String(currentUrl || '').trim() || 'https://grocerybuddyza.co.za/';
  if (/Android/i.test(userAgent)) {
    try {
      const parsed = new URL(safeUrl);
      const scheme = parsed.protocol.replace(':', '') || 'https';
      const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
      return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;end`;
    } catch {
      return safeUrl;
    }
  }
  return safeUrl;
}




