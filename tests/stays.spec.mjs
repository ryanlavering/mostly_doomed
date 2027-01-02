// MD-258 (docs/design/lent-characters.md): what a lent hero brings home.
import { test, expect } from './helpers/app.mjs';
import { differenceOf, applyTo, dreamt } from '../src/stays.js';
import { normalizeCharacter } from '../src/characters.js';
import { purseCopper, cleanPurse } from '../src/economy.js';
import { mulberry32 } from '../src/rand.js';

const copy = x => JSON.parse(JSON.stringify(x)), cp = c => purseCopper(cleanPurse(c.purse)), ids = l => l.map(x => x.id), item = (id, name, uses = null, more = {}) => ({ id, name, type: 'generic', uses, equipped: false, ...more });
const NEEGA = { id: 'neega', name: 'Neega', system: '5e', class: 'Fighter', level: 5, xp: 7000, hp: { max: 44, cur: 20 }, stats: { str: { base: 16 }, con: 14 }, proficient: { skills: { athletics: 1 }, saves: ['str'] }, traits: [], purse: { gp: 120 }, notes: 'mine', conditions: ['Poisoned'],
  items: [item('p', 'Potion of healing', 3, { type: 'potion' }), item('s', 'Shield', null, { type: 'shield', equipped: true }), item('w', 'Wand of webs', 7, { recharge: 'long', usesMax: 7 })], log: [] };
const change = (c, f) => { const o = copy(c); f(o); return o; }, home = (c, lines, on) => applyTo(c, lines, on).sheet;
const COAST = change(NEEGA, c => { c.xp += 2500; c.purse.gp += 300; c.items[0].uses = 1; c.items[2].uses = 2; c.items.push(item('b', 'Longbow +1', null, { equipped: true, attuned: true })); c.hp.cur = 3; c.notes = 'x'; c.conditions = []; });
const MARSH = change(NEEGA, c => { c.xp += 5200; c.purse.gp -= 100; c.items[0].uses = 1; c.items.splice(1, 1); });

