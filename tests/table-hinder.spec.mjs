// MD-206: Entangle, Faerie Fire and Sleep: what they leave on whoever they catch, how it ends, and that bots cast them.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap, on } from './helpers/table.mjs';
import { spellsOn, drowsy, wakesOn, tickBoons } from '../src/table/boons.js';
import { cleanBoons } from '../src/table/powers.js';
import { namesOn, gripOf } from '../src/table/conds.js';
import { edges, stanceOf } from '../src/table/stance.js';
import { heroHinder, heroHarm } from '../src/table/castplan.js';
import { tickCast } from '../src/table/castrun.js';
import { playTurn, hurt } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls, species = 'Human') => ({ id, name: id.toUpperCase(), system: '5e', class: cls, species, level: 5, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 }, hp: { cur: 20, max: 20 }, items: [], active: {} });
const S = (name, boon, more = {}) => ({ id: name, name, level: 1, time: 'action', range: 90, conc: true, ends: '', kind: 'area', boon, shape: 'cube', size: 20, slots: [1], ...more });
const VINES = S('Entangle', 'entangle', { save: 'str', dc: 13 }), GLOW = S('Faerie Fire', 'faerie-fire', { save: 'dex', dc: 13, range: 60 }), SLEEP = S('Sleep', 'sleep', { conc: false, shape: 'sphere', dmg: '5d8', type: 'sleep', per: { n: 2, sides: 8, plus: 0 } });
const BOLT = { key: 'satk:f', label: 'Fire Bolt spell attack', spell: true, ranged: true, range: 120, bonus: 5, dmg: '1d10', type: 'fire' };
/** A line of heroes from x = 1 and monsters `foes` = [[name, x, hp]]. */
function world(chars, foes, spells = [], { slots = 4, save = 1, info = {} } = {}) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: 5, hp: { ...c.hp }, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); foes.forEach(([k, x]) => { g = red(g, 'g/place', { key: 'm:' + k, x, y: 1 }); });
  g = red(g, 'g/enc', {}); g = red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...foes.map(([k], i) => ({ key: 'm:' + k, total: 9 - i }))] });
  const ops = [], said = [], find = id => chars.find(c => c.id === id), rows = foes.map(([name, , hp]) => ({ name, hp: { cur: hp, max: hp }, ac: 5 }));
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); if (g !== o) ops.push([k, d]); return g !== o; } };
  const pd = { attacksOf: () => [BOLT], handsOf: () => [], bag: { characters: chars, init: { rows } }, save() {}, charOps: { find, edit: (id, p) => Object.assign(find(id), p), setConcentration: (id, x) => { find(id).active = x ? { ['conc:' + x]: true } : {}; } },
    monsterInfo: k => ({ name: k, speed: 30, kind: 'humanoid', mods: { str: 2 }, attacks: [{ name: 'Claw', reach: 5, toHit: 4, damage: '1d6', type: 'slashing' }], ...(info[k] || {}) }), rollSave: (_n, _a, o) => ({ ok: true, total: save, die: save, pass: save >= o.dc }),
    healFor: () => ({ kind: 'slot', left: slots }), spellsOf: id => id === chars[0].id ? spells : [], castNow: (id, sid) => { const s = spells.find(x => x.id === sid); slots--; if (s.conc) find(id).active = { ['conc:' + s.name]: true }; return { ok: true, level: s.level }; } };
  const w = { t, pd, ops, said, rows, find, get g() { return g; }, set g(v) { g = v; }, did: k => ops.filter(o => o[0] === k).map(o => o[1]), casts: () => w.did('g/cast').map(c => c.name),
    turn: (key = 'c:' + chars[0].id, rng = () => .5) => { let i = 0; while (g.enc.order[g.enc.turn] !== key && i++ < 20) g = { ...g, enc: { ...g.enc, turn: (g.enc.turn + 1) % g.enc.order.length, acts: {} }, use: {} }; return playTurn(t, g, key, pd, { rng, isDM: true, say: x => said.push(x) }); },
    settle: async () => { for (let i = 0; i < 6; i++) { tickCast(t, g, 'dm', true, pd); await new Promise(r => setTimeout(r, 5)); } } };
  return w;
}
const lay = (w, by, spell, boon, more) => w.t.submit('g/tpl', { shape: 'cube', x: 8, y: 1, dir: 0, size: 20, by, spell, boon, auto: true, ...more });

