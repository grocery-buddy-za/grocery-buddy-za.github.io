import {PRODUCT_IMAGES_BASE_URL} from './imgUrl';
import type {AppView, FeedbackCategory} from '../types/grocery';

export const ALLOWED_FEEDBACK_CATEGORIES = new Set<FeedbackCategory>([
  'bug',
  'missing_item',
  'tile_issue',
  'meal_plan',
  'suggestion',
]);

export const ALLOWED_FEEDBACK_PAGES = new Set<AppView>([
  'buddy',
  'pantry',
  'specials',
  'order',
  'tech',
  'signin',
  'stokvel',
]);

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;

export function stripControlChars(value: string): string {
  // Remove ASCII control characters (except tab/newline where allowed) to prevent header injection
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code >= 0 && code <= 31 && code !== 9 && code !== 10) || code === 127) {
      continue;
    }
    out += value[i];
  }
  return out;
}

export function stripSingleLine(value: string): string {
  return stripControlChars(value).replace(/[\r\n\t]+/g, ' ').trim();
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidOptionalEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 140) return false;
  return EMAIL_RE.test(trimmed);
}

export interface ValidatedFeedbackPayload {
  ok: true;
  honeypotHit: boolean;
  category: FeedbackCategory;
  page: AppView;
  summary: string;
  details: string;
  contact: string;
}

export interface InvalidFeedbackPayload {
  ok: false;
  error: string;
}

export function validateFeedbackPayload(
  rawBody: unknown
): ValidatedFeedbackPayload | InvalidFeedbackPayload {
  const body =
    rawBody && typeof rawBody === 'object'
      ? (rawBody as Record<string, unknown>)
      : {};

  const honeypot = stripSingleLine(String(body.website ?? body.companyWebsite ?? ''));
  const rawCategory = stripSingleLine(String(body.category ?? 'bug')) as FeedbackCategory;
  const rawPage = stripSingleLine(String(body.page ?? 'buddy')) as AppView;
  const summary = stripSingleLine(String(body.summary ?? '')).slice(0, 140);
  const details = stripControlChars(String(body.details ?? '')).trim().slice(0, 2000);
  const contact = stripSingleLine(String(body.contact ?? '')).slice(0, 140);

  const category: FeedbackCategory = ALLOWED_FEEDBACK_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'bug';
  const page: AppView = ALLOWED_FEEDBACK_PAGES.has(rawPage) ? rawPage : 'buddy';

  if (honeypot.length > 0) {
    return {
      ok: true,
      honeypotHit: true,
      category,
      page,
      summary: summary || 'Ignored',
      details,
      contact: '',
    };
  }

  if (!summary && !details) {
    return {
      ok: false,
      error: 'Please enter a short summary or details before submitting.',
    };
  }

  if (contact && !isValidOptionalEmail(contact)) {
    return {
      ok: false,
      error: 'Please enter a valid email address or leave the email field blank.',
    };
  }

  return {
    ok: true,
    honeypotHit: false,
    category,
    page,
    summary: summary || stripSingleLine(details).slice(0, 80),
    details,
    contact,
  };
}

