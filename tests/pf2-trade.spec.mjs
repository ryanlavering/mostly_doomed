// MD-154: the second edition's own traders and prices (src/rulesets/pf2/wares.js), coins at its measure, and bots that shop and take up better gear by its rules.
import { readFileSync } from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { stockOf, dearest, priced, carried, PRICES, BED } from '../src/rulesets/pf2/wares.js';
import { WEAPONS, ARMOR } from '../src/rulesets/pf2/gear.js';
import facts from '../src/rulesets/pf2/facts.js';
import { TRADES, tradePart } from '../src/map/traders.js';
import { inCoins, prizeOf } from '../src/map/treasure.js';
import { TABLE_RULES } from '../src/rulesets/table.js';
import { betterGear, gearWords } from '../src/gear.js';
import { healingDice } from '../src/characters.js';
import { boughtItem } from '../src/selling.js';
import { mulberry32 } from '../src/rand.js';
import { justMe } from './helpers/table.mjs';

test('@quick MD-154: every trader has goods of these rules, priced, and none too dear for the level', () => {
  for (const kind of Object.keys(TRADES)) for (const L of [1, 2, 3, 4]) for (let i = 1; i <= 20; i++) {
    const l = stockOf(kind, L, mulberry32(i)), tag = `${kind} ${L} ${i}`; expect(l.length, tag).toBeGreaterThanOrEqual(4); expect(l.length, tag).toBeLessThanOrEqual(10); expect(new Set(l.map(w => w.name)).size, tag).toBe(l.length);
    for (const w of l) { expect(w.cp, tag + w.name).toBeLessThanOrEqual(dearest(L)); expect(priced(w.name), w.name).toEqual({ name: w.name, type: w.type, cp: w.cp }); } expect(tradePart({ who: true, trade: kind, wares: l }).wares).toEqual(l);
    if (kind === 'healer') expect(l[0]).toMatchObject({ name: 'Healing potion', cp: 400 }); if (kind === 'goods') expect(l.find(w => w.name === 'Torch').q).toBeGreaterThanOrEqual(6);
  }
  expect(stockOf('fish', 1, Math.random)).toEqual([]); expect(BED).toBe(10);
  const names = new Set([...WEAPONS, ...ARMOR].map(x => x.name)); for (const w of PRICES) if (['melee', 'ranged', 'twohand', 'armor'].includes(w.type)) expect(names.has(w.name), `${w.name} has numbers in gear.js`).toBe(true);
  expect(readFileSync(new URL('../NOTICE.md', import.meta.url), 'utf8')).toContain('Pathfinder GM Core © 2023 Paizo Inc., Designed by Logan Bonner and Mark Seifter.');
});
test('@quick MD-154: a healing potion heals what it does in these rules, bought or found; coins are worth what they buy', () => {
  expect(healingDice(carried(boughtItem({ name: 'Healing potion', type: 'potion' })))).toEqual({ n: 1, d: 8, mod: 0 }); expect(carried({ name: 'Healing potion', type: 'potion', uses: 2, notes: 'Heals 2d4+2 HP.' })).toMatchObject({ uses: 2, notes: 'Heals 1d8 HP.' });
  expect(healingDice(carried({ name: 'Potion of greater healing', type: 'potion', uses: 1 }))).toEqual({ n: 2, d: 8, mod: 5 }); const rope = { name: 'Rope', type: 'generic' }; expect(carried(rope)).toBe(rope);
  expect(inCoins('a pouch of 40 gp', .2)).toBe('a pouch of 8 gp'); expect(inCoins('3 gp', .2)).toBe('6 sp'); expect(inCoins('4 cp', .2)).toBe('1 cp'); expect(inCoins('a scroll of Bless', .2)).toBe('a scroll of Bless'); expect(inCoins('40 gp')).toBe('40 gp');
  expect(prizeOf('coins', { coin: TABLE_RULES.pf2.reward.COIN })).toBe('a pouch of 8 gp'); expect(prizeOf('cup', { coin: .2 })).toBe('a jeweled cup worth 20 gp'); expect(prizeOf('coins', { coin: TABLE_RULES['5e'].reward.COIN })).toBe('a pouch of 40 gp');
});
const who = (cls, stats, items) => ({ system: 'pf2', class: cls, species: 'Human', level: 1, stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { base: v }])), items: items.map(([name, type, equipped], i) => ({ id: 'i' + i, name, type, equipped })) });
const better = (c, name, type) => betterGear({ ...c, items: [...c.items, { id: 'new', name, type, equipped: false }] }, facts.ref({}), 'new', facts.gear);
test('@quick MD-154: they take up what is better by these rules, and only that', () => {
  const f = who('Fighter', { str: 18, dex: 12 }, [['Longsword', 'melee', true], ['Scale mail', 'armor', true]]);
  expect(better(f, 'Chain mail', 'armor')).toMatchObject({ off: ['Scale mail'], what: 'armor' }); expect(better(f, 'Leather armor', 'armor')).toBeNull(); const s = better(f, 'Steel shield', 'shield'); expect(gearWords('Steel shield', s)).toBe('takes Steel shield in hand'); expect(better(f, 'Greataxe', 'twohand')).toMatchObject({ off: ['Longsword'], what: 'weapon' });
  expect(better(who('Fighter', { str: 18, dex: 12 }, [['Greatsword', 'twohand', true]]), 'Steel shield', 'shield'), 'not worth the greatsword').toBeNull();
  const w = who('Wizard', { int: 18, dex: 14 }, [['Staff', 'melee', true]]); expect(better(w, 'Leather armor', 'armor'), 'not trained').toBeNull(); expect(better(w, 'Longsword', 'melee'), 'not trained').toBeNull();
  const r = who('Rogue', { dex: 18, str: 10 }, [['Dagger', 'melee', true], ['Leather armor', 'armor', true]]); expect(better(r, 'Rapier', 'melee')).toMatchObject({ off: ['Dagger'] }); expect(better(r, 'Mace', 'melee'), 'no Sneak Attack with it').toBeNull();
});
for (const width of [390, 320]) test(`MD-154: the sheet's store and the deals of a second-edition character, ${width} px`, async ({ page, app }) => {
  await page.setViewportSize({ width, height: 700 }); await app.open();
  const r = await page.evaluate(() => { const pd = window.__pd, id = pd.charOps.create('Ada', 'pf2'), old = pd.charOps.create('Bo'); pd.charOps.edit(id, { class: 'Fighter', species: 'Human', level: 1, purse: { gp: 10 }, stats: { str: { base: 18 }, dex: { base: 12 } }, items: [{ id: 'a', name: 'Longsword', type: 'melee', equipped: true }, { id: 'b', name: 'Scimitar', type: 'melee' }, { id: 'c', name: 'Mace', type: 'melee' }] });
    pd.charOps.edit(old, { purse: { gp: 60 }, items: [{ id: 'c', name: 'Mace', type: 'melee' }] }); const stock = pd.stock('healer', 1, () => 0, 'pf2'), price = cp => cp;
    const sells = pd.sellable(id).map(x => [x.name, x.cp]), first = pd.shopping(id, { trade: 'arms', wares: [] }, price), then = pd.shopping(id, { trade: 'healer', wares: stock }, price, 0, true), got = pd.trade(id, then), it = pd.charOps.find(id).items.find(i => i.id === got.item);
    return { sells, old: pd.sellable(old).map(x => [x.name, x.cp]), first, then, it: [it.name, it.uses, it.notes], left: pd.purseOf(id).cp, bed: pd.bedPrice('pf2'), wear: pd.gearGain(id, { name: 'Chain mail', type: 'armor' }) > 0 }; });
  expect(r).toEqual({ sells: [['Scimitar', 125], ['Mace', 50]], old: [['Mace', 250]], first: { act: 'sell', item: 'b', name: 'Scimitar', cp: 125 }, then: { act: 'buy', name: 'Healing potion', type: 'potion', cp: 400 }, it: ['Healing potion', 1, 'Heals 1d8 HP.'], left: 600, bed: 10, wear: true });
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
test('MD-154: in Full auto a second-edition party deals at a stop', async ({ app, page }) => {
  test.setTimeout(100000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await page.evaluate(() => window.__pdTable.submit('g/rules', { id: 'pf2' }));
  await page.evaluate(async () => { const { seatCharacter } = await import('/src/table/party.js'), { encode, makeMap } = await import('/src/map/grid.js'), S = await import('/src/table/scenepane.js'), t = window.__pdTable, pd = window.__pd, room = t.meta.roomId, cids = [await pd.randomCharacter({ system: 'pf2', class: 'Fighter' }), await pd.randomCharacter({ system: 'pf2', class: 'Cleric' })];
    localStorage.setItem('md.table.decide.' + room, 'auto'); t.submit('g/mode', { pace: 'ludicrous' }); for (const c of cids) seatCharacter(t, pd.charOps.find(c)); pd.charOps.edit(cids[0], { purse: { gp: 9 } }); pd.charOps.addItem(cids[0], { name: 'A silver cup worth 8 gp', type: 'generic' });
    t.submit('g/map', { enc: encode(makeMap(12, 10)), label: 'Old' }); cids.forEach((c, i) => t.submit('g/place', { key: 'c:' + c, x: 2, y: 2 + i })); const k = 'md.table.scene.' + room; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), fought: 5 })); S.beginNext(t, t.view().game); });
  const label = () => page.evaluate(() => ((window.__pdTable.view().game.map || {}).label) || ''); await expect.poll(label, { timeout: 15000 }).toMatch(/^(Tavern|Street market)/); const here = await label();
  const wares = () => page.evaluate(() => (window.__pdTable.view().game.feats || []).filter(f => f.trade).flatMap(f => f.wares.map(w => [w.name, w.cp]))); await expect.poll(async () => (await wares()).length, { timeout: 15000 }).toBeGreaterThan(3); for (const [n, cp] of await wares()) expect(priced(n), n).toMatchObject({ cp });
  let seen = ''; await expect.poll(async () => { seen += await page.evaluate(() => (window.__pdTable.view().game.events || []).map(e => e.w || '').join(' | ')); return (await label()) !== here; }, { timeout: 70000, intervals: [300] }).toBe(true);
  if (/Street market/.test(here)) expect(seen).toMatch(/sells A silver cup worth 8 gp to \S+ for 8 gp/); else expect(seen).toMatch(/pays \S+ .* for a night's rest/);
});
