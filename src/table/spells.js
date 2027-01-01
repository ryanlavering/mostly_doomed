/* PD-413: casting from the palette. Rules only (no DOM). What a character can cast comes from the sheet (host spellsOf); here is what a spell costs, whom it reaches, and what is told.
   g/cast = the action or bonus action is spent and the table is told; g/tpl then shows who is hit and takes the saves, and g/tpldmg the damage roll. */
import { rulesetOfTable } from '../rulesets/table.js';
import { gap, clear, distOf } from './range.js';
import { deadTag } from './dead.js';
import { tell } from './events.js';
import { payActs, boonsOf } from './powers.js';
import { markMoves } from './boons.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v), out = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
const nameOf = (g, k) => k[0] === 'c' ? (((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || '?') + deadTag(g, k) : k.slice(2);
/** What a spell calls the level of its slot. */
export const unitOf = s => s.unit || 'level';
export const kindOf = (pd, k) => ((pd && pd.monsterInfo && pd.monsterInfo(k.slice(2).replace(/\s+\d+$/, ''))) || {}).kind;
/** Can this spell do anything to that monster? `only` = the one kind it works on, `not` = the kinds it leaves alone, `wits` = the mind it needs (a modifier). What this device does not know of it spares nobody. */
export function takesTo(s, pd, k) {
  if (!s.only && !s.not && s.wits === undefined) return true; const i = (pd && pd.monsterInfo && pd.monsterInfo(k.slice(2).replace(/\s+\d+$/, ''))) || {};
  return (!s.only || i.kind === s.only) && !(s.not || []).includes(i.kind) && !(s.wits !== undefined && i.mods && i.mods.int < s.wits);
}
export const ONE_SPELL = 'After a bonus action spell, only a cantrip can use your action.';
/** Why the turn has no room for this spell, or ''. SRD: with a spell cast as a bonus action, the only other spell that turn is a cantrip with the action. */
export function turnWhy(u, s) {
  u = u || {}; if (s.time === 'bonus') return u.bonus ? 'Your bonus action is used this turn.' : u.leveled ? 'You cast a spell of 1st level or higher this turn.' : '';
  return u.action ? 'Your action is used this turn.' : u.bspell && s.level > 0 ? ONE_SPELL : '';
}
const friendly = s => s.kind === 'heal' || (s.kind === 'boon' && (!s.save || s.around) && !s.foe);
/** MD-235: what g/boon has to know of a spell that hurts whoever comes near its caster, cast with a slot of level `at`. */
export const auraWith = (s, at) => s.around ? {dc: s.dc, dmg: diceAt(s.dmg, s, at), type: s.type} : {};
/** How many a spell for several reaches, cast with a slot of level `at`: one more for each level above its own. */
export const manyAt = (s, at) => (s.many || 1) + ((s.many > 1 || s.more) && s.level && s.kind !== 'heal' ? Math.max(0, (at || s.level) - s.level) : 0);
/** Whom it can be cast on: [{k, d}], nearest first. Healing reaches friends, the fallen (not the dead) and yourself; a spell to be saved against reaches foes. A wall or a closed door is in the way of both. */
export function spellTargets(g, key, s, pd = null) {   // pd: for a spell that hurts one kind of creature only
  const here = g.pos[key]; if (!here || !['heal', 'save', 'sure', 'boon', 'attack'].includes(s.kind)) return [];
  const heal = friendly(s), dead = k => s.kind === 'boon' ? out(g, k) : g.dying && g.dying[k] && g.dying[k].st === 'dead';
  return Object.keys(g.pos).filter(k => heal ? k[0] !== 'm' && !dead(k) : k[0] === 'm' && !out(g, k) && (s.among ? s.among.includes(k) : takesTo(s, pd, k))).map(k => ({k, d: k === key ? 0 : gap(here, g.pos[k], distOf(g))})).filter(x => x.k === key || (x.d <= s.range && (!g.map || clear(g.map, here, g.pos[x.k], distOf(g))))).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1));
}
/** Why it cannot be cast now, or ''. */
export function spellWhy(g, key, s, pd = null) {
  const u = (g.enc && g.enc.acts && g.enc.acts[key]) || {}, t = turnWhy(u, s); if (t) return s.acts ? rulesetOfTable(g).turn.SAYS.spent || t : t;
  if (s.acts && g.enc && !payActs(g, key, s.acts)) return `Takes ${s.acts} actions.`;
  if ((s.boon === 'blessing' || s.around) && (boonsOf(g, key).spells || {})[s.boon]) return 'It is still on.';
  if (s.boon === 'hunters-mark' && markMoves(g, key) ? false : s.innate ? s.left < 1 : s.level > 0 && !s.slots.length) return s.innate ? 'Used until a long rest.' : `No ${unitOf(s)} ${s.level} slot left.`;
  if (!(['heal', 'save', 'sure', 'boon'].includes(s.kind) || (s.kind === 'attack' && s.acts)) || spellTargets(g, key, s, pd).length) return '';
  if (s.only && spellTargets(g, key, { ...s, only: '' }).length) return s.boon ? `It works only on a ${s.only}.` : `It hurts only the ${s.only}.`; if ((s.not || s.wits !== undefined) && spellTargets(g, key, { ...s, not: undefined, wits: undefined, among: undefined }).length) return 'It does nothing to those within reach.';
  const near = g.pos[key] && Object.keys(g.pos).some(k => (k[0] === 'm') === !friendly(s) && !out(g, k) && gap(g.pos[key], g.pos[k], distOf(g)) <= s.range);
  return near ? 'No clear line: a wall or a closed door is in the way.' : `Nobody within ${s.range} ft.`;
}
/** The dice of a spell cast with a slot of level `at`: "3d6" at level 1 is "4d6" at level 2. */
export function diceAt(expr, s, at) {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(expr || '')), up = s.per && s.level > 0 ? Math.max(0, (at || s.level) - s.level) : 0; if (!m || !up || s.per.sides !== +m[2]) return expr || '';
  const plus = +(m[3] || 0) + up * (s.per.plus || 0); return `${+m[1] + up * s.per.n}d${m[2]}${plus > 0 ? '+' + plus : plus < 0 ? plus : ''}`;
}
/** Is the point (a grid corner) where an area starts within reach? A spell from yourself starts at your own square. */
export function originOk(p, s, x, y) {
  const n = p.sz || 1, dx = Math.max(p.x - x, 0, x - (p.x + n)), dy = Math.max(p.y - y, 0, y - (p.y + n)); return Math.max(dx, dy) * 5 <= s.range;
}
/** What the dice of a spell are: "fire damage", or the hit points Sleep reaches (MD-206). */
export const harmWord = x => x.boon === 'sleep' ? 'hit points of sleep' : `${x.type} damage`;
export const costText = s => `${s.level ? (s.innate ? 'once per long rest' : `${unitOf(s)} ${s.level}`) : 'cantrip'}${s.ways ? `, ${s.ways[0].acts} to ${s.ways.at(-1).acts} actions` : s.acts ? `, ${s.acts} actions` : ''}${s.time === 'bonus' ? ', bonus action' : ''}${s.conc ? ', concentration' : ''}`;

