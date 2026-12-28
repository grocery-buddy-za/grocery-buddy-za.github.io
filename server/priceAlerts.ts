import {createHash, timingSafeEqual} from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type express from 'express';
import {sendNotification, setVapidDetails} from 'web-push';
import {
  ALERT_COOLDOWN_MS,
  evaluatePriceDropAlerts,
  formatPriceAlertNotification,
  normalizeAlertKey,
  type AlertCatalogueProduct,
  type AlertWatchedItem,
} from '../src/lib/priceAlertCore';
import {asyncHandler, formatShortErrorMessage} from './errorHandling';

export const PUSH_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const PUSH_SUBSCRIPTIONS_PATH = path.resolve(process.cwd(), 'data', 'push-subscriptions.json');
const MAX_WATCHED_ITEMS = 60;
const MAX_SUBSCRIPTIONS = 2000;

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface StoredPushRecord {
  id: string;
  subscription: PushSubscriptionPayload;
  watchedItems: AlertWatchedItem[];
  lastNotifiedByWatchId: Record<string, number>;
  updatedAt: number;
}

interface StoreFile {
  version: 1;
  records: StoredPushRecord[];
}

function getVapidConfig(): {publicKey: string; privateKey: string; subject: string} | null {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:alerts@grocerybuddyza.co.za').trim();
  if (!publicKey || !privateKey) return null;
  return {publicKey, privateKey, subject};
}

function isValidPushEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function subscriptionId(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
}

function sanitizeSubscription(input: unknown): PushSubscriptionPayload | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  const keys = obj.keys && typeof obj.keys === 'object' ? (obj.keys as Record<string, unknown>) : null;
  const p256dh = keys && typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = keys && typeof keys.auth === 'string' ? keys.auth.trim() : '';
  if (!endpoint || endpoint.length > 2048 || !isValidPushEndpoint(endpoint)) return null;
  if (!p256dh || p256dh.length > 256 || !auth || auth.length > 128) return null;
  return {endpoint, keys: {p256dh, auth}};
}

function sanitizeWatchedItems(input: unknown): AlertWatchedItem[] {
  if (!Array.isArray(input)) return [];
  const out: AlertWatchedItem[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : '';
    const query = typeof item.query === 'string' ? item.query.trim().slice(0, 100) : '';
    if (!id || !query || seen.has(id)) continue;
    seen.add(id);
    const targetRaw = Number(item.targetPrice);
    const targetPrice = Number.isFinite(targetRaw) && targetRaw > 0 && targetRaw <= 100_000
      ? Math.round(targetRaw * 100) / 100
      : undefined;
    out.push(targetPrice !== undefined ? {id, query, targetPrice} : {id, query});
    if (out.length >= MAX_WATCHED_ITEMS) break;
  }
  return out;
}

async function readStore(): Promise<StoreFile> {
  try {
    const raw = await fs.readFile(PUSH_SUBSCRIPTIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoreFile;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.records)) {
      return parsed;
    }
  } catch {
    // missing or unreadable store starts empty
  }
  return {version: 1, records: []};
}

