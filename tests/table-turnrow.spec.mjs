// MD-58 (owner, 2026-12-24): during a fight the party's tiles stand in turn order, and after it they are back where they were.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, justMe, until } from './helpers/table.mjs';
import { inTurnOrder } from '../src/table/partyrow.js';

const game = enc => ({ cards: { u: { card: { cid: 'a', name: 'A' } }, v: { card: { cid: 'b', name: 'B' } }, w: { card: { cid: 'c', name: 'C' } } }, npcs: { 'n:Mo': {} }, enc });
const row = enc => inTurnOrder(game(enc)).map(m => m.name).join('');
test('@quick turn order in combat only; somebody not in the order comes last', () => {
  const order = ['c:c', 'm:Orc', 'n:Mo', 'c:a'];
  expect(row(null)).toBe('ABCMo'); expect(row({ phase: 'free', order })).toBe('ABCMo'); expect(row({ phase: 'rolling', order })).toBe('ABCMo'); expect(row({ phase: 'combat', order })).toBe('CMoAB');
});
test('the tiles on a phone take turn order when the fight starts, and go back after it', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page);
  for (let i = 0; i < 3; i++) await randomIntoParty(page); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 3); await createMap(page); await until(page, () => !!window.__pdTable.view().game.map);
  const tiles = () => page.locator('#tabledrawer [data-partyrow] [data-mem^="c:"]').evaluateAll(l => l.map(e => e.dataset.mem)), was = await tiles(); expect(was).toHaveLength(3);
  await page.evaluate(ks => { const t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Orc', total: 1, kind: 'npc', hp: { cur: 15, max: 15 } }] };
    ks.forEach((key, i) => { t.submit('g/autoplay', { cid: key.slice(2), on: false }); t.submit('g/place', { key, x: 1, y: 1 + i }); }); t.submit('g/place', { key: 'm:Orc', x: 7, y: 7 });
    t.submit('g/enc', {}); t.submit('g/init', { rolls: [...ks.map((key, i) => ({ key, total: 10 + i })), { key: 'm:Orc', total: 11.5 | 0 }] }); }, was);
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat'); await expect.poll(tiles).toEqual([...was].reverse());
  await expect(page.locator('#tabledrawer [data-partyrow] .mem').first()).toHaveClass(/\bup\b/); await page.screenshot({ path: 'test-results/shots/md58-turn-row-390.png' });
  await page.evaluate(() => window.__pdTable.submit('g/enc', { end: true })); await page.evaluate(() => { const t = window.__pdTable; if (t.view().game.enc) t.submit('g/down', { key: 'm:Orc' }); });
  await until(page, () => (window.__pdTable.view().game.enc || {}).phase !== 'combat'); await expect.poll(tiles).toEqual(was);
});
