// MD-140 (step 6a of docs/design/second-edition.md): the second edition's Heal: one, two or three actions out of a cleric's font, by a person and by a bot; the undead are hurt by it.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { newCharacter } from '../src/characters.js';
import { poolsOf, restPools, spentOf } from '../src/resources.js';
import { rulesetOf } from '../src/rulesets/index.js';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { doPower, playTurn, tickBots } from '../src/table/botrun.js';
import { applyHit } from '../src/table/castrun.js';
import { mendTargets } from '../src/table/mend.js';
import { legalActions } from '../src/table/palette.js';

const hero = (id, cls, o = {}) => ({ ...newCharacter(id.toUpperCase(), 'pf2'), id, class: cls, species: 'Human', level: 1, stats: { str: 14, dex: 12, con: 12, int: 10, wis: 18, cha: 10 }, hp: { cur: 40, max: 40 }, items: [], ...o });
const powers = c => rulesetOf(c).powers(c), ORC = 'm:Orc Scrapper 1', ZOM = 'm:Zombie Shambler 1';
/** Bo the cleric at (2,2), the others and foes where told; it is Bo's turn. Healing and damage land on the sheets and rows. */
function table(chars, foes = {}, at = {}, rules = 'pf2') {
  const said = [], ops = [], rows = Object.keys(foes).map(k => ({ name: k.slice(2), ac: 30, hp: { cur: 10, max: 50 } })), find = id => chars.find(c => c.id === id);
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); ops.push([k, d]); return t.g !== was; } };
  t.submit('g/rules', { id: rules }); t.submit('g/map', { enc: encode(makeMap(30, 12)), label: 'Yard' });
  for (const c of chars) t.submit('g/seat', { bot: true, card: { cid: c.id, name: c.name, rules, cls: c.class, level: c.level, hp: c.hp, ac: 17, speed: 25, conds: [] } });
  chars.forEach((c, i) => t.submit('g/place', { key: 'c:' + c.id, ...(at[c.id] || { x: 2 + i, y: 2 }) })); for (const [key, p] of Object.entries(foes)) t.submit('g/place', { key, ...p }); t.submit('g/enc', {});
  if (rows.length) t.submit('g/init', { rolls: [...chars.map(c => 'c:' + c.id), ...Object.keys(foes)].map((key, i) => ({ key, total: 30 - i })) });
  const pd = { bag: { characters: chars, init: { rows } }, save() {}, monsterInfo: n => ({ kind: /zombie/i.test(n) ? 'undead' : /armor/i.test(n) ? 'construct' : 'humanoid', attacks: [], speed: 25 }), healFor: () => ({ kind: 'none' }), attacksOf: () => [{ key: 'atk:m', label: 'Mace attack', reach: 5, bonus: 5, damageKey: 'dmg:m' }], rollAttack: () => ({ ok: true, total: 1 }),
    powersOf: id => powers(find(id)), usePower: (id, p, n) => { const c = find(id); c.pools = { ...(c.pools || {}), [p]: ((c.pools || {})[p] || 0) + n }; return { ok: true }; }, healChar: (id, n) => { const c = find(id); c.hp = { ...c.hp, cur: Math.min(c.hp.max, c.hp.cur + n) }; return true; } };
  return { t, pd, said, ops, rows, find, left: () => powers(find('b'))[0].left, used: () => ((t.g.enc.acts || {})['c:b'] || {}).used || 0, do: o => doPower(t, t.g, 'c:b', powers(find('b'))[0], { pd, isDM: true, rng: () => .5, say: x => said.push(x), ...o }), turn: async () => { let u = null; const sub = t.submit; t.submit = (k, d) => { if (k === 'g/endturn') u = { ...(t.g.enc.acts['c:b'] || {}) }; return sub(k, d); }; await playTurn(t, t.g, 'c:b', pd, { rng: () => .5, say: x => said.push(x) }); t.submit = sub; return u; } };
}
const low = (id, cls, cur) => hero(id, cls, { hp: { cur, max: 40 } });

