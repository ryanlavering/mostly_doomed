// v5.1 table: the game module reducer, permissions, convergence, and projection privacy (docs/design/v5.1-table.md). Pure, no browser.
import { test, expect } from '@playwright/test';
import { reduce } from '../lib/game_table/src/reducer.js';
import { game } from '../src/table/pd-game.js';
import { projectTracker, publicCard, publicRoll, bandOf } from '../src/table/project.js';

let L = 0;
const ops = [];
const seqs = {};
const op = (a, k, d) => { const o = { a, s: seqs[a] = (seqs[a] || 0) + 1, l: ++L, k, d }; ops.push(o); return o; };
const fresh = () => { ops.length = 0; L = 0; for (const k in seqs) delete seqs[k]; op('dm', 'create', { title: 'T', name: 'DM' }); op('p1', 'join', { name: 'Thorn' }); op('p2', 'join', { name: 'Wren' }); };
const state = (list = ops) => reduce(list, game);
const card = (name) => ({ card: { name, ac: 15, hp: { cur: 10, max: 10 } } });

test('@quick host is DM by default; only the DM publishes the tracker projection', () => {
  fresh();
  op('p1', 'g/proj', { proj: { round: 1, rows: [{ name: 'forged' }] } });
  expect(state().game.proj).toBeNull();
  op('dm', 'g/proj', { proj: { round: 1, rows: [{ name: 'Goblin' }] } });
  expect(state().game.proj.rows[0].name).toBe('Goblin');
});

test('@quick DM handoff moves the projection right; a player cannot take the role', () => {
  fresh();
  op('p1', 'g/dm', { to: 'p1' });
  expect(state().game.dm).toBeNull();
  op('dm', 'g/dm', { to: 'p2' });
  op('dm', 'g/proj', { proj: { round: 1, rows: [] } });
  expect(state().game.proj).toBeNull();
  op('p2', 'g/proj', { proj: { round: 2, rows: [] } });
  expect(state().game.proj.round).toBe(2);
});

test('@quick a member writes only their own card (last write wins), leaving greys the card', () => {
  fresh();
  op('p1', 'g/card', card('Thorn', 1));
  op('p2', 'g/card', card('Wren', 1));
  let g = state().game;
  expect(g.cards.p1.card.name).toBe('Thorn'); expect(g.cards.p2.card.name).toBe('Wren');
  op('p1', 'g/card', card('Thorn 2'));
  expect(state().game.cards.p1.card.name).toBe('Thorn 2');
  op('p2', 'leave', {});
  expect(state().game.cards.p2.away).toBe(true);
});

test('@quick roll events: dedup, secret and malformed rejected, feed capped', () => {
  fresh();
  const good = { label: 'Athletics', notation: '1d20+3', faces: [14], total: 17, notes: [] };
  op('p1', 'g/roll', { roll: good });
  op('p1', 'g/roll', { roll: { ...good, secret: true } });
  op('p1', 'g/roll', { roll: { ...good, faces: ['x'] } });
  expect(state().game.feed.length).toBe(1);
  for (let i = 0; i < 230; i++) op('p2', 'g/roll', { roll: good });
  expect(state().game.feed.length).toBe(200);
});

test('@quick tokens: players set their own, only the DM sets monster tokens, oversize images are dropped', () => {
  fresh();
  op('p1', 'g/card', card('Thorn', 1));
  op('p1', 'g/token', { token: { kind: 'disc', color: '#aa3300', initial: 'T' } });
  op('p2', 'g/token', { key: 'm:Goblin', token: { color: '#00ff00' } });
  op('dm', 'g/token', { key: 'm:Goblin', token: { color: '#00ff00', initial: 'G2' } });
  op('p1', 'g/token', { token: { color: '#112233', img: 'data:image/png;base64,' + 'A'.repeat(13000) } });
  const g = state().game;
  expect(g.cards.p1.token.img).toBeUndefined();
  expect(g.tokens['m:Goblin'].initial).toBe('G2');
  expect(Object.keys(g.tokens)).toEqual(['m:Goblin']);
});

test('@quick requests go to the DM and only the DM clears them', () => {
  fresh();
  const r = op('p1', 'g/req', { text: 'Apply 5 damage to Goblin 2' });
  op('p2', 'g/reqdone', { id: 'p1:' + r.s });
  expect(state().game.reqs.length).toBe(1);
  op('dm', 'g/reqdone', { id: 'p1:' + r.s });
  expect(state().game.reqs.length).toBe(0);
});

