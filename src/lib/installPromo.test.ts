import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INSTALL_DISMISS_COOLDOWN_MS,
  MAX_INSTALL_DISMISSALS,
  computeNextDismissState,
  detectInstallPlatform,
  isInTwaReferrer,
  isSignInRoute,
  shouldShowInstallCard,
  type InstallPromoInput,
} from './installPromo';

const BASE_NOW = Date.parse('2026-12-20T12:00:00Z');

function baseInput(overrides: Partial<InstallPromoInput> = {}): InstallPromoInput {
  return {
    installed: false,
    inTwa: false,
    dismissedUntil: null,
    dismissCount: 0,
    visitCount: 2,
    meaningfulActions: 0,
    platform: 'android',
    route: 'buddy',
    hasNativePrompt: true,
    hasPlayStoreUrl: false,
    now: BASE_NOW,
    ...overrides,
  };
}

test('shouldShowInstallCard returns true for eligible installable visit', () => {
  assert.equal(shouldShowInstallCard(baseInput()), true);
  assert.equal(
    shouldShowInstallCard(baseInput({visitCount: 1, meaningfulActions: 1})),
    true
  );
});

test('shouldShowInstallCard hides when installed, in TWA, or on sign-in route', () => {
  assert.equal(shouldShowInstallCard(baseInput({installed: true})), false);
  assert.equal(shouldShowInstallCard(baseInput({inTwa: true})), false);
  assert.equal(shouldShowInstallCard(baseInput({route: 'signin'})), false);
  assert.equal(shouldShowInstallCard(baseInput({route: '/signin'})), false);
  assert.equal(shouldShowInstallCard(baseInput({route: '/?view=signin'})), false);

  assert.equal(isInTwaReferrer('android-app://za.co.grocerybuddy.twa'), true);
  assert.equal(isInTwaReferrer('ANDROID-APP://com.example.app/'), true);
  assert.equal(isInTwaReferrer('https://www.google.com/'), false);
  assert.equal(isInTwaReferrer(''), false);

  assert.equal(isSignInRoute('signin'), true);
  assert.equal(isSignInRoute('/signin/'), true);
  assert.equal(isSignInRoute('buddy'), false);
});

test('shouldShowInstallCard enforces visitCount >= 2 OR meaningfulActions >= 1', () => {
  assert.equal(
    shouldShowInstallCard(baseInput({visitCount: 0, meaningfulActions: 0})),
    false
  );
  assert.equal(
    shouldShowInstallCard(baseInput({visitCount: 1, meaningfulActions: 0})),
    false
  );
  assert.equal(
    shouldShowInstallCard(baseInput({visitCount: 2, meaningfulActions: 0})),
    true
  );
  assert.equal(
    shouldShowInstallCard(baseInput({visitCount: 0, meaningfulActions: 1})),
    true
  );
});

test('shouldShowInstallCard enforces 14-day dismissal cooldown and 3-dismissal cap', () => {
  // Active cooldown blocks display
  const firstDismiss = computeNextDismissState(0, BASE_NOW);
  assert.equal(firstDismiss.dismissCount, 1);
  assert.equal(firstDismiss.dismissedUntil, BASE_NOW + INSTALL_DISMISS_COOLDOWN_MS);
  assert.equal(
    shouldShowInstallCard(
      baseInput({
        dismissedUntil: firstDismiss.dismissedUntil,
        dismissCount: firstDismiss.dismissCount,
        now: BASE_NOW + INSTALL_DISMISS_COOLDOWN_MS - 1,
      })
    ),
    false
  );

  // After 14 days elapse, card can show again while dismissCount < 3
  assert.equal(
    shouldShowInstallCard(
      baseInput({
        dismissedUntil: firstDismiss.dismissedUntil,
        dismissCount: firstDismiss.dismissCount,
        now: BASE_NOW + INSTALL_DISMISS_COOLDOWN_MS,
      })
    ),
    true
  );

  // Second dismissal still allows showing after cooldown
  const secondDismiss = computeNextDismissState(firstDismiss.dismissCount, BASE_NOW);
  assert.equal(secondDismiss.dismissCount, 2);
  assert.equal(
    shouldShowInstallCard(
      baseInput({
        dismissedUntil: secondDismiss.dismissedUntil,
        dismissCount: secondDismiss.dismissCount,
        now: BASE_NOW + INSTALL_DISMISS_COOLDOWN_MS + 1000,
      })
    ),
    true
  );

  // Third dismissal permanently caps the card even after cooldown expires
  const thirdDismiss = computeNextDismissState(secondDismiss.dismissCount, BASE_NOW);
  assert.equal(thirdDismiss.dismissCount, MAX_INSTALL_DISMISSALS);
  assert.equal(
    shouldShowInstallCard(
      baseInput({
        dismissedUntil: null,
        dismissCount: thirdDismiss.dismissCount,
        now: BASE_NOW + INSTALL_DISMISS_COOLDOWN_MS * 10,
      })
    ),
    false
  );
});

test('shouldShowInstallCard respects platform installability rules', () => {
  // iOS and macOS Safari are always installable via instructions
  assert.equal(
    shouldShowInstallCard(baseInput({platform: 'ios', hasNativePrompt: false})),
    true
  );
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'macos-safari', hasNativePrompt: false})
    ),
    true
  );

  // Desktop Chromium requires native beforeinstallprompt
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'desktop-chromium', hasNativePrompt: true})
    ),
    true
  );
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'desktop-chromium', hasNativePrompt: false})
    ),
    false
  );

  // Android needs either native prompt or PLAY_STORE_URL
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'android', hasNativePrompt: false, hasPlayStoreUrl: false})
    ),
    false
  );
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'android', hasNativePrompt: false, hasPlayStoreUrl: true})
    ),
    true
  );

  // Unsupported browsers (e.g. Firefox desktop) never show
  assert.equal(
    shouldShowInstallCard(
      baseInput({platform: 'unsupported', hasNativePrompt: false})
    ),
    false
  );
});

test('detectInstallPlatform distinguishes Android, iOS, iPadOS, macOS Safari, desktop Chromium, and Firefox', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
    ),
    'android'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    ),
    'ios'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      'MacIntel',
      5
    ),
    'ios'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      'MacIntel',
      0
    ),
    'macos-safari'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    ),
    'desktop-chromium'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'
    ),
    'unsupported'
  );
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
      'MacIntel',
      0
    ),
    'unsupported'
  );
});
