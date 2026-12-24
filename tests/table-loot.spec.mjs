// Run 10 friction 024: taken loot reaches the taker's sheet, once, and a rewind takes it out again.
import { test, expect } from './helpers/app.mjs';
import { openTable, randomIntoParty, createMap, openSheet, justMe } from './helpers/table.mjs';
import { parseLoot } from '../src/table/loot.js';
import { anyPrize, prizeOf, richness, round, KINDS } from '../src/map/treasure.js';
import { TOUGH } from '../src/map/scene.js';
import { acOf } from '../src/armor.js';
import { weaponRec } from '../src/weapons.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';

test('@quick MD-26: prizes grow with the level and the danger; a small one is worth less; every one becomes coins or an item', () => {
  const gold = o => +/(\d+) gp/.exec(prizeOf('coins', o))[1], at = l => [l, l, l, l]; expect(gold({})).toBe(40); expect(richness([1, 1, 1, 1])).toBe(1);
  const byLevel = [1, 3, 5, 8, 12, 20].map(l => gold({ levels: at(l) })); expect(byLevel).toEqual([...byLevel].sort((a, b) => a - b)); expect(new Set(byLevel).size).toBe(6); expect(byLevel.at(-1)).toBeGreaterThan(1500);
  const byDanger = Object.values(TOUGH).map(tough => gold({ tough })); expect(new Set(byDanger).size).toBe(5); expect(byDanger).toEqual([...byDanger].sort((a, b) => a - b)); expect(gold({ levels: [1, 1, 3, 3] })).toBe(gold({ levels: at(2) }));
  expect(prizeOf('potion', { levels: at(4) })).toBe('a potion of healing'); expect(prizeOf('potion', { levels: at(5) })).toBe('a potion of greater healing'); expect(prizeOf('dagger', { levels: at(6) })).toBe('a +1 dagger'); expect([3, 97, 123, 512, 2345].map(round)).toEqual([5, 95, 120, 500, 2300]);
  for (const l of [1, 5, 11, 20]) for (const id of KINDS) for (const tough of Object.values(TOUGH)) { const o = { levels: at(l), tough }, big = prizeOf(id, o), small = prizeOf(id, { ...o, less: true }); expect(small, `${id} at ${l}`).not.toBe(big); for (const w of [big, small]) { expect(w.length).toBeLessThanOrEqual(60); const p = parseLoot(w); expect(p.coin ? p.n > 0 : !!p.item.name, w).toBe(true); } }
});
test('@quick a potion of greater healing heals more than a plain one, and never nothing', async () => {
  const { healingDice } = await import('../src/characters.js'), of = w => healingDice(parseLoot(w).item); expect(of('a potion of healing')).toEqual({ n: 2, d: 4, mod: 2 }); expect(of('a potion of greater healing')).toEqual({ n: 4, d: 4, mod: 4 });
  expect(of('2 potions of superior healing')).toEqual({ n: 8, d: 4, mod: 8 }); expect(of('a potion of supreme healing')).toEqual({ n: 10, d: 4, mod: 20 }); expect(healingDice({ name: 'Potion of invisibility' })).toBe(null); expect(healingDice({ name: 'Scroll of healing' })).toBe(null); expect(healingDice({ name: 'Healing potion', notes: 'Heals 1d6 HP' })).toEqual({ n: 1, d: 6, mod: 0 });
});
test('a greater potion given to a friend is told to heal by its own dice', async ({ app, page }) => {
  await app.open(); const r = await page.evaluate(async () => { if (!window.__pd.charOps.list().length) await window.__pd.randomCharacter(); const c = window.__pd.charOps.list()[0]; window.__pd.charOps.edit(c.id, { items: [{ id: 'p', name: 'Potion of greater healing', type: 'potion', uses: 1 }] }); return window.__pd.giveAwayPotion(c.id); }); expect(r).toEqual({ ok: true, dice: '4d4+4' });
  const bare = await page.evaluate(() => { const o = window.__pd.charOps, c = o.list()[0]; delete c.hp; o.edit(c.id, { items: [{ id: 'p', name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' }] }); return o.useItem(c.id, 'p').ok; }); expect(bare, 'no hit points on the sheet').toBe(true);
});
test('@quick every reward Populate can make becomes a usable item or coins', () => {
  const all = Array.from({ length: 7 }, (_, i) => anyPrize({}, () => i / 7 + 0.01)); expect(new Set(all).size).toBe(7);
  expect(all.map(parseLoot)).toEqual([{ coin: 'gp', n: 40 }, { item: { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' } }, { item: { name: 'Silvered Dagger', type: 'melee', uses: null } }, { item: { name: 'Scroll of Shield', type: 'scroll', uses: 1 } },
    { item: { name: 'Jeweled cup worth 100 gp', type: 'generic', uses: null } }, { item: { name: '+1 Shield', type: 'shield', uses: null } }, { item: { name: 'Healing potion', type: 'potion', uses: 2, notes: 'Heals 2d4+2 HP.' } }]);
  const find = l => n => l.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null, ref = { weapon: find(P.weapons), armor: find(P.armor), spell: find(P.spells) }; expect(weaponRec(ref, 'Silvered Dagger').name).toBe('Dagger');
  expect(acOf({ system: '5e', class: 'Cleric', stats: { dex: { base: 10 } }, items: [{ id: 's', name: '+1 Shield', type: 'shield', equipped: true }] }, ref).ac).toBe(13);
  expect(parseLoot('the idol of Zar')).toEqual({ item: { name: 'Idol of Zar', type: 'generic', uses: null } }); expect(parseLoot('')).toBeNull();
});

test('Take puts the reward on the sheet once; Restore puts it back on the map and takes it off the sheet', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page);
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await randomIntoParty(page);
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const cid = await page.evaluate(() => Object.values(window.__pdTable.view().game.cards).find(c => !c.away).card.cid);
  await page.evaluate(async c => { const t = window.__pdTable, o = window.__pd.charOps; o.edit(c, { items: [], purse: undefined }); t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/loot', { id: 'r1', x: 2, y: 1, label: '2 potions of healing' }); t.submit('g/loot', { id: 'r2', x: 1, y: 2, label: 'a pouch of 40 gp' }); t.submit('g/enc', {}); const m = await import('/src/table/snapctl.js'); window.__snap = m.captureNow(t, t.view().game, 'snap', 'before'); }, cid);
  await page.waitForTimeout(50);
  await openSheet(page, 'turns'); for (const n of [1, 0]) { await page.locator('#tabledrawer').getByRole('button', { name: 'Take', exact: true }).first().click(); await page.waitForFunction(k => window.__pdTable.view().game.loot.length === k, n); }
  const have = () => page.evaluate(c => { const x = window.__pd.charOps.find(c); return [x.items.map(i => i.name + ' ' + i.uses), (x.purse || {}).gp || 0, window.__pd.hasPotion(c), window.__pdTable.view().game.loot.length, window.__pdTable.view().game.fx.length]; }, cid);
  await expect.poll(have).toEqual([['Healing potion 2'], 40, true, 0, 0]); await page.waitForTimeout(1500); expect(await have()).toEqual([['Healing potion 2'], 40, true, 0, 0]);
  await page.evaluate(async () => { const m = await import('/src/table/snapctl.js'), t = window.__pdTable; m.restoreSnap(t, t.view().game, window.__snap); }); await expect.poll(have).toEqual([[], 0, false, 2, 0]);
});