test('@quick any ordering and duplication of the same ops gives the same state', () => {
  fresh();
  op('p1', 'g/card', card('Thorn', 1)); op('dm', 'g/proj', { proj: { round: 1, rows: [] } });
  for (let i = 0; i < 6; i++) op(i % 2 ? 'p1' : 'p2', 'g/roll', { roll: { label: 'r' + i, notation: '1d6', faces: [i + 1], total: i + 1 } });
  op('dm', 'g/token', { key: 'm:Orc', token: { color: '#010101' } });
  const want = JSON.stringify(state().game);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 25; t++) {
    const shuffled = [...ops, ...ops.filter(() => rnd() < 0.5)].sort(() => rnd() - 0.5);
    const m = new Map(shuffled.map(o => [o.a + ':' + o.s, o]));   // the table stores ops by key, so duplicates collapse
    expect(JSON.stringify(state([...m.values()]).game)).toBe(want);
  }
});

test('@quick projection: hidden rows absent, monster HP only as a band, pcs exact, no extra fields leak', () => {
  const p = projectTracker({ round: 3, turn: 1, rows: [
    { name: 'Thorn', kind: 'pc', total: 15, hp: { cur: 8, max: 20 }, ac: 16, cid: 'c1', notes: 'secret plan' },
    { name: 'Goblin 1', kind: 'monster', total: 12, hp: { cur: 3, max: 7 }, ac: 15, pk: { p: 'srd', n: 'Goblin' } },
    { name: 'Assassin', kind: 'monster', total: 20, hp: { cur: 30, max: 30 }, vis: 'hidden' },
    { name: 'Boss', kind: 'monster', total: 9, hp: { cur: 90, max: 100 }, vis: 'exact' } ] });
  expect(p.rows.map(r => r.name)).toEqual(['Thorn', 'Goblin 1', 'Boss']);
  expect(p.rows[0].hp).toEqual({ cur: 8, max: 20 }); expect(p.rows[0].active).toBe(false); expect(p.rows[1].active).toBe(true);
  expect(p.rows[1].hp).toBeUndefined(); expect(p.rows[1].band).toBe('bloodied');
  expect(p.rows[2].hp).toEqual({ cur: 90, max: 100 });
  const json = JSON.stringify(p);
  for (const leak of ['secret plan', 'Assassin', 'srd', 'ac']) expect(json).not.toContain(leak === 'ac' ? '"ac"' : leak);
});

test('@quick bands use the fixed thresholds; cards and rolls are allow-listed', () => {
  expect([bandOf({ cur: 11, max: 20 }), bandOf({ cur: 10, max: 20 }), bandOf({ cur: 5, max: 20 }), bandOf({ cur: 0, max: 20 }), bandOf({ cur: 9, max: 9 }, true)]).toEqual(['healthy', 'bloodied', 'critical', 'defeated', 'defeated']);
  const c = publicCard({ id: 'c1', name: 'Thorn', class: 'Fighter', level: 3, items: [1, 2], notes: 'x', backstory: 'y' }, { ac: 17, hp: { cur: 5, max: 30 }, pp: 12, inventory: ['z'] });
  expect(Object.keys(c).sort()).toEqual(['ac', 'cid', 'conds', 'cls', 'hp', 'init', 'level', 'name', 'pp', 'species', 'speed'].sort());
  expect(publicRoll({ secret: true, faces: [1], total: 1 })).toBeNull();
  // PD-294.11: a word die rolls words; faces that are not numbers are dropped (not shown as 0), the word total survives, a long notation is cut with an ellipsis
  const w = publicRoll({ label: 'Magic 8', notation: 'd20{' + 'Outlook good,'.repeat(20) + '}', faces: ['Outlook good'], total: 'Outlook good', detail: 'd20: Outlook good' });
  expect(w.faces).toEqual([]); expect(w.total).toBe('Outlook good'); expect(w.notation.length).toBe(40); expect(w.notation.endsWith('…')).toBe(true);
  expect(publicRoll({ label: 'x', faces: [4], total: 4, hidden: 'no' })).toEqual({ label: 'x', notation: '', faces: [4], total: 4, detail: '', notes: [] });
});

test('@quick a character id belongs to its first publisher; a second device takes it once the holder has left', () => {
  fresh();
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  op('p2', 'g/card', { card: { cid: 'c1', name: 'Thorn (copy)' } });
  expect(state().game.cards.p2).toBeUndefined();
  op('p1', 'leave', {});
  op('p2', 'g/card', { card: { cid: 'c1', name: 'Thorn (new device)' } });
  expect(state().game.cards.p2.card.name).toBe('Thorn (new device)');
});

