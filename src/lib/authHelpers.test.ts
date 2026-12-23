import assert from 'node:assert/strict';
import test from 'node:test';
import {
  doesCspBlockFirebaseAuthHandler,
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  getFallbackFirebaseAuthDomain,
  isFirebaseAuthHandlerHtml,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
  isSameOriginAuthHandlerUsable,
  parseValidOpenParam,
  resolveInitialAppView,
  shouldProbeSameOriginAuthDomain,
  stripOpenParamFromUrl,
} from './authHelpers';

test('shouldProbeSameOriginAuthDomain only allows custom production domains over https', () => {
  assert.equal(shouldProbeSameOriginAuthDomain('www.grocerybuddyza.co.za', 'https:'), true);
  assert.equal(shouldProbeSameOriginAuthDomain('grocerybuddyza.co.za', 'https:'), true);
  assert.equal(shouldProbeSameOriginAuthDomain('www.grocerybuddyza.co.za', 'http:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('localhost', 'http:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('ais-dev-abc.run.app', 'https:'), false);
  assert.equal(shouldProbeSameOriginAuthDomain('user.github.io', 'https:'), false);
});

test('isFirebaseAuthHandlerHtml and CSP guard detect broken /__/auth/handler CSP responses', () => {
  const realHandlerHtml =
    '<!DOCTYPE html><html><head><script src="handler.js"></script><script type="text/javascript" nonce="firebase-auth-helper">fireauth.oauthhelper.widget.initialize();</script></head></html>';

  assert.equal(isFirebaseAuthHandlerHtml(realHandlerHtml), true);
  assert.equal(
    isFirebaseAuthHandlerHtml('<!doctype html><html><body><div id="root"></div></body></html>'),
    false
  );
  assert.equal(isFirebaseAuthHandlerHtml(''), false);

  // Strict CSP without nonce/unsafe-inline blocks Firebase's inline init script (blank white popup bug)
  const blockingCsp =
    "default-src 'self'; script-src 'self' https://maps.googleapis.com https://apis.google.com; object-src 'none'";
  assert.equal(doesCspBlockFirebaseAuthHandler(blockingCsp), true);
  assert.equal(isSameOriginAuthHandlerUsable(realHandlerHtml, blockingCsp), false);

  // CSP allowing the Firebase nonce or omitted CSP keeps same-origin handler usable
  assert.equal(
    doesCspBlockFirebaseAuthHandler("script-src 'self' 'nonce-firebase-auth-helper'"),
    false
  );
  assert.equal(isSameOriginAuthHandlerUsable(realHandlerHtml, null), true);
  assert.equal(
    getFallbackFirebaseAuthDomain('gen-lang-client-0582290167', 'www.grocerybuddyza.co.za'),
    'gen-lang-client-0582290167.firebaseapp.com'
  );
});

test('popup error classification helpers match expected Firebase Auth codes', () => {
  assert.equal(extractFirebaseErrorCode({code: 'auth/popup-blocked'}), 'auth/popup-blocked');
  assert.equal(extractFirebaseErrorCode(new Error('plain')), '');

  assert.equal(isPopupCancelledCode('auth/popup-closed-by-user'), true);
  assert.equal(isPopupCancelledCode('auth/cancelled-popup-request'), true);
  assert.equal(isPopupCancelledCode('auth/popup-blocked'), false);

  assert.equal(isPopupFallbackToRedirectCode('auth/popup-blocked'), true);
  assert.equal(
    isPopupFallbackToRedirectCode('auth/operation-not-supported-in-this-environment'),
    true
  );
  assert.equal(isPopupFallbackToRedirectCode('auth/web-storage-unsupported'), true);
  assert.equal(isPopupFallbackToRedirectCode('auth/popup-closed-by-user'), false);
});

test('formatGoogleSignInError gives actionable guidance for iframe vs top-level', () => {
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

  const unauth = formatGoogleSignInError(
    {code: 'auth/unauthorized-domain'},
    {hostname: 'localhost', isEmbeddedIframe: false}
  );
  assert.match(unauth, /localhost/);
});

test('resolveInitialAppView lands shoppers straight in the app while honoring explicit ?view=signin and deep links', () => {
  // Fresh signed-out boot opens main app directly instead of blocking behind sign-in
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: 'buddy',
    }),
    'buddy'
  );
  assert.equal(
    resolveInitialAppView({
      search: '',
      hash: '',
      isSignedIn: false,
      hasDismissedSignIn: false,
      savedView: null,
    }),
    'buddy'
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

test('shouldBootstrapFirebaseOnBoot defers heavy Firebase SDK for plain guest visitors', async () => {
  const {shouldBootstrapFirebaseOnBoot} = await import('./authHelpers');
  // Pure guest opening main app should NOT pay eager Firebase boot cost
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: false,
      search: '',
      hash: '',
      view: 'buddy',
    }),
    false
  );
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: false,
      search: '?view=specials',
      hash: '',
      view: 'specials',
    }),
    false
  );

  // Returning signed-in user or explicit sign-in / family / tech routes must bootstrap
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: true,
      search: '',
      hash: '',
      view: 'buddy',
    }),
    true
  );
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: false,
      search: '?view=signin',
      hash: '',
      view: 'signin',
    }),
    true
  );
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: false,
      search: '?family=FAM-HOME',
      hash: '',
      view: 'buddy',
    }),
    true
  );
  assert.equal(
    shouldBootstrapFirebaseOnBoot({
      hasStoredUser: false,
      search: '',
      hash: '',
      view: 'tech',
    }),
    true
  );
});

