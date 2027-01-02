/* PD-413, step 3: Dodge, Help, Hide and Ready: what each does until it ends (SRD 5.1), in one place. Pure (no DOM, no dice).
   g.enc.stance = {key: {dodge: true, help: foeKey, hide: total, ready: {text, ft, hush}, mocked: {on}, prone: true, given: {on}}}; it lives in the fight, so it ends with it.
   Reckless (MD-189, a berserker; MD-190, a barbarian from level 2, with Strength only): advantage on its melee attacks this turn, and on every attack against it until its next turn.
   Dodge, Help and Ready last until the start of the creature's own next turn; Hide until it attacks, or a foe has it in clear view. Falling ends all of them.
   Mocked (a failed save against Vicious Mockery): disadvantage on its next attack, until the end of its next turn (`on`: that turn has begun).
   Prone (PD-416: back up from 0 HP in a fight): until it stands, which costs half its speed (`act: 'stand'`, or by itself with the first move). Attacks from within 5 ft have advantage, from farther off disadvantage, and so has everything it attacks with.
   Given (PD-417: the DM allows something and grants advantage): on its next attack, until the end of its next turn.
   What a spell that hit leaves behind (PD-418), {by: the caster, r: the round}: slow (Ray of Frost, 10 ft less) and chill (Chill Touch, no healing) until the caster's next turn starts, lit (Guiding Bolt) for the next attack on it, or until the caster's next turn ends. Shocking Grasp spends the target's reaction (g.reacted), which its own next turn gives back.
   Ops: g/rider (a spell attack hit), g/stance (the action), g/struck (an attack was made: a hiding place and a Help are used up), g/ready (use the readied attack, or let this one pass). */
import { kindName } from './kinds.js';   // MD-285
import { gap, clear, distOf, coverOf } from './range.js';
import { marksOn, namesOn, holds, gripOf, swallowsOf } from './conds.js';
import { deadTag } from './dead.js';
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { boonWords, glowOn, lift, sleepersBy, turnBoons, boonsDue, boonLaid, BOONS } from './boons.js';
import { houseRule } from './allow.js';
import { petHelps, petName, petHelped } from './pets.js';
import { darkEdges } from './lamps.js';

