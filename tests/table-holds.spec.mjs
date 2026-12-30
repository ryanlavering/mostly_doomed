// MD-207: Hold Person, Hideous Laughter, Command, Blindness and Web leave what they say, saves come round again, and Thunderwave pushes.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { spellsOn, tickBoons, turnBoons } from '../src/table/boons.js';
import { cleanBoons } from '../src/table/powers.js';
import { namesOn, gripOf } from '../src/table/conds.js';
import { edges, stanceOf, helpless } from '../src/table/stance.js';
import { heroHinder } from '../src/table/castplan.js';
import { spellTargets, spellWhy, manyAt } from '../src/table/spells.js';
import { shoveTo } from '../src/table/shove.js';
import { tickCast } from '../src/table/castrun.js';
import { playTurn, hurt, tickBots } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls) => ({ id, name: id.toUpperCase(), system: '5e', class: cls, species: 'Human', level: 5, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 }, hp: { cur: 30, max: 30 }, items: [], active: {} });
const S = (name, boon, more = {}) => ({ id: name, name, level: 2, time: 'action', range: 60, conc: true, ends: '', kind: 'boon', boon, many: 1, save: 'wis', dc: 13, slots: [2], ...more });
const HOLD = S('Hold Person', 'hold-person', { only: 'humanoid', more: true }), WAVE = { id: 'w', name: 'Thunderwave', level: 1, time: 'action', range: 0, kind: 'area', shape: 'cube', size: 15, save: 'con', dc: 13, dmg: '2d8', type: 'thunder', half: true, push: 10, slots: [1] };
const BOLT = { key: 'satk:f', label: 'Fire Bolt spell attack', spell: true, ranged: true, range: 120, bonus: 5, dmg: '1d10', type: 'fire' };
/** Heroes from x = 1 and monsters `foes` = [[name, x, hp]] in one row; `w.save` = what every save rolls. */
function world(chars, foes, spells = [], { info = {}, cells = null } = {}) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: cells || Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: 5, hp: { ...c.hp }, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); foes.forEach(([k, x]) => { g = red(g, 'g/place', { key: 'm:' + k, x, y: 1 }); });
  g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...foes.map(([k], i) => ({ key: 'm:' + k, total: 9 - i }))] });
  const ops = [], find = id => chars.find(c => c.id === id), rows = foes.map(([name, , hp]) => ({ name, hp: { cur: hp, max: hp }, ac: 5 })), asked = [];
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) ops.push([k, d]); return g !== o; } };
  const pd = { attacksOf: () => [BOLT], handsOf: () => [], bag: { characters: chars, init: { rows } }, save() {}, charOps: { find, edit: (id, p) => Object.assign(find(id), p), setConcentration: (id, x) => { find(id).active = x ? { ['conc:' + x]: true } : {}; } },
    monsterInfo: k => ({ name: k, speed: 30, kind: 'humanoid', mods: { str: 2, int: 0 }, attacks: [{ name: 'Claw', reach: 5, toHit: 4, damage: '1d6', type: 'slashing' }], ...(info[k] || {}) }), rollSave: (nm, _a, o) => { asked.push([nm, !!o.adv]); return { ok: true, total: w.save, die: w.save, pass: w.save >= o.dc, ignores: (info[nm.replace(/ \d+$/, '')] || {}).ignores }; },
    damageFor: (_t, k) => ({ applied: k, why: '' }), healFor: () => ({ kind: 'slot', left: 4 }), spellsOf: id => id === chars[0].id ? spells : [], castNow: (id, sid) => { const s = spells.find(x => x.id === sid); if (s.conc) find(id).active = { ['conc:' + s.name]: true }; return { ok: true, level: s.level }; } };
  const laid = new Set(), w = { t, pd, ops, rows, find, asked, save: 1, get g() { return g; }, set g(v) { g = v; }, did: k => ops.filter(o => o[0] === k).map(o => o[1]), casts: () => w.did('g/cast').map(c => c.name), tick: () => tickBoons(t, g, 'dm', true, pd, laid, () => {}),
    to: key => { let i = 0; while (g.enc.order[g.enc.turn] !== key && i++ < 20) t.submit('g/endturn', {}); }, turn: (key = 'c:' + chars[0].id, rng = () => .5) => { w.to(key); return playTurn(t, g, key, pd, { rng, isDM: true, say() {} }); },
    lay: (name, boon, on, more = {}) => t.submit('g/tpl', { shape: 'cube', x: g.pos[on].x, y: 1, dir: 0, size: 5, by: 'c:' + chars[0].id, spell: name, save: 'wis', dc: 13, on, boon, auto: true, ...more }), settle: async () => { for (let i = 0; i < 6; i++) { tickCast(t, g, 'dm', true, pd); await new Promise(r => setTimeout(r, 5)); } } };
  return w;
}

