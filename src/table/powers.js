/* MD-28: class features at the table. Rules only (no DOM, no dice). What a character has comes from the sheet (host powersOf, by rule set); here is what it costs, whom it reaches and what it leaves behind.
   g.boons[key] = {die: {n: 6, by}, rage: true}: a die an ally gave, and a rage. Everything in it is public. */
import { gap, clear, distOf } from './range.js';
import { deadTag } from './dead.js';
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v), side = k => k[0] === 'm';
export const out = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
export const nameOf = (g, k) => k[0] === 'c' ? (((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || '?') + deadTag(g, k) : k.slice(2);
export const boonsOf = (g, k) => (g.boons || {})[k] || {};
const KINDS = {die: ['bonus'], touch: ['action'], heal: ['bonus'], rage: ['bonus'], again: ['free'], flurry: ['bonus'], turn: ['action'], share: ['action'], sacred: ['action'], shape: ['action'], unshape: ['bonus'], mend: ['action']}, DICE = [4, 6, 8, 10, 12], QUIET = ['touch', 'heal', 'mend'];
export const without = (g, k, what) => { const {[what]: _x, ...left} = boonsOf(g, k), {[k]: _y, ...rest} = g.boons || {}; return {...g, boons: Object.keys(left).length ? {...rest, [k]: left} : rest}; };
export const give = (g, k, o) => ({...g, boons: {...(g.boons || {}), [k]: {...boonsOf(g, k), ...o}}});
const spellsIn = v => { const s = Object.entries(isObj(v) ? v : {}).filter(([n, x]) => ['bless', 'bane', 'guidance', 'turned', 'sacred-weapon', 'shield-of-faith', 'shield', 'divine-favor', 'hunters-mark', 'entangle', 'faerie-fire', 'sleep', 'hold-person', 'hold-monster', 'laughter', 'blindness', 'command', 'web', 'spirit-guardians'].includes(n) && isObj(x)).map(([n, x]) => [n, {by: String(x.by || '').slice(0, 40), ...(Number.isInteger(x.until) ? {until: x.until} : {}), ...(num(x.dc, 1, 30) ? {dc: x.dc} : {}), ...(x.on === true ? {on: true} : {}), ...(x.due === true ? {due: true} : {})}]); return s.length ? {spells: Object.fromEntries(s)} : {}; };   // boons.js
/* MD-52: what the table shows of a beast form; the sheet holds the whole of it */
const num = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export const cleanForm = f => isObj(f) && typeof f.name === 'string' && f.name && num(f.hp, 1, 999) && num(f.max, 1, 999) && num(f.ac, 0, 40) && num(f.speed, 0, 200)
  ? {name: f.name.slice(0, 40), hp: f.hp, max: f.max, ac: f.ac, speed: f.speed, atk: (Array.isArray(f.atk) ? f.atk : []).slice(0, 3).map(a => String(a).slice(0, 60))} : null;
export const formOn = (g, k) => boonsOf(g, k).form || null;
/** The state as a snapshot brings it back. */
export const cleanBoons = v => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k, x]) => /^[cmn]:.{1,38}$/.test(k) && isObj(x)).map(([k, x]) => [k, {...(isObj(x.die) && DICE.includes(x.die.n) ? {die: {n: x.die.n, by: String(x.die.by || '').slice(0, 40)}} : {}), ...(x.rage === true ? {rage: true, ...(x.hot === true ? {hot: true} : {}), ...(Number.isInteger(x.hp) ? {hp: x.hp} : {})} : {}), ...spellsIn(x.spells), ...(cleanForm(x.form) ? {form: cleanForm(x.form)} : {})}]).filter(([, x]) => Object.keys(x).length));

