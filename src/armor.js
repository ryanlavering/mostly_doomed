// v5.0 slice 4: armor-driven AC and armor effects on rolls (docs/design/v5-roll-features.md section 3). Pure: no DOM, no app state.
// acOf(ch, ref) is the one place AC is worked out; the sheet, the roll rows and (later) the table's public card all read it.
// ref = { armor(name) -> pack record or null }, the pack records look like { name, category: 'light'|'medium'|'heavy'|'shield', ac: '11 + Dex modifier', strength: 'Str 13', stealth: 'Disadvantage' }.
import { modOf, scoreOf } from './sheetmath.js';
import { evalFormula, effectsOf, ctxOf } from './effects.js';
import { handsOf } from './weapons.js';

/** Parse a pack `ac` string: '11 + Dex modifier' -> {base:11, dex:'full'}, '14 + Dex modifier (max 2)' -> {base:14, dex:2}, '16' -> {base:16, dex:0}, '+2' -> {shield:2}. null when it cannot be read. */
export function parseAc(s) {
  const t = String(s || '').trim(); let m;
  if ((m = /^\+(\d+)$/.exec(t))) return { shield: +m[1] };
  if ((m = /^(\d+)\s*\+\s*Dex modifier\s*\(max (\d+)\)$/i.exec(t))) return { base: +m[1], dex: +m[2] };
  if ((m = /^(\d+)\s*\+\s*Dex modifier$/i.exec(t))) return { base: +m[1], dex: 'full' };
  if ((m = /^(\d+)$/.exec(t))) return { base: +m[1], dex: 0 };
  return null;
}
/** The Str score a heavy armor asks for: 'Str 13' -> 13, '' -> 0. */
export const strNeeded = s => { const m = /Str\s*(\d+)/i.exec(String(s || '')); return m ? +m[1] : 0; };

/* Armor training by class (SRD 5.1). A class not listed (free-form characters) is taken as trained: nothing is flagged. */
const ALL = ['light', 'medium', 'heavy', 'shield'];
export const ARMOR_TRAINING = { barbarian: ['light', 'medium', 'shield'], bard: ['light'], cleric: ['light', 'medium', 'shield'], druid: ['light', 'medium', 'shield'], fighter: ALL, monk: [], paladin: ALL, ranger: ['light', 'medium', 'shield'], rogue: ['light'], sorcerer: [], warlock: ['light'], wizard: [], artificer: ['light', 'medium', 'shield'] };
export const trainedIn = (ch, category) => { const t = ARMOR_TRAINING[String((ch && ch.class) || '').trim().toLowerCase()]; return !t || t.includes(category); };

export const bonusOf = it => Number.isInteger(it.bonus) ? it.bonus : ((/\+\s*(\d)\b/.exec(it.name || '') || [])[1] | 0);
const lookup = (ref, name) => { if (!ref || !ref.armor) return null; const base = String(name || '').replace(/\s*\+\s*\d\b/, '').replace(/\s+armor$/i, '').trim(); return ref.armor(name) || ref.armor(base) || null; };

/** The armor and shield actually worn: the first equipped body armor and the first equipped shield that the pack knows. `unknown` lists worn ones it does not. */
export function wornOf(ch, ref) {
  let body = null, shield = null; const unknown = [], hands = handsOf(ch, ref), inHand = it => it.type !== 'shield' || !hands.carried.concat(hands.dropped).some(h => h.id === it.id);   // PD-365: a shield that does not fit in the two hands is carried, not worn
  for (const it of (ch && ch.items) || []) {
    if (!it.equipped || (it.type !== 'armor' && it.type !== 'shield')) continue;
    const rec = lookup(ref, it.name), p = rec ? parseAc(rec.ac) : null;
    if (!rec || !p) { unknown.push(it.name); continue; }
    if (it.type === 'shield' || p.shield) { if (!shield && inHand(it)) shield = { item: it, rec, value: p.shield || 2, bonus: bonusOf(it), category: 'shield' }; }
    else if (!body) body = { item: it, rec, parsed: p, bonus: bonusOf(it), category: rec.category || 'light' };
  }
  return { body, shield, unknown };
}

const gateHolds = (when, ch, worn) => {
  if (!when) return true; const cat = worn.body ? worn.body.category : 'none';
  for (const [k, v] of Object.entries(when)) {
    if (k === 'toggle') { if (!(ch.active && ch.active[v])) return false; }
    else if (k === 'armor') { if (!(v === 'any' ? cat !== 'none' : v === 'not-heavy' ? cat !== 'heavy' : v === cat)) return false; }
    else if (k === 'shield') { if ((v === 'none') === !!worn.shield) return false; }
    else return false;
  }
  return true;
};

