#!/usr/bin/env node
/**
 * Proposes up to 3 candidate matches per basket item per shop into basket-match-review.md
 * with EAN/product key, price, card price, and parsed pack size shown.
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

const ROOT = process.cwd();
const CATALOGUE_PATH = path.join(ROOT, 'public', 'catalogue.json');
const DEF_PATH = path.join(ROOT, 'src', 'data', 'basketIndexDefinition.json');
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

function scoreCandidate(item, spec, tier, knownEans) {
  const lowerName = item.name.toLowerCase();
  const norm = normalizeProductKeyName(item.name);

  // Strict pack size check — never propose wrong-size items
  const sizeCheck = doesPackSizeMatchSpec(item.name, spec);
  if (!sizeCheck.ok) return null;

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
  const hasStoreHint = storeBrandHints.some((b) => lowerName.includes(b.toLowerCase()));

  if (tier === 'branded') {
    if (hasBrandHint) {
      score += 35;
      reasons.push('brand');
    } else if (hasStoreHint) {
      score -= 10;
      reasons.push('store-brand');
    }
  } else {
    if (hasStoreHint) {
      score += 35;
      reasons.push('store-brand');
    } else if (hasBrandHint) {
      score -= 10;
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
    item,
  };
}

function main() {
  const catalogue = JSON.parse(fs.readFileSync(CATALOGUE_PATH, 'utf8'));
  const definition = JSON.parse(fs.readFileSync(DEF_PATH, 'utf8'));
  const mapping = fs.existsSync(MAPPING_PATH)
    ? JSON.parse(fs.readFileSync(MAPPING_PATH, 'utf8'))
    : {tiers: {branded: {}, storeBrand: {}}};

  const lines = [
    '# Basket Index Match Review',
    '',
    `Generated from \`public/catalogue.json\` (updated **${catalogue.updated || 'unknown'}**).`,
    '',
    '> **Review only:** This script NEVER modifies `src/data/basketIndexMapping.json`.',
    '> Copy approved keys (`ean:...` when available, otherwise `key:<store>:<normalized-name>`) into `src/data/basketIndexMapping.json`, then run `npm run build-basket-index`.',
    '',
  ];

  for (const tier of ['branded', 'storeBrand']) {
    lines.push(`## Tier: ${tier === 'branded' ? 'Branded Basket' : 'Store-Brand Basket'}`);
    lines.push('');

    for (const spec of definition.items) {
      lines.push(`### ${spec.label} (${spec.specText}) — \`${spec.id}\``);
      lines.push('');

      // Collect EANs already approved in mapping across shops for cross-shop EAN hints
      const knownEans = new Set();
      const mappedRow = mapping.tiers?.[tier]?.[spec.id] || {};
      for (const val of Object.values(mappedRow)) {
        if (typeof val === 'string' && val.startsWith('ean:')) {
          knownEans.add(val.slice(4));
        }
      }

      for (const store of BASKET_INDEX_SHOPS) {
        const shopItems = (catalogue.shops?.[store]?.items || [])
          .filter((raw) => raw && typeof raw.name === 'string' && Number(raw.price) > 0)
          .map((raw) => ({...raw, store}));

        const scored = [];
        for (const item of shopItems) {
          const hit = scoreCandidate(item, spec, tier, knownEans);
          if (hit) scored.push(hit);
        }

        scored.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return a.effPrice - b.effPrice;
        });

        const top3 = scored.slice(0, 3);
        const currentKey = mappedRow[store] || '_(unmapped)_';
        lines.push(`- **${SHOP_LABELS[store] || store}** (current: \`${currentKey}\`)`);
        if (top3.length === 0) {
          lines.push('  - _No exact-size candidates found in current catalogue._');
        } else {
          for (let i = 0; i < top3.length; i++) {
            const c = top3[i];
            const cardNote =
              typeof c.item.cardPrice === 'number' && c.item.cardPrice < c.item.price
                ? ` (card: R${c.item.cardPrice.toFixed(2)})`
                : '';
            lines.push(
              `  ${i + 1}. \`${c.key}\` — ${c.item.name} | **R${Number(c.item.price).toFixed(2)}**${cardNote} | size: ${c.parsedSize} | ${c.reason}`
            );
          }
        }
      }
      lines.push('');
    }
  }

  fs.writeFileSync(REVIEW_OUT_PATH, lines.join('\n'), 'utf8');
  console.log(
    `[basket-index] Wrote candidate review file to basket-match-review.md (${definition.items.length} items × ${BASKET_INDEX_SHOPS.length} shops × 2 tiers). Mapping file was NOT modified.`
  );
}

main();
