// Owner, 2026-12-21: attacks did not follow distance rules (every thrown or shot attack reached 60 ft, walls did not matter, a refused move did not stop the attack), and monsters stayed in the tracker after their fight.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet } from './helpers/table.mjs';
import { whyNot, rangeOf, coverOf } from '../src/table/range.js';
import { attacksOf, monsterInfo } from '../src/hooks.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { plan } from '../src/table/bots.js';
import { pickAttack } from '../src/table/attack.js';
import { playTurn } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

const ref = { weapon: n => PACK_SRD51.weapons.find(w => w.name.toLowerCase() === String(n).toLowerCase()) || null, armor: () => null };
const map = (walls = []) => ({ w: 40, h: 5, cells: Array.from({ length: 200 }, (_, i) => walls.some(([x, y, k]) => y * 40 + x === i) ? walls.find(([x, y]) => y * 40 + x === i)[2] || 's' : 'o') });
const at = (x, y = 2, sz = 1) => ({ x, y, sz });
const sword = { key: 's', label: 'Sword', reach: 5 }, dagger = { key: 'd', label: 'Dagger', reach: 5, thrown: true, range: 20 }, bow = { key: 'b', label: 'Shortbow', reach: 5, ranged: true, range: 80 };

test('@quick reach, thrown and bow ranges, large footprints, walls and doors', () => {
  expect(whyNot(map(), at(1), at(2), sword)).toBeNull(); expect(whyNot(map(), at(1), at(3), sword)).toMatch(/10 ft away.*reaches 5 ft/);
  expect(whyNot(map(), at(1), at(5), dagger)).toBeNull(); expect(whyNot(map(), at(1), at(6), dagger)).toMatch(/25 ft/);
  expect(whyNot(map(), at(1), at(17), bow)).toBeNull(); expect(whyNot(map(), at(1), at(18), bow)).toMatch(/85 ft/);
  expect(whyNot(map(), at(1, 2, 2), at(3), sword)).toBeNull();
  const wall = [0, 1, 2, 3, 4].map(y => [4, y]);
  expect(whyNot(map(wall), at(1), at(8), bow)).toMatch(/wall/); expect(whyNot(map(wall.map(([x, y]) => [x, y, y === 2 ? 'D' : 's'])), at(1), at(8), bow)).toMatch(/closed door/);
  expect(whyNot(map(wall.map(([x, y]) => [x, y, y === 2 ? 'O' : 's'])), at(1), at(8), bow)).toBeNull();
});

test('@quick one clear corner line is enough for a shot through an open door, and it gives half cover; walls still stop it', () => {
  const wall = [0, 1, 2, 3, 4].filter(y => y !== 2).map(y => [4, y]), full = [0, 1, 2, 3, 4].map(y => [4, y]); let corner = 0;
  for (let ay = 0; ay < 5; ay++) for (let by = 0; by < 5; by++) for (const bx of [5, 6, 8]) {
    expect(whyNot(map(full), at(1, ay), at(bx, by), bow)).toMatch(/wall/); const c = coverOf(map(wall), at(1, ay), at(bx, by));
    expect(whyNot(map(wall), at(1, ay), at(bx, by), bow)).toBe(whyNot(map(wall), at(bx, by), at(1, ay), bow));   // the same both ways
    if (c.by === 'half cover from a corner') { corner++; expect(c.ac).toBe(2); expect(whyNot(map(wall), at(1, ay), at(bx, by), bow)).toBeNull(); }
  }
  expect(corner).toBeGreaterThan(0);
});
test('@quick weapons and monsters know their own range', () => {
  const ch = { system: '5e', level: 1, stats: { str: 14, dex: 14, con: 10, int: 10, wis: 10, cha: 10 }, items: [{ id: 'i1', name: 'Dagger', type: 'melee', equipped: true }, { id: 'i2', name: 'Shortbow', type: 'ranged', equipped: true }, { id: 'i3', name: 'Longsword', type: 'melee', equipped: true }] };
  const by = n => attacksOf({ ...ch, items: ch.items.filter(i => i.name === n) }, ref).find(a => a.label.startsWith(n));   // one weapon in hand at a time (PD-365)
  expect(rangeOf(by('Dagger'))).toBe(20); expect(by('Shortbow').range).toBe(80); expect(rangeOf(by('Longsword'))).toBe(5);
  const g = monsterInfo(PACK_SRD51.monsters.find(m => m.name === 'Goblin'), ref).attacks; expect(g.map(rangeOf)).toEqual([5, 80]);
  const thug = PACK_SRD51.monsters.flatMap(m => monsterInfo(m, ref).attacks).find(a => a.name === 'Javelin' && a.thrown); expect(thug.ranged).toBe(false); expect(rangeOf(thug)).toBe(30);
});

