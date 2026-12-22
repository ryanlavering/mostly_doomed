// PD-348.10 S1: snapshots capture the public layer and the party's HP, and g/restore puts them back.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { capture, addSnap, hpDeltas, labelOf, pubOf, SNAP_MAX, sheetOf, sheetPatch, restoreOp } from '../src/table/snapshot.js';
import { encode, decode } from '../src/map/grid.js';

const ctx = { host: 'dm', isActive: () => true };
const op = (k, d, a = 'dm', s = 1) => ({ k, d, a, s });
const red = (g, o) => game.reduce(g, o, ctx);
const cells = (w, h) => Array.from({ length: w * h }, () => 'o');
function table() {
  let g = game.init();
  g = { ...g, dm: 'dm' };
  const m = { w: 6, h: 6, cells: cells(6, 6) };
  g = red(g, op('g/map', { enc: encode(m), label: 'Cellar' }));
  g = { ...g, cards: { dm: { card: { cid: 'thorn', name: 'Thorn', hp: { cur: 12, max: 12 }, conds: [] } } } };
  g = red(g, op('g/place', { key: 'c:thorn', x: 1, y: 1 }));
  g = red(g, op('g/place', { key: 'm:Orc 1', x: 4, y: 4 }));
  return g;
}

test('a snapshot round-trips the map, tokens, loot and turn through g/restore', () => {
  let g = table();
  g = red(g, op('g/loot', { id: 'reward', x: 3, y: 3, label: 'a cup' }));
  const snap = capture(g, { kind: 'initial' });
  expect(snap.label).toBe('Before the encounter');
  g = red(g, op('g/enc', {}));
  g = red(g, op('g/move', { key: 'c:thorn', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }] }));
  g = red(g, op('g/place', { key: 'c:thorn', x: 2, y: 2 }));
  g = red(g, op('g/unplace', { key: 'm:Orc 1' }));
  expect(g.enc).not.toBeNull();
  const back = red(g, op('g/restore', { pub: snap.pub }));
  expect(back.enc).toBeNull();
  expect(back.pos['c:thorn']).toMatchObject({ x: 1, y: 1 });
  expect(back.pos['m:Orc 1']).toMatchObject({ x: 4, y: 4 });
  expect(back.loot.map(l => l.id)).toEqual(['reward']);
  expect(back.map.label).toBe('Cellar');
  expect(back.map.w).toBe(6);
});

test('a mid-fight snapshot resumes on the same turn and round', () => {
  let g = table();
  g = red(g, op('g/enc', {}));
  g = { ...g, enc: { ...g.enc, phase: 'combat', order: ['c:thorn', 'm:Orc 1'], init: { 'c:thorn': 15, 'm:Orc 1': 9 }, turn: 1, round: 3, acts: { 'm:Orc 1': { action: true } } } };
  const snap = capture(g, { kind: 'snap', nameOf: k => k.slice(2) });
  expect(snap.label).toBe("Round 3, Orc 1's turn");
  const later = { ...g, enc: { ...g.enc, turn: 0, round: 5, acts: {} } };
  const back = red(later, op('g/restore', { pub: snap.pub }));
  expect(back.enc).toMatchObject({ phase: 'combat', turn: 1, round: 3 });
  expect(back.enc.acts['m:Orc 1']).toEqual({ action: true });
});

test('g/restore is DM only and refuses a bad payload without changing anything', () => {
  const g = table(), snap = capture(g);
  expect(red(g, op('g/restore', { pub: snap.pub }, 'p2'))).toBe(g);
  expect(red(g, op('g/restore', { pub: { ...snap.pub, map: { enc: 'nonsense' } } }))).toBe(g);
  expect(red(g, op('g/restore', { pub: { ...snap.pub, enc: { phase: 'bogus', order: [] } } }))).toBe(g);
  expect(red(g, op('g/restore', {}))).toBe(g);
});

