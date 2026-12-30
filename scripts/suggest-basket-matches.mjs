#!/usr/bin/env node
/**
 * Proposes up to 3 candidate matches per basket item per shop into basket-match-review.md
 * with EAN/product key, price, card price, parsed pack size, and outlier warnings shown.
 *
 * IMPORTANT: This script NEVER writes src/data/basketIndexMapping.json.
 * The owner reviews basket-match-review.md and edits/approves basketIndexMapping.json manually.
 *
 * Usage: npx tsx scripts/suggest-basket-matches.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  BASKET_INDEX_SHOPS,
  doesPackSizeMatchSpec,
  extractProductEans,
  formatPackSizeKey,
  normalizeProductKeyName,
  parseBasketPackSize,
} from '../src/lib/basketIndex';
import {
  getStapleRuleForBasketIndexId,
  isCompoundTrapForStaple,
} from '../src/lib/stapleRules';

const ROOT = process.cwd();
const CATALOGUE_PATH = path.join(ROOT, 'public', 'catalogue.json');
const DEF_PATH = path.join(ROOT, 'src', 'data', 'basketIndexDefinition.json');
const HEALTH_DEF_PATH = path.join(ROOT, 'src', 'data', 'healthBabyBasketDefinition.json');
const MAPPING_PATH = path.join(ROOT, 'src', 'data', 'basketIndexMapping.json');
const REVIEW_OUT_PATH = path.join(ROOT, 'basket-match-review.md');

const SHOP_LABELS = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR (SPAR2U app)',
  woolworths: 'Woolworths',
  makro: 'Makro',
  dischem: 'Dis-Chem',
  clicks: 'Clicks',
};

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function scoreCandidate(item, spec, tier, knownEans) {
  const lowerName = item.name.toLowerCase();
  const norm = normalizeProductKeyName(item.name);

  // Strict pack size check — never propose wrong-size items
  const sizeCheck = doesPackSizeMatchSpec(item.name, spec);
  if (!sizeCheck.ok) return null;

  // Shared staple rule trap/exclusion check (same rules as Quick list, Buddy & Cheapest store)
  const sharedRule = getStapleRuleForBasketIndexId(spec.id);
  if (sharedRule && isCompoundTrapForStaple(item.name, sharedRule)) {
    return null;
  }

  // Exclude unrelated variants
  for (const ex of spec.excludeKeywords || []) {
    const exLow = ex.toLowerCase();
    if (lowerName.includes(exLow)) {
      return null;
    }
  }

  // Must match at least one required keyword (or all tokens of a keyword phrase)
  let keywordHit = false;
  let score = 0;
  for (const kw of spec.keywords || []) {
    const kwLow = kw.toLowerCase();
    if (lowerName.includes(kwLow)) {
      keywordHit = true;
      score += 40;
      break;
    }
    const tokens = kwLow.split(/\s+/).filter(Boolean);
    if (tokens.length > 1 && tokens.every((t) => norm.includes(t))) {
      keywordHit = true;
      score += 28;
      break;
    }
  }
  if (!keywordHit) return null;

  const reasons = [`size:${sizeCheck.parsed?.raw || spec.specText}`];
  const eans = extractProductEans(item);
  if (eans.some((e) => knownEans.has(e))) {
    score += 50;
    reasons.push('ean-match');
  }

  const brandHints = spec.brandHints || [];
  const storeBrandHints = spec.storeBrandHints || [];
  const hasBrandHint = brandHints.some((b) => lowerName.includes(b.toLowerCase()));
  const hasExplicitStoreHint = storeBrandHints.some((b) =>
    lowerName.includes(b.toLowerCase())
  );
  // Woolworths omits "Woolworths" on most own-label products.
  const isImplicitWoolworthsLabel = item.store === 'woolworths' && !hasBrandHint;
  const hasStoreHint = hasExplicitStoreHint || isImplicitWoolworthsLabel;

  if (tier === 'branded') {
    if (hasBrandHint) {
      score += 35;
      reasons.push('brand');
    } else if (hasStoreHint) {
      score -= 12;
      reasons.push(isImplicitWoolworthsLabel ? 'woolworths-own-label' : 'store-brand');
    }
  } else {
    if (hasStoreHint) {
      score += 35;
      reasons.push(isImplicitWoolworthsLabel ? 'woolworths-own-label' : 'store-brand');
    } else if (hasBrandHint) {
      score -= 12;
      reasons.push('national-brand');
    }
  }

  if (eans.length > 0) {
    score += 8;
    reasons.push('has-ean');
  }

  // Prefer shorter, cleaner titles (less likely to be specialty bundles)
  if (item.name.length <= 45) score += 6;
  const effPrice =
    typeof item.cardPrice === 'number' && item.cardPrice > 0
      ? Math.min(item.price, item.cardPrice)
      : item.price;

  return {
    score,
    effPrice,
    key: formatPackSizeKey({...item, store: item.store}),
    ean: eans[0] || '',
    parsedSize: parseBasketPackSize(item.name)?.raw || `${spec.packSize}${spec.unit}`,
    reason: reasons.join(', '),
    hasBrandHint,
    hasStoreHint,
    outlier: false,
    item,
  };
}

function reviewBasketSection(lines, {title, definition, shops, catalogue, mapping, tiers}) {
  lines.push(`## ${title}`);
  lines.push('');

  const summaryStats = {};

  for (const tier of tiers) {
    const filledByShop = Object.fromEntries(shops.map((s) => [s, 0]));
    const missingItems = [];

    lines.push(`### Tier: ${tier === 'branded' ? 'Branded Basket' : 'Store-Brand Basket'}`);
    lines.push('');

    for (const spec of definition.items) {
      const knownEans = new Set();
      const mappedRow = mapping?.tiers?.[tier]?.[spec.id] || {};
      for (const val of Object.values(mappedRow)) {
        if (typeof val === 'string' && val.startsWith('ean:')) {
          knownEans.add(val.slice(4));
        }
      }

      const candidatesByShop = {};
      const medianPool = [];
      for (const store of shops) {
        const shopItems = (catalogue.shops?.[store]?.items || [])
          .filter((raw) => raw && typeof raw.name === 'string' && Number(raw.price) > 0)
          .map((raw) => ({...raw, store}));

        const scored = [];
        for (const item of shopItems) {
          const hit = scoreCandidate(item, spec, tier, knownEans);
          if (hit) scored.push(hit);
        }
        candidatesByShop[store] = scored;
        // Take cheapest representative per shop for cross-shop median outlier check
        if (scored.length > 0) {
          const prices = scored.map((c) => c.effPrice).sort((a, b) => a - b);
          medianPool.push(prices[Math.min(prices.length - 1, Math.floor(prices.length / 4))]);
        }
      }

      const itemMedian = median(medianPool);
      const outlierCeiling = itemMedian > 0 ? itemMedian * 2.1 : Infinity;

      lines.push(`#### ${spec.label} (${spec.specText}) — \`${spec.id}\``);
      lines.push('');

      const emptyShops = [];
      for (const store of shops) {
        const scored = candidatesByShop[store];
        for (const c of scored) {
          if (c.effPrice > outlierCeiling) {
            c.outlier = true;
            c.score -= 40;
          }
        }
        scored.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return a.effPrice - b.effPrice;
        });

        const top3 = scored.slice(0, 3);
        const currentKey = mappedRow[store] || '_(unmapped)_';
        lines.push(`- **${SHOP_LABELS[store] || store}** (current: \`${currentKey}\`)`);
        if (top3.length === 0) {
          emptyShops.push(store);
          lines.push('  - _No exact-size candidates found in current catalogue._');
        } else {
          filledByShop[store] += 1;
          for (let i = 0; i < top3.length; i++) {
            const c = top3[i];
            const cardNote =
              typeof c.item.cardPrice === 'number' && c.item.cardPrice < c.item.price
                ? ` (card: R${c.item.cardPrice.toFixed(2)})`
                : '';
            const outlierNote = c.outlier
              ? ` | **CHECK OUTLIER (>2.1× median ~R${itemMedian.toFixed(2)})**`
              : '';
            lines.push(
              `  ${i + 1}. \`${c.key}\` — ${c.item.name} | **R${Number(c.item.price).toFixed(2)}**${cardNote} | size: ${c.parsedSize} | ${c.reason}${outlierNote}`
            );
          }
        }
      }
      if (emptyShops.length > 0) {
        missingItems.push(`${spec.id} (missing: ${emptyShops.join(', ')})`);
      }
      lines.push('');
    }

    summaryStats[tier] = {filledByShop, missingItems, total: definition.items.length};
  }

  return summaryStats;
}

function main() {
  const catalogue = JSON.parse(fs.readFileSync(CATALOGUE_PATH, 'utf8'));
  const definition = JSON.parse(fs.readFileSync(DEF_PATH, 'utf8'));
  const healthDef = fs.existsSync(HEALTH_DEF_PATH)
    ? JSON.parse(fs.readFileSync(HEALTH_DEF_PATH, 'utf8'))
    : null;
  const mapping = fs.existsSync(MAPPING_PATH)
    ? JSON.parse(fs.readFileSync(MAPPING_PATH, 'utf8'))
    : {tiers: {branded: {}, storeBrand: {}}};

  const groceryShops = Array.isArray(definition.shops) && definition.shops.length > 0
    ? definition.shops
    : ['checkers', 'pnp', 'shoprite', 'spar', 'woolworths'];

  const bodyLines = [];
  const groceryStats = reviewBasketSection(bodyLines, {
    title: `Grocery Basket (${definition.items.length} staples × ${groceryShops.length} shops)`,
    definition,
    shops: groceryShops,
    catalogue,
    mapping,
    tiers: ['branded', 'storeBrand'],
  });

  let healthStats = null;
  if (healthDef && Array.isArray(healthDef.items) && healthDef.items.length > 0) {
    healthStats = reviewBasketSection(bodyLines, {
      title: `Health & Baby Basket (${healthDef.items.length} items × ${BASKET_INDEX_SHOPS.length} shops)`,
      definition: healthDef,
      shops: Array.isArray(healthDef.shops) ? healthDef.shops : BASKET_INDEX_SHOPS,
      catalogue,
      mapping: {tiers: {branded: {}, storeBrand: {}}},
      tiers: ['branded', 'storeBrand'],
    });
  }

  const headerLines = [
    '# Basket Index Match Review',
    '',
    `Generated from \`public/catalogue.json\` (updated **${catalogue.updated || 'unknown'}**).`,
    '',
    '> **Review only:** This script NEVER modifies `src/data/basketIndexMapping.json`.',
    '> Copy approved keys (`ean:...` when available, otherwise `key:<store>:<normalized-name>`) into `src/data/basketIndexMapping.json`, then run `npm run build-basket-index`.',
    '',
    '## Candidate Coverage Summary',
    '',
    `- **Grocery Branded (${groceryStats.branded.total} items):** ${groceryShops.map((s) => `${s} ${groceryStats.branded.filledByShop[s]}/${groceryStats.branded.total}`).join(', ')}`,
    `- **Grocery Store-Brand (${groceryStats.storeBrand.total} items):** ${groceryShops.map((s) => `${s} ${groceryStats.storeBrand.filledByShop[s]}/${groceryStats.storeBrand.total}`).join(', ')}`,
  ];

  if (healthStats) {
    const hShops = Array.isArray(healthDef.shops) ? healthDef.shops : BASKET_INDEX_SHOPS;
    headerLines.push(
      `- **Health & Baby Branded (${healthStats.branded.total} items):** ${hShops.map((s) => `${s} ${healthStats.branded.filledByShop[s]}/${healthStats.branded.total}`).join(', ')}`
    );
  }
  headerLines.push('');

  if (groceryStats.branded.missingItems.length > 0) {
    headerLines.push('### Grocery Branded gaps');
    for (const m of groceryStats.branded.missingItems) headerLines.push(`- ${m}`);
    headerLines.push('');
  }
  if (groceryStats.storeBrand.missingItems.length > 0) {
    headerLines.push('### Grocery Store-Brand gaps');
    for (const m of groceryStats.storeBrand.missingItems) headerLines.push(`- ${m}`);
    headerLines.push('');
  }

  fs.writeFileSync(REVIEW_OUT_PATH, [...headerLines, ...bodyLines].join('\n'), 'utf8');
  console.log(
    `[basket-index] Wrote basket-match-review.md | Grocery branded: ${groceryShops.map((s) => `${s} ${groceryStats.branded.filledByShop[s]}/${groceryStats.branded.total}`).join(', ')} | Grocery store-brand: ${groceryShops.map((s) => `${s} ${groceryStats.storeBrand.filledByShop[s]}/${groceryStats.storeBrand.total}`).join(', ')}`
  );
  if (groceryStats.branded.missingItems.length > 0) {
    console.log('Branded gaps:', groceryStats.branded.missingItems.join('; '));
  }
  if (groceryStats.storeBrand.missingItems.length > 0) {
    console.log('Store-brand gaps:', groceryStats.storeBrand.missingItems.join('; '));
  }
}

main();