test('@quick MD-207: Hold Person paralyzes; the save comes round at the end of each turn of its target, and ends it; so does the caster letting go', async () => {
  const w = world([hero('a1', 'Cleric'), hero('a2', 'Fighter')], [['Orc 1', 8, 40], ['Orc 2', 9, 40]]); w.find('a1').active = { 'conc:Hold Person': true }; w.lay('Hold Person', 'hold-person', 'm:Orc 1'); await w.settle();
  expect(spellsOn(w.g, 'm:Orc 1')['hold-person']).toMatchObject({ by: 'c:a1', dc: 13 }); expect(helpless(w.g, 'm:Orc 1')).toBe('paralyzed'); expect(edges(w.g, 'c:a2', 'm:Orc 1').adv.join()).toMatch(/paralyzed/); w.tick();
  await w.turn('m:Orc 1'); expect(w.g.pos['m:Orc 1'].x).toBe(8); expect(spellsOn(w.g, 'm:Orc 1')['hold-person'].due).toBe(true); expect(cleanBoons(JSON.parse(JSON.stringify(w.g.boons)))).toEqual(w.g.boons);
  const until = spellsOn(w.g, 'm:Orc 1')['hold-person'].until; tickBots(w.t, w.g, w.pd, {}, { delay: 0 }); expect(w.g.tpl).toMatchObject([{ on: 'm:Orc 1', boon: 'hold-person', ends: true, save: 'wis', dc: 13 }]); await w.settle(); expect(spellsOn(w.g, 'm:Orc 1')['hold-person']).toEqual({ by: 'c:a1', dc: 13, until }); w.tick(); expect(w.find('a1').active).toEqual({ 'conc:Hold Person': true });
  w.lay('Hold Person', 'hold-person', 'm:Orc 1', { ends: true }); w.save = 20; await w.settle(); expect(w.g.boons).toEqual({}); expect(w.g.events.map(e => e.w).join()).toContain('shakes off Hold Person'); w.tick(); expect(w.find('a1').active).toEqual({});
  w.save = 1; w.find('a1').active = { 'conc:Hold Person': true }; w.lay('Hold Person', 'hold-person', 'm:Orc 1'); await w.settle(); w.tick(); w.find('a1').active = {}; w.tick(); expect(w.g.boons).toEqual({});
});

test('@quick MD-207: cast on two, one save does not end the concentration; a target that falls frees it', async () => {
  const w = world([hero('b1', 'Cleric'), hero('b2', 'Fighter')], [['Orc 1', 8, 40], ['Orc 2', 9, 40]]); w.find('b1').active = { 'conc:Hold Person': true }; w.lay('Hold Person', 'hold-person', 'm:Orc 1'); w.lay('Hold Person', 'hold-person', 'm:Orc 2');
  const [x, y] = w.g.tpl; w.t.submit('g/tplsave', { id: x.id, key: 'm:Orc 1', ok: true }); w.t.submit('g/tplsave', { id: y.id, key: 'm:Orc 2', ok: false }); await w.settle(); expect(w.g.tpl).toEqual([]); expect(Object.keys(w.g.boons)).toEqual(['m:Orc 2']); expect(w.find('b1').active).toEqual({ 'conc:Hold Person': true });
  w.tick(); w.t.submit('g/down', { key: 'm:Orc 2' }); const said = w.g.events.length; w.tick(); expect(w.g.boons).toEqual({}); expect(w.find('b1').active).toEqual({}); expect(w.g.events.length).toBe(said);
});

