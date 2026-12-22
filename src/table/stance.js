/* PD-413, step 3: Dodge, Help, Hide and Ready: what each does until it ends (SRD 5.1), in one place. Pure (no DOM, no dice).
   g.enc.stance = {key: {dodge: true, help: foeKey, hide: total, ready: {text, ft, hush}, mocked: {on}, prone: true}}; it lives in the fight, so it ends with it.
   Dodge, Help and Ready last until the start of the creature's own next turn; Hide until it attacks, or a turn ends with a foe in clear view of it. Falling ends all of them.
   Mocked (a failed save against Vicious Mockery): disadvantage on its next attack, until the end of its next turn (`on`: that turn has begun).
   Prone (PD-416: back up from 0 HP in a fight): until it stands, which costs half its speed (`act: 'stand'`, or by itself with the first move). Attacks from within 5 ft have advantage, from farther off disadvantage, and so has everything it attacks with.
   Ops: g/stance (the action), g/struck (an attack was made: a hiding place and a Help are used up), g/ready (use the readied attack, or let this one pass). */
import { gap, clear } from './range.js';

export const READY_MAX = 80, READY_WAIT = 10000;   // how long a monster's turn waits for a readied attack to be used
export const READY_TEXT = 'a foe comes within reach';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const monster = k => k[0] === 'm', out = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
const nameOf = (g, k) => k[0] === 'c' ? ((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || '?' : k.slice(2);
const without = (o, k) => { const {[k]: _, ...rest} = o || {}; return rest; };
const say = (g, text) => ({...g, elog: [...(g.elog || []), text].slice(-8)});
export const stanceOf = (g, k) => (g.enc && g.enc.phase === 'combat' && !out(g, k) && (g.enc.stance || {})[k]) || {};
const put = (g, k, v) => ({...g, enc: {...g.enc, stance: v && Object.keys(v).length ? {...g.enc.stance, [k]: v} : without(g.enc.stance, k)}});
const foes = (g, k) => Object.keys(g.pos).filter(o => monster(o) !== monster(k) && !out(g, o));
/** The foes with a clear line to this creature: nobody hides from them. */
export const watchers = (g, k) => g.map && g.pos[k] ? foes(g, k).filter(o => clear(g.map, g.pos[o], g.pos[k])) : [];
/** The foes right next to this creature: the ones it can Help an ally against. */
export const beside = (g, k) => g.pos[k] ? foes(g, k).filter(o => gap(g.pos[k], g.pos[o]) <= 5) : [];
/** Lying on the ground, and what standing up costs: half the speed (0 when on its feet). */
export const standCost = (g, k) => stanceOf(g, k).prone ? Math.floor((((Object.values(g.cards || {}).find(c => k[0] === 'c' && c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).speed || 30) / 2) : 0;
/** Awake again after 0 HP: still on the ground, in a fight. */
export const lieProne = (g, k) => g.enc && g.enc.phase === 'combat' && g.pos[k] && !out(g, k) ? put(g, k, {...stanceOf(g, k), prone: true}) : g;
/** On its feet; the caller charges the movement. */
export const standUp = (g, k) => stanceOf(g, k).prone ? put(g, k, without(stanceOf(g, k), 'prone')) : g;
/** Falling ends whatever the creature was doing. */
export const dropStance = (g, k) => g.enc && g.enc.stance && g.enc.stance[k] ? put(g, k, null) : g;

/** What helps and what hinders an attack by `key` on `target`: {adv: [why], dis: [why]}. `why` is a reason for disadvantage found elsewhere (long range, a foe too close). One of each cancels, however many there are (SRD). */
export function edges(g, key, target, why = '') {
  const adv = [], dis = why ? [why] : [], me = stanceOf(g, key), it = stanceOf(g, target), hidden = me.hide !== undefined;
  const by = Object.keys((g.enc && g.enc.stance) || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(g, k).help === target);
  if (by) adv.push(`${nameOf(g, by)} helps`);
  if (hidden) adv.push('unseen');
  if (target[0] === 'c' && g.dying && g.dying[target]) { adv.push(`${nameOf(g, target)} is unconscious`); if (g.pos[key] && g.pos[target] && gap(g.pos[key], g.pos[target]) > 5) dis.push('lying down, and not next to you'); }   // SRD: unconscious and prone
  if (it.dodge && !hidden) dis.push(`${nameOf(g, target)} is dodging`);   // dodging helps only against an attacker the target can see
  if (it.prone && g.pos[key] && g.pos[target]) (gap(g.pos[key], g.pos[target]) <= 5 ? adv : dis).push(`${nameOf(g, target)} is prone${gap(g.pos[key], g.pos[target]) <= 5 ? '' : ', and not next to you'}`);
  if (me.prone) dis.push(`${nameOf(g, key)} is prone`);
  if (me.mocked) dis.push(`${nameOf(g, key)} is stung by Vicious Mockery`);
  if (it.hide !== undefined) dis.push(`${nameOf(g, target)} is hidden`);
  return {adv, dis};
}
/** The same in words: '', 'advantage: ...', 'disadvantage: ...' or that they cancel. */
export const edgeText = e => e.adv.length && e.dis.length ? `advantage (${e.adv.join(', ')}) and disadvantage (${e.dis.join(', ')}) cancel` : e.adv.length ? `advantage: ${e.adv.join(', ')}` : e.dis.length ? `disadvantage: ${e.dis.join(', ')}` : '';
/** An attack by `key` on `target` would use something up (then the attacker's device sends g/struck). */
export const usesUp = (g, key, target) => stanceOf(g, key).hide !== undefined || !!stanceOf(g, key).mocked || edges(g, key, target).adv.some(w => w.endsWith(' helps'));
/** Dodging gives advantage on Dexterity saves. */
export const dodgesSave = (g, k, ability) => ability === 'dex' && !!stanceOf(g, k).dodge;
/** What a creature is doing, for the turn order and Describe. */
export function stanceWords(g, k) {
  const s = stanceOf(g, k);
  return [s.prone && 'prone', s.dodge && 'dodging', s.hide !== undefined && 'hidden', s.help && `helping against ${nameOf(g, s.help)}`, s.ready && 'attack readied', s.mocked && 'mocked'].filter(Boolean);
}
/** Someone with a readied attack who could use it on `mover` where it stands now. The monster's turn waits a little for them. */
export const readyFor = (g, mover, reacted) => Object.keys((g.enc && g.enc.stance) || {}).find(k => { const r = stanceOf(g, k).ready; return r && !r.hush && !reacted(k) && monster(k) !== monster(mover) && g.pos[k] && g.pos[mover] && gap(g.pos[k], g.pos[mover]) <= r.ft && clear(g.map, g.pos[k], g.pos[mover]); }) || null;

/** The turn has passed to `k` (g is already updated): what `k` did last round ends, a held "not now" is over, and whoever hides in clear view is found. */
export function turnStance(g, k) {
  const was = (g.enc && g.enc.stance) || {}; if (!Object.keys(was).length) return g;
  for (const [o, s] of Object.entries(was)) if (o !== k && s.mocked && s.mocked.on) g = put(g, o, without(s, 'mocked'));   // its turn is over
  if (was[k]) g = put(g, k, {...(was[k].hide !== undefined ? {hide: was[k].hide} : {}), ...(was[k].prone ? {prone: true} : {}), ...(was[k].mocked && !was[k].mocked.on ? {mocked: {on: true}} : {})});
  for (const [o, s] of Object.entries(g.enc.stance)) {
    if (s.ready && s.ready.hush) g = put(g, o, {...s, ready: {text: s.ready.text, ft: s.ready.ft}});
    if (s.hide !== undefined) { const eyes = watchers(g, o); if (eyes.length) g = say(put(g, o, without(g.enc.stance[o], 'hide')), `${nameOf(g, eyes[0])} spots ${nameOf(g, o)}.`); }
  }
  return g;
}

/** A save against a spell was marked (g/tplsave): a failed one against Vicious Mockery leaves its sting, a corrected one takes it back (run 12 friction 004). */
export function afterSave(g, k, spell, ok, was) {
  if (!/^vicious mockery$/i.test(spell || '') || !g.enc || g.enc.phase !== 'combat' || out(g, k) || was === ok) return g;
  const cur = stanceOf(g, k); if (ok) return cur.mocked ? put(g, k, without(cur, 'mocked')) : g;
  return say(put(g, k, {...cur, mocked: {}}), `${nameOf(g, k)} has disadvantage on their next attack.`);
}

export function reduceStance(g, op, ctx, h) {   // h: {dm, owns, active, spent(g, key): reaction used, round, use(g, key): movement this turn}
  const d = isObj(op.d) ? op.d : {}, e = g.enc, key = typeof d.key === 'string' ? d.key : '';
  const may = !!e && e.phase === 'combat' && !!g.pos[key] && !out(g, key) && (op.a === h.dm || h.owns(g, op.a, key)), cur = may ? stanceOf(g, key) : {}, nm = nameOf(g, key || '?');
  switch (op.k) {
    case 'g/struck': {
      if (!may || typeof d.target !== 'string') return g;
      const o = cur.hide !== undefined || cur.mocked ? put(g, key, without(without(cur, 'hide'), 'mocked')) : g, by = Object.keys(o.enc.stance || {}).find(k => k !== key && monster(k) === monster(key) && stanceOf(o, k).help === d.target);   // the first attack uses the Help up, hit or miss
      return by ? put(o, by, without(stanceOf(o, by), 'help')) : o;
    }
    case 'g/ready': {
      if (!may || !cur.ready || h.active(g) === key) return g;
      if (d.act === 'wait') return cur.ready.hush ? g : put(g, key, {...cur, ready: {...cur.ready, hush: true}});
      return d.act === 'go' && !h.spent(g, key) ? {...put(g, key, without(cur, 'ready')), reacted: {...g.reacted, [key]: h.round(g)}} : g;
    }
    case 'g/stance': {   // Dodge, Help, Hide, Ready: each is the turn's action
      if (d.act === 'stand') {   // no action, half the speed
        if (!may || h.active(g) !== key || !cur.prone) return g; const cost = standCost(g, key), use = h.use(g, key);
        return say({...standUp(g, key), use: {...g.use, [key]: {...use, ft: use.ft + cost}}}, `${nm} stands up (${cost} ft).`);
      }
      const u = (may && e.acts[key]) || {action: false, bonus: false}; if (!may || h.active(g) !== key || u.action || e.defeat) return g;
      const act = (v, text) => { const o = say(put(g, key, {...cur, ...v}), text); return {...o, enc: {...o.enc, acts: {...e.acts, [key]: {...u, action: true}}}}; };
      if (d.act === 'dodge') return act({dodge: true}, `${nm} dodges: attacks on them have disadvantage until their next turn.`);
      if (d.act === 'help') return beside(g, key).includes(d.on) ? act({help: d.on}, `${nm} helps: an ally's next attack on ${nameOf(g, d.on)} has advantage.`) : g;
      if (d.act === 'ready') {
        const text = typeof d.text === 'string' ? d.text.replace(/\s+/g, ' ').trim().slice(0, READY_MAX) : ''; if (!text || !Number.isInteger(d.ft) || d.ft < 5 || d.ft > 600 || h.spent(g, key)) return g;
        return act({ready: {text, ft: d.ft}}, `${nm} readies an attack for when ${text}.`);
      }
      if (d.act === 'hide') {   // Stealth against the sharpest passive Perception among the foes; who equals it, notices
        if (!Number.isInteger(d.total) || d.total < -10 || d.total > 80 || !Number.isInteger(d.dc) || watchers(g, key).length) return g;
        return d.total > d.dc ? act({hide: d.total}, `${nm} hides (Stealth ${d.total}).`) : act({}, `${nm} tries to hide (Stealth ${d.total}) and is noticed.`);
      }
      return g;
    }
    default: return undefined;
  }
}