test('@quick the example of the design: two tables add up, in either order; wounds, notes, looks and things that recharge stay as they are at home', () => {
  const a = differenceOf(NEEGA, COAST), b = differenceOf(NEEGA, MARSH); expect(ids(a)).toEqual(['xp', 'coins', 'found', 'used']); expect(a.map(l => l.text)).toEqual(['2,500 XP', '300 gp earned', 'Found: Longbow +1', 'Used up or gone: Potion of healing ×2']); expect(b.map(l => l.text)).toEqual(['5,200 XP', '100 gp spent', 'Used up or gone: Potion of healing ×2, Shield']);
  const one = applyTo(NEEGA, a), two = applyTo(one.sheet, b), other = home(home(NEEGA, b), a);
  expect(two.sheet).toMatchObject({ xp: 14700, level: 5, purse: { gp: 320 }, hp: { max: 44, cur: 20 }, notes: 'mine', conditions: ['Poisoned'] }); expect(two.sheet.items.map(i => [i.name, i.uses, i.equipped, i.attuned])).toEqual([['Wand of webs', 7, false, undefined], ['Longbow +1', null, false, undefined]]); expect(two.notes).toEqual(['Potion of healing: only 1 left at home.']);
  expect(other).toEqual(two.sheet); expect(NEEGA.xp).toBe(7000); expect(normalizeCharacter(two.sheet).dropped).toEqual([]);
});
test('@quick nothing new: no lines; settled once: nothing the second time; unticked lines change nothing', () => {
  expect(differenceOf(NEEGA, change(NEEGA, c => { c.hp.cur = 1; c.slots = { used: { 1: 2 } }; c.items[1].equipped = false; c.items[2].uses = 0; c.name = 'N'; c.backstory = 'b'; }))).toEqual([]); expect(differenceOf(COAST, COAST)).toEqual([]);
  const a = differenceOf(NEEGA, COAST); expect(home(NEEGA, a, [])).toEqual(NEEGA); const only = home(NEEGA, a, ['found']); expect({ ...only, items: 0 }).toEqual({ ...NEEGA, items: 0 }); expect(only.items).toHaveLength(4);
});
test('@quick an older save of the table: what came home already is taken off, and losses are left out', () => {
  const again = change(NEEGA, c => { c.xp += 3000; c.purse.gp = 5; c.items = [item('b', 'Longbow +1'), item('r', 'Ring')]; }), l = differenceOf(NEEGA, again, { xp: 2500, ids: ['b'] }); expect(l.map(x => x.text)).toEqual(['500 XP', 'Found: Ring']);
  expect(differenceOf(NEEGA, change(NEEGA, c => { c.xp += 10; c.purse = {}; c.items = []; }), { xp: 2500, ids: [] })).toEqual([]);
});
test('@quick a level comes with what was chosen for it; when home has levelled meanwhile only the XP comes', () => {
  const up = change(NEEGA, c => { c.level = 6; c.xp = 14100; c.hp.max = 53; c.stats.str.base = 18; c.stats.con = 15; c.subclass = 'Champion'; c.proficient.skills.perception = 1; c.spells = [{ name: 'Shield', level: 1 }]; }), l = differenceOf(NEEGA, up);
  expect(l.find(x => x.id === 'level').text).toBe('Level 5 → 6: +9 HP, STR +2, CON +1, Champion, perception, Shield'); expect(home(NEEGA, l)).toMatchObject({ level: 6, xp: 14100, hp: { max: 53, cur: 29 }, stats: { str: { base: 18 }, con: 15 }, subclass: 'Champion', proficient: { skills: { athletics: 1, perception: 1 }, saves: ['str'] }, spells: [{ name: 'Shield', level: 1 }] });
  const mine = change(NEEGA, c => { c.level = 6; c.hp.max = 50; }), r = applyTo(mine, l); expect(r.sheet).toMatchObject({ level: 6, hp: { max: 50, cur: 20 }, xp: 14100, stats: NEEGA.stats }); expect(r.sheet.subclass).toBeUndefined(); expect(r.notes).toEqual(['Level 6: already chosen at home.']);
  const given = differenceOf(NEEGA, change(NEEGA, c => { c.level = 7; })); expect(home(NEEGA, given)).toMatchObject({ level: 7, xp: 23000 }); expect(home(NEEGA, l, ['level']).xp, 'the XP was left there').toBe(7000);
  expect(home(NEEGA, differenceOf(NEEGA, change(NEEGA, c => { c.spells = [{ name: 'Light', level: 0 }]; }))).spells).toEqual([{ name: 'Light', level: 0 }]);
});
test('@quick what is no longer there cannot go: no debts, no minus; two things with one id are both kept; 0 HP at home stays 0', () => {
  const b = differenceOf(NEEGA, MARSH), r = applyTo(change(NEEGA, c => { c.purse = { gp: 20 }; c.items = []; }), b); expect(cp(r.sheet)).toBe(0); expect(r.notes).toEqual(['There were fewer coins at home than were spent.', 'Potion of healing: already gone.', 'Shield: already gone.']); expect(r.sheet.items).toEqual([]);
  const more = change(NEEGA, c => { c.items[0].uses = 5; }); expect(home(NEEGA, differenceOf(NEEGA, more)).items[0].uses).toBe(5); expect(home(change(NEEGA, c => { c.items[0].uses = 9; }), b).items[0].uses).toBe(7);
  const clash = home(change(NEEGA, c => { c.items.push(item('b', 'Boots')); }), differenceOf(NEEGA, COAST)).items; expect(clash.filter(i => /^b/.test(i.id)).map(i => [i.id, i.name])).toEqual([['b', 'Boots'], ['b-2', 'Longbow +1']]);
  expect(home(change(NEEGA, c => { c.hp.cur = 0; }), differenceOf(NEEGA, change(NEEGA, c => { c.level = 6; c.hp.max = 50; }))).hp).toEqual({ max: 50, cur: 0 });
});
test('@quick who is dead there only dreamt it', () => { expect(dreamt(NEEGA)).toBe(false); expect(dreamt(NEEGA, true)).toBe(true); expect(dreamt({ ...NEEGA, death: { s: 0, f: 3 } })).toBe(true); });
test('@quick 2,000 pairs of stays: either order gives the same XP, coins and things, never below nothing, and always a sound sheet', () => {
  const rng = mulberry32(258), R = n => Math.floor(rng() * n); let n = 0;
  const live = tag => change(NEEGA, c => { c.xp += R(9000); c.purse = { gp: R(300), sp: R(30), pp: R(2) }; c.items[0].uses = 1 + R(5); if (R(2)) c.items.splice(R(c.items.length), 1); for (let i = R(4); i > 0; i--) c.items.push(item(tag + i, 'Thing ' + R(5), R(2) ? 1 + R(4) : null)); });
  const sum = c => ({ xp: c.xp, cp: cp(c), items: (c.items || []).map(i => `${i.name}/${i.uses}`).sort() });
  for (let k = 0; k < 2000; k++) { const a = differenceOf(NEEGA, live('a')), b = differenceOf(NEEGA, live('b')), x = home(home(NEEGA, a), b), y = home(home(NEEGA, b), a); expect(sum(x)).toEqual(sum(y)); expect(cp(x)).toBeGreaterThanOrEqual(0); if (normalizeCharacter(x).dropped.length || x.items.some(i => i.uses !== null && i.uses < 1)) n++; }
  expect(n).toBe(0);
});
