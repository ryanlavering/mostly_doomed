// PD-410..412: small friction left over from playtest runs 8 to 10.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, on } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';
import { nowState } from '../src/table/now.js';
import { rollInitiative } from '../src/table/encpane.js';
import { allySave } from '../src/table/npc.js';

const ctx = { host: 'dm', isActive: () => true };
function fight({ awake = false } = {}) {
  let n = 0, g = { ...game.init(), dm: 'dm' };
  const send = (k, d = {}, a = 'dm') => { const o = g; g = game.reduce(g, { k, d, a, s: ++n }, ctx); return g !== o; };
  send('g/map', { enc: encode({ w: 30, h: 8, cells: Array.from({ length: 240 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: { p1: { card: { cid: 'a', name: 'Vex', init: 2, ac: 12, hp: { cur: 9, max: 9 }, conds: [] } }, p2: { card: { cid: 'b', name: 'Rook', ac: 12, hp: { cur: 9, max: 9 }, conds: [] } } } };
  for (const [key, x, y] of [['c:a', 3, 3], ['c:b', 3, 6], ['m:Orc 1', 9, 3]]) send('g/place', { key, x, y });
  send('g/loot', { id: 'cap', kind: 'npc', x: 4, y: 3, label: 'Old Bram (captive)', awake, fights: true });
  g = { ...g, enc: { ...g.enc, phase: 'combat', queue: [], order: ['c:a', 'm:Orc 1', 'c:b'], init: { 'c:a': 15, 'm:Orc 1': 10, 'c:b': 5 }, turn: 0, round: 1, acts: {}, down: {} } };
  return { send, g: () => g };
}

test('@quick PD-411: an action or bonus action marked by hand can be taken back; one that was really used cannot', () => {
  const T = fight(), acts = () => T.g().enc.acts['c:a'], label = id => nowState(T.g(), 'p1').actions.find(a => a.id === id);
  for (const act of ['action', 'bonus']) {
    expect(T.send('g/eact', { key: 'c:a', act, undo: true }, 'p1')).toBe(false);   // nothing to take back
    expect(T.send('g/eact', { key: 'c:a', act, hand: true }, 'p1')).toBe(true); expect(acts()[act]).toBe(true);
    expect(label('use-' + act)).toMatchObject({ label: `Undo: ${act} used`, undo: true }); expect(label('use-' + act).disabled).toBeFalsy();
    expect(T.send('g/eact', { key: 'c:a', act, undo: true }, 'p2')).toBe(false);   // not their character
    expect(T.send('g/eact', { key: 'c:a', act, undo: true }, 'p1')).toBe(true); expect(acts()[act]).toBe(false);
    expect(T.send('g/eact', { key: 'c:a', act, atk: 'x' }, 'p1')).toBe(true);      // an attack
    expect(T.send('g/eact', { key: 'c:a', act, undo: true }, 'p1')).toBe(false); expect(label('use-' + act).disabled).toBe(true);
  }
  const D = fight(); D.send('g/act', { key: 'c:a', act: 'dash' }, 'p1'); expect(D.send('g/eact', { key: 'c:a', act: 'action', undo: true }, 'p1')).toBe(false);
});

test('@quick PD-410: the list says who carried an unconscious captive out; an awake one walks', () => {
  const T = fight(); T.send('g/take', { id: 'cap', key: 'c:a' }, 'p1'); T.send('g/down', { key: 'm:Orc 1' });
  expect(T.g().enc.phase).toBe('free'); expect(T.g().elog.filter(l => /carries Old Bram, still unconscious/.test(l))).toEqual(['The party carries Old Bram, still unconscious, out of danger.']); expect(T.g().found).toHaveLength(1);   // nobody had picked Bram up (run 13)
  const C = fight(); C.send('g/take', { id: 'cap', key: 'c:a' }, 'p1'); expect(C.send('g/carry', { key: 'n:Old Bram', by: 'c:a' }, 'p1')).toBe(true); C.send('g/down', { key: 'm:Orc 1' }); expect(C.g().elog.join()).toContain('Vex carries Old Bram, still unconscious');
  const S = fight({ awake: true }); S.send('g/take', { id: 'cap', key: 'c:a' }, 'p1'); S.send('g/down', { key: 'm:Orc 1' });
  expect(S.g().elog.join()).not.toContain('still unconscious');
});

test('@quick PD-410: an answered rest and a closed vote stay behind on a map change; open ones go along', () => {
  const T = fight(); T.send('g/enc', { stop: true });
  T.send('g/rest', { kind: 'long' }); T.send('g/ask', { q: 'Go on?' }, 'p1');
  T.send('g/leave'); expect(T.g().rest).not.toBeNull(); expect(T.g().vote.open).toBe(true);
  T.send('g/restans', { id: T.g().rest.id, cid: 'a', ok: true }, 'p1'); T.send('g/restans', { id: T.g().rest.id, cid: 'b', ok: false }, 'p2'); T.send('g/vclose', { id: T.g().vote.id });
  T.send('g/leave'); expect(T.g().rest).toBeNull(); expect(T.g().vote).toBeNull();
});

test('@quick PD-412: a monster keeps the initiative the DM gave it; others roll with their Dexterity', () => {
  const g = fight().g(), of = rolls => rolls.find(r => r.key === 'm:Orc 1').total;
  expect(of(rollInitiative(g, () => 1, () => 15))).toBe(15);
  for (let i = 0; i < 40; i++) { const v = of(rollInitiative(g, () => 100, () => 0)); expect(v).toBeGreaterThan(100); expect(v).toBeLessThanOrEqual(120); }
  const pc = rollInitiative(g, () => 0, () => 15).find(r => r.key === 'c:a').total; expect(pc).toBeGreaterThanOrEqual(3);   // a character always rolls
});

test('PD-410/412 on the page: tapping a captive says why not, and the tracker score reaches the fight', async ({ app, page, context }) => {
  const b = await twoPlayers(app, page, context);
  await page.evaluate(async () => { const t = window.__pdTable, { encode } = await import('/src/map/grid.js'), { rollInitiative } = await import('/src/table/encpane.js');
    window.__pd.bag.init = { round: 1, turn: 0, rows: [{ name: 'Goblin 1', total: 17, kind: 'npc', hp: { cur: 7, max: 7 } }] };
    window.__score = () => rollInitiative(t.view().game).find(r => r.key === 'm:Goblin 1').total;
    t.submit('g/map', { enc: encode({ w: 12, h: 8, cells: Array.from({ length: 96 }, () => 'o') }), label: 'T' }); t.submit('g/place', { key: 'm:Goblin 1', x: 9, y: 3 }); });
  await until(page, () => !!window.__pdTable.view().game.pos['m:Goblin 1']);
  expect(await page.evaluate(() => window.__score())).toBe(17);
  await until(page, () => Object.values(window.__pdTable.view().game.cards).some(x => x.card.name === 'Thorn'));
  await page.evaluate(() => { const t = window.__pdTable, c = Object.values(t.view().game.cards).find(x => x.card.name === 'Thorn'); t.submit('g/unplace', { key: 'm:Goblin 1' }); t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 }); t.submit('g/loot', { id: 'cap', kind: 'npc', x: 4, y: 1, label: 'Old Bram (bound captive)', awake: true, fights: true }); t.submit('g/enc', {}); });
  await until(b, () => { const g = window.__pdTable.view().game; return g.enc && g.enc.phase === 'free' && g.loot.length === 1 && Object.keys(g.pos).length === 1; });
  const tap = async (x, y) => b.locator('#tabledrawer canvas').click(await on(b.locator('#tabledrawer canvas'), { x: x * 40 + 20, y: y * 40 + 20 }));
  await tap(1, 1); await tap(4, 1);
  await expect(b.locator('#tabledrawer')).toContainText('Old Bram is on that square: stop next to them');
});

test('@quick a freed ally rolls its own saving throw (run 13: "no such character or monster")', () => {
  const dice = [0.5, 0.7]; let i = 0; const rng = () => dice[i++ % 2];
  expect(allySave({ mod: 1 }, 12, false, rng)).toEqual({ ok: true, die: 11, total: 12, pass: true });
  i = 0; expect(allySave({ mod: 1 }, 13, false, rng).pass).toBe(false);
  i = 0; expect(allySave({ mod: 1 }, 13, true, rng)).toEqual({ ok: true, die: 15, total: 16, pass: true });
});
