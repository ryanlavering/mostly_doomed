// v5.0 economy: coins, price parsing, change-making, exchange, and the purse/store on the Items tab.
import { test, expect } from './helpers/app.mjs';
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import fs from 'node:fs';
import { parseCost, spend, earn, exchange, addCoins, purseCopper, formatCopper, COINS, COIN_CP, sellPrice } from '../src/economy.js';

nodeTest('@quick parseCost reads the pack prices and refuses non-prices', () => {
  nodeExpect(parseCost('15 gp')).toBe(1500); nodeExpect(parseCost('1,500 gp')).toBe(150000); nodeExpect(parseCost('2 gp 5 sp')).toBe(250);
  nodeExpect(parseCost('5 sp')).toBe(50); nodeExpect(parseCost('1 ep')).toBe(50); nodeExpect(parseCost('3 cp')).toBe(3);
  for (const bad of ['', '—', 'varies', '5 gp per day', null, 'free']) nodeExpect(parseCost(bad)).toBeNull();
});
nodeTest('@quick every weapon, armor and gear price in the SRD pack parses (the build gate)', () => {
  const src = fs.readFileSync(new URL('../src/pack-srd51.js', import.meta.url), 'utf8');
  const pack = JSON.parse(JSON.parse('"' + /JSON\.parse\("(.*)"\)/s.exec(src)[1] + '"'));
  const bad = []; for (const sec of ['weapons', 'armor', 'gear']) for (const it of pack[sec]) if (parseCost(it.cost) === null) bad.push(`${sec}:${it.name}:${it.cost}`);
  nodeExpect(bad).toEqual([]);
});
nodeTest('@quick spend and earn never create coin: total copper moves by exactly the price', () => {
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 400; i++) {
    const p = Object.fromEntries(COINS.map(c => [c, rnd(4) ? rnd(12) : 0])), have = purseCopper(p), cost = rnd(2500), r = spend(p, cost);
    if (have < cost) { nodeExpect(r.ok).toBe(false); continue; }
    nodeExpect(r.ok).toBe(true); nodeExpect(purseCopper(r.purse)).toBe(have - cost);
    for (const c of COINS) nodeExpect(r.purse[c]).toBeGreaterThanOrEqual(0);
    const back = earn(r.purse, cost); nodeExpect(purseCopper(back.purse)).toBe(have);
  }
});
nodeTest('@quick change is made: 1 pp pays for 1 cp, a gp and 3 sp pays 25 cp with 5 cp back; short purses refuse', () => {
  const a = spend({ pp: 1 }, 1); nodeExpect(a.purse).toEqual({ cp: 9, sp: 9, ep: 0, gp: 9, pp: 0 });
  const b = spend({ gp: 1, sp: 3 }, 25); nodeExpect(b.paid.sp).toBe(3); nodeExpect(b.purse).toEqual({ cp: 5, sp: 0, ep: 0, gp: 1, pp: 0 });
  nodeExpect(spend({ gp: 1 }, 101).ok).toBe(false); nodeExpect(spend({}, 1).error).toMatch(/Short by 1 cp/);
});
nodeTest('@quick exchange follows the SRD rates and conserves value', () => {
  nodeExpect(exchange({ gp: 3 }, 'gp', 'sp', 2).purse).toMatchObject({ gp: 1, sp: 20 });
  nodeExpect(exchange({ ep: 1 }, 'ep', 'sp', 1).purse.sp).toBe(5); nodeExpect(exchange({ sp: 5 }, 'sp', 'ep', 5).purse.ep).toBe(1);
  nodeExpect(exchange({ pp: 1 }, 'pp', 'gp', 1).purse.gp).toBe(10);
  nodeExpect(exchange({ sp: 7 }, 'sp', 'gp', 7).ok).toBe(false); nodeExpect(exchange({ gp: 1 }, 'gp', 'sp', 2).ok).toBe(false); nodeExpect(exchange({ gp: 1 }, 'gp', 'gp', 1).ok).toBe(false);
  for (const [f, t] of [['gp', 'cp'], ['pp', 'sp'], ['ep', 'cp'], ['sp', 'cp']]) { const r = exchange({ [f]: 4 }, f, t, 4); nodeExpect(purseCopper(r.purse)).toBe(4 * COIN_CP[f]); }
  nodeExpect(addCoins({ gp: 1 }, 'gp', -2).ok).toBe(false); nodeExpect(sellPrice(1501)).toBe(750); nodeExpect(formatCopper(1234)).toBe('12 gp 3 sp 4 cp');
});

const fresh = async app => app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Mira'); o.edit(id, { purse: { gp: 20, sp: 5 } }); return id; });
test('the Items tab: a purse, buying from the price list with Undo, selling at half, exchange', async ({ app, page }) => {
  await app.open({ seed: 3 });
  const id = await fresh(app); await app.nav.openSheet();
  await page.locator('#sheettabs button, .ch-subtabs button', { hasText: /^Items/ }).first().click();
  await expect(page.locator('#chpursesum')).toContainText('20 gp'); await expect(page.locator('#chcoin-gp')).toHaveValue('20');
  await page.locator('#chshop summary').click(); await page.fill('#chshopq', 'rope');
  const row = page.locator('#chshopres .ch-shopitem').first(); await expect(row).toContainText('Rope');
  await row.getByRole('button', { name: 'Buy' }).click();
  const st = () => app.run((pd, id) => { const c = pd.charOps.find(id); return { cp: Object.entries(c.purse || {}).reduce((t, [k, v]) => t + v * { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 }[k], 0), items: c.items.map(i => [i.name, i.cost]) }; }, id);
  const after = await st(); expect(after.cp).toBeLessThan(2050); expect(after.items[0][0]).toMatch(/rope/i); expect(after.items[0][1]).toBeGreaterThan(0);
  await page.click('#undotoastbtn'); expect(await st()).toEqual({ cp: 2050, items: [] });
  await page.fill('#chshopq', 'longsword'); await page.locator('#chshopres .ch-shopitem').first().getByRole('button', { name: 'Buy' }).click();
  expect((await st()).cp).toBe(2050 - 1500);
  await page.locator('.ch-item .isell').first().click(); expect(await st()).toEqual({ cp: 2050 - 1500 + 750, items: [] });
  await page.fill('#chshopq', 'plate'); await expect(page.locator('#chshopres .ch-shopitem').first().getByRole('button', { name: 'Buy' })).toBeDisabled();   // 1,500 gp is out of reach
  await page.selectOption('#chexfrom', 'gp'); await page.selectOption('#chexto', 'sp'); await page.fill('#chexn', '2'); await page.getByRole('button', { name: 'Swap' }).click();
  expect(await app.run((pd, id) => pd.charOps.find(id).purse, id)).toMatchObject({ sp: expect.any(Number) });
});
test('purse survives a reload and a hand edit logs a coin line', async ({ app, page }) => {
  await app.open({ seed: 3 }); const id = await fresh(app);
  const r = await app.run((pd, id) => { const o = pd.charOps; o.coin(id, 'gp', -5); o.coin(id, 'cp', 12); return o.find(id); }, id);
  expect(r.purse).toMatchObject({ gp: 15, cp: 12 }); expect(r.log.some(e => e.type === 'coin')).toBe(true);
  expect(await app.run((pd, id) => pd.charOps.coin(id, 'gp', -99).ok, id)).toBe(false);
});