test('@quick MD-207: Hideous Laughter: on the ground without actions, and every wound gives a save with advantage', async () => {
  const w = world([hero('l1', 'Bard')], [['Orc 1', 8, 40]]); w.lay('Hideous Laughter', 'laughter', 'm:Orc 1'); await w.settle(); expect(namesOn(w.g, 'm:Orc 1')).toEqual(['incapacitated']); expect(stanceOf(w.g, 'm:Orc 1').prone).toBe(true); w.asked.length = 0;
  hurt(w.g, 'm:Orc 1', 5, w.pd, w.t, true); await w.settle(); expect(w.asked).toEqual([['Orc 1', true]]); expect(helpless(w.g, 'm:Orc 1')).toBe('incapacitated'); w.save = 15; hurt(w.g, 'm:Orc 1', 5, w.pd, w.t, true); await w.settle(); expect(w.g.boons).toEqual({}); expect(stanceOf(w.g, 'm:Orc 1').prone).toBe(true);
  w.save = 1; w.lay('Hideous Laughter', 'laughter', 'm:Orc 1'); await w.settle(); hurt(w.g, 'm:Orc 1', 30, w.pd, w.t, true); expect(w.g.tpl).toEqual([]);   // it fell: no save
});

test('@quick MD-207: Command: it can act until its next turn, grovels through that one, and is free again', async () => {
  const w = world([hero('c1', 'Cleric')], [['Orc 1', 8, 40], ['Orc 2', 12, 40]]); w.lay('Command', 'command', 'm:Orc 1'); await w.settle(); expect(helpless(w.g, 'm:Orc 1')).toBe(''); expect(stanceOf(w.g, 'm:Orc 1').prone).toBeFalsy();
  w.to('m:Orc 1'); expect(stanceOf(w.g, 'm:Orc 1').prone).toBe(true); expect(helpless(w.g, 'm:Orc 1')).toBe('incapacitated'); expect(w.g.events.map(e => e.w).join()).toContain('obeys, and grovels'); await w.turn('m:Orc 1'); expect(w.g.pos['m:Orc 1'].x).toBe(8); expect(w.g.boons).toEqual({}); expect(helpless(w.g, 'm:Orc 1')).toBe('');
});

test('@quick MD-207: Web holds like vines, Blindness needs no concentration; what a monster ignores is not laid', async () => {
  const w = world([hero('v1', 'Wizard')], [['Orc 1', 8, 40], ['Ooze 1', 9, 40]], [], { info: { Ooze: { ignores: ['blinded', 'restrained'] } } }); w.t.submit('g/tpl', { shape: 'cube', x: 7, y: 1, dir: 0, size: 20, by: 'c:v1', spell: 'Web', boon: 'web', save: 'dex', dc: 13, auto: true }); await w.settle();
  expect(Object.keys(w.g.boons)).toEqual(['m:Orc 1']); expect(gripOf(w.g, 'm:Orc 1')).toMatchObject({ dc: 13, spell: 'web', str: true }); await w.turn('m:Orc 1', () => .9); expect(w.g.boons).toEqual({});
  w.lay('Blindness/Deafness', 'blindness', 'm:Orc 1', { save: 'con' }); w.lay('Blindness/Deafness', 'blindness', 'm:Ooze 1', { save: 'con' }); await w.settle(); w.tick(); expect(Object.keys(w.g.boons)).toEqual(['m:Orc 1']); expect(namesOn(w.g, 'm:Orc 1')).toEqual(['blinded']);
});

