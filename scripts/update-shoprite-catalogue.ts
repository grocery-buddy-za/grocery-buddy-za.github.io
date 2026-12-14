import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isPrivateStoreBrandName, makeBrandCacheKey} from '../src/lib/imageMatching';
import {
  buildShopriteCatalogueItems,
  type RawShopriteDealRow,
} from '../src/lib/shopriteDeals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const store038bPath = path.join(
    ROOT,
    'public/assets/aistudio/store_038b_deals_94922b9a.txt'
  );
  const store09d1Path = path.join(
    ROOT,
    'public/assets/aistudio/store_09d1_deals_dcaaf58e.txt'
  );
  const cataloguePath = path.join(ROOT, 'public/catalogue.json');
  const productImagesPath = path.join(ROOT, 'public/product-images.json');

  const store038bRows = JSON.parse(
    await fs.readFile(store038bPath, 'utf8')
  ) as RawShopriteDealRow[];
  const store09d1Rows = JSON.parse(
    await fs.readFile(store09d1Path, 'utf8')
  ) as RawShopriteDealRow[];
  const allRows = [...store038bRows, ...store09d1Rows];

  const shopriteItems = buildShopriteCatalogueItems(allRows);
  const validFrom = '2026-12-14';
  const validUntil = '2026-12-17';

  const catalogue = JSON.parse(await fs.readFile(cataloguePath, 'utf8')) as {
    v?: number;
    updated?: string;
    shops: Record<
      string,
      {
        validFrom?: string;
        validUntil?: string;
        items: Array<{name: string; [k: string]: unknown}>;
      }
    >;
  };

  catalogue.updated = '2026-12-14';
  catalogue.shops.shoprite = {
    validFrom,
    validUntil,
    items: shopriteItems as unknown as Array<{name: string; [k: string]: unknown}>,
  };

  await fs.writeFile(cataloguePath, JSON.stringify(catalogue));
  console.log(
    `Updated public/catalogue.json shops.shoprite -> ${shopriteItems.length} items (${validFrom} to ${validUntil}).`
  );

  const manifest = JSON.parse(await fs.readFile(productImagesPath, 'utf8')) as {
    v?: number;
    updated?: string;
    exactCount?: number;
    brandCount?: number;
    exact: Record<string, string>;
    brand: Record<string, string>;
  };

  const exact = manifest.exact || {};
  const brand = manifest.brand || {};

  const activeShopriteKeys = new Set(
    shopriteItems.map((it) => `shoprite:${it.name.toLowerCase().trim()}`)
  );
  let removedStaleShoprite = 0;
  for (const key of Object.keys(exact)) {
    if (key.startsWith('shoprite:') && !activeShopriteKeys.has(key)) {
      delete exact[key];
      removedStaleShoprite++;
    }
  }

  let brandPreLinked = 0;
  for (const item of shopriteItems) {
    const key = `shoprite:${item.name.toLowerCase().trim()}`;
    if (!exact[key] && !isPrivateStoreBrandName(item.name)) {
      const bk = makeBrandCacheKey(item.name);
      if (bk && brand[bk]) {
        exact[key] = brand[bk];
        brandPreLinked++;
      }
    }
  }

  const outPayload = {
    v: 1,
    updated: '2026-12-14',
    exactCount: Object.keys(exact).length,
    brandCount: Object.keys(brand).length,
    exact,
    brand,
  };
  await fs.writeFile(productImagesPath, JSON.stringify(outPayload));

  const covered = shopriteItems.filter((it) => {
    const k = `shoprite:${it.name.toLowerCase().trim()}`;
    if (exact[k]) return true;
    if (!isPrivateStoreBrandName(it.name)) {
      const bk = makeBrandCacheKey(it.name);
      return Boolean(bk && brand[bk]);
    }
    return false;
  }).length;

  console.log(
    `Pruned ${removedStaleShoprite} stale shoprite images, pre-linked ${brandPreLinked} via brand cache. Shoprite image coverage: ${covered}/${shopriteItems.length} (${Math.round(
      (covered / shopriteItems.length) * 100
    )}%).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
