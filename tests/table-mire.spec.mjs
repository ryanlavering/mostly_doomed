// MD-209: Web and Entangle leave their mark on the ground: it is slow going while the caster concentrates, and webs catch whoever walks in or begins a turn there.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { spellsOn, tickBoons } from '../src/table/boons.js';
import { mires, catchesDue, layCatches, mirePart, inMire } from '../src/table/mire.js';
import { capture, restoreOp } from '../src/table/snapshot.js';
import { bestHinder, heroHinder } from '../src/table/castplan.js';
import { findPath, pathCost } from '../src/map/path.js';
import { tickCast } from '../src/table/castrun.js';
import { tickBots } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const O = Array(24 * 8).fill('o');
/** Two heroes at x 1 and 2, monsters where they are told; the area covers x 8 to 11, y 0 to 3. */
function world(foes, bot = false) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode({ w: 24, h: 8, cells: O }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(['a', 'b'].map(c => ['s' + c, { seat: true, bot, card: { cid: c, name: c.toUpperCase(), cls: 'Wizard', level: 5, hp: { cur: 30, max: 30 }, ac: 12, speed: 30, conds: [] } }])) };
  g = red(red(g, 'g/place', { key: 'c:a', x: 1, y: 1 }), 'g/place', { key: 'c:b', x: 2, y: 1 }); for (const [k, x, y = 1] of foes) g = red(g, 'g/place', { key: 'm:' + k, x, y });
  g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [{ key: 'c:a', total: 30 }, { key: 'c:b', total: 29 }, ...foes.map(([k], i) => ({ key: 'm:' + k, total: 9 - i }))] });
  const chars = [{ id: 'a', active: {} }, { id: 'b', active: {} }], w = { save: 1, laid: new Set(), get g() { return g; }, set g(v) { g = v; }, chars }, t = w.t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); return g !== o; } };
  w.pd = { bag: { characters: chars, init: { rows: foes.map(([name]) => ({ name, hp: { cur: 20, max: 20 }, ac: 10 })) } }, save() {}, charOps: { setConcentration: (id, x) => { chars.find(c => c.id === id).active = x ? { ['conc:' + x]: true } : {}; } }, monsterInfo: () => ({ speed: 30, mods: {}, attacks: [] }), attacksOf: () => [], rollSave: (_n, _a, o) => ({ ok: true, total: w.save, die: w.save, pass: w.save >= o.dc }) };
  w.cast = (boon, by = 'c:a') => { chars.find(c => 'c:' + c.id === by).active = { ['conc:' + { web: 'Web', entangle: 'Entangle' }[boon]]: true }; return t.submit('g/tpl', { shape: 'cube', x: 8, y: 2, dir: 0, size: 20, by, spell: boon, boon, save: 'dex', dc: 13, auto: true }); };
  w.settle = async () => { for (let i = 0; i < 6; i++) { tickCast(t, g, 'dm', true, w.pd); await new Promise(r => setTimeout(r, 5)); } }; w.tick = () => tickBoons(t, g, 'dm', true, w.pd, w.laid, () => {});
  w.to = k => { let i = 0; while (g.enc.order[g.enc.turn] !== k && i++ < 9) t.submit('g/endturn', {}); }; w.go = (k, ...path) => t.submit('g/move', { key: k, from: { x: g.pos[k].x, y: g.pos[k].y }, path: path.map(([x, y = 1]) => ({ x, y })) });
  return w;
}
const row = (a, b) => Array.from({ length: Math.abs(b - a) }, (_, i) => [a + Math.sign(b - a) * (i + 1)]);

test('@quick MD-209: every foot of it costs two, for whoever plans a way and for whoever walks it, until the caster lets go', () => {
  const w = world([['Orc 1', 14]]); expect(w.cast('entangle')).toBe(true); expect(mires(w.g)).toMatchObject([{ by: 'c:a', boon: 'entangle', size: 20 }]);
  const orc = w.g.pos['m:Orc 1']; expect(pathCost(w.g.map, orc, row(14, 9).map(([x, y = 1]) => ({ x, y }))).ft).toBe(5 * 2 + 10 * 3); expect(findPath(w.g.map, orc, { x: 7, y: 1 }).ft).toBeLessThan(5 * 3 + 10 * 4);   // round it, when that is shorter
  w.to('m:Orc 1'); w.go('m:Orc 1', ...row(14, 10)); expect(w.g.pos['m:Orc 1'].x).toBe(10); expect(w.g.use['m:Orc 1'].ft).toBe(30); expect(catchesDue(w.g)).toEqual([]);   // vines do not catch again
  w.tick(); expect(mires(w.g)).toHaveLength(1); w.chars[0].active = {}; w.tick(); expect(mires(w.g)).toEqual([]); expect(w.g.map.mire).toBeUndefined(); expect(pathCost(w.g.map, { x: 14, y: 1 }, [{ x: 13, y: 1 }, { x: 12, y: 1 }, { x: 11, y: 1 }]).ft).toBe(15);
});

