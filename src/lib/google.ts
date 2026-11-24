export const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
  '138342138281-0q7oeuqqbnhojv53vggtqalq4prad2t7.apps.googleusercontent.com';

export interface GoogleUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
}

const USER_KEY = 'gb_za_google_user';

// Held strictly in JS memory for the active session (never persisted in localStorage)
let sessionIdToken: string | null = null;

export function setSessionCredential(token: string | null): void {
  sessionIdToken = token;
}

export function getSessionCredential(): string | null {
  return sessionIdToken;
}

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
    else {
      localStorage.removeItem(USER_KEY);
      sessionIdToken = null;
    }
  } catch {
    // ignore storage errors
  }
}

export function decodeCredential(credential: string): GoogleUser | null {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
    const p = JSON.parse(json);
    if (!p.sub) return null;
    sessionIdToken = credential;
    return {
      sub: String(p.sub),
      name: p.name,
      email: p.email,
      picture: p.picture,
    };
  } catch {
    return null;
  }
}
