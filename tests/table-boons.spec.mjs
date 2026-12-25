// MD-50: Bless, Bane and Guidance on the rolls of whoever they are on; a rage that ends early.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe } from './helpers/table.mjs';
import { tickBoons, spellDie, spellsOn, BOONS } from '../src/table/boons.js';
import { cleanBoons } from '../src/table/powers.js';
import { spellTargets, manyAt } from '../src/table/spells.js';
import { stanceWords } from '../src/table/stance.js';
import { rollCheck, rollEscape } from '../src/table/exam.js';
import { rollSaveFor } from '../src/table/castrun.js';
import { plan } from '../src/table/bots.js';
import { playTurn } from '../src/table/botrun.js';
import { game } from '../src/table/pd-game.js';
import { encode } from '../src/map/grid.js';

let n = 0; const red = (g, k, d, a = 'dm') => game.reduce(g, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true });
const hero = (id, cls = 'Fighter') => ({ id, name: id.toUpperCase(), system: '5e', class: cls, level: 1, stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, hp: { cur: 20, max: 20 }, items: [], active: {} });
function fight(chars, orcs = [8]) {
  let g = { ...game.init(), dm: 'dm' }; g = red(g, 'g/map', { enc: encode({ w: 24, h: 6, cells: Array.from({ length: 144 }, () => 'o') }), label: 'T' });
  g = { ...g, cards: Object.fromEntries(chars.map(c => ['s' + c.id, { seat: true, bot: true, card: { cid: c.id, name: c.name, cls: c.class, level: 1, hp: { ...c.hp }, ac: 12, speed: 30, conds: [] } }])) };
  chars.forEach((c, i) => { g = red(g, 'g/place', { key: 'c:' + c.id, x: 1 + i, y: 1 }); }); orcs.forEach((x, i) => { g = red(g, 'g/place', { key: `m:Orc ${i + 1}`, x, y: 1 }); });
  g = red(g, 'g/enc', {}); return red(g, 'g/init', { rolls: [...chars.map((c, i) => ({ key: 'c:' + c.id, total: 30 - i })), ...orcs.map((_, i) => ({ key: `m:Orc ${i + 1}`, total: 5 - i }))] });
}
function table(chars, orcs) {
  let g = fight(chars, orcs); const said = [], laid = new Set(), find = id => chars.find(c => c.id === id);
  const t = { view: () => ({ me: 'dm', host: 'dm', game: g }), emit() {}, submit: (k, d) => { const o = g; g = red(g, k, d); return g !== o; } };
  const charOps = { find, edit: (id, p) => Object.assign(find(id), p), setConcentration: (id, name) => { const c = find(id), a = Object.fromEntries(Object.entries(c.active).filter(([k]) => !k.startsWith('conc:'))); if (name) a['conc:' + name] = true; c.active = a; } };
  const pd = { attacksOf: () => [], bag: { characters: chars, init: { rows: (orcs || [8]).map((_, i) => ({ name: `Orc ${i + 1}`, hp: { cur: 50, max: 50 }, ac: 13 })) } }, charOps, save() {}, monsterInfo: () => ({ speed: 30, attacks: [{ name: 'Claw', reach: 5, toHit: 3, damage: '1d6', type: 'slashing' }] }) };
  return { t, pd, said, laid, find, tick: () => tickBoons(t, g, 'dm', true, pd, laid, () => {}), get g() { return g; }, set g(v) { g = v; } };
}

