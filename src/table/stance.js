/* PD-413, step 3: Dodge, Help, Hide and Ready: what each does until it ends (SRD 5.1), in one place. Pure (no DOM, no dice).
   g.enc.stance = {key: {dodge: true, help: foeKey, hide: total, ready: {text, ft, hush}, mocked: {on}, prone: true, given: {on}}}; it lives in the fight, so it ends with it.
   Dodge, Help and Ready last until the start of the creature's own next turn; Hide until it attacks, or a foe has it in clear view. Falling ends all of them.
   Mocked (a failed save against Vicious Mockery): disadvantage on its next attack, until the end of its next turn (`on`: that turn has begun).
   Prone (PD-416: back up from 0 HP in a fight): until it stands, which costs half its speed (`act: 'stand'`, or by itself with the first move). Attacks from within 5 ft have advantage, from farther off disadvantage, and so has everything it attacks with.
   Given (PD-417: the DM allows something and grants advantage): on its next attack, until the end of its next turn.
   What a spell that hit leaves behind (PD-418), {by: the caster, r: the round}: slow (Ray of Frost, 10 ft less) and chill (Chill Touch, no healing) until the caster's next turn starts, lit (Guiding Bolt) for the next attack on it, or until the caster's next turn ends. Shocking Grasp spends the target's reaction (g.reacted), which its own next turn gives back.
   Ops: g/rider (a spell attack hit), g/stance (the action), g/struck (an attack was made: a hiding place and a Help are used up), g/ready (use the readied attack, or let this one pass). */
