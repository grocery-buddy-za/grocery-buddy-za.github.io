export const FAMILY_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const FAMILY_CODE_PREFIX = 'FAM-';
export const FAMILY_CODE_NEW_LENGTH = 12;

const NEW_FAMILY_CODE_RE = /^FAM-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/;
const LEGACY_FAMILY_CODE_RE = /^FAM-[A-Z0-9]{4}$/;

/**
 * Generates a cryptographically random share code of the form
 * `FAM-` + 12 characters drawn uniformly from FAMILY_CODE_ALPHABET
 * using rejection sampling to avoid modulo bias.
 */
export function generateFamilyCode(
  fillRandomBytes?: (buffer: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>
): string {
  const getBytes =
    fillRandomBytes ??
    ((buf: Uint8Array<ArrayBuffer>) => {
      if (typeof globalThis.crypto?.getRandomValues !== 'function') {
        throw new Error('Secure random generator is unavailable in this environment.');
      }
      return globalThis.crypto.getRandomValues(buf);
    });

  const alphabetLen = FAMILY_CODE_ALPHABET.length; // 31
  const maxValid = 256 - (256 % alphabetLen); // 248 (exact multiple of 31)
  const chars: string[] = [];
  const buf = new Uint8Array(FAMILY_CODE_NEW_LENGTH * 2);

  while (chars.length < FAMILY_CODE_NEW_LENGTH) {
    getBytes(buf);
    for (let i = 0; i < buf.length && chars.length < FAMILY_CODE_NEW_LENGTH; i++) {
      const byte = buf[i];
      if (byte < maxValid) {
        chars.push(FAMILY_CODE_ALPHABET[byte % alphabetLen]);
      }
    }
  }

  return `${FAMILY_CODE_PREFIX}${chars.join('')}`;
}

export function isNewFamilyCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return NEW_FAMILY_CODE_RE.test(code);
}

export function isLegacyFamilyCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return LEGACY_FAMILY_CODE_RE.test(code);
}

export function isValidFamilyCode(code: string | null | undefined): boolean {
  return isNewFamilyCode(code) || isLegacyFamilyCode(code);
}

/**
 * Normalises user input and returns it only if it strictly matches either the
 * new 12-character FAM- format or a legacy 4-character FAM- code.
 * Never substitutes a default fallback code.
 */
export function sanitizeFamilyCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const cleaned = code.trim().toUpperCase();
  return isValidFamilyCode(cleaned) ? cleaned : null;
}

/**
 * Validates a family list code before a cloud write. Throws a clear error
 * instead of falling back to any default code.
 */
export function resolveFamilyCodeForSave(
  rawCode: string | null | undefined,
  options: {isNew: boolean}
): string {
  const code = sanitizeFamilyCode(rawCode);
  if (!code) {
    throw new Error(
      'Invalid family list code. Please enter a valid FAM- code or generate a new one.'
    );
  }
  if (options.isNew && !isNewFamilyCode(code)) {
    throw new Error(
      'New family lists must use a 12-character FAM- code. Click "Create a new, safer code" to generate one.'
    );
  }
  return code;
}