test('@quick MD-206: a druid casts Entangle on a group; whoever fails is restrained until they tear free or the druid lets go', async () => {
  const w = world([hero('d1', 'Druid'), hero('d2', 'Fighter')], [['Orc 1', 10, 15], ['Orc 2', 11, 15], ['Orc 3', 12, 15]], [VINES]); await w.turn(); expect(w.casts()).toEqual(['Entangle']); expect(w.did('g/tpl')[0]).toMatchObject({ boon: 'entangle', save: 'str', dc: 13 });
  await w.settle(); expect(w.g.tpl).toEqual([]); for (const k of ['m:Orc 1', 'm:Orc 2', 'm:Orc 3']) { expect(spellsOn(w.g, k).entangle).toMatchObject({ by: 'c:d1', dc: 13 }); expect(namesOn(w.g, k)).toEqual(['restrained']); }
  expect(w.g.events.map(e => e.w).join()).toContain('is caught in the vines'); expect(edges(w.g, 'c:d2', 'm:Orc 1').adv.join()).toMatch(/restrained/); expect(edges(w.g, 'm:Orc 1', 'c:d2').dis.join()).toMatch(/restrained/);
  expect(cleanBoons(JSON.parse(JSON.stringify(w.g.boons)))).toEqual(w.g.boons); expect(gripOf(w.g, 'm:Orc 1')).toMatchObject({ dc: 13, str: true });
  await w.turn('m:Orc 1', () => .1); expect(spellsOn(w.g, 'm:Orc 1').entangle).toBeTruthy(); expect(w.g.pos['m:Orc 1'].x).toBe(10); await w.turn('m:Orc 1', () => .9); expect(spellsOn(w.g, 'm:Orc 1')).toEqual({});   // 3 + 2, then 19 + 2, against 13
  const laid = new Set(), tick = () => tickBoons(w.t, w.g, 'dm', true, w.pd, laid, () => {}); tick(); expect(spellsOn(w.g, 'm:Orc 2').entangle).toBeTruthy(); w.find('d1').active = {}; tick(); expect(w.g.boons).toEqual({});
});

test('@quick MD-206: nobody caught: the concentration is free again; one weak foe, a friend in the way or a spell that is up already is no reason to cast', async () => {
  const w = world([hero('e1', 'Druid'), hero('e6', 'Fighter'), hero('e7', 'Fighter')], [['Orc 1', 10, 15], ['Orc 2', 11, 15]], [VINES], { save: 20 }); await w.turn(); expect(w.find('e1').active).toEqual({ 'conc:Entangle': true }); await w.settle(); expect(w.g.boons || {}).toEqual({}); expect(w.find('e1').active).toEqual({});
  const one = world([hero('e2', 'Druid')], [['Orc 1', 10, 15]], [VINES]); await one.turn(); expect(one.casts()).toEqual([]);
  const mix = world([hero('e3', 'Druid'), hero('e4', 'Fighter')], [['Orc 1', 3, 15], ['Orc 2', 4, 15]], [VINES]); mix.g = { ...mix.g, pos: { ...mix.g.pos, 'c:e4': { ...mix.g.pos['c:e4'], x: 5 } } }; await mix.turn(); for (const x of mix.did('g/tpl')) expect(x.boon).toBeUndefined();
  const busy = world([hero('e5', 'Druid')], [['Orc 1', 10, 15], ['Orc 2', 11, 15]], [{ ...VINES, ends: 'Entangle' }]); await busy.turn(); expect(busy.casts()).toEqual([]);
});

test('@quick MD-206: Faerie Fire gives every attack advantage, on an invisible one too', () => {
  const w = world([hero('f1', 'Bard'), hero('f2', 'Fighter')], [['Orc 1', 8, 15], ['Orc 2', 20, 15]]); lay(w, 'c:f1', 'Faerie Fire', 'faerie-fire', { save: 'dex', dc: 13 }); const x = w.g.tpl[0]; expect(x.hits).toEqual(['m:Orc 1']);
  w.t.submit('g/tplsave', { id: x.id, key: 'm:Orc 1', ok: false }); w.t.submit('g/cond', { key: 'm:Orc 1', name: 'invisible', on: true }); const e = edges(w.g, 'c:f2', 'm:Orc 1'); expect(e.adv.join()).toContain('Faerie Fire'); expect(e.dis.join()).not.toContain('invisible');
  expect(edges(w.g, 'c:f2', 'm:Orc 2').adv.join()).not.toContain('Faerie'); expect(namesOn(w.g, 'm:Orc 1')).toEqual(['invisible']);
});

