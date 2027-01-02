// PD-413: what a character can cast right now, for the table's action palette. Pure: read from the sheet and the spell's own text; main.js wires it to window.__pd.spellsOf.
import { SHEETS, rulesOf, listedSpells, sheetRolls, slotsLeft, upcastOf, castingAbility } from './characters.js';
import { modOf } from './sheetmath.js';
import { spellAreaOf } from './hooks.js';

const ABN = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
/** Spells one foe saves against, by name: the text alone does not tell them from spells cast on a friend or an object. */
const ONE = new Set(['acid splash', 'poison spray', 'sacred flame', 'vicious mockery', 'animal friendship', 'charm person', 'suggestion', 'bestow curse', 'banishment', 'blight', 'phantasmal killer', 'dominate beast', 'dominate person']);
/** Spells that change the rolls of whoever they are on (MD-50): `many` = how many creatures at the spell's own level. */
const BOON = { bless: { boon: 'bless', many: 3, does: '+1d4 to attack rolls and saves' }, bane: { boon: 'bane', many: 3, save: 'cha', does: '−1d4 to attack rolls and saves' }, guidance: { boon: 'guidance', many: 1, does: '+1d4 to one ability check' },
  'shield of faith': { boon: 'shield-of-faith', many: 1, does: '+2 to AC' }, 'divine favor': { boon: 'divine-favor', many: 1, does: '+1d4 radiant damage with your weapons' }, "hunter's mark": { boon: 'hunters-mark', many: 1, foe: true, does: '+1d6 damage with your weapons on the one you mark' },
  // MD-207: on a failed save. `more` = one more for each slot level above its own, `only`, `not`, `wits`: whom it works on (src/table/spells.js takesTo)
  'hold person': { boon: 'hold-person', many: 1, more: true, save: 'wis', only: 'humanoid', does: 'paralyzes a humanoid' }, 'hold monster': { boon: 'hold-monster', many: 1, more: true, save: 'wis', not: ['undead'], does: 'paralyzes' }, 'hideous laughter': { boon: 'laughter', many: 1, save: 'wis', wits: -3, does: 'prone with laughter, no actions' },
  'blindness/deafness': { boon: 'blindness', many: 1, more: true, save: 'con', does: 'blinds' }, command: { boon: 'command', many: 1, more: true, save: 'wis', not: ['undead', 'beast', 'ooze', 'plant', 'construct'], does: 'grovel: prone on its next turn, which is lost' } };   // MD-203
/** MD-206: spells that hinder everybody in an area. What they leave is in src/table/boons.js; Sleep has no save: its dice are the hit points it can put to sleep. */
const HINDER = { entangle: { boon: 'entangle', shape: 'cube', size: 20, does: 'restrains whoever fails' }, 'faerie fire': { boon: 'faerie-fire', shape: 'cube', size: 20, does: 'attacks on whoever fails have advantage' },
  web: { boon: 'web', shape: 'cube', size: 20, does: 'restrains whoever fails' },
  sleep: { boon: 'sleep', shape: 'sphere', size: 20, dmg: '5d8', type: 'sleep', per: { n: 2, sides: 8, plus: 0 }, does: 'weakest first, for as many hit points as the dice say' } };
/** MD-235: spirits around whoever casts it (`around`: so many feet). The save is their foes', turn by turn (src/table/mire.js); an evil caster's are necrotic. */
const spiritsOf = ch => ({ boon: 'spirit-guardians', around: 15, many: 1, save: 'wis', dmg: '3d8', type: /evil/i.test(ch.alignment || '') ? 'necrotic' : 'radiant', half: true, per: { n: 1, sides: 8, plus: 0 }, does: 'spirits 15 ft around you slow your foes and hurt them on their turns' });
const boonOf = sp => BOON[sp.name.toLowerCase().replace(/’/g, "'")];
/** Every spell with a casting time of one action or bonus action that is ready to cast: [{id, name, level, time: 'action'|'bonus', range (feet; 0 = yourself), conc, ends, kind, ...}].
    kind: 'attack' (key: the attack row), 'heal' (dice), 'area' (shape, size, save, dc, dmg, type, half), 'save' (one target: save, dc, dmg, type, half), 'sure' (one target, no roll to hit: Magic Missile), 'boon' (boon, many, does, save and dc for Bane), 'other' (the DM says what it does; text).
    slots: the slot levels it can be cast with now; left: uses of an innate spell; per: {n, sides, plus}, what each higher slot level adds to the dice.
    Rules that count actions (MD-141) add: acts, or ways: [{acts, dmg}]; many (targets of a 'save'); only (the one kind of creature it hurts); saveName; unit ('rank' for 'level'). */
