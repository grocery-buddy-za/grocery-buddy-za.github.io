import {Loader2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {
  completeEmailLinkSignIn,
  isPendingEmailSignInLink,
  sendEmailSignInLink,
  signInWithGooglePopup,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';
import type {LegalTab} from './LegalModal';

interface LoginScreenProps {
  onSignIn: (user: GoogleUser) => void;
  onContinueAsGuest: () => void;
  onOpenLegal: (tab: LegalTab) => void;
}

function formatAuthError(err: unknown): string {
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
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email link sign-in is not enabled in Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Network error during sign-in. Check your connection.';
    default:
      return code ? `Sign-in failed (${code})` : 'Sign-in failed. Please try again.';
  }
}

export function LoginScreen({
  onSignIn,
  onContinueAsGuest,
  onOpenLegal,
}: LoginScreenProps) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null);
  const [needsLinkEmailConfirm, setNeedsLinkEmailConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPendingEmailSignInLink()) return;
    let active = true;
    setEmailLoading(true);
    setError(null);
    void completeEmailLinkSignIn()
      .then((user) => {
        if (active && user) {
          onSignIn(user);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.message === 'EMAIL_REQUIRED_FOR_LINK') {
          setNeedsLinkEmailConfirm(true);
          setError('Confirm the email address you used to request this sign-in link.');
        } else {
          setError(formatAuthError(err));
        }
      })
      .finally(() => {
        if (active) setEmailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onSignIn]);

  const handleGoogleSignIn = async () => {
    if (googleLoading || emailLoading) return;
    setGoogleLoading(true);
    setError(null);
    try {
      const user = await signInWithGooglePopup();
      onSignIn(user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleLoading || emailLoading) return;
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }

    setEmailLoading(true);
    setError(null);
    setEmailSentTo(null);
    try {
      if (needsLinkEmailConfirm && isPendingEmailSignInLink()) {
        const user = await completeEmailLinkSignIn(trimmed);
        if (user) {
          onSignIn(user);
          return;
        }
      }
      await sendEmailSignInLink(trimmed);
      setEmailSentTo(trimmed);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setEmailLoading(false);
    }
  };

  return (
    <div
      role="main"
      className="fixed inset-0 z-40 flex h-[100dvh] w-full flex-col justify-between overflow-hidden gb-login-bg text-[#2A1810] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(0.875rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
    >
      {/* Top: small basket icon + Grocery Buddy ZA in Fraunces rust */}
      <header className="flex items-center justify-center gap-2.5 shrink-0 pt-1">
        <svg
          viewBox="0 0 28 28"
          className="h-6 w-6 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.5 12h19l-2 10.5a2 2 0 0 1-2 1.5h-11a2 2 0 0 1-2-1.5L4.5 12Z"
            fill="#B8420F"
          />
          <path
            d="M9 12 12.5 5.5M19 12 15.5 5.5"
            stroke="#8B0A2E"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="3.5" y="10.8" width="21" height="2.6" rx="1.3" fill="#9A340A" />
          <path
            d="M10.5 15.5v5M14 15.5v5M17.5 15.5v5"
            stroke="#FBF8F1"
            strokeOpacity="0.65"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="font-['Fraunces',Georgia,serif] text-lg sm:text-xl font-semibold tracking-tight text-[#B8420F]">
          Grocery Buddy ZA
        </span>
      </header>

      {/* Centre: soft peach radial glow + flat filled basket artwork + headline + subline */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 sm:gap-3.5 px-1">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-[clamp(185px,33vh,300px)] w-[clamp(240px,68vw,340px)] rounded-full gb-login-glow"
          />
          <svg
            viewBox="0 0 320 220"
            className="relative h-[clamp(124px,23vh,200px)] w-auto max-w-full shrink"
            fill="none"
            role="img"
            aria-label="Shopping basket filled with bread loaf, milk carton, orange, eggs, and Rand coins"
          >
            {/* Floating Rand Coin (upper right) */}
            <g className="gb-login-coin-1">
              <circle cx="266" cy="48" r="19" fill="#C79A3B" />
              <circle
                cx="266"
                cy="48"
                r="14.5"
                fill="#D6AC4F"
                stroke="#FBF8F1"
                strokeOpacity="0.65"
                strokeWidth="1.2"
              />
              <text
                x="266"
                y="54.5"
                textAnchor="middle"
                fill="#FBF8F1"
                fontSize="17"
                fontWeight="700"
                fontFamily="Fraunces, Georgia, serif"
              >
                R
              </text>
            </g>

            {/* Resting Rand Coin (bottom left) */}
            <g className="gb-login-coin-2">
              <circle cx="52" cy="174" r="19" fill="#C79A3B" />
              <circle
                cx="52"
                cy="174"
                r="14.5"
                fill="#D6AC4F"
                stroke="#FBF8F1"
                strokeOpacity="0.65"
                strokeWidth="1.2"
              />
              <text
                x="52"
                y="180.5"
                textAnchor="middle"
                fill="#FBF8F1"
                fontSize="18"
                fontWeight="700"
                fontFamily="Fraunces, Georgia, serif"
              >
                R
              </text>
            </g>

            {/* Bread loaf (left side inside basket) */}
            <g className="gb-login-pop gb-login-pop-1">
              <path
                d="M88 118c-3-28 9-55 34-58 22-3 37 16 34 49l-2 9H88Z"
                fill="#E8B26A"
              />
              <path
                d="M96 92c2-18 12-29 27-31 12-1 22 6 26 17-9-8-20-11-31-8-10 3-17 11-22 22Z"
                fill="#F2C88B"
              />
              <path
                d="M105 74c5-4 11-6 16-2M114 87c5-4 12-5 17-2M121 99c5-3 10-4 14-1"
                stroke="#B8420F"
                strokeOpacity="0.65"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>

            {/* Milk carton (centre-back) */}
            <g className="gb-login-pop gb-login-pop-2">
              <path d="M148 118V64l18-17h18l16 14v57h-52Z" fill="#FFFFFF" />
              <path d="M184 64l16-3v57h-16V64Z" fill="#EFE7DA" />
              <path d="M148 64l18-17 18 17h-36Z" fill="#F8F3EA" />
              <path d="M166 47v-8h18l3 4-21 4Z" fill="#E7DCCB" />
              <path
                d="M166 77c4.5 5 7.5 9 7.5 13a7.5 7.5 0 1 1-15 0c0-4 3-8 7.5-13Z"
                fill="#8B0A2E"
              />
            </g>

            {/* Orange + green leaf (right side inside basket) */}
            <g className="gb-login-pop gb-login-pop-3">
              <circle cx="211" cy="95" r="25" fill="#F39C34" />
              <path
                d="M196 81a18 18 0 0 1 18-7 16 16 0 0 0-18 7Z"
                fill="#F9BD68"
              />
              <path
                d="M212 71c2-8 9-13 17-13-1 8-8 14-17 13Z"
                fill="#4D9B45"
              />
              <path
                d="M212 71c5-4 10-7 15-10"
                stroke="#35732F"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="201" cy="91" r="1.4" fill="#D97E1A" />
              <circle cx="207" cy="98" r="1.4" fill="#D97E1A" />
              <circle cx="198" cy="99" r="1.4" fill="#D97E1A" />
            </g>

            {/* Cream eggs nestled at basket rim */}
            <g className="gb-login-pop gb-login-pop-4">
              <ellipse cx="133" cy="107" rx="14" ry="18" fill="#FFF7EA" />
              <ellipse cx="157" cy="108" rx="13" ry="16" fill="#F6E9D2" />
              <path
                d="M127 98c2-3 5-4 8-2"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>

            {/* Rust basket body (in front of item bases) */}
            <path
              d="M72 126h176l-14 61a10 10 0 0 1-10 8H96a10 10 0 0 1-10-8l-14-61Z"
              fill="#B8420F"
            />
            {/* Flat weave texture bands on basket */}
            <path
              d="M78 149h164l-2.5 11H80.5L78 149ZM84 172h152l-2.2 10H86.2L84 172Z"
              fill="#9C360B"
            />
            <path
              d="M108 134l6 53M138 134l3 53M160 134v53M182 134l-3 53M212 134l-6 53"
              stroke="#D25A22"
              strokeOpacity="0.65"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Rust basket rim & handles */}
            <rect x="61" y="112" width="198" height="16" rx="7" fill="#9A340A" />
            <rect x="61" y="112" width="198" height="10" rx="5" fill="#C74C16" />
            <path
              d="M96 116 82 84M224 116l14-32"
              stroke="#B8420F"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="96" cy="116" r="4" fill="#FBF8F1" />
            <circle cx="224" cy="116" r="4" fill="#FBF8F1" />
          </svg>
        </div>

        <div className="space-y-1.5 text-center max-w-sm">
          <h1 className="font-['Fraunces',Georgia,serif] text-[clamp(1.65rem,6.5vw,2.5rem)] font-semibold leading-[1.08] tracking-tight text-[#B8420F]">
            Shop smarter.{' '}
            <span className="text-[#8B0A2E]">Spend less.</span>
          </h1>
          <p className="mx-auto max-w-[30ch] text-xs sm:text-sm leading-relaxed text-[#6B4A3A]">
            Compare weekly specials across Checkers, Pick n Pay &amp; Shoprite
          </p>
        </div>
      </div>

      {/* Bottom: white Google pill + OR + white email + crimson continue + guest CTA + Terms/Privacy */}
      <div className="mx-auto w-full max-w-sm shrink-0 space-y-2 pb-0.5">
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={googleLoading || emailLoading}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-[#E7DCCB] bg-white px-5 text-sm font-semibold text-[#2A1810] shadow-[0_4px_14px_rgba(107,74,58,0.10)] hover:bg-[#FFFDF9] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#6B4A3A]" aria-hidden="true" />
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
          <span>{googleLoading ? 'Signing in…' : 'Continue with Google'}</span>
        </button>

        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-[#E7DCCB]" />
          <span className="text-[11px] font-semibold tracking-widest text-[#6B4A3A]/75">
            OR
          </span>
          <div className="h-px flex-1 bg-[#E7DCCB]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="flex items-center gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            aria-label="Enter your email"
            autoComplete="email"
            disabled={googleLoading || emailLoading}
            className="min-h-[46px] flex-1 min-w-0 rounded-2xl border border-[#E7DCCB] bg-white px-3.5 text-sm text-[#2A1810] placeholder:text-[#6B4A3A]/65 focus:border-[#B8420F] focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={googleLoading || emailLoading}
            className="min-h-[46px] shrink-0 rounded-2xl bg-[#8B0A2E] px-4 text-sm font-semibold text-[#FBF8F1] hover:bg-[#A6103A] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {emailLoading ? 'Sending…' : 'Continue'}
          </button>
        </form>

        {emailSentTo && (
          <p
            role="status"
            className="text-center text-xs font-medium text-[#9A340A] leading-snug"
          >
            Check {emailSentTo} for your sign-in link.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="text-center text-xs font-medium text-[#8B0A2E] leading-snug"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={onContinueAsGuest}
          disabled={googleLoading || emailLoading}
          className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-[#E7DCCB] bg-transparent px-4 text-xs sm:text-sm font-semibold text-[#6B4A3A] hover:border-[#B8420F]/50 hover:text-[#B8420F] disabled:opacity-50 transition-colors cursor-pointer"
        >
          Continue as guest
        </button>

        <p className="pt-0.5 text-center text-[11px] leading-snug text-[#6B4A3A]">
          By continuing, you agree to our{' '}
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="underline underline-offset-2 text-[#6B4A3A] hover:text-[#8B0A2E] font-medium cursor-pointer"
          >
            Terms
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="underline underline-offset-2 text-[#6B4A3A] hover:text-[#8B0A2E] font-medium cursor-pointer"
          >
            Privacy Policy
          </button>
        </p>
      </div>
    </div>
  );
}
