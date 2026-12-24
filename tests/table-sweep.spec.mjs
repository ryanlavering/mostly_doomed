// MD-40, MD-41 (owner, 2026-12-23): after a fight the bots fan out over the unseen, gather at a find, and move on sooner; whoever is down is healed first.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { settled } from '../src/table/encounter.js';
import { seenShare, sweepPlan, rallyPlan, walkTo } from '../src/table/sweep.js';
import { tickBots } from '../src/table/botrun.js';

const me = () => ({ speed: 30 }), rows = l => ({ w: l[0].length, h: l.length, cells: l.join('').split('') });
const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const free = { phase: 'free', queue: [], down: {} };
/* a hall with the unseen on both sides */
const hall = () => rows(Array.from({ length: 9 }, () => 'uu' + 'o'.repeat(20) + 'uu'));

test('@quick two bots take different sides, never the same square, and a side just opened up goes first', () => {
  const g = { map: hall(), pos: { 'c:a': { x: 11, y: 4, sz: 1 }, 'c:b': { x: 12, y: 4, sz: 1 } }, enc: free, mode: {} }, p = sweepPlan(g, ['c:a', 'c:b'], me);
  expect(p.map(q => q.key).sort()).toEqual(['c:a', 'c:b']); const [a, b] = ['c:a', 'c:b'].map(k => p.find(q => q.key === k).path.at(-1)); expect(a.x).toBeLessThan(11); expect(b.x).toBeGreaterThan(12);
  const four = { ...g, pos: Object.fromEntries(['a', 'b', 'c', 'd'].map((k, i) => ['c:' + k, { x: 11 + i % 2, y: 4 + (i >> 1), sz: 1 }])) }, ends = sweepPlan(four, Object.keys(four.pos), me).map(q => q.path.at(-1)).map(e => e.x + ',' + e.y); expect(ends.length).toBe(4); expect(new Set(ends).size).toBe(4);
  const one = { ...g, pos: { 'c:a': { x: 11, y: 4, sz: 1 } } }, seenAt = {}; g.map.cells.forEach((c, i) => { if (c !== 'u') seenAt[i] = i % 24 > 19 ? 5 : 0; });   // one square nearer to the left edge, but the right one was opened just now
  expect(sweepPlan(one, ['c:a'], me)[0].path.at(-1).x).toBeLessThan(11); expect(sweepPlan(one, ['c:a'], me, { seenAt, round: 5 })[0].path.at(-1).x).toBeGreaterThan(11);
});
test('@quick a prize is for the nearest; a door in the way is asked for once; nothing unseen, nothing to do', () => {
  const g = { map: hall(), pos: { 'c:a': { x: 4, y: 4, sz: 1 }, 'c:b': { x: 15, y: 4, sz: 1 } }, enc: free, mode: {}, loot: [{ id: 'l', x: 16, y: 7, kind: 'item' }] }, p = sweepPlan(g, ['c:a', 'c:b'], me);
  expect(far(p.find(q => q.key === 'c:b').path.at(-1), { x: 16, y: 7 })).toBeLessThanOrEqual(1); expect(p.find(q => q.key === 'c:a').path.at(-1).x).toBeLessThan(4);
  const d = { map: rows(['ssss', 'ooDu', 'ssss']), pos: { 'c:a': { x: 1, y: 1, sz: 1 }, 'c:b': { x: 0, y: 1, sz: 1 } }, enc: free, mode: {} }, q = sweepPlan(d, ['c:a', 'c:b'], me);
  expect(q.filter(x => x.door)).toEqual([{ key: 'c:a', path: [], door: { x: 2, y: 1, act: 'open' } }]); expect(sweepPlan(d, ['c:a'], me, { shut: new Set(['2,1']) })).toEqual([]);
  expect(sweepPlan({ ...d, map: rows(['ssss', 'ooos', 'ssss']) }, ['c:a', 'c:b'], me)).toEqual([]);
});
test('@quick they gather around a find, and the share seen counts open ground only', () => {
  const g = { map: hall(), pos: { 'c:a': { x: 3, y: 1, sz: 1 }, 'c:b': { x: 14, y: 7, sz: 1 }, 'c:c': { x: 8, y: 4, sz: 1 } }, enc: free, mode: {} }, at = { x: 9, y: 4 }, p = rallyPlan(g, ['c:a', 'c:b', 'c:c'], me, at);
  expect(p.map(x => x.key).sort()).toEqual(['c:a', 'c:b']); for (const x of p) expect(far(x.path.at(-1), at)).toBeLessThan(far(g.pos[x.key], at));
  expect(walkTo(g, 'c:c', me(), at, 1)).toEqual({ path: [], left: 0 });
  expect(seenShare(rows(['ssss', 'oooo', 'ssss']), rows(['uuuu', 'ooou', 'uuuu']))).toBe(.75); expect(seenShare(null, rows(['o']))).toBe(0);
});