test('@quick MD-207: whom they work on, and one more for each slot level above', () => {
  const w = world([hero('t1', 'Cleric')], [['Orc 1', 5, 40], ['Wolf 1', 6, 40]], [], { info: { Wolf: { kind: 'beast', mods: { int: -4 } } } }), who = s => spellTargets(w.g, 'c:t1', s, w.pd).map(x => x.k);
  expect(who(HOLD)).toEqual(['m:Orc 1']); expect(who(S('Command', 'command', { not: ['undead', 'beast'] }))).toEqual(['m:Orc 1']); expect(who(S('Hideous Laughter', 'laughter', { wits: -3 }))).toEqual(['m:Orc 1']); expect(who(S('Hold Monster', 'hold-monster', { not: ['undead'] }))).toEqual(['m:Orc 1', 'm:Wolf 1']);
  expect([2, 3, 4].map(at => manyAt(HOLD, at))).toEqual([1, 2, 3]); w.t.submit('g/unplace', { key: 'm:Orc 1' }); expect(spellWhy(w.g, 'c:t1', HOLD, w.pd)).toBe('It works only on a humanoid.'); expect(spellWhy(w.g, 'c:t1', S('Command', 'command', { not: ['beast'] }), w.pd)).toBe('It does nothing to those within reach.');
});

test('@quick MD-207: a bot holds a tough humanoid, not a weak one, a beast, or one that is held already', async () => {
  const w = world([hero('p1', 'Wizard'), hero('p2', 'Fighter'), hero('p3', 'Fighter')], [['Orc 1', 10, 60]], [HOLD]); await w.turn(); expect(w.casts()).toEqual(['Hold Person']); expect(w.did('g/tpl')[0]).toMatchObject({ on: 'm:Orc 1', boon: 'hold-person', save: 'wis', dc: 13 }); await w.settle(); expect(helpless(w.g, 'm:Orc 1')).toBe('paralyzed');
  const none = async (foe, info, pre) => { const o = world([hero('q1', 'Wizard'), hero('q2', 'Fighter'), hero('q3', 'Fighter')], [foe], [HOLD], { info }); if (pre) { o.lay('Hold Person', 'hold-person', 'm:' + foe[0]); await o.settle(); } await o.turn(); expect(o.casts()).toEqual([]); };
  await none(['Goblin 1', 10, 7], {}); await none(['Bear 1', 10, 60], { Bear: { kind: 'beast' } }); await none(['Orc 1', 10, 60], {}, true); expect(heroHinder([HOLD, { ...HOLD, ends: 'Bless' }, S('Bane', 'bane')]).map(s => s.name)).toEqual(['Hold Person']);
});

test('@quick MD-207: Thunderwave pushes whoever fails 10 ft away, as far as there is room', async () => {
  const w = world([hero('w1', 'Druid')], [['Orc 1', 2, 40], ['Orc 2', 3, 40]]), cast = () => w.t.submit('g/tpl', { shape: 'cube', x: 2, y: 1, dir: 0, size: 15, by: 'c:w1', spell: 'Thunderwave', save: 'con', dc: 13, dmg: '2d8', type: 'thunder', half: true, push: 10, n: 8, auto: true });
  expect(shoveTo(w.g, 'c:w1', 'm:Orc 1', 10)).toMatchObject({ x: 2, ft: 0 }); expect(shoveTo(w.g, 'c:w1', 'm:Orc 2', 10)).toEqual({ x: 5, y: 1, ft: 10 });   // the first has the second at its back
  w.t.submit('g/unplace', { key: 'm:Orc 1' }); cast(); await w.settle(); expect(w.g.pos['m:Orc 2']).toMatchObject({ x: 5, y: 1 }); expect(w.g.events.map(e => e.w).join()).toContain('is pushed 10 ft away'); expect(w.g.oa).toEqual([]); expect(w.rows[1].hp.cur).toBe(32);
  w.t.submit('g/move', { key: 'm:Orc 2', path: [{ x: 3, y: 1 }], forced: true }); w.save = 20; cast(); await w.settle(); expect(w.g.pos['m:Orc 2'].x).toBe(3);   // saved: half, and it stands
  const cells = Array.from({ length: 144 }, (_, i) => i % 24 === 4 ? 's' : 'o'), wall = world([hero('w2', 'Druid')], [['Orc 1', 2, 40]], [], { cells }); expect(shoveTo(wall.g, 'c:w2', 'm:Orc 1', 10)).toMatchObject({ x: 3, ft: 5 });
  expect(turnBoons(w.g, 'c:w1')).toBe(w.g);
});

