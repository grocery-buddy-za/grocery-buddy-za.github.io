import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCspHeader,
  buildFeedbackMailtoUrl,
  checkClientFeedbackRateLimit,
  escapeHtmlText,
  FEEDBACK_MAILTO_SUBJECT,
  FEEDBACK_SUPPORT_EMAIL,
  formatFeedbackEmailBody,
  isFirebaseAuthProxyPath,
  isKnownAppPath,
  isValidOptionalEmail,
  sanitizePublicErrorMessage,
  stripControlChars,
  stripSingleLine,
  validateFeedbackPayload,
} from './security';

test('stripControlChars and stripSingleLine prevent header and CRLF injection', () => {
  assert.equal(
    stripSingleLine('Bug report\r\nBcc: attacker@evil.com\n\tMore'),
    'Bug report Bcc: attacker@evil.com More'
  );
  assert.equal(stripControlChars('Hello\x00\x07\nWorld'), 'Hello\nWorld');
});

test('escapeHtmlText escapes all HTML meta-characters cleanly', () => {
  assert.equal(
    escapeHtmlText(`<img src=x onerror="alert('xss')"> & test`),
    '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; test'
  );
});

test('isValidOptionalEmail allows blank and valid emails, rejects malformed input', () => {
  assert.equal(isValidOptionalEmail(''), true);
  assert.equal(isValidOptionalEmail('shopper@grocerybuddyza.co.za'), true);
  assert.equal(isValidOptionalEmail('not-an-email'), false);
  assert.equal(isValidOptionalEmail('bad\r\n@test.co.za'), false);
});

test('validateFeedbackPayload validates fields, rejects empty, and flags honeypot submissions', () => {
  const empty = validateFeedbackPayload({summary: '   ', details: ''});
  assert.equal(empty.ok, false);

  const badEmail = validateFeedbackPayload({
    summary: 'Milk missing',
    contact: 'invalid-email',
  });
  assert.equal(badEmail.ok, false);

  const bot = validateFeedbackPayload({
    summary: 'Buy cheap watches',
    website: 'https://spam.example',
  });
  assert.equal(bot.ok, true);
  if (bot.ok) {
    assert.equal(bot.honeypotHit, true);
  }

  const valid = validateFeedbackPayload({
    category: 'missing_item',
    page: 'specials',
    summary: 'Shoprite 2L milk missing\r\n',
    details: 'Checked Western Cape flyer\nStill missing.',
    contact: 'user@example.co.za',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.honeypotHit, false);
    assert.equal(valid.category, 'missing_item');
    assert.equal(valid.page, 'specials');
    assert.equal(valid.summary, 'Shoprite 2L milk missing');
    assert.equal(valid.contact, 'user@example.co.za');
  }
});

test('formatFeedbackEmailBody and buildFeedbackMailtoUrl build clean pre-filled mailto links', () => {
  const body = formatFeedbackEmailBody({
    categoryLabel: 'Bug / Broken feature',
    sectionLabel: 'Specials',
    summary: 'Price badge clip',
    details: 'Seen on Samsung A14\r\nTest line',
    contact: 'shopper@example.co.za',
    appVersion: '1.0.0',
    deviceInfo: 'Android | viewport 390x844 | en-ZA | online',
  });

  assert.ok(body.includes('Price badge clip'));
  assert.ok(body.includes('App version: v1.0.0'));
  assert.ok(body.includes('Device & browser: Android | viewport 390x844 | en-ZA | online'));

  const mailtoUrl = buildFeedbackMailtoUrl({
    categoryLabel: 'Bug / Broken feature',
    sectionLabel: 'Specials',
    summary: 'Price badge clip',
    details: 'Seen on Samsung A14',
    appVersion: '1.0.0',
    deviceInfo: 'Android',
  });

  assert.ok(mailtoUrl.startsWith(`mailto:${FEEDBACK_SUPPORT_EMAIL}?subject=`));
  assert.ok(
    mailtoUrl.includes(`subject=${encodeURIComponent(FEEDBACK_MAILTO_SUBJECT)}`)
  );
  assert.ok(mailtoUrl.includes(encodeURIComponent('App version: v1.0.0')));
});

test('checkClientFeedbackRateLimit allows bursts up to limit and blocks excess cleanly', () => {
  const t0 = 1_000_000;
  let stamps: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    const res = checkClientFeedbackRateLimit(stamps, t0 + i * 1000, 5, 60_000);
    assert.equal(res.allowed, true);
    stamps = res.pruned;
  }
  const blocked = checkClientFeedbackRateLimit(stamps, t0 + 10_000, 5, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.waitSeconds >= 49 && blocked.waitSeconds <= 51);

  const recovered = checkClientFeedbackRateLimit(stamps, t0 + 65_000, 5, 60_000);
  assert.equal(recovered.allowed, true);
});

test('buildCspHeader removes unsafe-inline scripts, adds frame-ancestors in production, and allows Open Beauty Facts & authDomain frames', () => {
  const prod = buildCspHeader({isProd: true});
  assert.ok(prod.includes("object-src 'none'"));
  assert.ok(prod.includes("frame-ancestors 'self'"));
  assert.ok(prod.includes('https://world.openbeautyfacts.org'));
  assert.ok(prod.includes('https://www.grocerybuddyza.co.za'));
  assert.ok(prod.includes('https://*.goatcounter.com'));
  assert.ok(!prod.includes("'unsafe-eval'"));
  assert.ok(
    prod.includes("script-src 'self' https://maps.googleapis.com https://apis.google.com;")
  );

  const dev = buildCspHeader({isProd: false});
  assert.ok(dev.includes("'unsafe-inline'"));
  assert.ok(dev.includes('https://world.openbeautyfacts.org'));
  assert.ok(dev.includes('https://*.goatcounter.com'));
  assert.ok(!dev.includes('frame-ancestors'));
});

test('sanitizePublicErrorMessage redacts internal file paths and secrets', () => {
  assert.equal(
    sanitizePublicErrorMessage(new Error('ENOENT: no such file /app/applet/secret.json')),
    'Something went wrong. Please try again.'
  );
  assert.equal(
    sanitizePublicErrorMessage(new Error('TypeError at parseToken (/app/server.ts:44)')),
    'Something went wrong. Please try again.'
  );
  assert.equal(
    sanitizePublicErrorMessage(new Error('Product name is required.')),
    'Product name is required.'
  );
});

test('isKnownAppPath recognizes core and static routes and flags unknown paths', () => {
  assert.equal(isKnownAppPath('/'), true);
  assert.equal(isKnownAppPath('/content'), true);
  assert.equal(isKnownAppPath('/privacy.html'), true);
  assert.equal(isKnownAppPath('/terms.html'), true);
  assert.equal(isKnownAppPath('/unknown-page-404'), false);
});

test('isFirebaseAuthProxyPath matches Firebase auth handler and init assets only', () => {
  assert.equal(isFirebaseAuthProxyPath('/__/auth'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/auth/handler'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/auth/iframe'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/firebase/init.json'), true);
  assert.equal(isFirebaseAuthProxyPath('/'), false);
  assert.equal(isFirebaseAuthProxyPath('/api/health'), false);
  assert.equal(isFirebaseAuthProxyPath('/content'), false);
});