test('restored tokens that no longer stand on the restored map are dropped', () => {
  const g = table(), snap = capture(g);
  const m = decode(snap.pub.map.enc); m.cells[4 * 6 + 4] = 's';
  const pub = { ...snap.pub, map: { ...snap.pub.map, enc: encode(m) } };
  const back = red(g, op('g/restore', { pub }));
  expect(back.pos['m:Orc 1']).toBeUndefined();
  expect(back.pos['c:thorn']).toBeDefined();
});

test('the public layer never carries DM-only data, and the store keeps one initial, one final and a ring of snaps', () => {
  const g = table();
  expect(Object.keys(pubOf(g)).sort()).toEqual(['dying', 'enc', 'found', 'loot', 'map', 'mode', 'npcs', 'oa', 'pos', 'reacted', 'tpl', 'use']);
  let s = null;
  s = addSnap(s, capture(g, { kind: 'initial', label: 'a' })); s = addSnap(s, capture(g, { kind: 'initial', label: 'b' })); s = addSnap(s, capture(g, { kind: 'final' }));
  for (let i = 0; i < SNAP_MAX + 4; i++) s = addSnap(s, capture(g, { kind: 'snap', now: i }));
  expect(s.initial.label).toBe('b'); expect(s.final.kind).toBe('final'); expect(s.snaps.length).toBe(SNAP_MAX); expect(s.snaps[0].at).toBe(4);
});

test('hpDeltas lists only the characters whose HP differs, as heal or damage', () => {
  let g = table();
  g = { ...g, cards: { ...g.cards, p2: { card: { cid: 'mira', name: 'Mira', hp: { cur: 8, max: 8 } } } } };
  const snap = capture(g);
  g = { ...g, cards: { dm: { card: { ...g.cards.dm.card, hp: { cur: 5, max: 12 } } }, p2: { card: { ...g.cards.p2.card, hp: { cur: 9, max: 9 } } } } };
  expect(hpDeltas(g, snap).sort((a, b) => a.cid.localeCompare(b.cid))).toEqual([{ cid: 'mira', dmg: 1 }, { cid: 'thorn', heal: 7 }]);
});

test('labelOf names the moment', () => {
  const g = table();
  expect(labelOf(g)).toBe('Before the encounter');
  expect(labelOf({ ...g, enc: { phase: 'free' } })).toBe('Exploring');
  expect(labelOf({ ...g, enc: { phase: 'rolling' } })).toBe('Rolling initiative');
});

test('automatic round snapshots keep only the newest few and never push out the DM\'s own', () => {
  const g = table();
  let s = addSnap(null, capture(g, { kind: 'snap', label: 'mine', now: 1 }));
  for (let r = 1; r <= 6; r++) s = addSnap(s, capture(g, { kind: 'snap', label: `Start of round ${r}`, auto: true, now: 10 + r }));
  expect(s.snaps.filter(x => x.auto).map(x => x.label)).toEqual(['Start of round 4', 'Start of round 5', 'Start of round 6']);
  expect(s.snaps.some(x => x.label === 'mine')).toBe(true);
});

test('g/restore carries its label for players, and a g/fx after it lands on the restored token', () => {
  let g = table();
  const snap = capture(g, { kind: 'snap', label: 'Before the bridge' });
  g = red(g, op('g/place', { key: 'c:thorn', x: 3, y: 3 }));
  g = red(g, op('g/restore', { pub: snap.pub, label: snap.label }, 'dm', 7));
  expect(g.restored).toEqual({ label: 'Before the bridge', at: 7 });
  g = red(g, op('g/fx', { key: 'c:thorn', heal: 7, label: 'Back to "Before the bridge": heal 7' }, 'dm', 8));
  expect(g.fx.map(f => [f.key, f.kind, f.n])).toEqual([['c:thorn', 'heal', 7]]);
});

test('moving the party to another map keeps the characters and their HP (arrive as they left)', () => {
  let g = table();
  g = { ...g, cards: { dm: { card: { cid: 'thorn', name: 'Thorn', hp: { cur: 4, max: 12 }, conds: [] } } } };
  const after = red(g, op('g/leave', {}));
  expect(after.map).toBeNull(); expect(after.pos).toEqual({});
  expect(after.cards.dm.card.hp).toEqual({ cur: 4, max: 12 });
});

