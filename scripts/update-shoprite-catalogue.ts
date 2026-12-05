import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isPrivateStoreBrandName, makeBrandCacheKey} from '../src/lib/imageMatching';
import {
  buildShopriteCatalogueItems,
  pickBestShopriteRange,
  type RawShopriteDealRow,
} from '../src/lib/shopriteDeals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const liquorDealsPath = path.join(
    ROOT,
    'public/assets/aistudio/store_3ece_deals_e22e7330.txt'
  );
  const groceryDealsPath = path.join(
    ROOT,
    'public/assets/aistudio/store_9c3b_deals_dd140cef.txt'
  );
  const generalDealsPath = path.join(
    ROOT,
    'public/assets/aistudio/shoprite_deals_855e8925.txt'
  );
  const cataloguePath = path.join(ROOT, 'public/catalogue.json');
  const productImagesPath = path.join(ROOT, 'public/product-images.json');

  const liquorRows = JSON.parse(
    await fs.readFile(liquorDealsPath, 'utf8')
  ) as RawShopriteDealRow[];
  const groceryRows = JSON.parse(
    await fs.readFile(groceryDealsPath, 'utf8')
  ) as RawShopriteDealRow[];
  const generalRows = JSON.parse(
    await fs.readFile(generalDealsPath, 'utf8')
  ) as RawShopriteDealRow[];
  const allRows = [...liquorRows, ...groceryRows, ...generalRows];

  const shopriteItems = buildShopriteCatalogueItems(allRows);
  const {validFrom, validUntil} = pickBestShopriteRange(allRows);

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

  catalogue.updated = '2026-12-05';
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
    updated: '2026-12-05',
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