export const READY_MAX = 80, READY_WAIT = 10000;   // how long a monster's turn waits for a readied attack to be used
export const READY_TEXT = 'a foe comes within reach';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const told = g => houseRule(g, 'esc') === 'show';   // is the number that breaks a grapple public?
const monster = k => k[0] === 'm', out = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
const nameOf = (g, k) => k[0] === 'c' ? (((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || '?') + deadTag(g, k) : k.slice(2);
const without = (o, k) => { const {[k]: _, ...rest} = o || {}; return rest; };
const say = (g, text, ev) => tell(g, text, ev);   // PD-459
export const stanceOf = (g, k) => (g.enc && g.enc.phase === 'combat' && !out(g, k) && (g.enc.stance || {})[k]) || {};
const put = (g, k, v) => ({...g, enc: {...g.enc, stance: v && Object.keys(v).length ? {...g.enc.stance, [k]: v} : without(g.enc.stance, k)}});
const foes = (g, k) => Object.keys(g.pos).filter(o => monster(o) !== monster(k) && !out(g, o));
/** Does this creature know how to fight recklessly: a monster by its traits, a hero by class and level (MD-190)? */
const daring = (g, k) => monster(k) ? !!(rulesetOfTable(g).threat.knacks(kindName(g, k)) || {}).reckless : k[0] === 'c' && !((g.boons || {})[k] || {}).form && rulesetOfTable(g).turn.reckless(cardOf(g, k).cls, cardOf(g, k).level);
/** MD-189: can it still choose to this turn (before it has struck)? */
export const mayReckless = (g, k) => !!g.enc && g.enc.phase === 'combat' && !out(g, k) && daring(g, k) && !stanceOf(g, k).reckless && !((g.enc.acts || {})[k] || {}).action;
/** The foes with a clear line to this creature: nobody hides from them. */
export const watchers = (g, k) => g.map && g.pos[k] ? foes(g, k).filter(o => clear(g.map, g.pos[o], g.pos[k], distOf(g))) : [];
/** The foes right next to this creature: the ones it can Help an ally against. */
export const beside = (g, k) => g.pos[k] ? foes(g, k).filter(o => gap(g.pos[k], g.pos[o], distOf(g)) <= 5) : [];
/** The conditions everybody can see on a creature, in lower case: from the character's sheet and from the tracker (PD-421). */
export const condsIn = (g, k) => { const c = k[0] === 'c' ? Object.values(g.cards || {}).find(q => q.card && q.card.cid === k.slice(2)) : null, r = ((g.proj && g.proj.rows) || []).find(x => x.name === (c ? c.card.name : k.slice(2))); return [...((c && c.card.conds) || []), ...((r && r.conds) || []), ...(out(g, k) ? [] : namesOn(g, k))].map(x => String(x).toLowerCase()); };
/** Prone by the sheet: the table cannot take that off, so nobody stands up by moving; "Stand up" does it. */
export const sheetProne = (g, k) => k[0] === 'c' && !out(g, k) && !stanceOf(g, k).prone && condsIn(g, k).includes('prone') && !((g.use || {})[k] || {}).stood;
/** Take Prone off the sheet, when it is on this device. */
export const offSheet = (pd, k) => { try { pd.charOps.setCondition(k.slice(2), 'Prone', false); pd.save(); } catch {} };
/** Lying on the ground, and what standing up costs (0 when on its feet). */
export const standCost = (g, k) => stanceOf(g, k).prone ? halfSpeed(g, k) : 0;
const cardOf = (g, k) => ((Object.values(g.cards || {}).find(c => k[0] === 'c' && c.card && c.card.cid === k.slice(2)) || {}).card) || {};
/** MD-29: how exhausted, 0 to 6 (what it does is the rules'; the sheet sees to the rest). */
export const tired = (g, k) => cardOf(g, k).exh || 0;
export const halfSpeed = (g, k) => rulesetOfTable(g).conditions.standFt(cardOf(g, k).speed, tired(g, k));
/** Awake again after 0 HP: still on the ground, in a fight. */
/** What a walk by `key` takes out of its turn, getting up first where it lies: the turn's entry after it, the same one when it is free, null when there is not enough left. */
export function walkPays(g, key, use) {
  const T = rulesetOfTable(g).turn, cur = ((g.enc && g.enc.acts) || {})[key] || T.unspent();
  return [stanceOf(g, key).prone && T.standSpends(), T.moveSpends(use)].reduce((u, what) => u && what ? T.take(u, what) : u, cur);
}
/** How wounded, also while down (the rules' down.wounds). */
export const woundsOf = (g, k) => ((((((g.enc && g.enc.stance) || {})[k] || {}).conds || {}).wounded) || {}).n || 0;
/** After an op: whoever stopped dying in this fight is wounded, under rules that know it. */
export function keepWounds(was, g, op) {
  if (g.dying === was.dying || !g.enc || g.enc.phase !== 'combat' || !was.enc || was.enc.phase !== 'combat' || !['g/dsave', 'g/revive', 'g/stabilize', 'g/tend', 'g/power', 'g/cast'].includes(op.k)) return g;
  const D = rulesetOfTable(g).down;
  for (const k of Object.keys(was.dying || {})) { const n = D.wounds(was.dying[k], (g.dying || {})[k], woundsOf(was, k)), s = ((g.enc.stance || {})[k]) || {}; if (n) g = put(g, k, {...s, conds: {...s.conds, wounded: {n: Math.min(4, n)}}}); }
  return g;
}
/** The conditions on a creature with a value: {name: n}; one that only the sheet knows counts as 1. */
export function valsOf(g, k) { const V = rulesetOfTable(g).conditions.VALUED, on = V.length ? condsIn(g, k) : [], m = V.length ? marksOn(g, k) : {}; return Object.fromEntries(V.filter(n => on.includes(n)).map(n => [n, (m[n] && m[n].n) || 1])); }
/** What they take off its attack ('hit', 'far' for a shot), its AC or a save. */
export const tollOn = (g, k, what, ab) => { const C = rulesetOfTable(g).conditions; return C.VALUED.length ? C.toll(valsOf(g, k), what, ab) : 0; };
/** Its turn has begun: what slowed and stunned take from it. */
export function startLess(g, k) {
  const C = rulesetOfTable(g).conditions, T = rulesetOfTable(g).turn, s = C.VALUED.length && !out(g, k) ? C.turnStart(valsOf(g, k)) : null; if (!s) return g;
  let u = T.unspent(); for (let i = 0; i < s.n; i++) u = T.take(u, 'action') || u;
  const m = marksOn(g, k).stunned; if (m) g = s.stunned ? put(g, k, {...stanceOf(g, k), conds: {...stanceOf(g, k).conds, stunned: {...m, n: s.stunned}}}) : setCond(g, k, 'stunned', null);
  const w = `loses ${s.n} action${s.n > 1 ? 's' : ''}`; return say({...g, enc: {...g.enc, acts: {...g.enc.acts, [k]: u}}}, `${nameOf(g, k)} ${w}.`, {k: 'cond', t: k, w});
}
/** What a raised shield adds to the AC. */
export const shieldAc = (g, k) => stanceOf(g, k).raise || 0;
export const lieProne = (g, k) => rulesetOfTable(g).conditions.LIST.includes('prone') && g.enc && g.enc.phase === 'combat' && g.pos[k] && !out(g, k) ? put(g, k, {...stanceOf(g, k), prone: true}) : g;
/** On its feet; the caller charges the movement. */
export const standUp = (g, k) => stanceOf(g, k).prone ? put(g, k, without(stanceOf(g, k), 'prone')) : g;
/** The spells that do more than damage when they hit, by the name of the attack. */
const RIDERS = {'ray of frost': ['slow', 'is slowed: 10 ft less speed until PC\'s next turn'], 'chill touch': ['chill', 'cannot regain HP until PC\'s next turn'], 'guiding bolt': ['lit', 'glimmers: the next attack on them has advantage'], 'shocking grasp': ['jolt', 'cannot take reactions until their next turn']};
export const riderOf = label => { const k = String(label || '').replace(/\s*\(.*\)$/, '').replace(/ (spell )?attack$/i, '').trim().toLowerCase(); return RIDERS[k] ? k : ''; };
/** The DM grants advantage on the next attack. */
export const grant = (g, k) => g.enc && g.enc.phase === 'combat' && g.pos[k] && !out(g, k) ? put(g, k, {...stanceOf(g, k), given: {}}) : g;
/** The condition that leaves a creature without actions, or ''. */
export const helpless = (g, k) => rulesetOfTable(g).conditions.helpless(condsIn(g, k));
/** What such a creature cannot do in a fight, whoever plays it (P19-1). Ending its turn, saves and a forced move by the DM still go through. */
const NEEDS_BODY = new Set(['g/power', 'g/pull', 'g/boon', 'g/search', 'g/move', 'g/eact', 'g/act', 'g/stance', 'g/cast', 'g/hand', 'g/hit', 'g/ready', 'g/take', 'g/tend', 'g/carry', 'g/out']);
export const cannot = (g, op) => { const d = op.d || {}; return NEEDS_BODY.has(op.k) && !!g.enc && g.enc.phase === 'combat' && typeof d.key === 'string' && d.forced !== true && d.undo !== true && d.end !== true && (!!helpless(g, d.key) || (SHUT.has(op.k) && !!(g.pos[d.key] || {}).in)); };
/** And not from inside a monster (MD-186). */
const SHUT = new Set(['g/move', 'g/out', 'g/carry', 'g/take', 'g/search']);
/** Feet of speed a creature has lost: all of it when it is held. */
export const slowed = (g, k) => rulesetOfTable(g).conditions.speedLost(condsIn(g, k), tired(g, k), cardOf(g, k).speed, stanceOf(g, k).slow);
export const noHealing = (g, k) => !!stanceOf(g, k).chill;
/** Out cold in the rules' sense: Strength and Dexterity saves fail by themselves. */
export const failsSave = (g, k) => rulesetOfTable(g).conditions.failsSave(condsIn(g, k));
/** Whoever `k` was holding is free, and the list says so at once (run 16). */
const letGo = (g, k) => Object.keys((g.enc && g.enc.stance) || {}).filter(o => o !== k && (((g.enc.stance[o] || {}).conds || {}).grappled || {}).by === k).reduce((x, o) => setCond(x, o, 'grappled', null), g);
/** Falling ends whatever the creature was doing; poison and the like stay, a grapple does not. */
export const dropStance = (g, k) => { const s = g.enc && g.enc.stance && g.enc.stance[k]; if (!s) return letGo(g, k); const left = without(s.conds, 'grappled'); return letGo(put(g, k, Object.keys(left).length ? {conds: left} : null), k); };
/** Put a condition on a creature (mark from the rules' conditions.clean), or take it off. Prone is the table's own mark. */
export function setCond(g, k, name, mark) {
  const cur = stanceOf(g, k); if (!g.enc || g.enc.phase !== 'combat' || !g.pos[k] || out(g, k)) return g;
  if (name === 'prone') return mark ? (cur.prone ? g : say(lieProne(g, k), `${nameOf(g, k)} is knocked prone.`, {k: 'cond', t: k, w: 'is knocked prone'})) : cur.prone ? say(standUp(g, k), `${nameOf(g, k)} is no longer prone.`, {k: 'cond', t: k, w: 'is no longer prone'}) : g;
  const had = (cur.conds || {})[name]; if (!mark) { if (!had) return g; const left = without(cur.conds, name); return say(put(g, k, Object.keys(left).length ? {...cur, conds: left} : without(cur, 'conds')), `${nameOf(g, k)} is no longer ${[name, ...(had.also || [])].join(' and ')}.`, {k: 'cond', t: k, w: `is no longer ${[name, ...(had.also || [])].join(' and ')}`}); }
  const o = put(g, k, {...cur, conds: {...cur.conds, [name]: mark}}); const nm = mark.n ? `${name} ${mark.n}` : name; return had && had.n === mark.n ? o : say(o, `${nameOf(g, k)} is ${[nm, ...(mark.also || [])].join(' and ')}${name === 'grappled' && mark.dc && told(g) ? ` (escape DC ${mark.dc})` : ''}.`, {k: 'cond', t: k, w: `is ${[nm, ...(mark.also || [])].join(' and ')}`});
}
/** The save repeated at the end of a turn is still to be laid on the table: [{key, name, mark}]. */
export const savesDue = g => g.enc && g.enc.phase === 'combat' ? Object.keys(g.enc.stance || {}).flatMap(k => out(g, k) ? [] : Object.entries(marksOn(g, k)).filter(([, c]) => c.due).map(([name, mark]) => ({key: k, name, mark}))).concat(boonsDue(g)) : [];
/** The card for it is there. */
export const saveLaid = (g, k, name) => { const s = stanceOf(g, k), c = (s.conds || {})[name]; return c && c.due ? put(g, k, {...s, conds: {...s.conds, [name]: without(c, 'due')}}) : g; };

const tight = (g, k) => !!(g.pos[k] && g.pos[k].big);
/** What helps and what hinders an attack by `key` on `target`: {adv: [why], dis: [why]}. `why` is a reason for disadvantage found elsewhere (long range, a foe too close). One of each cancels, however many there are (SRD). */
export function edges(g, key, target, why = '') {
  const adv = [], dis = why ? [why] : [], me = stanceOf(g, key), it = stanceOf(g, target), hidden = me.hide !== undefined;
  const by = Object.keys((g.enc && g.enc.stance) || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(g, k).help === target);
  if (by) adv.push(`${nameOf(g, by)} helps`);
  const near = g.pos[key] && g.pos[target] ? gap(g.pos[key], g.pos[target], distOf(g)) <= 5 : null, pet = petHelps(g, key, target, near); if (pet) adv.push(`${petName(pet)} helps`);   // MD-253
  if (hidden) adv.push('unseen');
  if (me.given) adv.push('the DM grants it');
  if (it.reckless) adv.push(`${nameOf(g, target)} fights recklessly`);   // MD-189
  if (it.lit) adv.push(`${nameOf(g, target)} glimmers from Guiding Bolt`);
  const C = rulesetOfTable(g).conditions;
  if (target[0] === 'c' && g.dying && g.dying[target]) { const x = C.dyingEdges(nameOf(g, target), near === false); adv.push(...x.adv); dis.push(...x.dis); }
  if (rulesetOfTable(g).turn.dodgeHinders(it.dodge, hidden)) dis.push(`${nameOf(g, target)} is dodging`);   // dodging helps only against an attacker the target can see
  const glow = glowOn(g, target); if (glow) adv.push(`${nameOf(g, target)} is outlined by ${glow}`);   // MD-206: and being invisible is no help
  const mine = condsIn(g, key), its = condsIn(g, target).filter(c => !(glow && c === 'invisible'));   // PD-421: what the sheet or the tracker says counts too
  const cond = C.edges({name: nameOf(g, key), conds: mine, prone: me.prone || mine.includes('prone'), exh: tired(g, key), tight: tight(g, key)}, {name: nameOf(g, target), conds: its, tight: tight(g, target), prone: it.prone || (!out(g, target) && its.includes('prone'))}, near);
  adv.push(...cond.adv); dis.push(...cond.dis);
  if (me.mocked) dis.push(`${nameOf(g, key)} is stung by Vicious Mockery`);
  if (it.hide !== undefined) dis.push(`${nameOf(g, target)} is hidden`);
  if (g.map) { const x = darkEdges(g, key, target); if (!hidden) adv.push(...x.adv); if (it.hide === undefined) dis.push(...x.dis); }   // MD-102
  return {adv, dis};
}
/** The same in words: '', 'advantage: ...', 'disadvantage: ...' or that they cancel; `R` = the rules' check part: where help is a number and no second die, the number (MD-127). */
export const edgeText = (e, R = null) => R && !R.twice ? (n => !e.adv.length && !e.dis.length ? '' : n ? `${n > 0 ? '+' : '−'}${Math.abs(n)}: ${(n > 0 ? e.adv : e.dis).join(', ')}` : `${[...e.adv, ...e.dis].join(', ')}: even`)(R.edgeBonus(e.adv.length > 0, e.dis.length > 0)) : e.adv.length && e.dis.length ? `advantage (${e.adv.join(', ')}) and disadvantage (${e.dis.join(', ')}) cancel` : e.adv.length ? `advantage: ${e.adv.join(', ')}` : e.dis.length ? `disadvantage: ${e.dis.join(', ')}` : '';
/** An attack by `key` on `target` would use something up (then the attacker's device sends g/struck). */
export const usesUp = (g, key, target) => stanceOf(g, key).hide !== undefined || !!stanceOf(g, key).mocked || !!stanceOf(g, key).given || !!stanceOf(g, target).lit || edges(g, key, target).adv.some(w => w.endsWith(' helps'));
/** What helps and hinders a save, for rollSave: dodging gives advantage on Dexterity saves, squeezing (MD-87) disadvantage. {} when nothing does. */
export function saveHow(g, k, ability) {
  const T = rulesetOfTable(g).turn, adv = T.dodgeHelpsSave(stanceOf(g, k).dodge, ability), dis = T.tightHurtsSave(tight(g, k), ability);
  return adv || dis ? {...(adv ? {adv} : {}), ...(dis ? {dis} : {}), why: [adv && 'dodging', dis && 'squeezed in'].filter(Boolean).join(', ')} : {};
}
/** MD-113: what cover adds to `k`'s save against the area `x` (g.tpl), 0 = nothing. Counted from where the area starts: whoever breathes or throws it for a cone or a line, the middle of a burst, else its point of origin.
    The map's cover only, not bodies in between; and none against what is aimed at one creature (SRD: Sacred Flame). */
export function saveCover(g, x, k) {
  const add = ac => rulesetOfTable(g).turn.coverSave(ac, x.save), to = g.pos[k]; if (!g.map || !to || x.on || !add(5)) return 0;
  const a = (x.dir || 0) * Math.PI / 180, half = x.burst ? x.size / 10 : 0, X = Math.round(x.x + Math.cos(a) * half), Y = Math.round(x.y + Math.sin(a) * half), by = ['cone', 'line'].includes(x.shape) && x.by && g.pos[x.by];
  return add(coverOf(g.map, by || { x: X - 1, y: Y - 1, sz: 2 }, to, [], distOf(g)).ac);   // a corner of the grid: the four squares round it
}
/** What a creature is doing, for the turn order and Describe. */
export function stanceWords(g, k) {
  const s = stanceOf(g, k), b = (g.boons || {})[k] || {};   // boons: powers.js (MD-28)
  return [(g.pos[k] || {}).in && `${(swallowsOf(g, g.pos[k].in) || {}).esc ? 'engulfed' : 'swallowed'} by ${g.pos[k].in.slice(2)}`, s.prone && 'prone', ...(s.conds ? namesOn(g, k).map(n => s.conds[n] && s.conds[n].n ? `${n} ${s.conds[n].n}` : n) : []), s.dodge && 'dodging', s.reckless && 'reckless', s.raise && `shield raised (+${s.raise} AC)`, s.hide !== undefined && 'hidden', s.help && `helping against ${nameOf(g, s.help)}`, s.ready && 'attack readied', s.mocked && 'mocked', s.given && 'advantage on the next attack', s.slow && 'slowed', s.lit && 'glimmering', s.chill && 'no healing', b.rage && 'raging', b.form && `in ${b.form.name} form`, b.die && `inspired (d${b.die.n})`, ...boonWords(g, k)].filter(Boolean);
}
/** Someone with a readied attack who could use it on `mover` where it stands now. The monster's turn waits a little for them. */
export const readyFor = (g, mover, reacted) => Object.keys((g.enc && g.enc.stance) || {}).find(k => { const r = stanceOf(g, k).ready; return r && !r.hush && !reacted(k) && monster(k) !== monster(mover) && g.pos[k] && g.pos[mover] && gap(g.pos[k], g.pos[mover], distOf(g)) <= r.ft && clear(g.map, g.pos[k], g.pos[mover], distOf(g)); }) || null;

/** The turn has passed to `k` (g is already updated): what `k` did last round ends, a held "not now" is over, and whoever hides in clear view is found. */
export function turnStance(g, k) {
  g = turnBoons(g, k);   // MD-207
  const was = (g.enc && g.enc.stance) || {}; if (!Object.keys(was).length) return g;
  for (const [o, s] of Object.entries(was)) if (o !== k) for (const m of ['mocked', 'given']) if (s[m] && s[m].on) g = put(g, o, without(g.enc.stance[o], m));   // its turn is over
  for (const o of Object.keys(was)) { const s = g.enc.stance[o]; if (!s || !s.conds) continue;   // grapples that ended; repeated saves: begun with its turn, due when it is over
    for (const [n, c] of Object.entries(s.conds)) if (!holds(g, o, n, c)) g = setCond(g, o, n, null);
    const now = g.enc.stance[o]; if (now && now.conds) { const l = Object.entries(now.conds).map(([n, c]) => [n, rulesetOfTable(g).conditions.nextTurn(c, o === k, n, !!c.by && (c.by === k || !g.pos[c.by] || out(g, c.by)))]); g = put(g, o, {...now, conds: Object.fromEntries(l.map(([n, c]) => [n, c || now.conds[n]]))}); for (const [n, c] of l) if (!c) g = setCond(g, o, n, null); } }
  const over = m => !!m && (g.enc.round > m.r + 1);   // the caster's turn never came (left the order): it ends all the same
  for (const o of Object.keys(was)) for (const m of ['slow', 'chill', 'lit']) {
    const s = g.enc.stance[o], x = s && s[m]; if (!x) continue;
    if (over(x) || (m !== 'lit' && x.by === k) || (m === 'lit' && x.on && x.by !== k)) g = put(g, o, without(s, m)); else if (m === 'lit' && x.by === k) g = put(g, o, {...s, lit: {...x, on: true}});
  }
  const left = g.enc.stance[k] || {};
  if (was[k]) g = put(g, k, {...(was[k].hide !== undefined ? {hide: was[k].hide} : {}), ...(was[k].prone ? {prone: true} : {}), ...(left.conds ? {conds: left.conds} : {}), ...Object.fromEntries(['slow', 'chill', 'lit'].filter(m => left[m]).map(m => [m, left[m]])), ...Object.fromEntries(['mocked', 'given'].filter(m => was[k][m] && !was[k][m].on).map(m => [m, {on: true}]))});
  for (const [o, s] of Object.entries(g.enc.stance)) {
    if (s.ready && s.ready.hush) g = put(g, o, {...s, ready: {text: s.ready.text, ft: s.ready.ft}});
  }
  return spotted(g);
}
/** Whoever hides and stands in clear view of a foe is found, at once: after a step (either side's), a door, the start of a turn (SRD: you cannot hide from a creature that can see you clearly; owner, 2026-12-23). */
export function spotted(g) {
  for (const o of Object.keys((g.enc && g.enc.phase === 'combat' && g.enc.stance) || {})) {
    if (stanceOf(g, o).hide === undefined) continue; const eyes = watchers(g, o);
    if (eyes.length) g = say(put(g, o, without(g.enc.stance[o], 'hide')), `${nameOf(g, eyes[0])} spots ${nameOf(g, o)}.`, {k: 'cond', a: eyes[0], t: o, w: 'spots'});
  }
  return g;
}

/** MD-141: what a spell leaves by how the save went (the rules' conditions.leaves). A worse one already there stays; a corrected result takes back what this spell did. */
function leave(g, k, e, ok, was, deg) {
  const C = rulesetOfTable(g).conditions; if (out(g, k) || !g.enc || g.enc.phase !== 'combat') return g;
  if (was !== undefined) for (const [n, c] of Object.entries(marksOn(g, k))) if (c.src === e.spell && c.by === e.by) g = setCond(g, k, n, null);
  for (const [name, n] of Object.entries(C.leaves(e.leaves, ok, deg))) { const had = marksOn(g, k)[name], m = C.clean({name, n, by: e.by, src: e.spell}); if (m && !(had && (had.n || 1) >= n)) g = setCond(g, k, m[0], m[1]); }
  return g;
}
/** A save against a spell was marked (g/tplsave): a failed one against Vicious Mockery leaves its sting, a corrected one takes it back (run 12 friction 004). */
export function afterSave(g, k, e, ok, was, deg) {
  if (e.spared) { const {cond: _c, leaves: _l, prone: _p, spared: _s, ...rest} = e, o = afterSave(g, k, rest, ok, was, deg), w = e.leaves || e.cond || ((BOONS[e.boon] || {}).conds || [])[0] || 'prone'; return ok && !e.leaves || was !== undefined || out(g, k) ? o : say(o, `${nameOf(g, k)} cannot be ${w === 'prone' ? 'knocked prone' : w}.`, {k: 'cond', t: k, w: `cannot be ${w === 'prone' ? 'knocked prone' : w}`}); }
  const {spell, prone, cond} = e; if (e.leaves) g = leave(g, k, e, ok, was, deg); if (e.ends) g = e.boon ? boonLaid(g, k, e.boon) : saveLaid(g, k, cond); if (e.aura && e.spares && ok) g = auraMet(g, e, 'spared');
  const x = (g.tpl || []).find(y => y.id === e.id), roll = ((x && x.rolls) || {})[k], turns = e.then && !ok && was !== ok && (e.ends || (e.fast && Number.isInteger(roll) && roll <= e.dc - e.fast));   // MD-166: the second failure, or one bad enough
  const begun = m => m && (e.aura && e.again && !e.then && g.enc && g.enc.order[g.enc.turn] === k ? {...m[1], on: true} : m[1]);   // frightened as its turn began: the end of this one is the first new save. A gaze waits for the next
  if (turns) g = setCond(setCond(g, k, cond, null), k, e.then, {...(e.by ? {by: e.by} : {}), src: spell});
  else if (cond && was !== ok) g = ok ? (e.ends || was === false ? setCond(g, k, cond, null) : g) : stanceOf(g, k).conds && stanceOf(g, k).conds[cond] ? g : setCond(g, k, cond, begun(rulesetOfTable(g).conditions.clean({name: cond, by: e.by, src: spell, save: e.save, dc: e.dc, again: e.again, brief: e.brief, lasts: e.lasts, then: e.then})));
  if (prone && was !== ok && g.enc && g.enc.phase === 'combat' && !out(g, k)) return ok ? standUp(g, k) : stanceOf(g, k).prone ? g : say(lieProne(g, k), `${nameOf(g, k)} is knocked prone.`, {k: 'cond', t: k, w: 'is knocked prone'});   // Wolf, Warhorse, ... (PD-420)
  if (!/^vicious mockery$/i.test(spell || '') || !g.enc || g.enc.phase !== 'combat' || out(g, k) || was === ok) return g;
  const cur = stanceOf(g, k); if (ok) return cur.mocked ? put(g, k, without(cur, 'mocked')) : g;
  return say(put(g, k, {...cur, mocked: {}}), `${nameOf(g, k)} has disadvantage on their next attack.`, {k: 'cond', t: k, w: 'has disadvantage on the next attack'});
}

/** MD-166: how `e.on` stands with an aura: asked in this turn (`how` = its number), or 'spared' for the rest of the fight. */
export const auraMet = (g, e, how) => g.enc && g.enc.phase === 'combat' ? {...g, enc: {...g.enc, auras: {...g.enc.auras, [e.on]: {...(g.enc.auras || {})[e.on], [e.aura]: `${g.combats | 0}|${how}`}}}} : g;

export function reduceStance(g, op, ctx, h) {   // h: {dm, owns, active, spent(g, key): reaction used, round, use(g, key): movement this turn}
  const d = isObj(op.d) ? op.d : {}, e = g.enc, key = typeof d.key === 'string' ? d.key : '';
  const may = !!e && e.phase === 'combat' && !!g.pos[key] && !out(g, key) && (op.a === h.dm || h.owns(g, op.a, key)), cur = may ? stanceOf(g, key) : {}, nm = nameOf(g, key || '?');
  switch (op.k) {
    case 'g/struck': {
      if (!may || typeof d.target !== 'string') return g;
      const o0 = cur.hide !== undefined || cur.mocked || cur.given ? put(g, key, without(without(without(cur, 'hide'), 'mocked'), 'given')) : g, lit = stanceOf(o0, d.target), o = lit.lit ? put(o0, d.target, without(lit, 'lit')) : o0, by = Object.keys(o.enc.stance || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(o, k).help === d.target);   // the first attack uses the Help up, hit or miss
      const pet = !by && petHelps(o, key, d.target, !o.pos[d.target] || beside(o, key).includes(d.target));   // MD-253: and so it does an animal's, once a fight, and a familiar's, once a round
      return by ? put(o, by, without(stanceOf(o, by), 'help')) : pet ? petHelped(o, pet, key, d.target, nameOf(g, d.target)) : o;
    }
    case 'g/rider': {   // what the spell that just hit leaves on its target
      const k = riderOf(d.spell), on = d.target; if (!may || !k || typeof on !== 'string' || !g.pos[on] || on === key || out(g, on) || h.active(g) !== key || !(e.acts[key] || {}).action) return g;
      const [m, text] = RIDERS[k], line = `${nameOf(g, on)} ${text.replace('PC', nm)}.`, ev = {k: 'cond', t: on, w: text.replace('PC', nm)};
      return m === 'jolt' ? say({...g, reacted: {...g.reacted, [on]: h.round(g)}, oa: (g.oa || []).filter(o => o.reactor !== on)}, line, ev) : say(put(g, on, {...stanceOf(g, on), [m]: {by: key, r: e.round}}), line, ev);
    }
    case 'g/cond': {   // the DM sets or ends a condition (the fight list, a grapple that came with a hit)
      const m = rulesetOfTable(g).conditions.clean(d); return op.a === h.dm && may && m ? setCond(g, key, m[0], d.on === true ? m[1] : null) : g;
    }
    case 'g/ready': {
      if (!may || !cur.ready || h.active(g) === key) return g;
      if (d.act === 'wait') return cur.ready.hush ? g : put(g, key, {...cur, ready: {...cur.ready, hush: true}});
      return d.act === 'go' && !h.spent(g, key) ? {...put(g, key, without(cur, 'ready')), reacted: {...g.reacted, [key]: h.round(g)}} : g;
    }
    case 'g/stance': {   // Dodge, Help, Hide, Ready: each is the turn's action
      if (d.act === 'stand') {   // no action, half the speed
        if (!may || h.active(g) !== key || !(cur.prone || sheetProne(g, key))) return g; const cost = halfSpeed(g, key), use = h.use(g, key), R = rulesetOfTable(g).turn, pays = R.standSpends(), paid = pays && R.take(e.acts[key] || R.unspent(), pays), up = standUp(g, key);
        if (pays) return paid ? say({...up, enc: {...up.enc, acts: {...e.acts, [key]: paid}}, use: {...g.use, [key]: {...use, ...(cur.prone ? {} : {stood: true})}}}, `${nm} stands up.`, {k: 'guard', a: key, w: 'stands up'}) : g;
        return say({...up, use: {...g.use, [key]: {...use, ft: use.ft + cost, ...(cur.prone ? {} : {stood: true})}}}, `${nm} stands up (${cost} ft).`, {k: 'guard', a: key, w: 'stands up', x: `${cost} ft of movement`});
      }
      if (d.act === 'reckless') {   // MD-189: at the start of its turn, for nothing
        if (!may || !mayReckless(g, key) || h.active(g) !== key || e.defeat) return g;
        return say(put(g, key, {...cur, reckless: true}), `${nm} throws caution to the wind.`, {k: 'guard', a: key, w: 'throws caution to the wind', x: monster(key) ? 'Advantage on its melee attacks this turn. Attacks on it have advantage until its next turn.' : 'Advantage on their Strength melee attacks this turn. Attacks on them have advantage until their next turn.'});
      }
      const T = rulesetOfTable(g).turn, u = (may && e.acts[key]) || T.unspent(); const cost = T.stanceCost(d.act, d.bonus), next = cost && T.take(u, cost); if (!may || h.active(g) !== key || !next || e.defeat) return g;
      if (d.act === 'escape') {   // out of a grapple: Athletics or Acrobatics against its DC, for the action
        const c = gripOf(g, key); if (!c || !Number.isInteger(d.total) || d.total < -10 || d.total > 80 || helpless(g, key)) return g; const free = d.total >= c.dc, o = !free ? g : c.gut ? (({in: _i, ...rest}) => ({...g, pos: {...g.pos, [key]: rest}}))(g.pos[key]) : c.spell ? lift(g, key, c.spell) : setCond(g, key, 'grappled', null), S = {athletics: 'Athletics', acrobatics: 'Acrobatics', strength: 'Strength'};   // gullet.js finds the place
        return {...say({...o, elog: g.elog, events: g.events}, `${nm} ${free ? 'breaks free' : 'tries to break free and is still held'} (${Object.hasOwn(S, d.skill) && Number.isInteger(d.d20) && d.d20 >= 1 && d.d20 <= 20 ? `${S[d.skill]}: ${d.d20}${d.total === d.d20 ? '' : ` ${d.total < d.d20 ? '-' : '+'} ${Math.abs(d.total - d.d20)}`} = ` : ''}${d.total}${told(g) ? ` against DC ${c.dc}` : ''}).`, {k: 'guard', a: key, w: free ? 'breaks free' : 'is still held', x: `${Object.hasOwn(S, d.skill) ? S[d.skill] : 'Athletics'} ${d.total}`, d: d.total}), enc: {...o.enc, acts: {...e.acts, [key]: {...u, action: true}}}};
      }
      if (d.act === 'shake') {   // MD-206: a friend out of a magic sleep
        if (!sleepersBy(g, key).includes(d.on) || helpless(g, key)) return g; const o = say(lift(g, d.on, 'sleep'), `${nm} shakes ${nameOf(g, d.on)} awake.`, {k: 'guard', a: key, t: d.on, w: 'shakes awake'});
        return {...o, enc: {...o.enc, acts: {...e.acts, [key]: next}}};
      }
      const act = (v, text, w, more = {}) => { const o = say(put(g, key, {...cur, ...v}), text, {k: 'guard', a: key, w, ...more}); return {...o, enc: {...o.enc, acts: {...e.acts, [key]: next}}}; };
      if (d.act === 'raise') return !cur.raise && [1, 2].includes(d.n) && T.raises({foe: monster(key), name: nm, shield: 'shield'}) ? act({raise: d.n}, `${nm} raises a shield: +${d.n} AC until their next turn.`, 'raises a shield', {x: `+${d.n} AC until their next turn`}) : g;
      if (d.act === 'dodge') return act({dodge: true}, `${nm} dodges: attacks on them have disadvantage until their next turn.`, 'dodges', {x: 'Attacks on them have disadvantage until their next turn.'});
      if (d.act === 'help') return beside(g, key).includes(d.on) ? act({help: d.on}, `${nm} helps: an ally's next attack on ${nameOf(g, d.on)} has advantage.`, 'helps against', {t: d.on}) : g;
      if (d.act === 'ready') {
        const text = typeof d.text === 'string' ? d.text.replace(/\s+/g, ' ').trim().slice(0, READY_MAX) : ''; if (!text || !Number.isInteger(d.ft) || d.ft < 5 || d.ft > 600 || h.spent(g, key)) return g;
        return act({ready: {text, ft: d.ft}}, `${nm} readies an attack for when ${text}.`, `readies an attack for when ${text}`);
      }
      if (d.act === 'hide') {   // Stealth against the sharpest passive Perception among the foes; who equals it, notices
        if (!Number.isInteger(d.total) || d.total < -10 || d.total > 80 || !Number.isInteger(d.dc) || watchers(g, key).length) return g;
        const roll = key[0] === 'c' ? {x: `Stealth ${d.total}`} : {};
        return d.total > d.dc ? act({hide: d.total}, `${nm} hides (Stealth ${d.total}).`, 'hides', roll) : act({}, `${nm} tries to hide (Stealth ${d.total}) and is noticed.`, 'tries to hide, and is noticed', roll);
      }
      return g;
    }
    default: return undefined;
  }
}
