import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAttemptFirestoreConnectionCheck,
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  formatLoginSavingsHighlight,
  isFirebaseAuthHandlerHtml,
  isPopupCancelledCode,
  isPopupEnvironmentErrorCode,
  isTransientFirestoreOfflineError,
  resolveInitialAppView,
  shouldProbeSameOriginAuthDomain,
} from './authHelpers';

test('shouldProbeSameOriginAuthDomain only allows custom production domains over https', () => {
  assert.equal(shouldProbeSameOriginAuthDomain('www.grocerybuddyza.co.za', 'https:'), true);
  assert.equal(shouldProbeSameOriginAuthDomain('grocerybuddyza.co.za', 'https:'), true);
  assert.equal(shouldProbeSameOriginAuthDomain('www.grocerybuddyza.co.za', 'http:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('localhost', 'http:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('ais-dev-abc.run.app', 'https:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('user.github.io', 'https:'), false);
});

test('isFirebaseAuthHandlerHtml distinguishes real Firebase handler from SPA HTML/404', () => {
  assert.equal(
    isFirebaseAuthHandlerHtml(
      '<!DOCTYPE html><html><head><script src="handler.js"></script><script>fireauth.oauthhelper.widget.initialize();</script></head></html>'
    ),
    true
  );
  assert.equal(
    isFirebaseAuthHandlerHtml('<!doctype html><html><body><div id="root"></div></body></html>'),
    false
  );
  assert.equal(isFirebaseAuthHandlerHtml(''), false);
});

test('popup error classification helpers match expected Firebase Auth codes', () => {
  assert.equal(extractFirebaseErrorCode({code: 'auth/popup-blocked'}), 'auth/popup-blocked');
  assert.equal(extractFirebaseErrorCode(new Error('plain')), '');

  assert.equal(isPopupCancelledCode('auth/popup-closed-by-user'), true);
  assert.equal(isPopupCancelledCode('auth/cancelled-popup-request'), true);
  assert.equal(isPopupCancelledCode('auth/popup-blocked'), false);

  assert.equal(isPopupEnvironmentErrorCode('auth/popup-blocked'), true);
  assert.equal(
    isPopupEnvironmentErrorCode('auth/operation-not-supported-in-this-environment'),
    true
  );
  assert.equal(isPopupEnvironmentErrorCode('auth/web-storage-unsupported'), true);
  assert.equal(isPopupEnvironmentErrorCode('auth/popup-closed-by-user'), false);
});

test('formatGoogleSignInError gives actionable guidance without redirect fallback', () => {
  const iframeMsg = formatGoogleSignInError(
    {code: 'auth/popup-closed-by-user'},
    {hostname: 'ais-dev.run.app', isEmbeddedIframe: true}
  );
  assert.match(iframeMsg, /new tab/i);

  const topClosedMsg = formatGoogleSignInError(
    {code: 'auth/popup-closed-by-user'},
    {hostname: 'www.grocerybuddyza.co.za', isEmbeddedIframe: false}
  );
  assert.match(topClosedMsg, /try again/i);

  const topBlockedMsg = formatGoogleSignInError(
    {code: 'auth/popup-blocked'},
    {hostname: 'www.grocerybuddyza.co.za', isEmbeddedIframe: false}
  );
  assert.match(topBlockedMsg, /try again/i);

  const unsupportedMsg = formatGoogleSignInError(
    {code: 'auth/operation-not-supported-in-this-environment'},
    {hostname: 'www.grocerybuddyza.co.za', isEmbeddedIframe: false}
  );
  assert.doesNotMatch(unsupportedMsg, /redirect/i);
  assert.match(unsupportedMsg, /Chrome|Safari/i);

  const unauth = formatGoogleSignInError(
    {code: 'auth/unauthorized-domain'},
    {hostname: 'localhost', isEmbeddedIframe: false}
  );
  assert.match(unauth, /localhost/);
});

test('resolveInitialAppView activates flyer signin screen on signed-out preview boot while honoring bypasses and deep links', () => {
  // Fresh signed-out preview boot opens signin even if savedView was buddy before deploy
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: 'buddy',
    }),
    'signin'
  );

  // Guest who already tapped "Continue without signing in" returns to saved main view
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: true,
      savedView: 'specials',
    }),
    'specials'
  );

  // Signed-in users go straight to saved view
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '',
      isSignedIn: true,
      hasDismissedSignIn: false,
      savedView: 'pantry',
    }),
    'pantry'
  );

  // ?autostart=1 and shared list / legal deep links bypass signin
  assert.equal(
    resolveInitialAppView({
      search: '?autostart=1',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: null,
    }),
    'buddy'
  );
  assert.equal(
    resolveInitialAppView({
      search: '?list=abc',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: null,
    }),
    'buddy'
  );
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '#privacy',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: null,
    }),
    'buddy'
  );

  // Explicit ?view=signin always opens signin even when signed in
  assert.equal(
    resolveInitialAppView({
      search: '?view=signin',
      hash: '',
      isSignedIn: true,
      hasDismissedSignIn: true,
      savedView: 'buddy',
    }),
    'signin'
  );
});

test('formatLoginSavingsHighlight extracts floored Rand saving for multi-store deals and falls back cleanly', () => {
  const coffee = formatLoginSavingsHighlight('multi_store', 38.96);
  assert.equal(coffee.amountLabel, 'R38');
  assert.equal(coffee.prefix, 'Save up to ');
  assert.match(coffee.suffix, /single item/i);

  const tied = formatLoginSavingsHighlight('multi_store', 0);
  assert.equal(tied.amountLabel, null);
  assert.match(tied.prefix, /Compare real store prices/i);

  const single = formatLoginSavingsHighlight('single_store', 12);
  assert.equal(single.amountLabel, null);

  const empty = formatLoginSavingsHighlight('empty', null);
  assert.equal(empty.amountLabel, null);
});

test('canAttemptFirestoreConnectionCheck skips offline and hidden tabs', () => {
  assert.equal(
    canAttemptFirestoreConnectionCheck({onLine: true, visibilityState: 'visible'}),
    true
  );
  assert.equal(
    canAttemptFirestoreConnectionCheck({onLine: false, visibilityState: 'visible'}),
    false
  );
  assert.equal(
    canAttemptFirestoreConnectionCheck({onLine: true, visibilityState: 'hidden'}),
    false
  );
  assert.equal(canAttemptFirestoreConnectionCheck({}), true);
});

test('isTransientFirestoreOfflineError identifies offline and timeout backend errors', () => {
  assert.equal(
    isTransientFirestoreOfflineError(
      new Error('Failed to get document because the client is offline.')
    ),
    true
  );
  assert.equal(
    isTransientFirestoreOfflineError(
      new Error('Could not reach Cloud Firestore backend. Backend didn\'t respond within 10 seconds.')
    ),
    true
  );
  assert.equal(isTransientFirestoreOfflineError({code: 'unavailable'}), true);
  assert.equal(isTransientFirestoreOfflineError({code: 'permission-denied'}), false);
});

