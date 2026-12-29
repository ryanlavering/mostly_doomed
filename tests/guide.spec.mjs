// MD-124: the guide "How to play": it opens over the game and goes away again, fits a phone, and says what the game really has.
import { readFileSync, existsSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { justMe, openSheet } from './helpers/table.mjs';
import { HOUSE } from '../src/table/allow.js';
import { DECIDE } from '../src/table/decide.js';
import { START_POINTS } from '../src/table/deus.js';

const html = readFileSync(new URL('../src/guide/index.html', import.meta.url), 'utf8'), words = html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase();
test('@quick MD-124: every house rule with its choices is in the guide, and the ways to decide', () => {
  for (const r of Object.values(HOUSE)) for (const w of [r.name, ...Object.values(r.opts)]) expect(words, r.name).toContain(w.toLowerCase().replace(/\s+/g, ' '));
  for (const w of Object.values(DECIDE)) expect(words).toContain(w.toLowerCase()); expect(START_POINTS).toEqual({ easy: 3, medium: 3, hard: 2, deadly: 1, doomed: 0 });   // the guide gives these numbers
});
test('@quick MD-124: every picture is there with words for it, every link inside has its place, and links outside open beside the game', () => {
  for (const [, src, alt] of html.matchAll(/<img src="([^"]+)"[^>]*?alt="([^"]*)"/g)) { expect(existsSync(new URL('../src/guide/' + src, import.meta.url)), src).toBe(true); expect(alt.length, src).toBeGreaterThan(10); }
  expect([...html.matchAll(/<img /g)].length).toBe([...html.matchAll(/<img src="[^"]+"[^>]*?alt="[^"]{10,}"/g)].length);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) expect(html, id).toContain(`id="${id}"`);
  for (const [a] of html.matchAll(/<a href="http[^>]*>/g)) expect(a).toContain('target="_blank" rel="noopener"');
});
for (const width of [320, 390, 1100]) test(`MD-124: the guide opens from the menu over the game and goes back to it, ${width} px`, async ({ page, app }) => {
  await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await justMe(page); await openSheet(page, 'menu');
  const by = page.locator('#tabledrawer [data-toguide]');
  await page.locator('#tabledrawer [data-go="help"]').click(); await by.click(); const box = page.getByRole('dialog', { name: 'How to play' }), inside = page.frameLocator('iframe[title="How to play Mostly Doomed"]');
  await expect(inside.getByRole('heading', { level: 1 })).toHaveText('How to play Mostly Doomed');
  await inside.getByRole('link', { name: 'One round by hand, DM and player' }).click(); await expect(inside.getByRole('heading', { name: 'One round by hand, DM and player' })).toBeInViewport();
  const f = page.frames().find(x => /guide\/index\.html/.test(x.url())); expect(await f.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await f.evaluate(() => [...document.querySelectorAll('.toc a')].every(a => a.getBoundingClientRect().height >= 44) && [...document.querySelectorAll('p,li,td,dd,figcaption,small')].every(n => parseFloat(getComputedStyle(n).fontSize) >= 14))).toBe(true);
  await box.getByRole('button', { name: '‹ Back' }).click(); await expect(box).toHaveCount(0); await expect(page.locator('#tabledrawer')).toBeVisible();
});
