// MD-28: class features at the table: Bardic Inspiration and Lay on Hands on an ally, Second Wind, Rage, Action Surge; by hand and by bots.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { powersOf } from '../src/rulesets/5e/powers.js';
import { powerWhy, powerTargets, boost, boostSave, soakOf, tickPowers, cleanBoons } from '../src/table/powers.js';
import { legalActions } from '../src/table/palette.js';
import { stanceWords } from '../src/table/stance.js';
import { plan } from '../src/table/bots.js';
import { playTurn, doPower } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls, level = 1, o = {}) => ({ id, name: id.toUpperCase(), system: '5e', class: cls, level, stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 16 }, hp: { cur: 20, max: 20 }, items: [], ...o });
/** A fight with these characters in a row from x = 1, and orcs; the first is up. */
function fight(chars, orcs = [8]) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: c.level, hp: c.hp, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); orcs.forEach((x, i) => { g = red(g, 'g/place', { key: `m:Orc ${i + 1}`, x, y: 1 }); });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...orcs.map((_, i) => ({ key: `m:Orc ${i + 1}`, total: 5 - i }))] });
}
/** A table and a host over these characters; attacks roll `d`, damage is 5. */
function table(chars, orcs, d = 10) {
  let g = fight(chars, orcs); const said = [], ops = [], find = id => chars.find(c => c.id === id);
  const rows = (orcs || [8]).map((_, i) => ({ name: `Orc ${i + 1}`, hp: { cur: 50, max: 50 }, ac: 13 }));
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, dd) => { const o = g; g = red(g, k, dd); ops.push([k, dd]); return g !== o; } };
  const pd = { bag: { characters: chars, init: { rows } }, save() {}, monsterInfo: () => ({ speed: 30, attacks: [] }), attacksOf: () => [{ key: 'atk:x', label: 'Mace', reach: 5, damageKey: 'dmg:x', bonus: 0 }], rollAttack: (c, k) => ({ ok: true, total: k.startsWith('dmg') ? 5 : d }),
    powersOf: id => powersOf(find(id)), usePower: (id, p, k) => { const c = find(id); c.pools = { ...(c.pools || {}), [p]: ((c.pools || {})[p] || 0) + k }; if (p === 'rage') c.active = { rage: true }; return { ok: true }; }, endPower: (id, p) => { delete find(id).active[p]; }, healChar: (id, k) => { const c = find(id); c.hp = { ...c.hp, cur: Math.min(c.hp.max, c.hp.cur + k) }; return true; } };
  return { t, pd, said, ops, rows, find, get g() { return g; }, set g(v) { g = v; }, say: x => said.push(x) };
}

test('@quick what each class has, by level, with what is left', () => {
  const of = (c, l, o) => powersOf(hero('a', c, l, o)).map(p => [p.id, p.kind, p.time, p.left]);
  expect(of('Bard', 1)).toEqual([['inspiration', 'die', 'bonus', 3]]); expect(powersOf(hero('a', 'Bard', 5))[0].die).toBe(8); expect(powersOf(hero('a', 'Bard', 15))[0].die).toBe(12);
  expect(of('Paladin', 2, { pools: { layonhands: 4 } })).toEqual([['layonhands', 'touch', 'action', 6]]); expect(of('Fighter', 1)).toEqual([['secondwind', 'heal', 'bonus', 1]]); expect(of('Fighter', 2).map(x => x[0])).toEqual(['secondwind', 'actionsurge']);
  expect(of('Barbarian', 1)).toEqual([['rage', 'rage', 'bonus', 2]]); expect(of('Wizard', 5)).toEqual([]);
});

test('@quick Bardic Inspiration: a bonus action, an ally in reach without a die; it is held in public and gone in the next fight', () => {
  const bard = hero('b', 'Bard'), al = hero('f', 'Fighter'), p = powersOf(bard)[0], give = { key: 'c:b', kind: 'die', name: p.name, on: 'c:f', die: 6 }; let g = fight([bard, al]);
  expect(powerTargets(g, 'c:b', p).map(x => x.k)).toEqual(['c:f']);
  for (const bad of [{ on: 'c:b' }, { on: 'm:Orc 1' }, { die: 20 }, { name: '' }, { key: 'c:f', on: 'c:b' }]) expect(red(g, 'g/power', { ...give, ...bad }), JSON.stringify(bad)).toBe(g);
  expect(red(g, 'g/power', give, 'stranger')).toBe(g);
  g = red(g, 'g/power', give); expect(g.boons).toEqual({ 'c:f': { die: { n: 6, by: 'c:b' } } }); expect(g.enc.acts['c:b']).toMatchObject({ bonus: true, action: false }); expect(g.events.at(-1)).toMatchObject({ k: 'power', a: 'c:b', t: 'c:f', w: 'inspires' }); expect(stanceWords(g, 'c:f')).toContain('inspired (d6)');
  expect(powerWhy(g, 'c:b', p)).toMatch(/bonus action is used/); expect(red(g, 'g/power', give)).toBe(g);
  expect(cleanBoons(JSON.parse(JSON.stringify(g.boons)))).toEqual(g.boons); expect(cleanBoons({ x: 1, 'c:f': { die: { n: 99 } } })).toEqual({});
  expect(red(g, 'g/leave', {}).boons).toEqual({});
});