test('@quick Bless: only friends in the fight, by whoever plays the caster; it is public and survives a snapshot', () => {
  const g = fight([hero('c', 'Cleric'), hero('f')]), op = { key: 'c:c', name: 'bless', on: ['c:c', 'c:f', 'm:Orc 1'] };
  expect(red(g, 'g/boon', op, 'stranger')).toBe(g); expect(red(g, 'g/boon', { ...op, name: 'luck' })).toBe(g); expect(red(g, 'g/boon', { ...op, name: 'bane' })).toBe(g); expect(red(g, 'g/boon', { ...op, on: ['m:Orc 1'] })).toBe(g);
  const b = red(g, 'g/boon', op); expect(b.boons).toEqual({ 'c:c': { spells: { bless: { by: 'c:c', until: 11 } } }, 'c:f': { spells: { bless: { by: 'c:c', until: 11 } } } });
  expect(stanceWords(b, 'c:f')).toContain('blessed'); expect(b.elog.join()).toContain('Bless is on C, F'); expect(b.events.at(-1).w).toBe('puts Bless on C, F'); expect(cleanBoons(JSON.parse(JSON.stringify(b.boons)))).toEqual(b.boons); expect(cleanBoons({ 'c:f': { spells: { wish: {}, bless: 3 } } })).toEqual({});
  const end = red(b, 'g/boon', { name: 'bless', on: ['c:f', 'c:c'], end: true }); expect(end.boons).toEqual({});
  const s = { kind: 'boon', boon: 'bless', many: 3, level: 1, range: 30 }; expect(spellTargets(g, 'c:c', s).map(x => x.k)).toEqual(['c:c', 'c:f']); expect(spellTargets(g, 'c:c', { ...s, save: 'cha', range: 60 }).map(x => x.k)).toEqual(['m:Orc 1']); expect([manyAt(s, 1), manyAt(s, 3), manyAt({ many: 1, level: 0 }, 0)]).toEqual([3, 5, 1]);
});

test('@quick the sheets follow the table: the switch goes on, and off with the concentration, the fight or ten rounds', () => {
  const T = table([hero('c', 'Cleric'), hero('f')]), cast = () => { T.pd.charOps.setConcentration('c', 'Bless'); T.t.submit('g/boon', { key: 'c:c', name: 'bless', on: ['c:c', 'c:f'] }); T.tick(); };
  cast(); expect(T.find('f').active).toEqual({ bless: true }); expect(T.find('c').active).toEqual({ 'conc:Bless': true, bless: true }); T.tick(); expect(spellsOn(T.g, 'c:f').bless).toBeTruthy();
  T.pd.charOps.setConcentration('c', ''); T.tick(); T.tick(); expect(T.g.boons).toEqual({}); expect(T.find('f').active).toEqual({}); expect(T.find('c').active).toEqual({}); expect(T.laid.size).toBe(0);
  cast(); T.g = { ...T.g, enc: { ...T.g.enc, phase: 'free' } }; T.tick(); T.tick(); expect(T.g.boons).toEqual({}); expect(T.find('c').active).toEqual({});   // the caster is free for another spell
  T.g = fight([hero('c', 'Cleric'), hero('f')]); cast(); T.g = { ...T.g, enc: { ...T.g.enc, round: 11 } }; T.tick(); T.tick(); expect(T.find('f').active).toEqual({});
  cast(); T.g = { ...T.g, boons: {} }; T.tick(); expect(T.find('f').active).toEqual({});   // taken back with Undo
});

test('@quick Guidance: a d4 on one check, then it is over and the caster is free', () => {
  const T = table([hero('c', 'Cleric'), hero('f')]); T.g = { ...T.g, enc: { ...T.g.enc, phase: 'free' } }; T.pd.charOps.setConcentration('c', 'Guidance'); expect(red(T.g, 'g/boon', { key: 'c:c', name: 'bless', on: ['c:f'] })).toBe(T.g);
  T.t.submit('g/boon', { key: 'c:c', name: 'guidance', on: ['c:f'] }); T.tick(); expect(T.find('f').active).toEqual({ guidance: true });
  rollEscape({ characters: [{ ...hero('x') }] }, 'c:x', () => 0); const r = rollCheck(T.pd.bag, 'c:f', 'stealth', () => .5); expect(r).toEqual({ total: 14, d20: 11, bonus: 3, guided: 3 }); expect(rollCheck(T.pd.bag, 'c:f', 'stealth', () => .5).total).toBe(11);
  T.tick(); T.tick(); expect(T.g.boons).toEqual({}); expect(T.find('c').active).toEqual({});
});