test('@quick DM-confirmed takeover: claim, grant, only the claimant can publish the freed character', () => {
  fresh();
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  op('p2', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  expect(state().game.cards.p2).toBeUndefined();
  const c = op('p2', 'g/claim', { cid: 'c1' });
  expect(state().game.claims.length).toBe(1);
  op('p2', 'g/claim', { cid: 'c1' });   // duplicate ignored
  expect(state().game.claims.length).toBe(1);
  op('p1', 'g/claimdone', { id: 'p2:' + c.s, ok: true });   // not the DM
  expect(state().game.claims.length).toBe(1);
  op('dm', 'g/claimdone', { id: 'p2:' + c.s, ok: true });
  let g = state().game;
  expect(g.claims.length).toBe(0); expect(g.cards.p1.away).toBe(true);
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });   // the old device polls again: must not retake it
  expect(state().game.cards.p1.away).toBe(true);
  op('p2', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  g = state().game;
  expect(g.cards.p2.card.cid).toBe('c1'); expect(g.released.c1).toBeUndefined();
});

test('@quick a denied claim changes nothing', () => {
  fresh();
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  const c = op('p2', 'g/claim', { cid: 'c1' });
  op('dm', 'g/claimdone', { id: 'p2:' + c.s, ok: false });
  const g = state().game;
  expect(g.claims.length).toBe(0); expect(g.cards.p1.away).toBe(false); expect(g.released).toEqual({});
});

test('@quick a refused game op is never published when the game opts in (dropRefused); accepted ops and library ops still are', async () => {
  const { Table } = await import('../lib/game_table/src/table.js');
  const mk = g => { const t = new Table({ appId: 'x', game: g, net: () => {}, storage: { getItem: () => null, setItem() {}, removeItem() {} } }); t.uid = 'dm'; t.submit('create', { title: 'T', name: 'DM' }); return t; };
  const t = mk(game), refused = [];
  t.on('refused', r => refused.push(r.k));
  expect(t.submit('g/place', { key: 'm:Troll', x: 1, y: 1, sz: 1 })).toBe(false);   // no map yet: the reducer would refuse
  expect([...t.ops.values()].some(o => o.k === 'g/place')).toBe(false);
  expect(refused).toEqual(['g/place']);
  expect(t.submit('g/proj', { proj: { round: 1, rows: [] } })).toBe(true);
  expect([...t.ops.values()].map(o => o.k)).toEqual(['create', 'g/proj']);
  // a game that does not opt in keeps the old behaviour
  const t2 = mk({ ...game, dropRefused: false });
  expect(t2.submit('g/place', { key: 'm:Troll', x: 1, y: 1, sz: 1 })).toBe(true);
});

test('@quick bot flag: owner or DM sets it on a character, it survives republishing, a stranger cannot', () => {
  fresh();
  op('p1', 'g/card', card('Thorn')); op('p2', 'g/card', { card: { cid: 'w', name: 'Wren', ac: 12, hp: { cur: 5, max: 5 } } });
  const cidOf = u => state().game.cards[u].card.cid;
  op('p2', 'g/autoplay', { cid: cidOf('p1'), on: true });
  expect(state().game.cards.p1.bot).toBeUndefined();
  op('p1', 'g/autoplay', { cid: cidOf('p1'), on: true });
  expect(state().game.cards.p1.bot).toBe(true);
  op('p1', 'g/card', card('Thorn 2'));
  expect(state().game.cards.p1.bot).toBe(true); expect(state().game.cards.p1.card.name).toBe('Thorn 2');
  op('dm', 'g/autoplay', { cid: cidOf('p1'), on: false });
  expect(state().game.cards.p1.bot).toBeUndefined();
  op('dm', 'g/seat', { card: { cid: 'z', name: 'Zed' }, bot: false });
  expect(state().game.cards['bot:z'].seat).toBe(true); expect(state().game.cards['bot:z'].bot).toBeUndefined();
  op('dm', 'g/autoplay', { cid: 'z', on: true });
  expect(state().game.cards['bot:z'].bot).toBe(true);
});

test('@quick shared characters: a member offers their own, only they or the DM withdraw, a leaver\'s offers go', () => {
  fresh();
  op('p1', 'g/share', { card: { cid: 'a', name: 'Aldo', hp: { cur: 5, max: 5 } } });
  expect(Object.keys(state().game.pool)).toEqual(['a']);
  op('p2', 'g/share', { card: { cid: 'a', name: 'Forged' } });
  expect(state().game.pool.a.card.name).toBe('Aldo');
  op('p2', 'g/unshare', { cid: 'a' }); expect(state().game.pool.a).toBeTruthy();
  op('p1', 'g/unshare', { cid: 'a' }); expect(state().game.pool.a).toBeUndefined();
  op('p1', 'g/share', { card: { cid: 'b', name: 'Bree' } }); op('dm', 'g/unshare', { cid: 'b' });
  expect(state().game.pool.b).toBeUndefined();
  op('p1', 'g/share', { card: { cid: 'c', name: 'Cass' } }); op('p1', 'leave', {});
  expect(state().game.pool.c).toBeUndefined();
});