import { gap, clear } from './range.js';
import { cleanMark, marksOn, namesOn, holds } from './conds.js';
import { deadTag } from './dead.js';
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { boonWords } from './boons.js';
import { houseRule } from './allow.js';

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
/** The foes with a clear line to this creature: nobody hides from them. */
export const watchers = (g, k) => g.map && g.pos[k] ? foes(g, k).filter(o => clear(g.map, g.pos[o], g.pos[k])) : [];
/** The foes right next to this creature: the ones it can Help an ally against. */
export const beside = (g, k) => g.pos[k] ? foes(g, k).filter(o => gap(g.pos[k], g.pos[o]) <= 5) : [];
/** The conditions everybody can see on a creature, in lower case: from the character's sheet and from the tracker (PD-421). */
export const condsIn = (g, k) => { const c = k[0] === 'c' ? Object.values(g.cards || {}).find(q => q.card && q.card.cid === k.slice(2)) : null, r = ((g.proj && g.proj.rows) || []).find(x => x.name === (c ? c.card.name : k.slice(2))); return [...((c && c.card.conds) || []), ...((r && r.conds) || []), ...(out(g, k) ? [] : namesOn(g, k))].map(x => String(x).toLowerCase()); };
/** Prone by the sheet: the table cannot take that off, so nobody stands up by moving; "Stand up" does it. */
export const sheetProne = (g, k) => k[0] === 'c' && !out(g, k) && !stanceOf(g, k).prone && condsIn(g, k).includes('prone') && !((g.use || {})[k] || {}).stood;
/** Take Prone off the sheet, when it is on this device. */
export const offSheet = (pd, k) => { try { pd.charOps.setCondition(k.slice(2), 'Prone', false); pd.save(); } catch {} };
/** Lying on the ground, and what standing up costs: half the speed (0 when on its feet). */
export const standCost = (g, k) => stanceOf(g, k).prone ? halfSpeed(g, k) : 0;
const cardOf = (g, k) => ((Object.values(g.cards || {}).find(c => k[0] === 'c' && c.card && c.card.cid === k.slice(2)) || {}).card) || {};
/** MD-29, the 2014 rules: how exhausted, 0 to 6. From 2 on the speed is halved, from 3 on attacks have disadvantage, at 5 the speed is 0. The sheet sees to checks and saves; the halved maximum of level 4 and the death of level 6 it only says. */
export const tired = (g, k) => cardOf(g, k).exh || 0;
const lame = (g, k) => { const lv = tired(g, k), sp = cardOf(g, k).speed || 30; return lv >= 5 ? 1000 : lv >= 2 ? sp - Math.floor(sp / 2) : 0; };
export const halfSpeed = (g, k) => Math.floor(Math.max(0, (cardOf(g, k).speed || 30) - lame(g, k)) / 2);
/** Awake again after 0 HP: still on the ground, in a fight. */
export const lieProne = (g, k) => g.enc && g.enc.phase === 'combat' && g.pos[k] && !out(g, k) ? put(g, k, {...stanceOf(g, k), prone: true}) : g;
/** On its feet; the caller charges the movement. */
export const standUp = (g, k) => stanceOf(g, k).prone ? put(g, k, without(stanceOf(g, k), 'prone')) : g;
/** The spells that do more than damage when they hit, by the name of the attack. */
const RIDERS = {'ray of frost': ['slow', 'is slowed: 10 ft less speed until PC\'s next turn'], 'chill touch': ['chill', 'cannot regain HP until PC\'s next turn'], 'guiding bolt': ['lit', 'glimmers: the next attack on them has advantage'], 'shocking grasp': ['jolt', 'cannot take reactions until their next turn']};
export const riderOf = label => { const k = String(label || '').replace(/\s*\(.*\)$/, '').replace(/ (spell )?attack$/i, '').trim().toLowerCase(); return RIDERS[k] ? k : ''; };
/** The DM grants advantage on the next attack. */
export const grant = (g, k) => g.enc && g.enc.phase === 'combat' && g.pos[k] && !out(g, k) ? put(g, k, {...stanceOf(g, k), given: {}}) : g;
const HELD = ['grappled', 'restrained', 'paralyzed', 'petrified', 'stunned', 'unconscious'], LOST = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
/** The condition that leaves a creature without actions, or ''. */
export const helpless = (g, k) => condsIn(g, k).find(c => LOST.includes(c)) || '';
/** What such a creature cannot do in a fight, whoever plays it (P19-1). Ending its turn, saves and a forced move by the DM still go through. */
const NEEDS_BODY = new Set(['g/power', 'g/boon', 'g/search', 'g/move', 'g/eact', 'g/act', 'g/stance', 'g/cast', 'g/hand', 'g/hit', 'g/ready', 'g/take', 'g/tend', 'g/carry', 'g/out']);
export const cannot = (g, op) => { const d = op.d || {}; return NEEDS_BODY.has(op.k) && !!g.enc && g.enc.phase === 'combat' && typeof d.key === 'string' && d.forced !== true && d.undo !== true && d.end !== true && !!helpless(g, d.key); };
/** Feet of speed a creature has lost: all of it when it is held (SRD: speed 0). */
export const slowed = (g, k) => condsIn(g, k).some(c => HELD.includes(c)) ? 1000 : lame(g, k) + (stanceOf(g, k).slow ? 10 : 0);
export const noHealing = (g, k) => !!stanceOf(g, k).chill;
/** Out cold in the rules' sense: Strength and Dexterity saves fail by themselves (SRD). */
export const failsSave = (g, k) => condsIn(g, k).some(c => ['paralyzed', 'petrified', 'stunned', 'unconscious'].includes(c));
/** Whoever `k` was holding is free, and the list says so at once (run 16). */
const letGo = (g, k) => Object.keys((g.enc && g.enc.stance) || {}).filter(o => o !== k && (((g.enc.stance[o] || {}).conds || {}).grappled || {}).by === k).reduce((x, o) => setCond(x, o, 'grappled', null), g);
/** Falling ends whatever the creature was doing; poison and the like stay, a grapple does not. */
export const dropStance = (g, k) => { const s = g.enc && g.enc.stance && g.enc.stance[k]; if (!s) return letGo(g, k); const left = without(s.conds, 'grappled'); return letGo(put(g, k, Object.keys(left).length ? {conds: left} : null), k); };
/** Put a condition on a creature (mark from conds.js cleanMark), or take it off. Prone is the table's own mark. */
export function setCond(g, k, name, mark) {
  const cur = stanceOf(g, k); if (!g.enc || g.enc.phase !== 'combat' || !g.pos[k] || out(g, k)) return g;
  if (name === 'prone') return mark ? (cur.prone ? g : say(lieProne(g, k), `${nameOf(g, k)} is knocked prone.`, {k: 'cond', t: k, w: 'is knocked prone'})) : cur.prone ? say(standUp(g, k), `${nameOf(g, k)} is no longer prone.`, {k: 'cond', t: k, w: 'is no longer prone'}) : g;
  const had = (cur.conds || {})[name]; if (!mark) { if (!had) return g; const left = without(cur.conds, name); return say(put(g, k, Object.keys(left).length ? {...cur, conds: left} : without(cur, 'conds')), `${nameOf(g, k)} is no longer ${[name, ...(had.also || [])].join(' and ')}.`, {k: 'cond', t: k, w: `is no longer ${[name, ...(had.also || [])].join(' and ')}`}); }
  const o = put(g, k, {...cur, conds: {...cur.conds, [name]: mark}}); return had ? o : say(o, `${nameOf(g, k)} is ${[name, ...(mark.also || [])].join(' and ')}${name === 'grappled' && mark.dc && told(g) ? ` (escape DC ${mark.dc})` : ''}.`, {k: 'cond', t: k, w: `is ${[name, ...(mark.also || [])].join(' and ')}`});
}
/** The save repeated at the end of a turn is still to be laid on the table: [{key, name, mark}]. */
export const savesDue = g => g.enc && g.enc.phase === 'combat' ? Object.keys(g.enc.stance || {}).flatMap(k => out(g, k) ? [] : Object.entries(marksOn(g, k)).filter(([, c]) => c.due).map(([name, mark]) => ({key: k, name, mark}))) : [];
/** The card for it is there. */
export const saveLaid = (g, k, name) => { const s = stanceOf(g, k), c = (s.conds || {})[name]; return c && c.due ? put(g, k, {...s, conds: {...s.conds, [name]: without(c, 'due')}}) : g; };

