import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CATALOGUE_SHOPS, mergeCatalogueDir} from '../../scripts/merge-catalogue.mjs';
import {syncCatalogueImages} from '../../scripts/sync-catalogue-images.mjs';

const SAMPLE_CLICKS_CONTEXT_URL =
  'https://clicks.co.za/medias/?context=bWFzdGVyfHByb2R1Y3QtaW1hZ2VzfDI1MjgyfGltYWdlL2pwZWd8YWJj';
const SAMPLE_EXISTING_BUCKET_URL =
  'https://pub-68ada4a1b5094bbe9709740628f15c68.r2.dev/clicks/571c0992cad70a87.webp';

test('syncCatalogueImages adds missing Clicks ?context= URLs, keeps existing bucket URLs, updates split manifests, and is idempotent', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-sync-images-'));
  try {
    const shopsDir = path.join(tmpDir, 'data', 'catalogue');
    const publicDir = path.join(tmpDir, 'public');
    fs.mkdirSync(shopsDir, {recursive: true});
    fs.mkdirSync(publicDir, {recursive: true});

    fs.writeFileSync(
      path.join(shopsDir, 'clicks.json'),
      JSON.stringify({
        validFrom: '2026-12-21',
        validUntil: '2026-12-28',
        items: [
          {
            name: 'Portia M Marula Skin Day Cream',
            price: 99.99,
            image: 'https://clicks.co.za/medias/?context=should-not-overwrite',
          },
          {
            name: 'Yardley Stayfast Pressed Powder Almond 09 15g',
            price: 129.99,
            image: SAMPLE_CLICKS_CONTEXT_URL,
          },
          {
            name: 'Invalid Image Item',
            price: 49.99,
            image: 'http://clicks.co.za/insecure.jpg',
          },
        ],
      }),
      'utf8'
    );

    fs.writeFileSync(
      path.join(publicDir, 'product-images.json'),
      JSON.stringify({
        v: 1,
        updated: '2026-12-26',
        exactCount: 1,
        brandCount: 0,
        exact: {
          'clicks:portia m marula skin day cream': SAMPLE_EXISTING_BUCKET_URL,
        },
        brand: {},
      }),
      'utf8'
    );

    fs.writeFileSync(
      path.join(publicDir, 'catalogue.json'),
      JSON.stringify({
        updated: '2026-12-26',
        shops: {
          clicks: {
            validFrom: '2026-12-21',
            validUntil: '2026-12-28',
            items: [
              {
                name: 'Yardley Stayfast Pressed Powder Almond 09 15g',
                price: 129.99,
                image: SAMPLE_CLICKS_CONTEXT_URL,
              },
            ],
          },
        },
      }),
      'utf8'
    );

    const first = await syncCatalogueImages({
      shopsDir,
      publicDir,
      shops: ['clicks'],
      updated: '2026-12-27',
    });

    assert.equal(first.added, 1);
    assert.deepEqual(first.addedByStore, {clicks: 1});
    assert.equal(first.keptExisting, 2); // 1 from clicks.json + 1 from master safety net
    assert.equal(first.skippedInvalid, 1);
    assert.equal(first.strippedFromMaster, 1);
    assert.equal(first.totalExact, 2);
    assert.equal(first.wroteManifest, true);

    const updatedManifest = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'product-images.json'), 'utf8')
    );
    assert.equal(
      updatedManifest.exact['clicks:portia m marula skin day cream'],
      SAMPLE_EXISTING_BUCKET_URL
    );
    assert.equal(
      updatedManifest.exact['clicks:yardley stayfast pressed powder almond 09 15g'],
      SAMPLE_CLICKS_CONTEXT_URL
    );

    const clicksSplit = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'product-images-clicks.json'), 'utf8')
    );
    assert.equal(clicksSplit.exactCount, 2);
    assert.equal(
      clicksSplit.exact['clicks:yardley stayfast pressed powder almond 09 15g'],
      SAMPLE_CLICKS_CONTEXT_URL
    );

    const clicksShardY = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'product-images-clicks-y.json'), 'utf8')
    );
    assert.equal(
      clicksShardY.exact['clicks:yardley stayfast pressed powder almond 09 15g'],
      SAMPLE_CLICKS_CONTEXT_URL
    );

    const cleanedMaster = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'catalogue.json'), 'utf8')
    );
    assert.equal('image' in cleanedMaster.shops.clicks.items[0], false);

    // Re-running is idempotent
    const second = await syncCatalogueImages({
      shopsDir,
      publicDir,
      shops: ['clicks'],
      updated: '2026-12-27',
    });
    assert.equal(second.added, 0);
    assert.equal(second.strippedFromMaster, 0);
    assert.equal(second.wroteManifest, false);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('mergeCatalogueDir strips item-level image fields from public/catalogue.json output', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-merge-strip-img-'));
  try {
    const shopsDir = path.join(tmpDir, 'data', 'catalogue');
    const outPath = path.join(tmpDir, 'public', 'catalogue.json');
    fs.mkdirSync(shopsDir, {recursive: true});
    for (const shop of CATALOGUE_SHOPS) {
      fs.writeFileSync(
        path.join(shopsDir, `${shop}.json`),
        JSON.stringify({
          validFrom: '2026-12-21',
          validUntil: '2026-12-28',
          items: [
            shop === 'clicks'
              ? {
                  name: 'Clicks Sample Item 100ml',
                  price: 59.99,
                  image: SAMPLE_CLICKS_CONTEXT_URL,
                  customKeep: 'yes',
                }
              : {name: 'Sample Item 100ml', price: 29.99},
          ],
        }),
        'utf8'
      );
    }

    const res = mergeCatalogueDir({dir: shopsDir, outPath});
    assert.equal(res.ok, true, res.errors.join('; '));
    const merged = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    assert.equal('image' in merged.shops.clicks.items[0], false);
    assert.equal(merged.shops.clicks.items[0].customKeep, 'yes');
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
