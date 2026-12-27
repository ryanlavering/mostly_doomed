// PD-421: the DM sets a condition from the fight list. PD-420: grapples and conditions that come with a hit, and the traits that add to an attack (Pack Tactics, Martial Advantage, Pounce, Charge).
import { tickCast } from '../src/table/castrun.js';
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { monsterInfo } from '../src/hooks.js';
import { edges, edgeText, stanceWords, condsIn, helpless, slowed, savesDue } from '../src/table/stance.js';
import { nowState } from '../src/table/now.js';
import { rulesetOfTable } from '../src/rulesets/table.js';
import { fromRider, runOf, gripWhy } from '../src/table/conds.js';
import { rollEscape } from '../src/table/exam.js';
import { pickAttack } from '../src/table/attack.js';
import { legalActions, likeliest } from '../src/table/palette.js';
import { playTurn, tickBots, baseName, oaAttack, meOf } from '../src/table/botrun.js';
import { plan } from '../src/table/bots.js';
import { openTable, openSheet, justMe } from './helpers/table.mjs';

const mon = n => P.monsters.find(m => m.name === n);
let n = 0; const red = (g, k, d = {}, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
/** Monsters at the given x (first in the order) and Vex at 1,1 (60 HP). */
function table(foes, { bot = false, species = '' } = {}) {
  let g = red({ ...game.init(), dm: 'dm' }, 'g/map', { enc: encode(makeMap(16, 6)), label: 'T' });
  g = red(g, 'g/card', { card: { cid: 'a', name: 'Vex', species, hp: { cur: 60, max: 60 }, speed: 30, ac: 10 } }, 'p1'); g = red(g, 'g/place', { key: 'c:a', x: 1, y: 1 });
  for (const [key, x, y = 1] of foes) g = red(g, 'g/place', { key, x, y });
  g = red(red(g, 'g/enc'), 'g/init', { rolls: [...foes.map(([key], i) => ({ key, total: 20 - i })), { key: 'c:a', total: 1 }] });
  const pd = { bag: { characters: [], init: { rows: foes.map(([k]) => ({ name: k.slice(2), ac: 12, hp: { cur: 40, max: 40 } })) } }, save() {}, attacksOf: () => [], monsterInfo: x => monsterInfo(mon(baseName(x))) };
  const T = { g, pd, said: [], t: { view: () => ({ me: 'dm', host: 'dm', game: T.g }), submit: (k, d) => { T.g = red(T.g, k, d); return true; }, emit() {} } };
  T.hit = (key = foes[0][0], die = 0.7, attack = 'm0') => { T.said.length = 0; playTurn(T.t, T.g, key, pd, { rng: () => die, say: x => T.said.push(x), steps: [{ t: 'attack', target: 'c:a', attack }] }); return T.said.join(' '); }; return T;
}

test('@quick what the words of an attack do is read from the stat block', () => {
  const at = (m, a) => mon(m).attacks.find(x => x.name === a), read = (m, a) => fromRider(at(m, a).rider, !!at(m, a).save);
  expect(read('Constrictor Snake', 'Constrict')).toEqual({ grapple: { dc: 14, also: ['restrained'], one: true } }); expect(read('Giant Crab', 'Claw').grapple).toEqual({ dc: 11, also: [], one: false });
  expect(read('Ghoul', 'Claws')).toEqual({ cond: 'paralyzed', again: true }); expect(read('Erinyes', 'Longbow')).toEqual({ cond: 'poisoned' }); expect(read('Wolf', 'Bite')).toEqual({}); expect(read('Giant Spider', 'Bite')).toEqual({});
  expect(mon('Wolf').tactics).toEqual({ pack: true }); expect(mon('Lion').tactics.charge).toMatchObject({ name: 'Pounce', ft: 20, with: 'claw', dc: 13, prone: true }); expect(P.monsters.filter(m => m.tactics)).toHaveLength(39);
});
test('@quick MD-125: elves and the undead shrug off a ghoul\'s claws, half-elves do not; a werewolf\'s bite is for humanoids, a mouther\'s for the small', () => {
  const at = (m, a) => mon(m).attacks.find(x => x.name === a).rider, five = rulesetOfTable(null).conditions.spared, man = species => ({ kind: 'humanoid', species, size: 'Medium' });
  expect(['High Elf', 'Elf', 'Drow', 'Half-Elf', 'Human', 'Dwarf', undefined].map(s => five(at('Ghoul', 'Claws'), man(s)))).toEqual([true, true, true, false, false, false, false]);
  expect(five(at('Ghoul', 'Claws'), { kind: 'undead', size: 'Medium' })).toBe(true); expect(five(at('Ghast', 'Claws'), man('Elf'))).toBe(false); expect(five(at('Horned Devil', 'Tail'), { kind: 'construct', size: 'Large' })).toBe(true);
  expect(['humanoid', 'beast', ''].map(kind => five(mon('Werewolf').attacks.find(a => a.save).rider, { kind }))).toEqual([false, true, false]);
  expect(['Small', 'Medium', 'Large', ''].map(size => five(at('Gibbering Mouther', 'Bites'), { kind: 'beast', size }))).toEqual([false, false, true, false]); expect(five(at('Wolf', 'Bite'), man('Elf'))).toBe(false);
  // at the table: an elf is asked for no save, and the log says why
  const T = table([['m:Ghoul 1', 2]], { species: 'Wood Elf' }), i = monsterInfo(mon('Ghoul')).attacks.filter(a => a.damage).findIndex(a => a.name === 'Claws'); T.hit(undefined, 0.7, 'm' + i); expect(T.g.tpl || []).toEqual([]); expect(T.said.join(' ')).toContain('immune to the rest');
  const H = table([['m:Ghoul 1', 2]], { species: 'Human' }); H.hit(undefined, 0.7, 'm' + i); expect(H.g.tpl).toHaveLength(1); expect(H.said.join(' ')).not.toContain('immune');
});
test('@quick the DM sets a condition and takes it off; players cannot; it ends with the fight', () => {
  let { g } = table([['m:Orc 1', 2]]); expect(red(g, 'g/cond', { key: 'c:a', name: 'blinded', on: true }, 'p1')).toBe(g); expect(red(g, 'g/cond', { key: 'c:a', name: 'sleepy', on: true })).toBe(g);
  const b = red(g, 'g/cond', { key: 'c:a', name: 'blinded', on: true }); expect(b.elog.at(-1)).toBe('Vex is blinded.'); expect(edgeText(edges(b, 'm:Orc 1', 'c:a'))).toBe('advantage: Vex is blinded'); expect(stanceWords(b, 'c:a')).toEqual(['blinded']);
  let on = red(red(b, 'g/endturn'), 'g/endturn'); expect(condsIn(on, 'c:a')).toEqual(['blinded']); const off = red(b, 'g/cond', { key: 'c:a', name: 'blinded', on: false }); expect(off.elog.at(-1)).toBe('Vex is no longer blinded.'); expect(condsIn(off, 'c:a')).toEqual([]);
  const m = red(g, 'g/cond', { key: 'm:Orc 1', name: 'stunned', on: true }); expect(helpless(m, 'm:Orc 1')).toBe('stunned');
  const p = red(g, 'g/cond', { key: 'c:a', name: 'prone', on: true }); expect(stanceWords(p, 'c:a')).toEqual(['prone']); expect(stanceWords(red(p, 'g/cond', { key: 'c:a', name: 'prone', on: false }), 'c:a')).toEqual([]);
  expect(condsIn(red(b, 'g/enc', { stop: true }), 'c:a')).toEqual([]);
});
test('@quick a snake that hits holds: no speed, Break free against its DC, and the hold ends when the snake falls or is gone', () => {
  const T = table([['m:Constrictor Snake 1', 2]]); const i = monsterInfo(mon('Constrictor Snake')).attacks.filter(a => a.damage).findIndex(a => a.name === 'Constrict'); T.hit(undefined, 0.7, 'm' + i);
  expect(T.g.elog.join(' ')).toContain('Vex is grappled and restrained.'); expect(slowed(T.g, 'c:a')).toBe(1000); let g = red(T.g, 'g/endturn');
  const act = legalActions(g, 'c:a', T.pd).find(a => a.id === 'escape'); expect(act).toMatchObject({ ok: true, label: 'Break free' });
  const no = red(g, 'g/stance', { key: 'c:a', act: 'escape', total: 13 }, 'p1'); expect(no.elog.at(-1)).toBe('Vex tries to break free and is still held (13).'); expect(condsIn(no, 'c:a')).toContain('restrained'); expect(no.enc.acts['c:a'].action).toBe(true);
  const yes = red(g, 'g/stance', { key: 'c:a', act: 'escape', total: 14 }, 'p1'); expect(yes.elog.at(-1)).toBe('Vex breaks free (14).'); expect(condsIn(yes, 'c:a')).toEqual([]);
  expect(condsIn(red(g, 'g/move', { key: 'm:Constrictor Snake 1', forced: true, path: [{ x: 9, y: 1 }] }), 'c:a')).toEqual([]); expect(condsIn(red(g, 'g/cond', { key: 'm:Constrictor Snake 1', name: 'stunned', on: true }), 'c:a')).toEqual([]);
  const ch = { id: 'a', system: '5e', level: 1, stats: { str: { base: 8 }, dex: { base: 18 } } }; expect(rollEscape({ characters: [ch] }, 'c:a', () => 0).total).toBe(5);
});
test('@quick breaking free names the skill and the die and is offered up front; a hold that ends with its holder says so (PD-423)', () => {
  const T = table([['m:Constrictor Snake 1', 2], ['m:Wolf 1', 9]]), i = monsterInfo(mon('Constrictor Snake')).attacks.filter(a => a.damage).findIndex(a => a.name === 'Constrict'); T.hit(undefined, 0.7, 'm' + i);
  const fell = red(T.g, 'g/down', { key: 'm:Constrictor Snake 1' }); expect(fell.elog.join(' ')).toContain('Vex is no longer grappled and restrained.'); expect(condsIn(fell, 'c:a')).toEqual([]);
  let g = red(red(T.g, 'g/endturn'), 'g/endturn'); expect(likeliest(legalActions(g, 'c:a', T.pd)).map(a => a.id)).toContain('escape');
  g = red(g, 'g/stance', { key: 'c:a', act: 'escape', total: 11, d20: 8, skill: 'athletics' }, 'p1'); expect(g.elog.at(-1)).toBe('Vex tries to break free and is still held (Athletics: 8 + 3 = 11).');
});
test('@quick the attack preview counts Pack Tactics, and says when advantage and disadvantage cancel (PD-423)', () => {
  const T = table([['m:Wolf 1', 2], ['m:Wolf 2', 1, 2]]); expect(pickAttack(T.g, 'm:Wolf 1', T.pd).edge).toBe('advantage: Pack Tactics');
  T.g = red(T.g, 'g/cond', { key: 'm:Wolf 1', name: 'frightened', on: true }); expect(pickAttack(T.g, 'm:Wolf 1', T.pd).edge).toBe('advantage (Pack Tactics) and disadvantage (Wolf 1 is frightened) cancel');
});
test('@quick a ghoul paralyzes on a failed save; the save comes back at the end of each turn until it is made', () => {
  const T = table([['m:Ghoul 1', 2]]), i = monsterInfo(mon('Ghoul')).attacks.filter(a => a.damage).findIndex(a => a.name === 'Claws'); T.hit(undefined, 0.7, 'm' + i); const card = T.g.tpl[0]; expect(card).toMatchObject({ on: 'c:a', cond: 'paralyzed', again: true, save: 'con', dc: 10 });
  const save = (id, ok) => { T.g = red(T.g, 'g/tplsave', { id, key: 'c:a', ok }); }; save(card.id, true); expect(condsIn(T.g, 'c:a')).toEqual([]); save(card.id, false); expect(T.g.elog.at(-1)).toBe('Vex is paralyzed.'); expect(helpless(T.g, 'c:a')).toBe('paralyzed');
  T.g = red(T.g, 'g/endturn'); expect(savesDue(T.g)).toEqual([]); T.g = red(T.g, 'g/endturn'); expect(savesDue(T.g)).toHaveLength(1);
  const st = {}; tickBots(T.t, T.g, T.pd, st, { autoMonsters: false }); tickBots(T.t, T.g, T.pd, st, { autoMonsters: false }); const open = T.g.tpl.filter(x => x.ends); expect(open).toHaveLength(1); expect(open[0]).toMatchObject({ on: 'c:a', cond: 'paralyzed', spell: 'Claws' }); expect(savesDue(T.g)).toEqual([]);
  save(open[0].id, false); expect(condsIn(T.g, 'c:a')).toEqual(['paralyzed']); save(open[0].id, true); expect(T.g.elog.at(-1)).toBe('Vex is no longer paralyzed.'); expect(condsIn(T.g, 'c:a')).toEqual([]);
  T.g = red(T.g, 'g/cond', { key: 'c:a', name: 'paralyzed', on: true }); T.g = red(T.g, 'g/tpl', { shape: 'sphere', x: 1, y: 1, size: 5, spell: 'Fireball', save: 'dex', dc: 12 }); expect(T.g.tpl.at(-1).saves['c:a']).toBe(false);   // the paralyzed fail Dexterity saves
});
test('@quick wolves have advantage together, a hobgoblin beside a friend hits harder, alone neither does', () => {
  expect(table([['m:Wolf 1', 2], ['m:Wolf 2', 1, 2]]).hit()).toContain('advantage: Pack Tactics'); expect(table([['m:Wolf 1', 2], ['m:Wolf 2', 9]]).hit()).not.toContain('Pack Tactics');
  const T = table([['m:Wolf 1', 2], ['m:Wolf 2', 1, 2]]); T.g = red(T.g, 'g/cond', { key: 'm:Wolf 2', name: 'stunned', on: true }); expect(T.hit()).not.toContain('Pack Tactics');
  expect(table([['m:Hobgoblin 1', 2], ['m:Hobgoblin 2', 1, 2]]).hit()).toContain('(Martial Advantage)'); expect(table([['m:Hobgoblin 1', 2]]).hit()).not.toContain('Martial');
});
test('@quick a charge needs its straight run toward the target; then the save is on the table', () => {
  const go = (m, path, atk) => { const key = `m:${m} 1`, T = table([[key, 7]]), i = monsterInfo(mon(m)).attacks.filter(a => a.damage).findIndex(a => a.name.toLowerCase().includes(atk)); T.g = red(T.g, 'g/move', { key, from: { x: 7, y: 1 }, path }); T.line = T.hit(key, 0.7, 'm' + i); return T; };
  const straight = [6, 5, 4, 3, 2].map(x => ({ x, y: 1 })), bent = [{ x: 6, y: 1 }, { x: 5, y: 2 }, { x: 4, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }];
  const T = go('Panther', straight, 'claw'); expect(T.line).toContain('Pounce on Vex'); expect(T.g.tpl[0]).toMatchObject({ spell: 'Pounce', save: 'str', dc: 12, prone: true }); expect(go('Panther', bent, 'claw').g.tpl).toHaveLength(0); expect(go('Panther', straight, 'bite').g.tpl).toHaveLength(0);
  expect(go('Boar', straight, 'tusk').line).toMatch(/plus \d+ slashing \(Charge\)/); expect(runOf({ x: 0, y: 0 }, [{ x: 1, y: 0 }, { x: 2, y: 0 }], { dx: 1, dy: 0, ft: 10 }).ft).toBe(20);
});
test('the DM picks a condition in the fight list, sees it on the row, and ends it there', async ({ app, page }) => {
  await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  const g = table([['m:Orc 1', 6]]).g, enc = encode(makeMap(16, 6));
  await page.evaluate(({ enc }) => { const t = window.__pdTable; localStorage.setItem('md.table.automon', '0'); t.submit('g/map', { enc, label: 'T' }); t.submit('g/seat', { bot: false, card: { cid: 'a', name: 'Vex', species, hp: { cur: 60, max: 60 }, speed: 30, ac: 10 } }); t.submit('g/place', { key: 'c:a', x: 1, y: 1 }); t.submit('g/place', { key: 'm:Orc 1', x: 6, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Orc 1', total: 20 }, { key: 'c:a', total: 5 }] }); }, { enc });
  expect(g.enc.phase).toBe('combat'); const pick = page.locator('[data-cond-for="c:a"]'), row = page.locator('.prow', { has: pick });
  await openSheet(page, 'turns'); await pick.selectOption('poisoned'); await expect(row.locator('[data-stance]')).toHaveText('poisoned'); await expect(pick.locator('option[value=poisoned]')).toHaveText('✓ Poisoned (end)'); await pick.selectOption('poisoned'); await expect(row.locator('[data-stance]')).toHaveCount(0);
});

test('@quick a paralyzed character has no actions, reactions or movement whoever plays it; it can only end its turn, and the DM can still move it (P19-1)', () => {
  const T = table([['m:Orc 1', 2]]); let g = red(red(T.g, 'g/cond', { key: 'c:a', name: 'paralyzed', on: true }), 'g/endturn'); const step = { key: 'c:a', from: { x: 1, y: 1 }, path: [{ x: 1, y: 2 }] };
  for (const who of ['p1', 'dm']) for (const [k, d] of [['g/move', step], ['g/eact', { key: 'c:a', act: 'action' }], ['g/act', { key: 'c:a', act: 'dash' }], ['g/stance', { key: 'c:a', act: 'dodge' }], ['g/cast', { key: 'c:a', name: 'Bless', time: 'action', level: 1 }], ['g/hit', { key: 'c:a', target: 'm:Orc 1', n: 5 }]]) expect(red(g, k, d, who), `${who} ${k}`).toBe(g);
  const now = nowState(g, 'p1', { palette: [{ id: 'attack', label: 'Attack', ok: false, why: 'x' }] }); expect(now.text).toBe('Vex is paralyzed: no actions and no movement this turn'); expect(now.actions.map(a => a.id)).toEqual(['end-turn']);
  expect(red(g, 'g/move', { ...step, forced: true }).pos['c:a'].y).toBe(2); expect(red(g, 'g/endturn', {}, 'p1').enc.turn).toBe(0);
  const free = red(g, 'g/cond', { key: 'c:a', name: 'paralyzed', on: false }); expect(red(free, 'g/move', step, 'p1').pos['c:a'].y).toBe(2);
});
test('@quick a bot\'s save against a hit is rolled by the device that plays it, once, before its turn; a person\'s is left to them (P19-2)', async () => {
  for (const bot of [true, false]) {
    const T = table([['m:Ghoul 1', 2]]), i = monsterInfo(mon('Ghoul')).attacks.filter(a => a.damage).findIndex(a => a.name === 'Claws'); T.g = { ...T.g, cards: { p1: { ...T.g.cards.p1, bot, seat: true } } }; T.hit(undefined, 0.7, 'm' + i);
    expect(T.said.join(' ')).toContain('or be paralyzed'); T.g = red(T.g, 'g/endturn'); const asked = [], sent = []; T.pd.rollSave = (id, ab, o) => { asked.push([id, ab, o.dc]); return { ok: true, pass: false }; }; const go = T.t.submit; T.t.submit = (k, d) => { sent.push(k); return go(k, d); };
    const st = {}, told = []; for (let n = 0; n < 3; n++) { tickBots(T.t, T.g, T.pd, st, { autoMonsters: false, delay: 0, say: x => told.push(x) }); tickCast(T.t, T.g, 'dm', true, T.pd); await new Promise(r => setTimeout(r, 10)); }
    expect(asked).toEqual(bot ? [['a', 'con', 10]] : []); expect(sent.filter(k => k === 'g/move' || k === 'g/act' || k === 'g/eact')).toEqual([]); expect(condsIn(T.g, 'c:a')).toEqual(bot ? ['paralyzed'] : []);
    expect(told).toEqual(bot ? ['Vex is paralyzed and can do nothing this turn.'] : []);
  }
});
test('@quick a snake that holds somebody cannot constrict anybody else: by hand, on autopilot, or as an opportunity attack; it bites instead (P26-1)', () => {
  const key = 'm:Constrictor Snake 1', T = table([[key, 2]]), list = monsterInfo(mon('Constrictor Snake')).attacks.filter(a => a.damage), con = 'm' + list.findIndex(a => a.name === 'Constrict'), bite = 'm' + list.findIndex(a => a.name === 'Bite');
  T.g = red(T.g, 'g/card', { card: { cid: 'b', name: 'Thessaly', hp: { cur: 30, max: 30 }, speed: 30, ac: 10 } }, 'p2'); T.g = red(T.g, 'g/place', { key: 'c:b', x: 3, y: 2 }); T.hit(key, 0.7, con); expect(condsIn(T.g, 'c:a')).toContain('grappled');
  expect(gripWhy(T.g, key, 'c:b', { label: 'Constrict', rider: list.find(a => a.name === 'Constrict').rider })).toBe('it already holds Vex'); let g = red(red(T.g, 'g/endturn'), 'g/endturn'); while (g.enc.order[g.enc.turn] !== key) g = red(g, 'g/endturn'); T.g = g;
  expect(pickAttack(g, key, T.pd, { attack: con, target: 'c:b' }).why).toBe('No Constrict on that foe: it already holds Vex.'); expect(pickAttack(g, key, T.pd, { attack: con, target: 'c:a' }).why).toBeUndefined(); expect(pickAttack(g, key, T.pd, { target: 'c:b' }).attack.key).toBe(bite);
  const said = []; playTurn(T.t, g, key, T.pd, { rng: () => .7, say: x => said.push(x), steps: [{ t: 'attack', target: 'c:b', attack: con }] }); expect(said).toEqual(['Constrictor Snake 1 cannot attack Thessaly with that: it already holds Vex.']); expect((T.g.enc.acts[key] || {}).action).toBeFalsy();
  expect(oaAttack(g, key, T.pd, 'c:b').key).toBe(bite); expect(oaAttack(g, key, T.pd, 'c:a').ranged).toBe(false);
  const far = { ...g, pos: { ...g.pos, 'c:b': { ...g.pos['c:b'], x: 1, y: 2 } } }; for (const s of plan(far, meOf(far, key, T.pd), {})) if (s.t === 'attack' && s.target === 'c:b') expect(s.attack).toBe(bite);
  const crab = { label: 'Claw', rider: 'The target is grappled (escape DC 11). The crab has two claws, each of which can grapple only one target.' }; expect(gripWhy(g, key, 'c:b', crab)).toBe('');
});
