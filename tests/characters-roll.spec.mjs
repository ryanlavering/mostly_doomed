// Characters spike, stage 2: stat names in notation, resolveRoll and the Halfling Lucky trait.
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { resolveRoll, TRAITS } from '../src/traits.js';
import { createNotation } from '../src/notation.js';
import { range, mulberry32 } from '../src/rand.js';

const vex = { id: 'vex', name: 'Vex', level: 3, stats: { dex: { base: 14, bonus: 3 }, wis: 14 }, proficient: { skills: {}, saves: [] }, traits: ['halfling-lucky'] };
const d20 = [{ count: 1, sides: 20 }];

nodeTest('@quick stat names become numbers: d20+dex+prof for Vex is +5; a minus sign subtracts', () => {
  const r = resolveRoll({ terms: d20, mod: 0, stats: [{ name: 'dex', sign: 1 }, { name: 'prof', sign: 1 }] }, { ...vex, traits: [] });
  nodeExpect(r.mod).toBe(5); nodeExpect(r.applied).toEqual([{ name: 'dex', sign: 1, value: 3 }, { name: 'prof', sign: 1, value: 2 }]); nodeExpect(r.modText).toBe('+3 dex +2 prof');
  nodeExpect(resolveRoll({ terms: d20, mod: 2, stats: [{ name: 'wis', sign: -1 }] }, { ...vex, traits: [] }).mod).toBe(0);   // 2 - wis(+2)
  nodeExpect(resolveRoll({ terms: d20, mod: 0, stats: [{ name: 'level', sign: 1 }] }, { ...vex, traits: [] }).mod).toBe(3);
});

nodeTest('@quick a stat name with no character is an error, and so is a name that is not a stat', () => {
  nodeExpect(resolveRoll({ terms: d20, mod: 0, stats: [{ name: 'dex', sign: 1 }] }, null)).toEqual({ error: 'dex needs a character' });
  nodeExpect(resolveRoll({ terms: d20, mod: 0, stats: [{ name: 'luck', sign: 1 }] }, vex)).toEqual({ error: 'luck is not a stat' });
  nodeExpect(resolveRoll({ terms: d20, mod: 4 }, null)).toMatchObject({ mod: 4, applied: [], notes: [] });   // a plain roll needs no character
});

nodeTest('@quick Halfling Lucky rerolls a natural 1 on tagged d20 rolls only', () => {
  const lucky = tags => resolveRoll({ terms: d20, mod: 0 }, vex, tags);
  for (const tag of ['attack', 'check', 'save']) nodeExpect(lucky([tag]).terms[0].reroll).toEqual({ op: '=', v: 1 });
  nodeExpect(lucky([]).terms[0].reroll).toBeUndefined();          // no tags, no trait
  nodeExpect(lucky(['damage']).terms[0].reroll).toBeUndefined();  // a damage roll is not lucky
  nodeExpect(lucky(['check']).notes).toEqual([{ trait: 'halfling-lucky', name: 'Halfling Lucky', text: 'Lucky: a natural 1 is rerolled', reroll: true }]);
});

nodeTest('@quick Lucky touches only d20 terms, leaves existing rerolls alone, and works with advantage', () => {
  const mixed = [{ count: 1, sides: 20 }, { count: 2, sides: 6 }, { count: 1, sides: 20, reroll: { op: '<=', v: 2 } }];
  const r = resolveRoll({ terms: mixed, mod: 0 }, vex, ['attack']);
  nodeExpect(r.terms[0].reroll).toEqual({ op: '=', v: 1 }); nodeExpect(r.terms[1].reroll).toBeUndefined(); nodeExpect(r.terms[2].reroll).toEqual({ op: '<=', v: 2 });
  const adv = resolveRoll({ terms: [{ count: 2, sides: 20, keep: { mode: 'h', n: 1 } }], mod: 0 }, vex, ['attack']);
  nodeExpect(adv.terms[0]).toEqual({ count: 2, sides: 20, keep: { mode: 'h', n: 1 }, reroll: { op: '=', v: 1 } });
  const none = resolveRoll({ terms: [{ count: 2, sides: 6 }], mod: 0 }, vex, ['attack']);   // no d20: nothing to do, no note
  nodeExpect(none.notes).toEqual([]);
});

nodeTest('@quick resolving never changes the roll or the character; unknown trait ids are ignored; a character without traits rolls plain', () => {
  const roll = { terms: structuredClone(d20), mod: 1, stats: [{ name: 'dex', sign: 1 }] }, before = JSON.stringify([roll, vex]);
  resolveRoll(roll, vex, ['attack']);
  nodeExpect(JSON.stringify([roll, vex])).toBe(before);
  nodeExpect(resolveRoll({ terms: d20, mod: 0 }, { ...vex, traits: ['no-such-trait'] }, ['attack']).notes).toEqual([]);
  nodeExpect(resolveRoll({ terms: d20, mod: 0 }, { ...vex, traits: undefined }, ['attack']).terms).toEqual(d20);
  nodeExpect(Object.keys(TRAITS)).toEqual(['halfling-lucky', 'feral-instinct', 'rage', 'reckless-attack', 'unarmored-defense-barbarian', 'unarmored-defense-monk', 'style-archery', 'style-defense', 'style-dueling', 'style-gwf', 'style-protection', 'style-twf', 'disciple-of-life', 'empowered-evocation', 'alert', 'jack-of-all-trades']);
});

