import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import {
  applyAnalyticsEventToDay,
  buildMetricsSummary,
  getJhbDayKey,
  validateAnalyticsIngestPayload,
  type AnalyticsDayRecord,
} from '../src/lib/analyticsCore';

interface AnalyticsRouterOptions {
  rootDir: string;
  verifyAdminBearerToken: (authHeaderRaw: string) => Promise<{ok: boolean; actor?: string}>;
  rateLimit: (
    max: number,
    windowMs: number,
    opts?: {bucket?: string; message?: string}
  ) => express.RequestHandler;
}

const MAX_STORED_DAYS = 120;

export function createAnalyticsRouter(options: AnalyticsRouterOptions) {
  const router = express.Router();
  const dataFile = path.resolve(options.rootDir, 'data', 'analytics-daily.json');

  let loaded = false;
  let recordsByDay: Record<string, AnalyticsDayRecord> = {};
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  async function ensureLoaded(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      const raw = await fs.readFile(dataFile, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, AnalyticsDayRecord>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        recordsByDay = parsed;
      }
    } catch {
      recordsByDay = {};
    }
  }

  function pruneOldDays(): void {
    const keys = Object.keys(recordsByDay).sort();
    if (keys.length <= MAX_STORED_DAYS) return;
    const toDrop = keys.slice(0, keys.length - MAX_STORED_DAYS);
    for (const k of toDrop) {
      delete recordsByDay[k];
    }
  }

  function scheduleSave(): void {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      pruneOldDays();
      const snapshot = JSON.stringify(recordsByDay);
      void (async () => {
        try {
          await fs.mkdir(path.dirname(dataFile), {recursive: true});
          const tmp = `${dataFile}.tmp`;
          await fs.writeFile(tmp, snapshot, 'utf8');
          await fs.rename(tmp, dataFile);
        } catch {
          // Non-fatal; counters stay in memory until next flush
        }
      })();
    }, 1000);
  }

  // POST /api/e — cookieless, no IP stored, no account id stored
  router.post(
    '/e',
    options.rateLimit(120, 60_000, {bucket: 'analytics-e'}),
    express.json({limit: '4kb'}),
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const validated = validateAnalyticsIngestPayload(req.body, getJhbDayKey());
      if (!validated.ok) {
        return res.status(400).json({error: validated.error});
      }
      await ensureLoaded();
      const {day} = validated.payload;
      recordsByDay[day] = applyAnalyticsEventToDay(recordsByDay[day], validated.payload);
      scheduleSave();
      return res.status(202).json({ok: true});
    }
  );

  // GET /api/admin/metrics — admin-gated identically to /api/admin/status
  router.get(
    '/admin/metrics',
    options.rateLimit(30, 60_000, {bucket: 'admin-metrics'}),
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const verified = await options.verifyAdminBearerToken(
        String(req.headers.authorization || '')
      );
      if (!verified.ok) {
        return res.status(403).json({error: 'Admin access required.'});
      }
      await ensureLoaded();
      const rawDays = Number(req.query.days || 30);
      const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(90, Math.floor(rawDays))) : 30;
      const summary = buildMetricsSummary(recordsByDay, days, getJhbDayKey());
      return res.json(summary);
    }
  );

  return router;
}
