// PD-418: Ray of Frost, Chill Touch, Guiding Bolt and Shocking Grasp do more than damage.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { edges, edgeText, stanceWords, slowed, noHealing, riderOf, usesUp } from '../src/table/stance.js';
import { reactionSpent } from '../src/table/encounter.js';
import { playTurn, meOf } from '../src/table/botrun.js';
import { changeHp } from '../src/table/hppane.js';

let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Order: Vex (p1), Pia (p2), Orc 1. */
function fight() {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(14, 6)), label: 'T' });
  for (const [cid, name, a, y] of [['a', 'Vex', 'p1', 1], ['b', 'Pia', 'p2', 3]]) { g = red(g, 'g/card', { card: { cid, name, hp: { cur: 9, max: 9 }, speed: 30, ac: 10 } }, a); g = red(g, 'g/place', { key: 'c:' + cid, x: 1, y }); }
  g = red(red(g, 'g/place', { key: 'm:Orc 1', x: 5, y: 1 }), 'g/enc'); return red(g, 'g/init', { rolls: ['c:a', 'c:b', 'm:Orc 1'].map((key, i) => ({ key, total: 20 - i })) });
}
const end = (g, k = 1) => { for (let i = 0; i < k; i++) g = red(g, 'g/endturn'); return g; };
const cast = (spell, g = fight()) => red(red(g, 'g/eact', { key: 'c:a', act: 'action' }, 'p1'), 'g/rider', { key: 'c:a', target: 'm:Orc 1', spell }, 'p1');
const pdOf = (label, hp = 40) => { const row = { name: 'Orc 1', ac: 10, hp: { cur: hp, max: 40 } }; return { row, bag: { characters: [{ id: 'a', name: 'Vex', class: 'Wizard', hp: { cur: 9, max: 9 } }], init: { rows: [row] } }, save() {}, attacksOf: () => [{ key: 'sp:x', label, spell: true, ranged: true, range: 60, bonus: 5, damageKey: 'dmg:x' }], rollAttack: (id, k) => ({ ok: true, total: k === 'dmg:x' ? 5 : 19 }), monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Axe', damage: '1d4', toHit: 5, reach: 5 }] }) }; };

test('@quick Ray of Frost: 10 ft less speed until the caster\'s next turn', () => {
  let g = cast('Ray of Frost'); expect(slowed(g, 'm:Orc 1')).toBe(10); expect(stanceWords(g, 'm:Orc 1')).toEqual(['slowed']); expect(g.elog.at(-1)).toBe('Orc 1 is slowed: 10 ft less speed until Vex\'s next turn.');
  g = end(g, 2); expect(meOf(g, 'm:Orc 1', pdOf('x')).speed).toBe(20);   // on the orc's own turn
  g = end(g); expect(slowed(g, 'm:Orc 1')).toBe(0); expect(meOf(g, 'm:Orc 1', pdOf('x')).speed).toBe(30);
});
test('@quick Chill Touch: no healing until the caster\'s next turn', () => {
  const g = cast('chill touch'), pd = pdOf('x', 5), T = { view: () => ({ me: 'dm' }), submit() {} }; expect(noHealing(g, 'm:Orc 1')).toBe(true);
  expect(changeHp(T, g, 'm:Orc 1', 'heal', 4, pd, true)).toContain('cannot regain HP'); expect(pd.row.hp.cur).toBe(5);
  expect(changeHp(T, end(g, 3), 'm:Orc 1', 'heal', 4, pd, true)).toBe('Orc 1 regains 4 HP.'); expect(pd.row.hp.cur).toBe(9);
});
test('@quick Guiding Bolt: the next attack has advantage, once, and at the latest at the end of the caster\'s next turn', () => {
  let g = cast('Guiding Bolt'); const w = g => edgeText(edges(g, 'c:b', 'm:Orc 1')); expect(w(g)).toBe('advantage: Orc 1 glimmers from Guiding Bolt'); expect(usesUp(g, 'c:b', 'm:Orc 1')).toBe(true);
  expect(w(red(end(g), 'g/struck', { key: 'c:b', target: 'm:Orc 1' }, 'p2'))).toBe('');
  g = end(g, 3); expect(g.enc.order[g.enc.turn]).toBe('c:a'); expect(w(g)).not.toBe(''); expect(w(end(g))).toBe('');
});
test('@quick Shocking Grasp: no reaction until the target\'s own next turn', () => {
  const g = cast('Shocking Grasp'); expect(reactionSpent(g, 'm:Orc 1')).toBe(true); expect(reactionSpent(end(g), 'm:Orc 1')).toBe(true); expect(reactionSpent(end(g, 2), 'm:Orc 1')).toBe(false);
});
test('@quick only the one whose turn it is, after an attack, with a known spell, on somebody still up', () => {
  const g = fight(), hit = red(g, 'g/eact', { key: 'c:a', act: 'action' }, 'p1'), d = { key: 'c:a', target: 'm:Orc 1', spell: 'Ray of Frost' };
  expect(red(g, 'g/rider', d, 'p1')).toBe(g); expect(red(hit, 'g/rider', d, 'p2')).toBe(hit); expect(red(hit, 'g/rider', { ...d, spell: 'Fire Bolt' }, 'p1')).toBe(hit); expect(red(hit, 'g/rider', { ...d, target: 'm:Nobody' }, 'p1')).toBe(hit);
  const down = red(hit, 'g/down', { key: 'c:b' }); expect(red(down, 'g/rider', { ...d, target: 'c:b' }, 'p1')).toBe(down);
  expect([riderOf('Ray of Frost spell attack'), riderOf('Guiding Bolt (level 1)'), riderOf('Ray of Sickness')]).toEqual(['ray of frost', 'guiding bolt', '']);
  let gone = red(cast('Ray of Frost'), 'g/down', { key: 'c:a', dead: true }); gone = end(gone, 6); expect(slowed(gone, 'm:Orc 1')).toBe(0);   // the caster died: it ends all the same
});
test('@quick a hit at the table sends it by itself; a miss or a kill does not', () => {
  const play = (label, hp, total) => { let g = fight(); const sent = [], pd = pdOf(label, hp), t = { view: () => ({ me: 'dm', host: 'dm', game: g }), submit: (k, d) => { sent.push(k); g = red(g, k, d); } }; if (total) pd.rollAttack = () => ({ ok: true, total }); playTurn(t, g, 'c:a', pd, { rng: () => 0.5, steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'sp:x' }] }); return { sent, g }; };
  const hit = play('Ray of Frost spell attack', 40); expect(hit.sent).toContain('g/rider'); expect(slowed(hit.g, 'm:Orc 1')).toBe(10);
  expect(play('Ray of Frost spell attack', 40, 2).sent).not.toContain('g/rider'); expect(play('Ray of Frost spell attack', 3).sent).not.toContain('g/rider'); expect(play('Fire Bolt spell attack', 40).sent).not.toContain('g/rider');
});
