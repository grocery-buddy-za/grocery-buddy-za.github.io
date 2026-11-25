import {useEffect, useRef} from 'react';
import {
  decodeCredential,
  GOOGLE_CLIENT_ID,
  type GoogleUser,
} from '../lib/google';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface Props {
  user: GoogleUser | null;
  onSignIn: (user: GoogleUser) => void;
  onSignOut: () => void;
  onError: () => void;
}

function initialOf(user: GoogleUser): string {
  const src = (user.name || user.email || '').trim();
  const ch = Array.from(src.replace(/^[^\p{L}\p{N}]+/u, ''))[0];
  return ch ? ch.toUpperCase() : 'U';
}

export function GoogleSignIn({user, onSignIn, onSignOut, onError}: Props) {
  const btnRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({onSignIn, onError});
  cbRef.current = {onSignIn, onError};

  useEffect(() => {
    if (user || !GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const setup = () => {
      if (cancelled) return;
      const g = (window as any).google;
      if (!g?.accounts?.id || !btnRef.current) {
        timer = setTimeout(setup, 400);
        return;
      }
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res: {credential?: string}) => {
          const u = res.credential ? decodeCredential(res.credential) : null;
          if (u) cbRef.current.onSignIn(u);
          else cbRef.current.onError();
        },
      });
      btnRef.current.innerHTML = '';
      g.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        type: 'icon',
        shape: 'circle',
      });
    };

    setup();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user]);

  if (!GOOGLE_CLIENT_ID) return null;

  if (user) {
    const label = user.name || user.email || 'Signed in';
    return (
      <div
        title={label}
        className="flex h-10 items-center gap-0.5 sm:gap-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1 pr-1.5 shrink-0"
      >
        {user.picture ? (
          <img
            src={user.picture}
            alt=""
            referrerPolicy="no-referrer"
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-full"
          />
        ) : (
          <span
            aria-label={`Signed in as ${label}`}
            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-600 to-amber-500 text-xs sm:text-sm font-bold text-white"
          >
            {initialOf(user)}
          </span>
        )}
        <button
          type="button"
          onClick={onSignOut}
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
    <div
      ref={btnRef}
      aria-label="Sign in with Google"
      className="flex h-10 items-center shrink-0"
    />
  );
}
