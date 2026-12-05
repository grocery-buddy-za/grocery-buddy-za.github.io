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

export function isPopupEnvironmentErrorCode(code: string): boolean {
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
        : 'Pop-up was blocked by your browser. Allow pop-ups for this site or open in Chrome, then tap "Try again".';
    case 'auth/popup-closed-by-user':
      return isEmbeddedIframe
        ? 'Sign-in could not finish inside the embedded preview after picking your account. Open the app in a new tab to sign in.'
        : 'Sign-in window was closed before completing. Tap "Try again" to continue with Google.';
    case 'auth/cancelled-popup-request':
      return 'Previous sign-in request was cancelled. Tap "Try again" to continue.';
    case 'auth/web-storage-unsupported':
      return isEmbeddedIframe
        ? 'Browser storage is restricted inside this embedded view. Open the app in a new tab to sign in.'
        : 'Browser cookies or storage are blocked for sign-in. Allow site data or open in Chrome, then tap "Try again".';
    case 'auth/operation-not-supported-in-this-environment':
      return isEmbeddedIframe
        ? 'Sign-in pop-up is not supported in this embedded frame. Open the app in a new tab.'
        : 'Pop-up sign-in is not supported in this in-app browser. Open this link in Chrome or Safari and tap "Try again".';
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

export type EntryAppView = 'buddy' | 'pantry' | 'specials' | 'order' | 'signin';

export function parseValidAppView(raw: string | null): EntryAppView | null {
  if (
    raw === 'buddy' ||
    raw === 'pantry' ||
    raw === 'specials' ||
    raw === 'order' ||
    raw === 'signin'
  ) {
    return raw;
  }
  return null;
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

  if (!input.isSignedIn && !input.hasDismissedSignIn) {
    return 'signin';
  }

  return fallbackMainView;
}

export interface LoginSavingsHighlight {
  prefix: string;
  amountLabel: string | null;
  suffix: string;
}

export function formatLoginSavingsHighlight(
  kind: 'multi_store' | 'single_store' | 'empty' | null | undefined,
  savingRand: number | null | undefined
): LoginSavingsHighlight {
  if (
    kind === 'multi_store' &&
    typeof savingRand === 'number' &&
    Number.isFinite(savingRand) &&
    savingRand >= 1
  ) {
    const wholeRands = Math.floor(savingRand);
    return {
      prefix: 'Save up to ',
      amountLabel: `R${wholeRands}`,
      suffix: ' on a single item by checking prices before you shop.',
    };
  }
  return {
    prefix: 'Compare real store prices before you shop and keep more rands in your pocket.',
    amountLabel: null,
    suffix: '',
  };
}

export function canAttemptFirestoreConnectionCheck(input: {
  onLine?: boolean;
  visibilityState?: string;
}): boolean {
  if (input.onLine === false) return false;
  if (input.visibilityState === 'hidden') return false;
  return true;
}

export function isTransientFirestoreOfflineError(err: unknown): boolean {
  const code = extractFirebaseErrorCode(err).toLowerCase();
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('the client is offline') ||
    msg.includes('Could not reach Cloud Firestore backend')
  );
}

