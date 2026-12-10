import {createHash, createHmac, timingSafeEqual} from 'crypto';

export interface SignedAiToken {
  token: string;
  expiresAt: number;
}

export function hashAiClientKey(clientKey: string): string {
  return createHash('sha256')
    .update(String(clientKey || 'unknown'))
    .digest('hex')
    .slice(0, 16);
}

export function createSignedAiToken(
  secret: string,
  clientKey: string,
  ttlMs = 15 * 60_000,
  now = Date.now()
): SignedAiToken {
  const expiresAt = now + Math.max(10_000, ttlMs);
  const keyHash = hashAiClientKey(clientKey);
  const payload = Buffer.from(`${keyHash}:${expiresAt}`, 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt,
  };
}

export function verifySignedAiToken(
  secret: string,
  token: string,
  expectedClientKey: string,
  now = Date.now()
): boolean {
  if (!secret || !token || typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  if (!timingSafeEqual(sigBuf, expectedBuf)) return false;

  let decoded = '';
  try {
    decoded = Buffer.from(payload, 'base64url').toString('utf8');
  } catch {
    return false;
  }
  const sepIdx = decoded.lastIndexOf(':');
  if (sepIdx <= 0) return false;
  const keyHash = decoded.slice(0, sepIdx);
  const expiresAt = Number(decoded.slice(sepIdx + 1));
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  return keyHash === hashAiClientKey(expectedClientKey);
}