test('@quick MD-207: a bot casts Thunderwave with its push', async () => {
  const w = world([hero('y1', 'Wizard')], [['Orc 1', 2, 40], ['Orc 2', 3, 40]], [WAVE]); await w.turn(); expect(w.casts()).toEqual(['Thunderwave']); expect(w.did('g/tpl')[0]).toMatchObject({ push: 10 });
});

test('MD-207: on the real sheets the spells are ready and say whom they reach', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const r = await page.evaluate(() => {
    const pd = window.__pd, out = {}; for (const [cls, names] of [['Cleric', ['Hold Person', 'Command', 'Blindness/Deafness']], ['Wizard', ['Web', 'Hideous Laughter', 'Thunderwave', 'Hold Monster']]]) {
      const id = pd.charOps.create(cls); pd.charOps.edit(id, { class: cls, level: 9, stats: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => [a, { base: 16 }])), spells: names.map((name, i) => ({ id: 'x' + i, name, mode: 'always' })) });
      for (const s of pd.spellsOf(id)) out[s.name] = [s.kind, s.boon || '', s.save, s.conc, s.only || (s.not || []).join() || s.wits || '', s.push || 0, s.range]; }
    return out; });
  expect(r).toEqual({ 'Hold Person': ['boon', 'hold-person', 'wis', true, 'humanoid', 0, 60], Command: ['boon', 'command', 'wis', false, 'undead,beast,ooze,plant,construct', 0, 60], 'Blindness/Deafness': ['boon', 'blindness', 'con', false, '', 0, 30],
    Web: ['area', 'web', 'dex', true, '', 0, 60], 'Hideous Laughter': ['boon', 'laughter', 'wis', true, -3, 0, 30], Thunderwave: ['area', '', 'con', false, '', 10, 0], 'Hold Monster': ['boon', 'hold-monster', 'wis', true, 'undead', 0, 90] });
});

test('MD-207 on a phone: a person casts Hold Person from the palette, and the foe is paralyzed', async ({ page, app }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 }); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const c = await page.evaluate(() => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Wren'); o.edit(id, { class: 'Cleric', level: 5, stats: { str: 10, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp: { max: 30, cur: 30 }, spells: [{ id: 's1', name: 'Hold Person', mode: 'class', prepared: true }] });
    window.__pd.bag.init = { ...(window.__pd.bag.init || {}), rows: [{ id: 'r1', name: 'Bandit 1', hp: { max: 11, cur: 11 }, ac: 12 }, { id: 'r2', name: 'Wolf 1', hp: { max: 11, cur: 11 }, ac: 13 }] };
    t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls: 'Cleric', level: 5, hp: { max: 30, cur: 30 }, speed: 30 } });
    t.submit('g/place', { key: 'c:' + id, x: 0, y: 6 }); t.submit('g/place', { key: 'm:Bandit 1', x: 5, y: 4 }); t.submit('g/place', { key: 'm:Wolf 1', x: 4, y: 6 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Bandit 1', total: 5 }, { key: 'm:Wolf 1', total: 4 }] }); return id; });
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]');
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: /^Hold Person/ }).click(); await expect(pal).toContainText('paralyzes a humanoid'); await expect(pal).not.toContainText('undefined');
  const who = pal.getByLabel('Cast on'); expect(await who.locator('option').allTextContents()).toEqual([expect.stringContaining('Bandit 1')]);   // not the wolf
  await pal.getByLabel('Spell slot').selectOption('3'); await expect(pal).toContainText('On up to 2'); await pal.getByLabel('Spell slot').selectOption('2');
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/md207-form.png` });
  await page.evaluate(() => { Math.random = () => .01; }); await pal.getByRole('button', { name: /^Cast/ }).click();
  await expect.poll(() => page.evaluate(() => ((window.__pdTable.view().game.boons || {})['m:Bandit 1'] || {}).spells || {}), { timeout: 15000 }).toHaveProperty('hold-person', expect.objectContaining({ by: 'c:' + c })); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/md207-on.png` });
});
