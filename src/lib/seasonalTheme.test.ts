import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {
  CHRISTMAS_HAT_END_ISO,
  CHRISTMAS_HAT_END_MS,
  getNextChristmasHatCheckMs,
  isChristmasHatActive,
} from './seasonalTheme';

test('Christmas hat shows at 31 December 2026 23:59 SAST and hides at 1 January 2027 00:00 SAST', () => {
  // Exact cutoff is 2027-01-01 00:00:00 SAST (UTC+2) === 2026-12-31 22:00:00 UTC
  assert.equal(CHRISTMAS_HAT_END_ISO, '2027-01-01T00:00:00+02:00');
  assert.equal(CHRISTMAS_HAT_END_MS, Date.parse('2026-12-31T22:00:00.000Z'));

  const dec31At2359Sast = Date.parse('2026-12-31T23:59:00+02:00');
  const dec31LastMsSast = Date.parse('2026-12-31T23:59:59.999+02:00');
  const jan01At0000Sast = Date.parse('2027-01-01T00:00:00+02:00');
  const jan01At0001Sast = Date.parse('2027-01-01T00:01:00+02:00');

  assert.equal(isChristmasHatActive(dec31At2359Sast), true);
  assert.equal(isChristmasHatActive(dec31LastMsSast), true);
  assert.equal(isChristmasHatActive(jan01At0000Sast), false);
  assert.equal(isChristmasHatActive(jan01At0001Sast), false);
  assert.equal(isChristmasHatActive(Number.NaN), false);

  assert.equal(getNextChristmasHatCheckMs(dec31At2359Sast), 60_000);
  assert.equal(getNextChristmasHatCheckMs(jan01At0000Sast), null);
});

test('splash.js toggles gb-splash-festive using the exact same SAST New Year cutoff', () => {
  const splashSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'public/splash.js'),
    'utf8'
  );

  const runSplashAt = (isoWithOffset: string) => {
    const classes = new Set<string>();
    const splashEl = {
      parentNode: {removeChild: () => {}},
      classList: {
        add: (cls: string) => classes.add(cls),
        remove: (cls: string) => classes.delete(cls),
        contains: (cls: string) => classes.has(cls),
      },
    };
    const fakeNow = Date.parse(isoWithOffset);
    const FakeDate = class extends Date {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(fakeNow);
        else super(...(args as [string | number]));
      }
      static now() {
        return fakeNow;
      }
      static parse(value: string) {
        return Date.parse(value);
      }
    };
    const win: Record<string, unknown> = {
      location: {pathname: '/'},
      sessionStorage: {
        getItem: () => null,
        setItem: () => {},
      },
      dispatchEvent: () => true,
    };
    vm.runInNewContext(splashSrc, {
      window: win,
      document: {getElementById: (id: string) => (id === 'gb-splash' ? splashEl : null)},
      Date: FakeDate,
      CustomEvent: class {
        constructor(public type: string) {}
      },
      setTimeout: () => 0,
    });
    return classes.has('gb-splash-festive');
  };

  assert.equal(runSplashAt('2026-12-31T23:59:00+02:00'), true);
  assert.equal(runSplashAt('2026-12-31T23:59:59.999+02:00'), true);
  assert.equal(runSplashAt('2027-01-01T00:00:00+02:00'), false);
  assert.equal(runSplashAt('2027-01-01T00:01:00+02:00'), false);
});