/**
 * AC worked out from what is worn. Returns { ac, parts:[{src,value}], worked, typed, warnings:[], worn, speed } where
 *  - ac is what the sheet shows: a typed `ch.ac` wins (typed:true) and `worked` is what the gear gives;
 *  - parts answer "why": ['Chain mail 16', 'Shield +2', 'Defense +1'];
 *  - warnings are advisories (not trained, Str too low, armor the pack does not know);
 *  - speed is {penalty, src} for a Str requirement not met (advisory: typed speed still wins).
 */
export function acOf(ch, ref) {
  const worn = wornOf(ch, ref), ctx = ch ? ctxOf(ch) : {}, dex = ch ? modOf(ch, 'dex') : 0, fx = effectsOf(ch).filter(e => e.kind === 'ac'), warnings = [];
  let cands = [];   // each: {src, value, extra:[parts after the first]}
  if (worn.body) {
    const b = worn.body, p = b.parsed, d = p.dex === 'full' ? dex : p.dex === 0 ? 0 : Math.min(dex, p.dex);
    const parts = [{ src: b.item.name, value: p.base + b.bonus }]; if (d) parts.push({ src: 'Dexterity modifier', value: d });
    cands.push({ value: p.base + b.bonus + d, parts });
  } else {
    cands.push({ value: 10 + dex, parts: [{ src: 'Unarmored', value: 10 }, ...(dex ? [{ src: 'Dexterity modifier', value: dex }] : [])] });
    for (const e of fx) if (e.base && gateHolds(e.when, ch, worn)) { let v; try { v = evalFormula(e.base, ctx); } catch { continue; } cands.push({ value: v, parts: [{ src: e.src, value: v }] }); }
  }
  cands.sort((a, b) => b.value - a.value); const best = cands[0]; let ac = best.value; const parts = best.parts.map(x => ({ ...x }));
  if (worn.shield) { const v = worn.shield.value + worn.shield.bonus; ac += v; parts.push({ src: worn.shield.item.name, value: v }); }
  for (const e of fx) if (e.bonus !== undefined && gateHolds(e.when, ch, worn)) { let v; try { v = evalFormula(e.bonus, ctx); } catch { continue; } if (v) { ac += v; parts.push({ src: e.src, value: v }); } }
  for (const n of worn.unknown) warnings.push(`${n} is not in the pack, so its AC is not counted.`);
  { const un = [worn.body, worn.shield].filter(w => w && !trainedIn(ch, w.category)).map(w => w.item.name); if (un.length) warnings.push(`Not trained with ${un.join(' and ')}: disadvantage on Str and Dex rolls, no spellcasting.`); }
  let speed = null;
  if (worn.body) { const need = strNeeded(worn.body.rec.strength); if (need && scoreOf(ch, 'str') < need) { speed = { penalty: 10, src: `${worn.body.item.name} (Str ${need})` }; } }
  const typed = ch && Number.isInteger(ch.ac);
  return { ac: typed ? ch.ac : ac, worked: ac, typed: !!typed, parts, warnings, worn, speed };
}

/** Speed the character's features add (Fast Movement, Unarmored Movement): {bonus, parts:[{src,value}]}. A typed speed on the sheet still wins, so the caller adds this only to the species speed. */
export function speedBonusOf(ch, ref) {
  const worn = wornOf(ch, ref), ctx = ch ? ctxOf(ch) : {}, parts = []; let bonus = 0;
  for (const e of effectsOf(ch)) if (e.kind === 'speed' && e.value !== undefined && gateHolds(e.when, ch, worn)) { let v; try { v = evalFormula(e.value, ctx); } catch { continue; } if (v) { bonus += v; parts.push({ src: e.src, value: v }); } }
  return { bonus, parts };
}

/** Effects the worn armor puts on rolls, in the shape resolveRoll takes: stealth disadvantage, and no training. */
export function armorRollEffects(ch, ref, key = null) {
  const worn = wornOf(ch, ref), out = [];
  if (key === 'skill:stealth' && worn.body && /disadvantage/i.test(worn.body.rec.stealth || '')) out.push({ kind: 'dis', on: ['skill'], src: worn.body.item.name, featureId: 'armor', note: `${worn.body.item.name}: disadvantage on Stealth` });
  for (const w of [worn.body, worn.shield]) if (w && !trainedIn(ch, w.category)) out.push({ kind: 'dis', on: ['attack', 'check', 'save'], when: { ability: ['str', 'dex'] }, src: `${w.item.name} (not trained)`, featureId: 'armor', note: `${w.item.name}: not trained, disadvantage on Strength and Dexterity rolls` });
  return out;
}
