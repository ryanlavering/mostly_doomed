// Characters spike, stage 1: the pure sheet maths and validation (src/characters.js). Node only, no page.
import { test, expect } from '@playwright/test';
import * as C from '../src/characters.js';

const vex = () => ({ id: 'vex', name: 'Vex', system: '5e', level: 3, xp: 1200, stats: { str: { base: 8 }, dex: { base: 14, bonus: 3 }, con: 12, int: 13, wis: 14, cha: 10 },
  proficient: { skills: { stealth: 2, perception: 1 }, saves: ['dex', 'int'] }, alignment: 'cg' });

test('@quick modifiers, proficiency and levels follow the 5e table', () => {
  expect([1, 8, 10, 11, 17, 20, 30].map(C.abilityMod)).toEqual([-5, -1, 0, 0, 3, 5, 10]);
  expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(C.profFor)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  expect([0, 299, 300, 899, 900, 2700, 355000, 9e6].map(x => C.levelForXp(x))).toEqual([1, 1, 2, 2, 3, 4, 20, 20]);
});

test('@quick scores accept a plain number (older files) or base plus bonus; missing means 10', () => {
  const ch = vex();
  expect(C.scoreOf(ch, 'dex')).toBe(17); expect(C.scoreOf(ch, 'con')).toBe(12); expect(C.scoreOf(ch, 'str')).toBe(8);
  expect(C.scoreOf({ id: 'a', stats: {} }, 'wis')).toBe(10); expect(C.scoreOf({ id: 'a' }, 'wis')).toBe(10);
  expect(C.modOf(ch, 'dex')).toBe(3);
});

test('@quick Vex: skills, saves, initiative and passive perception work out', () => {
  const ch = vex();
  expect(C.skillBonus(ch, 'stealth')).toBe(3 + 2 * 2);          // dex +3, expertise
  expect(C.skillBonus(ch, 'perception')).toBe(2 + 2);           // wis +2, proficient
  expect(C.skillBonus(ch, 'athletics')).toBe(-1);               // str -1, not proficient
  expect(C.saveBonus(ch, 'dex')).toBe(5); expect(C.saveBonus(ch, 'str')).toBe(-1);
  expect(C.initiativeBonus(ch)).toBe(3); expect(C.passivePerception(ch)).toBe(14);
  expect(C.profOf(ch)).toBe(2); expect(C.profOf({ ...ch, prof: 5 })).toBe(5);   // an explicit override wins
});

test('@quick stat names for rolls: abilities give the modifier, plus prof and level; anything else is not ours', () => {
  const ch = vex();
  expect(C.statValue(ch, 'dex')).toBe(3); expect(C.statValue(ch, 'prof')).toBe(2); expect(C.statValue(ch, 'level')).toBe(3);
  expect(C.statValue(ch, 'adv')).toBeNull(); expect(C.statValue(ch, 'dis')).toBeNull(); expect(C.statValue(ch, 'luck')).toBeNull();
  expect(C.STAT_NAMES).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha', 'prof', 'level']);
});

test('@quick level-up is ready when XP passes the next threshold', () => {
  expect(C.levelUpReady({ id: 'a', level: 3, xp: 2699 })).toBe(false);
  expect(C.levelUpReady({ id: 'a', level: 3, xp: 2700 })).toBe(true);
  expect(C.levelUpReady({ id: 'a', level: 20, xp: 9e6 })).toBe(false);
  expect(C.xpForNext({ id: 'a', level: 3 })).toBe(2700); expect(C.xpForNext({ id: 'a', level: 20 })).toBeNull();
});

test('@quick sheet rolls: initiative, 18 skills, 6 saves, unique keys, tags for traits, the character\'s design on the d20', () => {
  const rows = C.sheetRolls({ ...vex(), design: 'amethyst' });
  expect(rows).toHaveLength(31);
  expect(new Set(rows.map(r => r.key)).size).toBe(31);
  const by = k => rows.find(r => r.key === k);
  expect(by('skill:stealth')).toMatchObject({ kind: 'SKILL', label: 'Stealth', bonus: 7, tags: ['check', 'skill'] });
  expect(by('save:dex')).toMatchObject({ kind: 'SAVE', label: 'Dex save', bonus: 5, tags: ['save'] });
  expect(by('init')).toMatchObject({ kind: 'INIT', bonus: 3 });
  expect(by('skill:sleight of hand').label).toBe('Sleight Of Hand');
  for (const r of rows) expect(r.terms).toEqual([{ count: 1, sides: 20, design: 'amethyst' }]);
  expect(C.sheetRolls(vex())[0].terms).toEqual([{ count: 1, sides: 20 }]);   // no design set: the term has none
});

