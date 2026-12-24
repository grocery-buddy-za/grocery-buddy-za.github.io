import {getApiJson, postApiJson} from './api';
import type {WatchedItem} from '../types/grocery';

const PUSH_PROMPT_DISMISSED_KEY = 'gb_za_push_prompt_dismissed_v1';

/**
 * Disabled until end-to-end delivery blockers are resolved:
 * 1. GitHub Pages is static (needs external HTTPS backend via VITE_API_BASE + ALLOWED_ORIGINS).
 * 2. server/priceAlerts.ts loadLowestTrackedPrices() points to missing latest.json/state.json.
 * 3. server/priceAlerts.ts and src/lib/priceAlertCore.ts do not filter expired specials.
 * 4. data/push-subscriptions.json is ephemeral local disk storage.
 * 5. No external scheduler calls POST /api/push/run-check with PUSH_CRON_SECRET.
 */
export const PRICE_DROP_PUSH_ALERTS_ENABLED = false;

export type PushSupportState =
  | 'unsupported'
  | 'unconfigured'
  | 'denied'
  | 'subscribed'
  | 'prompt';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isPushPromptDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PUSH_PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissPushPrompt(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUSH_PROMPT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export async function getPushPublicKey(): Promise<string | null> {
  if (!PRICE_DROP_PUSH_ALERTS_ENABLED) return null;
  try {
    const res = await getApiJson<{enabled: boolean; publicKey: string | null}>(
      '/api/push/public-key'
    );
    return res.enabled && res.publicKey ? res.publicKey : null;
  } catch {
    return null;
  }
}

export async function getPushStatus(): Promise<PushSupportState> {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) return 'subscribed';
  } catch {
    // fall through
  }
  if (!PRICE_DROP_PUSH_ALERTS_ENABLED) return 'unconfigured';
  const key = await getPushPublicKey();
  if (!key) return 'unconfigured';
  return 'prompt';
}

function serializeWatchedItems(items: WatchedItem[]) {
  return items.slice(0, 60).map((w) => ({
    id: w.id,
    query: w.query,
    ...(typeof w.targetPrice === 'number' && w.targetPrice > 0
      ? {targetPrice: w.targetPrice}
      : {}),
  }));
}

export async function subscribeToPriceAlerts(
  watchedItems: WatchedItem[]
): Promise<{ok: boolean; state: PushSupportState; message: string}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      state: 'unsupported',
      message: 'Price-drop alerts are not supported in this browser.',
    };
  }
  if (!PRICE_DROP_PUSH_ALERTS_ENABLED) {
    return {
      ok: false,
      state: 'unconfigured',
      message: 'Price-drop push alerts are not available yet.',
    };
  }
  const publicKey = await getPushPublicKey();
  if (!publicKey) {
    return {
      ok: false,
      state: 'unconfigured',
      message: 'Price-drop push alerts are not enabled on the server yet.',
    };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      state: 'denied',
      message: 'Notifications blocked in browser settings.',
    };
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    await postApiJson('/api/push/subscribe', {
      subscription: sub.toJSON(),
      watchedItems: serializeWatchedItems(watchedItems),
    });
    return {
      ok: true,
      state: 'subscribed',
      message: 'Price-drop alerts turned on (max 1 alert per item every 3 days).',
    };
  } catch {
    return {
      ok: false,
      state: 'prompt',
      message: 'Could not turn on price-drop alerts right now.',
    };
  }
}

export async function syncWatchedItemsToPush(watchedItems: WatchedItem[]): Promise<void> {
  if (!PRICE_DROP_PUSH_ALERTS_ENABLED) return;
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await postApiJson('/api/push/subscribe', {
      subscription: sub.toJSON(),
      watchedItems: serializeWatchedItems(watchedItems),
    });
  } catch {
    // non-fatal background sync
  }
}

export async function unsubscribeFromPriceAlerts(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return true;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    await postApiJson('/api/push/unsubscribe', {endpoint}).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
