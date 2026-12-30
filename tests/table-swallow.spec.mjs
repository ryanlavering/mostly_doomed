// MD-186: swallowed whole: who is, what happens in there, and the ways out.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { targets } from '../src/map/template.js';
import { TEXT } from '../src/monster-text.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { swallows } from '../src/rulesets/5e/threat.js';
import { playTurn, meOf, baseName, riderCard } from '../src/table/botrun.js';
import { foesOf, patientsOf } from '../src/table/bots.js';
import { insideOf, canSwallow, preyOf } from '../src/table/gullet.js';
import { tickGut } from '../src/table/gutrun.js';
import { condsIn, stanceWords } from '../src/table/stance.js';
import { clear, whyNot } from '../src/table/range.js';
import { heldBy } from '../src/table/conds.js';
import { monsterInfo } from '../src/hooks.js';

const mon = n => P.monsters.find(m => m.name === n), SIZE = { Behir: 3, Remorhaz: 3, Tarrasque: 4, Kraken: 4, 'Purple Worm': 4, 'Giant Frog': 1, 'Giant Toad': 2, Ogre: 2 };
/** `foe` at (8, 4), its turn; heroes at `at`. */
function table(foe, at = [[7, 4], [7, 5]], { species = 'Human', pass = false } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { key, said: [], saves: [] }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(24, 12)), label: 'T' });
  at.forEach(([x, y], i) => { red('g/card', { card: { cid: 'h' + i, name: 'Hero' + i, cls: 'Fighter', species, hp: { cur: 90, max: 90 }, speed: 30, ac: 10, conds: [] } }, 'p' + i); T.g = { ...T.g, cards: { ...T.g.cards, ['p' + i]: { ...T.g.cards['p' + i], seat: true, bot: true } } }; red('g/place', { key: 'c:h' + i, x, y }); });
  red('g/place', { key, x: 8, y: 4, sz: SIZE[foe] }); red('g/enc'); red('g/init', { rolls: [{ key, total: 30 }, ...at.map((_, i) => ({ key: 'c:h' + i, total: 20 - i }))] });
  T.row = { name: key.slice(2), ac: 10, total: 30, hp: { cur: 300, max: 300 } }; T.sheets = at.map((_, i) => ({ id: 'h' + i, hp: { cur: 90, max: 90 } }));
  T.pd = { bag: { characters: T.sheets, init: { rows: [T.row] } }, save() {}, monsterInfo: x => monsterInfo(mon(baseName(x))), attacksOf: () => [], rollSave: (who, ab, o) => { T.saves.push([who, ab, o.dc]); return { ok: true, total: 1, pass }; } };
  T.t = { meta: { roomId: 's' + foe }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red;
  T.hold = (k = 'c:h0') => red('g/cond', { key: k, name: 'grappled', on: true, by: key, src: 'x', dc: 15, ft: 30, also: ['restrained'] });
  T.tick = () => tickGut(T.t, T.g, T.pd, () => .5); T.turn = () => red('g/endturn', {}); T.log = () => T.g.events.map(e => e.w || e.x || '').join(' | ');
  T.play = o => playTurn(T.t, T.g, key, T.pd, { rng: () => .7, say: x => T.said.push(x), ...o }); return T;
}
const inside = T => insideOf(T.g, T.key);
/** Hero 0 is inside, by the short way. */
const eaten = (foe, at, o) => { const T = table(foe, at, o); T.hold(); expect(T.red('g/swallow', { key: T.key, target: 'c:h0' })).toBe(true); return T; };

