// The toy system's answers (TOY_SHEET, ?debug only): no armor, no slots, its own facts. It shows that cards and the sheet head draw what they are given.
import { SHEETS, levelOf, levelUpReady, xpForNext, initiativeBonus, skillBonus, modOf, signed } from '../../characters.js';

const identity = (level, species, cls) => ['Rank ' + level, species, cls].filter(Boolean).join(' ');
const init = value => ({ id: 'init', label: 'Initiative', short: 'Init', value: signed(value) });
const facts = c => [init(initiativeBonus(c)), { id: 'hauling', label: 'Hauling', short: 'Hauling', value: signed(skillBonus(c, 'hauling')) }, { id: 'hiding', label: 'Hiding', short: 'Hiding', value: signed(skillBonus(c, 'hiding')) }];
const progress = c => { const next = xpForNext(c), ready = levelUpReady(c), xp = c.xp || 0; return { value: String(xp), label: ready ? 'Rank up' : next ? 'of ' + next : 'Marks', text: !ready && next ? `${next - xp} marks to rank ${levelOf(c) + 1}` : '', ready, next, name: 'Marks' }; };
const card = c => ({ identity: identity(levelOf(c), c.species, c.class), facts: facts(c), down: c.hp && (c.hp.cur ?? c.hp.max) <= 0 ? 'Down' : '', attack: '', pips: null, conditions: [...(c.conditions || [])], progress: progress(c), tags: levelUpReady(c) ? [{ text: 'Rank up', due: true }] : [], note: '' });
export default {
  known: true, dead: () => false, facts, card,
  publicCard: p => ({ identity: identity(p.level || 1, p.species, p.cls), facts: p.init != null ? [init(p.init)] : [], down: p.hp && p.hp.cur <= 0 ? 'Down' : '', conditions: [...(p.conds || [])] }),
  head: c => ({ down: card(c).down, facts: facts(c), progress: progress(c), attacks: [], abilities: SHEETS.toy.abilities.map(a => ({ id: a, label: a[0].toUpperCase() + a.slice(1), value: modOf(c, a) ? signed(modOf(c, a)) : '0' })), advice: { armor: null, other: '' } }),
};