function table(map, pos, dying = {}) {
  let n = 0, g = { ...game.init(), dm: 'dm' }; const sent = [];
  const t = { meta: { roomId: 'sweep' + Math.random() }, view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d = {}) => { sent.push([k, d]); g = game.reduce(g, { k, d, a: 'dm', s: ++n }, { host: 'dm', isActive: () => true }); return true; } };
  t.submit('g/map', { enc: encode(map), label: 'T' }); const ids = Object.keys(pos);
  g = { ...g, cards: Object.fromEntries(ids.map(c => ['s' + c, { seat: true, bot: true, card: { cid: c, name: c.toUpperCase(), cls: 'Fighter', speed: 30, hp: { cur: dying[c] ? 0 : 9, max: 9 }, conds: [] } }])) };
  for (const c of ids) t.submit('g/place', { key: 'c:' + c, ...pos[c] }); t.submit('g/enc', {}); g = { ...g, dying: Object.fromEntries(Object.keys(dying).map(c => ['c:' + c, { s: 0, f: 0, st: 'stable', due: false }])) };
  return { t, sent, g: () => g, set: x => { g = { ...g, ...x }; } };
}
const play = async (T, pd, opts, until, n = 400) => { const st = {}; for (let i = 0; i < n && !until(T); i++) { tickBots(T.t, T.g(), pd, st, { exploreAfter: 0, freeDelay: 0, rng: () => .5, ...opts }); for (const q of T.g().enc.queue) T.t.submit('g/qgo', { id: q.id }); await new Promise(r => setTimeout(r, 4)); } };
const plain = { bag: { characters: [] }, attacksOf: () => [] };

test('@quick with nine tenths seen, five more moves by the party and it is done; with less, three rounds in which nobody finds anything', async () => {
  const pos = { a: { x: 10, y: 4 }, b: { x: 11, y: 4 }, c: { x: 10, y: 5 }, d: { x: 11, y: 5 } }, moves = T => T.sent.filter(x => x[0] === 'g/qgo').length;
  const after = T => { T.set({ enc: { ...T.g().enc, down: { 'm:Rat': true } } }); return T; };   // a foe has fallen here
  const A = after(table(hall(), pos)); await play(A, plain, { fought: () => true, share: () => .95 }, T => settled(T.g())); expect(settled(A.g())).toBe(true); expect(moves(A)).toBe(5);
  const B = after(table(hall(), pos)); await play(B, plain, { fought: () => true, share: () => .5 }, T => settled(T.g())); expect(settled(B.g())).toBe(true); expect(moves(B)).toBeGreaterThan(5); expect(moves(B)).toBeLessThanOrEqual(12);
  const C = table(hall(), pos); await play(C, plain, { fought: () => false }, T => moves(T) >= 1); expect(C.sent.find(x => x[0] === 'g/queue')[1].way).toBe(true);   // before a fight: one goes ahead, as ever
});
test('@quick the fallen are healed after a fight: the cleric walks over and spends a slot; else a potion, the fallen one\'s own too; the dead are left', async () => {
  const mk = (over = {}) => { const chars = ['a', 'b'].map(id => ({ id, hp: { cur: id === 'b' ? 0 : 9, max: 9 }, class: 'Fighter' })), log = []; let potions = { a: 0, b: 0, ...over.potions };
    return { log, chars, pd: { bag: { characters: chars }, attacksOf: () => [], healFor: c => c === 'a' && over.cleric ? { kind: 'slot', left: 2 } : { kind: 'none' }, castHeal: () => { log.push('cure'); return { ok: true, level: 1 }; }, hasPotion: c => potions[c] > 0, giveAwayPotion: c => { log.push('potion ' + c); potions[c]--; return { ok: true }; }, healChar: (c, n) => { const x = chars.find(y => y.id === c); x.hp.cur = Math.min(9, x.hp.cur + n); } } }; };
  const go = async over => { const T = table(hall(), { a: { x: 3, y: 4 }, b: { x: 15, y: 4 } }, { b: 1 }), m = mk(over); if (over.cleric) T.g().cards.sa.card.cls = 'Cleric'; if (over.dead) T.set({ dying: { 'c:b': { s: 0, f: 3, st: 'dead', due: false } } });
    await play(T, m.pd, { fought: () => true, share: () => .5 }, x => !x.g().dying['c:b'] || settled(x.g())); return { ...m, up: !T.g().dying['c:b'], at: T.g().pos['c:a'] }; };
  const c = await go({ cleric: true }); expect(c.log).toEqual(['cure']); expect(c.up).toBe(true); expect(far(c.at, { x: 15, y: 4 })).toBe(1);
  const p = await go({ potions: { b: 1 } }); expect(p.log).toEqual(['potion b']); expect(p.up).toBe(true);
  const q = await go({ potions: { a: 1 } }); expect(q.log).toEqual(['potion a']); expect(q.up).toBe(true);
  expect((await go({})).up).toBe(false); expect((await go({ cleric: true, dead: true })).log).toEqual([]);
});