test('@quick MD-186: the list says what the stat blocks say; every rule set answers', () => {
  const texts = Object.fromEntries(Object.keys(TEXT).map(n => [n, (TEXT[n].actions || []).map(a => a[1]).find(x => /\bswallowed\b/.test(x))]).filter(x => x[1]));
  expect(Object.keys(texts).filter(n => swallows(n)).sort()).toEqual(Object.keys(texts).sort());
  for (const [n, x] of Object.entries(texts)) {
    const S = swallows(n); expect(x, n).toContain(`(${S.dmg}) ${S.type} damage at the start of each`); expect(!!S.one, n).toBe(/only one (creature|target) swallowed/.test(x)); expect(!!S.save, n).toBe(/or be swallowed/.test(x)); expect(S.fits('Halfling'), n).toBe(true); expect(S.fits('Human'), n).toBe(!/Small or smaller/.test(x));
    if (S.out) { expect(x, n).toContain(`takes ${S.out.n} damage or more on a single turn`); expect(x, n).toContain(`DC ${S.out.dc} Constitution`); } else expect(x, n).not.toContain('regurgitate');
  }
  expect(swallows('constructor')).toBeNull(); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) { expect(R.threat.swallows('Goblin')).toBeNull(); expect(Array.isArray(R.conditions.INSIDE)).toBe(true); }
});
test('@quick MD-186: a behir swallows whom it holds with a bite, and that is its turn; whoever is inside is blinded and restrained, and shut off from everybody outside', async () => {
  const T = table('Behir'); T.hold(); expect(preyOf(T.g, T.key, meOf(T.g, T.key, T.pd).attacks)).toMatchObject({ target: 'c:h0' });
  await T.play(); expect(inside(T)).toEqual(['c:h0']); expect(heldBy(T.g, T.key)).toEqual([]); expect(T.said.filter(x => /Constrict/.test(x))).toEqual([]); expect(T.log()).toContain('swallows');
  expect(condsIn(T.g, 'c:h0')).toEqual(expect.arrayContaining(['blinded', 'restrained'])); expect(stanceWords(T.g, 'c:h0')).toContain('swallowed by Behir 1');
  const p = T.g.pos, h = p['c:h0'], o = p['c:h1'], m = p[T.key]; expect([h.x, h.y]).toEqual([m.x, m.y]);
  for (const [a, b, ok] of [[h, m, true], [m, h, false], [o, h, false], [h, o, false], [o, m, true]]) expect(clear(T.g.map, a, b)).toBe(ok);
  expect(whyNot(T.g.map, o, h, { reach: 60 })).toContain('inside'); expect(foesOf(T.g, 'c:h0')).toEqual([T.key]); expect(foesOf(T.g, T.key)).toEqual(['c:h1']); expect(patientsOf(T.g, 'c:h1')).toEqual([]);
  const ball = { shape: 'sphere', x: 9, y: 5, dir: 0, size: 20 }; expect(targets(ball, p)).toEqual(['c:h1', T.key]); expect(targets({ ...ball, by: 'c:h0' }, p)).toEqual(['c:h0', T.key]);
});
test('@quick MD-186: only one at a time for a behir, only the small for a frog, nobody it does not hold, and only on the DM\'s word', async () => {
  const T = eaten('Behir'); T.hold('c:h1'); expect(canSwallow(T.g, T.key, 'c:h1')).toBe(false); expect(preyOf(T.g, T.key, meOf(T.g, T.key, T.pd).attacks)).toBeNull();
  const R = eaten('Remorhaz'); R.hold('c:h1'); expect(R.red('g/swallow', { key: R.key, target: 'c:h1' })).toBe(true); expect(inside(R)).toEqual(['c:h0', 'c:h1']);
  const F = table('Giant Frog'); F.hold(); expect(F.red('g/swallow', { key: F.key, target: 'c:h0' })).toBe(false); expect(inside(eaten('Giant Frog', undefined, { species: 'Lightfoot Halfling' }))).toEqual(['c:h0']);
  const N = table('Behir'); expect(N.red('g/swallow', { key: N.key, target: 'c:h0' })).toBe(false); N.hold(); expect(N.red('g/swallow', { key: N.key, target: 'c:h0' }, 'p0')).toBe(false); expect(eaten('Behir').red('g/spit', { key: 'm:Behir 1' }, 'p0')).toBe(false);
  const O = table('Ogre'); O.hold(); expect(O.red('g/swallow', { key: O.key, target: 'c:h0' })).toBe(false);
});
test('@quick MD-186: a purple worm\'s bite swallows on a failed save, not on a passed one; a kraken\'s bite asks for no save', () => {
  const W = table('Purple Worm'), bite = meOf(W.g, W.key, W.pd).attacks.find(a => a.label === 'Bite'); riderCard(W.t, W.g, W.key, 'c:h0', bite, () => {}, W.pd); riderCard(W.t, W.g, W.key, 'c:h1', bite, () => {}, W.pd);
  expect(W.g.tpl.map(x => [x.on, x.save, x.dc, x.swallow])).toEqual([['c:h0', 'dex', 19, true], ['c:h1', 'dex', 19, true]]); W.red('g/tplsave', { id: W.g.tpl[0].id, key: 'c:h0', ok: true }); expect(inside(W)).toEqual([]); W.red('g/tplsave', { id: W.g.tpl[1].id, key: 'c:h1', ok: false }); expect(inside(W)).toEqual(['c:h1']);
  const K = table('Kraken'); riderCard(K.t, K.g, K.key, 'c:h0', meOf(K.g, K.key, K.pd).attacks.find(a => a.label === 'Bite'), () => {}, K.pd); expect(K.g.tpl).toEqual([]);
});
test('@quick MD-186: acid at the start of each of its turns, once, and not on the turn it swallowed', () => {
  const T = eaten('Giant Toad'), hp = () => T.sheets[0].hp.cur; T.tick(); expect(hp()).toBe(90); T.turn(); T.tick(); T.turn(); T.tick(); expect(hp()).toBe(90); T.turn(); T.tick(); const now = hp(); expect(now).toBeLessThan(90); expect(now).toBeGreaterThanOrEqual(72); T.tick(); expect(hp()).toBe(now); expect(T.log()).toContain('acid inside Giant Toad 1'); expect(T.sheets[1].hp.cur).toBe(90);
});
test('@quick MD-186: enough damage from inside in one turn and a failed save: spat out, prone, beside it; damage from outside or too little does nothing', async () => {
  const hit = (T, by, n) => playTurn(T.t, T.g, by, T.pd, { rng: () => .7, say() {}, steps: [{ t: 'attack', target: T.key, attack: 'x', at: { key: 'x', label: 'Sword', type: 'slashing', how: {}, reach: 5, bonus: 30, flat: n } }], reaction: true });
  for (const [by, n, pass, out] of [['c:h0', 30, false, true], ['c:h0', 30, true, false], ['c:h0', 29, false, false], ['c:h1', 60, false, false]]) {
    const T = eaten('Behir', undefined, { pass }); T.turn(); await hit(T, by, n); expect(T.row.hp.cur).toBe(300 - n); T.tick(); expect(inside(T)).toEqual(['c:h0']); T.turn(); T.tick();
    expect(inside(T), `${by} ${n} ${pass}`).toEqual(out ? [] : ['c:h0']); expect(T.saves).toEqual(by === 'c:h0' && n >= 30 ? [['Behir 1', 'con', 14]] : []);
    if (out) { const p = T.g.pos['c:h0'], m = T.g.pos[T.key]; expect(p.in).toBeUndefined(); expect(m.maw).toBeUndefined(); expect(p.x >= m.x && p.x < m.x + 3 && p.y >= m.y && p.y < m.y + 3).toBe(false); expect(T.g.enc.stance['c:h0'].prone).toBe(true); expect(condsIn(T.g, 'c:h0')).not.toContain('blinded'); }
  }
});
test('@quick MD-186: whoever is inside goes where the monster goes and cannot walk off; out when it is down or gone, or the fight is over', () => {
  const T = eaten('Behir'); expect(T.red('g/move', { key: T.key, from: { x: 8, y: 4 }, path: [{ x: 9, y: 4 }, { x: 10, y: 4 }] })).toBe(true); expect(T.g.pos['c:h0']).toMatchObject({ x: 10, y: 4, in: T.key }); expect(T.g.pos[T.key].maw).toBe(T.key);
  T.turn(); expect(T.red('g/move', { key: 'c:h0', from: { x: 10, y: 4 }, path: [{ x: 9, y: 4 }] })).toBe(false);
  for (const [k, d] of [['g/down', { key: T.key }], ['g/unplace', { key: T.key }], ['g/enc', { end: true }], ['g/move', { key: 'c:h0', forced: true, path: [{ x: 3, y: 3 }] }]]) { const X = eaten('Behir'); expect(X.red(k, d), k).toBe(true); if (k === 'g/down') expect(X.log()).toContain('crawls out of Behir 1'); const p = X.g.pos['c:h0']; expect(p, k).toBeTruthy(); expect(p.in, k).toBeUndefined(); expect(Object.values(X.g.pos).some(q => q.maw), k).toBe(false); }
});
test('@quick MD-186: a saved place keeps who is inside', () => {
  const T = eaten('Behir'), g = JSON.parse(JSON.stringify(T.g)); expect(T.red('g/restore', { label: 'x', pub: { ...g, map: { enc: encode(makeMap(24, 12)), label: 'T' } } })).toBe(true); expect(T.g.pos['c:h0']).toEqual(g.pos['c:h0']); expect(inside(T)).toEqual(['c:h0']);
});
