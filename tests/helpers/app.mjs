// Shared fixture: a deterministic game page (index.html).
// - ?seed=N makes the game's own RNG reproducible; Math.random is seeded too.
// - Each test gets a fresh browser context (empty localStorage) and loads ?libs=local (no network).
// - Any pageerror, console.error or alert/confirm dialog fails the test.
import { test as base, expect } from '@playwright/test';
import { navFor } from './nav.mjs';

export { expect };

const seedMath = seed => {
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

const watch = page => {
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  page.on('dialog', d => { errors.push(`${d.type()}: ${d.message()}`); d.dismiss().catch(() => {}); });   // alerts mean something went wrong
  return errors;
};

const ready = async page => {
  await page.waitForFunction(() => window.__ready === true && window.__pd && window.__pdTable, null, { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
};

/** Helpers for the fixture. */
const helpers = page => ({
  page,
  nav: navFor(page),
  ready: () => ready(page),
  /** Run fn(pd, arg) in the page, where pd is window.__pd. fn is sent as source, so it cannot close over test variables. */
  run(fn, arg) {
    return page.evaluate(([src, arg]) => (0, eval)(`(${src})`)(window.__pd, arg), [fn.toString(), arg]);
  },
});

export const test = base.extend({
  /** Fresh page per test (empty localStorage). Call app.open() first. */
  app: async ({ page }, use) => {
    const errors = watch(page);
    const app = {
      ...helpers(page),
      errors,
      /** Load the game. query: extra URL params (string). seed: RNG seed. storage: object written to localStorage before the first load. */
      async open({ query = '', seed = 1, storage = null } = {}) {
        await page.addInitScript(seedMath, seed);
        if (storage) await page.addInitScript(storage => {
          if (sessionStorage.getItem('pd-test-seeded')) return;   // only on the first load, so reload tests see what the game saved
          for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
          sessionStorage.setItem('pd-test-seeded', '1');
        }, storage);
        await page.goto(`/index.html?libs=local&seed=${seed}${query ? '&' + query : ''}`);
        await ready(page);
      },
    };
    await use(app);
    expect(errors, 'page errors / console errors').toEqual([]);
  },
});
