// The second edition's answers for cards and the sheet head: AC, Speed, Perception, the three saves and the Class DC.
import { SHEETS, levelOf, levelUpReady, xpForNext, modOf, signed, saveBonus, skillBonus, skillLevel } from '../../characters.js';
import { acOf, speedOf, rows, refFor, classDc, armsRank, wears } from './sheet.js';
import { powers } from './heal.js';
import { stockOf, BED, priced, shop, carried } from './wares.js';
import { armor, slowBy } from './gear.js';
import { handsOf } from '../../weapons.js';
import { shopping } from '../shopping.js';
import { poolsOf } from '../../resources.js';

const identity = (level, species, cls) => ['Level ' + level, species, cls].filter(Boolean).join(' ');
const F = (id, label, short, value, more = {}) => ({ id, label, short, value: String(value), ...more });
const speed = c => Number.isInteger(c.speed) ? c.speed : speedOf(c);
const facts = c => { const a = acOf(c), S = SHEETS.pf2.saveNames;
  return [F('ac', 'Armor class', 'AC', a.ac, { why: `AC ${a.ac}${a.typed ? ' (set by hand)' : ' = ' + a.parts.map(p => `${p[0]} ${p[1]}`).join(' + ')}` }), F('speed', 'Speed in feet', 'Speed', speed(c)), F('perception', 'Perception', 'Perc', signed(skillBonus(c, 'perception'))),
    ...['con', 'dex', 'wis'].map(k => F(S[k].toLowerCase(), S[k] + ' save', S[k].slice(0, 4), signed(saveBonus(c, k)))), F('classdc', 'Class DC', 'DC', classDc(c))]; };
const progress = c => { const next = xpForNext(c), ready = levelUpReady(c), xp = c.xp || 0; return { value: String(xp), label: ready ? 'Level up' : next ? 'of ' + next : 'XP', text: !ready && next ? `${Math.max(0, next - xp)} XP to level ${levelOf(c) + 1}` : '', ready, next, dom: 'chxppill', name: 'XP' }; };
const down = c => c.hp && (c.hp.cur ?? c.hp.max) <= 0 ? 'Down' : '';
const dice = r => r.terms.map(t => `${t.count}d${t.sides}`).join('+') + (r.bonus ? signed(r.bonus) : '');
const attacks = (c, ref) => { const l = rows(c, ref); return l.filter(r => r.kind === 'ATTACK').map(a => ({ name: a.label.replace(/ attack$/, ''), hit: { key: a.key, text: signed(a.bonus) }, dmg: (d => d && { key: d.key, text: dice(d) })(l.find(r => r.key === a.key.replace('atk:', 'dmg:'))) })); };
const card = (c, ref) => { const a = attacks(c, ref)[0]; return { identity: identity(levelOf(c), c.species, c.class), facts: facts(c), down: down(c), attack: a ? `${a.name} ${a.hit.text}, ${a.dmg.text}` : '', pips: null, conditions: [...(c.conditions || [])], progress: progress(c), tags: levelUpReady(c) ? [{ text: 'Level up', due: true, act: 'levelup' }] : [], note: '' }; };
/** What found gear is judged by (src/gear.js): a shield counts half of what it gives when raised, armor they are not trained in or that takes more than 5 ft is no gain. */
const gear = {
  ac: c => { const a = acOf(c), w = (c.items || []).find(i => i.type === 'armor' && i.equipped), rec = w && armor(w.name); return { ac: a.ac + (handsOf(c, refFor({})).held.some(h => h.item.type === 'shield') ? 1 : 0), warnings: rec && !wears(c, rec) ? ['not trained'] : [], speed: slowBy(rec, modOf(c, 'str')) > 5 }; },
  trained: (c, rec) => armsRank(c, rec) > 0, sneaks: rec => !!(rec.agile || rec.finesse),
};
export default {
  shopping, stock: stockOf, bed: BED, priced, shop, carried, gear,
  known: true, dead: () => false, facts, card, ref: refFor, powers: c => powers(c, poolsOf(c)),
  /** What the table's card holds: {ac, speed}, and Medicine for whoever is trained in it (MD-153). */
  defense: c => ({ ac: acOf(c).ac, speed: speed(c), ...(skillLevel(c, 'medicine') ? { med: Math.max(1, skillBonus(c, 'medicine')) } : {}) }),
  publicCard: p => ({ identity: identity(p.level || 1, p.species, p.cls), facts: [p.ac != null && F('ac', 'Armor class', 'AC', p.ac), p.speed != null && F('speed', 'Speed in feet', 'Speed', p.speed), p.init != null && F('init', 'Initiative', 'Init', signed(p.init))].filter(Boolean), down: p.hp && p.hp.cur <= 0 ? 'Down' : '', conditions: [...(p.conds || [])] }),
  head: (c, ref) => ({ down: down(c), facts: facts(c), progress: progress(c), attacks: attacks(c, ref), abilities: SHEETS.pf2.abilities.map(a => ({ id: a, label: a[0].toUpperCase() + a.slice(1), value: modOf(c, a) ? signed(modOf(c, a)) : '0' })), advice: { armor: null, other: '' } }),
};
