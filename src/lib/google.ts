export interface GoogleUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
}

const USER_KEY = 'gb_za_google_user';

export function readStoredUser(): GoogleUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as GoogleUser;
    return u && typeof u.sub === 'string' ? u : null;
  } catch {
    return null;
  }
}

export function storeUser(user: GoogleUser | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getUserInitial(user: GoogleUser): string {
  const src = (user.name || user.email || '').trim();
  const ch = Array.from(src.replace(/^[^\p{L}\p{N}]+/u, ''))[0];
  return ch ? ch.toUpperCase() : 'U';
}
