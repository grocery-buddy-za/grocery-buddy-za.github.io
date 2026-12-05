/**
 * Bump this version string whenever you update the welcome message
 * and want returning users to see the pop-up once more.
 */
export const WELCOME_MESSAGE_VERSION = '2026-12-05-v2';
export const WELCOME_STORAGE_KEY = 'gb_za_welcome_version';

export function hasSeenCurrentWelcome(): boolean {
  try {
    return (
      window.localStorage.getItem(WELCOME_STORAGE_KEY) ===
      WELCOME_MESSAGE_VERSION
    );
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  try {
    window.localStorage.setItem(WELCOME_STORAGE_KEY, WELCOME_MESSAGE_VERSION);
  } catch {
    // ignore storage errors in private browsing or restricted contexts
  }
}
