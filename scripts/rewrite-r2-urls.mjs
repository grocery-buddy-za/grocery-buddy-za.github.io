import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

const R2_BASE_URL = 'https://images.grocerybuddyza.co.za/';

const LEGACY_PATTERNS = [
  /https:\/\/shampollionn\.github\.io\/grocery-buddy-za-product-images\/public\/img\//g,
  /https:\/\/pub-68ada4a1b5094bbe9709740628f15c68\.r2\.dev\//g,
];

function rewriteManifests(dir) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('product-images') && f.endsWith('.json'))
    .sort();

  let updatedFiles = 0;
  let replacedUrls = 0;

  for (const file of files) {
    const fullPath = path.join(dir, file);
    const original = fs.readFileSync(fullPath, 'utf8');
    let count = 0;
    let next = original;

    for (const pattern of LEGACY_PATTERNS) {
      next = next.replace(pattern, () => {
        count += 1;
        return R2_BASE_URL;
      });
    }

    if (next !== original) {
      JSON.parse(next);
      fs.writeFileSync(fullPath, next, 'utf8');
      updatedFiles += 1;
      replacedUrls += count;
    }
  }

  console.log(
    `Rewrote ${replacedUrls} legacy URLs across ${updatedFiles} product-images manifests -> ${R2_BASE_URL}`
  );
}

rewriteManifests(PUBLIC_DIR);
