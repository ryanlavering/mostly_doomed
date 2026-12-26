// PD-427: maps have named ways in; Place party puts the party there and lights it. Players get only those on squares they have seen (MD-82).
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, useSampleMap, done, openSheet } from './helpers/table.mjs';
import { SAMPLES, sampleMap, sampleExport } from '../src/map/samples.js';
import { startSpots } from '../src/map/scene.js';
import { entryPart, cleanEntries, seenWays } from '../src/map/entries.js';
import { projectMap } from '../src/table/project.js';
import { game } from '../src/table/pd-game.js';
import { makeMap, kindAt, blocks } from '../src/map/grid.js';

test('@quick every sample entry is on open ground with room for a party of four around it', () => {
  for (const smp of SAMPLES) {
    const m = sampleMap(smp);
    expect([smp.entries[0].x, smp.entries[0].y], smp.id).toEqual(smp.start);
    for (const e of smp.entries) {
      expect(blocks(kindAt(m, e.x, e.y)), `${smp.id} ${e.name}`).toBe(false);
      const spots = startSpots(m, ['a', 'b', 'c', 'd'], [e.x, e.y], [{ x: e.x, y: e.y }]);
      expect(spots.length, `${smp.id} ${e.name}`).toBe(4);
      for (const s of spots) { expect(Math.max(Math.abs(s.x - e.x), Math.abs(s.y - e.y))).toBeLessThanOrEqual(3); expect(s.x === e.x && s.y === e.y).toBe(false); }
    }
    expect(sampleExport(smp).entries).toEqual(smp.entries);
  }
  expect(entryPart({})).toEqual({});
  expect(cleanEntries([{ x: 1, y: 2, name: 'Ladder', dir: 'down' }, { x: 3, y: 2, name: 'B', dir: 'sideways' }])).toEqual([{ x: 1, y: 2, name: 'Ladder', dir: 'down' }, { x: 3, y: 2, name: 'B' }]);
  expect(cleanEntries([{ x: 1, y: 2 }, { x: -1, y: 0 }, null])).toEqual([{ x: 1, y: 2, name: 'Entry' }]);
});

test('@quick MD-82: players are told the ways on squares they have seen; none in the fog, none behind a secret door, none a bad op names', () => {
  const m = { ...makeMap(8, 4), label: 'T', unrevealed: ['7,1'], secret: ['3,0'], entries: [{ x: 0, y: 1, name: 'Road' }, { x: 7, y: 1, name: 'Stairs down', dir: 'down' }, { x: 3, y: 0, name: 'Hidden stair', dir: 'up' }] };
  const p = projectMap(m); expect(p.ways).toEqual([{ x: 0, y: 1 }]); expect(projectMap({ ...m, unrevealed: [] }).ways).toEqual([{ x: 0, y: 1 }, { x: 7, y: 1, dir: 'down' }]); expect('ways' in projectMap({ ...m, entries: [] })).toBe(false);
  expect(projectMap({ ...m, entries: m.entries.map(e => ({ ...e, known: true })) }).ways, 'MD-93: a way to a place they have been to has its name; an unseen one stays untold').toEqual([{ x: 0, y: 1, name: 'Road', known: true }]);
  expect(seenWays(m, [{ x: 40, y: 1, name: 'Off the map' }])).toEqual({});
  const red = d => game.reduce(game.init(), { k: 'g/map', a: 'dm', s: 1, d }, { host: 'dm', isActive: () => true }).map; expect(red(p).ways).toEqual(p.ways); expect('ways' in red({ ...p, ways: m.entries.slice(1) })).toBe(false); expect('ways' in red({ ...p, ways: 'x' })).toBe(false);
});
test('MD-82: a way the party finds is drawn in the Party view from then on', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context), names = p => p.evaluate(() => ((window.__pdTable.view().game.map || {}).ways || []).map(w => [w.x, w.y, w.dir, w.name].join()));
  const load = un => page.evaluate(async un => { const { encode, makeMap } = await import('/src/map/grid.js'), M = await import('/src/map/mappane.js'); M.importLocal(window.__pdTable, { enc: encode(makeMap(12, 8)), label: 'T', secret: [], unrevealed: un, entries: [{ x: 9, y: 4, name: 'Stairs down', dir: 'down' }] }); window.__pdTable.emit('state'); }, un);
  const green = p => p.evaluate(() => { const c = document.querySelector('#tabledrawer canvas[data-map]'), C = c.width / 12, d = c.getContext('2d').getImageData(8 * C, 3 * C, 3 * C, 3 * C).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 170 && d[i + 1] > d[i] + 40 && d[i + 1] > d[i + 2] + 30) n++; return n; });
  await load(['9,4']); await until(b, () => !!window.__pdTable.view().game.map); expect(await names(b)).toEqual([]);
  await page.locator('#tabledrawer [data-viewchip] select').selectOption('party'); await expect.poll(() => green(page)).toBe(0); expect(await green(b)).toBe(0);
  if (process.env.SHOTS) await page.setViewportSize({ width: 390, height: 740 });
  await load([]); await expect.poll(() => names(b)).toEqual(['9,4,down,']); await expect.poll(() => green(page)).toBeGreaterThan(20); await expect.poll(() => green(b)).toBeGreaterThan(20); if (process.env.SHOTS) { await page.locator('#tabledrawer [data-viewchip] select').selectOption('dm'); await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/exit.png` }); }
});

test('Place party enters at the chosen way in, which is lit, and the player gets that way in and not the unseen ones (MD-82)', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await useSampleMap(page, 'crossroads'); await done(page);
  await openSheet(page, 'turns'); await page.locator('#tabledrawer select[aria-label="Party enters at"]').selectOption({ label: 'North road' });
  await page.getByRole('button', { name: 'Place party' }).click();
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'c'));
  const seen = await b.evaluate(() => { const g = window.__pdTable.view().game, p = Object.entries(g.pos).find(([k]) => k[0] === 'c')[1], at = (x, y) => g.map.cells[y * g.map.w + x]; return { x: p.x, y: p.y, north: at(11, 1), south: at(11, 16), ways: g.map.ways, names: / road/.test(JSON.stringify(g)) }; });
  expect([seen.x, seen.y]).toEqual([11, 1]); expect(seen.north).not.toBe('u'); expect(seen.south).toBe('u'); expect(seen.ways).toEqual([{ x: 11, y: 1 }]); expect(seen.names, 'what the DM calls a way').toBe(false);
});
