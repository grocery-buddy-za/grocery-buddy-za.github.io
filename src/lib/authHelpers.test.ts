import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractFirebaseErrorCode,
  formatGoogleSignInError,
  isFirebaseAuthHandlerHtml,
  isPopupCancelledCode,
  isPopupFallbackToRedirectCode,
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

  const topMsg = formatGoogleSignInError(
    {code: 'auth/popup-closed-by-user'},
    {hostname: 'www.grocerybuddyza.co.za', isEmbeddedIframe: false}
  );
  assert.match(topMsg, /redirect sign-in/i);

  const unauth = formatGoogleSignInError(
    {code: 'auth/unauthorized-domain'},
    {hostname: 'localhost', isEmbeddedIframe: false}
  );
  assert.match(unauth, /localhost/);
});
