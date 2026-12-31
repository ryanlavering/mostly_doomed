// Run 10: three of its five MAJOR bugs were state carried over, or lost, at a boundary (a restore, a new fight, the next map). Here every field has a written policy, and a field without one fails the test:
// whoever adds state has to say what happens to it.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { capture, restoreOp, sheetOf, sheetPatch } from '../src/table/snapshot.js';
import { newCharacter } from '../src/characters.js';

let n = 0; const ctx = { host: 'dm', isActive: () => true }, red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, ctx);
const enc = encode({ w: 12, h: 8, cells: Array.from({ length: 96 }, () => 'o') });
const start = g => { for (const [key, x] of [['c:a', 1], ['c:b', 2], ['m:Orc 1', 3], ['m:Orc 2', 9]]) g = red(g, 'g/place', { key, x, y: 1 }); g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: ['c:a', 'm:Orc 1', 'c:b', 'm:Orc 2'].map((key, i) => ({ key, total: 20 - i })) }); };
/** A fight in full swing: something in every field that play can fill. */
function busy() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/rules', { id: '5e' }); g = red(g, 'g/map', { enc, label: 'One' });
  for (const cid of ['a', 'b']) g = red(g, 'g/seat', { bot: false, card: { cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30 } });
  g = start(g); g = red(g, 'g/loot', { id: 'gem', x: 1, y: 2, label: 'a gem' }); g = red(g, 'g/take', { id: 'gem', key: 'c:a' }); g = red(g, 'g/loot', { id: 'cup', x: 6, y: 6, label: 'a cup' }); g = red(g, 'g/feats', { list: [{ id: 'f1', x: 5, y: 5, name: 'a well', text: 'Deep.' }] });
  g = red(g, 'g/allowset', { res: 'all' }); g = red(g, 'g/res', { kind: 'attack', key: 'c:a', target: 'm:Orc 1', total: 15, hit: true, n: 4 }); g = { ...g, decl: [{ id: 'p:1', a: 'p', key: 'c:a', type: 'move', text: 'x', st: 'ask' }] };
  g = red(g, 'g/hand', { key: 'c:a', act: 'drop', item: 'i1', name: 'Bow' }); g = red(g, 'g/move', { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }] });
  g = red(g, 'g/stance', { key: 'c:a', act: 'dodge' }); g = red(g, 'g/endturn', {}); g = red(g, 'g/move', { key: 'm:Orc 1', from: { x: 3, y: 1 }, path: [{ x: 4, y: 1 }, { x: 5, y: 1 }] }); const o = g.oa[0]; if (o) g = red(g, 'g/react', { id: o.id, take: true });
  g = red(g, 'g/act', { key: 'm:Orc 1', act: 'disengage' }); g = red(g, 'g/tpl', { shape: 'sphere', x: 9, y: 6, size: 5, spell: 'Burst', save: 'dex', dc: 12 }); g = red(g, 'g/fx', { key: 'c:b', dmg: 2, label: 'x' }); g = red(g, 'g/own', { on: true }); g = red(g, 'g/down', { key: 'c:b' }); return g;
}
// what a field does when the next fight starts, and when the party leaves for another map: 'new' = starts empty, 'keep' = goes along
const POLICY = {
  use: ['new', 'any'], reacted: ['new', 'any'], oa: ['new', 'new'], pos: ['keep', 'new'], enc: ['new', 'new'], map: ['keep', 'new'], tpl: ['any', 'new'], dying: ['keep', 'new'], elog: ['any', 'new'], events: ['any', 'any'], dlog: ['any', 'new'], exams: ['any', 'new'], tries: ['any', 'new'], npcs: ['any', 'new'],
  own: ['keep', 'keep'],   // MD-129: this table runs itself and takes guests
  rules: ['keep', 'keep'], cards: ['keep', 'keep'], dm: ['keep', 'keep'], standin: ['any', 'any'], found: ['keep', 'keep'], mode: ['keep', 'keep'], fx: ['keep', 'keep'], hits: ['any', 'any'], feed: ['keep', 'keep'], tokens: ['keep', 'keep'], pool: ['keep', 'keep'], award: ['any', 'any'], fights: ['any', 'any'], combats: ['any', 'any'], trail: ['keep', 'any'], tally: ['any', 'any'], lamps: ['keep', 'keep'],
  bodies: ['keep', 'new'], feats: ['keep', 'new'], loot: ['keep', 'any'], proj: ['any', 'any'], projV: ['any', 'any'], reqs: ['any', 'any'], claims: ['any', 'any'], released: ['any', 'any'], dreq: ['any', 'any'], rest: ['any', 'any'], clock: ['any', 'keep'], world: ['keep', 'keep'], keys: ['keep', 'keep'], story: ['keep', 'keep'], vote: ['any', 'any'], halt: ['any', 'any'], hands: ['any', 'any'], quiet: ['any', 'any'], restored: ['any', 'any'],
  walks: ['any', 'any'], strikes: ['any', 'any'],   // PD-455: only for drawing; a device plays each once
  allow: ['keep', 'keep'], decl: ['new', 'new'], res: ['new', 'new'],
  boons: ['any', 'any'],   // MD-28: a rage goes on until the sheet has put it down (tickPowers); an inspiration die is dropped (table-powers)
  flight: ['any', 'new'], carry: ['new', 'new'], orders: ['new', 'new'],   // MD-53: a fight notes who was down when it began
  conc: ['any', 'new'],   // MD-35: a concentration save still to be made
  step: ['new', 'new'], undone: ['any', 'any'],   // PD-464: the Undo; a new fight or map drops the step
};
const empty = v => v == null || (Array.isArray(v) ? !v.length : typeof v === 'object' && !Object.keys(v).length);

