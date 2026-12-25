// MD-19: two players on one phone (docs/design/one-phone-two-players.md): who owns which character.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { entriesOf, minesOf, owns, isMine, ownersOf, handOf, uidOf } from '../src/table/owners.js';
import { game } from '../src/table/pd-game.js';
import { tally } from '../src/table/vote.js';
import { encode } from '../src/map/grid.js';

const card = (cid, more = {}) => ({ card: { cid, name: cid }, away: false, ...more });
const two = () => ({ cards: { 'also:bob': card('bob', { of: 'm1' }), m1: card('alice'), m2: card('cara'), 'bot:dan': card('dan', { seat: true }) } });

test('@quick a member owns their first card and every further one; nobody else does', () => {
  const g = two();
  expect(entriesOf(g, 'm1').map(([id]) => id)).toEqual(['m1', 'also:bob']);
  expect(minesOf(g, 'm1')).toEqual(['c:alice', 'c:bob']);
  expect([owns(g, 'm1', 'c:bob'), owns(g, 'm2', 'c:bob'), owns(g, 'm1', 'c:dan'), owns(g, 'm1', 'm:Orc'), owns(g, 'also:bob', 'c:bob'), owns({}, 'm1', 'c:bob')]).toEqual([true, false, false, false, false, false]);
  expect(isMine(g, 'm1', g.cards['also:bob'])).toBe(true); expect(isMine(g, 'm2', g.cards['also:bob'])).toBe(false);
  expect(ownersOf(g, 'c:bob')).toEqual(['m1']); expect(uidOf('m2', g.cards.m2)).toBe('m2');
});

test('@quick the phone shows the one asked for, else one a person plays', () => {
  const g = two();
  expect(handOf(g, 'm1')[1].card.cid).toBe('alice');
  expect(handOf(g, 'm1', 'bob')[1].card.cid).toBe('bob');
  expect(handOf(g, 'm1', 'cara')[1].card.cid).toBe('alice');
  g.cards.m1.bot = true; expect(handOf(g, 'm1')[1].card.cid).toBe('bob');
  g.cards['also:bob'].away = true; expect(handOf(g, 'm1', 'bob')[1].card.cid).toBe('alice');
  expect(handOf(g, 'm3')).toBe(null);
});

test('@quick nothing under src compares an owner by hand', () => {
  // owners.js is the module itself; pause.js compares members (raised hands), not characters; snapctl.js looks up the card of whoever took back a step
  const skip = new Set(['owners.js', 'pause.js', 'snapctl.js']);
  const BY_HAND = /cards\[(me|uid|u|from|by|v\.me|view\.me|t\.view\(\)\.me)\]|\b(e\[0\]|e\[1\]|mine\[0\]|c\[0\]|uid|m\.uid) ?[!=]== ?(me|a|t\.view\(\)\.me)\b|cards\[[a-z]+\]\.card\.cid ?[!=]==/;
  const found = [];
  for (const dir of ['src/table', 'src/map', 'src/game']) for (const f of readdirSync(dir)) if (f.endsWith('.js') && !skip.has(f))
    readFileSync(`${dir}/${f}`, 'utf8').split('\n').forEach((l, i) => { if (BY_HAND.test(l)) found.push(`${dir}/${f}:${i + 1} ${l.trim().slice(0, 90)}`); });
  expect(found).toEqual([]);
});

/* ---- the reducers ---- */
const ctx = { host: 'dm', isActive: () => true };
let n = 0;
const run = (g, k, d, a) => game.reduce(g, { k, d, a, s: ++n }, ctx);
const rolls = o => Object.entries(o).map(([key, total]) => ({ key, total }));
const pc = (cid, more = {}) => ({ cid, name: cid.toUpperCase(), hp: { cur: 9, max: 9 }, speed: 30, ...more });
/** A DM, a phone (p1) with alice and bob, and another member (p2) with cara. */
function table() {
  let g = run({ ...game.init(), dm: 'dm' }, 'g/card', { card: pc('alice') }, 'p1');
  g = run(g, 'g/card', { card: pc('bob'), also: true }, 'p1');
  return run(g, 'g/card', { card: pc('cara') }, 'p2');
}

test('@quick a further character is published, kept up and taken back by its member alone', () => {
  let g = table();
  expect(g.cards['also:bob']).toMatchObject({ of: 'p1', away: false, card: { cid: 'bob' } });
  expect(run(g, 'g/card', { card: pc('bob'), also: true }, 'p2')).toBe(g);        // somebody else's
  expect(run(g, 'g/card', { card: pc('bob') }, 'p2')).toBe(g);
  expect(run(g, 'g/card', { card: pc('cara'), also: true }, 'p1')).toBe(g);
  expect(run(g, 'g/card', { card: pc('alice'), also: true }, 'p1')).toBe(g);     // their first already
  expect(run(g, 'g/card', { card: pc('eve'), also: true }, 'p3')).toBe(g);       // nobody's further character before a first
  expect(run(g, 'g/card', { also: true, gone: true, cid: 'bob' }, 'p2')).toBe(g);
  expect(run(g, 'g/card', { also: true, gone: true, cid: 'bob' }, 'dm')).toBe(g);
  for (const c of ['c2', 'c3']) g = run(g, 'g/card', { card: pc(c), also: true }, 'p1');
  expect(run(g, 'g/card', { card: pc('c4'), also: true }, 'p1')).toBe(g);        // three more at most
  g = run(g, 'g/card', { card: pc('bob', { hp: { cur: 1, max: 9 } }), also: true }, 'p1'); expect(g.cards['also:bob'].card.hp.cur).toBe(1);
  g = run(g, 'g/card', { also: true, gone: true, cid: 'bob' }, 'p1'); expect(g.cards['also:bob']).toBeUndefined();
});

