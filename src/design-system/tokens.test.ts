import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GB_RADII,
  GB_SHADOWS,
  GB_SPACING,
  GB_THEME_TOKENS,
  GB_TYPE_SCALE,
  getContrastRatio,
} from './tokens';

test('spacing scale matches strict 4/8/12/16/24/32 px cadence', () => {
  assert.deepEqual(Object.values(GB_SPACING), [
    '4px',
    '8px',
    '12px',
    '16px',
    '24px',
    '32px',
  ]);
});

test('radii and shadows expose exactly two tokens each', () => {
  assert.deepEqual(GB_RADII, {
    control: '12px',
    card: '16px',
  });
  assert.equal(Object.keys(GB_SHADOWS).length, 2);
});

test('type scale defines xs through 2xl sizes', () => {
  assert.deepEqual(Object.keys(GB_TYPE_SCALE), [
    'xs',
    'sm',
    'base',
    'lg',
    'xl',
    '2xl',
  ]);
});

test('light mode foreground/background pairs meet WCAG AA (>= 4.5:1)', () => {
  const light = GB_THEME_TOKENS.light;
  for (const bgKey of ['bg', 'surface', 'surfaceAlt'] as const) {
    assert.ok(
      getContrastRatio(light.text, light[bgKey]) >= 4.5,
      `light.text on light.${bgKey} below 4.5`
    );
    assert.ok(
      getContrastRatio(light.textSecondary, light[bgKey]) >= 4.5,
      `light.textSecondary on light.${bgKey} below 4.5`
    );
    assert.ok(
      getContrastRatio(light.textMuted, light[bgKey]) >= 4.5,
      `light.textMuted on light.${bgKey} below 4.5`
    );
  }
  assert.ok(getContrastRatio(light.onBrand, light.brand) >= 4.5);
  assert.ok(getContrastRatio(light.brandOnSoft, light.brandSoft) >= 4.5);
  assert.ok(getContrastRatio(light.savingsOnSoft, light.savingsBg) >= 4.5);
  assert.ok(getContrastRatio(light.infoOnSoft, light.infoBg) >= 4.5);
  assert.ok(getContrastRatio('#FFFFFF', light.savings) >= 4.5);
  assert.ok(getContrastRatio(light.warning, light.warningBg) >= 4.5);
  assert.ok(getContrastRatio(light.danger, light.dangerBg) >= 4.5);
});

test('dark mode foreground/background pairs meet WCAG AA (>= 4.5:1)', () => {
  const dark = GB_THEME_TOKENS.dark;
  for (const bgKey of ['bg', 'surface', 'surfaceAlt'] as const) {
    assert.ok(
      getContrastRatio(dark.text, dark[bgKey]) >= 4.5,
      `dark.text on dark.${bgKey} below 4.5`
    );
    assert.ok(
      getContrastRatio(dark.textSecondary, dark[bgKey]) >= 4.5,
      `dark.textSecondary on dark.${bgKey} below 4.5`
    );
    assert.ok(
      getContrastRatio(dark.textMuted, dark[bgKey]) >= 4.5,
      `dark.textMuted on dark.${bgKey} below 4.5`
    );
  }
  assert.ok(getContrastRatio(dark.onBrand, dark.brand) >= 4.5);
  assert.ok(getContrastRatio(dark.brandOnSoft, dark.brandSoft) >= 4.5);
  assert.ok(getContrastRatio(dark.savingsOnSoft, dark.savingsBg) >= 4.5);
  assert.ok(getContrastRatio(dark.infoOnSoft, dark.infoBg) >= 4.5);
  assert.ok(getContrastRatio(dark.warning, dark.warningBg) >= 4.5);
  assert.ok(getContrastRatio(dark.danger, dark.dangerBg) >= 4.5);
});
