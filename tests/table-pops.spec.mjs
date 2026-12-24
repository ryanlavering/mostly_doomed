// PD-432: a number pops over a token that is hurt or healed, on every device that can see it.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, openMore, createMap, showBoard, openSheet, closeSheet } from './helpers/table.mjs';
import { hpNow, hpChanges, publicPop, popSize } from '../src/table/pops.js';

test('@quick changes are told once, as differences; a newcomer says nothing', () => {
  const g = { pos: { 'm:Orc 1': {}, 'c:a': {}, 'n:Bram': {}, 'm:New': {} }, cards: { p: { card: { cid: 'a', hp: { cur: 5, max: 9 } } } }, npcs: { 'n:Bram': { hp: { cur: 0, max: 9 } } } };
  const now = hpNow(g, [{ name: 'Orc 1', hp: { cur: 9, max: 15 } }]);
  expect(hpChanges({ 'm:Orc 1': { cur: 15, max: 15 }, 'c:a': { cur: 3, max: 9 }, 'n:Bram': { cur: 0, max: 9 } }, now)).toEqual([{ key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }]);
  expect(hpChanges({ 'm:Orc 1': { cur: 3, max: 7 } }, now)).toEqual([]);   // another creature under the same name
  expect([{ key: 'm:Orc 1', n: 17 }, { key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }].map(c => publicPop(c))).toEqual([{ key: 'm:Orc 1', up: true }, { key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }]);   // how much a monster heals stays with the DM
  const orc = { key: 'm:Orc 1', n: 17 }; expect([publicPop(orc, 'number'), publicPop(orc, 'none'), publicPop({ ...orc, n: -6 }, 'none')]).toEqual([orc, null, { ...orc, n: -6 }]);   // the house rule
});

test('@quick the badge grows with the token, within what can be read', () => { expect([6, 40, 80, 288].map(popSize)).toEqual([11, 17, 34, 56]); });

test('damage to a monster and healing of a character pop over their tokens for DM and player', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 1280, height: 1400 });   // the map and the fight list both in view
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 2 }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await expect(page.locator('.hpop')).toHaveCount(0);
  const hit = async (p, key, kind, n) => { await openSheet(p, 'turns'); await p.locator(`#tabledrawer [data-hp="${key}"]`).click(); await p.locator('#tabledrawer [data-hpedit] input').fill(String(n)); await p.locator('#tabledrawer [data-hpedit]').getByRole('button', { name: kind }).click(); await closeSheet(p); };
  for (const p of [page, b]) await p.evaluate(() => { window.__pops = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.classList && n.classList.contains('hpop') && window.__pops.push(n.dataset.pop + ' ' + n.textContent)))).observe(document.body, { childList: true }); });
  for (const p of [page, b]) await showBoard(p);
  await hit(page, 'm:Orc 1', 'Damage', 6); await showBoard(page);
  for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('m:Orc 1 -6');
  await hit(page, 'm:Orc 1', 'Heal', 5); await showBoard(page); for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('m:Orc 1 +');
  expect(await b.evaluate(() => { const g = window.__pdTable.view().game; return { told: g.elog.at(-1), pop: g.pops.at(-1).list[0] }; })).toMatchObject({ told: 'Orc 1 looks better.', pop: { key: 'm:Orc 1', up: true } }); expect(await b.evaluate(() => window.__pdTable.view().game.pops.at(-1).list[0].n)).toBeUndefined();
  // the DM changes the house rule, on the screen
  await openMore(page, 'tools'); await page.locator('[data-allowset] > summary').click(); await closeSheet(page); const rule = async v => { await openMore(page, 'tools'); await page.getByLabel('When a monster heals, players see').selectOption(v); await closeSheet(page); }, pops = () => b.evaluate(() => { const g = window.__pdTable.view().game; return [g.pops.at(-1).id, g.elog.join('|')]; });
  await rule('none'); await until(b, () => (window.__pdTable.view().game.allow || {}).heal === 'none'); const quiet = await pops(); await hit(page, 'm:Orc 1', 'Heal', 1); await page.waitForTimeout(1500); expect(await pops()).toEqual(quiet);
  await rule('number'); await until(b, () => window.__pdTable.view().game.allow.heal === 'number'); await hit(page, 'm:Orc 1', 'Damage', 4); await until(b, () => window.__pdTable.view().game.pops.at(-1).list[0].n === -4); await hit(page, 'm:Orc 1', 'Heal', 3); await until(b, () => { const g = window.__pdTable.view().game; return g.pops.at(-1).list[0].n === 3 && g.elog.at(-1) === 'Orc 1 regains 3 HP.'; });
  await showBoard(page); await hit(b, 'c:thorn', 'Heal', 2); await showBoard(b);
  for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('c:thorn +2');
  await b.screenshot({ path: 'test-results/shots/pd432-pops.png' });
  await expect(b.locator('.hpop')).toHaveCount(0, { timeout: 5000 });
});

test('a number never pops over an open screen; with the map in view it does', async ({ app, page, context }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await twoPlayers(app, page, context); await page.evaluate(() => localStorage.setItem('md.table.automon', '0')); await createMap(page);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 8 }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await page.waitForTimeout(700);   // the table notes the hit points it starts from
  await page.evaluate(() => { window.__pops = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.classList && n.classList.contains('hpop') && window.__pops.push(n.textContent)))).observe(document.body, { childList: true }); });
  const hurt = async n => { const was = await page.evaluate(() => (window.__pdTable.view().game.pops || []).length); await page.evaluate(n => { const pd = window.__pd; pd.bag.init.rows.find(r => r.name === 'Orc 1').hp.cur -= n; pd.save(); }, n); await until(page, w => (window.__pdTable.view().game.pops || []).length > w, was); await page.waitForTimeout(1200); };
  await openSheet(page, 'turns'); const box = await page.locator('#tabledrawer .hsheet').boundingBox(); expect(box.y).toBeLessThan(400); await hurt(2); expect(await page.evaluate(() => window.__pops)).toEqual([]);
  await closeSheet(page); await hurt(3); expect(await page.evaluate(() => window.__pops)).toContain('-3');
});
