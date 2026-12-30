// MD-162: what helps monsters with their saves: Magic Resistance, Brave and the like, Legendary Resistance.
import { test, expect } from '@playwright/test';
import { game } from '../src/table/pd-game.js';
import { encode, makeMap } from '../src/map/grid.js';
import { TEXT } from '../src/monster-text.js';
import { TABLE_RULES, UNKNOWN_TABLE } from '../src/rulesets/table.js';
import { wards as wards5e } from '../src/rulesets/5e/threat.js';
import { wards as wardsPf } from '../src/rulesets/pf2/threat.js';
import { warded, sureSave } from '../src/table/wards.js';
import { castTemplate, tickCast } from '../src/table/castrun.js';
import { cleanRow } from '../src/dmkit.js';

/** A hero (played on a phone of their own) and `foe`; the foe's saves fail unless `pass`. */
function table(foe, { hp = 200, max = 200, pass = false, sure, dmHero = false } = {}) {
  let n = 0; const key = `m:${foe} 1`, T = { asked: [], key }, red = (k, d = {}, a = 'dm') => { const was = T.g; T.g = game.reduce(was, { k, d, a, s: ++n }, { host: 'dm', isActive: () => true }); return T.g !== was; };
  T.g = { ...game.init(), dm: 'dm' }; red('g/map', { enc: encode(makeMap(14, 8)), label: 'T' }); red('g/card', { card: { cid: 'a', name: 'Vex', cls: 'Wizard', hp: { cur: 30, max: 30 }, speed: 30, ac: 10, conds: [] } }, dmHero ? 'dm' : 'p1');
  red('g/place', { key: 'c:a', x: 0, y: 0 }); red('g/place', { key, x: 4, y: 3 }); red('g/enc'); red('g/init', { rolls: [{ key: 'c:a', total: 20 }, { key, total: 9 }] });
  T.pd = { bag: { characters: [], init: { rows: [{ name: key.slice(2), ac: 18, total: 9, hp: { cur: hp, max }, ...(sure ? { sure } : {}) }] } }, save() { T.saved = (T.saved || 0) + 1; }, rollSave: (who, ab, o) => { T.asked.push(!!o.adv); return { ok: true, pass, total: pass ? 25 : 3, die: 3 }; } };
  T.t = { meta: { roomId: 'r' }, emit() {}, view: () => ({ me: 'dm', host: 'dm', game: T.g, members: [] }), submit: (k, d = {}) => red(k, d) }; T.red = red; T.row = () => T.pd.bag.init.rows[0];
  T.told = () => (T.g.events || []).filter(e => /shrugs it off/.test(e.w || '')).length;
  /** Vex's spell on it, played to the end. */
  T.cast = async (d, rng = () => .99) => { castTemplate(T.t, { shape: 'cube', x: 4, y: 3, dir: 0, size: 5, by: 'c:a', spell: 'Test', save: 'con', dc: 15, on: key, ...d }, rng); for (let i = 0; i < 4; i++) { tickCast(T.t, T.g, 'dm', true, T.pd); await new Promise(r => setTimeout(r, 0)); } }; return T;
}

