// PD-348.13: while designing, what sight shows is provisional (recalculated when the party moves); hand reveals stay; monsters and the reward go back into hiding.
import { test, expect } from '@playwright/test';
import { designFog } from '../src/map/provisional.js';

test('designFog: sight reveals come and go, hand reveals never', () => {
  const all = ['0,0', '1,0', '2,0', '3,0'];
  // hand reveal of 3,0 is simply not in unrevealed or losSeen
  let r = designFog(['0,0', '1,0', '2,0'], [], new Set(['0,0', '1,0', '3,0']));
  expect(r.losSeen.sort()).toEqual(['0,0', '1,0']); expect(r.unrevealed).toEqual(['2,0']); expect(r.changed).toBe(true);
  r = designFog(r.unrevealed, r.losSeen, new Set(['2,0']));   // the party moved: 0,0 and 1,0 are fogged again, 2,0 shows, 3,0 (by hand) is untouched
  expect(r.losSeen).toEqual(['2,0']); expect(r.unrevealed.sort()).toEqual(['0,0', '1,0']);
  expect([...r.losSeen, ...r.unrevealed]).not.toContain('3,0');
  expect(designFog(r.unrevealed, r.losSeen, new Set(['2,0'])).changed).toBe(false);
  expect(all.length).toBe(4);
});

test('moving the party in design mode shows and hides a monster and the reward', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/index.html?lite&freshplay&tablenet=loopback');
  await page.waitForFunction(() => window.__pd && window.__pd.state);
  await page.evaluate(() => localStorage.setItem('pd.table.los', '1'));
  await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  // two rooms and a door at 12,1; the party stands in the left room; the DM opens and closes the door (stand-in for the party moving: sight is worked out again either way)
  const rec = (unrevealed, door) => page.evaluate(async ([unrevealed, door]) => {
    const M = await import('/src/map/mappane.js'), G = await import('/src/map/grid.js'), t = window.__pdTable;
    const w = 24, h = 3, cells = Array.from({ length: w * h }, (_, i) => (i % w === 12 ? (i === w + 12 ? door : 's') : 'o'));
    const all = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) all.push(x + ',' + y);
    const g = t.view().game, prev = JSON.parse(localStorage[Object.keys(localStorage).find(x => x.startsWith('pd.table.map.'))] || 'null');
    M.putRawLocal(t, JSON.stringify(prev && prev.autoPlaced !== undefined && unrevealed === null ? { ...prev, enc: G.encode({ w, h, cells }) } : { enc: G.encode({ w, h, cells }), unrevealed: unrevealed ? all : [], secret: [], label: 'Two rooms', bg: null, staged: { 'm:Orc 1': { x: 14, y: 1, sz: 1, reach: 5, auto: true } }, loot: [{ id: 'reward', x: 13, y: 1, kind: 'loot', label: 'a cup' }], hiddenRows: ['Orc 1'], autoPlaced: [], losSeen: [] }));
    M.publishMap(t, g);
  }, [unrevealed, door]);
  await rec(false, 'D');
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'c:tester', x: 2, y: 1 }));
  await page.waitForFunction(() => !!window.__pdTable.view().game.pos['c:tester']);
  await rec(true, 'D');   // then the scene goes dark, as Populate leaves it
  await page.waitForFunction(() => window.__pdTable.view().game.map.cells.some(c => c === 'u'));
  const seen = () => page.evaluate(() => ({ orc: !!window.__pdTable.view().game.pos['m:Orc 1'], cup: window.__pdTable.view().game.loot.some(l => l.id === 'reward') }));
  await page.waitForTimeout(1500);
  expect(await seen()).toEqual({ orc: false, cup: false });   // door shut: the far room is dark
  await rec(null, 'O');   // door open: sight reaches the far room
  await page.waitForFunction(() => !!window.__pdTable.view().game.pos['m:Orc 1'] && window.__pdTable.view().game.loot.some(l => l.id === 'reward'), null, { timeout: 15000 });
  await rec(null, 'D');   // door shut again: provisional, so the far room goes dark and they are hidden once more
  await page.waitForFunction(() => !window.__pdTable.view().game.pos['m:Orc 1'] && !window.__pdTable.view().game.loot.some(l => l.id === 'reward'), null, { timeout: 15000 });
  await expect(page.locator('#tabledrawer')).toContainText("Orc 1 is out of the party's sight again, so it is hidden until they see it.");   // PD-348.20: not without a word
  await rec(null, 'O');
  await page.waitForFunction(() => !!window.__pdTable.view().game.pos['m:Orc 1'], null, { timeout: 15000 });
});
