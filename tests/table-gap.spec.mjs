// MD-294 (owner, 2027-01-01): seen through a gap, with ground between that the party has not looked at, nobody found a way: every monster "cannot get at anybody" and the fight fizzled out. Monsters know their own place; heroes take it that there is a way.
import { test, expect } from './helpers/app.mjs';
import { justMe, until } from './helpers/table.mjs';
import { plan, hopeWay } from '../src/table/bots.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap, setKind } from '../src/map/grid.js';

const map = rows => { const m = makeMap(rows[0].length, rows.length); rows.forEach((r, y) => [...r].forEach((c, x) => setKind(m, x, y, c === '.' ? 'o' : c))); return m; };
const who = (x, y) => ({ x, y, sz: 1, reach: 5 }), at = (rows, pos) => ({ map: map(rows), mode: { diag: '555', move: 'turn' }, pos, enc: { down: {} } });
const act = (g, key, o = {}, attacks = [{ key: 'hit', reach: 5 }]) => plan(g, { key, hp: 20, maxHp: 20, speed: 30, role: 'melee', attacks }, o), kinds = s => s.map(x => x.t).join(' ');
//             0123456789
const SHOWN = ['....uuuu..', '....uuuu..', 'ssssssssss'], REAL = ['..........', '....ssss..', 'ssssssssss'];

test('@quick a monster goes through ground the party has not seen, on the map as it is; without that map it is stuck as before', () => {
  const g = at(SHOWN, { 'c:a': who(0, 1), 'm:O': who(9, 1) }); expect(kinds(act(g, 'm:O'))).not.toMatch(/dark|attack/);
  const s = act(g, 'm:O', { real: map(REAL) }); expect(kinds(s)).toMatch(/^(dash )?move dark/); const d = s.find(x => x.t === 'dark'), m = s.find(x => x.t === 'move'); expect(m.path.every(c => c.x >= 8)).toBe(true); expect(REAL[d.y][d.x]).toBe('.');
  if (!d.lit) { expect(SHOWN[d.y][d.x]).toBe('u'); expect(s.at(-1).t).toBe('dark'); }
  const near = at(SHOWN, { 'c:a': who(3, 1), 'm:O': who(8, 1) }), c = act(near, 'm:O', { real: map(REAL) }); expect(c.find(x => x.t === 'dark')).toMatchObject({ x: 4, y: 0, lit: true, ft: 20 }); expect(c.find(x => x.t === 'attack')).toMatchObject({ target: 'c:a' });   // round the wall and at them in one turn
});
test('@quick where everything is seen, the real map changes nothing; a wall is a wall; a map of another size is not used', () => {
  const pos = { 'c:a': who(0, 1), 'm:O': who(9, 1) }, g = at(REAL, pos); expect(act(g, 'm:O', { real: map(REAL) })).toEqual(act(g, 'm:O'));
  const shut = ['....s.....', '....s.....', 'ssssssssss'], x = at(['....uuuu..', '....uuuu..', 'ssssssssss'], pos); expect(kinds(act(x, 'm:O', { real: map(shut) }))).not.toMatch(/attack/); expect(kinds(act(x, 'm:O', { real: map(['...']) }))).not.toMatch(/dark/);
});
test('@quick a hero walks up to where the known ground ends and looks again, opens a door on the way, and stays when there is nothing to gain', () => {
  const g = at(SHOWN, { 'c:a': who(0, 1), 'm:O': who(9, 1) }), s = act(g, 'c:a'); expect(kinds(s)).toBe('move on endturn'); expect(s[0].path.at(-1).x).toBe(3); expect(s[1]).toMatchObject({ x: 3, look: true });
  expect(act(g, 'c:a', { real: map(REAL) })).toEqual(s);   // a hero is never given the real map's ways
  expect(hopeWay(at(SHOWN, { 'c:a': who(3, 0), 'm:O': who(9, 1) }), 'c:a', ['m:O'], 5, 30, '555')).toBe(null); expect(hopeWay(at(REAL, g.pos), 'c:a', ['m:O'], 5, 30, '555')).toBe(null);
  const door = at(['...suuuu..', '...Duuuu..', 'ssssssssss'], g.pos), o = act(door, 'c:a'); expect(kinds(o)).toBe('move door on endturn'); expect(o[1]).toMatchObject({ x: 3, y: 1 });
  expect(kinds(act(at(['...suuuu..', '...suuuu..', 'ssssssssss'], g.pos), 'c:a'))).toBe('endturn');   // walled in
});
test('@quick coming out of the dark costs the feet it took, on its own turn', () => {
  let n = 0, g = { ...game.init(), dm: 'dm' }; const red = (k, d) => { g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); };
  red('g/map', { enc: encode(map(SHOWN)), label: 'T' }); red('g/card', { card: { cid: 'a', name: 'Vex', hp: { cur: 9, max: 9 }, speed: 30 } }); red('g/place', { key: 'c:a', x: 2, y: 1 }); red('g/place', { key: 'm:O', x: 8, y: 1 }); red('g/enc', {}); red('g/init', { rolls: [{ key: 'm:O', total: 20 }, { key: 'c:a', total: 2 }] });
  red('g/move', { key: 'm:O', path: [{ x: 3, y: 1 }], forced: true, ft: 25 }); expect(g.pos['m:O']).toMatchObject({ x: 3, y: 1 }); expect(g.use['m:O'].ft).toBe(25);
  red('g/move', { key: 'c:a', path: [{ x: 1, y: 1 }], forced: true, ft: 5 }); expect((g.use['c:a'] || { ft: 0 }).ft).toBe(0);
});
test('in the game: an orc beyond unseen ground goes round through the dark and reaches the hero; the fight does not fizzle out', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 390, height: 800 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await until(page, () => window.__pdTable.view().ready);
  await page.evaluate(async () => {
    const P = await import('/src/table/party.js'), M = await import('/src/map/mappane.js'), { encode, makeMap, setKind } = await import('/src/map/grid.js'), t = window.__pdTable, pd = window.__pd, id = pd.charOps.create('Vex');
    pd.charOps.edit(id, { class: 'Fighter', level: 5, stats: { str: { base: 10 } }, hp: { cur: 200, max: 200 } }); pd.save(); P.seatCharacter(t, pd.charOps.find(id), true); t.submit('g/allowset', { quests: 'off', cast: 'off', beasts: 'off', pets: 'off', traps: 'off' });
    const m = makeMap(16, 8), un = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { setKind(m, x, y, x === 8 && y > 0 ? 's' : 'o'); if (x >= 7 && x <= 11) un.push(x + ',' + y); }   // a wall with its only gap at the top
    M.loadMapRecord(t, { enc: encode(m), unrevealed: un, secret: [], name: 'Gap' }); t.emit('state'); window.__cid = id;
  });
  await until(page, () => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, k = 'c:' + window.__cid; t.submit('g/place', { key: k, x: 1, y: 6 }); t.submit('g/place', { key: 'm:Orc 1', x: 13, y: 6 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: k, total: 5 }] }); });
  const words = () => page.evaluate(() => window.__pdTable.view().game.events.map(e => `${e.k} ${e.a || ''} ${e.w || ''}`)); await expect.poll(async () => (await words()).some(w => /^(hit|miss|crit|shot|down) /.test(w)), { timeout: 45000 }).toBe(true);
  expect((await words()).filter(w => /cannot get at/.test(w))).toEqual([]);
});