test('@quick every field of the table has a policy for a new fight and for the next map, and follows it', () => {
  const g = busy(); expect(Object.keys(g).filter(k => !POLICY[k]), 'a new field: say in POLICY what a new fight and the next map do to it').toEqual([]);
  for (const k of ['use', 'reacted', 'decl', 'res', 'loot', 'found', 'feats', 'tpl', 'fx', 'dying', 'elog']) expect(empty(g[k]), `the busy fight should fill ${k}`).toBe(false);
  const next = start(red(g, 'g/enc', { stop: true })), away = red(g, 'g/leave', {});
  for (const [k, [fight, map]] of Object.entries(POLICY)) {
    if (k === 'enc') { expect(next.enc).toMatchObject({ round: 1, turn: 0, acts: {}, queue: [] }); expect(next.enc.dropped || {}).toEqual({}); expect(empty(g.enc.stance), 'the busy fight should fill stance').toBe(false); expect(next.enc.stance).toEqual({}); expect(next.enc.n).toBe(g.enc.n + 1); expect(away.enc).toBeNull(); continue; }
    if (fight === 'new') expect(empty(next[k]), `${k} after a new fight`).toBe(true); if (map === 'new') expect(empty(away[k]), `${k} on the next map`).toBe(true);
    if (fight === 'keep' && !['pos', 'dying', 'fx'].includes(k)) expect(next[k], `${k} after a new fight`).toEqual(g[k]); if (map === 'keep') expect(away[k], `${k} on the next map`).toEqual(g[k]);
  }
});

test('@quick a restore puts back every field a snapshot holds', () => {
  const g = busy(), snap = JSON.parse(JSON.stringify(capture(g))); let later = red(red(g, 'g/enc', { stop: true }), 'g/leave', {}); later = red(later, 'g/map', { enc, label: 'Two' });
  const back = red(later, 'g/restore', restoreOp(snap));
  for (const k of Object.keys(snap.pub).filter(k => k !== 'map')) expect(JSON.parse(JSON.stringify(back[k])), k).toEqual(snap.pub[k]);
  expect(back.map.label).toBe('One');
});

// a character sheet: 'back' = a restore returns it to the snapshot, 'stays' = what the player gained or edited since is kept
const SHEET = { hp: 'back', slots: 'back', pools: 'back', hdUsed: 'back', conditions: 'back', exhaustion: 'back', death: 'back', active: 'back', xp: 'back', items: 'back', purse: 'stays', stats: 'stays', notes: 'stays', name: 'stays', traits: 'stays', spells: 'stays', log: 'stays', backstory: 'stays', alignment: 'stays', species: 'stays', background: 'stays', class: 'stays', proficient: 'stays', level: 'stays', id: 'stays', system: 'stays', hitDie: 'stays' };
test('@quick every field of a character has a policy for a restore, and follows it', () => {
  const was = { ...newCharacter('Vex', '5e'), id: 'v', level: 1, xp: 5, hp: { max: 9, cur: 9 }, slots: { used: {} }, items: [{ id: 'd', name: 'Dagger', equipped: true }, { id: 'p', name: 'Potion', uses: 2 }], purse: { gp: 10 } };
  const now = { ...was, xp: 50, hp: { max: 9, cur: 2 }, slots: { used: { 1: 1 } }, pools: { relentless: 1 }, hdUsed: 1, conditions: ['Prone', 'Exhausted'], exhaustion: 2, death: { s: 1, f: 1 }, active: { dis: true }, items: [{ id: 'd', name: 'Dagger', equipped: false }, { id: 'p', name: 'Potion', uses: 1 }], purse: { gp: 4 }, notes: 'met a squire' };
  expect(Object.keys(now).filter(k => !SHEET[k]), 'a new field: say in SHEET what a restore does to it').toEqual([]);
  const p = JSON.parse(JSON.stringify({ ...now, ...sheetPatch(now, JSON.parse(JSON.stringify(sheetOf(was)))) })), w = JSON.parse(JSON.stringify(was)), c = JSON.parse(JSON.stringify(now));
  for (const [k, v] of Object.entries(SHEET)) expect(p[k], k).toEqual(v === 'back' ? w[k] : c[k]);
});
