// v5.2b: map and movement ops in the game reducer, projection privacy. Pure model, no browser.
import { test, expect } from '@playwright/test';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { projectMap } from '../src/table/project.js';
import { makeMap, setKind, encode, decode } from '../src/map/grid.js';

let L = 0; const ops = [], seqs = {};
const op = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
const fresh = () => { ops.length = 0; L = 0; for (const k in seqs) delete seqs[k]; op('dm', 'create', { title: 'T', name: 'DM' }); op('p1', 'join', { name: 'Thorn' }); op('p2', 'join', { name: 'Wren' });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('p2', 'g/card', { card: { cid: 'c2', name: 'Wren' } });
  const m = makeMap(10, 10); setKind(m, 5, 5, 's'); op('dm', 'g/map', { enc: encode(m) }); };
const G = () => reduce(ops, game).game;
const turn = (cid) => op('dm', 'g/proj', { proj: { round: 1, rows: [{ name: 'A', cid: 'c1', active: cid === 'c1' }, { name: 'B', cid: 'c2', active: cid === 'c2' }] } });

test('@quick only the DM sets the map, places and unplaces; bad input is ignored', () => {
  fresh();
  op('p1', 'g/map', { enc: '2x2:4o' }); expect(G().map.w).toBe(10);
  op('dm', 'g/map', { enc: 'garbage' }); expect(G().map.w).toBe(10);
  op('p1', 'g/place', { key: 'c:c1', x: 1, y: 1, sz: 1 }); expect(G().pos).toEqual({});
  op('dm', 'g/place', { key: 'c:c1', x: 5, y: 5, sz: 1 }); expect(G().pos).toEqual({});   // a wall
  op('dm', 'g/place', { key: 'bad', x: 1, y: 1 }); expect(G().pos).toEqual({});
  op('dm', 'g/place', { key: 'c:c1', x: 1, y: 1 }); expect(G().pos['c:c1']).toEqual({ x: 1, y: 1, sz: 1, reach: 5 });
  op('p1', 'g/unplace', { key: 'c:c1' }); expect(G().pos['c:c1']).toBeDefined();
  op('dm', 'g/unplace', { key: 'c:c1' }); expect(G().pos).toEqual({});
});

test('@quick a player moves only their own token, on their turn; cost is computed, the budget is soft', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 0, y: 0 }); op('dm', 'g/place', { key: 'c:c2', x: 0, y: 3 });
  turn('c2');
  op('p1', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 1, y: 0 }] }); expect(G().pos['c:c1'].x).toBe(0);   // not their turn
  turn('c1');
  op('p2', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 1, y: 0 }] }); expect(G().pos['c:c1'].x).toBe(0);   // not their token
  op('p1', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 1, y: 0 }, { x: 2, y: 1 }], cost: 1 });
  expect(G().pos['c:c1']).toMatchObject({ x: 2, y: 1 }); expect(G().use['c:c1'].ft).toBe(10);   // the client's cost field is ignored
  op('dm', 'g/mode', { move: 'any' }); turn('c2');
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 1 }, path: [{ x: 3, y: 1 }] }); expect(G().pos['c:c1'].x).toBe(3);
  expect(G().use['c:c1'].ft).toBe(5);   // a new turn id reset the spend
  op('dm', 'g/mode', { move: 'dm' });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 3, y: 1 }, path: [{ x: 4, y: 1 }] }); expect(G().pos['c:c1'].x).toBe(3);
});

test('@quick two devices moving one token: first in fold order wins, the other is ignored; DM forced move overrides', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 0, y: 0 }); op('dm', 'g/mode', { move: 'any' });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 1, y: 0 }] });
  op('dm', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 0, y: 1 }] });   // stale from
  expect(G().pos['c:c1']).toMatchObject({ x: 1, y: 0 });
  op('dm', 'g/move', { key: 'c:c1', from: { x: 9, y: 9 }, path: [{ x: 7, y: 7 }], forced: true });
  expect(G().pos['c:c1']).toMatchObject({ x: 7, y: 7 });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 7, y: 7 }, path: [{ x: 8, y: 8 }], forced: true });   // players cannot force
  expect(G().pos['c:c1']).toMatchObject({ x: 8, y: 8 });   // ...it applied as a normal move, not a forced one
  op('p1', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 9, y: 9 }], forced: true });
  expect(G().pos['c:c1']).toMatchObject({ x: 8, y: 8 });
});

