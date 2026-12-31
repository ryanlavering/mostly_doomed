// MD-167: monsters cast the spells of their stat block: attacks, saves and areas; the slots run out; Hold Person needs concentration. What is left stays on the DM's device.
import { test, expect } from './helpers/app.mjs';
import { openTable, justMe, createMap } from './helpers/table.mjs';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { cleanRow } from '../src/dmkit.js';
import { monsterInfo } from '../src/hooks.js';
import { normalizePack } from '../src/packs.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';
import { TEXT } from '../src/monster-text.js';
import { spells } from '../src/rulesets/5e/threat.js';
import { playTurn, acOfKey } from '../src/table/botrun.js';
import { foeSpells, tickHolds, letGo } from '../src/table/foecast.js';
import { spellDie } from '../src/table/boons.js';
import { condsIn, edges } from '../src/table/stance.js';
import { gripOf } from '../src/table/conds.js';
import { legalActions } from '../src/table/palette.js';
import { bestSpell } from '../src/table/castplan.js';
import { tickCast } from '../src/table/castrun.js';
import { catchesDue, layCatches, mirePart, groundFor } from '../src/table/mire.js';
import { pathCost } from '../src/map/path.js';

const M = Object.fromEntries(normalizePack(PACK_SRD51).pack.monsters.map(m => [m.name, m]));
let worlds = 0;   // each with op numbers of its own: what is done with a spell is remembered by its number
/** Foes and heroes where told; the first foe's turn. `fails`: does a Constitution save fail? */
function world(foes, heroes, { map = makeMap(30, 20), fails = true } = {}) {
  const t = { g: { ...game.init(), dm: 'dm' }, n: 1000 * ++worlds, meta: { roomId: 'x' }, ops: [], emit() {}, view: () => ({ me: 'dm', host: 'dm', game: t.g, members: [] }), submit(k, d = {}) { const was = t.g; t.g = game.reduce(was, { k, d, a: 'dm', s: ++t.n }, { host: 'dm', isActive: () => true }); if (t.g !== was) t.ops.push([k, d]); return t.g !== was; } };
  t.submit('g/map', { enc: encode(map), label: 'Yard' });
  for (const [id, p] of Object.entries(heroes)) { t.submit('g/seat', { bot: true, card: { cid: id, name: id, cls: 'Fighter', level: 5, hp: { cur: 40, max: 40 }, ac: 12, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, ...p }); }
  for (const [key, p] of Object.entries(foes)) t.submit('g/place', { key, ...p }); t.submit('g/enc', {});
  t.submit('g/init', { rolls: [...Object.keys(foes), ...Object.keys(heroes).map(k => 'c:' + k)].map((key, i) => ({ key, total: 30 - i })) });
  const rows = Object.keys(foes).map(k => ({ name: k.slice(2), total: 9, hp: { cur: 60, max: 60 } })), dcs = [], said = [], pd = { bag: { characters: [], init: { rows } }, save() {}, monsterInfo: n => monsterInfo(M[n]), rollSave: async (n, a, o) => { dcs.push(o.dc); return { ok: true, total: fails ? 5 : 25, pass: !fails }; } };
  return { t, pd, rows, dcs, said, turn: () => playTurn(t, t.g, Object.keys(foes)[0], pd, { rng: () => .6, say: l => said.push(l) }), did: k => t.ops.filter(o => o[0] === k).map(o => o[1]) };
}

/** MD-196: a Spiritual Weapon in the air, too far away to strike this turn: the action is free for any spell. */
const AFAR = { name: 'Spiritual Weapon', dmg: '1d8+1', type: 'force', bonus: 3, fly: 20, fight: 1, end: 10, x: 29, y: 19 };

test('@quick MD-167: the table of spells says what the stat blocks say', () => {
  const names = Object.keys(M).filter(n => spells(n)); expect(names.length).toBe(25);
  for (const n of names) {
    const S = spells(n), text = TEXT[n].traits.find(([w]) => /Spellcasting/.test(w))[1].replace(/\s+/g, ' '); if (S.dc) expect(text, n).toContain(`spell save DC ${S.dc}`); else expect(S.list.every(s => !s.save)).toBe(true); if (S.list.some(s => s.kind === 'attack')) expect(text, n).toContain(`+${S.hit} to hit with spell attacks`);
    for (const [lv, k] of Object.entries(S.slots || {})) expect(text, `${n}, level ${lv}`).toMatch(new RegExp(`${lv}(st|nd|rd|th) level \\(${k} slots?\\)`));
    for (const s of S.list) { expect(text.toLowerCase(), n).toContain(s.name.toLowerCase()); if (s.day && S.dc) expect(text, n).toMatch(new RegExp(`${s.day}/day each: [^/]*${s.name}`, 'i')); if (s.level && !s.day) expect(S.slots[s.level], `${n}: ${s.name}`).toBeGreaterThan(0); }
  }
  expect(spells('Goblin')).toBeNull();
});
test('@quick MD-167: an acolyte calls Sacred Flame from afar, again and again; the damage and the save go to the table', async () => {
  const w = world({ 'm:Acolyte 1': { x: 2, y: 5 } }, { ada: { x: 10, y: 5 } }); await w.turn();
  expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Sacred Flame', on: 'c:ada' })]); expect(w.did('g/tpl')[0]).toMatchObject({ on: 'c:ada', save: 'dex', dc: 12, dmg: '1d8', type: 'radiant', half: false, auto: true }); expect(w.t.g.enc.acts['m:Acolyte 1']?.action ?? true).toBe(true);
  expect(w.t.g.elog.join(' ')).toContain('Acolyte 1 casts Sacred Flame on ada.'); expect(w.rows[0].cast).toBeUndefined(); expect(w.did('g/endturn')).toHaveLength(1);
});
test('@quick MD-167: a priest throws Guiding Bolt while there are slots, the higher ones for more dice, then Sacred Flame; none of it is in the shared state', async () => {
  const P = 'm:Priest 1', w = world({ [P]: { x: 2, y: 5 } }, { ada: { x: 10, y: 5 } }), bolt = () => foeSpells(w.t.g, P, w.pd).find(s => s.name === 'Guiding Bolt'); expect(bolt()).toMatchObject({ at: 1, dmg: '4d6', bonus: 5 }); w.rows[0].blade = { ...AFAR }; await w.turn();
  expect(w.did('g/strike')).toEqual([expect.objectContaining({ key: P, target: 'c:ada', far: true })]); expect(w.did('g/tpl')).toEqual([]); expect(w.rows[0].cast).toEqual({ 1: 1 }); expect(w.said.join(' ')).toContain('with Guiding Bolt');
  w.rows[0].cast = { 1: 4 }; expect(bolt()).toMatchObject({ at: 2, dmg: '5d6' }); w.rows[0].cast = { 1: 4, 2: 3, 3: 1 }; expect(bolt()).toMatchObject({ at: 3, dmg: '6d6' }); w.rows[0].cast = { 1: 4, 2: 3, 3: 2 }; expect(foeSpells(w.t.g, P, w.pd).map(s => s.name)).toEqual(['Sacred Flame']); delete w.rows[0].blade;
  expect(JSON.stringify(w.t.g)).not.toMatch(/"cast":|"slots":/); expect(cleanRow({ name: 'x', total: 1, cast: { 1: 4, 'Cone of Cold': 1, bad: '<b>' }, holds: { spell: 'Hold Person', cond: 'paralyzed', on: 'c:a', hp: 9 } })).toMatchObject({ cast: { 1: 4, 'Cone of Cold': 1 }, holds: { on: 'c:a', hp: 9 } });
});
test('@quick MD-167: a mage lays Fireball over the party, never over its own, and stabs nobody', async () => {
  const w = world({ 'm:Mage 1': { x: 2, y: 5 } }, { ada: { x: 15, y: 5 }, bo: { x: 16, y: 6 } }); await w.turn(); expect(w.did('g/tpl')[0]).toMatchObject({ spell: 'Fireball', shape: 'sphere', size: 20, save: 'dex', dc: 14, dmg: '8d6', half: true }); expect(w.t.g.tpl[0].hits.sort()).toEqual(['c:ada', 'c:bo']); expect(w.rows[0].cast).toEqual({ 3: 1 });
  const x = world({ 'm:Mage 1': { x: 2, y: 5 }, 'm:Goblin 1': { x: 15, y: 6 }, 'm:Goblin 2': { x: 14, y: 5 } }, { ada: { x: 15, y: 5 } }); await x.turn(); for (const tpl of x.t.g.tpl) expect(tpl.hits.every(k => k[0] === 'c')).toBe(true); expect(x.did('g/cast').length + x.did('g/strike').length).toBeGreaterThan(0);
  const o = world({ 'm:Oni 1': { x: 5, y: 5 } }, { ada: { x: 8, y: 5 }, bo: { x: 8, y: 6 } }); await o.turn(); expect(o.did('g/tpl')[0]).toMatchObject({ spell: 'Cone of Cold', dc: 13 }); expect(foeSpells(o.t.g, 'm:Oni 1', o.pd).map(s => s.name), 'once a day').toEqual(['Sleep']);
});
test('@quick MD-167: a cult fanatic holds a hero, one at a time; a blow it does not bear ends it, and so does its fall', async () => {
  const F = 'm:Cult Fanatic 1', hold = async o => { const w = world({ [F]: { x: 2, y: 5 } }, { ada: { x: 8, y: 5 }, bo: { x: 9, y: 9 } }, o); w.rows[0].blade = { ...AFAR }; await w.turn(); const x = w.t.g.tpl[0]; expect(x).toMatchObject({ spell: 'Hold Person', save: 'wis', dc: 11, cond: 'paralyzed', again: true }); await tickHolds(w.t, w.t.g, w.pd); expect(w.rows[0].holds, 'the save is still to come').toBeTruthy(); return { ...w, x }; };
  const w = await hold(); w.t.submit('g/tplsave', { id: w.x.id, key: w.x.on, ok: false, n: 3 }); expect(condsIn(w.t.g, w.x.on)).toContain('paralyzed'); expect(foeSpells(w.t.g, F, w.pd).map(s => s.name)).not.toContain('Hold Person');
  await tickHolds(w.t, w.t.g, w.pd); expect(w.dcs).toEqual([]); w.rows[0].hp.cur -= 30; await tickHolds(w.t, w.t.g, w.pd); expect(w.dcs).toEqual([15]); expect(condsIn(w.t.g, w.x.on)).not.toContain('paralyzed'); expect(w.rows[0].holds).toBeUndefined(); expect(w.t.g.elog.join(' ')).toContain('Cult Fanatic 1 is hurt and loses Hold Person.');
  const s = await hold({ fails: false }); s.t.submit('g/tplsave', { id: s.x.id, key: s.x.on, ok: false, n: 3 }); s.rows[0].hp.cur -= 5; await tickHolds(s.t, s.t.g, s.pd); await tickHolds(s.t, s.t.g, s.pd); expect(s.dcs, 'one save for one blow').toEqual([10]); expect(condsIn(s.t.g, s.x.on)).toContain('paralyzed');
  s.rows[0].dead = true; await tickHolds(s.t, s.t.g, s.pd); expect(condsIn(s.t.g, s.x.on)).not.toContain('paralyzed');
  const p = await hold(); p.t.submit('g/tplsave', { id: p.x.id, key: p.x.on, ok: true, n: 19 }); await tickHolds(p.t, p.t.g, p.pd); expect(p.rows[0].holds, 'nobody is held: free for the next').toBeUndefined();
});
test('@quick MD-167: up close a cult fanatic uses Inflict Wounds; a spell is no part of its two dagger blows', async () => {
  const F = 'm:Cult Fanatic 1', w = world({ [F]: { x: 5, y: 5 } }, { ada: { x: 6, y: 5 } }); w.rows[0].holds = { spell: 'Hold Person', cond: 'paralyzed', on: 'c:ada', hp: 60 }; w.rows[0].blade = { ...AFAR }; await w.turn();
  expect(w.said.join(' ')).toContain('with Inflict Wounds'); expect(w.did('g/strike')).toHaveLength(1); expect(w.rows[0].cast).toEqual({ 1: 1 });
});
test('@quick MD-231: an acolyte blesses its friends early in a fight, never the heroes; hurt, it may lose the spell, and with its fall it is over', async () => {
  const A = 'm:Acolyte 1', G = ['m:Goblin 1', 'm:Goblin 2'], start = o => world({ [A]: { x: 2, y: 5 }, [G[0]]: { x: 6, y: 5 }, [G[1]]: { x: 6, y: 7 } }, { ada: { x: 14, y: 5 } }, o), blessed = w => Object.keys(w.t.g.boons || {}).filter(k => (w.t.g.boons[k].spells || {}).bless).sort();
  const w = start(); await w.turn(); expect(blessed(w)).toEqual([A, ...G]); expect(w.rows[0].cast).toEqual({ 1: 1 }); expect(w.rows[0].holds).toMatchObject({ spell: 'Bless', boon: 'bless' }); expect(w.t.g.elog.join(' ')).toContain('Acolyte 1 casts Bless.');
  expect(foeSpells(w.t.g, A, w.pd).map(s => s.name), 'one at a time').not.toContain('Bless'); expect(spellDie(w.t.g, G[0], () => .5)).toBe(3); expect(cleanRow({ name: 'x', total: 1, holds: w.rows[0].holds }).holds).toEqual(w.rows[0].holds);
  await tickHolds(w.t, w.t.g, w.pd); expect(blessed(w)).toHaveLength(3); w.rows[0].hp.cur = 1; await tickHolds(w.t, w.t.g, w.pd); expect(w.dcs).toEqual([29]); expect(blessed(w)).toEqual([]); expect(w.rows[0].holds).toBeUndefined();
  const f = start(); await f.turn(); f.rows[0].dead = true; await tickHolds(f.t, f.t.g, f.pd); expect(blessed(f)).toEqual([]);
  const late = start(); late.t.g = { ...late.t.g, enc: { ...late.t.g.enc, round: 3 } }; await late.turn(); expect(blessed(late)).toEqual([]);
  const alone = world({ [A]: { x: 2, y: 5 } }, { ada: { x: 10, y: 5 } }); await alone.turn(); expect(blessed(alone)).toEqual([]);
  const by = start(); by.t.submit('g/boon', { key: A, name: 'bless', on: ['c:ada'] }); expect(blessed(by)).toEqual([]);
});
test('@quick MD-231: a guardian naga up close calls a Shield of Faith on itself: +2 AC; it lets go of it to hold somebody', async () => {
  const N = 'm:Guardian Naga 1', w = world({ [N]: { x: 2, y: 5 } }, { ada: { x: 3, y: 5 } }); w.rows[0].cast = { 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }; const ac = acOfKey(w.t.g, N, w.pd); await w.turn();
  expect(w.t.g.boons[N].spells).toHaveProperty('shield-of-faith'); expect(acOfKey(w.t.g, N, w.pd)).toBe(ac + 2); expect(w.rows[0].cast[1]).toBe(1); expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Shield of Faith', time: 'bonus' }), expect.objectContaining({ name: 'Sacred Flame', time: 'action' })]);
  w.rows[0].cast = { 1: 1 }; const names = foeSpells(w.t.g, N, w.pd).map(s => s.name); expect(names).toContain('Hold Person'); expect(names).not.toContain('Shield of Faith');
  letGo(w.t, N, w.pd); expect(((w.t.g.boons || {})[N] || {}).spells).toBeUndefined(); expect(w.rows[0].holds).toBeUndefined();
});
const caught = (w, boon) => Object.keys(w.t.g.boons || {}).filter(k => (w.t.g.boons[k].spells || {})[boon]).sort();
const settle = async w => { for (let i = 0; i < 8; i++) { tickCast(w.t, w.t.g, 'dm', true, w.pd); await new Promise(r => setTimeout(r, 5)); } };
test('@quick MD-232: a dryad lets vines grow under the party, away from its friends; its fall frees everybody and the ground', async () => {
  const D = 'm:Dryad 1', two = { ada: { x: 14, y: 5 }, bo: { x: 15, y: 6 } }, w = world({ [D]: { x: 2, y: 5 } }, two); await w.turn();
  expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Entangle' })]); expect(w.did('g/tpl')[0]).toMatchObject({ by: D, boon: 'entangle', save: 'str', dc: 14 }); expect(w.rows[0].cast).toEqual({ Entangle: 1 }); expect(w.rows[0].holds).toMatchObject({ spell: 'Entangle', boon: 'entangle' });
  await tickHolds(w.t, w.t.g, w.pd); expect(w.rows[0].holds, 'kept while the saves are rolled').toBeTruthy(); await settle(w); expect(caught(w, 'entangle')).toEqual(['c:ada', 'c:bo']); expect(condsIn(w.t.g, 'c:ada')).toContain('restrained'); expect(w.t.g.map.mire).toHaveLength(1);
  await tickHolds(w.t, w.t.g, w.pd); expect(caught(w, 'entangle')).toHaveLength(2); expect(foeSpells(w.t.g, D, w.pd), 'one at a time').toEqual([]); w.rows[0].dead = true; await tickHolds(w.t, w.t.g, w.pd); expect(caught(w, 'entangle')).toEqual([]); expect(w.t.g.map.mire || []).toEqual([]);
  const f = world({ [D]: { x: 2, y: 5 } }, two, { fails: false }); await f.turn(); await settle(f); await tickHolds(f.t, f.t.g, f.pd); expect(f.rows[0].holds, 'nobody caught: free for the next').toBeUndefined(); expect(f.t.g.map.mire || []).toEqual([]);
  const v = world({ [D]: { x: 2, y: 5 } }, two); await v.turn(); await settle(v); expect(gripOf(v.t.g, 'c:ada')).toMatchObject({ dc: 14, str: true, spell: 'entangle' }); expect(v.t.g.enc.order[v.t.g.enc.turn]).toBe('c:ada'); expect(legalActions(v.t.g, 'c:ada', { ...v.pd, attacksOf: () => [], handsOf: () => [] }).find(a => /break free|escape|tear/i.test(a.label)), 'a way out for a person').toBeTruthy();
  const one = world({ [D]: { x: 2, y: 5 } }, { ada: { x: 14, y: 5 } }); await one.turn(); expect(one.did('g/cast')).toEqual([]);
});
test('@quick MD-232: a drow outlines the party in light, once a day; a dust mephit puts the weak to sleep, never an elf', async () => {
  const w = world({ 'm:Elf, Drow 1': { x: 2, y: 5 }, 'm:Bugbear 1': { x: 4, y: 9 }, 'm:Bugbear 2': { x: 4, y: 1 } }, { ada: { x: 13, y: 5 }, bo: { x: 14, y: 6 } }); await w.turn(); await settle(w); expect(caught(w, 'faerie-fire')).toEqual(['c:ada', 'c:bo']); expect(edges(w.t.g, 'm:Bugbear 1', 'c:ada').adv.join()).toContain('Faerie Fire'); w.rows[0].holds = undefined; expect(foeSpells(w.t.g, 'm:Elf, Drow 1', w.pd)).toEqual([]);
  const nap = async (hp, species = 'Human') => { const m = world({ 'm:Dust Mephit 1': { x: 6, y: 5 } }, { ada: { x: 17, y: 5 }, bo: { x: 18, y: 6 } }); m.pd.bag.characters = ['ada', 'bo'].map(id => ({ id, name: id, species: id === 'bo' ? species : 'Human', hp: { cur: hp, max: 40 } })); await m.turn(); await settle(m); return m; };
  expect(caught(await nap(8), 'sleep')).toEqual(['c:ada', 'c:bo']); expect(caught(await nap(8, 'High Elf'), 'sleep')).toEqual(['c:ada']); expect((await nap(40)).did('g/cast')).toEqual([]);
});
test('@quick MD-233: a cult fanatic commands a hero to grovel, early in a fight, and nobody twice at once; a deep gnome blinds', async () => {
  const F = 'm:Cult Fanatic 1', start = () => { const w = world({ [F]: { x: 2, y: 5 } }, { ada: { x: 13, y: 5 } }); w.rows[0].blade = { ...AFAR }; w.rows[0].cast = { 2: 3 }; return w; };
  const w = start(); await w.turn(); expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Command', on: 'c:ada' })]); expect(w.did('g/tpl')[0]).toMatchObject({ on: 'c:ada', boon: 'command', save: 'wis', dc: 11 }); expect(w.rows[0].cast).toEqual({ 1: 1, 2: 3 }); expect(w.rows[0].holds).toBeUndefined(); await settle(w); expect(caught(w, 'command')).toEqual(['c:ada']);
  expect(bestSpell(w.t.g, F, foeSpells(w.t.g, F, w.pd)).spell.name, 'not twice').not.toBe('Command'); const late = start(); late.t.g = { ...late.t.g, enc: { ...late.t.g.enc, round: 4 } }; await late.turn(); expect(late.did('g/cast').map(c => c.name)).not.toContain('Command');
  const G = 'm:Gnome, Deep (Svirfneblin) 1', b = world({ [G]: { x: 2, y: 5 } }, { ada: { x: 8, y: 5 } }); expect(foeSpells(b.t.g, G, b.pd)).toEqual([expect.objectContaining({ name: 'Blindness/Deafness', dc: 11 })]); await b.turn(); await settle(b); expect(b.did('g/cast').map(c => c.name)).toEqual(['Blindness/Deafness']); expect(condsIn(b.t.g, 'c:ada')).toContain('blinded');
});
test('@quick MD-233: a mage throws up a Shield against Magic Missile and takes nothing; without a slot, or a reaction, it is hurt', async () => {
  const M1 = 'm:Mage 1', shot = async prep => { const w = world({ 'm:Goblin 1': { x: 2, y: 9 }, [M1]: { x: 2, y: 5 } }, { ada: { x: 8, y: 5 } }); prep(w); w.pd.damageFor = (_, n) => ({ applied: n }); w.t.submit('g/tpl', { shape: 'sphere', x: 2, y: 5, dir: 0, size: 5, by: 'c:ada', spell: 'Magic Missile', on: M1, dmg: '3d4+3', type: 'force', n: 10, auto: true }); await settle(w); return [w.rows[1].hp.cur, (w.rows[1].cast || {})[1] | 0, w.t.g.elog.join(' ')]; };
  const up = await shot(() => {}); expect(up.slice(0, 2)).toEqual([60, 1]); expect(up[2]).toContain("Mage 1's Shield stops Magic Missile."); expect((await shot(w => { w.rows[1].cast = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }; }))[0]).toBe(50); expect((await shot(w => { w.t.g = { ...w.t.g, reacted: { [M1]: w.t.g.enc.round } }; }))[0]).toBe(50);
});
test('MD-167: in the game itself a cult fanatic casts Hold Person on its turn; nobody stays held once it has fallen', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(async blade => { const { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; pd.bag.init = { rows: [{ name: 'Cult Fanatic 1', total: 25, ac: 13, hp: { cur: 33, max: 33 }, blade }] };
    pd.bag.characters.push({ ...newCharacter('Ada'), id: 'a', class: 'Fighter', species: 'Human', level: 5, hp: { cur: 90, max: 90 }, items: [] }); t.submit('g/seat', { bot: true, card: { cid: 'a', name: 'Ada', cls: 'Fighter', level: 5, hp: { cur: 90, max: 90 }, ac: 16, speed: 30, conds: [] } });
    t.submit('g/place', { key: 'c:a', x: 8, y: 3 }); t.submit('g/place', { key: 'm:Cult Fanatic 1', x: 2, y: 3 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Cult Fanatic 1', total: 25 }, { key: 'c:a', total: 5 }] }); t.emit('state'); }, AFAR);
  await expect.poll(() => page.evaluate(() => (window.__pd.bag.init.rows[0].cast || {})[2] || 0), { timeout: 20000 }).toBeGreaterThan(0); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.events.some(e => e.k === 'spell' && e.w === 'Hold Person')), { timeout: 20000 }).toBe(true);
  await page.evaluate(() => { const r = window.__pd.bag.init.rows[0]; r.hp.cur = 0; r.dead = true; window.__pdTable.submit('g/down', { key: 'm:Cult Fanatic 1' }); });
  await expect.poll(() => page.evaluate(() => { const s = ((window.__pdTable.view().game.enc || {}).stance || {})['c:a'] || {}; return [!!(s.conds || {}).paralyzed, !!((window.__pd.bag.init.rows || [])[0] || {}).holds]; }), { timeout: 15000 }).toEqual([false, false]);
});
// MD-234: Spirit Guardians
const P = 'm:Priest 1', at = (w, k) => { let i = 0; while (w.t.g.enc.order[w.t.g.enc.turn] !== k && i++ < 9) w.t.submit('g/endturn', {}); }, step = (w, k, ...path) => w.t.submit('g/move', { key: k, from: { x: w.t.g.pos[k].x, y: w.t.g.pos[k].y }, path: path.map(([x, y]) => ({ x, y })) }), line = (a, b, y) => Array.from({ length: Math.abs(b - a) }, (_, i) => [a + Math.sign(b - a) * (i + 1), y]);
test('@quick MD-234: a priest with two heroes near calls up guardian spirits for a third-level slot; whoever begins a turn there saves once, for half', async () => {
  const w = world({ [P]: { x: 10, y: 5 } }, { ada: { x: 12, y: 5 }, bo: { x: 13, y: 6 } }), hurt = []; w.pd.damageFor = (_, n, type) => { hurt.push([n, type]); return { applied: n }; }; await w.turn();
  expect(w.did('g/cast')).toEqual([expect.objectContaining({ name: 'Spirit Guardians', level: 3 })]); expect(w.rows[0].cast).toEqual({ 3: 1 }); expect(w.rows[0].holds).toMatchObject({ spell: 'Spirit Guardians', boon: 'spirit-guardians' }); expect(w.did('g/tpl'), 'nobody is hurt by the casting').toEqual([]);
  expect(w.t.g.map.mire).toMatchObject([{ by: P, boon: 'spirit-guardians', size: 35, dmg: '3d8', type: 'radiant', dc: 13 }]); at(w, 'c:ada'); expect(catchesDue(w.t.g).map(x => x.key)).toEqual(['c:ada']);
  expect(layCatches(w.t, w.t.g, () => 14)).toBe(true); expect(w.t.g.tpl).toMatchObject([{ on: 'c:ada', by: P, spell: 'Spirit Guardians', save: 'wis', dc: 13, n: 14, half: true }]); expect(catchesDue(w.t.g), 'once a turn').toEqual([]); await settle(w); expect(hurt).toEqual([[14, 'radiant']]); expect(w.t.g.tpl).toEqual([]);
  expect(caught(w, 'spirit-guardians'), 'nothing clings to the hero').toEqual([P]); at(w, P); expect(catchesDue(w.t.g), 'its own caster is spared').toEqual([]); expect(foeSpells(w.t.g, P, w.pd).map(s => s.name)).not.toContain('Spirit Guardians');
  const s = world({ [P]: { x: 10, y: 5 } }, { ada: { x: 12, y: 5 }, bo: { x: 13, y: 6 } }, { fails: false }); s.pd.damageFor = (_, n) => { hurt.push(n); return { applied: n }; }; await s.turn(); at(s, 'c:ada'); layCatches(s.t, s.t.g, () => 14); await settle(s); expect(hurt.at(-1)).toBe(7);
});
test('@quick MD-234: the spirits go where the priest goes, slow only its foes, and are gone with its concentration', async () => {
  const O = 'm:Orc 1', w = world({ [P]: { x: 10, y: 5 }, [O]: { x: 9, y: 5 } }, { ada: { x: 12, y: 5 }, bo: { x: 13, y: 6 } }); await w.turn(); const x0 = w.t.g.map.mire[0].x;
  at(w, O); step(w, O, ...line(9, 7, 5)); expect(w.t.g.use[O].ft, 'a friend walks freely').toBe(10); expect(catchesDue(w.t.g)).toEqual([]);
  at(w, 'c:ada'); layCatches(w.t, w.t.g); await settle(w); step(w, 'c:ada', [13, 5]); expect(w.t.g.use['c:ada'].ft, 'a foe at half speed').toBe(10);
  at(w, P); step(w, P, ...line(10, 4, 5)); expect(w.t.g.map.mire[0].x).toBe(x0 - 6); expect(w.t.g.tpl).toEqual([]);
  at(w, 'c:bo'); expect(catchesDue(w.t.g)).toEqual([]); step(w, 'c:bo', ...line(13, 5, 6)); expect(w.t.g.pos['c:bo'].x, 'stopped where they come in').toBe(7); expect(catchesDue(w.t.g).map(x => x.key)).toEqual(['c:bo']);
  const snap = mirePart(JSON.parse(JSON.stringify(w.t.g.map.mire)), w.t.g.map); expect(snap.mire[0]).toMatchObject({ dmg: '3d8', type: 'radiant', dc: 13 });
  w.rows[0].dead = true; await tickHolds(w.t, w.t.g, w.pd); expect(w.t.g.map.mire || []).toEqual([]); expect(caught(w, 'spirit-guardians')).toEqual([]);
  const v = world({ [P]: { x: 10, y: 5 } }, { ada: { x: 12, y: 5 }, bo: { x: 13, y: 6 } }); await v.turn(); expect(v.t.submit('g/unplace', { key: P }) || v.t.submit('g/place', { key: P, off: true })).toBe(true); expect(v.t.g.map.mire || []).toEqual([]);
});
test('@quick MD-234: it walks up for two, not for one of two, and calls them for a last foe only while they are fresh; a person cannot lay them by hand', async () => {
  const cast = async (heroes, hp = 40) => { const w = world({ [P]: { x: 2, y: 5 } }, heroes); w.t.g = { ...w.t.g, cards: Object.fromEntries(Object.entries(w.t.g.cards).map(([k, c]) => [k, { ...c, card: { ...c.card, hp: { cur: hp, max: 40 } } }])) }; w.rows[0].blade = { ...AFAR }; await w.turn(); return w.did('g/cast').map(c => c.name); };
  expect(await cast({ ada: { x: 9, y: 5 }, bo: { x: 9, y: 6 } })).toEqual(['Spirit Guardians']); expect(await cast({ ada: { x: 4, y: 5 }, bo: { x: 25, y: 15 } })).not.toContain('Spirit Guardians'); expect(await cast({ ada: { x: 4, y: 5 } })).toEqual(['Spirit Guardians']); expect(await cast({ ada: { x: 4, y: 5 } }, 10)).not.toContain('Spirit Guardians');
  const w = world({ [P]: { x: 2, y: 5 } }, { ada: { x: 4, y: 5 } }); expect(w.t.submit('g/boon', { key: 'c:ada', name: 'spirit-guardians', on: ['c:ada'] })).toBe(false);
});
test('@quick MD-234: spiders walk webs at full speed, as others do not', () => {
  const G = 'm:Giant Spider 1', w = world({ [G]: { x: 2, y: 5 }, 'm:Orc 1': { x: 2, y: 9 } }, { ada: { x: 25, y: 5 } }); w.t.submit('g/tpl', { shape: 'cube', x: 4, y: 7, dir: 0, size: 40, by: 'c:ada', spell: 'Web', boon: 'web', save: 'dex', dc: 13, auto: true }); expect(w.t.g.map.mire).toHaveLength(1);
  const big = w.t.g.pos[G].sz || 1; step(w, G, ...line(2, 6, 5)); expect(w.t.g.use[G].ft, `size ${big}`).toBe(20); expect(pathCost(groundFor(w.t.g, 'm:Orc 1'), w.t.g.pos['m:Orc 1'], line(2, 6, 9).map(([x, y]) => ({ x, y }))).ft).toBeGreaterThan(20);
});
test('MD-234: in the game itself the spirits are drawn round the priest, hurt the heroes near, and go when it falls', async ({ page, app }) => {
  test.setTimeout(60000); await page.setViewportSize({ width: 390, height: 700 }); await app.open({ query: 'tablenet=loopback' }); await openTable(page); await justMe(page); await createMap(page); await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(async () => { const { newCharacter } = await import('/src/characters.js'), t = window.__pdTable, pd = window.__pd; pd.bag.init = { rows: [{ name: 'Priest 1', total: 25, ac: 13, hp: { cur: 90, max: 90 } }] };
    for (const [id, name, x, y] of [['a', 'Ada', 6, 3], ['b', 'Bo', 6, 5]]) { pd.bag.characters.push({ ...newCharacter(name), id, class: 'Fighter', species: 'Human', level: 5, hp: { cur: 90, max: 90 }, items: [] }); t.submit('g/seat', { bot: true, card: { cid: id, name, cls: 'Fighter', level: 5, hp: { cur: 90, max: 90 }, ac: 16, speed: 30, conds: [] } }); t.submit('g/place', { key: 'c:' + id, x, y }); }
    t.submit('g/place', { key: 'm:Priest 1', x: 4, y: 4 }); t.submit('g/enc', {}); t.submit('g/init', { rolls: [{ key: 'm:Priest 1', total: 25 }, { key: 'c:a', total: 9 }, { key: 'c:b', total: 5 }] }); t.emit('state'); });
  await expect(page.locator('canvas[data-mire]')).toHaveCount(1, { timeout: 20000 }); const said = () => page.evaluate(() => window.__pdTable.view().game.events.filter(e => /Spirit Guardians/.test([e.w, e.x].join())).map(e => [e.k, e.t || '']));
  await expect.poll(async () => (await said()).filter(([k]) => ['save', 'burn'].includes(k)).length, { timeout: 25000 }).toBeGreaterThan(1); if (process.env.SHOTS) { await page.screenshot({ path: process.env.SHOTS + '/spirits.png' }); console.log('LOG', JSON.stringify(await page.evaluate(() => window.__pdTable.view().game.elog))); }
  await page.evaluate(() => { const r = window.__pd.bag.init.rows[0]; r.hp.cur = 0; r.dead = true; window.__pdTable.submit('g/down', { key: 'm:Priest 1' }); }); await expect(page.locator('canvas[data-mire]')).toHaveCount(0, { timeout: 15000 });
});
