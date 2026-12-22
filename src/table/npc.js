/* PD-363: rescued captives, and anyone who joins a fight that is already running. Pure (no DOM, no imports from encounter.js, which uses this file).
   A captive on the board is loot of kind 'npc' ({awake, fights}). Freed during a fight it becomes an ally token 'n:<name>' with a record in g.npcs:
     {id, label, hp: {cur, max}, ac, mod, fights, mode: 'fight'|'flee', by: null|'c:<cid>' (who carries it)}
   Awake: rolls initiative and fights or runs, by what it is; the DM can change that. Unconscious (enc.down): has no turn, can be carried at half speed, wakes when healed.
   enc.join = [{key, total}]: joined with a higher roll than the creature now acting, so they act from the next round on (the order is never shifted under a running turn). */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const say = (g, text) => ({...g, elog: [...(g.elog || []), text].slice(-8)});
export const isAlly = k => typeof k === 'string' && k[0] === 'n';
export const plainName = label => String(label || 'Captive').replace(/\s*\(.*\)$/, '').slice(0, 36);
export const NPC = {fighter: {hp: 9, ac: 11, mod: 1, atk: {key: 'n0', label: 'Club', type: 'bludgeoning', how: {weapon: true}, reach: 5, bonus: 3, dmg: '1d6+1'}}, commoner: {hp: 4, ac: 10, mod: 0, atk: {key: 'n0', label: 'Improvised weapon', type: 'bludgeoning', how: {weapon: true}, reach: 5, bonus: 2, dmg: '1d4'}}};
export const statsOf = n => n && n.fights ? NPC.fighter : NPC.commoner;
/** A freed ally's saving throw: d20 and its one modifier, the better of two when it dodges (run 13: the DM's Roll button knew only characters and monsters). */
export function allySave(n, dc, adv = false, rng = Math.random) {
  const d20 = () => 1 + Math.floor(rng() * 20), die = adv ? Math.max(d20(), d20()) : d20(), total = die + ((n || {}).mod || 0);
  return {ok: true, die, total, pass: total >= dc};
}
const cname = (g, k) => k[0] === 'c' ? ((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || 'Someone' : k.slice(2);
export const carriedBy = (g, key) => Object.keys(g.npcs || {}).find(n => g.npcs[n].by === key) || null;
const near = (a, b, sz = 1) => Math.max(a.x < b.x ? b.x - a.x - (sz - 1) : a.x - b.x, a.y < b.y ? b.y - a.y - (sz - 1) : a.y - b.y) <= 1;

/** Freed in a fight by `key` on its own turn: takes the action and leaves the captive standing (or lying) where it was. */
export function freeInFight(g, l, key) {
  const e = g.enc, acts = e.acts[key] || {action: false, bonus: false}, kind = l.fights ? NPC.fighter : NPC.commoner; let nk = 'n:' + plainName(l.label);
  for (let i = 2; g.pos[nk] || (g.npcs || {})[nk]; i++) nk = 'n:' + plainName(l.label) + ' ' + i;
  const awake = !!l.awake, npc = {id: l.id, label: l.label, hp: {cur: awake ? kind.hp : 0, max: kind.hp}, ac: kind.ac, mod: kind.mod, fights: !!l.fights, mode: l.fights ? 'fight' : 'flee', by: null};
  return say({...g, exams: g.exams.filter(x => x.item !== l.id), loot: g.loot.filter(q => q !== l), pos: {...g.pos, [nk]: {x: l.x, y: l.y, sz: 1, reach: 5}}, npcs: {...(g.npcs || {}), [nk]: npc},
    enc: {...e, acts: {...e.acts, [key]: {...acts, action: true}}, down: awake ? e.down : {...e.down, [nk]: true}}}, `${cname(g, key)} frees ${nk.slice(2)}${awake ? '' : ', who is unconscious'}.`);
}
const slot = (e, total) => { const i = e.order.findIndex(k => (e.init[k] ?? 0) < total); return i < 0 ? e.order.length : i; };
const insert = (e, key, total) => { const i = slot(e, total); return {...e, order: [...e.order.slice(0, i), key, ...e.order.slice(i)], init: {...e.init, [key]: total}}; };
/** Into the order: later this round when the roll is lower than the creature now acting, else from the next round. */
export function join(g, key, total) {
  const e = g.enc, later = slot(e, total) > e.turn;
  const enc = later ? insert(e, key, total) : {...e, join: [...(e.join || []), {key, total}]};
  return say({...g, enc}, `${cname(g, key)} joins the fight (initiative ${total}${later ? '' : ', from the next round'}).`);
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
  const out = k => !!(g.enc && g.enc.down[k]), safe = all.filter(([k, n]) => !left || n.by || !out(k));
  return {...g, npcs: {}, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => !isAlly(k))), found: [...(g.found || []), ...safe.map(([, n]) => ({id: n.id, kind: 'npc', label: n.label, by: n.by ? cname(g, n.by) : 'The party'}))].slice(-20)};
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
      if (d.mode === 'fight' || d.mode === 'flee') return d.mode === n.mode ? g : say(set({mode: d.mode}), `${nm} ${d.mode === 'fight' ? 'stands and fights' : 'makes for safety'}.`);
      if (d.gone === true) { if (n.by || !g.pos[d.key]) return g; const {[d.key]: _p, ...pos} = g.pos, {[d.key]: _n, ...npcs} = g.npcs; return say({...g, pos, npcs, found: [...(g.found || []), {id: n.id, kind: 'npc', label: n.label, by: 'The party'}].slice(-20)}, `${nm} gets away safely.`); }
      const heal = d.wake === true ? 1 : d.heal;
      if (Number.isInteger(heal) && heal > 0 && heal <= 999) {
        const was = e && e.down[d.key], down = e ? Object.fromEntries(Object.entries(e.down).filter(([k]) => k !== d.key)) : null, base = n.by ? putDown(g, d.key, h.free) : g;
        const o = {...base, npcs: {...base.npcs, [d.key]: {...n, by: null, hp: {...n.hp, cur: Math.min(n.hp.max, n.hp.cur + heal)}}}, ...(e ? {enc: {...e, down}} : {})};
        return was ? say(o, `${nm} wakes up.`) : o;
      }
      if (Number.isInteger(d.dmg) && d.dmg > 0 && d.dmg <= 999) {
        const cur = Math.max(0, n.hp.cur - d.dmg), o = set({hp: {...n.hp, cur}});
        return cur > 0 || !e ? o : say({...o, enc: {...e, down: {...e.down, [d.key]: true}}}, `${nm} falls unconscious.`);
      }
      return g;
    }
    case 'g/carry': {   // pick up an unconscious ally next to you (on your turn), or put it down
      const n = (g.npcs || {})[d.key]; if (!n || !fight) return g;
      const by = d.by === null ? n.by : d.by, c = by && by[0] === 'c' && g.pos[by];
      if (!c || h.active(g) !== by || !(isDM || h.owns(g, op.a, by)) || e.down[by]) return g;
      if (d.by === null) { const o = putDown(g, d.key, h.free, Number.isInteger(d.x) && Number.isInteger(d.y) ? {x: d.x, y: d.y} : null); return o === g ? g : say(o, `${cname(g, by)} puts ${d.key.slice(2)} down.`); }
      if (n.by || !e.down[d.key] || !g.pos[d.key] || carriedBy(g, by) || !near(c, g.pos[d.key], c.sz || 1)) return g;
      const {[d.key]: _p, ...pos} = g.pos;
      return say({...g, pos, npcs: {...g.npcs, [d.key]: {...n, by}}}, `${cname(g, by)} picks up ${d.key.slice(2)} and moves at half speed.`);
    }
    default: return undefined;
  }
}