/** What helps and what hinders an attack by `key` on `target`: {adv: [why], dis: [why]}. `why` is a reason for disadvantage found elsewhere (long range, a foe too close). One of each cancels, however many there are (SRD). */
export function edges(g, key, target, why = '') {
  const adv = [], dis = why ? [why] : [], me = stanceOf(g, key), it = stanceOf(g, target), hidden = me.hide !== undefined;
  const by = Object.keys((g.enc && g.enc.stance) || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(g, k).help === target);
  if (by) adv.push(`${nameOf(g, by)} helps`);
  if (hidden) adv.push('unseen');
  if (me.given) adv.push('the DM grants it');
  if (it.lit) adv.push(`${nameOf(g, target)} glimmers from Guiding Bolt`);
  if (target[0] === 'c' && g.dying && g.dying[target]) { adv.push(`${nameOf(g, target)} is unconscious`); if (g.pos[key] && g.pos[target] && gap(g.pos[key], g.pos[target]) > 5) dis.push('lying down, and not next to you'); }   // SRD: unconscious and prone
  if (rulesetOfTable(g).turn.dodgeHinders(it.dodge, hidden)) dis.push(`${nameOf(g, target)} is dodging`);   // dodging helps only against an attacker the target can see
  const mine = condsIn(g, key), its = condsIn(g, target), of = (list, c, name, why) => { if (list.includes(c)) why.push(`${name} is ${c}`); };   // PD-421: what the sheet or the tracker says counts too (SRD conditions)
  for (const c of ['blinded', 'poisoned', 'restrained', 'frightened']) of(mine, c, nameOf(g, key), dis); of(mine, 'invisible', nameOf(g, key), adv);
  for (const c of ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned']) of(its, c, nameOf(g, target), adv); of(its, 'invisible', nameOf(g, target), dis);
  if ((it.prone || (!out(g, target) && its.includes('prone'))) && g.pos[key] && g.pos[target]) (gap(g.pos[key], g.pos[target]) <= 5 ? adv : dis).push(`${nameOf(g, target)} is prone${gap(g.pos[key], g.pos[target]) <= 5 ? '' : ', and not next to you'}`);
  if (me.prone || mine.includes('prone')) dis.push(`${nameOf(g, key)} is prone`);
  if (tired(g, key) >= 3) dis.push(`${nameOf(g, key)} is exhausted`);
  if (me.mocked) dis.push(`${nameOf(g, key)} is stung by Vicious Mockery`);
  if (it.hide !== undefined) dis.push(`${nameOf(g, target)} is hidden`);
  return {adv, dis};
}
/** The same in words: '', 'advantage: ...', 'disadvantage: ...' or that they cancel. */
export const edgeText = e => e.adv.length && e.dis.length ? `advantage (${e.adv.join(', ')}) and disadvantage (${e.dis.join(', ')}) cancel` : e.adv.length ? `advantage: ${e.adv.join(', ')}` : e.dis.length ? `disadvantage: ${e.dis.join(', ')}` : '';
/** An attack by `key` on `target` would use something up (then the attacker's device sends g/struck). */
export const usesUp = (g, key, target) => stanceOf(g, key).hide !== undefined || !!stanceOf(g, key).mocked || !!stanceOf(g, key).given || !!stanceOf(g, target).lit || edges(g, key, target).adv.some(w => w.endsWith(' helps'));
/** Dodging gives advantage on Dexterity saves. */
export const dodgesSave = (g, k, ability) => rulesetOfTable(g).turn.dodgeHelpsSave(stanceOf(g, k).dodge, ability);
/** What a creature is doing, for the turn order and Describe. */
export function stanceWords(g, k) {
  const s = stanceOf(g, k), b = (g.boons || {})[k] || {};   // boons: powers.js (MD-28)
  return [s.prone && 'prone', ...(s.conds ? namesOn(g, k) : []), s.dodge && 'dodging', s.hide !== undefined && 'hidden', s.help && `helping against ${nameOf(g, s.help)}`, s.ready && 'attack readied', s.mocked && 'mocked', s.given && 'advantage on the next attack', s.slow && 'slowed', s.lit && 'glimmering', s.chill && 'no healing', b.rage && 'raging', b.form && `in ${b.form.name} form`, b.die && `inspired (d${b.die.n})`, ...boonWords(g, k)].filter(Boolean);
}
/** Someone with a readied attack who could use it on `mover` where it stands now. The monster's turn waits a little for them. */
export const readyFor = (g, mover, reacted) => Object.keys((g.enc && g.enc.stance) || {}).find(k => { const r = stanceOf(g, k).ready; return r && !r.hush && !reacted(k) && monster(k) !== monster(mover) && g.pos[k] && g.pos[mover] && gap(g.pos[k], g.pos[mover]) <= r.ft && clear(g.map, g.pos[k], g.pos[mover]); }) || null;

/** The turn has passed to `k` (g is already updated): what `k` did last round ends, a held "not now" is over, and whoever hides in clear view is found. */
export function turnStance(g, k) {
  const was = (g.enc && g.enc.stance) || {}; if (!Object.keys(was).length) return g;
  for (const [o, s] of Object.entries(was)) if (o !== k) for (const m of ['mocked', 'given']) if (s[m] && s[m].on) g = put(g, o, without(g.enc.stance[o], m));   // its turn is over
  for (const o of Object.keys(was)) { const s = g.enc.stance[o]; if (!s || !s.conds) continue;   // grapples that ended; repeated saves: begun with its turn, due when it is over
    for (const [n, c] of Object.entries(s.conds)) if (!holds(g, o, n, c)) g = setCond(g, o, n, null);
    const now = g.enc.stance[o]; if (now && now.conds) g = put(g, o, {...now, conds: Object.fromEntries(Object.entries(now.conds).map(([n, c]) => [n, !c.again ? c : o === k ? {...c, on: true} : c.on ? {...without(c, 'on'), due: true} : c]))}); }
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

/** A save against a spell was marked (g/tplsave): a failed one against Vicious Mockery leaves its sting, a corrected one takes it back (run 12 friction 004). */
export function afterSave(g, k, e, ok, was) {
  const {spell, prone, cond} = e; if (e.ends) g = saveLaid(g, k, cond);
  if (cond && was !== ok) g = ok ? (e.ends || was === false ? setCond(g, k, cond, null) : g) : stanceOf(g, k).conds && stanceOf(g, k).conds[cond] ? g : setCond(g, k, cond, cleanMark({name: cond, by: e.by, src: spell, save: e.save, dc: e.dc, again: e.again})[1]);
  if (prone && was !== ok && g.enc && g.enc.phase === 'combat' && !out(g, k)) return ok ? standUp(g, k) : stanceOf(g, k).prone ? g : say(lieProne(g, k), `${nameOf(g, k)} is knocked prone.`, {k: 'cond', t: k, w: 'is knocked prone'});   // Wolf, Warhorse, ... (PD-420)
  if (!/^vicious mockery$/i.test(spell || '') || !g.enc || g.enc.phase !== 'combat' || out(g, k) || was === ok) return g;
  const cur = stanceOf(g, k); if (ok) return cur.mocked ? put(g, k, without(cur, 'mocked')) : g;
  return say(put(g, k, {...cur, mocked: {}}), `${nameOf(g, k)} has disadvantage on their next attack.`, {k: 'cond', t: k, w: 'has disadvantage on the next attack'});
}

export function reduceStance(g, op, ctx, h) {   // h: {dm, owns, active, spent(g, key): reaction used, round, use(g, key): movement this turn}
  const d = isObj(op.d) ? op.d : {}, e = g.enc, key = typeof d.key === 'string' ? d.key : '';
  const may = !!e && e.phase === 'combat' && !!g.pos[key] && !out(g, key) && (op.a === h.dm || h.owns(g, op.a, key)), cur = may ? stanceOf(g, key) : {}, nm = nameOf(g, key || '?');
  switch (op.k) {
    case 'g/struck': {
      if (!may || typeof d.target !== 'string') return g;
      const o0 = cur.hide !== undefined || cur.mocked || cur.given ? put(g, key, without(without(without(cur, 'hide'), 'mocked'), 'given')) : g, lit = stanceOf(o0, d.target), o = lit.lit ? put(o0, d.target, without(lit, 'lit')) : o0, by = Object.keys(o.enc.stance || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(o, k).help === d.target);   // the first attack uses the Help up, hit or miss
      return by ? put(o, by, without(stanceOf(o, by), 'help')) : o;
    }
    case 'g/rider': {   // what the spell that just hit leaves on its target
      const k = riderOf(d.spell), on = d.target; if (!may || !k || typeof on !== 'string' || !g.pos[on] || on === key || out(g, on) || h.active(g) !== key || !(e.acts[key] || {}).action) return g;
      const [m, text] = RIDERS[k], line = `${nameOf(g, on)} ${text.replace('PC', nm)}.`, ev = {k: 'cond', t: on, w: text.replace('PC', nm)};
      return m === 'jolt' ? say({...g, reacted: {...g.reacted, [on]: h.round(g)}, oa: (g.oa || []).filter(o => o.reactor !== on)}, line, ev) : say(put(g, on, {...stanceOf(g, on), [m]: {by: key, r: e.round}}), line, ev);
    }
    case 'g/cond': {   // the DM sets or ends a condition (the fight list, a grapple that came with a hit)
      const m = cleanMark(d); return op.a === h.dm && may && m ? setCond(g, key, m[0], d.on === true ? m[1] : null) : g;
    }
    case 'g/ready': {
      if (!may || !cur.ready || h.active(g) === key) return g;
      if (d.act === 'wait') return cur.ready.hush ? g : put(g, key, {...cur, ready: {...cur.ready, hush: true}});
      return d.act === 'go' && !h.spent(g, key) ? {...put(g, key, without(cur, 'ready')), reacted: {...g.reacted, [key]: h.round(g)}} : g;
    }
    case 'g/stance': {   // Dodge, Help, Hide, Ready: each is the turn's action
      if (d.act === 'stand') {   // no action, half the speed
        if (!may || h.active(g) !== key || !(cur.prone || sheetProne(g, key))) return g; const cost = halfSpeed(g, key), use = h.use(g, key);
        return say({...standUp(g, key), use: {...g.use, [key]: {...use, ft: use.ft + cost, ...(cur.prone ? {} : {stood: true})}}}, `${nm} stands up (${cost} ft).`, {k: 'guard', a: key, w: 'stands up', x: `${cost} ft of movement`});
      }
      const T = rulesetOfTable(g).turn, u = (may && e.acts[key]) || T.unspent(); const cost = T.stanceCost(d.act, d.bonus); if (!may || h.active(g) !== key || u[cost] || e.defeat) return g;
      if (d.act === 'escape') {   // out of a grapple: Athletics or Acrobatics against its DC, for the action
        const c = marksOn(g, key).grappled; if (!c || !c.dc || !Number.isInteger(d.total) || d.total < -10 || d.total > 80 || helpless(g, key)) return g; const free = d.total >= c.dc, o = free ? setCond(g, key, 'grappled', null) : g;
        return {...say({...o, elog: g.elog, events: g.events}, `${nm} ${free ? 'breaks free' : 'tries to break free and is still held'} (${['athletics', 'acrobatics'].includes(d.skill) && Number.isInteger(d.d20) && d.d20 >= 1 && d.d20 <= 20 ? `${d.skill === 'athletics' ? 'Athletics' : 'Acrobatics'}: ${d.d20}${d.total === d.d20 ? '' : ` ${d.total < d.d20 ? '-' : '+'} ${Math.abs(d.total - d.d20)}`} = ` : ''}${d.total}${told(g) ? ` against DC ${c.dc}` : ''}).`, {k: 'guard', a: key, w: free ? 'breaks free' : 'is still held', x: `${d.skill === 'acrobatics' ? 'Acrobatics' : 'Athletics'} ${d.total}`, d: d.total}), enc: {...o.enc, acts: {...e.acts, [key]: {...u, action: true}}}};
      }
      const act = (v, text, w, more = {}) => { const o = say(put(g, key, {...cur, ...v}), text, {k: 'guard', a: key, w, ...more}); return {...o, enc: {...o.enc, acts: {...e.acts, [key]: {...u, [cost]: true}}}}; };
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
