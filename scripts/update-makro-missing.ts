import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {RawCatalogueItem, ShopKey} from '../src/types/grocery';
import {
  buildNationalBrandReferences,
  findCrossStoreNationalBrandImage,
} from '../src/lib/imageIndexes';
import {isPrivateStoreBrandName, makeBrandCacheKey} from '../src/lib/imageMatching';
import {
  extractMakroItemName,
  MAKRO_DEFAULT_VALID_UNTIL,
  mergeMissingMakroItems,
  type RawMakroDealRow,
} from '../src/lib/makroDeals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const inputArg =
    process.argv[2] || 'public/assets/aistudio/makro_deals_7e3c50b9.txt';
  const todayIso = process.argv[3] || '2026-12-09';
  const inputPath = path.isAbsolute(inputArg)
    ? inputArg
    : path.join(ROOT, inputArg);
  const cataloguePath = path.join(ROOT, 'public/catalogue.json');
  const productImagesPath = path.join(ROOT, 'public/product-images.json');

  const rawRows = JSON.parse(
    await fs.readFile(inputPath, 'utf8')
  ) as RawMakroDealRow[];

  const catalogue = JSON.parse(await fs.readFile(cataloguePath, 'utf8')) as {
    v?: number;
    updated?: string;
    shops: Record<
      string,
      {
        validFrom?: string;
        validUntil?: string;
        items: RawCatalogueItem[];
      }
    >;
  };

  const existingMakro = catalogue.shops.makro?.items || [];
  const merged = mergeMissingMakroItems(existingMakro, rawRows);

  // Guardrail: verify existing items stayed completely untouched at 0..existingCount-1
  for (let i = 0; i < existingMakro.length; i++) {
    if (merged.items[i] !== existingMakro[i]) {
      throw new Error(`Existing Makro item at index ${i} was altered!`);
    }
  }

  catalogue.updated = todayIso;
  catalogue.shops.makro = {
    validFrom: todayIso,
    validUntil: catalogue.shops.makro?.validUntil || MAKRO_DEFAULT_VALID_UNTIL,
    items: merged.items,
  };

  await fs.writeFile(cataloguePath, JSON.stringify(catalogue));

  // Offline national-brand image linking ONLY for newly added Makro items
  let linkedImages = 0;
  let existingImageHits = 0;
  try {
    const manifest = JSON.parse(
      await fs.readFile(productImagesPath, 'utf8')
    ) as {
      v?: number;
      updated?: string;
      exactCount?: number;
      brandCount?: number;
      exact: Record<string, string>;
      brand: Record<string, string>;
    };
    const exact = manifest.exact || {};
    const brand = manifest.brand || {};

    const allRefs: Array<{store: ShopKey; name: string; url: string}> = [];
    for (const [store, shopData] of Object.entries(catalogue.shops)) {
      if (store === 'makro') continue;
      for (const it of shopData.items || []) {
        const itName = extractMakroItemName(it);
        if (!itName) continue;
        const u = exact[`${store}:${itName.toLowerCase().trim()}`];
        if (u) allRefs.push({store: store as ShopKey, name: itName, url: u});
      }
    }
    const refBuckets = buildNationalBrandReferences(allRefs);

    for (const added of merged.addedItems) {
      const k = `makro:${added.name.toLowerCase().trim()}`;
      if (exact[k]) {
        existingImageHits += 1;
        continue;
      }
      if (isPrivateStoreBrandName(added.name)) continue;
      const bk = makeBrandCacheKey(added.name);
      if (bk && brand[bk]) {
        exact[k] = brand[bk];
        linkedImages += 1;
        continue;
      }
      const cross = findCrossStoreNationalBrandImage(
        added.name,
        'makro',
        refBuckets
      );
      if (cross) {
        exact[k] = cross;
        linkedImages += 1;
      }
    }

    if (linkedImages > 0) {
      manifest.updated = todayIso;
      manifest.exactCount = Object.keys(exact).length;
      manifest.brandCount = Object.keys(brand).length;
      manifest.exact = exact;
      manifest.brand = brand;
      await fs.writeFile(productImagesPath, JSON.stringify(manifest));
    }
  } catch (err) {
    console.warn(
      'Image linking skipped:',
      err instanceof Error ? err.message : String(err)
    );
  }

  console.log(
    JSON.stringify(
      {
        ...merged.stats,
        finalMakroCount: merged.items.length,
        validFrom: catalogue.shops.makro.validFrom,
        validUntil: catalogue.shops.makro.validUntil,
        linkedImagesForNew: linkedImages,
        existingImageHitsForNew: existingImageHits,
        sampleAdded: merged.addedItems.slice(0, 5),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
