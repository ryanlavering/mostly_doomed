// PD-417, PD-348.33, PD-348.36: small table wording and layout found by the playtests.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { doorInWay } from '../src/map/path.js';
import { openTable, openSheet, closeSheet } from './helpers/table.mjs';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** A wall at x = 5 with one door in it at 5,1. */
const walled = door => { const m = makeMap(10, 5); for (let y = 0; y < 5; y++) m.cells[y * 10 + 5] = y === 1 ? door : 'w'; return m; };
const fight = () => { let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(12, 6)), label: 'T' }); g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 5, y: 1 }); return red(red(g, 'g/enc'), 'g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:a', total: 5 }] }); };

test('@quick a closed door in the way is named; a wall alone is not', () => {
  const at = m => doorInWay(m, { x: 1, y: 1, sz: 1 }, { x: 8, y: 1 }); expect(at(walled('D'))).toEqual({ x: 5, y: 1 }); expect(at(walled('L'))).toEqual({ x: 5, y: 1 }); expect(at(walled('w'))).toBeNull(); expect(at(makeMap(10, 5))).toBeNull();
});
test('@quick a settled save card goes when the turn passes; one with damage to apply, or without its save, stays', () => {
  const lay = (g, d) => red(g, 'g/tpl', { shape: 'sphere', x: 1, y: 1, size: 5, by: 'm:Orc 1', spell: 'Bite', save: 'con', dc: 11, on: 'c:a', ...d }), after = (d, ok) => { let g = lay(fight(), d); if (ok !== undefined) g = red(g, 'g/tplsave', { id: g.tpl[0].id, key: 'c:a', ok }); return red(g, 'g/endturn').tpl.length; };
  expect(after({}, true)).toBe(0); expect(after({}, false)).toBe(0); expect(after({})).toBe(1); const venom = { dmg: '3d6', type: 'poison' }; expect(after(venom, false)).toBe(1); expect(after(venom, true)).toBe(0); expect(after({ ...venom, half: true }, true)).toBe(1);
});
test('@quick in a fight the outcome at a door is in the event list', () => {
  let g = red({ ...fight(), dreq: [{ id: 'q', key: 'c:a', act: 'unlock', x: 2, y: 1 }] }, 'g/dres', { id: 'q', msg: 'Vex picks the lock (17).' }); expect(g.elog.at(-1)).toBe('Vex picks the lock (17).'); expect(g.dlog.at(-1).msg).toBe('Vex picks the lock (17).');
});
test('Just me shows no invite address; dismissing XP and leaving a captive behind ask first', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await openTable(page);
  // the way a person does it: New game, Just me
  await page.locator('#tabledrawer .startscreen').getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready); await expect(page.locator('#tabledrawer .pscreen')).toBeVisible();
  await page.evaluate(() => import('/src/table/sheets.js').then(s => s.homeSheets())); await openSheet(page, 'people'); await expect(page.locator('#tabledrawer .lanbox')).toBeHidden(); await closeSheet(page);
  await page.evaluate(enc => { const t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }); t.submit('g/place', { key: 'c:a', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 6, y: 1 }); t.submit('g/loot', { id: 'cap', x: 9, y: 3, kind: 'npc', label: 'Old Bram (bound captive)' }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:a', total: 5 }] }); t.submit('g/down', { key: 'm:Orc 1' }); }, encode(makeMap(12, 6)));
  await page.locator('#tabledrawer [data-now]').getByRole('button', { name: 'After the fight', exact: true }).click();   // PD-465
  const xp = page.locator('#tabledrawer [data-key="xp"]'); await xp.getByRole('button', { name: 'Dismiss' }).click(); await xp.getByRole('button', { name: 'Give no XP?' }).click(); await expect(xp).toHaveCount(0); await closeSheet(page);
  const sel = page.locator('#tabledrawer select[aria-label="Next map"]'), go = sel.locator('xpath=..').getByRole('button', { name: 'Go' }), label = () => page.evaluate(() => (window.__pdTable.view().game.map || {}).label);
  await openSheet(page, 'turns'); await sel.selectOption({ index: 1 }); await go.click(); await expect(page.locator('#tabledrawer [data-left-behind]')).toContainText('Old Bram'); expect(await label()).toBe('T'); await go.click(); await expect.poll(label).not.toBe('T');
});
