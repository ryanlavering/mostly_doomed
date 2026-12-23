// Characters spike, stage 2: stat names in notation, resolveRoll and the Halfling Lucky trait.
import { test, expect } from './helpers/app.mjs';
import { test as nodeTest, expect as nodeExpect } from '@playwright/test';
import { resolveRoll, TRAITS } from '../src/traits.js';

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

test('@quick the notation box reads stat names only when a caller asks for them, and says what is missing otherwise', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => ({
    plain: pd.parseNotation('d20+dex+prof').error, strict: pd.parseNotation('d20+dex', true).error,
    asked: pd.parseNotation('d20+dex+prof+2-str', false, { stats: true }),
    adv: pd.parseNotation('d20adv+dex', false, { stats: true }).stats, group: pd.parseNotation('3x d20+wis', false, { stats: true }),
    noDice: pd.parseNotation('dex+prof', false, { stats: true }).error, dis: pd.parseNotation('d20dis+5').terms[0], bad: pd.parseNotation('d20+luck', false, { stats: true }).error,
    fmt: pd.fmtNotation(pd.parseNotation('d20+dex', false, { stats: true }).terms, 0),
  }));
  expect(r.plain).toBe('dex needs a character'); expect(r.strict).toBe('dex needs a character');
  expect(r.asked.terms).toEqual([{ count: 1, sides: 20 }]); expect(r.asked.mod).toBe(2); expect(r.asked.stats).toEqual([{ name: 'dex', sign: 1 }, { name: 'prof', sign: 1 }, { name: 'str', sign: -1 }]);
  expect(r.adv).toEqual([{ name: 'dex', sign: 1 }]); expect(r.group.group).toBe(3); expect(r.group.stats).toEqual([{ name: 'wis', sign: 1 }]);
  expect(r.noDice).toBe('Add at least one die'); expect(r.dis).toMatchObject({ count: 2, sides: 20, keep: { mode: 'l', n: 1 } });
  expect(r.bad).toBe(`Can't read "luck"`); expect(r.fmt).toBe('1d20');
});

test('Lucky end to end: Vex\'s 6d20+dex resolves to r1 and the real engine rerolls only natural 1s, showing 1→n in the log', async ({ shared: app }) => {
  let arrows = 0;
  for (const seed of [21, 22, 23, 24, 25, 26, 27, 28]) {
    await app.reset(seed);
    const r = await app.run(async pd => {
      const T = await import('/src/traits.js');
      const vex = { id: 'vex', name: 'Vex', level: 3, stats: { dex: { base: 14, bonus: 3 } }, traits: ['halfling-lucky'] };
      const res = T.resolveRoll(pd.parseNotation('6d20+dex', false, { stats: true }), vex, ['check']);
      const text = pd.fmtNotation(res.terms, res.mod, res.group);
      pd.state.autoReroll = true; pd.state.notation = text; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); pd.settleRoll();
      const e = pd.bag.log.at(-1); return { text, detail: e.detail, total: +e.total };
    });
    expect(r.text).toBe('6d20r1+3');
    const m = r.detail.match(/^6d20r1: (.+) = (\d+)  ·  \+3 = (\d+)$/); expect(m, r.detail).toBeTruthy();
    const dice = m[1].split('+'); const vals = dice.map(x => +x.split('→').at(-1));
    expect(vals.reduce((a, b) => a + b, 0) + 3).toBe(r.total); expect(+m[3]).toBe(r.total);
    for (const d of dice) if (d.includes('→')) { arrows++; expect(d.startsWith('1→')).toBe(true); }   // only a natural 1 is ever rerolled
  }
  expect(arrows).toBeGreaterThan(0);   // over 48 dice a 1 turns up
});

test('@quick rule traits: advantage on initiative, Alert +5, Jack of All Trades only on untrained skills, a shaped d20 is left alone', async () => {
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
