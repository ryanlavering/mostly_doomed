// PD-348.34: the DM's Pause and a player's raised hand share one spot in the strip. PD-348.23: what the party has seen but does not see now is a third darker. PD-348.36: a second look, repeated searches, the sheet follows the turn.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, closeSheet } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { HELD_OPS } from '../src/table/pause.js';
import { tickBots } from '../src/table/botrun.js';
import { nowState } from '../src/table/now.js';
import { tellTimes } from '../src/table/encpane.js';
import { outOfSight } from '../src/map/los.js';
import { projectMap } from '../src/table/project.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true }; let s = 0;
const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++s }, ctx);
function table() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(8, 6)), label: 'Hall' });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } } } };
  g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }); g = red(g, 'g/place', { key: 'm:Orc 1', x: 5, y: 1 }); g = red(g, 'g/enc', {});
  return red(g, 'g/init', { rolls: [{ key: 'c:a', total: 20 }, { key: 'm:Orc 1', total: 5 }] });
}

test('@quick only the DM pauses; while paused players and bots do nothing, the DM can, and it goes on where it was', () => {
  const g = table(); expect(g.enc.phase).toBe('combat'); expect(red(g, 'g/pause', { on: true }, 'p1')).toBe(g);
  const h = red(g, 'g/pause', { on: true }); expect(h.halt).toBe(true); expect(red(h, 'g/pause', { on: true })).toBe(h);
  const step = { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }] };
  expect(red(g, 'g/move', step, 'p1')).not.toBe(g); expect(red(h, 'g/move', step, 'p1')).toBe(h); expect(red(h, 'g/endturn', {}, 'p1')).toBe(h); expect(red(h, 'g/move', step)).not.toBe(h);
  const sent = []; tickBots({ view: () => ({ me: 'dm', game: h }), submit: k => sent.push(k), emit() {} }, h, { bag: {} }, {}, { autoMonsters: true }); expect(sent).toEqual([]);
  expect(nowState(h, 'dm', { isDM: true })).toMatchObject({ chip: 'Paused', actions: [{ id: 'resume' }] }); expect(nowState(h, 'p1', {}).actions).toEqual([]);
  const { quiet: _a, ...back } = red(h, 'g/pause', { on: false }), { quiet: _b, ...was } = g; expect(back).toEqual(was);
  for (const k of ['g/roll', 'g/vote', 'g/raise', 'g/card', 'g/fxdone']) expect(HELD_OPS.has(k)).toBe(false);
});

test('@quick a hand is one\'s own to raise; its owner or the DM lowers it', () => {
  const g = table(), up = red(g, 'g/raise', { up: true }, 'p1'); expect(up.hands).toEqual({ p1: true }); expect(red(up, 'g/raise', { up: true }, 'p1')).toBe(up);
  expect(red(g, 'g/raise', { up: true, uid: 'p1' })).toBe(g); expect(red(up, 'g/raise', { up: false, uid: 'p1' }, 'p2')).toBe(up);
  expect(red(up, 'g/raise', { up: false }, 'p1').hands).toEqual({}); expect(red(up, 'g/raise', { up: false, uid: 'p1' }).hands).toEqual({});
});

test('@quick a second look adds to what is known, and the same search line is told once with its count', () => {
  let g = red(table(), 'g/loot', { id: 'cap', x: 2, y: 1, kind: 'npc', label: 'Odalys' });
  const look = (total, text) => { g = red(g, 'g/exam', { id: 'cap', key: 'c:a' }, 'p1'); const id = g.exams[0].id; g = red(g, 'g/check', { id, skill: 'medicine', dc: 12 }); g = red(g, 'g/checkres', { id, total }, 'p1'); if (text) g = red(g, 'g/know', { id: 'cap', text, more: true }); g = red(g, 'g/exdone', { id }); return g.loot[0]; };
  expect(look(15, 'Bruised ribs.')).toMatchObject({ known: true, fact: 'Bruised ribs.' }); expect(look(18, 'A guild tattoo.').fact).toBe('Bruised ribs. A guild tattoo.'); expect(look(5)).toMatchObject({ known: true, fact: 'Bruised ribs. A guild tattoo.' });
  expect(tellTimes(['a', 'a', 'a', 'b', 'a'])).toEqual(['a (3 times)', 'b', 'a']); expect(tellTimes([])).toEqual([]);
});

