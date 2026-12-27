// MD-131 (step 5 of docs/design/second-edition.md): what a fight of the second edition has besides Strides and Strikes: falling deeper after a critical hit and when wounded, standing up, Step, a raised shield, Reactive Strike for those who have it.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, openSheet } from './helpers/table.mjs';
import { game, reactorsFor, warnedOf } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { legalActions } from '../src/table/palette.js';
import { acOfKey, playTurn, tickBots } from '../src/table/botrun.js';
import { pickAttack } from '../src/table/attack.js';
import { savedAs } from '../src/table/burst.js';
import { stanceOf, stanceWords, woundsOf, tollOn, valsOf } from '../src/table/stance.js';
import { overWords, partyOver } from '../src/table/over.js';
import { TABLE_RULES } from '../src/rulesets/index.js';
import { BESTIARY } from '../src/rulesets/pf2/bestiary.js';

const T = TABLE_RULES.pf2, ctx = { host: 'dm', isActive: () => true };
/** Ada (a fighter) and Bo (a cleric) at (2,2) and (2,4), a foe at (3,2); it is Ada's turn. */
function fight(foe = 'Zombie Brute 1', rules = 'pf2', order = ['c:a', 'c:b']) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 0, meta: { roomId: 'x' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}, a = 'dm') { const was = t.g; t.g = game.reduce(was, { k, d: structuredClone(d), a, s: ++t.n }, ctx); return t.g !== was; } };
  t.submit('g/rules', { id: rules }); t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' });
  for (const [cid, name, cls] of [['a', 'Ada', 'Fighter'], ['b', 'Bo', 'Cleric']]) t.submit('g/seat', { card: { cid, name, rules, cls, level: 1, hp: { cur: 20, max: 20 }, ac: 17, speed: 25, conds: [] } });
  t.submit('g/place', { key: 'c:a', x: 2, y: 2 }); t.submit('g/place', { key: 'c:b', x: 2, y: 4 }); t.submit('g/place', { key: 'm:' + foe, x: 3, y: 2 }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...order, 'm:' + foe].map((key, i) => ({ key, total: 20 - i })) }); return t;
}
const pdOf = (hands = []) => ({ attacksOf: () => [], bag: { characters: [], init: { rows: [] } }, monsterInfo: () => null, handsOf: () => hands }), SHIELD = [{ id: 's', kind: 'shield', state: 'held', name: 'Steel shield' }];
const used = (t, k = 'c:a') => ((t.g.enc.acts || {})[k] || {}).used || 0, move = (t, key, ...path) => t.submit('g/move', { key, from: { x: t.g.pos[key].x, y: t.g.pos[key].y }, path: path.map(([x, y]) => ({ x, y })) }), next = t => t.submit('g/endturn', {});