const world = (foe, m = map()) => ({ map: m, mode: { diag: '555' }, pos: { 'c:a': at(1), 'm:G': foe }, enc: { down: {} } });
const me = attacks => ({ key: 'c:a', hp: 20, maxHp: 20, speed: 30, role: 'melee', attacks });
test('@quick bots close in, throw when they cannot arrive, dash when nothing reaches, and walk round a wall to shoot', () => {
  const t = (...a) => plan(...a).map(s => s.t + (s.attack ? ':' + s.attack : ''));
  expect(t(world(at(6)), me([dagger, sword]))).toEqual(['move', 'attack:d', 'endturn']);
  expect(t(world(at(11)), me([sword, dagger]))).toEqual(['move', 'attack:d', 'endturn']);
  expect(t(world(at(11)), me([sword]))).toEqual(['dash', 'move', 'endturn']);
  expect(t(world(at(30)), me([sword, dagger]))).not.toContain('attack:d');
  const m = map([1, 2, 3, 4].map(y => [3, y])), s = plan(world(at(6, 4), m), { ...me([bow]), role: 'ranged' }); expect(s.map(x => x.t)).toEqual(['move', 'attack', 'endturn']);
  const end = s[0].path.at(-1); expect(whyNot(m, at(end.x, end.y), at(6, 4), bow)).toBeNull();
});

const pdFor = attacks => ({ bag: { characters: [{ id: 'a', name: 'Vex', hp: { cur: 9, max: 9 } }], init: { rows: [{ name: 'G', hp: { cur: 9, max: 9 } }] } }, save() {}, attacksOf: () => attacks, monsterInfo: () => ({ speed: 30, attacks: [] }) });
test('@quick the Attack button and the attack itself both refuse what is out of reach, and no action is spent', () => {
  const pd = pdFor([{ ...sword, bonus: 5, damageKey: 'x' }]), g0 = { ...game.init(), dm: 'dm', ...world(at(6)), cards: { s: { seat: true, card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, conds: [] } } } };
  expect(pickAttack(g0, 'c:a', pd).why).toMatch(/nearest foe is 25 ft/);
  const bows = pdFor([{ ...bow, bonus: 5, damageKey: 'x' }]); expect(pickAttack({ ...g0, map: map([0, 1, 2, 3, 4].map(y => [4, y])) }, 'c:a', bows).why).toMatch(/wall/);
  const sent = [], said = []; playTurn({ view: () => ({ me: 'dm', host: 'dm', game: g0 }), submit: k => sent.push(k) }, g0, 'c:a', pd, { steps: [{ t: 'attack', target: 'm:G', attack: 's' }], say: n => said.push(n) });
  expect(sent).toEqual([]); expect(said.join()).toMatch(/cannot attack G: 25 ft away/);
});