test('@quick loot: the DM puts it on the board, only a character within reach (or the DM) takes it', () => {
  fresh();
  op('dm', 'g/map', { enc: '10x10:100o' }); op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } });
  op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 });
  op('p1', 'g/loot', { id: 'x', x: 3, y: 3, label: 'forged' }); expect(state().game.loot.length).toBe(0);
  op('dm', 'g/loot', { id: 'r', x: 6, y: 6, label: 'a gem' }); op('dm', 'g/loot', { id: 'n', x: 3, y: 3, kind: 'npc', label: 'Mira' });
  expect(state().game.loot.length).toBe(2);
  op('p1', 'g/take', { id: 'r', key: 'c:c1' }); expect(state().game.loot.length).toBe(2);   // too far
  op('p1', 'g/take', { id: 'n', key: 'c:c1' });
  expect(state().game.loot.map(l => l.id)).toEqual(['r']); expect(state().game.found[0]).toMatchObject({ id: 'n', kind: 'npc', by: 'Thorn' });
});

test('@quick effects on a character: anyone may post damage or healing, only its owner or the DM clears it; a fight summary is kept', () => {
  fresh();
  op('dm', 'g/map', { enc: '10x10:100o' }); op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('dm', 'g/place', { key: 'c:c1', x: 2, y: 2 });
  op('dm', 'g/fx', { key: 'c:c1', dmg: 5, label: 'Goblin hits Thorn for 5' }); op('dm', 'g/fx', { key: 'c:c1', heal: 4 }); op('dm', 'g/fx', { key: 'c:nobody', dmg: 1 });
  expect(state().game.fx.map(f => [f.kind, f.n])).toEqual([['damage', 5], ['heal', 4]]);
  op('p2', 'g/fxdone', { id: state().game.fx[0].id }); expect(state().game.fx.length).toBe(2);
  op('p1', 'g/fxdone', { id: state().game.fx[0].id }); expect(state().game.fx.length).toBe(1);
  op('dm', 'g/place', { key: 'm:Rat', x: 5, y: 5 }); op('dm', 'g/enc', {});
  op('dm', 'g/init', { rolls: [{ key: 'c:c1', total: 9 }, { key: 'm:Rat', total: 5 }] }); op('dm', 'g/down', { key: 'm:Rat' });
  expect(state().game.enc.report).toMatchObject({ foes: ['Rat'], party: 0 });
});

test('@quick doors: a character next to one may ask, the DM answers; a queued move cannot pass a closed door', () => {
  fresh();
  op('dm', 'g/map', { enc: '10x5:' + '5o1D4o'.repeat(5) });
  op('p1', 'g/card', { card: { cid: 'c1', name: 'Thorn' } }); op('dm', 'g/place', { key: 'c:c1', x: 4, y: 2 });
  op('p1', 'g/dreq', { key: 'c:c1', act: 'open', x: 5, y: 2 }); expect(state().game.dreq.length).toBe(1);
  op('p1', 'g/dreq', { key: 'c:c1', act: 'open', x: 5, y: 2 }); expect(state().game.dreq.length).toBe(1);   // no duplicates
  op('p1', 'g/dreq', { key: 'c:c1', act: 'open', x: 8, y: 2 }); expect(state().game.dreq.length).toBe(1);   // too far
  op('p2', 'g/dreq', { key: 'c:c1', act: 'search' }); expect(state().game.dreq.length).toBe(1);   // not theirs
  op('p1', 'g/dres', { id: state().game.dreq[0].id, msg: 'x' }); expect(state().game.dreq.length).toBe(1);   // only the DM answers
  op('dm', 'g/dres', { id: state().game.dreq[0].id, msg: 'Thorn opens the door.' });
  expect(state().game.dreq.length).toBe(0); expect(state().game.dlog[0].msg).toMatch(/opens/);
  op('dm', 'g/enc', {});
  op('p1', 'g/queue', { key: 'c:c1', path: [{ x: 5, y: 2 }, { x: 6, y: 2 }] }); op('dm', 'g/qgo', {});
  expect(state().game.pos['c:c1'].x).toBe(4);   // the closed door stopped it
  op('dm', 'g/queue', { key: 'c:c1', path: [{ x: 4, y: 3 }, { x: 3, y: 3 }] }); op('dm', 'g/qgo', {});
  expect(state().game.pos['c:c1'].x).toBe(3);
});
