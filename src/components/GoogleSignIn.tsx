import {Loader2} from 'lucide-react';
import {useState} from 'react';
import {signInWithGooglePopup, signOutFirebase} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';

interface Props {
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onSignOut: () => void;
  onRequestSignOut?: () => void;
  onOpenLoginScreen?: () => void;
  onError: (message?: string) => void;
  variant?: 'compact' | 'card';
}

function formatGoogleSignInError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Sign-in blocked: ${host} is not in Firebase Authorized Domains.`;
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in the Firebase project.';
    case 'auth/network-request-failed':
      return 'Network error during Google Sign-In. Check your connection.';
    default:
      return code ? `Sign-in failed (${code})` : 'Sign-in failed';
  }
}

export function getUserInitial(user: GoogleUser): string {
  const src = (user.name || user.email || '').trim();
  const ch = Array.from(src.replace(/^[^\p{L}\p{N}]+/u, ''))[0];
  return ch ? ch.toUpperCase() : 'U';
}

export function GoogleSignIn({
  user,
  onSignIn,
  onSignOut,
  onRequestSignOut,
  onOpenLoginScreen,
  onError,
  variant = 'compact',
}: Props) {
  const [signingIn, setSigningIn] = useState(false);

  const handlePopupSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const fbUser = await signInWithGooglePopup();
      onSignIn(fbUser);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as {code?: unknown}).code || '')
          : '';
      const isCancelled =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request';
      if (!isCancelled) {
        console.error('[GoogleSignIn]', err);
      }
      onError(formatGoogleSignInError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (onRequestSignOut) {
      onRequestSignOut();
      return;
    }
    try {
      await signOutFirebase();
    } finally {
      onSignOut();
    }
  };

  if (variant === 'card') {
    if (user) {
      const label = user.name || user.email || 'Signed in';
      return (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-100/90 dark:bg-zinc-800/70 p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {user.picture ? (
              <img
                src={user.picture}
                alt=""
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-full object-cover shrink-0"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-600 to-amber-500 text-base font-bold text-white">
                {getUserInitial(user)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {label}
              </p>
              {user.email && user.name && (
                <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                  {user.email}
                </p>
              )}
              <p className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Cloud sync active across devices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[40px] shrink-0 rounded-xl bg-white dark:bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
          >
            Sign out
          </button>
        </div>
      );
    }

    return (
      <div className="rounded-2xl bg-zinc-100/90 dark:bg-zinc-800/70 p-4 space-y-3">
        <div>
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Guest mode
          </p>
          <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
            Sign in with Google or email to back up your shopping lists, pantry, and price alerts across phones.
          </p>
        </div>
        {onOpenLoginScreen ? (
          <button
            type="button"
            onClick={onOpenLoginScreen}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#8B0A2E] px-4 text-xs font-semibold text-[#FBF8F1] shadow-xs hover:bg-[#A6103A] transition-colors whitespace-nowrap cursor-pointer"
          >
            Sign in with Google or Email
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handlePopupSignIn()}
            disabled={signingIn}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl bg-white dark:bg-zinc-900 px-4 text-xs font-semibold text-zinc-900 dark:text-zinc-100 shadow-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 animate-spin text-zinc-600 dark:text-zinc-300" aria-hidden="true" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.05 3.04l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.19-2.09H12z"
                />
                <path
                  fill="#4285F4"
                  d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.31-2.57c-.92.62-2.1.99-3.31.99-2.54 0-4.7-1.72-5.47-4.03H3.11v2.64C4.75 19.86 8.11 22 12 22z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.53 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.33-1.96V7.4H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.11 4.6l3.42-2.64z"
                />
                <path
                  fill="#34A853"
                  d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.98 14.7 2 12 2 8.11 2 4.75 4.14 3.11 7.4l3.42 2.64C7.3 7.73 9.46 6.01 12 6.01z"
                />
              </svg>
            )}
            <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>
        )}
      </div>
    );
  }

  if (user) {
    const label = user.name || user.email || 'Signed in';
    return (
      <div
        title={label}
        className="flex h-10 items-center gap-0.5 sm:gap-1 rounded-full bg-zinc-100 dark:bg-zinc-800/90 p-1 pr-1.5 shrink-0"
      >
        {user.picture ? (
          <img
            src={user.picture}
            alt=""
            referrerPolicy="no-referrer"
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-full object-cover"
          />
        ) : (
          <span
            aria-label={`Signed in as ${label}`}
            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-600 to-amber-500 text-xs sm:text-sm font-bold text-white"
          >
            {getUserInitial(user)}
          </span>
        )}
        <button
          type="button"
          onClick={() => void handleSignOut()}
          aria-label="Sign out"
          title="Sign out"
          className="px-0.5 text-base leading-none text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          ×
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handlePopupSignIn()}
      disabled={signingIn}
      aria-label="Sign in with Google"
      title="Sign in with Google to save lists across devices"
      className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800/90 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 disabled:opacity-60 shrink-0 transition-colors"
    >
      {signingIn ? (
        <Loader2 className="h-4 w-4 animate-spin text-zinc-600 dark:text-zinc-300" aria-hidden="true" />
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.05 3.04l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.19-2.09H12z"
          />
          <path
            fill="#4285F4"
            d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.31-2.57c-.92.62-2.1.99-3.31.99-2.54 0-4.7-1.72-5.47-4.03H3.11v2.64C4.75 19.86 8.11 22 12 22z"
          />
          <path
            fill="#FBBC05"
            d="M6.53 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.33-1.96V7.4H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.11 4.6l3.42-2.64z"
          />
          <path
            fill="#34A853"
            d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.98 14.7 2 12 2 8.11 2 4.75 4.14 3.11 7.4l3.42 2.64C7.3 7.73 9.46 6.01 12 6.01z"
          />
        </svg>
      )}
    </button>
  );
}
