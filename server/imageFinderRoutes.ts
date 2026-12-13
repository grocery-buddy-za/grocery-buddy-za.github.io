import express, {type Request, type Response, type NextFunction} from 'express';
import fs from 'fs/promises';
import path from 'path';
import dns from 'dns/promises';
import {randomBytes, scryptSync, timingSafeEqual} from 'crypto';
import type {GoogleGenAI} from '@google/genai';
import {sanitizePublicErrorMessage} from '../src/lib/security';
import {
  buildFoundExportPayload,
  buildMissingExportPayload,
  extractBarcode,
  extractBrandAndSize,
  extractMetaImageCandidates,
  hasDirectImageExtension,
  isAllowedImageMimeType,
  isAllowedRetailerHost,
  isBlockedHostname,
  isHttpOrHttpsUrl,
  isPrivateOrReservedIp,
  isRejectedImageUrl,
  isValidBarcode,
  MIN_IMAGE_DIMENSION,
  parseGeminiImageJson,
  parseImageDimensions,
  type ImageFinderFoundEntry,
  type ImageFinderMissingEntry,
  type ImageFinderPersistedState,
  type ImageFinderProduct,
  type ImageFinderScanEntry,
} from '../src/lib/imageFinder';
import type {ShopKey} from '../src/types/grocery';

export interface ImageFinderRouterOptions {
  rootDir: string;
  createGeminiClient: () => GoogleGenAI | null;
  modelNames: string[];
}

interface AdminCredentialFile {
  salt: string;
  hash: string;
  claimedAt: string;
}

interface AdminSession {
  actor: string;
  expiresAt: number;
}

const VALID_SHOPS = new Set<ShopKey>([
  'checkers',
  'pnp',
  'shoprite',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
]);

const DEFAULT_ADMIN_EMAIL = 'mathe.simphiwe.1990@gmail.com';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_REDIRECT_HOPS = 3;
const OUTBOUND_UA =
  'Mozilla/5.0 (compatible; GroceryBuddyZA-ImageFinder/1.0; +https://grocery-buddy-za.github.io)';