test('@quick the die is rolled only where it can turn a miss or a failed save round, once', () => {
  const T = table([hero('b', 'Bard'), hero('f', 'Fighter')], [3], 10); T.t.submit('g/power', { key: 'c:b', kind: 'die', name: 'Bardic Inspiration', on: 'c:f', die: 6 });
  expect(boost(T.t, 'c:f', 7, () => 0.9)).toBe(0); expect(boost(T.t, 'c:f', 0, () => 0.9)).toBe(0); expect(T.g.boons['c:f'].die.n).toBe(6);
  T.t.submit('g/endturn', {}); playTurn(T.t, T.g, 'c:f', T.pd, { rng: () => 0.6, say: T.say, steps: [{ t: 'attack', target: 'm:Orc 1', attack: 'atk:x' }] });   // 10 against 13: the d6 brings 4
  expect(T.said.join()).toMatch(/hits Orc 1/); expect(T.rows[0].hp.cur).toBe(45); expect(T.g.boons).toEqual({}); expect(T.g.elog.join()).toContain('adds the inspiration die: +4');
  T.g = { ...T.g, boons: { 'c:f': { die: { n: 8, by: 'c:b' } } } }; expect(boostSave(T.t, 'c:f', { ok: true, pass: false, total: 9 }, 12, )).toMatchObject({ ok: true }); expect(T.g.boons).toEqual({}); expect(boostSave(T.t, 'c:f', { ok: true, pass: false, total: 9 }, 12)).toEqual({ ok: true, pass: false, total: 9 });
});

test('@quick Lay on Hands pays with the pool and gets a fallen friend up; Second Wind heals; both also between fights', () => {
  const T = table([hero('p', 'Paladin', 2), hero('f', 'Fighter', 2, { hp: { cur: 5, max: 20 } })]), lay = () => powersOf(T.find('p'))[0];
  expect(doPower(T.t, T.g, 'c:p', lay(), { on: 'c:f', n: 7, pd: T.pd, isDM: true, say: T.say })).toBe(''); expect(T.find('f').hp.cur).toBe(12); expect(lay().left).toBe(3); expect(T.g.enc.acts['c:p'].action).toBe(true); expect(T.said.join()).toBe('P lays hands on F for 7.');
  expect(doPower(T.t, T.g, 'c:p', lay(), { on: 'c:f', n: 1, pd: T.pd, isDM: true, say: T.say })).toMatch(/action is used/); expect(lay().left).toBe(3);
  T.t.submit('g/endturn', {}); expect(doPower(T.t, T.g, 'c:f', powersOf(T.find('f'))[0], { pd: T.pd, isDM: true, rng: () => 0, say: T.say })).toBe(''); expect(T.find('f').hp.cur).toBe(15); expect(powersOf(T.find('f'))[0].left).toBe(0);   // 1 + level 2
  T.g = red(T.g, 'g/enc', { stop: true }); T.g = { ...T.g, enc: { ...(T.g.enc || {}), phase: 'free', acts: {}, order: [], queue: [], down: {} } }; expect(powerWhy(T.g, 'c:p', lay())).toBe(''); expect(powerWhy(T.g, 'c:p', { kind: 'rage', time: 'bonus', left: 1 })).toBe('Only in a fight.');
  expect(doPower(T.t, T.g, 'c:p', lay(), { on: 'c:f', n: 9, pd: T.pd, isDM: true, say: T.say })).toBe(''); expect(T.find('f').hp.cur).toBe(18);   // no more than what is left
});