/** Whom it can go to: [{k, d}], nearest first. A die goes to an ally on their feet who has none; a healing touch also to oneself and the fallen. */
export function powerTargets(g, key, p) {
  const here = g.pos[key]; if (!here || !['die', 'touch'].includes(p.kind)) return [];
  const dead = k => ((g.dying || {})[k] || {}).st === 'dead', ft = Math.min(120, p.range || 5);
  return Object.keys(g.pos).filter(k => side(k) === side(key) && (p.kind === 'die' ? k !== key && !out(g, k) && !boonsOf(g, k).die : !dead(k)))
    .map(k => ({k, d: k === key ? 0 : gap(here, g.pos[k], distOf(g))})).filter(x => x.k === key || (x.d <= ft && (p.kind === 'die' || !g.map || clear(g.map, here, g.pos[x.k], distOf(g))))).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1));
}
/** The turn's entry of `key` after `n` actions more, by the table's rules, or null when there are not so many (MD-140). */
export function payActs(g, key, n) { const T = rulesetOfTable(g).turn; let u = (g.enc.acts || {})[key] || T.unspent(); for (let i = 0; u && i < n; i++) u = T.take(u, 'action'); return u; }
/** Why it cannot be used now, or ''. */
export function powerWhy(g, key, p) {
  const e = g.enc, u = (e && e.acts && e.acts[key]) || {}, fight = !!e && e.phase === 'combat';
  if (!e || !g.pos[key] || !Object.hasOwn(KINDS, p.kind) || (!fight && !(e.phase === 'free' && QUIET.includes(p.kind)))) return 'Only in a fight.';
  if (p.kind === 'rage' && (boonsOf(g, key).rage || p.on)) return 'You are raging.';
  if (p.left !== undefined && p.left < 1) return 'Used up: rest to get it back.';
  if (fight && p.time !== 'free' && u[p.time]) return p.time === 'bonus' ? 'Your bonus action is used this turn.' : 'Your action is used this turn.';
  if (p.kind === 'flurry') return u.action && u.atk ? '' : 'Attack with your action first.';
  if (p.kind === 'again') return u.surged ? 'Once a turn.' : u.action ? '' : 'Use your action first.';
  if (['die', 'touch'].includes(p.kind) && !powerTargets(g, key, p).length) return p.kind === 'die' ? `No ally without a die within ${p.range} ft.` : 'Nobody is next to you.';
  return '';
}
const cardHp = (g, k) => { const h = ((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {card: {}}).card || {}).hp; return h && Number.isInteger(h.cur) ? h.cur : null; };
const hpAt = (g, k) => { const n = cardHp(g, k); return n === null ? {} : {hp: n}; };
const calm = (g, k) => without(without(without(g, k, 'rage'), k, 'hot'), k, 'hp');
/** MD-50: a rage is over when its owner's turn ends and they have neither attacked nor been hurt since their last one (SRD). `hot` = an attack since then, `hp` = what they had then. */
export function rageTurn(g, was, op) {
  const d = isObj(op.d) ? op.d : {}; if (op.k === 'g/strike') return g !== was && boonsOf(g, d.key).rage && !boonsOf(g, d.key).hot ? give(g, d.key, {hot: true}) : g;
  const e = was.enc, k = op.k === 'g/endturn' && g !== was && e && e.phase === 'combat' ? e.order[e.turn] : ''; if (!k || !boonsOf(g, k).rage) return g;
  const b = boonsOf(g, k), n = cardHp(g, k); if (b.hot || ((e.acts[k] || {}).byHand || []).includes('action') || n === null || b.hp === undefined || n < b.hp) return give(without(g, k, 'hot'), k, hpAt(g, k));
  return tell(calm(g, k), `${nameOf(g, k)}'s rage ends: no attack and no wound since the last turn.`, {k: 'power', a: k, w: 'calms down', x: 'no attack and no wound since the last turn'});
}
/** For host damageFor: a character, and whether the table knows that they rage (their sheet may be on another device). */
export const soakOf = (g, k) => ({cid: k.slice(2), ...(boonsOf(g, k).rage ? {rage: true} : {})});

