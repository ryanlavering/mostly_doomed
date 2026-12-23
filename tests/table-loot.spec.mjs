// Run 10 friction 024: taken loot reaches the taker's sheet, once, and a rewind takes it out again.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, openSheet } from './helpers/table.mjs';
import { parseLoot } from '../src/table/loot.js';
import { rewardFor } from '../src/map/scene.js';
import { acOf } from '../src/armor.js';
import { weaponRec } from '../src/weapons.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';

test('@quick every reward Populate can make becomes a usable item or coins', () => {
  const all = Array.from({ length: 7 }, (_, i) => rewardFor([1], () => i / 7 + 0.01)); expect(new Set(all).size).toBe(7);
  expect(all.map(parseLoot)).toEqual([{ coin: 'gp', n: 40 }, { item: { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' } }, { item: { name: 'Silvered Dagger', type: 'melee', uses: null } }, { item: { name: 'Scroll of Shield', type: 'scroll', uses: 1 } },
    { item: { name: 'Jeweled cup worth 100 gp', type: 'generic', uses: null } }, { item: { name: '+1 Shield', type: 'shield', uses: null } }, { item: { name: 'Healing potion', type: 'potion', uses: 2, notes: 'Heals 2d4+2 HP.' } }]);
  const find = l => n => l.find(x => x.name.toLowerCase() === String(n).toLowerCase()) || null, ref = { weapon: find(P.weapons), armor: find(P.armor), spell: find(P.spells) }; expect(weaponRec(ref, 'Silvered Dagger').name).toBe('Dagger');
  expect(acOf({ system: '5e', class: 'Cleric', stats: { dex: { base: 10 } }, items: [{ id: 's', name: '+1 Shield', type: 'shield', equipped: true }] }, ref).ac).toBe(13);
  expect(parseLoot('the idol of Zar')).toEqual({ item: { name: 'Idol of Zar', type: 'generic', uses: null } }); expect(parseLoot('')).toBeNull();
});

test('Take puts the reward on the sheet once; Restore puts it back on the map and takes it off the sheet', async ({ app, page }) => {
  test.setTimeout(90000); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('pd.table.newbot', '0'); localStorage.setItem('pd.table.automon', '0'); });
  await app.nav.toPlay(); await page.click('#partybtn'); await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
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