test('shouldPrefetchSecondaryViews and shouldBackgroundLoadHeavyAssets respect offline, Save-Data, and slow connections', async () => {
  const {shouldBackgroundLoadHeavyAssets, shouldPrefetchSecondaryViews} =
    await import('./authHelpers');
  assert.equal(shouldPrefetchSecondaryViews({online: true, saveData: false}), true);
  assert.equal(shouldPrefetchSecondaryViews({online: true, saveData: false, effectiveType: '4g', downlink: 10}), true);
  assert.equal(shouldPrefetchSecondaryViews({online: false, saveData: false}), false);
  assert.equal(shouldPrefetchSecondaryViews({online: true, saveData: true}), false);
  assert.equal(shouldBackgroundLoadHeavyAssets({online: true, saveData: false, effectiveType: 'slow-2g'}), false);
  assert.equal(shouldBackgroundLoadHeavyAssets({online: true, saveData: false, effectiveType: '2g'}), false);
  assert.equal(shouldBackgroundLoadHeavyAssets({online: true, saveData: false, effectiveType: '3g'}), false);
  assert.equal(shouldBackgroundLoadHeavyAssets({online: true, saveData: false, effectiveType: '4g', downlink: 0.8}), false);
  assert.equal(shouldBackgroundLoadHeavyAssets({online: true, saveData: false, effectiveType: '4g', downlink: 5}), true);
});

test('detectInAppBrowser identifies Facebook, Instagram, TikTok, WhatsApp, and Android WebView', async () => {
  const {detectInAppBrowser} = await import('./authHelpers');
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 [FBAN/FB4A;FBAV/440.0]'),
    {isInApp: true, appName: 'Facebook'}
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone) Instagram 310.0.0'),
    {isInApp: true, appName: 'Instagram'}
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 13) BytedanceWebview/d8a21c6'),
    {isInApp: true, appName: 'TikTok'}
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36'),
    {isInApp: true, appName: 'in-app browser'}
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/126.0.0.0 Mobile Safari/537.36'),
    {isInApp: false, appName: null}
  );
});

test('isMissingInitialStateError matches Firebase missing initial state messages and codes', async () => {
  const {isMissingInitialStateError} = await import('./authHelpers');
  assert.equal(
    isMissingInitialStateError(
      new Error('Unable to process request due to missing initial state. This may happen if browser sessionStorage is inaccessible.')
    ),
    true
  );
  assert.equal(
    isMissingInitialStateError({code: 'auth/web-storage-unsupported'}),
    true
  );
  assert.equal(
    isMissingInitialStateError({code: 'auth/network-request-failed'}),
    false
  );
});

test('getOpenInChromeHref builds Android Chrome intent URL on Android and preserves URL elsewhere', async () => {
  const {getOpenInChromeHref} = await import('./authHelpers');
  assert.equal(
    getOpenInChromeHref(
      'https://www.grocerybuddyza.co.za/?view=signin',
      'Mozilla/5.0 (Linux; Android 14) Mobile Safari/537.36'
    ),
    'intent://www.grocerybuddyza.co.za/?view=signin#Intent;scheme=https;package=com.android.chrome;end'
  );
  assert.equal(
    getOpenInChromeHref(
      'https://www.grocerybuddyza.co.za/?view=signin',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
    ),
    'https://www.grocerybuddyza.co.za/?view=signin'
  );
});

test('isAuthStorageBlocked handles blocked storage safely without throwing', async () => {
  const {isAuthStorageBlocked} = await import('./authHelpers');
  assert.equal(isAuthStorageBlocked(), false);

  const origWindow = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    get localStorage() {
      throw new Error('SecurityError');
    },
    get sessionStorage() {
      throw new Error('SecurityError');
    },
  };
  assert.equal(isAuthStorageBlocked(), true);
  (globalThis as {window?: unknown}).window = origWindow;
});

test('parseValidOpenParam accepts only budget and ask and ignores unknown values', () => {
  assert.equal(parseValidOpenParam('budget'), 'budget');
  assert.equal(parseValidOpenParam('ask'), 'ask');
  assert.equal(parseValidOpenParam(''), null);
  assert.equal(parseValidOpenParam(null), null);
  assert.equal(parseValidOpenParam('pantry'), null);
  assert.equal(parseValidOpenParam('BUDGET'), null);
  assert.equal(parseValidOpenParam('settings'), null);
});

test('stripOpenParamFromUrl removes only open while preserving view, list, family, and hash', () => {
  assert.equal(
    stripOpenParamFromUrl({pathname: '/', search: '?open=ask', hash: ''}),
    '/'
  );
  assert.equal(
    stripOpenParamFromUrl({pathname: '/', search: '?view=buddy&open=budget', hash: ''}),
    '/?view=buddy'
  );
  assert.equal(
    stripOpenParamFromUrl({
      pathname: '/',
      search: '?view=specials&open=ask&list=abc123&family=FAM-1',
      hash: '#top',
    }),
    '/?view=specials&list=abc123&family=FAM-1#top'
  );
  assert.equal(
    stripOpenParamFromUrl({pathname: '/', search: '?view=pantry', hash: '#meals'}),
    '/?view=pantry#meals'
  );
});