test('@quick MD-131: a critical hit brings to dying 2; whoever stops dying is wounded and falls deeper the next time', () => {
  const t = fight(); t.submit('g/down', { key: 'c:b', crit: true }); expect(t.g.dying['c:b']).toMatchObject({ f: 2, st: 'dying' });
  t.submit('g/revive', { key: 'c:b' }); expect([woundsOf(t.g, 'c:b'), stanceOf(t.g, 'c:b').prone]).toEqual([1, true]); expect(stanceWords(t.g, 'c:b')).toContain('wounded 1');
  t.submit('g/down', { key: 'c:b' }); expect(t.g.dying['c:b'].f).toBe(2); t.submit('g/stabilize', { key: 'c:b' }); expect(woundsOf(t.g, 'c:b')).toBe(2);
  t.submit('g/revive', { key: 'c:b' }); expect(woundsOf(t.g, 'c:b'), 'stable already: not wounded twice for one fall').toBe(2);
  t.submit('g/down', { key: 'c:b', crit: true }); expect(t.g.dying['c:b']).toMatchObject({ f: 4, st: 'dead' });
  const five = fight('Zombie 1', '5e'); five.submit('g/down', { key: 'c:b', crit: true }); expect(five.g.dying['c:b']).toEqual({ s: 0, f: 0, st: 'dying', due: false }); five.submit('g/revive', { key: 'c:b' }); expect(five.g.enc.stance['c:b']).toEqual({ prone: true });
});
test('@quick MD-131: standing up is an action, and a walk gets up first', () => {
  const t = fight(), lay = () => t.submit('g/cond', { key: 'c:a', name: 'prone', on: true }); lay();
  expect(legalActions(t.g, 'c:a', pdOf()).find(a => a.id === 'stand')).toMatchObject({ group: 'action', ok: true });
  t.submit('g/stance', { key: 'c:a', act: 'stand' }); expect([used(t), !!stanceOf(t.g, 'c:a').prone, t.g.use['c:a'].ft]).toEqual([1, false, 0]);
  lay(); expect(move(t, 'c:a', [1, 2])).toBe(true); expect([used(t), !!stanceOf(t.g, 'c:a').prone, t.g.use['c:a'].ft]).toEqual([3, false, 5]);
  lay(); expect(move(t, 'c:a', [1, 1]), 'no action left to get up with').toBe(false); expect(t.submit('g/stance', { key: 'c:a', act: 'stand' })).toBe(false);
});
test('@quick MD-131: a Step is one square, an action of its own, and nobody strikes at it', () => {
  const t = fight('Orc Veteran 1'); expect(t.submit('g/act', { key: 'c:a', act: 'step' })).toBe(true); expect(t.submit('g/act', { key: 'c:a', act: 'step' }), 'one at a time').toBe(false);
  expect(move(t, 'c:a', [1, 2], [0, 2]), 'only one square').toBe(false); expect(move(t, 'c:a', [1, 2])).toBe(true); expect([used(t), t.g.oa.length, t.g.use['c:a'].ft]).toEqual([1, 0, 0]);
  expect(move(t, 'c:a', [1, 3], [1, 4], [1, 5], [1, 6], [2, 6])).toBe(true); expect([used(t), t.g.use['c:a'].ft]).toEqual([2, 25]);
});
test('@quick MD-131: only some strike at whoever walks out of a square in their reach, and the table does not warn of it', () => {
  const at = foe => { const t = fight(foe); move(t, 'c:a', [2, 1]); return t; };
  const vet = at('Orc Veteran 2'); expect(vet.g.oa.map(o => [o.reactor, o.at])).toEqual([['m:Orc Veteran 2', { x: 2, y: 2 }]]); expect(warnedOf(vet.g, 'c:a').filter(r => r.hostile)).toEqual([]);
  expect(at('Zombie Brute 1').g.oa).toEqual([]); vet.submit('g/react', { id: vet.g.oa[0].id, take: true }); expect(reactorsFor(vet.g, 'c:a').find(r => r.key[0] === 'm').reacted).toBe(true);
  next(vet); next(vet); expect(reactorsFor(vet.g, 'c:a').find(r => r.key[0] === 'm').reacted, 'back with its own turn').toBe(false);
  const mine = (key, x, y) => { const t = fight('Zombie Brute 1'); next(t); next(t); if (key) t.submit('g/place', { key, x, y }); move(t, 'm:Zombie Brute 1', [4, 2]); return t.g.oa.map(o => o.reactor); };
  expect(mine(), 'a fighter does').toEqual(['c:a']); expect(mine('c:b', 3, 3), 'a cleric does not').toEqual(['c:a']);
  const five = fight('Zombie 1', '5e'); move(five, 'c:a', [2, 1]); expect(five.g.oa, '5e: a step inside the reach is free').toEqual([]); expect(warnedOf(five.g, 'c:a').filter(r => r.hostile).length).toBe(1);
  const names = BESTIARY.map(b => b.name); for (const n of ['Ghoul Soldier', 'Hobgoblin Soldier', 'Lizardfolk Defender', 'Orc Commander', 'Orc Veteran', 'Skeletal Champion', 'Werewolf']) { expect(names).toContain(n); expect(T.turn.reacts({ foe: true, name: n + ' 3' }), n).toBe(true); }
});
test('@quick MD-131: a raised shield adds to the AC until the bearer\'s next turn, for an action', () => {
  const t = fight(), pd = pdOf(SHIELD); expect(legalActions(t.g, 'c:a', pdOf()).some(a => a.id === 'raise')).toBe(false); expect(legalActions(t.g, 'c:a', pd).find(a => a.id === 'raise')).toMatchObject({ ok: true, n: 2 });
  expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 9 })).toBe(false); expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(true); expect([used(t), acOfKey(t.g, 'c:a', pd)]).toEqual([1, 19]); expect(stanceWords(t.g, 'c:a')).toContain('shield raised (+2 AC)');
  expect(t.submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(false); next(t); next(t); expect(acOfKey(t.g, 'c:a', pd)).toBe(19); next(t); expect(acOfKey(t.g, 'c:a', pd)).toBe(17);
  expect(fight('Zombie 1', '5e').submit('g/stance', { key: 'c:a', act: 'raise', n: 2 })).toBe(false);
});
test('@quick MD-131: a bot with a shield strikes twice and raises it; without one it strikes three times', async () => {
  const turn = async hands => { const t = fight(), pd = { ...pdOf(hands), save() {}, attacksOf: () => [{ key: 'atk:m', label: 'Mace attack', reach: 5, bonus: 5, damageKey: 'dmg:m', type: 'bludgeoning' }], rollAttack: (id, k) => ({ ok: true, total: k === 'atk:m' ? 1 : 3 }), healFor: () => ({ kind: 'none' }) };
    pd.bag.init.rows = [{ name: 'Zombie Brute 1', ac: 15, hp: { cur: 50, max: 50 } }]; let seen = null; const sub = t.submit; t.submit = (k, d, a) => { if (k === 'g/endturn') seen = { ...t.g.enc.acts['c:a'], raise: stanceOf(t.g, 'c:a').raise || 0 }; return sub(k, d, a); }; await playTurn(t, t.g, 'c:a', pd, { rng: () => .1, say() {} }); return seen; };
  expect(await turn([])).toMatchObject({ used: 3, strikes: 3, raise: 0 }); expect(await turn(SHIELD)).toMatchObject({ used: 3, strikes: 2, raise: 2 });
});