test('@quick a rage halves weapon damage wherever the sheet is, and ends with the fight or a fall, on the sheet too', () => {
  const T = table([hero('r', 'Barbarian')]); expect(doPower(T.t, T.g, 'c:r', powersOf(T.find('r'))[0], { pd: T.pd, isDM: true })).toBe('');
  expect(soakOf(T.g, 'c:r')).toEqual({ cid: 'r', rage: true }); expect(powerWhy(T.g, 'c:r', powersOf(T.find('r'))[0])).toBe('You are raging.'); expect(stanceWords(T.g, 'c:r')).toContain('raging');
  tickPowers(T.t, T.g, 'dm', true, T.pd); expect(T.g.boons['c:r'].rage).toBe(true);
  T.g = { ...T.g, enc: { ...T.g.enc, phase: 'free' } }; tickPowers(T.t, T.g, 'dm', true, T.pd); expect(T.g.boons).toEqual({}); expect(T.find('r').active).toEqual({}); expect(T.g.events.at(-1).w).toBe('calms down');
});

test('@quick Action Surge gives the action back once a turn, only after it was used', () => {
  const T = table([hero('f', 'Fighter', 2)]), p = powersOf(T.find('f'))[1], op = { key: 'c:f', kind: 'again', name: p.name };
  expect(powerWhy(T.g, 'c:f', p)).toBe('Use your action first.'); expect(red(T.g, 'g/power', op)).toBe(T.g);
  T.t.submit('g/eact', { key: 'c:f', act: 'action' }); T.t.submit('g/power', op); expect(T.g.enc.acts['c:f']).toMatchObject({ action: false, surged: true }); T.t.submit('g/eact', { key: 'c:f', act: 'action' }); expect(red(T.g, 'g/power', op)).toBe(T.g);
});

test('@quick bots use them: rage near a foe, a die for whoever is in front, hands on the fallen, a second wind when hurt, a surge against several', () => {
  const steps = (chars, orcs, who, o = {}, change = g => g) => { const g = change(fight(chars, orcs)), c = chars.find(x => x.id === who); return plan(g, { key: 'c:' + who, hp: c.hp.cur, maxHp: c.hp.max, speed: 30, role: 'melee', attacks: [{ key: 'x', reach: 5 }], powers: powersOf(c), ...o }).map(s => s.t === 'power' ? s.power + (s.target ? '>' + s.target : '') : s.t); };
  expect(steps([hero('r', 'Barbarian')], [6], 'r')[0]).toBe('rage'); expect(steps([hero('r', 'Barbarian')], [20], 'r')).not.toContain('rage');
  expect(steps([hero('b', 'Bard'), hero('w', 'Wizard'), hero('f', 'Fighter')], [8], 'b', { role: 'support' })[0]).toBe('inspiration>c:f');
  expect(steps([hero('p', 'Paladin'), hero('f', 'Fighter')], [8], 'p', {}, g => ({ ...g, dying: { 'c:f': { st: 'dying', s: 0, f: 0 } }, enc: { ...g.enc, down: { 'c:f': 1 } } }))).toEqual(['layonhands>c:f', 'endturn']);
  expect(steps([hero('f', 'Fighter', 1, { hp: { cur: 9, max: 20 } })], [2], 'f')).toEqual(['secondwind', 'attack', 'endturn']);
  expect(steps([hero('f', 'Fighter', 2)], [2, 3], 'f')).toEqual(['attack', 'actionsurge', 'endturn']); expect(steps([hero('f', 'Fighter', 2)], [2], 'f')).toEqual(['attack', 'endturn']);
  const T = table([hero('f', 'Fighter', 2)], [2, 3], 20); playTurn(T.t, T.g, 'c:f', T.pd, { rng: () => 0.5, say: T.say }); expect(T.said.filter(x => /hits Orc/.test(x)).length).toBe(2); expect(T.find('f').pools).toEqual({ actionsurge: 1 }); expect(T.g.enc.order[T.g.enc.turn]).toBe('m:Orc 1');
});

