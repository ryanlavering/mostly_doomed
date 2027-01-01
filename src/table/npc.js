/* PD-363: rescued captives, and anyone who joins a fight that is already running. Pure (no DOM, no imports from encounter.js, which uses this file).
   A captive on the board is loot of kind 'npc' ({awake, fights}). Freed during a fight it becomes an ally token 'n:<name>' with a record in g.npcs:
     {id, label, hp: {cur, max}, ac, mod, fights, mode: 'fight'|'flee', by: null|'c:<cid>' (who carries it)}
   Awake: rolls initiative and fights or runs, by what it is; the DM can change that. Unconscious (enc.down): has no turn, can be carried at half speed, wakes when healed.
   enc.join = [{key, total}]: joined with a higher roll than the creature now acting, so they act from the next round on (the order is never shifted under a running turn). */
import { lieProne } from './stance.js';
import { petCarries } from './pets.js';
import { tell } from './events.js';
import { sealed } from '../map/path.js';
import { rulesetOfTable } from '../rulesets/table.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const say = (g, text, ev) => tell(g, text, ev);   // PD-459
export const isAlly = k => typeof k === 'string' && k[0] === 'n';
export const plainName = label => String(label || 'Captive').replace(/\s*\(.*\)$/, '').slice(0, 36);
export const NPC = {fighter: {hp: 9, ac: 11, mod: 1, atk: {key: 'n0', label: 'Club', type: 'bludgeoning', how: {weapon: true}, reach: 5, bonus: 3, dmg: '1d6+1'}}, commoner: {hp: 4, ac: 10, mod: 0, atk: {key: 'n0', label: 'Improvised weapon', type: 'bludgeoning', how: {weapon: true}, reach: 5, bonus: 2, dmg: '1d4'}}};
export const statsOf = n => n && n.fights ? NPC.fighter : NPC.commoner;
/** A freed ally's saving throw: d20 and its one modifier, the better of two when it dodges (run 13: the DM's Roll button knew only characters and monsters). */
export const allySave = (n, dc, adv = false, rng = Math.random, g = null) => rulesetOfTable(g).check.save((n || {}).mod || 0, dc, adv, rng);
/** How a captive is found (owner, 2026-12-22): full of life in a cell, bloodied and bound, barely breathing at 1 HP, or unconscious and dying, with death saves to make. [id, words, HP of its maximum]. */
export const FOUND_AS = [['well', 'bound', m => m], ['hurt', 'bloodied, bound', m => Math.max(1, Math.floor(m / 2))], ['barely', 'barely breathing', () => 1], ['dying', 'unconscious', () => 0]];
const DS = {s: 0, f: 0, st: 'dying'};
/** HP and death saves of a captive in the loot list; one laid without them is full or at 0 by `awake`. */
export function vitals(l) { const max = (l.hp && l.hp.max) || statsOf(l).hp, cur = l.hp ? l.hp.cur : l.awake ? max : 0; return {hp: {cur, max}, ds: cur > 0 ? null : l.ds || DS}; }
/** The fields of a captive as they come in an op, checked. */
export function cleanVitals(d) {
  const h = d.hp, o = isObj(h) && [h.cur, h.max].every(Number.isInteger) && h.max > 0 && h.max <= 999 && h.cur >= 0 && h.cur <= h.max ? {hp: {cur: h.cur, max: h.max}} : {}, x = d.ds;
  if (o.hp && !o.hp.cur && isObj(x) && ['dying', 'stable', 'dead'].includes(x.st)) o.ds = {s: Math.min(3, Math.max(0, x.s | 0)), f: Math.min(3, Math.max(0, x.f | 0)), st: x.st, ...(typeof x.r === 'string' ? {r: x.r.slice(0, 20)} : {})};
  return o;
}
/** In words: '4/9 HP', 'dying (1 success, 2 failures)', 'stable', 'dead'. */
export const vitalWords = ({hp, ds}) => hp.cur > 0 ? `${hp.cur}/${hp.max} HP` : !ds || ds.st === 'dying' ? `unconscious and dying (${(ds || DS).s} saved, ${(ds || DS).f} failed)` : ds.st === 'dead' ? 'dead' : 'unconscious, stable';
export const isDead = x => !!(x && x.ds && x.ds.st === 'dead');
const relabel = (l, words) => `${plainName(l.label)} (${words} captive)`;
/** A captive as the DM wants them found: the changed fields, or null for an unknown state. */
export function foundAs(l, state) { const as = FOUND_AS.find(([id]) => id === state), max = vitals(l).hp.max; if (!as) return null; const cur = as[2](max); return {hp: {cur, max}, awake: cur > 0, ds: undefined, label: relabel(l, as[1])}; }
/** One death save of a captive or ally, and the round it was rolled in (the rules': down.deathSave). */
const rollSave = (g, ds, n) => ({...rulesetOfTable(g).down.deathSave(ds, n), r: roundTag(g)});
const saveEvent = (who, n, ds) => n === 20 ? [{k: 'dsave', ...who.a, n}, {k: 'up', ...who.t}] : {k: 'dsave', ...who.a, n, w: `${who.nm || ''}${ds.st !== 'dying' ? ds.st : n >= 10 ? `${ds.s} of 3` : `${ds.f} of 3 failed`}`, x: `${ds.s} success${ds.s === 1 ? '' : 'es'}, ${ds.f} failure${ds.f === 1 ? '' : 's'}`};
const saveLine = (nm, n, ds) => n === 20 ? `${nm}: death save 20. Awake again with 1 HP!` : `${nm}: death save ${n} (${ds.s} success${ds.s === 1 ? '' : 'es'}, ${ds.f} failure${ds.f === 1 ? '' : 's'})${ds.st === 'dying' ? '' : ': ' + ds.st}.`;
export const roundTag = g => `${(g.enc && g.enc.n) || 0}:${(g.enc && g.enc.round) || 0}`;
/** The dying captives and allies whose save for this round is still to be rolled; the first one comes in the round after they fell or were found. */
export function capSaves(g) {
  if (!g.enc || g.enc.phase !== 'combat') return []; const tag = roundTag(g), due = v => v.hp.cur < 1 && (v.ds || DS).st === 'dying' && ((v.ds || DS).r ? v.ds.r !== tag : g.enc.round > 1);
  return [...(g.loot || []).filter(l => l.kind === 'npc' && due(vitals(l))).map(l => ({id: l.id})), ...Object.entries(g.npcs || {}).filter(([k, x]) => g.enc.down[k] && due({hp: x.hp, ds: x.ds})).map(([key]) => ({key}))];
}
/** Whoever lies dying next to `key`, for Stabilise: [{on, name}]. */
export function dyingBy(g, key) {
  const p = g.pos[key]; if (!p) return []; const by = q => q && near(p, q, p.sz || 1) && !sealed(p, q);   // MD-187: not through the wall of a belly
 
  return [...Object.entries(g.dying || {}).filter(([k, x]) => k !== key && x.st === 'dying' && by(g.pos[k])).map(([k]) => ({on: k, name: cname(g, k)})), ...Object.entries(g.npcs || {}).filter(([k, x]) => ((g.enc || {}).down || {})[k] && (x.ds || DS).st === 'dying' && by(g.pos[k])).map(([k]) => ({on: k, name: k.slice(2)})),
    ...(g.loot || []).filter(l => l.kind === 'npc' && (vitals(l).ds || {}).st === 'dying' && by(l)).map(l => ({on: 'l:' + l.id, name: plainName(l.label)}))];
}
/** Every captive in sight and every ally who lies dying, wherever they are: [{on, name}], `on` as in g/tend. */
export const dyingCaptives = g => [...Object.entries(g.npcs || {}).filter(([, x]) => x.hp.cur < 1 && (x.ds || DS).st === 'dying').map(([k]) => ({on: k, name: k.slice(2)})), ...(g.loot || []).filter(l => l.kind === 'npc' && (vitals(l).ds || {}).st === 'dying').map(l => ({on: 'l:' + l.id, name: plainName(l.label)}))];
/** That captive or ally is stable now. */
export const steady = (g, {on}) => on[0] === 'n' ? {...g, npcs: {...g.npcs, [on]: {...g.npcs[on], ds: {...(g.npcs[on].ds || DS), st: 'stable'}}}} : {...g, loot: g.loot.map(l => 'l:' + l.id === on ? {...l, hp: vitals(l).hp, ds: {...vitals(l).ds, st: 'stable'}} : l)};
/** A long rest: every unconscious captive, held or already rescued, comes round with 1 HP (those resting have seen to them); the dead do not. */
export function wakeRested(g) {
  const held = (g.loot || []).filter(l => l.kind === 'npc' && vitals(l).hp.cur < 1 && !isDead(l)), safe = (g.found || []).filter(f => f.kind === 'npc' && f.out); if (!held.length && !safe.length) return g;
  const o = {...g, loot: (g.loot || []).map(l => held.includes(l) ? {...l, ...foundAs(l, 'barely')} : l), found: (g.found || []).map(f => { if (!safe.includes(f)) return f; const {out: _o, ...x} = f; return {...x, label: relabel(f, 'barely breathing')}; })};
  return [...held, ...safe].reduce((x, l) => say(x, `${plainName(l.label)} wakes up after the long rest, with 1 HP.`, {k: 'up', w: `${plainName(l.label)} wakes up after the long rest`}), o);
}
const cname = (g, k) => k[0] === 'c' ? ((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || 'Someone' : k.slice(2);
/** How many somebody carries: rescued captives and the party's own wounded (g.carry, flight.js). At most one for each hand. */
export const loadOf = (g, key) => Object.values(g.npcs || {}).filter(n => n.by === key).length + Object.values(g.carry || {}).filter(by => by === key).length;
/** What a step costs somebody who carries one or two: twice, three times. */
export const dragOf = (g, key) => 1 + Math.max(0, Math.min(2, loadOf(g, key)) - (petCarries(g, key) ? 1 : 0));   // MD-253: a mule takes one of them
/** The nearest free square around `c` (its own with `own`, when that is free). */
export function besideSpot(g, c, free, own = false) {
  if (own && free(g, c.x, c.y)) return {x: c.x, y: c.y};
  for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(g, c.x + dx, c.y + dy)) return {x: c.x + dx, y: c.y + dy};
  return {x: c.x, y: c.y};
}
const near = (a, b, sz = 1) => Math.max(a.x < b.x ? b.x - a.x - (sz - 1) : a.x - b.x, a.y < b.y ? b.y - a.y - (sz - 1) : a.y - b.y) <= 1;

/** Freed in a fight by `key` on its own turn: takes the action and leaves the captive standing (or lying) where it was. */
export function freeInFight(g, l, key) {
  const e = g.enc, acts = e.acts[key] || rulesetOfTable(g).turn.unspent(), kind = l.fights ? NPC.fighter : NPC.commoner; let nk = 'n:' + plainName(l.label);
  for (let i = 2; g.pos[nk] || (g.npcs || {})[nk]; i++) nk = 'n:' + plainName(l.label) + ' ' + i;
  const {hp, ds} = vitals(l), awake = hp.cur > 0, npc = {id: l.id, label: l.label, hp, ...(ds ? {ds: ds.r ? ds : {...ds, r: roundTag(g)}} : {}), ac: kind.ac, mod: kind.mod, fights: !!l.fights, mode: l.fights && hp.cur !== 1 ? 'fight' : 'flee', by: null};   // at 1 HP they make for safety; the DM can say otherwise
  return say({...g, exams: g.exams.filter(x => x.item !== l.id), loot: g.loot.filter(q => q !== l), pos: {...g.pos, [nk]: {x: l.x, y: l.y, sz: 1, reach: 5}}, npcs: {...(g.npcs || {}), [nk]: npc},
    enc: {...e, acts: {...e.acts, [key]: {...acts, action: true}}, down: awake ? e.down : {...e.down, [nk]: true}}}, `${cname(g, key)} frees ${nk.slice(2)}${awake ? hp.cur < hp.max ? `, who has ${hp.cur} of ${hp.max} HP` : '' : ds.st === 'dying' ? ', who is unconscious and dying' : ', who is unconscious'}.`, {k: 'loot', a: key, ...(awake ? {say: {x: l.x, y: l.y, by: nk.slice(2), t: 'Thank you!'}} : {}), w: `frees ${nk.slice(2)}${awake ? '' : ds.st === 'dying' ? ', who is unconscious and dying' : ', who is unconscious'}`});
}
const slot = (e, total) => { const i = e.order.findIndex(k => (e.init[k] ?? 0) < total); return i < 0 ? e.order.length : i; };
const insert = (e, key, total) => { const i = slot(e, total); return {...e, order: [...e.order.slice(0, i), key, ...e.order.slice(i)], init: {...e.init, [key]: total}}; };
/** Into the order: later this round when the roll is lower than the creature now acting, else from the next round. */
export function join(g, key, total) {
  const e = g.enc, later = slot(e, total) > e.turn;
  const enc = later ? insert(e, key, total) : {...e, join: [...(e.join || []), {key, total}]};
  return say({...g, enc}, `${cname(g, key)} joins the fight (initiative ${total}${later ? '' : ', from the next round'}).`, {k: 'join', a: key, ...(later ? {} : {w: 'from the next round'}), x: `Initiative ${total}`});
}
/** At the top of a round: the ones who were waiting take their place. */
export const seatJoined = e => (e.join || []).length ? {...e.join.reduce((x, j) => insert(x, j.key, j.total), e), join: []} : e;

/** Put a carried captive down next to its carrier (who fell, or chose to). `free(g, x, y)` says whether a square can hold it. */
export function putDown(g, nk, free, at = null) {
  const n = (g.npcs || {})[nk], c = n && n.by && g.pos[n.by]; if (!c) return g;
  let spot = at && near(c, at, c.sz || 1) && free(g, at.x, at.y) ? at : null;
  for (let r = 1; r <= 3 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(g, c.x + dx, c.y + dy)) spot = {x: c.x + dx, y: c.y + dy};
  if (!spot) spot = {x: c.x, y: c.y};
  return {...g, pos: {...g.pos, [nk]: {x: spot.x, y: spot.y, sz: 1, reach: 5}}, npcs: {...g.npcs, [nk]: {...n, by: null}}};
}
/** The fight is over, or the party moves on: allies leave the board and count as rescued. `left`: the ones lying uncarried are left behind (leaving the map). */
export function rescued(g, left = false) {
  const all = Object.entries(g.npcs || {}); if (!all.length) return g;
  const out = k => !!(g.enc && g.enc.down[k]), safe = all.filter(([, n]) => !isDead(n)).filter(([k, n]) => !left || n.by || !out(k));
  return {...g, npcs: {}, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => !isAlly(k))), found: [...(g.found || []), ...safe.map(([k, n]) => ({id: n.id, kind: 'npc', label: n.label, ...(g.pos[k] ? {x: g.pos[k].x, y: g.pos[k].y} : {}), by: n.by ? cname(g, n.by) : 'The party', ...(n.hp.cur < 1 ? {out: true} : {})}))].slice(-20)};
}