test('@quick walls, hostile creatures and an occupied end cell refuse the move', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 4, y: 5 }); op('dm', 'g/place', { key: 'm:Goblin', x: 6, y: 4 }); op('dm', 'g/mode', { move: 'any' });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 4, y: 5 }, path: [{ x: 5, y: 5 }] }); expect(G().pos['c:c1'].x).toBe(4);   // wall
  op('p1', 'g/move', { key: 'c:c1', from: { x: 4, y: 5 }, path: [{ x: 5, y: 4 }, { x: 6, y: 4 }] }); expect(G().pos['c:c1'].x).toBe(4);   // through a hostile
  op('dm', 'g/place', { key: 'c:c2', x: 5, y: 4 });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 4, y: 5 }, path: [{ x: 5, y: 4 }] }); expect(G().pos['c:c1'].x).toBe(4);   // end occupied
});

test('@quick dash and disengage are marked by the owner or the DM only', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 0, y: 0 }); turn('c1');
  op('p2', 'g/act', { key: 'c:c1', act: 'dash' }); expect(G().use['c:c1']).toBeUndefined();
  op('p1', 'g/act', { key: 'c:c1', act: 'dash' }); expect(G().use['c:c1'].dash).toBe(true);
  op('dm', 'g/act', { key: 'c:c1', act: 'disengage' }); expect(G().use['c:c1'].dis).toBe(true);
});

test('@quick shuffled and duplicated map ops converge', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 0, y: 0 }); op('dm', 'g/mode', { move: 'any' }); op('p1', 'g/move', { key: 'c:c1', from: { x: 0, y: 0 }, path: [{ x: 1, y: 1 }] });
  const a = JSON.stringify(reduce(ops, game).game), b = JSON.stringify(reduce([...ops].reverse().concat(ops), game).game);
  expect(b).toBe(a);
});

test('@quick projectMap hides unrevealed cells and secret doors and leaks no extra fields', () => {
  const m = makeMap(6, 6); setKind(m, 2, 2, 'O');
  const full = { ...m, secret: ['2,2'], unrevealed: ['5,5', '4,5'], traps: ['1,1'], notes: { '3,3': 'poison needle' }, label: 'Crypt' };
  const out = projectMap(full), back = decode(out.enc);
  expect(back.cells[2 * 6 + 2]).toBe('s'); expect(back.cells[5 * 6 + 5]).toBe('u'); expect(back.cells[5 * 6 + 4]).toBe('u');
  expect(Object.keys(out).sort()).toEqual(['enc', 'label']); expect(JSON.stringify(out)).not.toContain('needle');
});

test('@quick leaving a hostile reach prompts the reactor; Disengage, a spent reaction, or an incapacitated reactor do not', () => {
  fresh(); op('dm', 'g/mode', { move: 'any' });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 }); op('dm', 'g/place', { key: 'm:Goblin', x: 3, y: 2 });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 2 }, path: [{ x: 1, y: 2 }] });   // adjacent -> two away: provokes
  expect(G().oa.map(o => o.reactor)).toEqual(['m:Goblin']);
  const id = G().oa[0].id;
  op('p2', 'g/react', { id, take: true }); expect(G().oa.length).toBe(1);   // a player who does not own the reactor cannot resolve it
  op('dm', 'g/react', { id, take: true }); expect(G().oa.length).toBe(0); expect(G().reacted['m:Goblin']).toBe(0);
  // reaction spent this round: walking back and out again does not prompt
  op('p1', 'g/move', { key: 'c:c1', from: { x: 1, y: 2 }, path: [{ x: 2, y: 3 }, { x: 1, y: 3 }, { x: 0, y: 3 }] });
  expect(G().oa.length).toBe(0);
});