test('defeated monsters leave the tracker when the fight ends, by victory or by hand; leaving the map takes the rest', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  const rows = () => page.evaluate(() => window.__pd.bag.init.rows.map(r => r.name));
  const setup = names => page.evaluate(ns => { const pd = window.__pd, t = window.__pdTable; pd.bag.init = { round: 1, turn: 0, rows: ['By hand', ...ns].map(name => ({ name, kind: 'npc', total: 0, ac: 12, hp: { cur: 5, max: 5 } })) }; pd.save(); t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); ns.forEach((n, i) => t.submit('g/place', { key: 'm:' + n, x: 6 + i, y: 2 })); t.submit('g/enc', {}); }, names);
  const fighting = () => page.waitForFunction(() => { const e = window.__pdTable.view().game.enc; return e && e.phase === 'combat' && Object.keys(localStorage).some(k => k.startsWith('md.table.fight.')); });
  await setup(['Orc 1', 'Orc 2']); await fighting();
  await page.evaluate(() => { for (const n of ['Orc 1', 'Orc 2']) window.__pdTable.submit('g/down', { key: 'm:' + n }); });
  await expect.poll(rows).toEqual(['By hand']);
  await page.evaluate(() => window.__pdTable.submit('g/enc', { stop: true })); await setup(['Bat 1', 'Bat 2']); await fighting();
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/down', { key: 'm:Bat 1' }); t.submit('g/enc', { stop: true }); });
  await expect.poll(rows).toEqual(['By hand', 'Bat 2']);
  await page.evaluate(() => import('/src/table/encpane.js').then(m => { const t = window.__pdTable; m.enterMap(t, t.view().game, { name: 'Next', enc: '6x5:30o' }); }));
  await expect.poll(rows).toEqual(['By hand']);
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.label === 'Next' && g.pos['c:thorn']; });
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/enc', {}); window.__pd.bag.log.push({ ts: Date.now() + 5, note: true, text: 'Long rest' }); });   // a rest in the log is not a roll
  await b.evaluate(() => { window.__most = 0; const t = window.__pdTable; setInterval(() => { const m = t.view().game.map; if (m && m.label.includes('Tankard')) window.__most = Math.max(window.__most, m.cells.filter(c => c !== 'u').length / m.cells.length); }, 30); });
  await page.evaluate(() => { localStorage.setItem('md.table.los', '1'); window.__pdTable.emit('state'); });
  await openSheet(page, 'turns'); const sel = page.locator('#tabledrawer select[aria-label="Next map"]'); await sel.selectOption({ index: 1 }); await sel.locator('xpath=..').getByRole('button', { name: 'Go' }).click();   // a built-in sample, with nothing saved
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.map && g.map.label !== 'Next' && g.pos['c:thorn']; });
  await page.waitForTimeout(1200); expect(await page.evaluate(() => window.__pdTable.view().game.feed.length)).toBe(0);
  const seen = await b.evaluate(() => { const g = window.__pdTable.view().game, n = g.map.cells.filter(c => c !== 'u').length; return { p: g.pos['c:thorn'], n, all: g.map.cells.length }; });   // run 8 friction 028: the party starts at the map's own start, in the dark
  expect(await b.evaluate(() => window.__most)).toBeLessThan(0.8);   // and it was never published whole, not even for a moment
  expect([seen.p.x, seen.p.y]).toEqual([12, 12]); expect(seen.n).toBeGreaterThan(5); expect(seen.n).toBeLessThan(seen.all * 0.8);
});

test('monsters wear a red ring, characters do not; a sheet Undo bar never covers the table on a phone', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context); await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('md.table.automon', '0'));
  await createMap(page); await until(b, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable; t.submit('g/place', { key: 'c:thorn', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 4, y: 1 }); });
  const red = () => page.evaluate(() => { const cv = document.querySelector('canvas[data-map]'), C = cv.width / +cv.dataset.w, x = cv.getContext('2d'); const n = cx => { const d = x.getImageData(cx * C, C, C, C).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && Math.abs(d[i + 1] - 64) < 25 && Math.abs(d[i + 2] - 64) < 25) k++; return k; }; return [n(1), n(4)]; });
  await expect.poll(async () => { const [pc, foe] = await red(); return pc === 0 && foe > 60; }).toBe(true);
  await expect(async () => { await page.locator('canvas[data-map]').screenshot({ path: 'test-results/shots/monster-ring.png', timeout: 2000 }); }).toPass({ timeout: 15000 });   // the drawer may redraw under it
  await page.evaluate(() => { let u = document.getElementById('undotoast'); if (!u) { u = document.createElement('div'); u.id = 'undotoast'; u.textContent = 'Medicine rolled.'; document.body.append(u); } u.hidden = false; });
  await expect(page.locator('#undotoast')).toBeHidden();
  await page.evaluate(() => { document.getElementById('charpanel').hidden = false; }); await expect(page.locator('#undotoast')).toBeVisible();   // over the character screens it shows
});