test('@quick MD-140: a cleric has four a day, stronger from level 3; a night brings them back; nobody else has it', () => {
  const [p] = powers(hero('b', 'Cleric')); expect(p).toMatchObject({ kind: 'mend', left: 4, max: 4, harm: '1d8', save: 'con', dc: 17 }); expect(p.ways.map(w => [w.acts, w.range, w.dice, !!w.all])).toEqual([[1, 5, '1d8', false], [2, 30, '1d8+8', false], [3, 30, '1d8', true]]);
  expect([2, 3, 4].map(level => powers(hero('b', 'Cleric', { level }))[0].ways[1].dice)).toEqual(['1d8+8', '2d8+16', '2d8+16']); for (const c of ['Fighter', 'Rogue', 'Wizard']) expect(powers(hero('b', c))).toEqual([]);
  const out = hero('b', 'Cleric', { pools: { font: 4 } }); expect(powers(out)[0].left).toBe(0); expect(spentOf(out)).toBe('out of Heal'); expect(restPools(out, 'short')).toBeNull(); expect(restPools(out, 'long')).toEqual({ pools: {}, restored: ['Heal'] }); expect(poolsOf(out)[0]).toMatchObject({ used: 4, left: 0 });
});
test('@quick MD-140: it costs its actions, reaches as far as they go, and is not begun without enough of them', () => {
  const T = table([hero('b', 'Cleric'), low('a', 'Fighter', 5)], { [ORC]: { x: 20, y: 9 } }, { a: { x: 6, y: 2 } });
  expect(T.do({ on: 'c:a', acts: 1 })).toMatch(/out of reach/); expect([T.left(), T.used()]).toEqual([4, 0]);
  expect(T.do({ on: 'c:a', acts: 2 })).toBe(''); expect([T.find('a').hp.cur, T.left(), T.used()]).toEqual([18, 3, 2]); expect(T.said.join(' ')).toContain('B heals A for 13 (Heal, 2 actions)');
  expect(T.do({ on: 'c:a', acts: 2 })).toBe('Takes 2 actions.'); expect(T.left()).toBe(3); expect(T.do({ on: 'c:b', acts: 1 })).toBe(''); expect(T.used()).toBe(3); expect(T.do({ on: 'c:b', acts: 1 })).toMatch(/action/i);
  for (const acts of [0, 4, 1.5, undefined]) expect(T.t.submit('g/power', { key: 'c:b', kind: 'mend', name: 'Heal', acts })).toBe(false);
  const five = table([hero('b', 'Cleric'), low('a', 'Fighter', 5)], { [ORC]: { x: 20, y: 9 } }, {}, '5e'); expect(five.t.submit('g/power', { key: 'c:b', kind: 'mend', name: 'Heal', acts: 2 }), 'one action is all a turn has there').toBe(false);
});
test('@quick MD-140: three actions reach all: friends and living foes are healed, the undead save, a thing without life is left alone', () => {
  const foes = { [ORC]: { x: 5, y: 5 }, [ZOM]: { x: 4, y: 4 }, 'm:Animated Armor 1': { x: 5, y: 3 }, 'm:Orc Scrapper 2': { x: 20, y: 9 } }, T = table([hero('b', 'Cleric'), low('a', 'Fighter', 5), low('c', 'Rogue', 9)], foes), p = powers(T.find('b'))[0];
  expect(mendTargets(T.t.g, 'c:b', p, p.ways[1], T.pd).filter(x => x.foe).map(x => x.k)).toEqual([ZOM]);
  expect(T.do({ acts: 3 })).toBe(''); expect([T.find('a').hp.cur, T.find('c').hp.cur, T.used(), T.left()]).toEqual([10, 14, 3, 3]);
  const by = Object.fromEntries(T.t.g.tpl.map(x => [x.on, x])); expect(Object.keys(by).sort()).toEqual([ORC, ZOM].sort()); expect(by[ZOM]).toMatchObject({ save: 'con', dc: 17, half: true, dmg: '1d8', type: 'vitality', n: 5, auto: true }); expect(by[ZOM].mend).toBeUndefined(); expect(by[ORC]).toMatchObject({ mend: true, save: null, n: 5 });
  applyHit(T.t, T.t.g, by[ORC], ORC, 5, T.pd); expect(T.rows[0].hp.cur).toBe(15); expect(T.t.g.elog.at(-1)).toBe('Heal reaches Orc Scrapper 1 too.');
  expect(T.do({ on: ZOM, acts: 1 }), 'no action left').not.toBe('');
});
test('@quick MD-140: a bot heals a badly hurt friend from where it stands, walks up when it must, and strikes with what is left', async () => {
  const near = table([hero('b', 'Cleric'), low('a', 'Fighter', 5)], { [ORC]: { x: 3, y: 3 } }, { a: { x: 4, y: 2 } }), u = await near.turn(); expect(near.find('a').hp.cur).toBe(18); expect(u).toMatchObject({ used: 3, strikes: 1 }); expect(near.left()).toBe(3);
  const far = table([hero('b', 'Cleric'), low('a', 'Fighter', 5)], { [ORC]: { x: 12, y: 2 } }, { a: { x: 11, y: 2 } }); expect(await far.turn()).toMatchObject({ used: 3, strikes: 0 }); expect(far.find('a').hp.cur).toBe(18); expect(far.t.g.pos['c:b'].x).toBeGreaterThan(2);
  const fine = table([hero('b', 'Cleric'), low('a', 'Fighter', 30)], { [ORC]: { x: 3, y: 3 } }); expect(await fine.turn()).toMatchObject({ used: 3, strikes: 2 }); expect(fine.left()).toBe(4);   // MD-152: one action to stand opposite its friend
  const self = table([low('b', 'Cleric', 6), hero('a', 'Fighter')], { [ORC]: { x: 3, y: 3 } }); await self.turn(); expect(self.find('b').hp.cur).toBe(19);
});
test('@quick MD-140: with three hurt and no foe near a bot heals all at once; with a foe near it does not', async () => {
  const make = x => table([hero('b', 'Cleric'), low('a', 'Fighter', 8), low('c', 'Rogue', 8), low('d', 'Fighter', 8)], { [ORC]: { x, y: 6 } }), all = make(25), one = make(6);
  await all.turn(); expect(['a', 'c', 'd'].map(k => all.find(k).hp.cur)).toEqual([13, 13, 13]); expect(all.left()).toBe(3); await one.turn(); expect(['a', 'c', 'd'].map(k => one.find(k).hp.cur).sort()).toEqual([21, 8, 8]);
});
test('@quick MD-140: after the fight a bot heals the fallen from where it stands', async () => {
  const T = table([hero('b', 'Cleric'), low('a', 'Fighter', 0)], { [ORC]: { x: 9, y: 9 } }, { a: { x: 6, y: 2 } }), state = {}; T.t.submit('g/down', { key: 'c:a' }); T.t.submit('g/down', { key: ORC }); T.t.submit('g/enc', { stop: true }); T.t.submit('g/enc', {});
  expect(T.t.g.enc.phase).toBe('free'); for (let i = 0; i < 6 && !T.find('a').hp.cur; i++) { tickBots(T.t, T.t.g, T.pd, state, { delay: 0, exploreAfter: 0, say() {}, rng: () => .5 }); await new Promise(r => setTimeout(r, 5)); }
  expect(T.find('a').hp.cur).toBe(13); expect(T.left()).toBe(3);
});
test('@quick MD-140: More offers it first when somebody lies dying', () => {
  const T = table([hero('b', 'Cleric'), low('a', 'Fighter', 0)], { [ORC]: { x: 9, y: 9 } }); T.t.submit('g/down', { key: 'c:a' }); expect(legalActions(T.t.g, 'c:b', T.pd).find(a => a.id === 'power:font')).toMatchObject({ ok: true, group: 'action', weight: 93 });
});
for (const width of [390, 320]) test(`MD-140: a person heals with two actions out of More, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0'); t.submit('g/rules', { id: 'pf2' });
    t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' }); pd.bag.init = { rows: [{ name: 'Orc Scrapper 1', ac: 18, hp: { cur: 200, max: 200 } }] };
    for (const [id, name, cls, cur] of [['b', 'Bo', 'Cleric', 40], ['a', 'Ada', 'Fighter', 5]]) { pd.bag.characters.push({ ...newCharacter(name, 'pf2'), id, class: cls, species: 'Human', level: 1, hp: { cur, max: 40 }, items: [] }); t.submit('g/seat', { bot: false, card: { cid: id, name, rules: 'pf2', cls, level: 1, hp: { cur, max: 40 }, ac: 17, speed: 25, conds: [] } }); }
    t.submit('g/place', { key: 'c:b', x: 2, y: 2 }); t.submit('g/place', { key: 'c:a', x: 6, y: 2 }); t.submit('g/place', { key: 'm:Orc Scrapper 1', x: 10, y: 6 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:b', total: 25 }, { key: 'c:a', total: 20 }, { key: 'm:Orc Scrapper 1', total: 3 }] }); });
  const strip = page.locator('#tabledrawer'), flat = async () => expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(strip).toContainText('3 actions'); await strip.getByRole('button', { name: 'More…' }).click(); await strip.locator('[data-palette]').getByRole('button', { name: /^Heal/ }).click();
  const form = strip.locator('[data-group="cast"]'); await expect(form).toContainText('4 of 4 left today'); await expect(form.getByLabel('Actions')).toHaveValue('2'); await expect(form.getByLabel('Heal on')).toHaveValue('c:a'); await flat();
  await form.getByLabel('Actions').selectOption('3'); await expect(form.locator('[data-reach]')).toContainText('Reaches 2 of yours'); await flat(); await form.getByLabel('Actions').selectOption('2'); await expect(form.getByRole('button', { name: 'Heal', exact: true })).toBeInViewport({ ratio: 1 }); await page.screenshot({ path: `test-results/shots/pf2-heal-${width}.png` });
  await form.getByRole('button', { name: 'Heal', exact: true }).click(); await expect.poll(() => page.evaluate(() => { const c = window.__pd.charOps.find('a'); return [c.hp.cur >= 14, window.__pd.powersOf('b')[0].left, window.__pdTable.view().game.enc.acts['c:b'].used]; })).toEqual([true, 3, 2]); await expect(strip).toContainText('1 action');
});