test('@quick Disengage and incapacitated reactors skip the prompt; moving within reach does not provoke; a Pass leaves the reaction available', () => {
  fresh(); op('dm', 'g/mode', { move: 'any' });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 }); op('dm', 'g/place', { key: 'm:Goblin', x: 3, y: 2 });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 2 }, path: [{ x: 2, y: 3 }] });   // still adjacent (diagonal)
  expect(G().oa.length).toBe(0);
  op('p1', 'g/act', { key: 'c:c1', act: 'disengage' });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 3 }, path: [{ x: 1, y: 4 }] });
  expect(G().oa.length).toBe(0);
  fresh(); op('dm', 'g/mode', { move: 'any' });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 }); op('dm', 'g/place', { key: 'm:Goblin', x: 3, y: 2 });
  op('dm', 'g/proj', { proj: { round: 1, rows: [{ name: 'Goblin', conds: ['Stunned'] }] } });
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 2 }, path: [{ x: 1, y: 2 }] });
  expect(G().oa.length).toBe(0);
  fresh(); op('dm', 'g/mode', { move: 'any' });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 }); op('dm', 'g/place', { key: 'm:Goblin', x: 3, y: 2, reach: 10 });   // a reach-10 monster: stepping 1 away is still inside
  op('p1', 'g/move', { key: 'c:c1', from: { x: 2, y: 2 }, path: [{ x: 1, y: 2 }] }); expect(G().oa.length).toBe(0);
  op('p1', 'g/move', { key: 'c:c1', from: { x: 1, y: 2 }, path: [{ x: 0, y: 2 }] }); expect(G().oa.length).toBe(1);
  op('dm', 'g/react', { id: G().oa[0].id, take: false }); expect(G().reacted).toEqual({});
});

// v5.3b fuzz findings (regressions)
test('@quick place and a forced move never stack two tokens; a new map drops tokens that no longer fit; cards keep only public fields', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 1, y: 1 }); op('dm', 'g/place', { key: 'c:c2', x: 1, y: 1 });
  expect(G().pos['c:c2']).toBeUndefined();
  op('dm', 'g/place', { key: 'c:c2', x: 2, y: 1 }); op('dm', 'g/move', { key: 'c:c2', path: [{ x: 1, y: 1 }], forced: true });
  expect(G().pos['c:c2']).toMatchObject({ x: 2, y: 1 });
  const small = makeMap(2, 2); op('dm', 'g/map', { enc: encode(small) });
  expect(G().pos['c:c1']).toBeDefined(); expect(G().pos['c:c2']).toBeUndefined();   // (2,1) is off the 2x2 map
  // playtest F7: Hide all (every cell unknown fog) must keep the tokens, and Reveal all must show them again
  const fogged = makeMap(10, 10); fogged.cells = fogged.cells.map(() => 'u'); op('dm', 'g/map', { enc: encode(makeMap(10, 10)) }); op('dm', 'g/place', { key: 'c:c1', x: 4, y: 4 }); op('dm', 'g/map', { enc: encode(fogged) });
  expect(G().pos['c:c1']).toMatchObject({ x: 4, y: 4 });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn', notes: 'CANARY-note', extra: { a: 1 } } });
  expect(JSON.stringify(G().cards)).not.toContain('CANARY'); expect(G().cards.p1.card.name).toBe('Thorn');
});

test('@quick a hand-typed tracker row (no cid) named like a table character gates that player\'s turn (playtest run 6 P1)', () => {
  fresh(); op('dm', 'g/place', { key: 'c:c1', x: 1, y: 1 }); op('dm', 'g/place', { key: 'c:c2', x: 1, y: 3 });
  op('dm', 'g/proj', { proj: { round: 1, rows: [{ name: 'thorn', active: true }, { name: 'Wren' }] } });   // typed by hand: no cid, different case
  op('p2', 'g/move', { key: 'c:c2', from: { x: 1, y: 3 }, path: [{ x: 2, y: 3 }] }); expect(G().pos['c:c2']).toMatchObject({ x: 1, y: 3 });   // not Wren's turn
  op('p1', 'g/move', { key: 'c:c1', from: { x: 1, y: 1 }, path: [{ x: 2, y: 1 }] }); expect(G().pos['c:c1']).toMatchObject({ x: 2, y: 1 });  // Thorn's turn
  op('dm', 'g/proj', { proj: { round: 1, rows: [{ name: 'Thorn', active: true }, { name: 'Thorn' }] } });   // two rows, still one character: fine; but two CHARACTERS with one name stay unlinked
  op('p1', 'g/card', { card: { cid: 'c3', name: 'Wren' } });
});