export function spellsOf(ch, ref, pools = []) {
  const own = ch && (SHEETS[rulesOf(ch)] || {}).spells; if (own) return own(ch, slotsLeft(ch));   // MD-141: rules with a spell list of their own
  if (!ch || !ref || !ref.spell) return [];
  const rows = sheetRolls(ch, ref), row = (k, id) => rows.find(r => r.key === k + id), left = slotsLeft(ch), ends = Object.keys(ch.active || {}).filter(k => k.startsWith('conc:')).map(k => k.slice(5))[0] || '', out = [];
  for (const e of listedSpells(ch)) {
    const sp = ref.spell(e.name); if (!sp || !(e.mode === 'known' || e.mode === 'always' || e.prepared || sp.level === 0)) continue;
    const time = /^1 bonus action/i.test(sp.castingTime || '') ? 'bonus' : /^1 action/i.test(sp.castingTime || '') ? 'action' : ''; if (!time) continue;   // a reaction or a long ritual is not a choice for this turn
    const t = String(sp.text || '').replace(/\s+/g, ' '), ft = /^(\d+)\s*f/i.exec(sp.range || ''), range = ft ? +ft[1] : /^touch/i.test(sp.range || '') ? 5 : 0;
    const atk = row('satk:', e.id), dc = row('sdc:', e.id), dmg = row('sdmg:', e.id), pool = e.innate && pools.find(p => p.id === e.innate.pool), uc = upcastOf(sp);
    const s = { id: e.id, name: sp.name, level: sp.level | 0, time, range, conc: !!sp.concentration, ends: sp.concentration ? ends : '', text: t, ...(e.innate ? { innate: e.innate.level, left: pool ? pool.left : 0, slots: [] } : { slots: sp.level ? left.map((n, i) => n > 0 && i + 1 >= sp.level ? i + 1 : 0).filter(Boolean) : [] }), ...(uc && !e.innate ? { per: uc } : {}) };
    const dice = dmg && dmg.terms && dmg.terms[0] ? `${dmg.terms[0].count}d${dmg.terms[0].sides}${dmg.bonus > 0 ? '+' + dmg.bonus : ''}` : '', type = (/\d+d\d+\s+(\w+)\s+damage/i.exec(t) || [])[1], hurt = dice && type ? { dmg: dice, type: type.toLowerCase(), half: /half as much|half the damage|half damage/i.test(t) } : {};
    const heal = row('sheal:', e.id), hm = /regains? (?:a number of )?hit points equal to (\d+d\d+) \+ your spellcasting ability modifier/i.exec(t), sv = /(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw/i.exec(t), area = spellAreaOf(sp, ch);
    if (atk && time === 'action' && /make a (?:ranged|melee) spell attack/i.test(t) && !sp.concentration) out.push({ ...s, kind: 'attack', key: atk.key, ...(hurt.dmg ? { dmg: hurt.dmg, type: hurt.type } : {}) });
    else if (/^magic missile$/i.test(sp.name)) out.push({ ...s, kind: 'sure', dmg: '3d4+3', type: 'force', per: { n: 1, sides: 4, plus: 1 } });   // every dart at one target
    else if (hm && (/^mass healing word$/i.test(sp.name) || !/up to six|creatures of your choice/i.test(t))) { const mod = heal ? heal.bonus : wordMod(rows, ch, sp); out.push({ ...s, kind: 'heal', dice: hm[1] + (mod > 0 ? '+' + mod : mod < 0 ? String(mod) : ''), ...(/^mass/i.test(sp.name) ? { many: 6 } : {}) }); }
    else if (HINDER[sp.name.toLowerCase()] && (dc || /^sleep$/i.test(sp.name))) out.push({ ...s, kind: 'area', ...HINDER[sp.name.toLowerCase()], ...(/^sleep$/i.test(sp.name) ? {} : { save: ABN[sv[1].toLowerCase()], dc: dc.dc }) });
    else if (dc && /^spirit guardians$/i.test(sp.name)) out.push({ ...s, kind: 'boon', ...spiritsOf(ch), dc: dc.dc });
    else if (boonOf(sp)) { const b = boonOf(sp); if (!b.save || dc) out.push({ ...s, kind: 'boon', ...b, ...(b.save ? { dc: dc.dc } : {}) }); else out.push({ ...s, kind: 'other' }); }
    else if (dc && area && area.save) out.push({ ...s, kind: 'area', shape: area.shape, size: area.size, save: area.save, dc: dc.dc, ...(/takes? \d+d\d+ \w+ damage on a fail|on a failed save,? [^.]{0,40}takes \d+d\d+/i.test(t) ? hurt : {}), ...(/pushed (\d+) feet away from you/i.test(t) ? { push: +/pushed (\d+) feet/i.exec(t)[1] } : {}) });
    else if (dc && sv && ONE.has(sp.name.toLowerCase())) out.push({ ...s, kind: 'save', save: ABN[sv[1].toLowerCase()], dc: dc.dc, ...(!/^phantasmal/i.test(sp.name) && /or (?:it )?takes? \d+d\d+|takes \d+d\d+ \w+ damage on a failed/i.test(t) ? hurt : {}) });
    else out.push({ ...s, kind: 'other', ...(atk && /^spiritual weapon$/i.test(sp.name) ? { blade: { key: atk.key, fly: 20, lasts: 10, more: '1d8', per: 2 } } : {}) });   // MD-197: a weapon of force: bots strike with it every turn (foecast.js); MD-213: 1d8 more for every two slot levels above the second
  }
  return out;
}
/** MD-293: Hellish Rebuke as this character can cast it now: {id, level, dc, dmg, innate?}, or null. A tiefling's own use goes before a slot; of the slots the lowest. */
export function rebukeOf(ch, ref, pools = []) {
  if (!ch || ch.form || (ch.hp && ch.hp.cur !== undefined && ch.hp.cur <= 0) || !ref || !ref.spell || (SHEETS[rulesOf(ch)] || {}).spells) return null;
  const sp = ref.spell('Hellish Rebuke'), rows = sp ? sheetRolls(ch, ref) : [], left = slotsLeft(ch), uc = sp && upcastOf(sp), out = [];
  for (const e of sp ? listedSpells(ch) : []) {
    if (!/^hellish rebuke$/i.test(e.name) || !(e.mode === 'known' || e.mode === 'always' || e.prepared || e.innate)) continue;
    const dc = rows.find(r => r.key === 'sdc:' + e.id), dmg = rows.find(r => r.key === 'sdmg:' + e.id), die = dmg && dmg.terms && dmg.terms[0]; if (!dc || !die) continue;
    if (e.innate) { if ((pools.find(p => p.id === e.innate.pool) || {}).left > 0) out.unshift({ id: e.id, level: e.innate.level, innate: true, dc: dc.dc, dmg: `${die.count}d${die.sides}` }); continue; }
    const level = left.findIndex(n => n > 0) + 1; if (level) out.push({ id: e.id, level, dc: dc.dc, dmg: `${die.count + (uc ? uc.n * (level - 1) : 0)}d${die.sides}` });
  }
  return out[0] || null;
}
/** The casting modifier for a healing spell the sheet has no healing row for (Healing Word): from the DC of any spell row, else worked out as the sheet does. */
const wordMod = (rows, ch, sp) => { const any = rows.find(r => /^s(atk|dc|heal):/.test(r.key)), ab = (castingAbility(ch) || {}).ab || (any && any.ability) || 'wis', life = ch.subclass && /life/i.test(String(ch.subclass)) && sp.level ? 2 + sp.level : 0; return modOf(ch, ab) + life; };