test('@quick Bane: a failed save lays it, a corrected one takes it back; the monster rolls a d4 less on attacks and saves', async () => {
  const T = table([hero('c', 'Cleric')], [2]); T.t.submit('g/tpl', { shape: 'cube', x: 2, y: 1, dir: 0, size: 5, by: 'c:c', spell: 'Bane', save: 'cha', dc: 12, on: 'm:Orc 1', boon: 'bane', auto: true });
  const x = T.g.tpl[0]; expect(x).toMatchObject({ hits: ['m:Orc 1'], boon: 'bane' }); T.t.submit('g/tplsave', { id: x.id, key: 'm:Orc 1', ok: true }); expect(T.g.boons).toEqual({}); T.t.submit('g/tplsave', { id: x.id, key: 'm:Orc 1', ok: false }); expect(spellsOn(T.g, 'm:Orc 1').bane.by).toBe('c:c'); expect(stanceWords(T.g, 'm:Orc 1')).toContain('under Bane');
  expect(spellDie(T.g, 'm:Orc 1', () => .5)).toBe(-3); expect(spellDie(T.g, 'c:c', () => .5)).toBe(0);
  for (let i = 0; i < 12; i++) { const r = await rollSaveFor(T.g, { rollSave: () => ({ ok: true, total: 12, pass: true }) }, { save: 'wis', dc: 12 }, 'm:Orc 1'); expect(r.pass).toBe(false); expect(r.total).toBeGreaterThan(7); expect(r.total).toBeLessThan(12); }
  T.t.submit('g/endturn', {}); playTurn(T.t, T.g, 'm:Orc 1', T.pd, { rng: () => .5, say: s => T.said.push(s), steps: [{ t: 'attack', target: 'c:c', attack: 'm0' }] }); expect(T.said.join()).toContain('(Bane −3)'); expect(T.said.join()).toMatch(/miss/);   // 11 + 3 - 3 against 12
  expect(Object.keys(BOONS)).toEqual(['bless', 'bane', 'guidance', 'turned', 'sacred-weapon']);
});

test('@quick a bot blesses two or more friends early in a fight, not later and not again', () => {
  const g = fight([hero('c', 'Cleric'), hero('f'), hero('r')]), s = { id: 'b', name: 'Bless', kind: 'boon', boon: 'bless', many: 3, level: 1, range: 30, time: 'action', slots: [1] }, steps = g1 => plan(g1, { key: 'c:c', hp: 20, maxHp: 20, speed: 30, role: 'support', attacks: [{ key: 'x', reach: 5 }], boon: s });
  expect(steps(g).slice(-2)).toEqual([{ t: 'boon', spell: s, on: ['c:r', 'c:f', 'c:c'] }, { t: 'endturn' }]); expect(steps({ ...g, enc: { ...g.enc, round: 3 } }).some(x => x.t === 'boon')).toBe(false); expect(steps(red(g, 'g/boon', { key: 'c:c', name: 'bless', on: ['c:c', 'c:f', 'c:r'] })).some(x => x.t === 'boon')).toBe(false);
  const T = table([hero('c', 'Cleric'), hero('f')]); T.pd.castNow = (id, sp) => { T.pd.charOps.setConcentration(id, 'Bless'); return { ok: sp === 'b', level: 1 }; }; playTurn(T.t, T.g, 'c:c', T.pd, { steps: [{ t: 'boon', spell: s, on: ['c:c', 'c:f'] }] }); expect(T.g.enc.acts['c:c'].action).toBe(true); expect(Object.keys(T.g.boons)).toEqual(['c:c', 'c:f']);
});