test('@quick an older file\'s character comes back byte for byte, nothing added', () => {
  const legacy = { id: 'vex', name: 'Vex', stats: { wis: 3 } };
  const r = C.normalizeCharacter(legacy);
  expect(r.character).toEqual(legacy); expect(r.dropped).toEqual([]);
  expect(C.normalizeCharacter({ name: 'No id' })).toBeNull(); expect(C.normalizeCharacter(null)).toBeNull(); expect(C.normalizeCharacter({ id: '' })).toBeNull();
});

test('@quick a full character survives validation unchanged; unknown fields are kept', () => {
  const full = { ...vex(), class: 'Rogue', hitDie: 8, ac: 15, hp: { cur: 24, max: 24 }, traits: ['halfling-lucky'], design: 'amethyst', backstory: 'x', notes: 'y', future: { a: 1 },
    items: [{ id: 'i1', name: 'Shortbow', type: 'ranged', uses: null, equipped: true }, { id: 'i2', name: 'Healing potion', type: 'potion', uses: 2, equipped: false, notes: 'Restores 2d4+2.' }] };
  const r = C.normalizeCharacter(full);
  expect(r.dropped).toEqual([]); expect(r.character).toEqual(full);
});

test('@quick a character of a rule set this version does not know is left exactly as it is', () => {
  const raw = { id: 'p1', name: 'Kyra', system: 'pathfinder', level: 25, hp: { max: 40, cur: 12 }, proficient: { skills: { occultism: 4 } }, dying: 2 };
  expect(C.normalizeCharacter(raw)).toEqual({ character: raw, dropped: [] });
});

test('@quick bad fields are dropped one by one with a reason; the rest is kept', () => {
  const r = C.normalizeCharacter({ id: 'x', name: 'X', level: 25, xp: -3, ac: 'high', hitDie: 7, alignment: 'zz', stats: { str: 99, dex: { base: 12 }, con: 'x' },
    hp: { max: 0 }, traits: ['halfling-lucky', 7, 'halfling-lucky'], proficient: { skills: { stealth: 2, flying: 1, arcana: 3 }, saves: ['dex', 'dex', 'luck'] }, system: 7 });   // a system that is not text; an unknown name is kept (rule-sets)
  const c = r.character;
  for (const k of ['level', 'xp', 'ac', 'hitDie', 'alignment', 'hp', 'system']) expect(c).not.toHaveProperty(k);
  expect(c.stats).toEqual({ dex: { base: 12 } });
  expect(c.traits).toEqual(['halfling-lucky']);
  expect(c.proficient).toEqual({ skills: { stealth: 2 }, saves: ['dex'] });
  expect(r.dropped.length).toBeGreaterThanOrEqual(10);
  expect(r.dropped.join('\n')).toMatch(/level must be 1 to 20/);
});

test('@quick items: unknown type becomes generic, duplicate ids and broken rows are dropped, caps apply', () => {
  const items = [{ id: 'a', name: 'Rope', type: 'rope', uses: 1, equipped: 1 }, { id: 'a', name: 'Dup', type: 'tool', uses: 1 }, { name: 'No id' }, 5, { id: 'b', name: 'Orb', type: 'jewelry', uses: -1 },
    { id: 'c', name: 'N'.repeat(200), type: 'food', uses: 3, notes: 'z'.repeat(3000) }];
  const r = C.normalizeCharacter({ id: 'x', name: 'X', items });
  expect(r.character.items.map(i => i.id)).toEqual(['a', 'b', 'c']);
  expect(r.character.items[0]).toEqual({ id: 'a', name: 'Rope', type: 'generic', uses: 1, equipped: true });
  expect(r.character.items[1].uses).toBe(0);   // a broken count reads as 0, never as unlimited
  expect(C.normalizeCharacter({ id: 'x', name: 'X', items: [{ id: 'k', name: 'Sword', type: 'melee' }] }).character.items[0].uses).toBeNull();   // a missing count means durable
  expect(r.character.items[2].name).toHaveLength(80); expect(r.character.items[2].notes).toHaveLength(2000);
});