export function reduceSpells(g, op, ctx, h) {   // h: {dm, owns, active}
  const d = isObj(op.d) ? op.d : {}, e = g.enc, key = typeof d.key === 'string' ? d.key : '';
  switch (op.k) {
    case 'g/cast': {
      const name = typeof d.name === 'string' ? d.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '', s = {time: d.time === 'bonus' ? 'bonus' : 'action', level: Number.isInteger(d.level) && d.level >= 0 && d.level <= 9 ? d.level : -1};
      if (!name || s.level < 0 || !e || e.phase !== 'combat' || e.defeat || !g.pos[key] || out(g, key) || h.active(g) !== key || !(op.a === h.dm || h.owns(g, op.a, key))) return g;
      const u = e.acts[key] || {action: false, bonus: false}; if (turnWhy(u, s)) return g;
      const paid = d.acts === undefined ? null : Number.isInteger(d.acts) && d.acts >= 1 && d.acts <= 3 && payActs(g, key, d.acts); if (d.acts !== undefined && !paid) return g;   // MD-141: as many actions as it takes
      const on = typeof d.on === 'string' && g.pos[d.on] ? d.on : '', heal = Number.isInteger(d.heal) && d.heal >= 0 && d.heal < 1000 && on, slot = s.level && !d.innate ? ` (${paid ? 'rank' : 'level'} ${s.level} slot)` : '';
      const breath = d.breath === true && key[0] === 'm', text = breath ? `${nameOf(g, key)} uses ${name}.` : `${nameOf(g, key)} casts ${name}${on ? ` on ${on === key ? 'themselves' : nameOf(g, on)}` : ''}${slot}${heal ? `: ${d.heal} HP healed` : ''}.`;
      // PD-459: a heal that is told with the cast is a healing line, anything else a spell line
      const ev = breath ? {k: 'power', a: key, w: `uses ${name}`} : heal ? {k: 'heal', a: key, t: on, n: d.heal, x: `${name}${slot}`} : {k: 'spell', a: key, ...(on && on !== key ? {t: on} : {}), w: name, x: slot.replace(/^ \(|\)$/g, '')};
      return {...tell(g, text, ev), enc: {...e, acts: {...e.acts, [key]: paid || {...u, [s.time]: true, ...(s.time === 'bonus' ? {bspell: true} : s.level ? {leveled: true} : {})}}}};
    }
    case 'g/tplhit': {   // PD-465: one creature has had its share of an area that resolves itself; marked before it is applied, so it lands once. The last one takes the template away
      const x = (g.tpl || []).find(t => t.id === d.id); if (!x || !x.auto || op.a !== h.dm || !x.hits.includes(key) || (x.done || []).includes(key) || (x.save && x.saves[key] === undefined) || (x.dmg && x.n === undefined && !(x.save && !x.half && x.saves[key] === true))) return g;   // MD-88: saved against a spell without half damage: nothing, whatever is rolled
      const done = [...(x.done || []), key];
      g = befell(g, x, key);
      return {...g, tpl: x.hits.every(k => done.includes(k)) ? g.tpl.filter(t => t !== x) : g.tpl.map(t => t === x ? {...t, done} : t)};
    }
    case 'g/tpldmg': {   // the damage of a spell on the table, rolled once by its caster or the DM
      const x = (g.tpl || []).find(t => t.id === d.id); if (!x || !x.dmg || x.n !== undefined || !Number.isInteger(d.n) || d.n < 0 || d.n > 999 || !(op.a === h.dm || op.a === x.a || (x.by && h.owns(g, op.a, x.by)))) return g;
      return tell({...g, tpl: g.tpl.map(t => t === x ? {...t, n: d.n} : t)}, `${x.spell}: ${d.n} ${harmWord(x)} rolled (${x.dmg}).`, {k: 'roll', ...(x.by ? {a: x.by} : {}), n: d.n, w: x.boon === 'sleep' ? x.spell : `${x.spell} damage`, x: `${x.dmg} ${x.type}`});
    }
    default: return undefined;
  }
}
/** MD-239, MD-240: who fails the save of a trap falls, or is snared: what comes of it is for onward.js and traps.js. */
export function befell(g, x, key = x.on) {
  if (!(x.pit || x.snare) || !g.enc || x.saves[key] !== false || (x.done || []).includes(key)) return g; if (x.snare) return {...g, enc: {...g.enc, snared: key}};
  return tell({...g, enc: {...g.enc, fell: {k: key, n: x.pit}}}, null, {k: 'talk', a: key, w: `falls ${x.pit > 1 ? ['', '', 'two', 'three'][x.pit] + ' floors' : 'a floor'} down`});
}
/** The extra fields of a spell on the table (g/tpl): the damage it does and, for a single target, who. */
export function cleanSpell(d, g, a = '') {
  const o = {}; if (typeof d.dmg === 'string' && /^\d{1,2}d\d{1,2}([+-]\d{1,2})?$/.test(d.dmg) && typeof d.type === 'string' && /^[a-z]{3,20}$/.test(d.type)) Object.assign(o, {dmg: d.dmg, type: d.type, half: d.half === true});
  if (d.on === undefined && ['entangle', 'faerie-fire', 'web'].includes(d.boon) && !o.dmg) o.boon = d.boon; if (d.on === undefined && d.boon === 'sleep' && o.dmg) Object.assign(o, {boon: 'sleep', half: false});   // MD-206
  if (o.dmg && Number.isInteger(d.push) && d.push >= 5 && d.push <= 30 && typeof d.by === 'string') o.push = d.push;   // MD-207: Thunderwave
  if (a === 'dm' && d.snare === true && typeof d.on === 'string' && !o.dmg) o.snare = true;   // MD-240
  if (a === 'dm' && o.dmg && [1, 2, 3].includes(d.pit)) o.pit = d.pit;   // MD-239: who fails falls so many floors
  if (d.mend === true && o.dmg) o.mend = true;   // MD-140: a living foe inside a Heal for everybody
  if (typeof d.burst === 'string' && a === 'dm' && rulesetOfTable(g).conditions.LIST.includes(d.cond) && d.cond !== 'prone') Object.assign(o, {cond: d.cond, again: d.again === true});   // a Dust Mephit's burst blinds each one that fails
  if (a === 'dm' && d.on === undefined && typeof d.by === 'string' && d.by[0] === 'm' && rulesetOfTable(g).conditions.LIST.includes(d.cond) && d.cond !== 'prone') Object.assign(o, {cond: d.cond, again: d.again === true, ...(['own', 'by'].includes(d.lasts) ? {lasts: d.lasts} : {})});   // MD-150: a breath that blinds or paralyses
  if (a === 'dm' && d.on === undefined && d.prone === true && typeof d.by === 'string' && d.by[0] === 'm') o.prone = true;   // MD-184: a dragon's wings
  if (typeof d.on === 'string' && g.pos[d.on]) o.on = d.on; if (o.on && d.leaves === 'frightened' && Object.keys(rulesetOfTable(g).conditions.leaves(d.leaves, false)).length) o.leaves = d.leaves; if (o.on && d.prone === true) o.prone = true; if (o.on && a === 'dm' && d.swallow === true && typeof d.by === 'string' && d.by[0] === 'm') o.swallow = true; if (o.on && ['bane', 'turned', 'hold-person', 'hold-monster', 'laughter', 'blindness', 'command'].includes(d.boon)) Object.assign(o, {boon: d.boon, ...(a === 'dm' && d.ends === true ? {ends: true, ...(d.adv === true ? {adv: true} : {})} : {}), ...([.5, 1, 2, 3, 4].includes(d.destroy) ? {destroy: d.destroy} : {})});   // MD-50
  if (o.on && a === 'dm' && d.boon === 'web') o.boon = 'web';   // MD-209: walked into it, or still in it
  if (o.on && a === 'dm' && rulesetOfTable(g).conditions.LIST.includes(d.cond) && d.cond !== 'prone') Object.assign(o, {cond: d.cond, ...(d.again === true ? {again: true} : {}), ...(d.ends === true ? {ends: true} : {}), ...(d.brief === true ? {brief: true} : {}), ...(rulesetOfTable(g).conditions.LIST.includes(d.then) && d.then !== 'prone' ? {then: d.then, ...(Number.isInteger(d.fast) && d.fast > 0 && d.fast < 20 ? {fast: d.fast} : {})} : {}), ...(typeof d.aura === 'string' && d.aura ? {aura: d.aura.slice(0, 80), ...(d.spares === true ? {spares: true} : {})} : {})}); return o;   // PD-420: poisoned, paralyzed, ... on a failed save; `ends`: the save repeated at the end of a turn
}
