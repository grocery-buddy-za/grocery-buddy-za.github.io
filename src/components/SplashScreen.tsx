interface SplashScreenProps {
  fading: boolean;
}

export function SplashScreen({fading}: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Grocery Buddy ZA"
      className={`gb-splash-overlay${fading ? ' gb-splash-overlay--fading' : ''}`}
    >
      <div className="gb-splash-circle">
        <svg
          viewBox="0 0 100 100"
          width="120"
          height="120"
          className="gb-splash-bag"
          aria-hidden="true"
        >
          <path
            className="gb-splash-handle"
            pathLength={1}
            d="M38 42V33a12 12 0 0 1 24 0v9"
            fill="none"
            stroke="#fff"
            strokeWidth={6}
          />
          <rect x="22" y="40" width="56" height="42" rx="10" fill="#fff" />
          <path
            className="gb-splash-smile"
            pathLength={1}
            d="M40 62q10 9 20 0"
            fill="none"
            stroke="#FF8458"
            strokeWidth={5}
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="gb-splash-title">Grocery Buddy ZA</span>
    </div>
  );
}
