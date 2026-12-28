/* MD-143: the drawn icons of game-icons.net in buttons, badges, the log and the party row, and the names of who drew them. */
import { readFileSync, readdirSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { USE, ARTISTS, pathOf } from '../src/art/icons.js';
import { PATHS } from '../src/art/paths.js';
import { KINDS } from '../src/table/events.js';
import { justMe, openSheet, closeSheet, randomIntoParty } from './helpers/table.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('@quick MD-143: every icon has its drawing, none is kept unused, and every artist is named', () => {
  expect(Object.keys(USE).filter(n => !pathOf(n))).toEqual([]); expect(Object.keys(PATHS).sort()).toEqual([...new Set(Object.values(USE))].sort());
  expect(Object.keys(ARTISTS).sort()).toEqual([...new Set(Object.values(USE).map(f => f.split('/')[0]))].sort());
  for (const a of Object.values(ARTISTS)) expect(read('NOTICE.md')).toContain(a);
  expect(Object.entries(KINDS).filter(([, [i]]) => !USE[i])).toEqual([]);
  const sheet = read('src/guide/icons.svg'); for (const [, n] of read('src/guide/index.html').matchAll(/icons\.svg#(\w+)/g)) expect(sheet, n).toContain(`<symbol id="${n}"`);
});
test('@quick MD-143: no colour emoji is left in the game but on the tokens, where it is a choice', () => {
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter(f => /\.(js|css|html)$/.test(f) && !['map/emoji.js', 'map/glyph.js'].includes(f));
  expect(files.flatMap(f => (read('src/' + f).match(/\p{Extended_Pictographic}/gu) || []).filter(c => /\p{Emoji_Presentation}/u.test(c) && c !== '⚡').map(c => `${f} ${c}`))).toEqual([]);
});
for (const [w, h] of [[390, 780], [320, 640]]) test(`${w}: the log, the party row, the map's buttons and the menu show drawn icons that fit`, async ({ app, page }) => {
  await page.setViewportSize({ width: w, height: h }); await app.open({ query: 'tablenet=loopback&seed=3' }); await justMe(page); for (let i = 0; i < 4; i++) await randomIntoParty(page);
  await page.evaluate(() => { const t = window.__pdTable, [a, b] = Object.values(t.view().game.cards).map(x => 'c:' + x.card.cid); t.submit('g/elog', { text: 'Vex rolls.', ev: { k: 'hit', a, t: b, n: 3 } }); t.emit('state'); });
  const box = page.locator('#tabledrawer'), sized = l => expect.poll(async () => { const b = await l.boundingBox(); return !!b && b.width > 11 && Math.abs(b.width - b.height) < 1.5; }).toBe(true);   // polled: a redraw may take the node away between two looks
  await expect(box.locator('[data-partyrow] .mnm svg')).toHaveCount(4); await sized(box.locator('[data-partyrow] .mnm svg').first());
  await expect(box.locator('.tlog .ev .ic svg').first()).toBeVisible(); await sized(box.locator('.tlog .ev .ic svg').first()); await page.screenshot({ path: `test-results/shots/icons-home-${w}.png` });
  await openSheet(page, 'menu'); for (const l of await box.locator('.menulist .mi .ic svg').all()) await sized(l); expect(await box.locator('.menulist .mi').count()).toBe(await box.locator('.menulist .mi .ic svg').count());
  expect(await box.evaluate(n => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0); await page.screenshot({ path: `test-results/shots/icons-menu-${w}.png` }); await closeSheet(page);
});
