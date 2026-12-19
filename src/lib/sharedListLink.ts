export interface SharedSimpleListItem {
  name: string;
  qty: number;
}

export const MAX_SHARED_LIST_URL_CHARS = 1500;
export const MAX_SHARED_LIST_ITEMS = 80;
export const MAX_ITEM_NAME_CHARS = 80;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string): Uint8Array | null {
  try {
    const clean = token.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!clean || !/^[A-Za-z0-9+/=]+$/.test(clean)) return null;
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(padded, 'base64'));
  } catch {
    return null;
  }
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new CompressionStream('deflate-raw');
    const readerPromise = new Response(stream.readable).arrayBuffer();
    const writer = stream.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await readerPromise;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new DecompressionStream('deflate-raw');
    const readerPromise = new Response(stream.readable).arrayBuffer();
    const writer = stream.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buf = await readerPromise;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export function sanitizeSharedSimpleItems(
  rawItems: Array<{name?: unknown; qty?: unknown}>
): SharedSimpleListItem[] {
  const out: SharedSimpleListItem[] = [];
  const seen = new Map<string, number>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, MAX_ITEM_NAME_CHARS);
    if (!name) continue;
    const rawQty = Number(item.qty);
    const qty = Number.isFinite(rawQty)
      ? Math.max(1, Math.min(99, Math.round(rawQty)))
      : 1;
    const key = name.toLowerCase();
    const existingIdx = seen.get(key);
    if (existingIdx !== undefined) {
      out[existingIdx].qty = Math.min(99, out[existingIdx].qty + qty);
      continue;
    }
    if (out.length >= MAX_SHARED_LIST_ITEMS) break;
    seen.set(key, out.length);
    out.push({name, qty});
  }

  return out;
}

export interface EncodeSharedListResult {
  url: string;
  token: string;
  compressed: boolean;
  oversized: boolean;
  includedCount: number;
  droppedCount: number;
}

/**
 * Encodes `[{name, qty}]` into a compact `/?list=<base64url>` link capped around 1,500 chars.
 * Uses deflate-raw compression (prefixed `d_`) when it produces a smaller token than plain base64url.
 */
export async function encodeSharedListLink(
  items: SharedSimpleListItem[],
  options?: {baseUrl?: string; maxUrlChars?: number; forcePlain?: boolean}
): Promise<EncodeSharedListResult> {
  const baseUrl =
    options?.baseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}/`
      : 'https://www.grocerybuddyza.co.za/');
  const cleanBase = baseUrl.split('?')[0].split('#')[0].replace(/\/?$/, '/');
  const maxUrlChars = options?.maxUrlChars ?? MAX_SHARED_LIST_URL_CHARS;
  const cleaned = sanitizeSharedSimpleItems(items);

  if (cleaned.length === 0) {
    return {
      url: '',
      token: '',
      compressed: false,
      oversized: false,
      includedCount: 0,
      droppedCount: 0,
    };
  }

  const encoder = new TextEncoder();

  const encodeSlice = async (slice: SharedSimpleListItem[]) => {
    const json = JSON.stringify(slice);
    const rawBytes = encoder.encode(json);
    const plainToken = bytesToBase64Url(rawBytes);

    if (!options?.forcePlain) {
      const deflated = await deflateBytes(rawBytes);
      if (deflated) {
        const compToken = `d_${bytesToBase64Url(deflated)}`;
        if (compToken.length < plainToken.length) {
          return {token: compToken, compressed: true};
        }
      }
    }
    return {token: plainToken, compressed: false};
  };

  let best = await encodeSlice(cleaned);
  let url = `${cleanBase}?list=${best.token}`;
  if (url.length <= maxUrlChars) {
    return {
      url,
      token: best.token,
      compressed: best.compressed,
      oversized: false,
      includedCount: cleaned.length,
      droppedCount: 0,
    };
  }

  // Fit as many items as possible within the URL cap (never emit broken truncated base64)
  let includedCount = cleaned.length - 1;
  while (includedCount > 0) {
    const candidate = await encodeSlice(cleaned.slice(0, includedCount));
    const candidateUrl = `${cleanBase}?list=${candidate.token}`;
    if (candidateUrl.length <= maxUrlChars) {
      best = candidate;
      url = candidateUrl;
      break;
    }
    includedCount -= 1;
  }

  if (includedCount <= 0) {
    return {
      url: '',
      token: '',
      compressed: false,
      oversized: true,
      includedCount: 0,
      droppedCount: cleaned.length,
    };
  }

  return {
    url,
    token: best.token,
    compressed: best.compressed,
    oversized: true,
    includedCount,
    droppedCount: cleaned.length - includedCount,
  };
}

/**
 * Decodes a `/?list=<base64url>` link or token produced by `encodeSharedListLink`.
 * Returns `null` for legacy `z1_`/`z2_` tokens or invalid input.
 */
export async function decodeSharedListLink(
  input: string
): Promise<SharedSimpleListItem[] | null> {
  try {
    const raw = String(input || '').trim();
    if (!raw) return null;

    let token = raw;
    if (raw.includes('list=')) {
      const m = raw.match(/[?&#]list=([A-Za-z0-9_.-]+)/);
      if (m?.[1]) token = m[1];
    }

    // Reject legacy z1_/z2_ transfer tokens (handled by offlineDb decoder)
    if (!token || token.startsWith('z1_') || token.startsWith('z2_')) {
      return null;
    }
    if (token.length > MAX_SHARED_LIST_URL_CHARS + 500) {
      return null;
    }

    let jsonBytes: Uint8Array | null = null;
    if (token.startsWith('d_')) {
      const compressed = base64UrlToBytes(token.slice(2));
      if (!compressed) return null;
      jsonBytes = await inflateBytes(compressed);
    } else {
      jsonBytes = base64UrlToBytes(token);
    }
    if (!jsonBytes) return null;

    const jsonText = new TextDecoder().decode(jsonBytes);
    const parsed = JSON.parse(jsonText) as unknown;
    if (!Array.isArray(parsed)) return null;

    const items = sanitizeSharedSimpleItems(parsed as Array<{name?: unknown; qty?: unknown}>);
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

export function sharedSimpleItemsToText(items: SharedSimpleListItem[]): string {
  return items
    .map((it) => (it.qty > 1 ? `${it.qty}x ${it.name}` : it.name))
    .join('\n');
}