test('@quick the log keeps the newest 1,000 entries, text fields are capped at 20,000', () => {
  const log = Array.from({ length: 1200 }, (_, i) => ({ id: 'e' + i, t: i, type: 'note', text: 'n' + i }));
  const r = C.normalizeCharacter({ id: 'x', name: 'X', log: [...log, { type: 5 }, null], backstory: 'b'.repeat(25000), notes: 7 });
  expect(r.character.log).toHaveLength(1000); expect(r.character.log[999].text).toBe('n1199'); expect(r.character.log[0].text).toBe('n200');
  expect(r.character.backstory).toHaveLength(20000); expect(r.character).not.toHaveProperty('notes');
});

test('@quick the item library dedupes by name (case blind), caps at 300, and fixes types', () => {
  const lib = C.normalizeItemLibrary([{ name: 'Healing potion', type: 'potion', uses: 2 }, { name: 'healing POTION', type: 'food' }, { name: '  ' }, { name: 'Rope', type: 'nope', uses: null }, 3,
    ...Array.from({ length: 400 }, (_, i) => ({ name: 'Thing ' + i }))]);
  expect(lib[0]).toEqual({ name: 'Healing potion', type: 'potion', uses: 2 });
  expect(lib[1]).toEqual({ name: 'Rope', type: 'generic', uses: null });
  expect(lib).toHaveLength(300); expect(C.normalizeItemLibrary('x')).toEqual([]);
});