test('@quick MD-209: webs stop a walk where it comes into them; a failed save holds, a made one lets it walk on, once a turn', async () => {
  const w = world([['Orc 1', 14]]); w.cast('web'); await w.settle(); w.tick(); expect(w.g.tpl).toEqual([]); expect(w.chars[0].active).toEqual({ 'conc:Web': true });
  w.to('m:Orc 1'); w.go('m:Orc 1', ...row(14, 9)); expect(w.g.pos['m:Orc 1'].x).toBe(11); expect(catchesDue(w.g)).toMatchObject([{ key: 'm:Orc 1' }]); expect(w.g.use['m:Orc 1'].came).toBe(true);
  expect(layCatches(w.t, w.g)).toBe(true); expect(w.g.tpl).toMatchObject([{ on: 'm:Orc 1', boon: 'web', save: 'dex', dc: 13, by: 'c:a' }]); expect(catchesDue(w.g)).toEqual([]); expect(layCatches(w.t, w.g)).toBe(false);
  w.save = 20; await w.settle(); expect(w.g.boons || {}).toEqual({}); expect(w.chars[0].active, 'the spell goes on').toEqual({ 'conc:Web': true }); w.go('m:Orc 1', [10]); expect(w.g.pos['m:Orc 1'].x).toBe(10); expect(catchesDue(w.g)).toEqual([]);
  w.to('c:a'); expect(catchesDue(w.g)).toEqual([]); w.to('m:Orc 1'); expect(catchesDue(w.g)).toHaveLength(1); w.save = 1; layCatches(w.t, w.g); await w.settle(); expect(spellsOn(w.g, 'm:Orc 1').web).toMatchObject({ by: 'c:a', dc: 13 });   // it begins a turn there
  w.to('c:a'); w.to('m:Orc 1'); expect(catchesDue(w.g), 'held already').toEqual([]); w.t.submit('g/stance', { key: 'm:Orc 1', act: 'escape', total: 20, d20: 20, skill: 'strength' }); expect(spellsOn(w.g, 'm:Orc 1')).toEqual({}); expect(catchesDue(w.g), 'free for this turn').toEqual([]);
});

test('@quick MD-209: a friend is caught like a foe; a spider is not; out of the webs one is free', async () => {
  const w = world([['Giant Spider 1', 9], ['Orc 1', 10]]); w.cast('web'); expect(w.g.tpl[0].hits).toEqual(['m:Orc 1']); await w.settle(); w.tick(); expect(spellsOn(w.g, 'm:Orc 1').web).toBeTruthy(); w.to('m:Giant Spider 1'); expect(catchesDue(w.g)).toEqual([]);
  w.t.submit('g/move', { key: 'm:Orc 1', forced: true, path: [{ x: 13, y: 1 }] }); w.tick(); expect(spellsOn(w.g, 'm:Orc 1')).toEqual({});
  w.g = { ...w.g, pos: { ...w.g.pos, 'c:b': { ...w.g.pos['c:b'], x: 6 } } }; w.to('c:b'); w.go('c:b', [7, 2], [8, 2], [9, 2]); expect(w.g.pos['c:b']).toMatchObject({ x: 8, y: 2 }); expect(catchesDue(w.g)).toMatchObject([{ key: 'c:b' }]);
  const web = heroHinder([{ id: 'w', name: 'Web', level: 2, time: 'action', range: 60, kind: 'area', boon: 'web', shape: 'cube', size: 20, save: 'dex', dc: 13, conc: true, slots: [2] }]), best = foe => { const x = world([1, 2, 3].map((i, at) => [`${foe} ${i}`, 9 + at])); x.to('c:a'); return bestHinder(x.g, 'c:a', web); }; expect(best('Orc').on).toHaveLength(3); expect(best('Giant Spider'), 'no slot is spent on spiders').toBe(null);
  for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.threat.webs('Orc')).toBe('boolean');
});