/* ---------- conditions with a value, saves with four degrees ---------- */
const mark = (t, key, name, n, on = true) => t.submit('g/cond', { key, name, on, ...(n ? { n } : {}) }), ZB = 'm:Zombie Brute 1';
test('@quick MD-131: frightened 2 takes 2 off the attack, the AC and the saves, and one less after each own turn', () => {
  const t = fight(), pd = { ...pdOf(), attacksOf: () => [{ key: 'atk:m', label: 'Mace attack', reach: 5, bonus: 5, damageKey: 'dmg:m' }] }; mark(t, 'c:a', 'frightened', 2); expect(stanceWords(t.g, 'c:a')).toContain('frightened 2');
  expect([acOfKey(t.g, 'c:a', pd), tollOn(t.g, 'c:a', 'hit'), tollOn(t.g, 'c:a', 'save', 'con')]).toEqual([15, 2, 2]); expect(pickAttack(t.g, 'c:a', pd)).toMatchObject({ less: -2, lessWhy: '-2: frightened 2' });
  next(t); expect(valsOf(t.g, 'c:a').frightened, 'marked during its turn: that turn\'s end does not count').toBe(2); next(t); next(t); next(t); expect(valsOf(t.g, 'c:a').frightened).toBe(1); next(t); next(t); next(t); expect(valsOf(t.g, 'c:a')).toEqual({}); expect(t.g.elog.join(' ')).toContain('Ada is no longer frightened.');
  mark(t, 'c:a', 'clumsy', 1); mark(t, 'c:a', 'enfeebled', 3); expect(['hit', 'far', 'ac', 'dex', 'con'].map(w => w === 'far' ? tollOn(t.g, 'c:a', 'hit', 'far') : ['dex', 'con'].includes(w) ? tollOn(t.g, 'c:a', 'save', w) : tollOn(t.g, 'c:a', w))).toEqual([3, 1, 1, 1, 0]);
  const five = fight('Zombie 1', '5e'); mark(five, 'c:a', 'frightened', 2); expect([acOfKey(five.g, 'c:a', pd), tollOn(five.g, 'c:a', 'hit'), five.g.enc.stance['c:a'].conds]).toEqual([17, 0, { frightened: {} }]);
});
test('@quick MD-131: slowed and stunned take actions from the turn; stunned is used up by it', () => {
  const t = fight(); mark(t, 'c:b', 'slowed', 1); next(t); expect([used(t, 'c:b'), stanceWords(t.g, 'c:b')]).toEqual([1, ['slowed 1']]); expect(t.g.elog.join(' ')).toContain('Bo loses 1 action.');
  mark(t, ZB, 'stunned', 4); next(t); expect([t.g.enc.acts[ZB].action, valsOf(t.g, ZB).stunned]).toEqual([true, 1]); next(t); next(t); next(t); expect([used(t, ZB), valsOf(t.g, ZB)]).toEqual([1, {}]);
});
test('@quick MD-131: an area save has four degrees: nothing, half, all, twice', () => {
  const e = { half: true }, K = T.check; expect([[true, 2], [true], [false], [false, -1]].map(([ok, deg]) => K.takes(e, 13, ok, deg))).toEqual([0, 6, 13, 26]); expect(K.takes({}, 13, false, -1), 'only a basic save doubles').toBe(13);
  expect([savedAs({ rules: 'pf2' }, { total: 25, die: 12 }, 15), savedAs({ rules: 'pf2' }, { total: 15, die: 20 }, 15), savedAs({ rules: 'pf2' }, { total: 14, die: 20 }, 15), savedAs({ rules: 'pf2' }, { total: 15, die: 1 }, 15), savedAs({ rules: 'pf2' }, { total: 5, die: 4 }, 15)]).toEqual([{ ok: true, n: 25, deg: 2 }, { ok: true, n: 15, deg: 2 }, { ok: true, n: 14 }, { ok: false, n: 15 }, { ok: false, n: 5, deg: -1 }]);
  expect([savedAs({}, { total: 25, die: 20 }, 15), savedAs({}, { total: 14, die: 20 }, 15)]).toEqual([{ ok: true, n: 25 }, { ok: false, n: 14 }]);
  for (const [rules, degs] of [['pf2', { 'c:a': -1 }], ['5e', undefined]]) { const t = fight('Zombie Brute 1', rules); t.submit('g/tpl', { shape: 'cube', x: 2, y: 3, dir: 0, size: 10, save: 'dex', dc: 15, dmg: '2d6', type: 'fire', half: true, spell: 'Fire', auto: true, n: 7 }); const x = t.g.tpl[0]; expect(x.hits).toContain('c:a'); t.submit('g/tplsave', { id: x.id, key: 'c:a', ok: false, n: 3, deg: -1 }); expect(t.g.tpl[0].degs).toEqual(degs); }
});
test('@quick MD-133: left for dead, the dying value goes down and comes back up, and the checks go on to the end', async () => {
  const t = fight(), pd = { ...pdOf(), save() {}, healFor: () => ({ kind: 'none' }) }, state = {}; for (const k of ['c:a', 'c:b']) t.submit('g/down', { key: k, crit: true }); t.submit('g/down', { key: ZB, fled: true }); t.submit('g/stabilize', { key: 'c:b' });
  t.g = { ...t.g, cards: Object.fromEntries(Object.entries(t.g.cards).map(([k, c]) => [k, { ...c, card: { ...c.card, hp: { cur: 0, max: 20 } } }])) }; const words = overWords(t.g, partyOver(t.g)).lines.join(' '); expect(words).toContain('Ada: dying 2'); expect(words).not.toMatch(/death save|good|bad/);
  const dice = [14, 5, 14, 5, 14, 14], seen = []; for (let i = 0; i < 12 && t.g.dying['c:a'].st === 'dying'; i++) { tickBots(t, t.g, pd, state, { delay: 0, say() {}, rng: () => (dice[seen.length] - 1) / 20 + .01 }); await new Promise(r => setTimeout(r, 1)); if (seen.at(-1) !== t.g.dying['c:a'].f) seen.push(t.g.dying['c:a'].f); }
  expect(seen).toEqual([1, 2, 1, 2, 1, 0]); expect(t.g.dying['c:a'].st).toBe('stable'); expect(partyOver(t.g).kind).toBe('out');
});
for (const width of [390, 320]) test(`MD-131: the turn offers Step, the shield and standing up; the DM sets a condition with its value, ${width} px`, async ({ page, app }) => {
  test.setTimeout(60000); page.setDefaultTimeout(8000); await page.setViewportSize({ width, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await page.evaluate(async () => { const { encode, makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, pd = window.__pd; localStorage.setItem('md.table.automon', '0'); t.submit('g/rules', { id: 'pf2' });
    const { newCharacter } = await import('/src/characters.js'), c = { ...newCharacter('Ada', 'pf2'), id: 'a', class: 'Fighter', species: 'Human', hp: { cur: 20, max: 20 }, items: [{ id: 'w', name: 'Longsword', type: 'melee', equipped: true }, { id: 's', name: 'Steel shield', type: 'shield', equipped: true }] }; pd.bag.characters.push(c);
    pd.bag.init = { rows: [{ name: 'Orc Veteran 1', ac: 18, hp: { cur: 200, max: 200 } }] }; t.submit('g/map', { enc: encode(makeMap(12, 8)), label: 'Yard' }); t.submit('g/seat', { bot: false, card: { cid: 'a', name: 'Ada', rules: 'pf2', cls: 'Fighter', level: 1, hp: { cur: 20, max: 20 }, ac: 17, speed: 25, conds: [] } });
    t.submit('g/place', { key: 'c:a', x: 2, y: 2 }); t.submit('g/place', { key: 'm:Orc Veteran 1', x: 3, y: 2 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:a', total: 25 }, { key: 'm:Orc Veteran 1', total: 3 }] }); });
  const strip = page.locator('#tabledrawer'), game = () => page.evaluate(() => { const g = window.__pdTable.view().game; return { u: (g.enc.acts['c:a'] || {}).used || 0, s: (g.enc.stance || {})['c:a'] || {}, use: g.use['c:a'] || {} }; }), flat = async () => expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(strip).toContainText('3 actions'); await strip.getByRole('button', { name: 'More…' }).click(); const more = strip.locator('[data-palette]'); await expect(more).toContainText('Step'); await flat(); await page.screenshot({ path: `test-results/shots/pf2-actions-${width}.png` });
  await more.getByRole('button', { name: /^Raise your shield/ }).click(); await expect.poll(async () => (await game()).s.raise).toBe(2); await expect(strip).toContainText('2 actions');
  await openSheet(page, 'turns'); const pick = page.locator('[data-cond-for="c:a"]'), row = page.locator('.prow', { has: pick }); await pick.selectOption('frightened'); await expect(row.locator('[data-stance]').filter({ hasText: 'frightened 1' })).toHaveCount(1); await pick.selectOption('frightened|2'); await expect(row.locator('[data-stance]').filter({ hasText: 'frightened 2' })).toHaveCount(1); await pick.selectOption('prone'); await flat(); await page.screenshot({ path: `test-results/shots/pf2-conds-${width}.png` });
  await page.evaluate(() => import('/src/table/sheets.js').then(m => m.homeSheets())); await strip.getByRole('button', { name: /^Stand up/ }).first().click(); await expect.poll(async () => { const x = await game(); return [x.u, !!x.s.prone]; }).toEqual([2, false]); await expect(strip.locator('.nowtext')).toContainText('-2: frightened 2');
});