test('@quick newCharacter starts at level 1 with ten in everything and nothing proficient', () => {
  const c = C.newCharacter('  Grix ');
  expect(c.name).toBe('Grix'); expect(c.level).toBe(1);
  for (const a of C.ABILITIES) expect(C.modOf(c, a)).toBe(0);
  expect(C.normalizeCharacter({ ...c, id: 'grix' }).dropped).toEqual([]);
  expect(C.newCharacter('').name).toBe('New character');
});
test('class rules: Fighter picks, background extras, saves, write-in class has none', async () => {
  const { classRules, proficiencyReport, CLASS_RULES } = await import('../src/characters.js');
  expect(Object.keys(CLASS_RULES).length).toBe(13);
  for (const [n, r] of Object.entries(CLASS_RULES)) { expect(r.saves.length, n).toBe(2); expect([6, 8, 10, 12]).toContain(r.die); }
  const f = classRules('fighter');
  expect(proficiencyReport(f, { athletics: 1, perception: 1 }, ['str', 'con']).problems).toEqual([]);
  expect(proficiencyReport(f, { athletics: 1, perception: 1, arcana: 1, history: 1 }, ['str', 'con']).problems).toEqual([]);   // history is on the list, arcana is one outside extra
  expect(proficiencyReport(f, { athletics: 1, perception: 1, arcana: 1, deception: 1, nature: 1 }, ['str', 'con']).problems.length).toBeGreaterThan(0);
  expect(proficiencyReport(f, { athletics: 1 }, ['str']).problems.join()).toContain('con');
  expect(classRules('Blood Hunter')).toBeNull();
});
test('@quick hp: damage and healing stay between 0 and max; levelUp adds die plus Con, never under 1, flags ASI levels', async () => {
  const C = await import('../src/characters.js');
  const c = { ...vex(), hitDie: 8, hp: { max: 24, cur: 10 }, level: 3, stats: { ...vex().stats, con: { base: 14 } } };   // Con 14 gives +2
  expect(C.changeHp(c, 'damage', 4)).toMatchObject({ ok: true, hp: { max: 24, cur: 6 }, change: -4 });
  expect(C.changeHp(c, 'damage', 99).hp.cur).toBe(0);
  expect(C.changeHp(c, 'heal', 99).hp.cur).toBe(24);
  expect(C.changeHp(c, 'set', 17).hp.cur).toBe(17);
  expect(C.changeHp(c, 'heal', -1).error).toBeTruthy(); expect(C.changeHp({ ...c, hp: undefined }, 'heal', 1).error).toBeTruthy();
  const r = C.levelUp(c, 6);   // d8 roll 6 + Con 2
  expect(r).toMatchObject({ ok: true, gain: 8, level: 4, asi: true, usedAverage: false }); expect(r.character.hp).toEqual({ max: 32, cur: 18 }); expect(r.character.level).toBe(4); expect(c.level).toBe(3);
  expect(C.levelUp(c, null)).toMatchObject({ gain: 7, usedAverage: true });   // average of d8 is 5, plus 2
  expect(C.levelUp({ ...c, level: 4 }, 1).asi).toBe(false);
  const weak = { ...c, stats: { ...c.stats, con: { base: 1 } } }; expect(C.levelUp(weak, 1).gain).toBe(1);   // -5 Con still gains at least 1
  expect(C.levelUp(c, 9).error).toBeTruthy(); expect(C.levelUp({ ...c, hitDie: undefined }, 4).error).toBeTruthy(); expect(C.levelUp({ ...c, level: 20 }, 4).error).toBeTruthy();
  expect(C.hpGuide(c)).toEqual({ first: 10, perLevel: 7, total: 10 + 2 * 7 });
});
test('@quick a second rules system is a SHEETS entry: ranks, a skill initiative and flat HP per level come from it, not from 5e', async () => {
  const C = await import('../src/characters.js');
  C.enableDebugSystems();
  try {
    const ch = { id: 't', name: 'T', system: 'toy', level: 2, stats: { dex: { base: 14 }, wis: { base: 12 }, int: 10 }, hp: { max: 8, cur: 8 }, proficient: { skills: { noticing: 3, fixing: 1 }, saves: ['wis'] } };
    expect(C.sheetRolls(ch).map(r => r.key)).toEqual(['init', 'skill:fixing', 'skill:hauling', 'skill:hiding', 'skill:noticing', 'ability:str', 'ability:dex', 'ability:con', 'ability:int', 'ability:wis', 'ability:cha', 'save:dex', 'save:wis']);   // only this system's skills and saves
    expect(C.rankMax(ch)).toBe(3);
    expect(C.skillBonus(ch, 'noticing')).toBe(1 + (2 + 6));   // wis +1, master: level 2 + 2*3
    expect(C.skillBonus(ch, 'fixing')).toBe(0 + (2 + 2));     // int +0, trained: level 2 + 2
    expect(C.skillBonus(ch, 'hiding')).toBe(2);               // untrained: just Dex
    const init = C.sheetRolls(ch)[0]; expect(init.label).toBe('Initiative (Noticing)'); expect(init.bonus).toBe(C.skillBonus(ch, 'noticing'));   // initiative rolls a skill
    expect(C.saveBonus(ch, 'wis')).toBe(1 + (2 + 2));         // a proficient save is a rank-1 bonus in this system
    expect(C.classRules('tinker', 'toy')).toMatchObject({ die: 6, extraSkills: 0 }); expect(C.classRules('Fighter', 'toy')).toBeNull();
    expect(C.levelUp(ch)).toMatchObject({ gain: 6 + 2, level: 3, flat: true });   // flat 6 plus HP ability (dex +2), no roll
    expect(C.hpGuide(ch)).toMatchObject({ perLevel: 8, total: 16 });
    expect(C.levelUp({ ...ch, level: 4 }).error).toBeTruthy();   // this system stops at level 4
    expect(C.normalizeCharacter(ch).dropped).toEqual([]);
    expect(C.normalizeCharacter({ ...ch, proficient: { skills: { fixing: 4 }, saves: [] } }).dropped.length).toBe(1);   // rank 4 does not exist here
    expect(C.skillBonus({ id: 'a', level: 1, stats: {}, proficient: { skills: { stealth: 2 } } }, 'stealth')).toBe(0 + 2 * 2);   // 5e unchanged
  } finally { delete C.SHEETS.toy; }
});

test('@quick applyAsi: +2 to one or +1 to two, base capped at 20, input unchanged', async () => {
  const c = { id: 'a', level: 4, stats: { str: { base: 15, bonus: 1 }, dex: 19, con: 12 } };
  const a = C.applyAsi(c, { str: 2 }); expect(a.character.stats.str).toEqual({ base: 17, bonus: 1 }); expect(a.changes).toEqual(['STR +2']); expect(c.stats.str.base).toBe(15);
  expect(C.applyAsi(c, { dex: 1, con: 1 }).character.stats).toMatchObject({ dex: 20, con: 13 });
  expect(C.applyAsi(c, { dex: 2 }).error).toMatch(/20/); expect(C.applyAsi(c, { str: 1 }).error).toBeTruthy(); expect(C.applyAsi(c, { zzz: 2 }).error).toBeTruthy(); expect(C.applyAsi(c, {}).error).toBeTruthy();
});
