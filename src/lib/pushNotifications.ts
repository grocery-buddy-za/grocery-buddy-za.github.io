import {formatZar, getShopInfo} from './format';
import {ALL_LOYALTY_CARDS, getSingleUnitPrice} from './matcher';
import type {
  IndexedProduct,
  LoyaltyCardKey,
  PriceDropSubscription,
  PushPermissionState,
} from '../types/grocery';

export interface PriceDropNotificationPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
  productId: string;
  productName: string;
  store: string;
  newPrice: number;
  targetPrice: number;
}

export interface TriggeredPriceDrop {
  subscription: PriceDropSubscription;
  product: IndexedProduct;
  newPrice: number;
  payload: PriceDropNotificationPayload;
}

export function sanitizeAlertId(productId: string): string {
  const cleaned = productId
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 128);
  return cleaned || 'alert-item';
}

export function suggestTargetPrice(currentPrice: number): number {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return 10;
  if (currentPrice <= 2) {
    return Math.max(0.5, Math.round(currentPrice * 0.85 * 100) / 100);
  }
  const discounted = currentPrice * 0.9;
  const rounded = currentPrice >= 20 ? Math.floor(discounted) : Math.round(discounted * 100) / 100;
  return Math.max(1, Math.min(currentPrice - 0.5, rounded));
}

export function validateTargetPrice(
  rawValue: string | number
): {valid: true; value: number} | {valid: false; error: string} {
  const text = String(rawValue ?? '').trim();
  if (!text) {
    return {valid: false, error: 'Enter a target price in Rand (e.g. 25).'};
  }
  const parsed = Number(text);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {valid: false, error: 'Target price must be greater than R0.'};
  }
  if (parsed > 100000) {
    return {valid: false, error: 'Target price cannot exceed R100 000.'};
  }
  return {valid: true, value: Math.round(parsed * 100) / 100};
}

export function upsertPriceDropSubscription(
  list: PriceDropSubscription[],
  entry: PriceDropSubscription
): PriceDropSubscription[] {
  const next = list.filter((item) => item.productId !== entry.productId);
  return [entry, ...next].slice(0, 60);
}

export function removePriceDropSubscription(
  list: PriceDropSubscription[],
  productId: string
): PriceDropSubscription[] {
  return list.filter((item) => item.productId !== productId);
}

export function buildPriceDropNotificationPayload(
  product: Pick<IndexedProduct, 'id' | 'name' | 'store'>,
  newPrice: number,
  targetPrice: number
): PriceDropNotificationPayload {
  const shopLabel = getShopInfo(product.store).label;
  return {
    title: `Price drop: ${product.name}`,
    body: `Now ${formatZar(newPrice)} at ${shopLabel} — below your ${formatZar(targetPrice)} target.`,
    tag: `price-drop-${sanitizeAlertId(product.id)}`,
    url: `/?view=specials&product=${encodeURIComponent(product.id)}`,
    productId: product.id,
    productName: product.name,
    store: product.store,
    newPrice,
    targetPrice,
  };
}

export function findTriggeredPriceDrops(
  subscriptions: PriceDropSubscription[],
  byId: Map<string, IndexedProduct>,
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): TriggeredPriceDrop[] {
  const drops: TriggeredPriceDrop[] = [];
  for (const sub of subscriptions) {
    if (!sub.enabled) continue;
    const product = byId.get(sub.productId);
    if (!product) continue;
    const newPrice = getSingleUnitPrice(product, ownedCards);
    if (!Number.isFinite(newPrice) || newPrice <= 0) continue;
    if (newPrice >= sub.targetPrice) continue;
    if (
      typeof sub.lastNotifiedPrice === 'number' &&
      newPrice >= sub.lastNotifiedPrice
    ) {
      continue;
    }
    drops.push({
      subscription: sub,
      product,
      newPrice,
      payload: buildPriceDropNotificationPayload(
        product,
        newPrice,
        sub.targetPrice
      ),
    });
  }
  return drops;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function resolvePushApiUrl(path: string): string {
  const envBase =
    typeof import.meta !== 'undefined'
      ? String(
          (import.meta as {env?: {VITE_API_BASE?: string}}).env?.VITE_API_BASE ||
            ''
        ).trim()
      : '';
  const cleanBase = envBase.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (/^https?:\/\//i.test(cleanBase) || cleanBase.startsWith('/')) {
    return `${cleanBase}${cleanPath}`;
  }
  return cleanPath;
}

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission as PushPermissionState;
}

