import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function loadI18nModule() {
  const sourcePath = path.join(ROOT, 'src/lib/i18n.ts');
  const source = await fs.readFile(sourcePath, 'utf8');
  const transformed = await esbuild.transform(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'node20',
  });
  const mod = {exports: {}};
  const fn = new vm.Script(transformed.code, {filename: sourcePath});
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
  });
  fn.runInContext(context);
  return mod.exports;
}

async function main() {
  const i18n = await loadI18nModule();
  const options = i18n.LANGUAGE_OPTIONS;
  const coreScreenKeys = i18n.CORE_SCREEN_KEYS;
  const enMessages = i18n.getAllMessagesForLanguage('en');
  const allKeys = Object.keys(enMessages);
  const coreEntries = Object.entries(coreScreenKeys);
  const allCoreKeys = coreEntries.flatMap(([, keys]) => keys);

  let hasFailure = false;
  console.log(`Checking i18n coverage across ${options.length} SA languages (${allKeys.length} keys total, ${allCoreKeys.length} core-screen keys):\n`);

  for (const opt of options) {
    const msgs = i18n.getAllMessagesForLanguage(opt.code) || {};
    const translatedAll = allKeys.filter((k) => {
      const val = msgs[k];
      return typeof val === 'string' && val.trim().length > 0;
    });
    const allPct = Math.round((translatedAll.length / allKeys.length) * 100);

    const screenBreakdown = [];
    for (const [screenName, keys] of coreEntries) {
      const missingOrUntranslated = keys.filter((k) => {
        const val = msgs[k];
        if (typeof val !== 'string' || !val.trim()) return true;
        if (opt.code !== 'en' && val.trim() === String(enMessages[k]).trim()) {
          return true;
        }
        return false;
      });
      const pct = Math.round(((keys.length - missingOrUntranslated.length) / keys.length) * 100);
      screenBreakdown.push(`${screenName}:${pct}%`);
      if (pct < 100) {
        hasFailure = true;
        console.error(
          `[FAIL] ${opt.code} (${opt.label}) screen "${screenName}" is ${pct}% — missing/untranslated: ${missingOrUntranslated.join(', ')}`
        );
      }
    }

    const coreTranslatedCount = allCoreKeys.filter((k) => {
      const val = msgs[k];
      if (typeof val !== 'string' || !val.trim()) return false;
      if (opt.code !== 'en' && val.trim() === String(enMessages[k]).trim()) return false;
      return true;
    }).length;
    const corePct = Math.round((coreTranslatedCount / allCoreKeys.length) * 100);
    const betaTag = opt.beta ? ' [Beta]' : '';
    console.log(
      `  ${opt.shortLabel.padEnd(3)} ${opt.label.padEnd(11)}${betaTag.padEnd(7)} | total ${String(allPct).padStart(3)}% | core ${String(corePct).padStart(3)}% (${screenBreakdown.join(', ')})`
    );
  }

  if (hasFailure) {
    console.error('\ni18n check failed: every core screen must be 100% translated in all 11 languages.');
    process.exit(1);
  }
  console.log('\ni18n check passed: 100% core-screen coverage across all 11 official SA languages.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
