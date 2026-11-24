const RAW_API_BASE = (import.meta.env.VITE_API_BASE || '').trim();
const NORMALIZED_API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return NORMALIZED_API_BASE ? `${NORMALIZED_API_BASE}${cleanPath}` : cleanPath;
}

export async function postApiJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });

  const rawText = await res.text();
  const contentType = res.headers.get('content-type') || '';
  const looksLikeHtml =
    rawText.trimStart().startsWith('<') ||
    contentType.toLowerCase().includes('text/html');

  if (looksLikeHtml) {
    throw new Error(
      'AI & feedback endpoints need the Node backend server running (Cloud Run Option A). On static GitHub Pages, configure VITE_API_BASE with your Cloud Run service URL or open the Cloud Run app directly.'
    );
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