async function writeStore(store: StoreFile): Promise<void> {
  const dir = path.dirname(PUSH_SUBSCRIPTIONS_PATH);
  await fs.mkdir(dir, {recursive: true});
  const tmpPath = `${PUSH_SUBSCRIPTIONS_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  await fs.rename(tmpPath, PUSH_SUBSCRIPTIONS_PATH);
}

function mapRawItemToAlertProduct(raw: unknown): AlertCatalogueProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' ? item.id : '';
  const name = typeof item.name === 'string' ? item.name : '';
  const store = typeof item.store === 'string' ? item.store : '';
  const price = Number(item.price);
  if (!id || !name || !store || !Number.isFinite(price) || price <= 0) return null;
  return {id, name, lowerName: name.toLowerCase(), store, price};
}

export async function loadLatestCatalogueForAlerts(): Promise<AlertCatalogueProduct[]> {
  const publicDir = path.resolve(process.cwd(), 'public');
  const fullPath = path.join(publicDir, 'catalogue.json');
  try {
    const raw = await fs.readFile(fullPath, 'utf8');
    const parsed = JSON.parse(raw) as {items?: unknown[]};
    if (Array.isArray(parsed.items)) {
      const out: AlertCatalogueProduct[] = [];
      for (const item of parsed.items) {
        const mapped = mapRawItemToAlertProduct(item);
        if (mapped) out.push(mapped);
      }
      if (out.length > 0) return out;
    }
  } catch {
    // Fall back to split category chunks
  }

  try {
    const entries = await fs.readdir(publicDir);
    const chunkFiles = entries.filter((f) => /^catalogue-cat-[a-z]+\.json$/i.test(f));
    const out: AlertCatalogueProduct[] = [];
    for (const file of chunkFiles) {
      const raw = await fs.readFile(path.join(publicDir, file), 'utf8');
      const parsed = JSON.parse(raw) as {items?: unknown[]};
      if (!Array.isArray(parsed.items)) continue;
      for (const item of parsed.items) {
        const mapped = mapRawItemToAlertProduct(item);
        if (mapped) out.push(mapped);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function loadLowestTrackedPrices(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const candidates = [
    path.resolve(process.cwd(), 'public', 'price-history', 'latest.json'),
    path.resolve(process.cwd(), 'price-history-state', 'state.json'),
  ];

  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        lowestByKey?: Record<string, unknown>;
        items?: Record<string, {lowest?: unknown; minPrice?: unknown}>;
      };
      if (parsed.lowestByKey && typeof parsed.lowestByKey === 'object') {
        for (const [key, val] of Object.entries(parsed.lowestByKey)) {
          const num = Number(val);
          if (Number.isFinite(num) && num > 0) {
            out[normalizeAlertKey(key)] = num;
          }
        }
      }
      if (parsed.items && typeof parsed.items === 'object') {
        for (const [key, entry] of Object.entries(parsed.items)) {
          const num = Number(entry?.lowest ?? entry?.minPrice);
          if (Number.isFinite(num) && num > 0) {
            out[normalizeAlertKey(key)] = num;
          }
        }
      }
      if (Object.keys(out).length > 0) return out;
    } catch {
      // optional history file
    }
  }
  return out;
}

export async function sendDuePriceDropAlerts(): Promise<{
  configured: boolean;
  checkedSubscriptions: number;
  sent: number;
  pruned: number;
}> {
  const vapid = getVapidConfig();
  if (!vapid) {
    return {configured: false, checkedSubscriptions: 0, sent: 0, pruned: 0};
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const store = await readStore();
  if (store.records.length === 0) {
    return {configured: true, checkedSubscriptions: 0, sent: 0, pruned: 0};
  }

  const catalogue = await loadLatestCatalogueForAlerts();
  if (catalogue.length === 0) {
    return {configured: true, checkedSubscriptions: store.records.length, sent: 0, pruned: 0};
  }
  const lowestTrackedByKey = await loadLowestTrackedPrices();
  const nowMs = Date.now();

  let sent = 0;
  let pruned = 0;
  let changed = false;
  const kept: StoredPushRecord[] = [];

  for (const rec of store.records) {
    const dueAlerts = evaluatePriceDropAlerts({
      watchedItems: rec.watchedItems,
      catalogue,
      lowestTrackedByKey,
      lastNotifiedByWatchId: rec.lastNotifiedByWatchId,
      nowMs,
      cooldownMs: ALERT_COOLDOWN_MS,
    });

    let subscriptionGone = false;
    for (const alert of dueAlerts) {
      const payload = JSON.stringify(formatPriceAlertNotification(alert));
      try {
        await sendNotification(rec.subscription, payload, {TTL: 60 * 60 * 12});
        rec.lastNotifiedByWatchId[alert.watchId] = nowMs;
        sent += 1;
        changed = true;
      } catch (err) {
        const statusCode = (err as {statusCode?: number})?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          subscriptionGone = true;
          pruned += 1;
          changed = true;
          break;
        }
        console.warn(`[push] failed sending alert: ${formatShortErrorMessage(err)}`);
      }
    }

    if (!subscriptionGone) {
      kept.push(rec);
    }
  }

  if (changed) {
    await writeStore({version: 1, records: kept});
  }

  return {
    configured: true,
    checkedSubscriptions: store.records.length,
    sent,
    pruned,
  };
}

function hasValidCronSecret(req: express.Request): boolean {
  const configured = (process.env.PUSH_CRON_SECRET || '').trim();
  if (!configured) return false;
  const header = (req.get('x-cron-secret') || '').trim();
  if (!header) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(header, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

type RateLimitFn = (
  max: number,
  windowMs: number,
  options?: {bucket?: string; message?: string}
) => express.RequestHandler;

export function registerPushRoutes(app: express.Express, rateLimit: RateLimitFn): void {
  app.get(
    '/api/push/public-key',
    rateLimit(60, 60_000, {bucket: 'push-key'}),
    (_req, res) => {
      const vapid = getVapidConfig();
      if (!vapid) {
        return res.json({enabled: false, publicKey: null});
      }
      return res.json({enabled: true, publicKey: vapid.publicKey});
    }
  );

  app.post(
    '/api/push/subscribe',
    rateLimit(30, 60_000, {bucket: 'push-sub'}),
    asyncHandler(async (req, res) => {
      const vapid = getVapidConfig();
      if (!vapid) {
        return res.status(503).json({
          error: 'Price-drop push alerts are not configured on this server yet.',
        });
      }
      const subscription = sanitizeSubscription((req.body as Record<string, unknown>)?.subscription);
      if (!subscription) {
        return res.status(400).json({error: 'Invalid push subscription.'});
      }
      const watchedItems = sanitizeWatchedItems((req.body as Record<string, unknown>)?.watchedItems);
      const id = subscriptionId(subscription.endpoint);
      const store = await readStore();
      const existingIdx = store.records.findIndex((r) => r.id === id);

      if (existingIdx >= 0) {
        store.records[existingIdx] = {
          ...store.records[existingIdx],
          subscription,
          watchedItems,
          updatedAt: Date.now(),
        };
      } else {
        if (store.records.length >= MAX_SUBSCRIPTIONS) {
          store.records.sort((a, b) => a.updatedAt - b.updatedAt);
          store.records.shift();
        }
        store.records.push({
          id,
          subscription,
          watchedItems,
          lastNotifiedByWatchId: {},
          updatedAt: Date.now(),
        });
      }

      await writeStore(store);
      return res.json({ok: true, watchedCount: watchedItems.length});
    })
  );

  app.post(
    '/api/push/unsubscribe',
    rateLimit(30, 60_000, {bucket: 'push-unsub'}),
    asyncHandler(async (req, res) => {
      const endpoint = typeof (req.body as Record<string, unknown>)?.endpoint === 'string'
        ? String((req.body as Record<string, unknown>).endpoint).trim()
        : '';
      if (!endpoint || !isValidPushEndpoint(endpoint)) {
        return res.status(400).json({error: 'Invalid endpoint.'});
      }
      const id = subscriptionId(endpoint);
      const store = await readStore();
      const next = store.records.filter((r) => r.id !== id);
      if (next.length !== store.records.length) {
        await writeStore({version: 1, records: next});
      }
      return res.json({ok: true});
    })
  );

  app.post(
    '/api/push/run-check',
    rateLimit(6, 60_000, {bucket: 'push-cron'}),
    asyncHandler(async (req, res) => {
      if (!hasValidCronSecret(req)) {
        return res.status(403).json({error: 'Forbidden.'});
      }
      const summary = await sendDuePriceDropAlerts();
      return res.json(summary);
    })
  );
}