function safeResolveInDir(baseDir: string, filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(baseDir, safeName);
  const normalizedBase = path.resolve(baseDir);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare dummy equal-length buffers to keep timing flat
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

function makeManifestKey(store: string, name: string): string {
  return `${store.toLowerCase()}:${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
}

async function assertSafeOutboundUrl(
  rawUrl: string,
  requireRetailerAllowlist: boolean
): Promise<URL> {
  if (!isHttpOrHttpsUrl(rawUrl)) {
    throw new Error('Only http/https URLs are permitted.');
  }
  const parsed = new URL(rawUrl.trim());
  if (parsed.username || parsed.password) {
    throw new Error('Embedded URL credentials are not permitted.');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Blocked destination hostname.');
  }
  if (requireRetailerAllowlist && !isAllowedRetailerHost(parsed.hostname)) {
    throw new Error('Domain is not on the supported South African retailer list.');
  }
  // DNS resolution check to prevent private/loopback/metadata resolution
  let records: Array<{address: string}>;
  try {
    records = await dns.lookup(parsed.hostname, {all: true, verbatim: true});
  } catch {
    throw new Error('Could not resolve destination host.');
  }
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('Destination resolves to a blocked private or reserved IP.');
  }
  return parsed;
}

async function safeFetchWithSsrfCheck(
  initialUrl: string,
  opts: {
    requireRetailerAllowlist?: boolean;
    timeoutMs?: number;
    accept?: string;
    method?: 'GET' | 'HEAD';
  } = {}
): Promise<{response: globalThis.Response; finalUrl: string}> {
  const {
    requireRetailerAllowlist = false,
    timeoutMs = 7000,
    accept = '*/*',
    method = 'GET',
  } = opts;

  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const safeUrl = await assertSafeOutboundUrl(currentUrl, requireRetailerAllowlist);
    const response = await fetch(safeUrl.toString(), {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': OUTBOUND_UA,
        Accept: accept,
      },
    });
    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location')
    ) {
      const location = response.headers.get('location')!;
      try {
        await response.body?.cancel();
      } catch {
        // ignore cancel error
      }
      currentUrl = new URL(location, safeUrl.toString()).toString();
      continue;
    }
    return {response, finalUrl: safeUrl.toString()};
  }
  throw new Error('Too many redirects.');
}

async function readBoundedBytes(
  response: globalThis.Response,
  maxBytes: number
): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const ab = await response.arrayBuffer();
    return new Uint8Array(ab.slice(0, maxBytes));
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const {done, value} = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.byteLength, maxBytes - total);
      chunks.push(take === value.byteLength ? value : value.subarray(0, take));
      total += take;
      if (total >= maxBytes) {
        await reader.cancel();
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function emptyState(): ImageFinderPersistedState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    found: {},
    missing: {},
    scan: {},
  };
}

function sanitizeUrlForPhase1(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Phase 1 explicitly does NOT use any GitHub repo or deleted local /img/ paths
  if (
    trimmed.startsWith('/img/') ||
    trimmed.startsWith('img/') ||
    trimmed.startsWith('public/img/') ||
    /shampollionn\.github\.io\/grocery-buddy-za-product-images/i.test(trimmed) ||
    /raw\.githubusercontent\.com\/.*grocery-buddy-za/i.test(trimmed)
  ) {
    return '';
  }
  return isHttpOrHttpsUrl(trimmed) ? trimmed : '';
}

export function createImageFinderRouter(options: ImageFinderRouterOptions) {
  const router = express.Router();
  const dataDir = path.resolve(options.rootDir, '.data');
  const cacheFile = safeResolveInDir(dataDir, 'image-finder-cache.json');
  const adminCredFile = safeResolveInDir(dataDir, 'image-finder-admin.json');

  const sessions = new Map<string, AdminSession>();
  const authHits = new Map<string, {count: number; resetAt: number}>();
  const firebaseTokenCache = new Map<string, {email: string; expiresAt: number}>();

  let firebaseWebApiKeyPromise: Promise<string> | null = null;
  const getFirebaseWebApiKey = (): Promise<string> => {
    if (firebaseWebApiKeyPromise) return firebaseWebApiKeyPromise;
    firebaseWebApiKeyPromise = (async () => {
      const envKey = (process.env.FIREBASE_API_KEY || '').trim();
      if (envKey) return envKey;
      try {
        const raw = await fs.readFile(
          path.resolve(options.rootDir, 'firebase-applet-config.json'),
          'utf8'
        );
        const parsed = JSON.parse(raw) as {apiKey?: string};
        return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
      } catch {
        return '';
      }
    })();
    return firebaseWebApiKeyPromise;
  };

  const getAdminEmail = () =>
    (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();

  const getEnvPasscode = () =>
    (process.env.IMAGE_FINDER_ADMIN_PASSCODE || '').trim();

  async function readClaimedCredential(): Promise<AdminCredentialFile | null> {
    try {
      const raw = await fs.readFile(adminCredFile, 'utf8');
      const parsed = JSON.parse(raw) as AdminCredentialFile;
      if (parsed?.salt && parsed?.hash) return parsed;
      return null;
    } catch {
      return null;
    }
  }

  function issueSession(actor: string): string {
    const now = Date.now();
    for (const [tok, sess] of sessions.entries()) {
      if (sess.expiresAt <= now) sessions.delete(tok);
    }
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, {actor, expiresAt: now + SESSION_TTL_MS});
    return token;
  }

  function checkAuthRateLimit(req: Request, res: Response): boolean {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const cur = authHits.get(key);
    if (!cur || cur.resetAt <= now) {
      authHits.set(key, {count: 1, resetAt: now + 5 * 60 * 1000});
      return true;
    }
    if (cur.count >= 15) {
      res.status(429).json({error: 'Too many sign-in attempts. Please wait a few minutes.'});
      return false;
    }
    cur.count++;
    return true;
  }

  async function verifyFirebaseAdminToken(idToken: string): Promise<string | null> {
    if (!idToken || idToken.length < 40 || idToken.length > 4096) return null;
    const now = Date.now();
    const cached = firebaseTokenCache.get(idToken);
    if (cached && cached.expiresAt > now) {
      return cached.email;
    }
    const apiKey = await getFirebaseWebApiKey();
    if (!apiKey) return null;
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({idToken}),
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        users?: Array<{email?: string; emailVerified?: boolean}>;
      };
      const user = data.users?.[0];
      const email = String(user?.email || '').trim().toLowerCase();
      if (!email || !user?.emailVerified) return null;
      if (email !== getAdminEmail()) return null;
      firebaseTokenCache.set(idToken, {email, expiresAt: now + 5 * 60 * 1000});
      return email;
    } catch {
      return null;
    }
  }

  async function verifyAdminBearerToken(authHeaderRaw: string): Promise<{ok: boolean; actor?: string}> {
    const authHeader = String(authHeaderRaw || '').trim();
    if (!authHeader.startsWith('Bearer ')) {
      return {ok: false};
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return {ok: false};
    }
    const sess = sessions.get(token);
    if (sess && sess.expiresAt > Date.now()) {
      return {ok: true, actor: sess.actor};
    }
    if (sess) sessions.delete(token);

    const fbEmail = await verifyFirebaseAdminToken(token);
    if (fbEmail) {
      return {ok: true, actor: fbEmail};
    }
    return {ok: false};
  }

  async function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const verified = await verifyAdminBearerToken(String(req.headers.authorization || ''));
    if (verified.ok) {
      return next();
    }
    return res.status(401).json({error: 'Invalid or expired admin session.'});
  }

  // Serialized state persistence
  let stateCache: ImageFinderPersistedState | null = null;
  let writeChain = Promise.resolve();

  async function loadState(): Promise<ImageFinderPersistedState> {
    if (stateCache) return stateCache;
    try {
      const raw = await fs.readFile(cacheFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ImageFinderPersistedState>;
      stateCache = {
        version: 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        found: parsed.found && typeof parsed.found === 'object' ? parsed.found : {},
        missing: parsed.missing && typeof parsed.missing === 'object' ? parsed.missing : {},
        scan: parsed.scan && typeof parsed.scan === 'object' ? parsed.scan : {},
      };
      return stateCache;
    } catch {
      stateCache = emptyState();
      return stateCache;
    }
  }

  async function persistState(nextState: ImageFinderPersistedState): Promise<void> {
    nextState.updatedAt = new Date().toISOString();
    stateCache = nextState;
    const payload = JSON.stringify(nextState, null, 2);
    writeChain = writeChain.then(async () => {
      await fs.mkdir(dataDir, {recursive: true});
      const tmpPath = safeResolveInDir(
        dataDir,
        `image-finder-cache.${process.pid}.${Date.now()}.tmp`
      );
      await fs.writeFile(tmpPath, payload, 'utf8');
      await fs.rename(tmpPath, cacheFile);
    });
    await writeChain;
  }

  // Cached compact catalogue loader (never dumps raw file to logs/prompt)
  let catalogueCache: {
    mtimeMs: number;
    manifestMtimeMs: number;
    updated: string;
    products: ImageFinderProduct[];
  } | null = null;

  async function loadCompactProducts(): Promise<{
    updated: string;
    products: ImageFinderProduct[];
  }> {
    const catPath = path.resolve(options.rootDir, 'public', 'catalogue.json');
    const manifestPath = path.resolve(options.rootDir, 'public', 'product-images.json');
    const [catStat, manifestStat] = await Promise.all([
      fs.stat(catPath),
      fs.stat(manifestPath).catch(() => null),
    ]);
    const manifestMtime = manifestStat?.mtimeMs ?? 0;

    if (
      catalogueCache &&
      catalogueCache.mtimeMs === catStat.mtimeMs &&
      catalogueCache.manifestMtimeMs === manifestMtime
    ) {
      return {updated: catalogueCache.updated, products: catalogueCache.products};
    }

    const [catRaw, manifestRaw] = await Promise.all([
      fs.readFile(catPath, 'utf8'),
      fs.readFile(manifestPath, 'utf8').catch(() => '{}'),
    ]);
    const catJson = JSON.parse(catRaw) as {
      updated?: string;
      shops?: Record<string, {items?: unknown[]}>;
    };
    const manifestJson = JSON.parse(manifestRaw) as {
      exact?: Record<string, string>;
    };
    const exactMap = manifestJson.exact || {};

    // Read category tags from lightweight split index/category chunks when available
    const categoryById = new Map<string, string>();
    try {
      const publicFiles = await fs.readdir(path.resolve(options.rootDir, 'public'));
      const catFiles = publicFiles.filter(
        (f) => f.startsWith('catalogue-cat-') && f.endsWith('.json')
      );
      for (const file of catFiles) {
        const chunkRaw = await fs.readFile(
          path.resolve(options.rootDir, 'public', file),
          'utf8'
        );
        const chunk = JSON.parse(chunkRaw) as {
          category?: string;
          items?: Array<{id?: string; category?: string}>;
        };
        for (const it of chunk.items || []) {
          if (it?.id) categoryById.set(it.id, it.category || chunk.category || 'other');
        }
      }
    } catch {
      // Optional enrichment only
    }

    const products: ImageFinderProduct[] = [];
    for (const [shopKeyRaw, shopObj] of Object.entries(catJson.shops || {})) {
      const shopKey = shopKeyRaw.toLowerCase() as ShopKey;
      if (!VALID_SHOPS.has(shopKey)) continue;
      const items = Array.isArray(shopObj?.items) ? shopObj.items : [];
      for (let idx = 0; idx < items.length; idx++) {
        const raw = items[idx];
        let name = '';
        let eans: string[] = [];
        let pageUrl = '';
        let itemImg = '';

        if (Array.isArray(raw)) {
          name = String(raw[0] || '').trim();
          itemImg = sanitizeUrlForPhase1(raw[4]);
        } else if (raw && typeof raw === 'object') {
          const rec = raw as Record<string, unknown>;
          name = String(rec.name || '').trim();
          if (Array.isArray(rec.eans)) {
            eans = rec.eans
              .map((e) => String(e || '').replace(/\D/g, ''))
              .filter((e) => isValidBarcode(e));
          }
          pageUrl = isHttpOrHttpsUrl(rec.url as string) ? String(rec.url).trim() : '';
          itemImg =
            sanitizeUrlForPhase1(rec.image) ||
            sanitizeUrlForPhase1(rec.image_web) ||
            sanitizeUrlForPhase1(rec.image_url);
        }

        if (!name) continue;
        const id = `${shopKey}-${idx}`;
        const manifestImg = itemImg
          ? ''
          : sanitizeUrlForPhase1(exactMap[makeManifestKey(shopKey, name)]);
        const originalUrl = itemImg || manifestImg;
        const {brand, size} = extractBrandAndSize(name);
        const barcode = extractBarcode({eans, name, pageUrl, originalUrl});

        products.push({
          id,
          store: shopKey,
          name,
          brand,
          size,
          barcode,
          eans,
          category: categoryById.get(id) || 'other',
          originalUrl,
          pageUrl,
        });
      }
    }

    const updated = typeof catJson.updated === 'string' ? catJson.updated : '';
    catalogueCache = {
      mtimeMs: catStat.mtimeMs,
      manifestMtimeMs: manifestMtime,
      updated,
      products,
    };
    return {updated, products};
  }

  // ---- Auth Routes ----
  router.get('/auth/status', async (_req, res) => {
    const envConfigured = Boolean(getEnvPasscode());
    const claimed = envConfigured ? null : await readClaimedCredential();
    res.json({
      envConfigured,
      claimed: Boolean(claimed),
      needsClaim: false,
      adminEmailHint: '',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  router.post('/auth/claim', async (req, res) => {
    if (!checkAuthRateLimit(req, res)) return;
    if (getEnvPasscode()) {
      return res.status(409).json({
        error: 'Admin passcode is already configured via environment settings.',
      });
    }
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const verifiedAdmin = bearerToken
      ? await verifyFirebaseAdminToken(bearerToken)
      : null;
    if (!verifiedAdmin) {
      return res.status(403).json({
        error:
          'Sign in with the admin Google account first, or set IMAGE_FINDER_ADMIN_PASSCODE in server environment settings.',
      });
    }
    const existing = await readClaimedCredential();
    if (existing) {
      return res.status(409).json({
        error: 'Admin passcode has already been claimed. Please sign in.',
      });
    }
    const passcode = String(req.body?.passcode || '').trim();
    if (passcode.length < 8 || passcode.length > 128) {
      return res
        .status(400)
        .json({error: 'Choose a passcode between 8 and 128 characters.'});
    }
    const salt = randomBytes(16).toString('hex');
    const hash = hashPasscode(passcode, salt).toString('hex');
    const record: AdminCredentialFile = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    try {
      await fs.mkdir(dataDir, {recursive: true});
      await fs.writeFile(adminCredFile, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch {
      return res.status(409).json({
        error: 'Admin passcode has already been claimed. Please sign in.',
      });
    }
    const token = issueSession('admin-passcode');
    return res.json({token, expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000)});
  });

  router.post('/auth/login', async (req, res) => {
    if (!checkAuthRateLimit(req, res)) return;
    const passcode = String(req.body?.passcode || '').trim();
    if (!passcode) {
      return res.status(400).json({error: 'Passcode is required.'});
    }
    const envPasscode = getEnvPasscode();
    if (envPasscode) {
      if (!constantTimeStringEqual(passcode, envPasscode)) {
        return res.status(401).json({error: 'Incorrect admin passcode.'});
      }
      const token = issueSession('admin-env');
      return res.json({token, expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000)});
    }
    const claimed = await readClaimedCredential();
    if (!claimed) {
      return res
        .status(409)
        .json({error: 'No admin passcode set yet. Create one first.'});
    }
    const expected = Buffer.from(claimed.hash, 'hex');
    const actual = hashPasscode(passcode, claimed.salt);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return res.status(401).json({error: 'Incorrect admin passcode.'});
    }
    const token = issueSession('admin-passcode');
    return res.json({token, expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000)});
  });

  router.post('/auth/logout', (req, res) => {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.startsWith('Bearer ')) {
      sessions.delete(authHeader.slice(7).trim());
    }
    res.json({ok: true});
  });

  // ---- Protected Admin Routes ----
  router.get('/products', requireAdmin, async (req, res) => {
    try {
      const {updated, products} = await loadCompactProducts();
      const storeFilter = String(req.query.store || 'all').toLowerCase().trim();
      const searchQ = String(req.query.q || '').toLowerCase().trim();
      const onlyNoUrl = String(req.query.onlyNoUrl || '') === '1';

      const storeCounts: Record<string, number> = {};
      let totalWithoutUrl = 0;
      for (const p of products) {
        storeCounts[p.store] = (storeCounts[p.store] || 0) + 1;
        if (!p.originalUrl) totalWithoutUrl++;
      }

      const filtered = products.filter((p) => {
        if (storeFilter !== 'all' && p.store !== storeFilter) return false;
        if (onlyNoUrl && p.originalUrl) return false;
        if (searchQ) {
          const hay = `${p.name} ${p.id} ${p.barcode}`.toLowerCase();
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      });

      return res.json({
        updated,
        totalCatalogue: products.length,
        totalWithoutUrl,
        storeCounts,
        matchedCount: filtered.length,
        products: filtered,
      });
    } catch (err) {
      console.error('Image Finder products load error:', err);
      return res.status(500).json({error: 'Failed to load catalogue products.'});
    }
  });

  router.get('/state', requireAdmin, async (_req, res) => {
    try {
      const state = await loadState();
      return res.json(state);
    } catch {
      return res.status(500).json({error: 'Failed to read Image Finder cache.'});
    }
  });

  router.post('/save', requireAdmin, async (req, res) => {
    try {
      const state = await loadState();
      const body = req.body as {
        found?: Record<string, ImageFinderFoundEntry>;
        missing?: Record<string, ImageFinderMissingEntry>;
        scan?: Record<string, ImageFinderScanEntry>;
        removeMissingIds?: string[];
        reset?: 'all' | 'missing' | 'scan';
      };

      if (body?.reset === 'all') {
        await persistState(emptyState());
        return res.json({ok: true, foundCount: 0, missingCount: 0, scanCount: 0});
      }
      if (body?.reset === 'missing') {
        state.missing = {};
      }
      if (body?.reset === 'scan') {
        state.scan = {};
      }

      const validSources = new Set([
        'original-no-referrer',
        'store-og-image',
        'gemini-search',
        'open-food-facts',
        'sa-retailer-search',
      ]);
      const validConf = new Set(['high', 'medium', 'low']);

      if (body?.found && typeof body.found === 'object') {
        for (const [id, entry] of Object.entries(body.found)) {
          if (!id || id.length > 120 || !entry?.imageUrl) continue;
          if (isRejectedImageUrl(entry.imageUrl).rejected) continue;
          const safeSource = validSources.has(String(entry.source))
            ? entry.source
            : 'gemini-search';
          const safeConf = validConf.has(String(entry.confidence))
            ? entry.confidence
            : 'low';
          state.found[id] = {
            imageUrl: String(entry.imageUrl).trim(),
            source: safeSource,
            confidence: safeConf,
            ...(entry.sourcePage && isHttpOrHttpsUrl(entry.sourcePage)
              ? {sourcePage: entry.sourcePage.trim()}
              : {}),
            ...(typeof entry.width === 'number' ? {width: entry.width} : {}),
            ...(typeof entry.height === 'number' ? {height: entry.height} : {}),
            ...(typeof entry.mimeType === 'string' ? {mimeType: entry.mimeType} : {}),
            foundAt: entry.foundAt || new Date().toISOString(),
          };
          delete state.missing[id];
        }
      }

      if (body?.missing && typeof body.missing === 'object') {
        for (const [id, entry] of Object.entries(body.missing)) {
          if (!id || id.length > 120 || !entry?.name) continue;
          if (state.found[id]) continue;
          state.missing[id] = {
            productId: id,
            store: entry.store,
            name: String(entry.name).slice(0, 240),
            ...(entry.brand ? {brand: String(entry.brand).slice(0, 120)} : {}),
            ...(entry.size ? {size: String(entry.size).slice(0, 60)} : {}),
            ...(entry.barcode ? {barcode: String(entry.barcode).slice(0, 20)} : {}),
            ...(entry.originalUrl ? {originalUrl: String(entry.originalUrl).slice(0, 1000)} : {}),
            ...(entry.pageUrl ? {pageUrl: String(entry.pageUrl).slice(0, 1000)} : {}),
            reason: String(entry.reason || 'Not found').slice(0, 240),
            attempts: Array.isArray(entry.attempts)
              ? entry.attempts.map((a) => String(a).slice(0, 80)).slice(0, 12)
              : [],
            checkedAt: entry.checkedAt || new Date().toISOString(),
          };
        }
      }

      if (Array.isArray(body?.removeMissingIds)) {
        for (const id of body.removeMissingIds) {
          delete state.missing[String(id)];
        }
      }

      if (body?.scan && typeof body.scan === 'object') {
        for (const [id, entry] of Object.entries(body.scan)) {
          if (!id || id.length > 120 || !entry?.status) continue;
          state.scan[id] = {
            status: entry.status,
            ...(entry.url ? {url: String(entry.url).slice(0, 1000)} : {}),
            ...(typeof entry.width === 'number' ? {width: entry.width} : {}),
            ...(typeof entry.height === 'number' ? {height: entry.height} : {}),
            ...(entry.reason ? {reason: String(entry.reason).slice(0, 180)} : {}),
            scannedAt: entry.scannedAt || new Date().toISOString(),
          };
        }
      }

      await persistState(state);
      return res.json({
        ok: true,
        updatedAt: state.updatedAt,
        foundCount: Object.keys(state.found).length,
        missingCount: Object.keys(state.missing).length,
        scanCount: Object.keys(state.scan).length,
      });
    } catch (err) {
      console.error('Image Finder save error:', err);
      return res.status(500).json({error: 'Failed to save Image Finder state.'});
    }
  });

  // Step 2b: Fetch product's store page & extract og:image / image meta tags / JSON-LD
  router.post('/og-image', requireAdmin, async (req, res) => {
    const pageUrl = String(req.body?.pageUrl || '').trim();
    if (!pageUrl || !isHttpOrHttpsUrl(pageUrl)) {
      return res.status(400).json({error: 'Valid product pageUrl is required.'});
    }
    try {
      const {response, finalUrl} = await safeFetchWithSsrfCheck(pageUrl, {
        requireRetailerAllowlist: true,
        timeoutMs: 7000,
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      });
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        if (retryAfter) res.setHeader('Retry-After', retryAfter);
        return res.status(429).json({error: 'Store page rate-limited (429).', retryAfter});
      }
      if (!response.ok) {
        return res.json({candidates: [], finalUrl, status: response.status});
      }
      const bytes = await readBoundedBytes(response, 800_000);
      const html = new TextDecoder('utf-8', {fatal: false}).decode(bytes);
      const candidates = extractMetaImageCandidates(html, finalUrl).slice(0, 8);
      return res.json({candidates, finalUrl, status: response.status});
    } catch (err) {
      return res.json({
        candidates: [],
        error: sanitizePublicErrorMessage(err, 'Failed to fetch product page.'),
      });
    }
  });

  // Step 2d: Search by barcode/EAN on Open Food Facts (free, no API key)
  router.post('/openfoodfacts', requireAdmin, async (req, res) => {
    const rawBarcode = String(req.body?.barcode || '').replace(/\D/g, '');
    if (!isValidBarcode(rawBarcode)) {
      return res.status(400).json({error: 'Valid 8-14 digit barcode/EAN is required.'});
    }
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(rawBarcode)}.json?fields=product_name,brands,image_url,image_front_url,selected_images`;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent': 'GroceryBuddyZA-ImageFinder/1.0 (contact: simphiwe@grocerybuddyza.co.za)',
          Accept: 'application/json',
        },
      });
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after') || '10';
        res.setHeader('Retry-After', retryAfter);
        return res.status(429).json({error: 'Open Food Facts rate-limited (429).', retryAfter});
      }
      if (!response.ok) {
        return res.json({found: false, candidates: [], barcode: rawBarcode});
      }
      const data = (await response.json()) as {
        status?: number;
        product?: {
          product_name?: string;
          brands?: string;
          image_front_url?: string;
          image_url?: string;
          selected_images?: {
            front?: {display?: Record<string, string>};
          };
        };
      };
      if (data.status !== 1 || !data.product) {
        return res.json({found: false, candidates: [], barcode: rawBarcode});
      }
      const p = data.product;
      const rawUrls = [
        p.image_front_url,
        p.image_url,
        ...(p.selected_images?.front?.display
          ? Object.values(p.selected_images.front.display)
          : []),
      ];
      const candidates = Array.from(
        new Set(
          rawUrls
            .filter((u): u is string => typeof u === 'string' && !isRejectedImageUrl(u).rejected)
            .map((u) => u.trim())
        )
      ).slice(0, 6);

      return res.json({
        found: candidates.length > 0,
        barcode: rawBarcode,
        productName: p.product_name || '',
        sourcePage: `https://world.openfoodfacts.org/product/${encodeURIComponent(rawBarcode)}`,
        candidates,
      });
    } catch (err) {
      return res.json({
        found: false,
        candidates: [],
        barcode: rawBarcode,
        error: sanitizePublicErrorMessage(err, 'Open Food Facts lookup failed.'),
      });
    }
  });

  // Step 2c (product search) & Step 2e (other SA retailers) via Gemini + Google Search grounding
  router.post('/gemini-search', requireAdmin, async (req, res) => {
    const ai = options.createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
        code: 'NO_API_KEY',
      });
    }
    const name = String(req.body?.name || '').trim().slice(0, 220);
    const store = String(req.body?.store || '').trim().toLowerCase().slice(0, 40);
    const brand = String(req.body?.brand || '').trim().slice(0, 100);
    const size = String(req.body?.size || '').trim().slice(0, 60);
    const barcode = String(req.body?.barcode || '').replace(/\D/g, '').slice(0, 14);
    const mode = req.body?.mode === 'sa-retailers' ? 'sa-retailers' : 'product';

    if (!name) {
      return res.status(400).json({error: 'Product name is required.'});
    }

    const otherRetailers = [
      {key: 'checkers', label: 'Checkers (checkers.co.za)'},
      {key: 'pnp', label: 'Pick n Pay (pnp.co.za)'},
      {key: 'makro', label: 'Makro (makro.co.za)'},
      {key: 'woolworths', label: 'Woolworths (woolworths.co.za)'},
      {key: 'shoprite', label: 'Shoprite (shoprite.co.za)'},
    ]
      .filter((r) => r.key !== store)
      .map((r) => r.label)
      .join(', ');

    const details = [
      `Product name: ${name}`,
      brand ? `Brand: ${brand}` : '',
      size ? `Size/pack: ${size}` : '',
      barcode ? `Barcode/EAN: ${barcode}` : '',
      store ? `Original store: ${store}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const prompt =
      mode === 'sa-retailers'
        ? `Find a real direct product photo URL (jpg, png, or webp, at least 150x150) for this exact South African grocery item on one of these OTHER South African retailers: ${otherRetailers}.\nDo NOT return store logos, placeholders, "image coming soon" images, SVGs, or GitHub URLs.\nIf you find the retailer's product page URL, include it in sourcePage even if the image URL is uncertain.\n${details}\nRespond with JSON ONLY (no markdown, no explanation):\n{"imageUrl":"...","sourcePage":"...","confidence":"high|medium|low"}\nUse empty string "" if none found.`
        : `Find a real direct product photo URL (jpg, png, or webp, at least 150x150) for this exact South African grocery product.\nPrefer official retailer CDN or manufacturer product photos. Never invent or guess URLs. Do NOT return logos, placeholders, "image coming soon" images, SVGs, or GitHub URLs.\n${details}\nRespond with JSON ONLY (no markdown, no explanation):\n{"imageUrl":"...","sourcePage":"...","confidence":"high|medium|low"}\nUse empty string "" if none found.`;

    let lastErr: unknown;
    for (const model of options.modelNames) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            tools: [{googleSearch: {}}],
          },
        });
        const text = response.text || '';
        const parsed = parseGeminiImageJson(text);

        // Extract grounded source web URLs from Google Search metadata
        const groundingChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const groundedPages: Array<{uri: string; title: string}> = [];
        for (const chunk of groundingChunks) {
          const web = (chunk as {web?: {uri?: string; title?: string}})?.web;
          if (web?.uri && isHttpOrHttpsUrl(web.uri)) {
            groundedPages.push({
              uri: web.uri,
              title: String(web.title || '').slice(0, 120),
            });
          }
        }

        // Collect candidate image URLs: Gemini's direct imageUrl first, plus og:image from allowlisted sourcePage if needed
        const candidates: Array<{
          imageUrl: string;
          sourcePage: string;
          confidence: 'high' | 'medium' | 'low';
        }> = [];
        const seen = new Set<string>();

        if (parsed?.imageUrl && !isRejectedImageUrl(parsed.imageUrl).rejected) {
          seen.add(parsed.imageUrl);
          candidates.push({
            imageUrl: parsed.imageUrl,
            sourcePage: parsed.sourcePage || groundedPages[0]?.uri || '',
            confidence: parsed.confidence,
          });
        }

        const pagesToProbe = [
          parsed?.sourcePage || '',
          ...groundedPages.map((g) => g.uri),
        ]
          .filter((u) => {
            if (!isHttpOrHttpsUrl(u)) return false;
            try {
              return isAllowedRetailerHost(new URL(u).hostname);
            } catch {
              return false;
            }
          })
          .slice(0, 2);

        for (const pageUrl of pagesToProbe) {
          try {
            const {response: pageRes, finalUrl} = await safeFetchWithSsrfCheck(pageUrl, {
              requireRetailerAllowlist: true,
              timeoutMs: 5000,
              accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            });
            if (!pageRes.ok) continue;
            const bytes = await readBoundedBytes(pageRes, 600_000);
            const html = new TextDecoder('utf-8', {fatal: false}).decode(bytes);
            const metaImgs = extractMetaImageCandidates(html, finalUrl).slice(0, 3);
            for (const img of metaImgs) {
              if (!seen.has(img)) {
                seen.add(img);
                candidates.push({
                  imageUrl: img,
                  sourcePage: finalUrl,
                  confidence: parsed?.confidence || 'medium',
                });
              }
            }
          } catch {
            // Skip unreachable retailer pages quietly
          }
        }

        return res.json({
          model,
          mode,
          raw: parsed,
          candidates,
          groundedPages: groundedPages.slice(0, 5),
        });
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/404|NOT_FOUND/i.test(msg)) continue;
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          res.setHeader('Retry-After', '30');
          return res.status(429).json({
            error: 'Gemini rate limit reached (429). Waiting before retrying.',
            code: 'RATE_LIMITED',
          });
        }
        if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
          return res.status(403).json({
            error: 'Gemini API key permission error. Check Settings > Secrets.',
            code: 'AUTH_ERROR',
          });
        }
        if (/503|UNAVAILABLE|overloaded/i.test(msg)) {
          continue;
        }
        break;
      }
    }

    const message = sanitizePublicErrorMessage(lastErr, 'Gemini search failed.');
    return res.status(502).json({error: message});
  });

  // Step 3: Strict server-side candidate image validation (jpg/png/webp, magic bytes, >= 150x150, no logos/placeholders)
  router.post('/validate-image', requireAdmin, async (req, res) => {
    const candidateUrl = String(req.body?.url || '').trim();
    const requireExtension = Boolean(req.body?.requireExtension);

    const rejectCheck = isRejectedImageUrl(candidateUrl);
    if (rejectCheck.rejected) {
      return res.json({valid: false, reason: rejectCheck.reason});
    }
    if (requireExtension && !hasDirectImageExtension(candidateUrl)) {
      return res.json({
        valid: false,
        reason: 'URL does not end with a .jpg, .png, or .webp extension',
      });
    }

    try {
      const {response, finalUrl} = await safeFetchWithSsrfCheck(candidateUrl, {
        requireRetailerAllowlist: false,
        timeoutMs: 6500,
        accept: 'image/webp,image/png,image/jpeg,*/*;q=0.1',
      });
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        if (retryAfter) res.setHeader('Retry-After', retryAfter);
        return res.status(429).json({valid: false, reason: 'Rate limited (429)', retryAfter});
      }
      if (!response.ok) {
        return res.json({valid: false, reason: `HTTP ${response.status}`});
      }
      const finalReject = isRejectedImageUrl(finalUrl);
      if (finalReject.rejected) {
        return res.json({valid: false, reason: finalReject.reason});
      }

      const contentType = response.headers.get('content-type') || '';
      const headerMime = isAllowedImageMimeType(contentType);
      if (!headerMime) {
        try {
          await response.body?.cancel();
        } catch {
          // ignore
        }
        return res.json({
          valid: false,
          reason: `Not a jpg/png/webp image (${contentType.split(';', 1)[0] || 'unknown'})`,
        });
      }

      // Read header bytes (up to 192 KB) to confirm real magic bytes & pixel dimensions
      const bytes = await readBoundedBytes(response, 196_608);
      if (bytes.byteLength < 64) {
        return res.json({valid: false, reason: 'Image file too small / empty'});
      }
      const dims = parseImageDimensions(bytes);
      if (!dims) {
        return res.json({
          valid: false,
          reason: 'Could not verify JPEG/PNG/WebP image header (not a valid image file)',
        });
      }
      if (dims.width < MIN_IMAGE_DIMENSION || dims.height < MIN_IMAGE_DIMENSION) {
        return res.json({
          valid: false,
          width: dims.width,
          height: dims.height,
          mimeType: dims.mimeType,
          reason: `Too small (${dims.width}x${dims.height}, minimum ${MIN_IMAGE_DIMENSION}x${MIN_IMAGE_DIMENSION})`,
        });
      }
      // Guard extreme banner aspect ratios (likely store header/logo strip)
      const aspect = Math.max(dims.width / dims.height, dims.height / dims.width);
      if (aspect > 4.5) {
        return res.json({
          valid: false,
          width: dims.width,
          height: dims.height,
          mimeType: dims.mimeType,
          reason: `Banner/logo aspect ratio (${dims.width}x${dims.height})`,
        });
      }

      return res.json({
        valid: true,
        width: dims.width,
        height: dims.height,
        mimeType: dims.mimeType,
        finalUrl,
        hasDirectExt: hasDirectImageExtension(finalUrl),
      });
    } catch (err) {
      return res.json({
        valid: false,
        reason: sanitizePublicErrorMessage(err, 'Validation request failed.'),
      });
    }
  });

  // Step 4 & 6: Server-side JSON downloads for image-found.json and image-missing.json
  router.get('/export/found', requireAdmin, async (_req, res) => {
    const state = await loadState();
    const payload = buildFoundExportPayload(state.found);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="image-found.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  router.get('/export/missing', requireAdmin, async (_req, res) => {
    const state = await loadState();
    const payload = buildMissingExportPayload(state.missing);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="image-missing.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  return Object.assign(router, {verifyAdminBearerToken});
}