test('@quick MD-206: Sleep takes the weakest first for as many hit points as the dice say, and not the undead or an elf', async () => {
  expect(drowsy([{ k: 'a', hp: 9 }, { k: 'b', hp: 4 }, { k: 'c', hp: 7 }], 12)).toEqual(['b', 'c']); expect(drowsy([{ k: 'a', hp: 9 }], 8)).toEqual([]);
  const w = world([hero('s1', 'Wizard'), hero('s2', 'Fighter')], [['Goblin 1', 9, 7], ['Goblin 2', 10, 5], ['Zombie 1', 11, 3], ['Orc 1', 11, 15]], [], { info: { Zombie: { kind: 'undead' } } });
  lay(w, 'c:s1', 'Sleep', 'sleep', { dmg: '5d8', type: 'sleep', n: 20 }); expect(w.g.events.at(-1)).toMatchObject({ n: 20, w: 'Sleep' }); expect(w.g.elog.join()).toContain('20 hit points of sleep'); await w.settle(); expect(w.g.tpl).toEqual([]);
  expect(Object.keys(w.g.boons).sort()).toEqual(['m:Goblin 1', 'm:Goblin 2']); expect(namesOn(w.g, 'm:Goblin 1')).toEqual(['unconscious']); expect(stanceOf(w.g, 'm:Goblin 1').prone).toBe(true); expect(w.rows.map(r => r.hp.cur)).toEqual([7, 5, 3, 15]);
  expect(red(w.g, 'g/boon', { by: 'c:s1', name: 'sleep', on: ['m:Orc 1'] }, 'player')).toBe(w.g);   // only the DM's device lays it
  const elf = world([hero('s3', 'Wizard'), hero('s4', 'Fighter', 'High Elf'), hero('s5', 'Fighter')], [['Orc 1', 20, 15]]); elf.t.submit('g/tpl', { shape: 'sphere', x: 2, y: 1, dir: 0, size: 20, by: 'c:s3', spell: 'Sleep', boon: 'sleep', dmg: '5d8', type: 'sleep', n: 40, auto: true }); await elf.settle();
  expect(Object.keys(elf.g.boons).sort()).toEqual(['c:s3', 'c:s5']);
});

test('@quick MD-206: a sleeper loses its turn, wakes from a blow or a shake, and bots leave it alone while another foe is up', async () => {
  const w = world([hero('w1', 'Wizard')], [['Goblin 1', 7, 7], ['Orc 1', 12, 15], ['Orc 2', 6, 15]]); const nap = k => w.t.submit('g/boon', { by: 'c:w1', name: 'sleep', on: [k] }); nap('m:Goblin 1');
  await w.turn('m:Goblin 1'); expect(w.said.join()).toContain('unconscious'); expect(w.g.pos['m:Goblin 1'].x).toBe(7);
  await w.turn(); expect(w.did('g/strike').at(-1).target).toBe('m:Orc 2');   // not the sleeper
  expect(wakesOn(w.g, 'm:Goblin 1')).toEqual(['sleep']); hurt(w.g, 'm:Goblin 1', 1, w.pd, w.t, true); expect(wakesOn(w.g, 'm:Goblin 1')).toEqual([]); expect(stanceOf(w.g, 'm:Goblin 1').prone).toBe(true);
  nap('m:Goblin 1'); w.g = { ...w.g, enc: { ...w.g.enc, turn: w.g.enc.order.indexOf('m:Orc 2'), acts: {} }, use: {} }; const a = w.g; expect(red(a, 'g/stance', { key: 'm:Orc 2', act: 'shake', on: 'm:Orc 1' })).toBe(a);
  w.t.submit('g/stance', { key: 'm:Orc 2', act: 'shake', on: 'm:Goblin 1' }); expect(wakesOn(w.g, 'm:Goblin 1')).toEqual([]); expect(w.g.enc.acts['m:Orc 2'].action).toBe(true); expect(w.g.events.at(-1).w).toBe('shakes awake');
});