test('@quick token, bot and claims go by whose character it is', () => {
  let g = table(); const t = { kind: 'disc', color: '#112233', initial: 'B' };
  expect(run(g, 'g/token', { cid: 'bob', token: t }, 'p2')).toBe(g);
  expect(run(g, 'g/token', { cid: 'alice', token: t }, 'p2')).toBe(g);
  expect(run(g, 'g/token', { cid: 'bob', token: t }, 'p1').cards['also:bob'].token).toEqual(t);
  expect(run(g, 'g/token', { token: t }, 'p1').cards.p1.token).toEqual(t);
  expect(run(g, 'g/autoplay', { cid: 'bob', on: true }, 'p2')).toBe(g);
  expect(run(g, 'g/autoplay', { cid: 'bob', on: true }, 'p1').cards['also:bob'].bot).toBe(true);
  expect(run(g, 'g/claim', { cid: 'bob' }, 'p1')).toBe(g);                        // it is theirs already
  g = run(g, 'g/claim', { cid: 'bob' }, 'p2'); expect(g.claims).toMatchObject([{ a: 'p2', cid: 'bob', holder: 'also:bob' }]);
  g = run(g, 'g/claimdone', { id: g.claims[0].id, ok: true }, 'dm');
  expect(g.cards['also:bob'].away).toBe(true);
  expect([owns(g, 'p1', 'c:bob'), owns(g, 'p1', 'c:alice')]).toEqual([false, true]);
});

test('@quick a member who leaves takes all of theirs away, and gets all of them back', () => {
  let g = game.onLeave(table(), 'p1', ctx);
  expect([g.cards.p1.away, g.cards['also:bob'].away, g.cards.p2.away]).toEqual([true, true, false]);
  g = run(g, 'g/card', { card: pc('alice') }, 'p1'); g = run(g, 'g/card', { card: pc('bob'), also: true }, 'p1');
  expect([g.cards.p1.away, g.cards['also:bob'].away]).toEqual([false, false]);
});

test('@quick a further character goes out of the party only outside a fight, and leaves nothing of itself', () => {
  let g = run(table(), 'g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'Hall' }, 'dm');
  for (const [key, x] of [['c:alice', 1], ['c:bob', 2], ['m:Orc 1', 6]]) g = run(g, 'g/place', { key, x, y: 1 }, 'dm');
  const fight = run(g, 'g/enc', {}, 'dm');
  const rolling = run(fight, 'g/init', { rolls: rolls({ 'c:alice': 20, 'c:bob': 10, 'm:Orc 1': 1 }) }, 'dm');
  expect(rolling.enc.phase).toBe('combat');
  expect(run(rolling, 'g/card', { also: true, gone: true, cid: 'bob' }, 'p1')).toBe(rolling);
  const out = run(g, 'g/card', { also: true, gone: true, cid: 'bob' }, 'p1');
  expect(Object.keys(out.pos)).toEqual(['c:alice', 'm:Orc 1']);
});

test('@quick each acts for their own and for nobody else: in a fight, and in a vote', () => {
  let g = run(table(), 'g/map', { enc: encode({ w: 8, h: 8, cells: Array.from({ length: 64 }, () => 'o') }), label: 'Hall' }, 'dm');
  for (const [key, x] of [['c:alice', 1], ['c:bob', 2], ['c:cara', 3], ['m:Orc 1', 6]]) g = run(g, 'g/place', { key, x, y: 1 }, 'dm');
  g = run(run(g, 'g/enc', {}, 'dm'), 'g/init', { rolls: rolls({ 'c:bob': 20, 'c:alice': 10, 'c:cara': 5, 'm:Orc 1': 1 }) }, 'dm');
  expect(run(g, 'g/endturn', {}, 'p2')).toBe(g);
  expect(run(g, 'g/act', { key: 'c:bob', act: 'dash' }, 'p2')).toBe(g);
  expect(run(g, 'g/act', { key: 'c:bob', act: 'dash' }, 'p1')).not.toBe(g);
  expect(run(g, 'g/endturn', {}, 'p1').enc.turn).toBe(1);                          // bob's turn, ended by his phone
  g = run(g, 'g/ask', { q: 'Onwards?' }, 'p2');
  g = run(g, 'g/vote', { id: g.vote.id, v: 'yes' }, 'p1'); g = run(g, 'g/vote', { id: g.vote.id, v: 'no', cid: 'bob' }, 'p1');
  expect(g.vote.votes).toEqual({ p1: 'yes', 'also:bob': 'no' });
  expect(run(g, 'g/vote', { id: g.vote.id, v: 'yes', cid: 'cara' }, 'p1')).toBe(g);
  expect(tally(g, ctx)).toMatchObject({ yes: 1, no: 1 });
});
