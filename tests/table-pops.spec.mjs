// PD-432: a number pops over a token that is hurt or healed, on every device that can see it.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until } from './helpers/table.mjs';
import { hpNow, hpChanges, publicPop } from '../src/table/pops.js';

test('@quick changes are told once, as differences; a newcomer says nothing', () => {
  const g = { pos: { 'm:Orc 1': {}, 'c:a': {}, 'n:Bram': {}, 'm:New': {} }, cards: { p: { card: { cid: 'a', hp: { cur: 5, max: 9 } } } }, npcs: { 'n:Bram': { hp: { cur: 0, max: 9 } } } };
  const now = hpNow(g, [{ name: 'Orc 1', hp: { cur: 9, max: 15 } }]);
  expect(hpChanges({ 'm:Orc 1': { cur: 15, max: 15 }, 'c:a': { cur: 3, max: 9 }, 'n:Bram': { cur: 0, max: 9 } }, now)).toEqual([{ key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }]);
  expect(hpChanges({ 'm:Orc 1': { cur: 3, max: 7 } }, now)).toEqual([]);   // another creature under the same name
  expect([{ key: 'm:Orc 1', n: 17 }, { key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }].map(publicPop)).toEqual([{ key: 'm:Orc 1', up: true }, { key: 'm:Orc 1', n: -6 }, { key: 'c:a', n: 2 }]);   // how much a monster heals stays with the DM
});

test('damage to a monster and healing of a character pop over their tokens for DM and player', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 1280, height: 1400 });   // the map and the fight list both in view
  await page.evaluate(() => localStorage.setItem('pd.table.automon', '0'));
  await page.getByRole('button', { name: 'Create map' }).click(); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd; pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc 1', kind: 'npc', total: 0, ac: 12, hp: { cur: 15, max: 15 } }] }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/enc', {}); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 2 }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await expect(page.locator('.hpop')).toHaveCount(0);
  const hit = async (p, key, kind, n) => { await p.locator(`#tabledrawer [data-hp="${key}"]`).click(); await p.locator('#tabledrawer [data-hpedit] input').fill(String(n)); await p.locator('#tabledrawer [data-hpedit]').getByRole('button', { name: kind }).click(); };
  for (const p of [page, b]) await p.evaluate(() => { window.__pops = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.classList && n.classList.contains('hpop') && window.__pops.push(n.dataset.pop + ' ' + n.textContent)))).observe(document.body, { childList: true }); });
  for (const p of [page, b]) await p.locator('#tabledrawer canvas[data-map]').scrollIntoViewIfNeeded();
  await hit(page, 'm:Orc 1', 'Damage', 6); await page.locator('#tabledrawer canvas[data-map]').scrollIntoViewIfNeeded();
  for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('m:Orc 1 -6');
  await hit(page, 'm:Orc 1', 'Heal', 5); await page.locator('#tabledrawer canvas[data-map]').scrollIntoViewIfNeeded(); for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('m:Orc 1 +');
  expect(await b.evaluate(() => { const g = window.__pdTable.view().game; return { told: g.elog.at(-1), pop: g.pops.at(-1).list[0] }; })).toMatchObject({ told: 'Orc 1 looks better.', pop: { key: 'm:Orc 1', up: true } }); expect(await b.evaluate(() => window.__pdTable.view().game.pops.at(-1).list[0].n)).toBeUndefined();
  await hit(b, 'c:thorn', 'Heal', 2);
  for (const p of [page, b]) await expect.poll(() => p.evaluate(() => window.__pops)).toContain('c:thorn +2');
  await b.screenshot({ path: 'test-results/shots/pd432-pops.png' });
  await expect(b.locator('.hpop')).toHaveCount(0, { timeout: 5000 });
});
