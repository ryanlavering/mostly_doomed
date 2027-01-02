// MD-297 (owner, 2027-01-01): "Street maps should include lampposts with lanterns attached."
import { test, expect } from './helpers/app.mjs';
import { justMe, until } from './helpers/table.mjs';
import { generate, LAYOUTS, reach } from '../src/map/gen.js';
import { kindAt, makeMap, setKind, encode } from '../src/map/grid.js';
import { isPost, lanternsOn, lanternLight, seenByLantern, underLantern } from '../src/map/lamppost.js';
import { sampleMap, SAMPLES } from '../src/map/samples.js';
import { describeCell } from '../src/map/describe.js';
import { whyNot, clear } from '../src/table/range.js';
import { seenFrom } from '../src/table/lamps.js';
import { projectMap } from '../src/table/project.js';
import { decode } from '../src/map/grid.js';

const night = { far: 6, time: 'night', sky: 'clear', out: true, kit: 'street' }, noon = { ...night, far: 12, time: 'noon' };
const at = m => (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? undefined : kindAt(m, x, y);
const posts = m => m.cells.flatMap((k, i) => isPost(k, i % m.w, Math.floor(i / m.w), at(m), 'street') ? [[i % m.w, Math.floor(i / m.w)]] : []);
const street = (mood = night, x = 12) => { const m = { ...makeMap(24, 9, 'o'), mood }; setKind(m, x, 4, 'h'); return m; };

test('@quick MD-297: street maps have lampposts, and every way stays open', () => {
  let some = 0, all = 0; for (const layout of LAYOUTS) for (let seed = 1; seed <= 60; seed++) { const m = generate({ place: 'street-market', layout, seed }), n = posts(m).length; all++; if (n >= 2) some++; const got = reach(m, m.entries[0].x, m.entries[0].y, m.secret); for (const [x, y] of posts(m)) expect(got.has(y * m.w + x)).toBe(true); }
  expect(some / all).toBeGreaterThan(.9); expect(posts(sampleMap(SAMPLES.find(s => s.id === 'market'))).length).toBe(5);
});
test('@quick MD-297: a lamppost is a square of half cover that stands alone in a street, and nothing tells of it before its neighbours are seen', () => {
  const m = street(); expect(posts(m)).toEqual([[12, 4]]); expect(isPost('h', 12, 4, at(m), 'room')).toBe(false);
  setKind(m, 13, 5, 't'); expect(posts(m)).toEqual([]); setKind(m, 13, 5, 'o'); setKind(m, 13, 4, 'u'); expect(posts(m)).toEqual([]); setKind(m, 13, 4, 's'); expect(posts(m)).toEqual([[12, 4]]);
});
test('@quick MD-297: lanterns burn from evening on, out of doors, and walls stop their light', () => {
  for (const time of ['evening', 'night', 'moonless']) expect(lanternsOn(street({ ...night, time })).length).toBe(1);
  for (const mood of [noon, { ...night, time: 'dawn' }, { ...night, out: false }, { ...night, kit: 'wood' }]) { expect(lanternsOn(street(mood))).toEqual([]); expect(lanternLight(street(mood)).size).toBe(0); }
  const m = street(); expect(lanternLight(m).get('14,4')).toBe(2); expect(lanternLight(m).get('20,4')).toBe(1); expect(lanternLight(m).has('22,4')).toBe(false);
  for (let y = 0; y < 9; y++) setKind(m, 15, y, 's'); expect(lanternLight(m).has('17,4')).toBe(false); expect(lanternLight(m).has('14,4')).toBe(true);
});
test('@quick MD-297: by night one sees and shoots what stands in the light from farther off, but not through fog', () => {
  const m = street(), eye = [{ key: 'c:a', x: 2, y: 4, sz: 1 }], g = { cards: {}, pos: {}, map: m };
  const see = map => seenFrom(g, map, eye); expect(see(m).has('12,4')).toBe(true); expect(see(m).has('13,4')).toBe(true); expect(see(m).has('15,4')).toBe(false);   // 12 squares, as by day
  expect(see(street(night, 20)).has('9,4')).toBe(false); expect(see(street(night, 20)).has('8,4')).toBe(true);   // no light there: six squares
  const fog = street({ ...night, far: 5, sky: 'fog' }); expect(see(fog).has('12,4')).toBe(false); expect(seenByLantern(m, eye, { radius: 6 }).has('12,4')).toBe(false);
  const bow = { ranged: true, range: 80, label: 'the bow' }, me = { x: 2, y: 4 }, lit = { x: 13, y: 4 }, dark = { x: 23, y: 4 };
  expect(underLantern(m, lit)).toBe(true); expect(clear(m, me, lit)).toBe(true); expect(whyNot(m, me, lit, bow)).toBe(null); expect(whyNot(m, lit, me, bow)).toMatch(/nobody sees farther than 30 ft/); expect(whyNot(m, lit, dark, bow)).toMatch(/nobody sees/); expect(whyNot(street(noon), lit, me, bow)).toBe(null);
});
test('@quick MD-297: what it says, and what leaves the DM', () => {
  const m = street(); expect(describeCell({ map: m }, 12, 4)).toMatchObject({ title: 'Lamppost · 12,4', lines: ['Its lantern is lit. Half cover: +2 AC for whoever stands here.'] }); expect(describeCell({ map: street(noon) }, 12, 4).lines[0]).toMatch(/^Its lantern is out/);
  const p = projectMap({ ...m, unrevealed: ['12,4'], secret: [], label: 'Street' }); expect(kindAt(decode(p.enc), 12, 4)).toBe('u'); expect(Object.keys(p.mood).sort()).toEqual(['far', 'kit', 'out', 'sky', 'time']);
});
test('MD-297: the lanterns light the street at night on a phone', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page);
  const show = mood => page.evaluate(async mood => { const M = await import('/src/map/mappane.js'), S = await import('/src/map/samples.js'), G = await import('/src/map/grid.js'), t = window.__pdTable, m = S.sampleMap(S.SAMPLES.find(s => s.id === 'market')), enc = G.encode(m); M.loadMapRecord(t, { enc, unrevealed: [], secret: [], name: 'Market', mood }); t.submit('g/map', { enc, label: 'Market', mood }); }, mood);
  await show(night); await until(page, () => (document.querySelector('[data-map]') || { dataset: {} }).dataset.lanterns === '5');
  const px = () => page.evaluate(() => { const c = document.querySelector('[data-map]'), k = c.width / 24, x = c.getContext('2d'); return [[9.5, 8.5], [1.5, 1.5]].map(([a, b]) => [...x.getImageData(Math.round(a * k), Math.round(b * k), 1, 1).data].slice(0, 3)); });
  const [lit, wall] = await px(); await page.locator('[data-map]').screenshot({ path: 'test-results/lamp-night.png' });
  await show(noon); await until(page, () => document.querySelector('[data-map]').dataset.lanterns === undefined); await page.locator('[data-map]').screenshot({ path: 'test-results/lamp-noon.png' });
  expect(lit[0]).toBeGreaterThan(lit[2]); expect(wall[2]).toBeGreaterThan(wall[0]);   // warm by the post; the top of a wall stays blue
});
