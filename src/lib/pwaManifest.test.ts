import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {pwaManifest} from '../../vite.config';
import {parseValidAppView, parseValidOpenParam} from './authHelpers';

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface ManifestShortcut {
  name: string;
  short_name: string;
  description: string;
  url: string;
  icons?: ManifestIcon[];
}

interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
  shortcuts: ManifestShortcut[];
}

function loadGeneratedManifest(): WebAppManifest {
  const manifestPath = path.resolve(process.cwd(), 'dist', 'manifest.webmanifest');
  if (fs.existsSync(manifestPath)) {
    const built = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as WebAppManifest;
    assert.equal(built.id, pwaManifest.id);
    assert.equal(built.start_url, pwaManifest.start_url);
    assert.equal(built.scope, pwaManifest.scope);
    assert.equal(built.description, pwaManifest.description);
    assert.deepEqual(built.shortcuts, pwaManifest.shortcuts);
    return built;
  }
  return pwaManifest as WebAppManifest;
}

test('generated PWA manifest preserves app identity fields and existing icons', () => {
  const manifest = loadGeneratedManifest();
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.theme_color, '#9E0B38');
  assert.equal(manifest.background_color, '#FAF9F6');
  assert.deepEqual(
    manifest.icons.map((i) => ({src: i.src, sizes: i.sizes, purpose: i.purpose})),
    [
      {src: '/icon-192.png', sizes: '192x192', purpose: 'any'},
      {src: '/icon-512.png', sizes: '512x512', purpose: 'any'},
      {src: '/icon-maskable-512.png', sizes: '512x512', purpose: 'maskable'},
    ]
  );
  assert.match(manifest.description, /\bSPAR\b/);
  for (const store of [
    'Checkers',
    'Shoprite',
    'Pick n Pay',
    'Woolworths',
    'SPAR',
    'Makro',
    'Dis-Chem',
    'Clicks',
  ]) {
    assert.ok(manifest.description.includes(store), `Description missing ${store}`);
  }
});

test('generated PWA manifest defines exactly 4 valid Play Store shortcuts in order', () => {
  const manifest = loadGeneratedManifest();
  assert.ok(Array.isArray(manifest.shortcuts));
  assert.ok(manifest.shortcuts.length <= 4, `Expected at most 4 shortcuts, got ${manifest.shortcuts.length}`);
  assert.equal(manifest.shortcuts.length, 4);

  assert.deepEqual(
    manifest.shortcuts.map((s) => ({name: s.name, url: s.url})),
    [
      {name: 'My List', url: '/?view=buddy'},
      {name: 'Browse Specials', url: '/?view=specials'},
      {name: 'Budget Mode', url: '/?view=buddy&open=budget'},
      {name: 'Ask Buddy', url: '/?open=ask'},
    ]
  );
  assert.ok(!manifest.shortcuts.some((s) => /pantry\s*&\s*meal\s*plan/i.test(s.name)));

  for (const shortcut of manifest.shortcuts) {
    assert.ok(shortcut.name.trim().length > 0);
    assert.ok(
      shortcut.short_name.trim().length > 0 && shortcut.short_name.length <= 12,
      `short_name "${shortcut.short_name}" exceeds 12 chars`
    );
    assert.ok(shortcut.description.trim().length > 0);
    assert.ok(shortcut.url.startsWith('/'), `Shortcut url must start with "/": ${shortcut.url}`);
    assert.ok(
      shortcut.icons?.some((icon) => icon.sizes === '192x192' && icon.src.startsWith('/')),
      `Shortcut "${shortcut.name}" must include a 192x192 icon`
    );

    const parsed = new URL(shortcut.url, 'https://www.grocerybuddyza.co.za');
    const view = parsed.searchParams.get('view');
    const open = parsed.searchParams.get('open');
    assert.ok(view !== null || open !== null, `Shortcut "${shortcut.name}" has neither view nor open`);
    if (view !== null) {
      assert.ok(parseValidAppView(view), `Unknown shortcut view: ${view}`);
    }
    if (open !== null) {
      assert.ok(parseValidOpenParam(open), `Unknown shortcut open param: ${open}`);
    }
  }
});
