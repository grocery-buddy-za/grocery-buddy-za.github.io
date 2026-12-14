import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {SHOPS} from '../data/categories';
import {getJhbTodayIso} from './format';

type RawCatalogueEntry = Record<string, unknown> | [string, number, ...unknown[]];

interface RawCatalogueShop {
  validFrom?: string;
  validUntil?: string;
  items?: RawCatalogueEntry[];
}

interface RawCatalogueFile {
  updated?: string;
  shops?: Record<string, RawCatalogueShop>;
}

const cataloguePath = path.resolve(process.cwd(), 'public/catalogue.json');
const catalogue: RawCatalogueFile = JSON.parse(
  fs.readFileSync(cataloguePath, 'utf8')
) as RawCatalogueFile;

test('catalogue sanity: every shop exists, has items, positive prices, and is not stale', () => {
  const today = getJhbTodayIso();
  const shops: Record<string, RawCatalogueShop> | undefined = catalogue.shops;
  assert.ok(shops && typeof shops === 'object', 'catalogue.shops missing');

  for (const shop of SHOPS) {
    const shopData: RawCatalogueShop | undefined = shops[shop.key];
    assert.ok(shopData, `Missing shop entry for ${shop.label} (${shop.key})`);

    const items: RawCatalogueEntry[] = Array.isArray(shopData.items) ? shopData.items : [];
    assert.ok(
      items.length >= 1,
      `Shop ${shop.label} (${shop.key}) has no items (found ${items.length})`
    );

    const validUntil: string =
      typeof shopData.validUntil === 'string' ? shopData.validUntil.trim() : '';
    assert.match(
      validUntil,
      /^\d{4}-\d{2}-\d{2}$/,
      `Shop ${shop.label} (${shop.key}) is missing a YYYY-MM-DD validUntil date`
    );
    assert.ok(
      validUntil >= today,
      `Shop ${shop.label} (${shop.key}) is stale: validUntil ${validUntil} is before today (${today})`
    );

    const badPrices: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i];
      const name = Array.isArray(entry)
        ? String(entry[0] ?? `item #${i}`)
        : String(entry?.name ?? `item #${i}`);
      const price = Array.isArray(entry) ? Number(entry[1]) : Number(entry?.price);
      if (!Number.isFinite(price) || price <= 0) {
        badPrices.push(`${name}: ${price}`);
      }
      if (!Array.isArray(entry) && entry?.cardPrice != null) {
        const cardPrice = Number(entry.cardPrice);
        if (!Number.isFinite(cardPrice) || cardPrice <= 0) {
          badPrices.push(`${name} cardPrice: ${cardPrice}`);
        }
      }
    }

    assert.equal(
      badPrices.length,
      0,
      `Shop ${shop.label} (${shop.key}) has non-positive prices: ${badPrices.slice(0, 5).join(', ')}`
    );
  }
});
