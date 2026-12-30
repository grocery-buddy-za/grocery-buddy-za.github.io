import fs from 'node:fs';
import path from 'node:path';
import {getJhbTodayIso} from '../src/lib/format';
import {indexSplitCatalogue} from '../src/lib/matcher';
import {SA_MATCHING_BENCHMARK, scoreBenchmarkPerShop} from '../src/lib/matchingBenchmark';

const indexPath = path.resolve('public/catalogue-index.json');
const raw = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
const todayIso = getJhbTodayIso();
const {products, meta} = indexSplitCatalogue(raw, 'cache');

const report = scoreBenchmarkPerShop(products, meta, todayIso, SA_MATCHING_BENCHMARK);

console.log(`SA Matching Benchmark — ${report.totalItems} items | SA date: ${report.todayIso}`);
console.log(`Active shops (${report.activeShops.length}): ${report.activeShops.join(', ')}`);
console.log(`Expired/empty shops (${report.expiredShops.length}): ${report.expiredShops.join(', ') || 'none'}`);
console.log(
  `Overall: ${report.itemsCleanAcrossMatchedShops}/${report.totalItems} clean across all matched shops, ${report.itemsWithAnyWrongMatch} items had at least 1 wrong match, ${report.totalWrongMatches} total wrong matches.`
);
console.log('');
console.log('Shop        | Current | Matched | Correct | Wrong | Missed | Precision');
console.log('------------|---------|---------|---------|-------|--------|----------');
for (const s of report.perShop) {
  console.log(
    `${s.shop.padEnd(11)} | ${String(s.currentItems).padStart(7)} | ${String(s.matched).padStart(7)} | ${String(s.correct).padStart(7)} | ${String(s.wrong).padStart(5)} | ${String(s.missed).padStart(6)} | ${s.accuracyPct.toFixed(1).padStart(7)}%`
  );
}

console.log('');
console.log('Wrong match samples:');
for (const s of report.perShop) {
  if (s.wrongExamples.length === 0) continue;
  console.log(`\n[${s.shop}] (${s.wrong} wrong total)`);
  for (const ex of s.wrongExamples) {
    console.log(`  - "${ex.query}" -> "${ex.productName}" [${ex.category}] (${ex.reason})`);
  }
}
