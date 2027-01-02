// D&D 5e's answers for cards and the sheet head. Every number comes from the rules' own functions.
import { stockOf, BED } from './wares.js';
import { shopping } from '../shopping.js';
import { worthOf, loadOf } from './goods.js';
import { listName } from '../../selling.js';
import { powersOf } from './powers.js';
import { formsFor, botForm, attackWords } from './shape.js';
import { nerveOf, heedOf } from './nerve.js';
import { settle } from './settle.js';
import { SHEETS, scoreOf, levelOf, levelUpReady, xpForNext, deathOf, deathText, speedOf, initiativeBonus, passivePerception, sheetRolls, slotMax, slotsUsed, casterKind, modOf, signed } from '../../characters.js';
import { acOf, speedBonusOf } from '../../armor.js';
import { choicesDue } from '../../rules.js';
import { cleanConds, speedAdvice } from '../../dmkit.js';

const identity = (level, species, cls) => ['Level ' + level, species, cls].filter(Boolean).join(' ');
const diceText = r => r.terms.map(t => `${t.count}d${t.sides}`).join('+') + (r.bonus ? signed(r.bonus) : '');
const mean = r => r ? r.terms.reduce((n, t) => n + t.count * (t.sides + 1) / 2, 0) + r.bonus : 0;
const speed = (c, ref) => speedOf(c) + (Number.isInteger(c.speed) ? 0 : speedBonusOf(c, ref).bonus);
/** 'Chain mail 16, Shield +2': the parts of a worked-out AC. */
const acParts = ac => ac.parts.map((p, i) => i ? `${p.src} ${signed(p.value)}` : `${p.src} ${p.value}`).join(', ');
const acWhy = ac => `AC ${ac.ac}${ac.typed ? ' (set by hand)' : ' = ' + acParts(ac)}`;
/** What goes into the speed: other ways of moving, bonuses and what takes from it. */
const speedWhy = (c, ref) => [c.moves, ...(Number.isInteger(c.speed) ? [] : speedBonusOf(c, ref).parts.map(x => `${x.src} +${x.value} ft`)), ...speedAdvice(c.conditions, c.exhaustion)].filter(Boolean).join(' · ');

/** Each attack with its damage row, when it has one. */
function attacksOf(c, ref) {
  const rows = sheetRolls(c, ref);
  return rows.filter(r => r.kind === 'ATTACK').map(a => {
    const spell = a.key.startsWith('satk:'), id = a.key.slice(a.key.indexOf(':') + 1);
    return { name: a.label.replace(/ (spell )?attack( \(.*\))?$/i, ''), hit: a, dmg: rows.find(r => r.kind === 'DAMAGE' && r.key === (spell ? 'sdmg:' : 'dmg:') + id) || null };
  });
}
/** The attack a card shows: the hardest hitting one that costs no spell slot (a weapon or a cantrip), else the hardest hitting one. */
function bestAttack(c, ref) {
  if (c.form) return attackWords(c.form)[0] || '';
  const all = attacksOf(c, ref), free = all.filter(a => !a.hit.spell && !a.hit.innate);
  const a = (free.length ? free : all).sort((x, y) => mean(y.dmg) - mean(x.dmg) || y.hit.bonus - x.hit.bonus)[0];
  return a ? `${a.name} ${signed(a.hit.bonus)}${a.dmg ? ', ' + diceText(a.dmg) : ''}` : '';
}

