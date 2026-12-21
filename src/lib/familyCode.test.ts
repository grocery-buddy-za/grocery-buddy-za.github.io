import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FAMILY_CODE_ALPHABET,
  FAMILY_CODE_NEW_LENGTH,
  generateFamilyCode,
  isLegacyFamilyCode,
  isNewFamilyCode,
  isValidFamilyCode,
  resolveFamilyCodeForSave,
  sanitizeFamilyCode,
} from './familyCode';

test('generateFamilyCode produces FAM- + 12 alphabet chars and stays unique across 10,000 samples', () => {
  const allowed = new Set(FAMILY_CODE_ALPHABET);
  const seen = new Set<string>();
  const samples = 10_000;

  for (let i = 0; i < samples; i++) {
    const code = generateFamilyCode();
    assert.equal(code.length, 4 + FAMILY_CODE_NEW_LENGTH);
    assert.ok(code.startsWith('FAM-'), `Expected FAM- prefix, got ${code}`);
    const body = code.slice(4);
    for (const ch of body) {
      assert.ok(allowed.has(ch), `Unexpected char "${ch}" in ${code}`);
    }
    assert.equal(isNewFamilyCode(code), true);
    assert.equal(isValidFamilyCode(code), true);
    assert.equal(isLegacyFamilyCode(code), false);
    seen.add(code);
  }

  assert.equal(seen.size, samples, 'Expected all 10,000 generated codes to be unique');
});

test('generateFamilyCode uses rejection sampling to skip biased bytes >= 248', () => {
  const fakeBytes = new Uint8Array([
    248, 249, 250, 251, 252, 253, 254, 255,
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    12, 13, 14, 15,
  ]);
  const code = generateFamilyCode((buf) => {
    buf.set(fakeBytes.subarray(0, buf.length));
    return buf;
  });
  assert.equal(code, `FAM-${FAMILY_CODE_ALPHABET.slice(0, 12)}`);
});

test('validation accepts new 12-char and legacy 4-char codes, rejects invalid inputs', () => {
  const newCode = 'FAM-ABCDEFGHJKMN';
  assert.equal(isNewFamilyCode(newCode), true);
  assert.equal(isLegacyFamilyCode(newCode), false);
  assert.equal(isValidFamilyCode(newCode), true);
  assert.equal(sanitizeFamilyCode(`  ${newCode.toLowerCase()}  `), newCode);

  const legacyCodes = ['FAM-4A9C', 'FAM-HOME', 'FAM-01IO'];
  for (const code of legacyCodes) {
    assert.equal(isNewFamilyCode(code), false, `${code} must not match new format`);
    assert.equal(isLegacyFamilyCode(code), true, `${code} should match legacy format`);
    assert.equal(isValidFamilyCode(code), true, `${code} should remain valid for existing lists`);
    assert.equal(sanitizeFamilyCode(code), code);
  }

  const invalidCodes = [
    '',
    '   ',
    null,
    undefined,
    'FAM-',
    'FAM-123',
    'FAM-12345',
    'FAM-ABCDEFGHIJKL', // contains I and L (disallowed in new alphabet)
    'FAM-ABCDEFGHJKM0', // contains 0
    'FAM-ABCDEFGHJKM1', // contains 1
    'FAM-ABCDEFGHJKMO', // contains O
    'FAM-ABCD-EFGH-JKMN', // inner hyphens
    'FAM-ABCDEFGHJKMNP', // 13 chars
    'HOME-1234', // wrong prefix
    'FAM-1234/../x', // path traversal
  ];

  for (const bad of invalidCodes) {
    assert.equal(isNewFamilyCode(bad), false, `Expected isNewFamilyCode(${String(bad)}) === false`);
    assert.equal(isLegacyFamilyCode(bad), false, `Expected isLegacyFamilyCode(${String(bad)}) === false`);
    assert.equal(isValidFamilyCode(bad), false, `Expected isValidFamilyCode(${String(bad)}) === false`);
    assert.equal(sanitizeFamilyCode(bad), null, `Expected sanitizeFamilyCode(${String(bad)}) === null`);
  }
});

test('no default FAM-HOME fallback on invalid or legacy-create codes', () => {
  assert.equal(sanitizeFamilyCode(''), null);
  assert.equal(sanitizeFamilyCode('bad'), null);
  assert.notEqual(sanitizeFamilyCode('invalid'), 'FAM-HOME');

  assert.throws(() => resolveFamilyCodeForSave('', {isNew: false}), /Invalid family list code/);
  assert.throws(() => resolveFamilyCodeForSave('bad!', {isNew: true}), /Invalid family list code/);
  assert.throws(() => resolveFamilyCodeForSave(null, {isNew: true}), /Invalid family list code/);
  assert.throws(
    () => resolveFamilyCodeForSave('FAM-4A9C', {isNew: true}),
    /12-character FAM- code/
  );
  assert.equal(resolveFamilyCodeForSave('FAM-4A9C', {isNew: false}), 'FAM-4A9C');
  assert.equal(resolveFamilyCodeForSave('FAM-ABCDEFGHJKMN', {isNew: true}), 'FAM-ABCDEFGHJKMN');
});