test('@quick MD-206: a wizard puts goblins to sleep, and not a big one the dice will not reach', async () => {
  const w = world([hero('z1', 'Wizard')], [['Goblin 1', 10, 7], ['Goblin 2', 11, 7], ['Goblin 3', 12, 7]], [SLEEP]); await w.turn(); expect(w.casts()).toEqual(['Sleep']); expect(w.did('g/tpl')[0]).toMatchObject({ boon: 'sleep', dmg: '5d8' });
  const big = world([hero('z2', 'Wizard')], [['Ogre 1', 10, 59]], [SLEEP]); await big.turn(); expect(big.casts()).toEqual([]);
  expect(heroHinder([VINES, GLOW, SLEEP, { ...GLOW, ends: 'Bless' }, { ...SLEEP, slots: [2] }, { ...SLEEP, slots: [] }]).map(s => [s.boon, s.at, s.dmg])).toEqual([['entangle', 1, undefined], ['faerie-fire', 1, undefined], ['sleep', 1, '5d8'], ['sleep', 2, '7d8']]); expect(heroHarm([SLEEP], [])).toEqual([]);
});

test('MD-206: on the real sheets a new wizard, druid and bard have one ready', async ({ page, app }) => {
  await app.open({ query: 'tablenet=loopback' }); const r = await page.evaluate(async () => {
    const pd = window.__pd, { heroHinder } = await import(new URL('src/table/castplan.js', document.baseURI).href), { startSpells } = await import(new URL('src/startkit.js', document.baseURI).href), out = {};
    for (const cls of ['Wizard', 'Druid', 'Bard']) { const id = pd.charOps.create(cls); pd.charOps.edit(id, { class: cls, level: 1, stats: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => [a, { base: 16 }])) }); pd.charOps.edit(id, { spells: startSpells(pd.bag.characters.find(c => c.id === id)) });
      out[cls] = heroHinder(pd.spellsOf(id)).map(s => [s.boon, s.shape, s.size, s.range, s.save || '', s.dc || 0, s.dmg || '', s.conc]); }
    return out; });
  expect(r).toEqual({ Wizard: [['sleep', 'sphere', 20, 90, '', 0, '5d8', false]], Druid: [['entangle', 'cube', 20, 90, 'str', 13, '', true]], Bard: [['faerie-fire', 'cube', 20, 60, 'dex', 13, '', true]] });
});

for (const [spell, cls, boon] of [['Sleep', 'Wizard', 'sleep'], ['Entangle', 'Druid', 'entangle']]) test(`MD-206 on a phone: a person aims ${spell} on the map from the palette`, async ({ page, app }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  const c = await page.evaluate(([spell, cls]) => { const o = window.__pd.charOps, t = window.__pdTable, id = o.create('Wren'); o.edit(id, { class: cls, level: 1, stats: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 10 }, hp: { max: 8, cur: 8 }, spells: [{ id: 's1', name: spell, mode: cls === 'Wizard' ? 'book' : 'class', prepared: true }] });
    window.__pd.bag.init = { ...(window.__pd.bag.init || {}), rows: [{ id: 'r1', name: 'Goblin 1', hp: { max: 4, cur: 4 }, ac: 15 }] };
    t.submit('g/seat', { bot: false, card: { cid: id, name: 'Wren', cls, level: 1, hp: { max: 8, cur: 8 }, speed: 30 } });
    t.submit('g/place', { key: 'c:' + id, x: 0, y: 6 }); t.submit('g/place', { key: 'm:Goblin 1', x: 7, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + id, total: 20 }, { key: 'm:Goblin 1', total: 5 }] }); return id; }, [spell, cls]);
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), form = page.locator('#tabledrawer [data-spellform]');
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: new RegExp('^' + spell) }).click();
  await expect(pal).toContainText(spell === 'Sleep' ? 'weakest first' : 'restrains whoever fails'); await expect(pal).not.toContainText('undefined'); await pal.getByRole('button', { name: 'Aim it on the map' }).click();
  await expect(form).toContainText(spell === 'Sleep' ? 'no save, 5d8 sleep' : 'STR save'); const cv = page.locator('#tabledrawer canvas[data-map]'); await cv.click(await on(cv, { x: 6 * 40, y: 2 * 40 })); await expect(form).toContainText('Hits Goblin 1');
  expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/md206-${cls}.png` });
  if (spell === 'Entangle') await page.evaluate(() => { Math.random = () => .01; }); await form.getByRole('button', { name: 'Cast' }).click();
  await expect.poll(() => page.evaluate(() => ((window.__pdTable.view().game.boons || {})['m:Goblin 1'] || {}).spells || {}), { timeout: 15000 }).toHaveProperty(boon, expect.objectContaining({ by: 'c:' + c }));
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/md206-${cls}-on.png` });
});
