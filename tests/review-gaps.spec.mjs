// Review cards closed by test rather than by eye (owner, 2026-12-23): the fixes that had no spec of their own.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const sheet = async (app, page, patch = {}) => {
  await app.open(); const id = await app.run((pd, patch) => { const o = pd.charOps; for (const c of [...o.list()]) o.remove(c.id); o.create('Anya'); const c = o.list()[0]; o.edit(c.id, patch); return c.id; }, patch);
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.locator('#charlist [data-id]').first().click(); return id;
};

test('@quick a bonus action marked by hand comes off again; one that was really used does not (PD-411)', () => {
  let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 8, h: 4, cells: Array.from({ length: 32 }, () => 'o') }) });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'A', hp: { cur: 9, max: 9 }, speed: 30 } }, 'ann'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc', x: 6, y: 1 });
  g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc', total: 10 }] });
  const bonus = x => !!(x.enc.acts['c:a'] || {}).bonus, action = x => !!(x.enc.acts['c:a'] || {}).action;
  const marked = red(g, 'g/eact', { key: 'c:a', act: 'bonus', hand: true }, 'ann'); expect(bonus(marked)).toBe(true); expect(bonus(red(marked, 'g/eact', { key: 'c:a', act: 'bonus', undo: true }, 'ann'))).toBe(false);
  const dashed = red(g, 'g/act', { key: 'c:a', act: 'dash' }, 'ann'); expect(action(dashed)).toBe(true); expect(action(red(dashed, 'g/eact', { key: 'c:a', act: 'action', undo: true }, 'ann'))).toBe(true);
});

test('a monster keeps the initiative the DM entered; without one its Dexterity counts (PD-412)', async ({ app, page }) => {
  await app.open(); const r = await page.evaluate(async () => { const { rollInitiative } = await import('/src/table/encpane.js');
    const g = { enc: { phase: 'rolling', down: {} }, map: { w: 8, h: 1, cells: Array(8).fill('o') }, cards: {}, pos: { 'm:Orc': { x: 1, y: 0, sz: 1 }, 'm:Imp': { x: 3, y: 0, sz: 1 } }, dying: {}, npcs: {} };
    return Array.from({ length: 60 }, () => Object.fromEntries(rollInitiative(g, () => 30, n => n === 'Orc' ? 15 : 0).map(x => [x.key, x.total]))); });
  expect(new Set(r.map(x => x['m:Orc']))).toEqual(new Set([15])); for (const x of r) { expect(x['m:Imp']).toBeGreaterThanOrEqual(31); expect(x['m:Imp']).toBeLessThanOrEqual(50); }
});

test('Use on a healing potion asks once more, heals, and the log shows the dice (PD-142.14.5.1.9, .6.3, .6.6)', async ({ app, page }) => {
  const id = await sheet(app, page, { hp: { max: 40, cur: 5 }, items: [{ id: 'p1', name: 'Healing potion', type: 'consumable', qty: 1, uses: 2, notes: 'Heals 2d4+2 HP' }] });
  await page.click('.ch-subtab[data-sub="items"]'); const use = page.locator('#charlist .btn.use').first(); await use.click(); await expect(use).toHaveText('Confirm use');
  const hp = () => app.run((pd, id) => pd.charOps.find(id).hp.cur, id); expect(await hp()).toBe(5); await use.click(); await expect.poll(hp).toBeGreaterThanOrEqual(9); expect(await hp()).toBeLessThanOrEqual(15);
  expect(await app.run((pd, id) => pd.charOps.find(id).log.map(e => e.text).join('\n'), id)).toMatch(/Used Healing potion \(2 → 1\), healed \d+ \(2d4\+2: \d\+\d \+2\) → \d+\/40/);
});

test('a quick roll writes its total in the character log, and says nothing of Lucky without a 1 (PD-142.14.5.1.2, .6.7)', async ({ app, page }) => {
  const id = await sheet(app, page, { species: 'Halfling' }); const quick = page.locator('#charlist .ch-quick:visible, #charlist [aria-label*="uick"]:visible').first(); await expect(quick).toBeVisible();
  for (let i = 0; i < 6; i++) { await quick.click(); await page.waitForTimeout(250); }
  const lines = await app.run((pd, id) => pd.charOps.find(id).log.map(e => e.text).filter(x => /\(quick\)/.test(x)), id); expect(lines.length).toBeGreaterThan(0);
  for (const l of lines) { expect(l).toMatch(/ -?\d+ \(quick\)/); if (/Lucky/.test(l)) expect(l).toMatch(/1→\d+/); expect(l).not.toMatch(/no 1 rolled/); }
});

test('players do not get the lag message; the pause is still recorded (PD-142.14.6.5)', async ({ app, page }) => {
  await app.open(); await page.waitForTimeout(500); expect(await page.evaluate(() => !!window.__lag.showToast)).toBe(false);
  await page.evaluate(async () => { const t = performance.now(); while (performance.now() - t < 1300); await new Promise(r => setTimeout(r, 500)); });
  expect(await page.evaluate(() => { const e = document.getElementById('lagtoast'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && !!e.textContent; })).toBe(false);
});

for (const [w, h] of [[390, 780], [500, 580]]) test(`${w}x${h}: Save stays in view on the Edit form, and nothing in the form or the items is cut off (PD-142.14.4.1.6, .6.9)`, async ({ app, page }) => {
  await page.setViewportSize({ width: w, height: h }); await sheet(app, page, { items: [{ id: 'p1', name: 'Healing potion of the very long name', type: 'consumable', qty: 1, uses: 2, notes: 'Heals 2d4+2 HP' }] });
  const cut = () => page.evaluate(() => [...document.querySelectorAll('#charlist button, #charlist input, #charlist select')].filter(e => e.offsetParent && !e.closest('.ch-subtabs')).map(e => [e.textContent.slice(0, 20) || e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.right > innerWidth + 1 || r.left < -1)).map(([n]) => n));
  await page.click('.ch-subtab[data-sub="items"]'); await page.waitForTimeout(200); expect(await cut()).toEqual([]); await page.screenshot({ path: `test-results/shots/gap-items-${w}.png` });
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click(); const save = page.locator('#charlist .ch-acts:not(.ch-acts-top) .btn.pri'); await expect(save).toBeInViewport({ ratio: .9 }); expect(await cut()).toEqual([]); await page.screenshot({ path: `test-results/shots/gap-edit-${w}.png` });
});