export function reduceNpc(g, op, ctx, h) {   // h: {dm, owns, active, free}
  const d = isObj(op.d) ? op.d : {}, isDM = op.a === h.dm, e = g.enc, fight = e && e.phase === 'combat';
  switch (op.k) {
    case 'g/join': {   // the DM's device rolls initiative for someone who came into the fight late: a freed captive, a monster that shows up, a character placed mid-fight
      if (!isDM || !fight || e.defeat || !g.pos[d.key] || e.down[d.key] || e.order.includes(d.key) || (e.join || []).some(j => j.key === d.key) || !Number.isInteger(d.total) || d.total < -10 || d.total > 60) return g;
      return join(g, d.key, d.total);
    }
    case 'g/npc': {   // the DM (or the DM's device playing the ally): fight or run, damage, healing, waking, getting away
      const n = (g.npcs || {})[d.key], nm = String(d.key).slice(2); if (!isDM || !n) return g;
      const set = x => ({...g, npcs: {...g.npcs, [d.key]: {...n, ...x}}});
      if (d.mode === 'fight' || d.mode === 'flee') return d.mode === n.mode ? g : say(set({mode: d.mode}), `${nm} ${d.mode === 'fight' ? 'stands and fights' : 'makes for safety'}.`, {k: 'guard', a: d.key, w: d.mode === 'fight' ? 'stands and fights' : 'makes for safety'});
      if (d.gone === true) { if (n.by || !g.pos[d.key]) return g; const {[d.key]: _p, ...pos} = g.pos, {[d.key]: _n, ...npcs} = g.npcs; return say({...g, pos, npcs, found: [...(g.found || []), {id: n.id, kind: 'npc', label: n.label, x: g.pos[d.key].x, y: g.pos[d.key].y, by: 'The party'}].slice(-20)}, `${nm} gets away safely.`, {k: 'guard', a: d.key, w: 'gets away safely'}); }
      if (Number.isInteger(d.save)) {   // a death save, rolled by the DM's device once a round
        if (d.save < 1 || d.save > 20 || !capSaves(g).some(x => x.key === d.key)) return g; const ds = rollSave(g, n.ds || DS, d.save);
        if (rulesetOfTable(g).down.getsUp(d.save)) { const {ds: _d, ...up} = n, base = n.by ? putDown(g, d.key, h.free) : g; return say(lieProne({...base, npcs: {...base.npcs, [d.key]: {...up, by: null, hp: {...n.hp, cur: 1}, mode: 'flee'}}, enc: {...e, down: Object.fromEntries(Object.entries(e.down).filter(([k]) => k !== d.key))}}, d.key), saveLine(nm, 20), saveEvent({a: {a: d.key}, t: {t: d.key, w: 'is awake again'}}, 20)); }
        return say(set({ds}), saveLine(nm, d.save, ds), saveEvent({a: {a: d.key}}, d.save, ds));
      }
      if (isDead(n)) return g;
      const heal = d.wake === true ? 1 : d.heal;
      if (Number.isInteger(heal) && heal > 0 && heal <= 999) {
        const was = e && e.down[d.key], down = e ? Object.fromEntries(Object.entries(e.down).filter(([k]) => k !== d.key)) : null, base = n.by ? putDown(g, d.key, h.free) : g;
        const o = {...base, npcs: {...base.npcs, [d.key]: {...n, ds: undefined, by: null, hp: {...n.hp, cur: Math.min(n.hp.max, n.hp.cur + heal)}}}, ...(e ? {enc: {...e, down}} : {})};
        return was ? say(lieProne(o, d.key), `${nm} wakes up${fight ? ', lying prone' : ''}.`, {k: 'up', t: d.key, w: `wakes up${fight ? ', lying prone' : ''}`}) : o;   // whoever was unconscious is on the ground (run 16, 027)
      }
      if (Number.isInteger(d.dmg) && d.dmg > 0 && d.dmg <= 999) {
        if (n.hp.cur < 1) { const x = n.ds || DS, ds = {...x, ...rulesetOfTable(g).down.hurtDown(x, 1)}, {f} = ds; return say(set({ds}), `${nm} is hurt while down: ${f >= 3 ? 'dead' : `${f} failed death save${f === 1 ? '' : 's'}`}.`, {k: 'down', t: d.key, w: `is hurt while down: ${f >= 3 ? 'dead' : `${f} failed death save${f === 1 ? '' : 's'}`}`}); }
        const cur = Math.max(0, n.hp.cur - d.dmg), o = set({hp: {...n.hp, cur}, ...(cur ? {} : {ds: {...DS, r: roundTag(g)}})});
        return cur > 0 || !e ? o : say({...o, enc: {...e, down: {...e.down, [d.key]: true}}}, `${nm} falls unconscious and is dying.`, {k: 'down', t: d.key, w: 'falls unconscious and is dying'});
      }
      return g;
    }
    case 'g/capt': {   // a captive who is still held: how they are found (scene setup), or their death save for this round
      const l = (g.loot || []).find(q => q.id === d.id && q.kind === 'npc'); if (!isDM || !l) return g; const v = vitals(l), put = x => ({...g, loot: g.loot.map(q => q === l ? {...l, ...x} : q)}), nm = plainName(l.label);
      if (d.state !== undefined) { const o = e ? null : foundAs(l, d.state); return o ? put(o) : g; }   // only while the scene is being set: a captive's HP is fixed until they are rescued (owner, 2026-12-22)
      if (!Number.isInteger(d.save) || d.save < 1 || d.save > 20 || !capSaves(g).some(x => x.id === l.id)) return g;
      if (rulesetOfTable(g).down.getsUp(d.save)) return say(put({hp: {...v.hp, cur: 1}, awake: true, ds: undefined, label: relabel(l, 'barely breathing')}), saveLine(nm, 20), saveEvent({a: {}, nm: `${nm}: `, t: {w: `${nm} is awake again`}}, 20));
      const ds = rollSave(g, v.ds, d.save); return say(put({hp: v.hp, ds, ...(ds.st === 'dead' ? {label: relabel(l, 'dead')} : {})}), saveLine(nm, d.save, ds), saveEvent({a: {}, nm: `${nm}: `}, d.save, ds));
    }
    case 'g/tend': {   // SRD: an action and a DC 10 Wisdom (Medicine) check make the dying stable
      const by = d.key, u = fight && e.acts[by] || {}, who = fight && typeof d.on === 'string' && dyingBy(g, by).find(x => x.on === d.on);
      if (!who || h.active(g) !== by || !(isDM || h.owns(g, op.a, by)) || e.down[by] || u.action || !Number.isInteger(d.total) || d.total < -10 || d.total > 80) return g;
      const o = say({...g, enc: {...e, acts: {...e.acts, [by]: {bonus: false, ...u, action: true}}}}, `${cname(g, by)} ${rulesetOfTable(g).down.tends(d.total) ? `stabilises ${who.name}` : `tries to stabilise ${who.name}, without success`} (Medicine ${d.total}).`, {k: rulesetOfTable(g).down.tends(d.total) ? 'up' : 'guard', a: by, ...(d.on[0] === 'l' ? {w: rulesetOfTable(g).down.tends(d.total) ? `stabilises ${who.name}` : `cannot stabilise ${who.name}`} : {t: d.on, w: rulesetOfTable(g).down.tends(d.total) ? 'stabilises' : 'cannot stabilise'}), x: `Medicine ${d.total}`}); if (d.total < 10) return o;
      if (d.on[0] === 'c') return {...o, dying: {...o.dying, [d.on]: {...o.dying[d.on], st: 'stable', due: false}}};
      return steady(o, d);
    }
    case 'g/carry': {   // pick up an unconscious ally next to you (on your turn), or put it down
      if (typeof d.key === 'string' && d.key[0] === 'c') {   // MD-53: one of the party's own
        const w = d.key, x = (g.dying || {})[w], has = (g.carry || {})[w], by = d.by === null ? has : d.by, c = typeof by === 'string' && by[0] === 'c' && g.pos[by];
        if (!fight || !c || !x || !g.pos[w] || w === by || h.active(g) !== by || !(isDM || h.owns(g, op.a, by)) || e.down[by]) return g;
        if (d.by === null) { const {[w]: _w, ...carry} = g.carry, at = besideSpot(g, c, h.free); return say({...g, carry, pos: {...g.pos, [w]: {...g.pos[w], ...at}}}, `${cname(g, by)} puts ${cname(g, w)} down.`, {k: 'guard', a: by, t: w, w: 'puts down'}); }
        if (has || x.st === 'dead' || g.pos[w].in || loadOf(g, by) >= 2 || !near(c, g.pos[w], c.sz || 1)) return g;
        return say({...g, carry: {...(g.carry || {}), [w]: by}, pos: {...g.pos, [w]: {...g.pos[w], x: c.x, y: c.y}}}, `${cname(g, by)} picks up ${cname(g, w)} and is slower for it.`, {k: 'guard', a: by, t: w, w: 'picks up'});
      }
      const n = (g.npcs || {})[d.key]; if (!n || !fight) return g;
      const by = d.by === null ? n.by : d.by, c = by && by[0] === 'c' && g.pos[by];
      if (!c || h.active(g) !== by || !(isDM || h.owns(g, op.a, by)) || e.down[by]) return g;
      if (d.by === null) { const o = putDown(g, d.key, h.free, Number.isInteger(d.x) && Number.isInteger(d.y) ? {x: d.x, y: d.y} : null); return o === g ? g : say(o, `${cname(g, by)} puts ${d.key.slice(2)} down.`, {k: 'guard', a: by, w: `puts ${d.key.slice(2)} down`}); }
      if (n.by || !e.down[d.key] || !g.pos[d.key] || loadOf(g, by) >= 2 || !near(c, g.pos[d.key], c.sz || 1)) return g;
      const {[d.key]: _p, ...pos} = g.pos;
      return say({...g, pos, npcs: {...g.npcs, [d.key]: {...n, by}}}, `${cname(g, by)} picks up ${d.key.slice(2)} and moves at half speed.`, {k: 'guard', a: by, w: `picks up ${d.key.slice(2)}, at half speed`});
    }
    default: return undefined;
  }
}