const FACT = {
  ac: value => ({ id: 'ac', label: 'Armor class', short: 'AC', value: String(value) }),
  speed: value => ({ id: 'speed', label: 'Speed in feet', short: 'Speed', value: String(value) }),
  init: value => ({ id: 'init', label: 'Initiative', short: 'Init', value: signed(value) }),
  passive: value => ({ id: 'passive', label: 'Passive Perception', short: 'Passive', value: String(value), head: false }),
};
function facts(c, ref) {
  const f = c.form, ac = f ? { ac: f.ac, typed: true, parts: [] } : acOf(c, ref);   // MD-52: in a beast's form, its AC and speed
  return [{ ...FACT.ac(ac.ac), why: f ? `AC ${f.ac}: ${f.name} form` : acWhy(ac) }, { ...FACT.speed(f ? f.speed : speed(c, ref)), why: f ? `${f.name} form` : speedWhy(c, ref) }, FACT.init(initiativeBonus(c)), FACT.passive(passivePerception(c))];
}
function down(c) {
  const s = deathOf(c);
  if (s.dead) return 'Dead';
  if (!c.hp || (c.hp.cur ?? c.hp.max) > 0) return '';
  return s.stable ? 'Stable' : s.s || s.f ? deathText(s) : 'Down';
}
function progress(c) {
  const next = xpForNext(c), ready = levelUpReady(c), xp = c.xp || 0;
  return { value: String(xp), label: ready ? 'Level up' : next ? 'of ' + next : 'XP', text: !ready && next ? `${Math.max(0, next - xp)} XP to level ${levelOf(c) + 1}` : '', ready, next, dom: 'chxppill', name: 'XP' };
}
function conditions(c) {
  const list = cleanConds(c.conditions).map(n => n === 'Exhausted' && c.exhaustion ? `${n} ${c.exhaustion}` : n);
  for (const k of Object.keys(c.active || {})) if (k.startsWith('conc:')) list.push('Concentrating: ' + k.slice(5));
  return list;
}
function pips(c) {
  const used = slotsUsed(c), groups = slotMax(c).map((n, i) => ({ id: i + 1, name: `level ${i + 1} spell slots`, n, left: n - used[i] })).filter(g => g.n);
  return groups.length ? { label: casterKind(c) === 'pact' ? 'Pact slots' : 'Slots', groups } : null;
}
function card(c, ref) {
  const tags = [], due = choicesDue(c).length;
  if (levelUpReady(c)) tags.push({ text: 'Level up', due: true, act: 'levelup' });
  if (due) tags.push({ text: `${due} choice${due > 1 ? 's' : ''} to make`, due: true, act: 'choices' });
  return { identity: identity(levelOf(c), c.species, c.class), facts: facts(c, ref), down: down(c), attack: bestAttack(c, ref), pips: pips(c), conditions: conditions(c), progress: progress(c), tags, note: '' };
}
function publicCard(p) {
  const list = [];
  if (p.ac != null) list.push(FACT.ac(p.ac));
  if (p.speed != null) list.push(FACT.speed(p.speed));
  if (p.init != null) list.push(FACT.init(p.init));
  if (p.pp != null) list.push(FACT.passive(p.pp));
  return { identity: identity(p.level || 1, p.species, p.cls), facts: list, down: p.hp && p.hp.cur <= 0 ? 'Down' : '', conditions: [...(p.conds || [])] };
}
/** What the gear says that the numbers do not: {armor: {text, worked} | null, other: text}. `worked` is offered when AC was typed by hand and differs. */
function advice(c, ref) {
  const ac = acOf(c, ref), differs = ac.typed && ac.worked !== ac.ac;
  const why = acParts(ac);
  const armor = differs || ac.warnings.length ? { text: [differs ? `AC ${ac.ac} is set by hand; your gear works out to ${ac.worked} (AC ${ac.worked} = ${why}).` : '', ...ac.warnings].filter(Boolean).join(' '), worked: differs ? ac.worked : null } : null;
  const other = speedAdvice(c.conditions, c.exhaustion); if (ac.speed) other.push(`${ac.speed.src}: speed is ${ac.speed.penalty} ft lower (set your speed by hand to apply it).`);
  if (c.moves) other.push(`Other movement: ${c.moves}.`);   // swim, fly: a phone has no tooltip
  return { armor, other: other.join(' ') };
}
function head(c, ref) {
  const roll = r => r && ({ key: r.key, text: r.kind === 'ATTACK' ? signed(r.bonus) : diceText(r) });
  return {
    down: down(c), facts: facts(c, ref).filter(f => f.head !== false), progress: progress(c),
    attacks: attacksOf(c, ref).map(a => ({ name: a.name, hit: roll(a.hit), dmg: roll(a.dmg) })),
    abilities: SHEETS['5e'].abilities.map(a => ({ id: a, label: a[0].toUpperCase() + a.slice(1), value: modOf(c, a) ? signed(modOf(c, a)) : '0' })),
    advice: advice(c, ref),
  };
}
/** MD-288: {has, most, of(item)} in pounds. */
function load(c, ref) { const std = n => { const l = listName(n).toLowerCase(); return ref && ref.shop ? ref.shop(l, 40).find(w => w.name.toLowerCase() === l) || null : null; }; return loadOf(c, scoreOf(c, 'str') || 10, std); }
export default { load, worth: worthOf, shopping, stock: stockOf, bed: BED, powers: powersOf, forms: formsFor, botForm, nerve: nerveOf, heed: heedOf, settle, known: true, dead: c => deathOf(c).dead, facts, card, publicCard, head };