test('@quick Cunning Action and ki: Dash, Disengage, Hide or Dodge for the bonus action, and the action stays', () => {
  const names = (c, l) => powersOf(hero('a', c, l)).filter(p => p.kind === 'quick').map(p => [p.name, p.acts.join(), p.left]);
  expect(names('Rogue', 1)).toEqual([]); expect(names('Rogue', 2)).toEqual([['Cunning Action', 'dash,disengage,hide', undefined]]); expect(names('Monk', 3)).toEqual([['Step of the Wind', 'dash,disengage', 3], ['Patient Defense', 'dodge', 3]]);
  const T = table([hero('r', 'Rogue', 2)], [2]), by = () => Object.fromEntries(legalActions(T.g, 'c:r', T.pd).map(a => [a.id, a]));
  T.t.submit('g/eact', { key: 'c:r', act: 'action' }); expect(by().disengage.ok).toBe(false); expect(by()['quick:disengage']).toMatchObject({ ok: true, group: 'bonus', quick: { cost: 0 } }); expect(by()['quick:hide'].why).toBe('Orc 1 can see you.');
  T.t.submit('g/act', { key: 'c:r', act: 'disengage', bonus: true }); expect(T.g.use['c:r'].dis).toBe(true); expect(T.g.enc.acts['c:r']).toMatchObject({ action: true, bonus: true }); expect(by()['quick:dash'].why).toMatch(/bonus action is used/); const was = T.g; T.t.submit('g/act', { key: 'c:r', act: 'dash', bonus: true }); expect(T.g).toBe(was);
  const M = table([hero('m', 'Monk', 2)], [2]); M.t.submit('g/stance', { key: 'c:m', act: 'dodge', bonus: true, paid: true }); expect(M.g.enc.acts['c:m']).toMatchObject({ action: false, bonus: true }); expect(M.g.enc.stance['c:m'].dodge).toBe(true); expect(M.g.step).toBeUndefined();   // the ki comes back with the bigger Undo
  const dry = table([hero('m', 'Monk', 2, { pools: { ki: 2 } })], [2]); expect(legalActions(dry.g, 'c:m', dry.pd).find(a => a.id === 'quick:dodge').why).toMatch(/No ki left/);
});

test('@quick bots strike a second time with the bonus action: a monk with the fist, and whoever holds two light weapons', () => {
  const run = (c, o) => { const T = table([c], [2], 20); Object.assign(T.pd, o); playTurn(T.t, T.g, 'c:' + c.id, T.pd, { rng: () => .5, say: T.say }); return T.said.filter(x => /hits Orc/.test(x)); };
  const at = (key, label) => ({ key, label, reach: 5, damageKey: key.replace('atk', 'dmg'), bonus: 5 }), held = (id, light) => ({ id, name: id, key: 'atk:' + id, kind: 'weapon', state: 'held', light, need: 1, reach: 5 });
  expect(run(hero('m', 'Monk'), { attacksOf: () => [at('atk:sword', 'Shortsword attack'), at('atk:unarmed', 'Unarmed strike attack')], handsOf: () => [held('sword', true)] })).toEqual([expect.stringContaining('with Shortsword'), expect.stringMatching(/with Unarmed strike for/)]);
  const two = { attacksOf: () => [at('atk:a', 'Dagger attack'), at('atk:b', 'Dagger attack')] };
  expect(run(hero('r', 'Rogue'), { ...two, handsOf: () => [held('a', true), held('b', true)] })[1]).toContain('(off hand)'); expect(run(hero('r', 'Rogue'), { ...two, handsOf: () => [held('a', true), held('b', false)] }).length).toBe(1);
});

test('on a phone: the features stand in More, a die goes to the ally chosen, the sheet pays, and Undo gives it back', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const [b, f] = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, mk = (name, cls) => { const id = o.create(name); o.edit(id, { class: cls, level: 1, stats: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 16 }, hp: { max: 20, cur: 20 } }); return id; }, ids = [mk('Lark', 'Bard'), mk('Holt', 'Paladin')];
    t.submit('g/map', { enc, label: 'T' }); for (const id of ids) t.submit('g/seat', { bot: false, card: { cid: id, name: o.find(id).name, cls: o.find(id).class, level: 1, hp: { max: 20, cur: 20 }, speed: 30 } });
    ids.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 1 + i, y: 1 })); t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + ids[0], total: 20 }, { key: 'c:' + ids[1], total: 15 }, { key: 'm:Orc 1', total: 5 }] }); return ids; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), used = id => page.evaluate(i => window.__pd.charOps.find(i).pools || {}, id);
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + b);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: /^Bardic Inspiration/ }).click();
  await expect(pal.getByLabel('Bardic Inspiration on')).toHaveValue('c:' + f); const wide = await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; }); expect(wide).toBeLessThanOrEqual(1);
  expect(await pal.getByRole('button', { name: 'Give the d6' }).evaluate(x => { const s = getComputedStyle(x), h = [x.offsetHeight, s.minHeight]; return h.join(); })).toBe('44,44px'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/power.png' });
  await pal.getByRole('button', { name: 'Give the d6' }).click(); await expect.poll(() => page.evaluate(k => ((window.__pdTable.view().game.boons || {})[k] || {}).die, 'c:' + f)).toEqual({ n: 6, by: 'c:' + b }); expect(await used(b)).toEqual({ inspiration: 1 });
  await page.getByRole('button', { name: /^Undo/ }).first().click(); await expect.poll(() => used(b)).toEqual({}); expect(await page.evaluate(() => window.__pdTable.view().game.boons)).toEqual({});
});