export function buildCspHeader(options: {isProd: boolean}): string {
  const scriptSrc = options.isProd
    ? "script-src 'self' https://maps.googleapis.com https://apis.google.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://apis.google.com";

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https: data: blob:",
    `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://world.openfoodfacts.org https://world.openbeautyfacts.org https://nominatim.openstreetmap.org https://maps.googleapis.com ${PRODUCT_IMAGES_BASE_URL.replace(/\/+$/, '')} https://shampollionn.github.io https://*.goatcounter.com`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.grocerybuddyza.co.za https://grocerybuddyza.co.za",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ];

  if (options.isProd) {
    directives.push("frame-ancestors 'self'");
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

export function sanitizePublicErrorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  // Never expose filesystem paths, SQL fragments, stack traces, or internal tokens
  if (
    /ENOENT|EACCES|ECONNREFUSED|ETIMEDOUT|\/app\/|\/Users\/|\\|\bat\s+[A-Za-z0-9_$.]+\s*\(|stack|GEMINI_API_KEY|API_KEY|SECRET|PASSWORD|PRIVATE_KEY/i.test(
      raw
    )
  ) {
    return fallback;
  }
  const clean = stripSingleLine(raw);
  if (!clean || clean.length > 160) return fallback;
  return clean;
}

export const FEEDBACK_SUPPORT_EMAIL = 'simphiwe@grocerybuddyza.co.za';
export const FEEDBACK_MAILTO_SUBJECT = 'Grocery Buddy ZA Feedback';

export interface FeedbackMailtoInput {
  categoryLabel: string;
  sectionLabel: string;
  summary: string;
  details: string;
  contact?: string;
  appVersion?: string;
  deviceInfo?: string;
}

export function collectSafeDeviceInfo(): string {
  if (typeof navigator === 'undefined') {
    return 'Unknown environment';
  }
  const nav = navigator as Navigator & {
    userAgentData?: {platform?: string; mobile?: boolean};
  };
  const platform =
    stripSingleLine(String(nav.userAgentData?.platform || nav.platform || '')) ||
    'Unknown OS';
  const lang = stripSingleLine(String(nav.language || 'en-ZA'));
  const viewport =
    typeof window !== 'undefined'
      ? `${window.innerWidth}x${window.innerHeight}`
      : 'unknown';
  const connectivity = nav.onLine === false ? 'offline' : 'online';
  const ua = stripSingleLine(String(nav.userAgent || '')).slice(0, 180);
  return `${platform} | viewport ${viewport} | ${lang} | ${connectivity}${ua ? ` | ${ua}` : ''}`;
}

export function formatFeedbackEmailBody(input: FeedbackMailtoInput): string {
  const category = stripSingleLine(input.categoryLabel || 'Bug / Feedback').slice(0, 60);
  const section = stripSingleLine(input.sectionLabel || 'App').slice(0, 60);
  const summary = stripSingleLine(input.summary || '').slice(0, 140);
  const details = stripControlChars(input.details || '').trim().slice(0, 1000);
  const contact = stripSingleLine(input.contact || '').slice(0, 140);
  const appVersion = stripSingleLine(input.appVersion || '1.0.0').slice(0, 32);
  const deviceInfo = stripSingleLine(input.deviceInfo || 'Unknown device').slice(0, 260);

  const lines = [
    `Type: ${category}`,
    `Section: ${section}`,
    ...(summary ? [`Summary: ${summary}`] : []),
    '',
    'Message:',
    details || summary || '(No extra details provided)',
    '',
    ...(contact ? [`Reply email: ${contact}`] : []),
    `App version: v${appVersion.replace(/^v/i, '')}`,
    `Device & browser: ${deviceInfo}`,
  ];

  return lines.join('\n').slice(0, 1500);
}

export function buildFeedbackMailtoUrl(input: FeedbackMailtoInput & {to?: string}): string {
  const recipient = stripSingleLine(input.to || FEEDBACK_SUPPORT_EMAIL);
  const body = formatFeedbackEmailBody(input);
  return `mailto:${recipient}?subject=${encodeURIComponent(FEEDBACK_MAILTO_SUBJECT)}&body=${encodeURIComponent(body)}`;
}

export function checkClientFeedbackRateLimit(
  recentTimestamps: unknown,
  nowMs: number,
  maxSubmissions = 5,
  windowMs = 10 * 60_000
): {allowed: boolean; waitSeconds: number; pruned: number[]} {
  const list = Array.isArray(recentTimestamps)
    ? recentTimestamps.filter(
        (ts): ts is number =>
          typeof ts === 'number' && Number.isFinite(ts) && ts > nowMs - windowMs && ts <= nowMs + 60_000
      )
    : [];

  if (list.length >= maxSubmissions) {
    const oldest = Math.min(...list);
    const waitMs = Math.max(1000, oldest + windowMs - nowMs);
    return {
      allowed: false,
      waitSeconds: Math.ceil(waitMs / 1000),
      pruned: list,
    };
  }

  return {
    allowed: true,
    waitSeconds: 0,
    pruned: [...list, nowMs],
  };
}

const KNOWN_APP_PATHS = new Set([
  '',
  '/',
  '/index.html',
  '/content',
  '/index',
  '/image-finder',
  '/metrics',
  '/price-drop-clip.html',
  '/privacy',
  '/privacy.html',
  '/terms',
  '/terms.html',
  '/legal',
  '/legal.html',
  '/delete-account',
  '/delete-account.html',
  '/offline',
  '/offline.html',
]);

export function isKnownAppPath(pathname: string): boolean {
  const clean = (pathname || '/').trim().replace(/\/+$/, '') || '/';
  return KNOWN_APP_PATHS.has(clean.toLowerCase());
}

export function isFirebaseAuthProxyPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return (
    clean === '/__/auth' ||
    clean.startsWith('/__/auth/') ||
    clean.startsWith('/__/firebase/')
  );
}
