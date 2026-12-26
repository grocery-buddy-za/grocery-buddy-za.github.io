import {useChristmasHat} from '../hooks/useChristmasHat';

export type ChristmasHatVariant = 'header' | 'modal' | 'badge';

const HAT_POSITION_CLASSES: Record<ChristmasHatVariant, string> = {
  // Perched on the top-left corner of the 32x32 header logo (stays inside header bounds)
  header: '-top-[8px] -left-[7px] h-[18px] w-[24px] -rotate-[22deg]',
  // Perched on the top-left corner of the 36x36 WelcomeModal logo
  modal: '-top-[9px] -left-[8px] h-[20px] w-[27px] -rotate-[22deg]',
  // Perched on the top-left corner of the 24x24 Sign-In GB badge
  badge: '-top-[7px] -left-[6px] h-[14px] w-[19px] -rotate-[22deg]',
};

export function ChristmasHatSvg({className}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      data-testid="christmas-hat"
      className={className}
    >
      <path
        d="M12 31C14 14 28 5 45 8C51 9 56 14 55 21C50 18 46 18 42 22C39 25 39 28 39 31Z"
        fill="var(--gb-hat-red)"
        stroke="var(--gb-hat-red-dark)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M18 25C20 16 29 10 42 12C35 13 26 18 23 26Z"
        fill="var(--gb-hat-red-highlight)"
        opacity="0.7"
      />
      <circle
        cx="54"
        cy="24"
        r="6"
        fill="var(--gb-hat-trim)"
        stroke="var(--gb-hat-trim-stroke)"
        strokeWidth="2.2"
      />
      <rect
        x="6"
        y="29"
        width="38"
        height="12"
        rx="6"
        fill="var(--gb-hat-trim)"
        stroke="var(--gb-hat-trim-stroke)"
        strokeWidth="2.2"
      />
    </svg>
  );
}

/**
 * Renders the decorative Christmas hat overlay only before
 * 1 January 2027 00:00 SAST. Positioned absolutely so the logo box size
 * never shifts when the hat appears or disappears.
 */
export function LogoChristmasHat({variant}: {variant: ChristmasHatVariant}) {
  const showHat = useChristmasHat();
  if (!showHat) return null;
  return (
    <ChristmasHatSvg
      className={`pointer-events-none select-none absolute z-10 overflow-visible drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.28)] ${HAT_POSITION_CLASSES[variant]}`}
    />
  );
}