export function reducePowers(g, op, ctx, h) {   // h: {dm, owns, active}
  const d = isObj(op.d) ? op.d : {}, key = typeof d.key === 'string' ? d.key : '';
  switch (op.k) {
    case 'g/power': {   // {key, kind, time, name, on?, die?}: used; {key, kind: 'die'|'rage', end: true, n?}: the die is rolled, the rage is over
      if (!Object.hasOwn(KINDS, d.kind) || !(op.a === h.dm || h.owns(g, op.a, key))) return g;
      if (d.sync === true) {   // MD-52: the sheet's beast form, as it is now (the device that holds the sheet says so)
        const f = cleanForm(d.form), was = formOn(g, key); if (d.kind !== 'shape' || JSON.stringify(f) === JSON.stringify(was)) return g;
        if (!f) return tell(without(g, key, 'form'), `${nameOf(g, key)} is no longer a ${was.name}.`, {k: 'power', a: key, w: `is no longer a ${was.name}`});
        return give(g, key, {form: f});
      }
      if (d.end === true) {
        const b = boonsOf(g, key); if (!b[d.kind]) return g;
        if (d.kind === 'rage') return tell(calm(g, key), `${nameOf(g, key)} is no longer raging.`, {k: 'power', a: key, w: 'calms down'});
        return Number.isInteger(d.n) && d.n >= 1 && d.n <= b.die.n ? tell(without(g, key, 'die'), `${nameOf(g, key)} adds the inspiration die: +${d.n}.`, {k: 'power', a: key, w: `adds the inspiration die: +${d.n}`}) : g;
      }
      const name = typeof d.name === 'string' ? d.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '', time = KINDS[d.kind][0], e = g.enc;
      const p = {kind: d.kind, time, range: d.kind === 'die' ? 60 : 5}; if (!name || !e || e.defeat || out(g, key) || (e.phase === 'combat' && h.active(g) !== key) || powerWhy(g, key, p)) return g;
      const aimed = ['die', 'touch'].includes(d.kind); if (aimed && !powerTargets(g, key, p).some(x => x.k === d.on)) return g;
      if (d.kind === 'die' && !DICE.includes(d.die)) return g;
      const form = d.kind === 'shape' ? cleanForm(d.form) : null; if ((d.kind === 'shape' && (!form || formOn(g, key))) || (d.kind === 'unshape' && !formOn(g, key))) return g;
      if (d.kind === 'mend') { const n = Number.isInteger(d.acts) && d.acts >= 1 && d.acts <= 3 ? d.acts : 0, next = n && (e.phase === 'combat' ? payActs(g, key, n) : {}); return !next ? g : e.phase === 'combat' ? {...g, enc: {...e, acts: {...e.acts, [key]: next}}} : {...g}; }
      const u = e.acts && e.acts[key] || {action: false, bonus: false};
      const o = e.phase !== 'combat' ? g : {...g, enc: {...e, acts: {...e.acts, [key]: d.kind === 'again' ? {...u, action: false, surged: true, ...(u.more !== undefined ? {more: 0, made: []} : {})} : {...u, [time]: true}}}}, who = nameOf(g, key);
      if (d.kind === 'shape') return tell(give(o, key, {form}), `${who} takes the shape of a ${form.name}.`, {k: 'power', a: key, w: `takes the shape of a ${form.name}`, x: `${form.hp} HP, armour ${form.ac}, speed ${form.speed} ft`});
      if (d.kind === 'unshape') return tell(without(o, key, 'form'), `${who} is no longer a ${formOn(g, key).name}.`, {k: 'power', a: key, w: `is no longer a ${formOn(g, key).name}`});
      if (d.kind === 'die') return tell(give(o, d.on, {die: {n: d.die, by: key}}), `${who} inspires ${nameOf(g, d.on)}: a d${d.die} for a roll that would fail.`, {k: 'power', a: key, t: d.on, w: 'inspires', x: `${name}: a d${d.die} for a roll that would fail`});
      if (d.kind === 'rage') return tell(give(o, key, {rage: true, ...hpAt(g, key)}), `${who} flies into a rage.`, {k: 'power', a: key, w: 'flies into a rage'});
      if (d.kind === 'again') return tell(o, `${who} uses ${name}: one more action.`, {k: 'power', a: key, w: 'surges: one more action'});
      if (d.kind === 'flurry' || d.kind === 'turn' || d.kind === 'share' || d.kind === 'sacred') return tell(o, `${who} uses ${name}.`, {k: 'power', a: key, w: `uses ${name}`});   // MD-50
      return o === g ? {...g} : o;   // healing is told where it lands
    }
    default: return undefined;
  }
}
/** A die is good for ten minutes: it does not last into the next fight. */
export const dropDice = g => Object.values(g.boons || {}).some(b => b.die) ? Object.keys(g.boons).reduce((x, k) => boonsOf(x, k).die ? without(x, k, 'die') : x, g) : g;

/** The die an ally gave, rolled when it can still turn a failure (`need` more) round. Returns what it adds. */
export function boost(t, key, need, rng = Math.random) {
  const b = boonsOf(t.view().game, key).die; if (!b || !(need >= 1) || need > b.n) return 0;
  const n = 1 + Math.floor(rng() * b.n); return t.submit('g/power', {key, kind: 'die', end: true, n}) ? n : 0;
}
/** The same for a save that was rolled: {ok, pass, total}. */
export function boostSave(t, key, r, dc) {
  if (!r || !r.ok || r.pass !== false || !Number.isInteger(dc) || !Number.isInteger(r.total)) return r;
  const n = boost(t, key, dc - r.total); return n ? {...r, total: r.total + n, pass: rulesetOfTable(t.view().game).check.meets(r.total + n, dc)} : r;
}
const raged = new Set();   // rages this device has seen
/** Every tick: a rage ends with the fight, or when its owner falls; the sheet follows on the device that holds it. */
export function tickPowers(t, g, me, isDM, pd) {
  if (g.halt || !pd || !pd.endPower) return;
  for (const k of raged) if (!boonsOf(g, k).rage) { raged.delete(k); const c = ((pd.bag && pd.bag.characters) || []).find(x => x.id === k.slice(2)); if (c && c.active && c.active.rage) pd.endPower(c.id, 'rage'); }   // over by the rules: the sheet follows
  for (const [k, b] of Object.entries(g.boons || {})) {
    if (b.rage) raged.add(k);
    if (!b.rage || (g.enc && g.enc.phase === 'combat' && !out(g, k))) continue;
    const held = k[0] === 'c' && ((pd.bag && pd.bag.characters) || []).some(c => c.id === k.slice(2)); if (!held && !(isDM && !Object.values(g.cards || {}).some(c => !c.away && 'c:' + c.card.cid === k))) continue;
    if (held) pd.endPower(k.slice(2), 'rage'); t.submit('g/power', {key: k, kind: 'rage', end: true});
  }
}
