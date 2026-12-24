// MD-48: random maps come in named sizes; the name is a range, and the sides fall somewhere in it.
import { test, expect } from './helpers/app.mjs';
import { until, ownStorage } from './helpers/table.mjs';
import * as S from '../src/map/scenetables.js';
import { sceneMap } from '../src/map/scenemap.js';
import { check, reach } from '../src/map/gen.js';
import { decode } from '../src/map/grid.js';
import { mulberry32 } from '../src/rand.js';

const inside = (m, z) => { const [short, long] = [m.w, m.h].sort((a, b) => a - b); return long >= z.long[0] && long <= z.long[1] && short >= z.short[0] && short <= z.short[1]; };
const base = { place: 1, layout: 4, time: 2, weather: 1, trouble: 2, prize: 1 };

test('@quick each size gives maps within its range, of many shapes, that can be played; the ranges do not touch', () => {
  S.SIZES.slice(1).forEach((z, i) => { expect(z.long[0]).toBeGreaterThan(S.SIZES[i].long[1]); });
  const bad = [];
  S.SIZES.forEach((z, i) => {
    const shapes = new Set(); let upright = 0, made = 0;
    for (let place = 1; place <= 14; place++) for (let layout = 1; layout <= 6; layout++) for (let s = 1; s <= 3; s++) {
      const r = sceneMap({ ...base, place, layout, size: i + 1 }, mulberry32(s * 7919 + place * 31 + layout)), m = decode(r.enc); if (r.start && !r.secret) continue;
      if (z.id !== 'medium' || inside(m, z)) { made++; shapes.add(m.w + 'x' + m.h); if (m.h > m.w) upright++; }
      if (z.id === 'medium' ? m.w < 22 && m.h < 22 : !inside(m, z)) bad.push(`${z.id} ${place}/${layout}: ${m.w}x${m.h}`);
      if (z.id !== 'medium') { const why = check({ ...m, entries: r.entries, secret: r.secret }); if (why) bad.push(`${z.id} ${place}/${layout}: ${why}`); if (!reach(m, ...r.start).size) bad.push('nowhere to go'); }
    }
    expect(shapes.size, z.id).toBeGreaterThan(8); expect(upright / made, z.id).toBeGreaterThan(.15); expect(upright / made, z.id).toBeLessThan(.55);
  });
  expect(bad.slice(0, 8)).toEqual([]);
});

test('@quick sizes are rolled with the scene, the smaller ones more often; rolls kept from before give the map they gave', () => {
  const n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 10; i++) n[S.rollRow('size', () => i / 10)]++; expect(n).toEqual([0, 2, 3, 3, 1, 1]);
  expect(S.rollAll().size).toBeGreaterThanOrEqual(1); expect(S.rolled(base)).toBe(true);
  for (let s = 1; s < 12; s++) { const m = decode(sceneMap({ ...base, layout: 3 }, mulberry32(s)).enc); expect(m.w).toBe(24); expect(m.h).toBeLessThanOrEqual(20); }
});

for (const [n, name] of [[1, 'tiny'], [5, 'huge']]) test(`a ${name} map from the scene card: shown, built in that size, and the party plays on it`, async ({ app, page }) => {
  test.setTimeout(90000); page.setDefaultTimeout(15000); await ownStorage(page); await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/index.html?tablenet=loopback&libs=local&seed=7'); await page.waitForFunction(() => window.__ready === true && window.__pdTable);
  await page.locator('.startscreen').getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  await page.getByRole('button', { name: 'Fill with random heroes' }).click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length >= 4); await page.getByRole('button', { name: 'Next: set the scene' }).click();
  const card = page.locator('#tabledrawer [data-key="sceneroll"]'), size = card.locator('[data-scenerow="size"]');
  for (const [id, v] of Object.entries(base)) await card.locator(`[data-scenerow="${id}"] select`).selectOption(String(v));
  await expect(card.locator('[data-begin]')).toBeEnabled(); const art = () => card.locator('.sart').innerHTML(), was = await art();
  await size.locator('select').selectOption(String(n)); await expect(size.locator('option:checked')).toHaveText(new RegExp(name, 'i')); await expect.poll(art).not.toBe(was);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.SHOTS) { await size.evaluate(n => n.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${process.env.SHOTS}/size-${name}-card.png` }); }
  await card.locator('[data-begin]').click(); await until(page, () => { const g = window.__pdTable.view().game; return !!g.map && Object.keys(g.pos).filter(k => k[0] === 'c').length >= 4; });
  const sides = await page.evaluate(() => { const { w, h } = window.__pdTable.view().game.map; return { w, h }; }); expect(inside(sides, S.SIZES[n - 1]), JSON.stringify(sides)).toBe(true);
  const at = await page.evaluate(() => JSON.stringify(window.__pdTable.view().game.pos)); await until(page, was => JSON.stringify(window.__pdTable.view().game.pos) !== was, at);
  await expect.poll(() => page.evaluate(() => {   // squares one can see, and somebody of the party in view
    const cv = document.querySelector('#tabledrawer canvas[data-map]'), box = document.querySelector('#tabledrawer .mapscroll').getBoundingClientRect(), r = cv.getBoundingClientRect(), g = window.__pdTable.view().game, C = r.width / g.map.w;
    return C >= (Math.max(g.map.w, g.map.h) > 27 ? 18 : 12) && Object.entries(g.pos).some(([k, p]) => { const x = r.left + (p.x + .5) * C, y = r.top + (p.y + .5) * C; return k[0] === 'c' && x > box.left && x < box.right && y > box.top && y < box.bottom; }); })).toBe(true);
  if (process.env.SHOTS) { await page.waitForTimeout(800); await page.screenshot({ path: `${process.env.SHOTS}/size-${name}-map.png` }); }
});