/* src/notation.js as src/game/host-lite.js sets it up: plain dice only */
const no = { error: 'Only plain dice here' };
const { parseNotation, fmtNotation, quickRoll } = createNotation({ SIDES: Object.fromEntries(range(2, 120).filter(n => n !== 100).map(n => [n, 'd' + n])), MAXDICE: 24, SIDE_LIST: () => '', nearSides: () => '', supported: () => range(2, 120), defaultVariant: () => null, resolveVariant: () => no, registerRound: () => {}, mappedTag: () => '',
  findDesign: () => null, strict: () => false, MAGIC_8_BODY: '', isMagic8: () => false, fmtFaces: () => '', parseFaceBlock: () => no, listError: () => null, dealError: () => null, dealTerms: terms => terms.map(() => null), faceName: () => '' });

nodeTest('@quick notation reads stat names only when a caller asks for them, and says what is missing otherwise', () => {
  const r = {
    plain: parseNotation('d20+dex+prof').error, strict: parseNotation('d20+dex', true).error,
    asked: parseNotation('d20+dex+prof+2-str', false, { stats: true }),
    adv: parseNotation('d20adv+dex', false, { stats: true }).stats, group: parseNotation('3x d20+wis', false, { stats: true }),
    noDice: parseNotation('dex+prof', false, { stats: true }).error, dis: parseNotation('d20dis+5').terms[0], bad: parseNotation('d20+luck', false, { stats: true }).error,
    fmt: fmtNotation(parseNotation('d20+dex', false, { stats: true }).terms, 0),
  };
  nodeExpect(r.plain).toBe('dex needs a character'); nodeExpect(r.strict).toBe('dex needs a character');
  nodeExpect(r.asked.terms).toEqual([{ count: 1, sides: 20 }]); nodeExpect(r.asked.mod).toBe(2); nodeExpect(r.asked.stats).toEqual([{ name: 'dex', sign: 1 }, { name: 'prof', sign: 1 }, { name: 'str', sign: -1 }]);
  nodeExpect(r.adv).toEqual([{ name: 'dex', sign: 1 }]); nodeExpect(r.group.group).toBe(3); nodeExpect(r.group.stats).toEqual([{ name: 'wis', sign: 1 }]);
  nodeExpect(r.noDice).toBe('Add at least one die'); nodeExpect(r.dis).toMatchObject({ count: 2, sides: 20, keep: { mode: 'l', n: 1 } });
  nodeExpect(r.bad).toBe(`Can't read "luck"`); nodeExpect(r.fmt).toBe('1d20');
});

nodeTest('@quick Lucky end to end: Vex\'s 6d20+dex resolves to r1 and only natural 1s are rolled again, shown as 1→n', () => {
  const hero = { id: 'vex', name: 'Vex', level: 3, stats: { dex: { base: 14, bonus: 3 } }, traits: ['halfling-lucky'] };
  let arrows = 0;
  for (const seed of [21, 22, 23, 24, 25, 26, 27, 28]) {
    const res = resolveRoll(parseNotation('6d20+dex', false, { stats: true }), hero, ['check']);
    nodeExpect(fmtNotation(res.terms, res.mod, res.group)).toBe('6d20r1+3');
    const r = quickRoll({ terms: res.terms, mod: res.mod }, mulberry32(seed));
    const m = r.detail.match(/^6d20r1: (.+) = (\d+)  ·  \+3$/); nodeExpect(m, r.detail).toBeTruthy();
    const dice = m[1].split('+'), vals = dice.map(x => +x.split('→').at(-1));
    nodeExpect(vals.reduce((a, b) => a + b, 0) + 3).toBe(r.total);
    for (const d of dice) if (d.includes('→')) { arrows++; nodeExpect(d.startsWith('1→')).toBe(true); }
  }
  nodeExpect(arrows).toBeGreaterThan(0);
});

nodeTest('@quick rule traits: advantage on initiative, Alert +5, Jack of All Trades only on untrained skills, a shaped d20 is left alone', async () => {
  const { sheetRolls } = await import('../src/characters.js');
  const bard = { id: 'b', name: 'B', level: 5, stats: { dex: { base: 14 } }, proficient: { skills: { stealth: 1 }, saves: [] }, traits: ['feral-instinct', 'alert', 'jack-of-all-trades'] };   // prof +3
  const rows = Object.fromEntries(sheetRolls(bard).map(r => [r.key, r]));
  const roll = r => resolveRoll({ terms: r.terms, mod: r.bonus, sheet: true }, bard, r.tags);   // v5.0: the row's number already holds Alert and Jack of All Trades; the roll only names them
  const init = roll(rows.init); nodeExpect(init.terms[0]).toMatchObject({ count: 2, sides: 20, keep: { mode: 'h', n: 1 } }); nodeExpect(init.mod).toBe(2 + 5); nodeExpect(init.notes.map(n => n.trait).sort()).toEqual(['alert', 'feral-instinct']);
  const untrained = roll(rows['skill:arcana']); nodeExpect(untrained.mod).toBe(0 + 1); nodeExpect(untrained.notes.map(n => n.trait)).toEqual(['jack-of-all-trades']);   // half of +3, rounded down
  nodeExpect(rows['skill:stealth'].tags).not.toContain('untrained'); nodeExpect(roll(rows['skill:stealth']).notes).toEqual([]);
  nodeExpect(roll(rows['save:dex']).notes).toEqual([]);
  const shaped = resolveRoll({ terms: [{ count: 2, sides: 20, keep: { mode: 'l', n: 1 } }], mod: 0 }, bard, ['initiative']); nodeExpect(shaped.terms[0].keep.mode).toBe('l');   // already has disadvantage: untouched
});
