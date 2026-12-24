// Undo for a roll or a cast from the sheet (MD-45).
import { test, expect } from './helpers/app.mjs';
import { before, change, takeBack } from '../src/game/rollundo.js';

test('@quick only what the roll changed goes back, and not where something else came since', () => {
  const c = { id: 'a', hp: { max: 10, cur: 10 }, slots: { used: { 1: 0 } }, active: { adv: true } }, old = { ts: 1, character: 'a' }, bag = { characters: [c, { id: 'b', hp: { cur: 3 } }], log: [old] };
  const b = before(c, bag.log); c.slots = { used: { 1: 1 } }; delete c.active; c.conc = 'Bless'; bag.log.push({ ts: 2, character: 'a' }); const ch = change(b, c, bag.log);
  c.hp = { max: 10, cur: 4 }; c.conc = 'Hex'; bag.characters[1].hp.cur = 1; bag.log.push({ ts: 3, character: 'b' }, { ts: 2, character: 'b' });   // meanwhile at the table: hurt, another concentration, somebody else's rolls
  takeBack(ch, bag); expect(c).toEqual({ id: 'a', hp: { max: 10, cur: 4 }, slots: { used: { 1: 0 } }, active: { adv: true }, conc: 'Hex' });
  expect(bag.characters[1].hp.cur).toBe(1); expect(bag.log.map(e => [e.ts, e.character])).toEqual([[1, 'a'], [3, 'b'], [2, 'b']]);
  bag.characters.shift(); expect(() => takeBack(ch, bag)).not.toThrow();
});

test('@quick an initiative roll taken back: the old place in the list, or none; whose turn it is stays', () => {
  const c = { id: 'a' }, x = { name: 'X', total: 9 }, y = { name: 'Y', total: 3 }, bag = { characters: [c], log: [], init: { rows: [x, y], turn: 1, round: 2 } };
  let b = before(c, bag.log, bag.init); bag.init.rows = [{ name: 'A', total: 18, cid: 'a' }, x, y]; bag.init.turn = 2; let ch = change(b, c, bag.log, bag.init); takeBack(ch, bag); expect(bag.init).toEqual({ rows: [x, y], turn: 1, round: 2 });
  bag.init.rows = [x, { name: 'A', total: 5, cid: 'a' }, y]; b = before(c, bag.log, bag.init); bag.init.rows = [{ name: 'A', total: 18, cid: 'a' }, x, y]; ch = change(b, c, bag.log, bag.init); takeBack(ch, bag); expect(bag.init.rows.map(r => r.total)).toEqual([9, 5, 3]);
});

const slots = p => p.evaluate(() => { const c = window.__pd.bag.characters[0]; return Object.values((c.slots && c.slots.used) || {}).reduce((a, b) => a + b, 0); });
test('on the sheet: a roll and a spell can be taken back; the table hears of it; a roll the table made offers nothing', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 700 }); await page.goto('/index.html?tablenet=loopback&libs=local&seed=5'); await page.waitForFunction(() => window.__ready === true && window.__pdTable);
  const id = await page.evaluate(async () => { const pd = window.__pd, id = pd.charOps.create('Mira'); pd.charOps.edit(id, { species: 'Human', class: 'Wizard', level: 3, hitDie: 6, hp: { max: 17, cur: 17 }, spells: [{ id: 'z1', name: 'Burning Hands', mode: 'known' }] });
    pd.save(); const t = window.__pdTable; t.start('Ann'); return id; });
  await page.waitForFunction(() => window.__pdTable.view().ready); await page.waitForTimeout(1200);
  const undo = page.locator('#playroll').getByRole('button', { name: /^Undo/ }), n = () => page.evaluate(() => window.__pd.bag.log.length), feed = () => page.evaluate(() => window.__pdTable.view().game.feed.map(e => !!e.undone));
  await page.evaluate(id => window.__pd.rollAttack(id, 'init'), id); await page.waitForTimeout(300); await expect(undo).toHaveCount(0); const rows0 = await page.evaluate(id => ((window.__pd.bag.init || {}).rows || []).filter(r => r.cid === id).map(r => r.total), id), n0 = await n(), f0 = (await feed()).length;
  await page.evaluate(id => window.__pd.showSheet(id), id); await page.locator('#charlist .ch-row.go', { hasText: 'Initiative' }).first().click();
  await expect(undo).toBeVisible(); expect((await undo.boundingBox()).height).toBeGreaterThanOrEqual(43.5); expect(await n()).toBe(n0 + 1); await expect.poll(async () => (await feed()).length).toBe(f0 + 1);
  await page.screenshot({ path: 'test-results/shots/sheet-undo-390.png' });
  await expect(page.locator('#undotoast')).toBeHidden(); const init = () => page.evaluate(id => window.__pd.bag.init.rows.filter(r => r.cid === id).map(r => r.total), id); const now = await init(); expect(now.length).toBe(1);
  await undo.click(); expect(await init()).toEqual(rows0); expect(await n()).toBe(n0); await expect(page.locator('#playroll')).toBeHidden(); await expect.poll(async () => (await feed()).at(-1)).toBe(true);   // it stays in the table's list, marked
  // a spell: the slot comes back, damage taken meanwhile stays
  const row = page.locator('#charlist .ch-row.go', { hasText: 'Burning Hands' }).first(); await row.scrollIntoViewIfNeeded(); await row.click(); await expect.poll(() => slots(page)).toBe(1); await page.screenshot({ path: 'test-results/shots/sheet-undo-cast-390.png' });
  await page.evaluate(id => window.__pd.charOps.hp(id, 'damage', 5), id); await undo.click(); expect(await slots(page)).toBe(0); expect(await page.evaluate(() => window.__pd.bag.characters[0].hp.cur)).toBe(12);
});