test('@quick MD-162: the list says what the stat blocks say, no more and no less; every rule set answers', () => {
  const says = re => Object.entries(TEXT).filter(([, t]) => (t.traits || []).some(x => re.test(x[1]))).map(x => x[0]).sort(), has = f => Object.keys(TEXT).filter(n => { const w = wards5e(n); return !!w && f(w); }).sort(), on = c => w => (w.against || []).includes(c);
  expect(has(w => w.magic === true)).toEqual([...says(/advantage on saving throws against (all other )?spells/), 'Duergar'].sort()); expect(has(w => Array.isArray(w.magic))).toEqual(['Gnome, Deep (Svirfneblin)']); expect(has(w => w.sure === 3)).toEqual(says(/choose to succeed instead/));
  expect(has(on('charmed'))).toEqual(says(/saving throws against[^.]*charmed|resist being charmed/)); expect(has(on('frightened'))).toEqual(says(/saving throws against[^.]*frightened/)); expect(has(on('turned'))).toEqual(['Ghast', 'Lich']);
  expect([wards5e('Goblin'), wards5e('constructor'), wardsPf('Lich')]).toEqual([null, null, null]); for (const R of [...Object.values(TABLE_RULES), UNKNOWN_TABLE]) expect(typeof R.threat.wards).toBe('function');
});
test('@quick MD-162: advantage against a spell, not against a breath, a hit or a death burst; the brave only against fear', () => {
  const g = {}, spell = { by: 'c:a', save: 'con', type: 'fire' };
  expect([warded(g, 'm:Imp 2', spell), warded(g, 'm:Imp', { save: 'dex' }), warded(g, 'm:Imp', { ...spell, by: 'm:Hell Hound 1' }), warded(g, 'm:Imp', { save: 'dex', burst: 'Magmin 1' }), warded(g, 'm:Goblin', spell), warded(g, 'c:Imp', spell)]).toEqual([true, true, false, false, false, false]);
  const by = 'm:Mummy'; expect([warded(g, 'm:Knight', { by, cond: 'frightened' }), warded(g, 'm:Knight', { by, cond: 'charmed' }), warded(g, 'm:Cultist 3', { by, leaves: 'charmed' }), warded(g, 'm:Ghast', { by: 'c:a', boon: 'turned' }), warded(g, 'm:Duergar', { by, type: 'poison' })]).toEqual([true, false, true, true, true]);
  expect(warded(g, 'm:Gnome, Deep (Svirfneblin) 1', { by: 'c:a', save: 'wis' })).toBe(true); expect(warded(g, 'm:Gnome, Deep (Svirfneblin) 1', spell)).toBe(false); expect(warded({ rules: 'pf2e' }, 'm:Imp', spell)).toBe(false);
});
test('@quick MD-162: a spell on an imp asks for the save with advantage, on a goblin without', async () => {
  for (const [foe, adv] of [['Imp', true], ['Goblin', false]]) { const T = table(foe); await T.cast({ dmg: '1d4', type: 'fire', half: true }); expect(T.asked, foe).toEqual([adv]); expect(T.told()).toBe(0); }
});
test('@quick MD-162: a dragon shrugs off a condition three times, then no more; the table is told, but not how many are left', async () => {
  const T = table('Adult Red Dragon'); for (let i = 1; i < 5; i++) { await T.cast({ boon: 'turned' }); expect(T.row().sure).toBe(Math.min(i, 3)); expect(T.told()).toBe(Math.min(i, 3)); }
  expect(JSON.stringify(T.g)).not.toContain('"sure"'); expect(cleanRow(T.row()).sure).toBe(3); expect(cleanRow({ name: 'x', total: 1, sure: 99 }).sure).toBeUndefined();
  const P = table('Adult Red Dragon', { pass: true }); await P.cast({ boon: 'turned' }); expect(P.row().sure).toBeUndefined(); expect(P.told()).toBe(0);
});
test('@quick MD-162: it does not waste one on a scratch, but does on a great blow or the last one', async () => {
  const d = { dmg: '8d6', type: 'cold', half: true }, T = table('Adult Red Dragon'); await T.cast(d, () => 0); expect(T.row().sure).toBeUndefined(); await T.cast({ ...d, dmg: '10d10' }); expect(T.row().sure).toBe(1);
  const Q = table('Adult Red Dragon', { hp: 8 }); await Q.cast({ ...d, dmg: '1d10' }, () => .99); expect(Q.row().sure).toBe(1); expect(Q.row().hp.cur).toBe(3);
  const r = { ok: true, pass: false, total: 3, ignores: ['prone'] }; expect(sureSave(Q.g, Q.key, { prone: true }, r, Q.pd, () => 0)).toBe(r);   // it cannot be knocked down anyway
});
test('@quick MD-162: only the DM can say that a monster shrugs it off, and only once a save', () => {
  const T = table('Vampire'); T.red('g/tpl', { shape: 'cube', x: 4, y: 3, dir: 0, size: 5, by: 'c:a', spell: 'Test', save: 'con', dc: 15, on: T.key }); const id = T.g.tpl[0].id;
  T.red('g/tplsave', { id, key: T.key, ok: true, sure: true }, 'p1'); expect(T.told()).toBe(0); T.red('g/tplsave', { id, key: T.key, ok: true, sure: true }); T.red('g/tplsave', { id, key: T.key, ok: true, sure: true }); expect(T.told()).toBe(1);
});
test('@quick MD-192: a ghast lends its ghouls advantage against being turned, within 30 feet and while it stands', () => {
  const x = { by: 'c:a', save: 'wis', boon: 'turned' }, at = (dx, down = {}) => warded({ pos: { 'm:Ghast 1': { x: 0, y: 0 }, 'm:Ghoul 1': { x: dx, y: 0 }, 'm:Zombie 1': { x: 1, y: 1 } }, enc: { phase: 'combat', down } }, 'm:Ghoul 1', x);
  expect([at(6), at(8), at(6, { 'm:Ghast 1': true })]).toEqual([true, false, false]); expect(warded({ pos: { 'm:Ghast 1': { x: 0, y: 0 }, 'm:Zombie 1': { x: 1, y: 1 } } }, 'm:Zombie 1', x)).toBe(false);
});
