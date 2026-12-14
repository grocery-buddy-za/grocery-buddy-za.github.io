import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const TILL_SLIP_ARTWORK_ALLOWED_HEX = new Set([
  '#FFD600',
  '#FFE033',
  '#FFFDF7',
  '#F4F1E8',
  '#111111',
  '#9A3412',
  '#B91C1C',
  '#27272A',
  '#3F3F46',
  '#52525B',
]);

function walkTsxFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(full));
    } else if (entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

test('component files avoid raw hex colors outside till-slip artwork', () => {
  const files = [
    path.join(ROOT, 'src', 'App.tsx'),
    ...walkTsxFiles(path.join(ROOT, 'src', 'components')),
  ].filter((f) => fs.existsSync(f));

  const violations: string[] = [];

  for (const filePath of files) {
    const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
    const src = fs.readFileSync(filePath, 'utf8');
    const matches = src.match(/#[0-9A-Fa-f]{3,8}\b/g) || [];
    for (const hex of matches) {
      const upper = hex.toUpperCase();
      if (
        (rel === 'src/components/SignInScreen.tsx' ||
          rel === 'src/components/TillSlipArtwork.tsx') &&
        TILL_SLIP_ARTWORK_ALLOWED_HEX.has(upper)
      ) {
        continue;
      }
      violations.push(`${rel}: ${hex}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found raw hex literals outside design tokens: ${violations.join(', ')}`
  );
});

test('src files contain no text smaller than 12px and no infinite pulse/bounce', () => {
  const files = walkTsxFiles(path.join(ROOT, 'src'));
  const sub12Violations: string[] = [];
  const motionViolations: string[] = [];

  for (const filePath of files) {
    const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
    const src = fs.readFileSync(filePath, 'utf8');
    const smallMatches =
      src.match(/text-\[(?:8|8\.5|9|9\.5|10|10\.5|11|11\.5)px\]/g) || [];
    for (const m of smallMatches) {
      sub12Violations.push(`${rel}: ${m}`);
    }
    const pulseMatches = src.match(/animate-(?:pulse|bounce)\b/g) || [];
    for (const m of pulseMatches) {
      motionViolations.push(`${rel}: ${m}`);
    }
  }

  assert.deepEqual(
    sub12Violations,
    [],
    `Found sub-12px typography: ${sub12Violations.join(', ')}`
  );
  assert.deepEqual(
    motionViolations,
    [],
    `Found disallowed animate-pulse/bounce: ${motionViolations.join(', ')}`
  );
});

test('primary top-level views stay under 600 lines after modular split', () => {
  const targets = [
    'src/App.tsx',
    'src/components/HomeScreen.tsx',
    'src/components/BuddyView.tsx',
    'src/components/ProductSheet.tsx',
    'src/components/SignInScreen.tsx',
    'src/components/SpecialsView.tsx',
  ];
  const oversized: string[] = [];
  for (const rel of targets) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = content.split(/\r?\n/).length;
    if (lines >= 600) {
      oversized.push(`${rel} (${lines} lines)`);
    }
  }
  assert.deepEqual(oversized, [], `Files exceeded 600 lines: ${oversized.join(', ')}`);
});
