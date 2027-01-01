import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = '3000';
const BASE_URL = `http://127.0.0.1:${PORT}`;
const FALLBACK_URL = 'https://grocerybuddyza.co.za/store-catalogues.json';
const OUTPUT_PATH = path.resolve(process.cwd(), 'public/store-catalogues.json');
const HEALTH_TIMEOUT_MS = 60_000;
const HEALTH_POLL_MS = 1_000;
const REFRESH_TIMEOUT_MS = 180_000;
const FALLBACK_TIMEOUT_MS = 30_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function filterCatalogues(raw) {
  if (!raw || !Array.isArray(raw.catalogues)) return null;
  const catalogues = [];
  for (const entry of raw.catalogues) {
    if (!entry || typeof entry !== 'object') continue;
    const flyers = Array.isArray(entry.flyers)
      ? entry.flyers.filter(
          (flyer) =>
            flyer &&
            typeof flyer.image === 'string' &&
            flyer.image.startsWith('https://')
        )
      : [];
    if (flyers.length === 0) continue;
    catalogues.push({...entry, flyers});
  }
  if (catalogues.length === 0) return null;
  return {...raw, catalogues};
}

async function waitForHealth(deadlineMs) {
  while (Date.now() < deadlineMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) return true;
    } catch {
      // Server not ready yet
    }
    await sleep(HEALTH_POLL_MS);
  }
  return false;
}

async function fetchFromLocalServer() {
  const child = spawn('node', ['server.js'], {
    env: {...process.env, NODE_ENV: 'production', PORT},
    stdio: 'ignore',
  });

  const killServer = () => {
    try {
      if (child.exitCode === null && !child.killed) {
        child.kill('SIGTERM');
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  try {
    const healthy = await waitForHealth(Date.now() + HEALTH_TIMEOUT_MS);
    if (!healthy) {
      console.warn('fetch-flyers: server health check timed out after 60s');
      return null;
    }
    const res = await fetch(`${BASE_URL}/api/store-catalogues?refresh=1`, {
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`fetch-flyers: local API returned HTTP ${res.status}`);
      return null;
    }
    return filterCatalogues(await res.json());
  } catch (err) {
    console.warn(`fetch-flyers: local fetch failed: ${err?.message || err}`);
    return null;
  } finally {
    killServer();
  }
}

async function fetchFallback() {
  try {
    const res = await fetch(FALLBACK_URL, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`fetch-flyers: fallback returned HTTP ${res.status}`);
      return null;
    }
    return filterCatalogues(await res.json());
  } catch (err) {
    console.warn(`fetch-flyers: fallback failed: ${err?.message || err}`);
    return null;
  }
}

async function main() {
  try {
    let data = await fetchFromLocalServer();
    if (!data) {
      data = await fetchFallback();
    }
    if (data && data.catalogues.length > 0) {
      fs.mkdirSync(path.dirname(OUTPUT_PATH), {recursive: true});
      fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      for (const entry of data.catalogues) {
        const label = entry.storeKey || entry.store || 'unknown';
        console.log(`${label}: ${entry.flyers.length} flyer(s)`);
      }
    } else {
      console.warn('fetch-flyers: no flyers with https images found');
    }
  } catch (err) {
    console.warn(`fetch-flyers: unexpected error: ${err?.message || err}`);
  } finally {
    process.exit(0);
  }
}

void main();
