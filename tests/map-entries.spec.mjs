// PD-427: maps have named ways in; Place party puts the party there and lights it. Players never get the entries.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, useSampleMap, done, openSheet } from './helpers/table.mjs';
import { SAMPLES, sampleMap, sampleExport } from '../src/map/samples.js';
import { startSpots } from '../src/map/scene.js';
import { entryPart, cleanEntries } from '../src/map/entries.js';
import { kindAt, blocks } from '../src/map/grid.js';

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

test('Place party enters at the chosen way in, which is lit, and the player never gets the entries', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await useSampleMap(page, 'crossroads'); await done(page);
  await openSheet(page, 'turns'); await page.locator('#tabledrawer select[aria-label="Party enters at"]').selectOption({ label: 'North road' });
  await page.getByRole('button', { name: 'Place party' }).click();
  await until(b, () => Object.keys(window.__pdTable.view().game.pos).some(k => k[0] === 'c'));
  const seen = await b.evaluate(() => { const g = window.__pdTable.view().game, p = Object.entries(g.pos).find(([k]) => k[0] === 'c')[1], at = (x, y) => g.map.cells[y * g.map.w + x]; return { x: p.x, y: p.y, north: at(11, 1), south: at(11, 16), keys: JSON.stringify(g).includes('North road') }; });
  expect([seen.x, seen.y]).toEqual([11, 1]); expect(seen.north).not.toBe('u'); expect(seen.south).toBe('u'); expect(seen.keys).toBe(false);
});