test('@quick a rage ends with a turn without an attack or a wound, and only then', () => {
  const start = () => { const T = table([hero('r', 'Barbarian')]); T.t.submit('g/power', { key: 'c:r', kind: 'rage', name: 'Rage' }); return T; }, raging = T => !!(T.g.boons['c:r'] || {}).rage, round = T => { T.t.submit('g/endturn', {}); T.t.submit('g/endturn', {}); };
  let T = start(); T.t.submit('g/endturn', {}); expect(T.g.boons).toEqual({}); expect(T.g.events.some(e => e.w === 'calms down')).toBe(true);
  T = start(); T.t.submit('g/strike', { key: 'c:r', target: 'm:Orc 1' }); expect(T.g.boons['c:r'].hot).toBe(true); round(T); expect(raging(T)).toBe(true);
  T.g = { ...T.g, cards: { sr: { ...T.g.cards.sr, card: { ...T.g.cards.sr.card, hp: { cur: 12, max: 20 } } } } }; round(T); expect(raging(T)).toBe(true); expect(cleanBoons(JSON.parse(JSON.stringify(T.g.boons)))).toEqual(T.g.boons); T.t.submit('g/endturn', {}); expect(raging(T)).toBe(false);
  T = start(); T.t.submit('g/eact', { key: 'c:r', act: 'action', hand: true }); T.t.submit('g/endturn', {}); expect(raging(T)).toBe(true);   // an attack made at the real table
});

test('@quick a bot rages only on a turn in which it attacks', () => {
  const me = { key: 'c:r', hp: 20, maxHp: 20, speed: 30, role: 'melee', attacks: [{ key: 'x', reach: 5 }], powers: [{ id: 'rage', kind: 'rage', time: 'bonus', left: 2 }] }, g = fight([hero('r', 'Barbarian')], [6]), wall = { ...g, map: { ...g.map, cells: g.map.cells.map((c, i) => i % 24 === 4 && i < 120 ? 's' : c) } };
  expect(plan(g, me).map(s => s.t)).toEqual(['power', 'move', 'attack', 'endturn']); const round = plan(wall, me).map(s => s.t); expect(round).toContain('move'); expect(round).not.toContain('attack'); expect(round).not.toContain('power');   // near, but a wall is in the way
});

