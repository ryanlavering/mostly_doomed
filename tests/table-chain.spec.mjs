// MD-35, docs/design/dm-checklist.md: what follows from what just happened, as lines.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { chainOf, isOpen } from '../src/table/chain.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
function fight() {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode(makeMap(12, 8)), label: 'T' });
  for (const [cid, name, bot] of [['o', 'Oak', false], ['v', 'Vex', true], ['t', 'Tamsin', true]]) g = red(g, 'g/seat', { bot, card: { cid, name, hp: { cur: 20, max: 20 } } });
  for (const [key, x] of [['c:o', 4], ['c:v', 5], ['c:t', 6], ['m:Steam Mephit 2', 5]]) g = red(g, 'g/place', { key, x, y: key[0] === 'm' ? 3 : 4 });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: ['c:o', 'c:v', 'c:t', 'm:Steam Mephit 2'].map((key, i) => ({ key, total: 20 - i })) });
}
const extra = o => ({ hp: { 'c:o': 20, 'c:v': 20, 'c:t': 3, 'm:Steam Mephit 2': 9 }, conc: { 'c:t': 'Bless' }, xp: { total: 50, unknown: [] }, ...o });
const ids = l => l.map(x => x.id);
const at = (l, id) => l.find(x => x.id === id);
const HIT = { kind: 'attack', key: 'c:o', target: 'm:Steam Mephit 2', total: 17, hit: true, n: 9 };

test('@quick a held hit: the line, and what would follow from it', () => {
  let g = red(fight(), 'g/allowset', { res: 'all' }); g = red(g, 'g/res', HIT);
  const l = chainOf(g, extra()), res = l[0];
  expect(res).toMatchObject({ kind: 'res', state: 'due' }); expect(res.does).toContain('Oak hits Steam Mephit 2');
  expect(l.slice(1).map(x => [x.kind, x.state])).toEqual([['down', 'would'], ['burst', 'would'], ['fight', 'would']]);
  expect(l[1].from).toBe(res.id); expect(l[2].does).toBe('Death Burst: everyone within 5 ft');
  expect(chainOf(g, extra({ hp: { 'm:Steam Mephit 2': 21 } }))).toHaveLength(1);   // not enough to drop it: nothing follows
  expect(l.every(x => x.why.length > 20)).toBe(true);
});
test('@quick a death burst to come, its saves and damage, then XP', () => {
  let g = red(fight(), 'g/down', { key: 'm:Steam Mephit 2' }), l = chainOf(g, extra());
  expect(ids(l)).toEqual(['burst:Steam Mephit 2', 'burst:Steam Mephit 2:saves']);   // XP waits for the burst
  expect(l[0]).toMatchObject({ state: 'due', needs: 'nothing' });
  g = red(g, 'g/tpl', { shape: 'cube', x: 4, y: 3, dir: 0, size: 15, spell: 'Death Burst', save: 'dex', dc: 10, dmg: '1d8', type: 'fire', half: false, burst: 'Steam Mephit 2', auto: true, n: 5 });
  const id = g.tpl[0].id; l = chainOf(g, extra()); expect(at(l, 'burst:Steam Mephit 2')).toBeUndefined();
  expect(at(l, `save:${id}|c:o`)).toMatchObject({ state: 'waiting', needs: 'roll' }); expect(at(l, `save:${id}|c:v`).state).toBe('due');   // Oak is played by hand
  expect(at(l, `hit:${id}|c:t`)).toMatchObject({ state: 'would', does: 'if it fails: 1d8 fire damage' });
  expect(at(l, `hit:${id}|c:t:down`)).toMatchObject({ from: `hit:${id}|c:t`, state: 'would', does: 'may fall to 0 HP' });   // 5 damage, 3 HP left
  expect(chainOf(g, extra({ hp: { 'c:t': 30 } })).find(x => x.id === `hit:${id}|c:t:conc`).does).toBe('Constitution save, DC 10, or Bless ends');
  g = red(g, 'g/tplsave', { id, key: 'c:v', ok: true, n: 14 }); g = red(g, 'g/tplsave', { id, key: 'c:t', ok: false, n: 4 }); l = chainOf(g, extra());
  expect(at(l, `save:${id}|c:v`)).toMatchObject({ state: 'done', result: 'rolled 14: safe' });
  expect(at(l, `hit:${id}|c:v`)).toMatchObject({ state: 'due', zero: true, does: 'takes no damage' });
  expect(at(l, `hit:${id}|c:t`)).toMatchObject({ state: 'due', zero: false, does: 'takes 5 fire damage' });
  expect(chainOf(g, extra({ takes: () => 2 })).find(x => x.id === `hit:${id}|c:t`).does).toBe('takes 2 fire damage');   // resistance
  g = red(g, 'g/tplhit', { id, key: 'c:t' }); expect(at(chainOf(g, extra()), `hit:${id}|c:t`).state).toBe('done');
  g = red(g, 'g/tplsave', { id, key: 'c:o', ok: true }); for (const key of ['c:o', 'c:v']) g = red(g, 'g/tplhit', { id, key });
  g = red(g, 'g/burst', { name: 'Steam Mephit 2' }); l = chainOf(g, extra()); expect(ids(l)).toEqual(['xp:' + g.award.id]); expect(l[0]).toMatchObject({ state: 'due', does: 'XP for the fight: 50, 16 each' });
  expect(chainOf(g, extra({ xp: { total: 0, unknown: ['Thing'] } }))[0].needs).toBe('ruling');
});
test('@quick a concentration save is a line: a person\'s waits, a bot\'s is due', () => {
  let g = red(fight(), 'g/conc', { key: 'c:o', dc: 12 }); g = red(g, 'g/conc', { key: 'c:t', dc: 10 });
  const l = chainOf(g, extra()); expect(l.map(x => x.state)).toEqual(['waiting', 'due']); expect(l[1].does).toBe('Constitution save, DC 10, or Bless ends'); expect(l.filter(isOpen)).toHaveLength(2);
  g = red(g, 'g/concres', { id: g.conc[0].id, ok: true }); expect(chainOf(g, extra()).map(x => x.state)).toEqual(['due']);
});
