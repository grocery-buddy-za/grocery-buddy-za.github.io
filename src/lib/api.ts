const RAW_API_BASE = (import.meta.env?.VITE_API_BASE || '').trim();
const CANDIDATE_API_BASE = RAW_API_BASE.replace(/\/+$/, '');
const NORMALIZED_API_BASE =
  /^https?:\/\//i.test(CANDIDATE_API_BASE) ||
  CANDIDATE_API_BASE.startsWith('/')
    ? CANDIDATE_API_BASE
    : '';

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return NORMALIZED_API_BASE ? `${NORMALIZED_API_BASE}${cleanPath}` : cleanPath;
}

export class StaticBackendUnavailableError extends Error {
  constructor(message = 'Backend API is unavailable on static hosting.') {
    super(message);
    this.name = 'StaticBackendUnavailableError';
  }
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const contentType = res.headers.get('content-type') || '';
  const looksLikeHtml =
    rawText.trimStart().startsWith('<') ||
    contentType.toLowerCase().includes('text/html');

  if (looksLikeHtml) {
    throw new StaticBackendUnavailableError();
  }

  let data: {error?: string} & T;
  try {
    data = JSON.parse(rawText || '{}') as {error?: string} & T;
  } catch {
    throw new Error(
      res.ok
        ? 'Received an unreadable response from the server.'
        : `Request failed (${res.status}). Please try again.`
    );
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  return data;
}

export async function getApiJson<T>(
  path: string,
  headers?: Record<string, string>,
  signal?: AbortSignal
): Promise<T> {
  const res = await trackedFetch(apiUrl(path), {
    method: 'GET',
    headers: {
      ...(headers || {}),
    },
    ...(signal ? {signal} : {}),
  });
  return parseApiResponse<T>(res);
}

export async function postApiJson<T>(
  path: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<T> {
  const res = await trackedFetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(headers || {}),
    },
    body: JSON.stringify(body),
  });
  return parseApiResponse<T>(res);
}

export async function putApiJson<T>(
  path: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<T> {
  const res = await trackedFetch(apiUrl(path), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(headers || {}),
    },
    body: JSON.stringify(body),
  });
  return parseApiResponse<T>(res);
}

let cachedAiToken: {token: string; expiresAt: number} | null = null;

async function ensureAiToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedAiToken &&
    cachedAiToken.expiresAt - 30_000 > now
  ) {
    return cachedAiToken.token;
  }
  const issued = await getApiJson<{token: string; expiresAt: number}>(
    '/api/ai-token'
  );
  cachedAiToken = {
    token: String(issued.token || ''),
    expiresAt: Number(issued.expiresAt) || now + 5 * 60_000,
  };
  return cachedAiToken.token;
}

export async function postAiJson<T>(path: string, body: unknown): Promise<T> {
  let token = await ensureAiToken(false);
  let res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-AI-Token': token,
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    cachedAiToken = null;
    token = await ensureAiToken(true);
    res = await fetch(apiUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AI-Token': token,
      },
      body: JSON.stringify(body),
    });
  }
  return parseApiResponse<T>(res);
}

type ColdStartListener = (waking: boolean) => void;
const coldStartListeners = new Set<ColdStartListener>();
let activeSlowChecks = 0;

function emitColdStartState(waking: boolean): void {
  for (const listener of coldStartListeners) {
    listener(waking);
  }
}

export function subscribeColdStartStatus(listener: ColdStartListener): () => void {
  coldStartListeners.add(listener);
  return () => {
    coldStartListeners.delete(listener);
  };
}

async function trackedFetch(input: string, init: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') {
    return fetch(input, init);
  }
  let slowTriggered = false;
  const timer = window.setTimeout(() => {
    slowTriggered = true;
    activeSlowChecks += 1;
    emitColdStartState(true);
  }, 3500);
  try {
    return await fetch(input, init);
  } finally {
    window.clearTimeout(timer);
    if (slowTriggered) {
      activeSlowChecks = Math.max(0, activeSlowChecks - 1);
      if (activeSlowChecks === 0) {
        emitColdStartState(false);
      }
    }
  }
}

let warmedOnce = false;
export function warmUpBackend(): void {
  if (warmedOnce || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  warmedOnce = true;
  void fetch(apiUrl('/api/health'), {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  }).catch(() => undefined);
}

