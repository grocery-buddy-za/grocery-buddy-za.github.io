import assert from 'node:assert/strict';
import test from 'node:test';
import {createSignedAiToken, verifySignedAiToken} from './aiToken';

const SECRET = 'test-secret-for-unit-tests';

test('verifySignedAiToken accepts valid freshly signed token for matching client', () => {
  const now = 1_700_000_000_000;
  const {token, expiresAt} = createSignedAiToken(
    SECRET,
    '127.0.0.1|https://www.grocerybuddyza.co.za',
    10 * 60_000,
    now
  );
  assert.equal(expiresAt, now + 10 * 60_000);
  assert.equal(
    verifySignedAiToken(
      SECRET,
      token,
      '127.0.0.1|https://www.grocerybuddyza.co.za',
      now + 5_000
    ),
    true
  );
});

test('verifySignedAiToken rejects mismatched client key, wrong secret, tampered payload, and expiry', () => {
  const now = 1_700_000_000_000;
  const {token} = createSignedAiToken(
    SECRET,
    '127.0.0.1|https://www.grocerybuddyza.co.za',
    60_000,
    now
  );

  assert.equal(
    verifySignedAiToken(
      SECRET,
      token,
      '10.0.0.2|https://www.grocerybuddyza.co.za',
      now + 1000
    ),
    false
  );
  assert.equal(
    verifySignedAiToken(
      'wrong-secret',
      token,
      '127.0.0.1|https://www.grocerybuddyza.co.za',
      now + 1000
    ),
    false
  );
  assert.equal(
    verifySignedAiToken(
      SECRET,
      token,
      '127.0.0.1|https://www.grocerybuddyza.co.za',
      now + 60_001
    ),
    false
  );
  assert.equal(
    verifySignedAiToken(
      SECRET,
      `${token}tamper`,
      '127.0.0.1|https://www.grocerybuddyza.co.za',
      now + 1000
    ),
    false
  );
});