test('@quick out of sight is what is known and not in view; fog is never in it, and the map says when sight is on', () => {
  const m = makeMap(7, 3); for (const y of [0, 1, 2]) setKind(m, 3, y, 's'); setKind(m, 6, 0, 'u');
  const out = outOfSight(m, [{ x: 1, y: 1, sz: 1 }]); expect(out.has('5,1')).toBe(true); expect(out.has('1,2')).toBe(false); expect(out.has('3,1')).toBe(false); expect(out.has('6,0')).toBe(false); expect(outOfSight(m, []).size).toBe(0);
  expect(projectMap({ ...m, sight: true }).sight).toBe(true); expect('sight' in projectMap(m)).toBe(false);
  const g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(m), label: '', sight: true }); expect(g.map.sight).toBe(true);
});

test('two phones: a raised hand reaches the DM, Pause and Resume, the sheet follows the turn, and the far room dims', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); for (const p of [page, b]) await p.setViewportSize({ width: 390, height: 844 }); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const [{ loadMapRecord }, { makeMap, setKind, encode }] = await Promise.all([import('/src/map/mappane.js'), import('/src/map/grid.js')]), m = makeMap(10, 8); for (let y = 0; y < 8; y++) setKind(m, 6, y, 's'); loadMapRecord(window.__pdTable, { enc: encode(m), name: 'Two rooms' }); });
  const cid = await b.evaluate(() => { window.__pd.bag.active.character = window.__pd.charOps.create('Spare'); return localStorage.getItem('pd.table.cid'); });
  await page.evaluate(c => { localStorage.setItem('pd.table.automon', '0'); localStorage.setItem('pd.table.los', '1'); const t = window.__pdTable; t.submit('g/place', { key: 'c:' + c, x: 1, y: 1 }); t.submit('g/enc', {}); }, cid);
  await until(b, () => window.__pdTable.view().game.map.sight === true);
  const light = (x, y) => b.evaluate(([x, y]) => { const c = document.querySelector('#tabledrawer canvas'), k = c.width / +c.dataset.w, d = c.getContext('2d').getImageData(Math.round((x + .5) * k), Math.round((y + .5) * k), 1, 1).data; return d[0] + d[1] + d[2]; }, [x, y]);
  await expect.poll(async () => { const near = await light(3, 5), far = await light(8, 5); return far / near; }).toBeLessThan(.8); expect(await light(8, 5) / await light(3, 5)).toBeGreaterThan(.5);   // a third darker, not dark
  await b.locator('#tabledrawer canvas').scrollIntoViewIfNeeded(); await b.screenshot({ path: 'test-results/shots/pd348-23-dim.png' });
  const strip = p => p.locator('#tabledrawer [data-now]'), top = p => p.locator('#tabledrawer [data-top]');   // PD-460: hand and pause are in the top line
  await top(b).getByRole('button', { name: 'Raise your hand' }).click(); await expect(strip(page)).toContainText('Ben raised a hand.'); await expect(page.locator('#partybtn')).toHaveText('Table ✋');
  await page.screenshot({ path: 'test-results/shots/pd348-34-hand.png' }); await strip(page).locator('.nowhand').getByRole('button', { name: 'Pause' }).click();
  await expect(strip(b)).toContainText('Paused by the DM'); await b.screenshot({ path: 'test-results/shots/pd348-34-paused.png' });
  await strip(page).getByRole('button', { name: 'Lower it' }).click(); await expect(top(b).getByRole('button', { name: 'Raise your hand' })).toBeVisible();
  for (const p of [page, b]) expect(await p.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1);
  await strip(page).getByRole('button', { name: 'Resume' }).click(); await until(b, () => !window.__pdTable.view().game.halt); await expect(top(page).getByRole('button', { name: 'Pause the game' })).toBeVisible();
  await page.evaluate(() => window.__pdTable.submit('g/place', { key: 'm:Orc 1', x: 3, y: 1 })); await until(page, () => (window.__pdTable.view().game.enc || {}).phase === 'combat');
  await page.evaluate(() => { const t = window.__pdTable, e = t.view().game.enc; if (e.order[e.turn][0] === 'm') t.submit('g/endturn', {}); });
  await expect.poll(() => b.evaluate(() => window.__pd.bag.active.character)).toBe(cid);
});