test('on a phone: Bless goes to those chosen, their sheets roll the d4, and Undo takes it back', async ({ app, page }) => {
  test.setTimeout(90000); await page.setViewportSize({ width: 320, height: 700 }); await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => { localStorage.setItem('md.table.newbot', '0'); localStorage.setItem('md.table.automon', '0'); });
  await openTable(page); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  const [c, f] = await page.evaluate(enc => { const o = window.__pd.charOps, t = window.__pdTable, mk = (name, cls, x) => { const id = o.create(name); o.edit(id, { class: cls, level: 1, stats: { str: 14, dex: 12, con: 12, int: 10, wis: 16, cha: 10 }, hp: { max: 20, cur: 20 }, ...x }); return id; }, ids = [mk('Wren', 'Cleric', { spells: [{ id: 's1', name: 'Bless', prepared: true }, { id: 's2', name: 'Guidance', prepared: true }] }), mk('Holt', 'Fighter', {})];
    t.submit('g/map', { enc, label: 'T' }); for (const id of ids) t.submit('g/seat', { bot: false, card: { cid: id, name: o.find(id).name, cls: o.find(id).class, level: 1, hp: { max: 20, cur: 20 }, speed: 30 } });
    ids.forEach((id, i) => t.submit('g/place', { key: 'c:' + id, x: 1 + i, y: 1 })); t.submit('g/place', { key: 'm:Orc 1', x: 9, y: 1 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'c:' + ids[0], total: 20 }, { key: 'c:' + ids[1], total: 15 }, { key: 'm:Orc 1', total: 5 }] }); return ids; }, encode({ w: 12, h: 6, cells: Array.from({ length: 72 }, () => 'o') }));
  expect(await page.evaluate(id => window.__pd.spellsOf(id).map(s => [s.name, s.kind, s.boon, s.many]), c)).toEqual([['Bless', 'boon', 'bless', 3], ['Guidance', 'boon', 'guidance', 1]]);
  const strip = page.locator('#tabledrawer [data-now]'), pal = page.locator('#tabledrawer [data-palette]'), on = id => page.evaluate(i => !!(window.__pd.charOps.find(i).active || {}).bless, id);
  await expect.poll(() => page.evaluate(() => { const e = window.__pdTable.view().game.enc; return e.phase + e.order[e.turn]; }), { timeout: 15000 }).toBe('combatc:' + c);
  await strip.getByRole('button', { name: 'More…' }).click(); await pal.getByRole('button', { name: /^Bless/ }).click();
  const me = pal.getByRole('button', { name: /^yourself/ }), holt = pal.getByRole('button', { name: /^Holt/ }); await expect(me).toHaveAttribute('aria-pressed', 'true'); await expect(holt).toHaveAttribute('aria-pressed', 'true'); await me.click(); await expect(me).toHaveAttribute('aria-pressed', 'false');
  expect(await holt.evaluate(x => x.offsetHeight)).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => { const x = document.querySelector('#tabledrawer'); return x.scrollWidth - x.clientWidth; })).toBeLessThanOrEqual(1); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/bless.png' });
  await pal.getByRole('button', { name: /^Cast/ }).click(); await expect.poll(() => on(f)).toBe(true); expect(await on(c)).toBe(false);
  const rolls = await page.evaluate(async id => { const out = []; for (let i = 0; i < 4; i++) { const r = await window.__pd.rollSave(id, 'wis', { dc: 10 }); out.push(JSON.stringify(r)); } return out; }, f); for (const r of rolls) expect(r).toMatch(/d4/i);
  await page.getByRole('button', { name: /^Undo/ }).first().click(); await expect.poll(() => on(f)).toBe(false); expect(await page.evaluate(() => window.__pdTable.view().game.boons)).toEqual({}); expect(await page.evaluate(id => Object.keys(window.__pd.charOps.find(id).active || {}), c)).toEqual([]);
});

test('@quick a monk bot with foes all round takes Patient Defense instead of another strike', () => {
  const g = fight([hero('m', 'Monk')], [6]), at = (x, y) => ({ x, y, sz: 1 }), round = n => ({ ...g, pos: { 'c:m': at(5, 2), ...Object.fromEntries([at(6, 2), at(4, 2), at(5, 3)].slice(0, n).map((p, i) => [`m:Orc ${i + 1}`, p])) } });
  const ki = { id: 'ki', kind: 'quick', acts: ['dodge'], left: 2 }, me = (o = {}) => ({ key: 'c:m', hp: 20, maxHp: 20, speed: 30, role: 'melee', twin: true, attacks: [{ key: 'x', reach: 5 }], powers: [ki], ...o });
  const does = (n, o) => plan(round(n), me(o)).map(s => s.t), guard = { t: 'dodge', bonus: true, pay: 'ki' };
  expect(plan(round(2), me({ hp: 9 }))).toContainEqual(guard); expect(does(2, { hp: 9 })).toEqual(['attack', 'dodge', 'endturn']); expect(does(3)).toEqual(['attack', 'dodge', 'endturn']);
  expect(does(2)).toEqual(['attack', 'second', 'endturn']); expect(does(1, { hp: 9 })).toEqual(['attack', 'second', 'endturn']); expect(does(3, { powers: [{ ...ki, left: 0 }] })).toEqual(['attack', 'second', 'endturn']);
  const T = table([hero('m', 'Monk')]), paid = []; T.pd.usePower = (id, p, n) => { paid.push([id, p, n]); return { ok: true }; }; playTurn(T.t, T.g, 'c:m', T.pd, { steps: [guard] });
  expect(paid).toEqual([['m', 'ki', 1]]); expect(T.g.enc.acts['c:m']).toMatchObject({ bonus: true, action: false }); expect(stanceWords(T.g, 'c:m')).toContain('dodging');
});