test('@quick MD-209: a new view of the map keeps it, a new map does not; a rewind brings it back; it ends with the fight and with the next spell', () => {
  const w = world([['Orc 1', 14]]); w.cast('web'); const enc = encode({ w: 24, h: 8, cells: O }), was = mires(w.g); expect(mires(red(w.g, 'g/map', { enc, label: 'T' }))).toEqual(was); expect(mires(red(w.g, 'g/map', { enc, label: 'U', fresh: true }))).toEqual([]);
  const s = capture(w.g); expect(mires(red(red(w.g, 'g/map', { enc, label: 'U', fresh: true }), 'g/restore', restoreOp(s)))).toEqual(was); expect(mirePart([{ id: 'x', by: 'c:a', boon: 'bless', shape: 'cube', x: 1, y: 1, size: 5 }, 3, { boon: 'web' }], w.g.map)).toEqual({});
  w.cast('entangle'); expect(mires(w.g).map(a => a.boon)).toEqual(['entangle']); expect(red(w.g, 'g/boon', { name: 'entangle', area: mires(w.g)[0].id, end: true }, 'ann')).toBe(w.g); w.t.submit('g/enc', { stop: true }); w.tick(); expect(mires(w.g)).toEqual([]);
});

test('@quick MD-209: a bot stopped by webs waits for its save and then goes on with the feet it has left; a bot lets a web go that nobody stands in', async () => {
  const w = world([['Orc 1', 14]]); w.pd.monsterInfo = () => ({ speed: 30, mods: { str: 0 }, attacks: [{ name: 'Axe', reach: 5, toHit: 4, damage: '1d6', type: 'slashing' }] }); w.g = { ...w.g, pos: { ...w.g.pos, 'c:b': { ...w.g.pos['c:b'], x: 9 } } }; w.g = { ...w.g, map: { ...w.g.map, cells: O.map((_, i) => Math.floor(i / 24) === 1 ? 'o' : 's') } };
  w.cast('web'); w.save = 20; w.t.submit('g/tplsave', { id: w.g.tpl[0].id, key: 'c:b', ok: true }); await w.settle(); w.to('m:Orc 1'); const state = {}, turn = async times => { for (let i = 0; i < times; i++) { tickBots(w.t, w.g, w.pd, state, { delay: 0, autoMonsters: true, rng: () => .5 }); await new Promise(r => setTimeout(r, 15)); } };
  for (let i = 0; i < 12 && !w.g.tpl.length; i++) await turn(1); expect(w.g.pos['m:Orc 1'].x).toBe(11); expect(w.g.tpl).toMatchObject([{ on: 'm:Orc 1', boon: 'web' }]); await turn(3); expect(w.g.pos['m:Orc 1'].x, 'it waits').toBe(11); expect(w.g.enc.order[w.g.enc.turn]).toBe('m:Orc 1');
  await w.settle(); for (let i = 0; i < 12 && w.g.pos['m:Orc 1'].x === 11; i++) await turn(1); expect(w.g.pos['m:Orc 1'].x, '15 ft done, 10 more for the next square').toBe(10); expect(w.g.boons || {}).toEqual({});
  const b = world([['Orc 1', 14]], true); b.cast('web'); await b.settle(); b.tick(); b.tick(); expect(b.chars[0].active).toEqual({}); b.tick(); expect(mires(b.g)).toEqual([]);
});

for (const width of [390, 320]) test(`MD-209 on a ${width} px phone: the webs are drawn on the floor for as long as they last`, async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width, height: 760 }); await app.open({ query: 'tablenet=loopback&seed=11' }); await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => { const t = window.__pdTable, pd = window.__pd, id = window.__cid = pd.charOps.create('Wren'); pd.charOps.edit(id, { class: 'Wizard', level: 3, hp: { max: 18, cur: 18 } }); pd.charOps.setConcentration(id, 'Web'); pd.bag.init = { ...(pd.bag.init || {}), rows: [{ id: 'r1', name: 'Goblin 1', hp: { max: 40, cur: 40 }, ac: 15 }] };
    t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Wizard', level: 3, hp: { max: 18, cur: 18 }, speed: 30 } }); t.submit('g/place', { key: 'c:' + id, x: 0, y: 6 }); t.submit('g/place', { key: 'm:Goblin 1', x: 5, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Goblin 1', total: 5 }] }); });
  await page.evaluate(() => window.__pdTable.submit('g/tpl', { shape: 'cube', x: 3, y: 4, dir: 0, size: 20, by: 'c:' + window.__cid, spell: 'Web', boon: 'web', save: 'dex', dc: 13, auto: true })); const cv = page.locator('#tabledrawer canvas[data-map]'); await expect(cv).toHaveAttribute('data-mire', '16'); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.tpl.length), { timeout: 15000 }).toBe(0);
  await page.waitForTimeout(400); await expect(cv).toHaveAttribute('data-mire', '16'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/web-${width}.png` });
  await page.evaluate(() => { window.__pd.charOps.setConcentration(window.__cid, ''); }); await expect(cv).not.toHaveAttribute('data-mire', /./, { timeout: 8000 });
});
