// v5.0 slice 1: the effects core (rules as data): validator, formula evaluator, ported traits, sheet number == roll number.
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { KINDS, GATES, validateEffect, validateFeature, evalFormula, checkFormula, FEATURES, effectsOf, isStatic } from '../src/effects.js';
import { resolveRoll, TRAITS, traitReports } from '../src/traits.js';
import { sheetRolls } from '../src/characters.js';

const d20 = [{ count: 1, sides: 20 }];
const mk = (o = {}) => ({ id: 'x', name: 'X', level: 5, stats: { str: { base: 14 }, dex: { base: 14 }, wis: { base: 10 } }, proficient: { skills: {}, saves: [] }, traits: [], ...o });
const roll = (ch, tags, ability, extra = {}) => resolveRoll({ terms: d20, mod: 0, ability, ...extra }, ch, tags);
const shape = r => ({ t: r.terms[0].keep || r.terms[0].reroll || 'plain', m: r.mod, n: r.notes.map(n => n.text) });

nodeTest('@quick every built-in feature validates, and the validator rejects what is outside the vocabulary', () => {
  for (const f of Object.values(FEATURES)) nodeExpect(validateFeature(f)).toBeNull();
  nodeExpect(validateEffect({ kind: 'teleport', on: ['check'] })).toMatch(/unknown kind/);
  nodeExpect(validateEffect({ kind: 'adv' })).toMatch(/needs an "on"/);
  nodeExpect(validateEffect({ kind: 'adv', on: ['check'], when: { mood: 'happy' } })).toMatch(/unknown gate/);
  nodeExpect(validateEffect({ kind: 'adv', on: ['check'], when: { armor: 'plate' } })).toMatch(/armor gate/);
  nodeExpect(validateEffect({ kind: 'adv', on: ['check'], when: { ability: ['luck'] } })).toMatch(/ability keys/);
  nodeExpect(validateEffect({ kind: 'bonus', on: ['attack'], value: 'process.exit(1)' })).toMatch(/formula/);
  nodeExpect(validateEffect({ kind: 'reroll', on: ['attack'], die: 'd20', at: 'sometimes' })).toMatch(/"at"/);
  nodeExpect(validateEffect({ kind: 'prof', what: 'skill:stealth', rank: 3 })).toMatch(/rank/);
  nodeExpect(validateFeature({ id: 'x', name: 'X', effects: [{ kind: 'nope' }] })).toMatch(/effect 0/);
  for (const k of KINDS) nodeExpect(typeof k).toBe('string'); nodeExpect(GATES).toContain('toggle');
});
nodeTest('@quick formulas: the safe evaluator computes the allowed forms and refuses everything else', () => {
  const ctx = { dex: 3, con: 2, prof: 5, level: 7, 'col.rages': 4 };
  nodeExpect(evalFormula('10+dex+con', ctx)).toBe(15); nodeExpect(evalFormula('floor(prof/2)', ctx)).toBe(2); nodeExpect(evalFormula('max(1, dex-5)', ctx)).toBe(1);
  nodeExpect(evalFormula('(level+1)*2 - col.rages', ctx)).toBe(12); nodeExpect(evalFormula('-dex + 5', ctx)).toBe(2);
  for (const junk of ['alert(1)', 'constructor', '1+', '2**3', 'prof.x', 'this', '__proto__', 'floor(5)', '1/0', 'a b', '"x"', '1;2', '[]', 'dex dex']) nodeExpect(checkFormula(junk), junk).not.toBeNull();
  let seed = 11; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }; const alphabet = 'abc012()+-*/,.$_ "\'{}[];=<>!&|\\';
  for (let i = 0; i < 300; i++) { let s = ''; for (let k = rnd(12); k > 0; k--) s += alphabet[rnd(alphabet.length)]; nodeExpect(() => checkFormula(s)).not.toThrow(); }   // junk never throws out of the checker
});
nodeTest('@quick the five old traits behave as they did (golden of their notes and dice)', () => {
  nodeExpect(shape(roll(mk({ traits: ['halfling-lucky'] }), ['attack'], 'dex'))).toEqual({ t: { op: '=', v: 1 }, m: 0, n: ['Lucky: a natural 1 is rerolled'] });
  nodeExpect(shape(roll(mk({ traits: ['feral-instinct'] }), ['check', 'initiative'], 'dex'))).toEqual({ t: { mode: 'h', n: 1 }, m: 0, n: ['Feral Instinct: advantage on initiative'] });
  nodeExpect(shape(roll(mk({ traits: ['rage'], active: { rage: true } }), ['check'], 'str'))).toEqual({ t: { mode: 'h', n: 1 }, m: 0, n: ['Rage: advantage on Strength'] });
  nodeExpect(roll(mk({ traits: ['rage'] }), ['check'], 'str').terms[0].count).toBe(1);   // not switched on
  nodeExpect(shape(roll(mk({ traits: ['alert'] }), ['check', 'initiative'], 'dex'))).toEqual({ t: 'plain', m: 5, n: ['Alert: +5 to initiative'] });
  nodeExpect(shape(roll(mk({ class: 'Bard', traits: ['jack-of-all-trades'] }), ['check', 'skill', 'untrained'], 'dex'))).toEqual({ t: 'plain', m: 1, n: ['Jack of All Trades: half proficiency added'] });
  nodeExpect(TRAITS.rage.toggle).toBe(true); nodeExpect(TRAITS['halfling-lucky'].tags).toEqual(['attack', 'check', 'save']); nodeExpect(TRAITS.alert.name).toBe('Alert');
  nodeExpect(traitReports([{ trait: 'halfling-lucky', text: 'x' }], 'd20 1→14 +3')).toEqual(['Lucky: 1→14']);
});
nodeTest('@quick the sheet number equals the number a roll adds: Jack of All Trades and Alert are in the row, not added twice', () => {
  const ch = mk({ class: 'Bard', traits: ['jack-of-all-trades', 'alert'] }), rows = sheetRolls(ch);
  const stealth = rows.find(r => r.key === 'skill:stealth'), init = rows.find(r => r.key === 'init');
  nodeExpect(stealth.bonus).toBe(2 + 1); nodeExpect(stealth.parts).toEqual([{ src: 'Dexterity modifier', value: 2 }, { src: 'Jack of All Trades', value: 1 }]);
  nodeExpect(init.bonus).toBe(2 + 5); nodeExpect(init.parts.at(-1)).toEqual({ src: 'Alert', value: 5 });
  const viaRow = resolveRoll({ terms: d20, mod: stealth.bonus, ability: 'dex', sheet: true }, ch, stealth.tags);
  nodeExpect(viaRow.mod).toBe(3); nodeExpect(viaRow.notes.map(n => n.trait)).toEqual(['jack-of-all-trades']);   // not 4: nothing is added twice, the source is only named
  nodeExpect(resolveRoll({ terms: d20, mod: 2, ability: 'dex' }, ch, stealth.tags).mod).toBe(3);   // a typed roll with no sheet number still gets it
  const proficient = mk({ class: 'Bard', traits: ['jack-of-all-trades'], proficient: { skills: { stealth: 1 }, saves: [] } });
  nodeExpect(sheetRolls(proficient).find(r => r.key === 'skill:stealth').bonus).toBe(2 + 3);   // proficient: no half-proficiency on top
});
nodeTest('@quick advantage sources cancel as one pool: Rage with a condition no longer wins by order, and toggles are reported as consumed', () => {
  const both = roll(mk({ traits: ['rage'], active: { rage: true }, conditions: ['Poisoned'] }), ['check'], 'str');
  nodeExpect(both.terms[0].count).toBe(1); nodeExpect(both.notes[0].text).toBe('Advantage (Rage) and disadvantage (Poisoned) cancel: a straight roll');
  nodeExpect(roll(mk({ active: { adv: true } }), ['check'], 'dex').consumed).toEqual(['adv']);
  nodeExpect(roll(mk({ active: { adv: true, dis: true } }), ['save'], 'dex').consumed.sort()).toEqual(['adv', 'dis']);
  nodeExpect(roll(mk({ active: { adv: true } }), ['damage'], 'dex').consumed).toEqual([]);   // a damage roll does not use or clear it
  nodeExpect(roll(mk(), ['check'], 'dex').consumed).toEqual([]);
});
nodeTest('@quick effectsOf tags each effect with its source and evaluates formulas; static effects are told apart', () => {
  const fx = effectsOf(mk({ traits: ['alert', 'rage', 'nonexistent'] }));
  nodeExpect(fx.find(e => e.kind === 'bonus')).toMatchObject({ src: 'Alert', featureId: 'alert', amount: 5 });
  nodeExpect(isStatic(fx.find(e => e.kind === 'bonus'))).toBe(true); nodeExpect(isStatic(fx.find(e => e.kind === 'adv'))).toBe(false);
  nodeExpect(effectsOf(null)).toEqual([]);
});

import { test, expect } from './helpers/app.mjs';
test('the sheet number shows its parts, and a Bard sees Jack of All Trades in the figure it rolls', async ({ app, page }) => {
  await app.open({ seed: 4 });
  const id = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const i = o.create('Pip'); o.edit(i, { class: 'Bard', level: 5, stats: { dex: { base: 14 } }, traits: ['jack-of-all-trades'] }); return i; });
  await app.nav.openSheet();
  const row = page.locator('.ch-row[data-key="skill:stealth"] .ch-bonus'); await expect(row).toHaveText('+3'); await expect(row).toHaveAttribute('data-parts', /Dexterity modifier \+2, Jack of All Trades \+1/);
  await page.locator('.ch-row[data-key="skill:stealth"] .ch-zap').click();
  await expect.poll(() => app.run(pd => JSON.stringify(pd.bag.log.at(-1)))).toMatch(/Jack of All Trades/);
  const last = await app.run(pd => pd.bag.log.at(-1)); expect(Number(last.total)).toBeGreaterThanOrEqual(4);   // d20 (1+) + 3, not +4 (counted twice) and not +2
});
