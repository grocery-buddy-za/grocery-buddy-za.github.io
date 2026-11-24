const RAW_API_BASE = (import.meta.env.VITE_API_BASE || '').trim();
const NORMALIZED_API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return NORMALIZED_API_BASE ? `${NORMALIZED_API_BASE}${cleanPath}` : cleanPath;
}