test('leaveNote warns only the DM who still has others at the table', () => {
  const v = (over = {}) => ({ game: { dm: 'dm' }, host: 'dm', me: 'dm', members: [{ me: true, online: true }, { me: false, online: true }], ...over });
  expect(game.leaveNote(v())).toContain('Hand over the DM role');
  expect(game.leaveNote(v({ members: [{ me: true, online: true }] }))).toBe('');
  expect(game.leaveNote(v({ me: 'p2' }))).toBe('');
  expect(game.leaveNote(v({ game: { dm: null }, host: 'dm' }))).toContain('DM');
});

test('defeat: when nobody on the party side is up the turns stop; monsters leaving ends it as a win (run-1 F3)', async () => {
  const { nowState } = await import('../src/table/now.js');
  let g = table();
  g = red(g, op('g/enc', {}));
  g = { ...g, enc: { ...g.enc, phase: 'combat', order: ['m:Orc 1', 'c:thorn'], init: { 'm:Orc 1': 12, 'c:thorn': 9 }, turn: 0, round: 3, acts: {}, down: {} } };
  g = red(g, op('g/down', { key: 'c:thorn' }));
  expect(g.enc.defeat).toEqual({ round: 3 });
  const round = g.enc.round;
  for (let i = 0; i < 5; i++) g = red(g, op('g/endturn', {}, 'dm', 10 + i));
  expect(g.enc.round, 'no empty rounds after the party falls').toBe(round);
  const dmStrip = nowState(g, 'dm', { isDM: true });
  expect(dmStrip.text).toContain('party is down'); expect(dmStrip.actions.map(a => a.id)).toEqual(['rewind-round', 'monsters-leave', 'end-enc']);
  expect(nowState(g, 'p2').actions).toEqual([]);
  g = red(g, op('g/down', { key: 'm:Orc 1' }));
  expect(g.enc.phase).toBe('free'); expect(g.enc.defeat).toBeUndefined();
});

test('the door log is cleared when the party leaves the map or the DM restores (run-1 F10)', () => {
  let g = table();
  g = { ...g, dlog: [{ id: 'x', msg: 'Thorn opens the door' }] };
  expect(red(g, op('g/leave', {})).dlog).toEqual([]);
  expect(red(g, op('g/restore', { pub: capture(g).pub })).dlog).toEqual([]);
});

test('@quick a restore takes back what play spent on a sheet, and keeps what was gained since (run 10 friction 004)', () => {
  const c0 = { id: 'x', level: 1, xp: 10, hp: { max: 9, cur: 9 }, slots: { used: {} }, items: [{ id: 'a', name: 'Dagger', equipped: true }, { id: 'p', name: 'Potion', uses: 2 }, { id: 'q', name: 'Scroll' }] }, was = sheetOf(c0);
  const c1 = { ...c0, xp: 60, hp: { max: 9, cur: 0 }, slots: { used: { 1: 1 } }, pools: { relentless: 1 }, death: { s: 1, f: 0 }, active: { 'conc:Bless': true }, items: [{ id: 'a', name: 'Dagger +1', equipped: false }, { id: 'p', name: 'Potion', uses: 1 }, { id: 'n', name: 'Rope' }] };
  const p = sheetPatch(c1, was); expect(p).toMatchObject({ xp: 10, hp: { max: 9, cur: 9 }, slots: { used: {} } });
  for (const k of ['pools', 'death', 'active']) { expect(k in p).toBe(true); expect(p[k]).toBeUndefined(); }
  expect(p.items.map(i => [i.name, i.equipped, i.uses])).toEqual([['Dagger +1', true, undefined], ['Potion', undefined, 2], ['Rope', undefined, undefined], ['Scroll', undefined, undefined]]);
  expect(sheetPatch(c0, was)).toEqual({}); expect('xp' in sheetPatch({ ...c1, level: 2 }, was)).toBe(false);
  expect(JSON.stringify(restoreOp({ pub: {}, label: 'x', sheets: { x: was } }))).not.toContain('Potion');   // sheets never travel
});