async function waitWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

export async function ensurePushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await waitWithTimeout(
      navigator.serviceWorker.getRegistration(),
      1200
    );
    if (existing) return existing;
    const registered = await waitWithTimeout(
      navigator.serviceWorker.register('/sw-push.js', {scope: '/'}),
      1800
    );
    if (registered) return registered;
    return await waitWithTimeout(navigator.serviceWorker.ready, 1200);
  } catch {
    return null;
  }
}

export interface BrowserPushSubscribeResult {
  permission: PushPermissionState;
  subscription: PushSubscriptionJSON | null;
  pushSubscribed: boolean;
}

export async function subscribeBrowserPush(): Promise<BrowserPushSubscribeResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {permission: 'unsupported', subscription: null, pushSubscribed: false};
  }

  let permission: PushPermissionState = window.Notification
    .permission as PushPermissionState;
  if (permission === 'default') {
    try {
      permission = (await window.Notification.requestPermission()) as PushPermissionState;
    } catch {
      permission = getPushPermissionState();
    }
  }

  if (permission !== 'granted') {
    return {permission, subscription: null, pushSubscribed: false};
  }

  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {permission, subscription: null, pushSubscribed: false};
  }

  try {
    const registration = await ensurePushServiceWorkerRegistration();
    if (!registration?.pushManager) {
      return {permission, subscription: null, pushSubscribed: false};
    }

    const existingSub = await registration.pushManager.getSubscription();
    if (existingSub) {
      return {
        permission,
        subscription: existingSub.toJSON(),
        pushSubscribed: true,
      };
    }

    const res = await fetch(resolvePushApiUrl('/api/push/vapid-public-key'), {
      method: 'GET',
      cache: 'no-store',
    }).catch(() => null);
    if (!res || !res.ok) {
      return {permission, subscription: null, pushSubscribed: false};
    }
    const {publicKey} = (await res.json()) as {publicKey?: string};
    if (!publicKey) {
      return {permission, subscription: null, pushSubscribed: false};
    }

    const appServerKey = urlBase64ToUint8Array(publicKey);
    const sub = await waitWithTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      }),
      2500
    );
    return {
      permission,
      subscription: sub ? sub.toJSON() : null,
      pushSubscribed: Boolean(sub),
    };
  } catch {
    return {permission, subscription: null, pushSubscribed: false};
  }
}

export async function registerProductPushAlertOnServer(input: {
  productId: string;
  productName: string;
  store: string;
  targetPrice: number;
  currentPrice: number;
  subscription: PushSubscriptionJSON | null;
}): Promise<{ok: boolean; pushActive: boolean}> {
  try {
    const res = await fetch(resolvePushApiUrl('/api/push/subscribe'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    });
    if (!res.ok) return {ok: false, pushActive: false};
    const data = (await res.json()) as {ok?: boolean; pushActive?: boolean};
    return {ok: Boolean(data.ok), pushActive: Boolean(data.pushActive)};
  } catch {
    return {ok: false, pushActive: false};
  }
}

export async function unregisterProductPushAlertOnServer(input: {
  productId: string;
  endpoint?: string;
}): Promise<void> {
  try {
    await fetch(resolvePushApiUrl('/api/push/unsubscribe'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    });
  } catch {
    // Ignore when offline or on static host
  }
}

export async function dispatchBrowserPriceDropNotification(
  payload: PriceDropNotificationPayload
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = await ensurePushServiceWorkerRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(payload.title, {
        body: payload.body,
        icon: '/icon-192.png',
        badge: '/icon-48.png',
        tag: payload.tag,
        data: {url: payload.url, productId: payload.productId},
      });
      return true;
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    const n = new window.Notification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      tag: payload.tag,
    });
    n.onclick = () => {
      window.focus();
      window.dispatchEvent(
        new CustomEvent('gb-open-product-id', {detail: payload.productId})
      );
    };
    return true;
  } catch {
    return false;
  }
}
