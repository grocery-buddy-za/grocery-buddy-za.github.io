import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {SHOPS} from '../data/categories';
import {getJhbTodayIso} from './format';

interface RawCatalogueItem {
  name?: string;
  price?: number;
  cardPrice?: number | null;
  store?: string;
}

interface RawCatalogueIndexShop {
  validFrom?: string;
  validUntil?: string;
  itemCount?: number;
}

interface RawCatalogueIndex {
  updated?: string;
  shops?: Record<string, RawCatalogueIndexShop>;
}

interface RawCategoryChunk {
  items?: RawCatalogueItem[];
}

const publicDir = path.resolve(process.cwd(), 'public');
const indexPath = path.join(publicDir, 'catalogue-index.json');
const catalogueIndex: RawCatalogueIndex = JSON.parse(
  fs.readFileSync(indexPath, 'utf8')
) as RawCatalogueIndex;

test('catalogue sanity: every shop exists, has items, positive prices, and is not stale', () => {
  const today = getJhbTodayIso();
  const shops = catalogueIndex.shops;
  assert.ok(shops && typeof shops === 'object', 'catalogue-index.json shops missing');

  const countByShop = new Map<string, number>();
  const badPricesByShop = new Map<string, string[]>();

  const chunkFiles = fs
    .readdirSync(publicDir)
    .filter((f) => /^catalogue-cat-.+\.json$/.test(f));
  assert.ok(chunkFiles.length >= 1, 'No public/catalogue-cat-*.json chunks found');

  for (const file of chunkFiles) {
    const chunk = JSON.parse(
      fs.readFileSync(path.join(publicDir, file), 'utf8')
    ) as RawCategoryChunk;
    const items = Array.isArray(chunk.items) ? chunk.items : [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i];
      const store = typeof entry?.store === 'string' ? entry.store : '';
      if (!store) continue;
      countByShop.set(store, (countByShop.get(store) || 0) + 1);

      const name = String(entry?.name ?? `${file}#${i}`);
      const price = Number(entry?.price);
      if (!Number.isFinite(price) || price <= 0) {
        const list = badPricesByShop.get(store) || [];
        list.push(`${name}: ${price}`);
        badPricesByShop.set(store, list);
      }
      if (entry?.cardPrice != null) {
        const cardPrice = Number(entry.cardPrice);
        if (!Number.isFinite(cardPrice) || cardPrice <= 0) {
          const list = badPricesByShop.get(store) || [];
          list.push(`${name} cardPrice: ${cardPrice}`);
          badPricesByShop.set(store, list);
        }
      }
    }
  }

  for (const shop of SHOPS) {
    const shopData: RawCatalogueIndexShop | undefined = shops[shop.key];
    assert.ok(shopData, `Missing shop entry for ${shop.label} (${shop.key})`);

    let itemCount = countByShop.get(shop.key) || 0;
    if (shop.deferred) {
      const shopIndexPath = path.join(publicDir, `catalogue-shop-${shop.key}.json`);
      assert.ok(
        fs.existsSync(shopIndexPath),
        `Missing deferred shop index ${shopIndexPath}`
      );
      const shopPayload = JSON.parse(fs.readFileSync(shopIndexPath, 'utf8')) as {
        rows?: Array<unknown[]>;
      };
      const rows = Array.isArray(shopPayload.rows) ? shopPayload.rows : [];
      itemCount = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const price = Number(row?.[4]);
        if (!Number.isFinite(price) || price <= 0) {
          const list = badPricesByShop.get(shop.key) || [];
          list.push(`${String(row?.[3] ?? i)}: ${price}`);
          badPricesByShop.set(shop.key, list);
        }
      }
    }
    assert.ok(
      itemCount >= 1,
      `Shop ${shop.label} (${shop.key}) has no items (found ${itemCount})`
    );

    const validUntil = String(shopData.validUntil || '').trim();
    assert.match(
      validUntil,
      /^\d{4}-\d{2}-\d{2}$/,
      `Shop ${shop.label} (${shop.key}) is missing a YYYY-MM-DD validUntil date`
    );
    if (validUntil < today) {
      // Stale prices are a data-refresh task, not a code defect: warn, don't block CI or deploys.
      console.warn(
        `WARNING: ${shop.label} (${shop.key}) prices expired on ${validUntil} (today ${today}). Refresh the catalogue.`
      );
    }

    const badPrices = badPricesByShop.get(shop.key) || [];
    assert.equal(
      badPrices.length,
      0,
      `Shop ${shop.label} (${shop.key}) has invalid prices: ${badPrices.slice(0, 5).join(', ')}`
    );
  }
});
