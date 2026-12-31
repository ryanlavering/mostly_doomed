/* PD-342 E3: the encounter state machine for the table game. Pure (no DOM, no pretty_dice imports beyond the map helpers) so it can move to lib/game_table.
   g.enc = null | {phase: 'free' | 'rolling' | 'combat', queue: [{id, a, key, path}], order: [key], init: {key: total}, turn, round, acts: {key: {action, bonus, free}}, dropped: {key: [itemId]}, down: {key: true}}
   free: players queue moves, the DM releases them one at a time (untracked); a visible monster flips to 'rolling'; the DM's g/init sets the order and starts combat;
   combat ends when every monster in the order is down or fled, then back to 'free'. */
import { addBody } from './bodies.js';
import { distOf } from './range.js';
import { groundFor } from './mire.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { tell } from './events.js';
import { standing as anyUp } from './tally.js';
import { houseRule } from './allow.js';
import { creeping } from './quiet.js';
import { noteWalk } from '../map/walk.js';
import { seatJoined, rescued, putDown, isAlly, isDead, dyingCaptives, steady } from './npc.js';
import { seen } from '../map/grid.js';
import { fits, overlaps, pathCost, landed, sizeAt } from '../map/path.js';
import { awardOf } from './xp.js';
import { turnStance, dropStance, lieProne, woundsOf, startLess } from './stance.js';
import { deathOf, areaFor } from './burst.js';
import { targets, clean as cleanTpl } from '../map/template.js';

export const isMonsterKey = k => typeof k === 'string' && k[0] === 'm';
/** Down, dying, stable or dead: such a creature neither blocks the way (its space is difficult ground, SRD: moving through an incapacitated creature) nor takes opportunity attacks. */
export const isOut = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
/** PD-348.23: a foe the table has met and no longer sees. Its token is on the DM's device only; it keeps its place in the order and still counts as in the fight. */
export const isLost = (e, k) => !!(e && e.lost && e.lost[k]);
const gone = (g, e, k) => !!e.down[k] || (!g.pos[k] && !isLost(e, k));
/** The DM may end a fight in which nobody has seen a foe for a whole round. */
export const quietFight = g => { const e = g.enc, u = e && e.phase === 'combat' && !e.defeat && !creeping(g) && e.unseen; return !!u && !visibleMonsters(g).length && (e.round > u.round + 1 || (e.round === u.round + 1 && e.turn >= u.turn)); };
/** MD-67: in Full auto nobody presses that button: after three rounds without a foe in sight the fight is called off by itself. */
export const calmDue = g => quietFight(g) && g.enc.round >= g.enc.unseen.round + 3;
export const QUEUE_MAX = 12;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

/** Captives on the board take up their square like anyone else: nobody ends a move there (owner, 2026-12-21). */
export const captives = g => [...(g.loot || []).filter(l => l.kind === 'npc'), ...(houseRule(g, 'feats') === 'on' ? (g.feats || []).filter(f => f.who) : [])].map(l => ({x: l.x, y: l.y, sz: 1, hostile: false}));
export const fresh = () => ({phase: 'free', queue: [], order: [], init: {}, turn: 0, round: 0, acts: {}, dropped: {}, down: {}, report: null, idle: 0});
/** PD-364: how much of the scene is known; it only grows when something new turns up (ground, an opened door, a reward or captive, one taken, a monster). */
export const knownOf = g => (g.map ? g.map.cells.reduce((n, c) => n + (c !== 'u') + (c === 'O'), 0) : 0) + (g.loot || []).length + 2 * (g.found || []).length + 2 * (g.feats || []).filter(f => f.told).length + Object.keys(g.pos || {}).filter(isMonsterKey).length;
const standing = g => Object.keys(g.pos || {}).filter(k => !isMonsterKey(k) && !isOut(g, k)).length;
/** Rounds of free movement with nothing new: every standing character has had a move (or a search) since the last find, once per round. */
export const quietRounds = g => g.enc && g.enc.phase === 'free' && standing(g) ? Math.floor((g.enc.idle || 0) / standing(g)) : 0;
export const QUIET = 3, QUIET_FIRST = 5;
/** Has there been a fight in this place? */
export const foughtHere = g => !!(Object.keys((g.enc && g.enc.down) || {}).length || (g.bodies || []).length);   // the fallen and the fled of a fight stay noted after it
/** How many quiet rounds are enough. A party that met nobody looks about a little longer before it goes on (owner, 2026-12-24). */
export const quietNeed = g => foughtHere(g) ? QUIET : QUIET_FIRST;
/** The party has seen what there is: enough quiet rounds and no reward left lying in view. The bots stop exploring and the DM is asked where to go. */
export const settled = g => quietRounds(g) >= quietNeed(g) && !(g.loot || []).some(l => l.kind !== 'npc');
const QUIET_OPS = ['g/qgo', 'g/map', 'g/loot', 'g/place', 'g/take', 'g/dreq', 'g/feattold'];
/** PD-478: a bot's step towards a place it knows and has not seen (`way` on the queued move) is not a quiet one: the walk back through known rooms to a closed door used the three rounds up, and the party gave up at the door. At most this many since the last find, so two bots in each other's way do not walk for good. */
export const WAYS = 16;
/** After any op in free movement: a find starts the count again, a move or a search adds to it. */
export function countQuiet(was, g, op) {
  if (g === was || !QUIET_OPS.includes(op.k) || !(g.enc && g.enc.phase === 'free' && was.enc && was.enc.phase === 'free')) return g;
  const news = knownOf(g) > knownOf(was), had = g.enc.ways || 0, way = !news && op.k === 'g/qgo' && had < WAYS && was.enc.queue.some(q => q.way && !g.enc.queue.some(x => x.id === q.id));
  const idle = news || way ? 0 : (g.enc.idle || 0) + (op.k === 'g/qgo' || (op.k === 'g/dreq' && op.d && op.d.act === 'search') ? 1 : 0), ways = news ? 0 : had + (way ? 1 : 0);
  return idle === (g.enc.idle || 0) && ways === had ? g : {...g, enc: {...g.enc, idle, ways}};
}
/** The id of the current turn, for per-turn bookkeeping (movement used, reactions): the encounter's round and turn in combat, else the legacy tracker's round and active row. */
export const tidOf = g => g.enc && g.enc.phase === 'combat' ? g.enc.round * 100 + g.enc.turn : g.proj ? g.proj.round * 100 + Math.max(0, g.proj.rows.findIndex(r => r.active)) : 0;
/** The round for once-per-round bookkeeping (reactions): the encounter's own round in combat, else the legacy tracker's. */
export const roundOf = g => g.enc && g.enc.phase === 'combat' ? g.enc.round : g.proj ? g.proj.round : 0;
/** Has this creature used its reaction? In a fight a reaction comes back at the start of the creature's own turn (passTurn clears the mark), not when the round changes (run 10 friction 012); with only the legacy tracker, once a round. */
export const reactionSpent = (g, k) => rulesetOfTable(g).turn.reactionSpent((g.reacted || {})[k], !!(g.enc && g.enc.phase === 'combat'), roundOf(g));
const without = (o, k) => { const {[k]: _, ...rest} = o || {}; return rest; };
/** The key whose turn it is in combat, else null. */
export const activeKey = g => g.enc && g.enc.phase === 'combat' ? g.enc.order[g.enc.turn] || null : null;
/** PD-365: what changing what is in hand costs a creature right now (the rules': turn.handCost). act: 'draw' | 'stow' | 'drop'; shield: the item is a shield. Returns {ok, use: 'none' | 'free' | 'action', why}. Outside a fight, and for a character not in the order, everything is free. */
export function handCost(g, key, act, shield = false) {
  const e = g.enc;
  if (!e || e.phase !== 'combat' || !e.order.includes(key)) return {ok: true, use: 'none'};
  return rulesetOfTable(g).turn.handCost({active: activeKey(g) === key, dying: !!(g.dying && g.dying[key]), used: e.acts[key]}, act, shield);
}

/** Monster tokens a player can see right now (revealed cells, until line of sight lands: PD-339) and that are still up. */
export const visibleMonsters = g => Object.entries(g.pos).filter(([k, p]) => isMonsterKey(k) && seen(g.map, p) && !(g.enc && g.enc.down[k])).map(([k]) => k);
/** Every token that rolls initiative when a fight starts: the party on the map plus the visible monsters (hidden ones stay out until they show). */
export const combatants = g => Object.keys(g.pos).filter(k => !isMonsterKey(k) || visibleMonsters(g).includes(k));

/** After any change to tokens or the map: a visible monster in the free phase asks for initiative. */
export function afterChange(g) {
  const e = g.enc;
  if (!e) return g;
  if (e.phase === 'free' && visibleMonsters(g).length) return {...g, enc: {...e, phase: 'rolling', queue: []}};
  if (e.phase === 'combat') return checkEnd(g);
  return g;
}

/** Death saves (PD-353, run-5): a character marked down is dying until stable, dead or healed. g.dying[key] = {s, f, st: 'dying'|'stable'|'dead', due}. The save is due at the start of that character's own turn (owner, 2026-12-21: as in the rules): the turn stops there until it is rolled, then passes on; a natural 20 gets up and takes the turn. */
const cname = (g, k) => ((Object.values(g.cards || {}).find(c => c.card && c.card.cid === k.slice(2)) || {card: {}}).card || {}).name || k.slice(2);
const say = (g, text, ev) => tell(g, text, ev);   // PD-459
export const isDying = (g, k) => !!(g.dying && g.dying[k] && g.dying[k].st === 'dying');
/** After a dying character's save (or being made stable) on its own turn, the turn is over. */
const onward = (g, key) => g.enc && g.enc.phase === 'combat' && !g.enc.defeat && activeKey(g) === key ? passTurn(g) : g;
/** Can one more creature stand on this square? */
export const openCell = (g, x, y) => !!g.map && fits(g.map, x, y, 1) && !Object.values(g.pos).some(p => x >= p.x && x < p.x + (p.sz || 1) && y >= p.y && y < p.y + (p.sz || 1)) && !captives(g).some(p => p.x === x && p.y === y);
/** A card for one creature whose save is in and that has nothing left to do: gone when the turn passes (run 15: they piled up). */
const settledCard = x => !!x.on && !!x.save && x.saves[x.on] !== undefined && (!x.dmg || (!x.half && x.saves[x.on] === true));
/** Pass the turn on from `e` (g's encounter, already updated): to the next creature that is up, or to a dying character, whose save is then due. */
export const passTurn = (g, e = g.enc) => {
  let nx = nextLive(e, e.turn, g.pos, g.dying); if (!nx) return {...g, enc: e};
  if (!e.unseen && e.turn >= 0 && Object.keys(e.lost || {}).length && !visibleMonsters(g).length) e = {...e, unseen: {round: e.round, turn: e.turn}};   // the last one in sight fell while another was hidden: from now on nobody is in sight either (MD-70)
  if (nx.wrapped && (e.join || []).length) { e = seatJoined(e); nx = {...nextLive(e, -1, g.pos, g.dying), wrapped: true}; }   // a new round: late arrivals take their place in the order
  const k = e.order[nx.turn], x = g.dying && g.dying[k];
  if ((g.tpl || []).some(settledCard)) g = {...g, tpl: g.tpl.filter(x => !settledCard(x))};
  return startLess(turnStance({...g, reacted: rulesetOfTable(g).turn.reactionBack(g.reacted, k), enc: {...e, turn: nx.turn, round: e.round + (nx.wrapped ? 1 : 0), acts: {}}, ...(rulesetOfTable(g).down.savesNow(x) ? {dying: {...g.dying, [k]: {...x, due: true}}} : {})}, k), k);
};
/** The dying when a fight is over: anyone still standing sees to them (and the list says so); with nobody up, they go on rolling death saves, one after another, unless the DM steps in (run 7 friction 028: they were silently saved). */
const tend = (g, calm = false) => {
  const down = Object.entries(g.dying || {}).filter(([, v]) => v.st === 'dying'), caps = dyingCaptives(g); if (!down.length && !caps.length) return g;
  const helper = Object.keys(g.pos).find(k => !isMonsterKey(k) && !isOut(g, k) && !(isAlly(k) && ((g.npcs || {})[k] || {hp: {cur: 0}}).hp.cur < 1));
  const next = {...g, dying: {...g.dying, ...Object.fromEntries(down.map(([k, v]) => [k, helper ? rulesetOfTable(g).down.stable(v) : {...v, due: true}]))}};
  return down.reduce((x, [k]) => say(x, helper ? `${calm ? '' : 'The fight is over: '}${cname(g, helper)} sees to ${cname(g, k)}, who is stable.` : `${calm ? '' : 'The fight is over, but '}${cname(g, k)} is ${calm ? '' : 'still '}dying and nobody is up to help.`, helper ? {k: 'up', a: helper, t: k} : {k: 'down', t: k, w: 'is dying and nobody is up to help'}), helper ? caps.reduce((x, c) => say(steady(x, c), `${calm ? '' : 'The fight is over: '}${cname(g, helper)} sees to ${c.name}, who is stable.`, {k: 'up', a: helper, ...(c.on[0] === 'n' ? {t: c.on} : {w: `sees to ${c.name}`})}), next) : next);   // a captive is seen to like anybody else (run 16)
};
/** Somebody falls, or is hurt while down, with no fight running (a trap, a death effect after the last blow): whoever is up sees to them at once, unless a death effect is still to come (run 11 friction 020). */
const settle = g => g.enc && (g.enc.phase === 'combat' || (g.enc.burst || []).length) ? g : tend(g, true);
/** Allies step off the board once the fight is over; whether they were lying down is known only to the fight that ended. */
const rescueAfter = (was, g) => {
  const r = rescued({...g, enc: was.enc}), helper = Object.keys(g.pos).find(k => k[0] === 'c' && !isOut({...g, enc: was.enc}, k)), lying = Object.keys(g.npcs || {}).filter(k => was.enc.down[k]);
  return lying.reduce((x, k) => say(x, isDead(g.npcs[k]) ? `${k.slice(2)} did not survive.` : `${g.npcs[k].by ? cname(g, g.npcs[k].by) : 'The party'} carries ${k.slice(2)}, still unconscious, out of danger.`, isDead(g.npcs[k]) ? {k: 'down', t: k, w: 'did not survive'} : {k: 'loot', ...(g.npcs[k].by ? {a: g.npcs[k].by, w: `carries ${k.slice(2)} out of danger`} : {w: `The party carries ${k.slice(2)} out of danger`})}), {...r, enc: g.enc});   // run 10: an unconscious captive left the board without a word
};
export const dropAll = (g, key) => Object.keys(g.npcs || {}).filter(n => g.npcs[n].by === key).reduce((x, n) => putDown(x, n, openCell), g);
/** Who a death effect catches: those in its area at the moment of the death. Whoever walks in or out before the DM deals with it changes nothing (run 12 friction 033). */
const caught = (g, key, name) => { const a = cleanTpl(areaFor(g.pos[key], deathOf(name)), g.map.w, g.map.h); return a ? targets(a, g.pos).filter(k => k !== key && !(isMonsterKey(k) && g.enc.down[k])) : []; };
/** Is a hero on the map, and up, who has no place in the order yet? */
const newcomer = (g, e) => Object.keys(g.pos).some(k => k[0] === 'c' && !e.order.includes(k) && !isOut(g, k));
/** Combat ends when every monster that fights is down or fled: back to free movement. Downed monsters leave the board (a fallen foe in a doorway must not block the way: run-3 R3-2). */
export function checkEnd(g) {
  const e = g.enc;
  if (!e || e.phase !== 'combat') return g;
  if (e.defeat && newcomer(g, e)) { const {defeat: _d, ...on} = e; return checkEnd({...g, enc: on}); }   // somebody comes to a lost fight
  if (!e.defeat) { const party = e.order.filter(k => k[0] === 'c' || (isAlly(k) && ((g.npcs || {})[k] || {}).mode === 'fight')); if (party.length && party.every(k => e.down[k] || !g.pos[k]) && !newcomer(g, e) && !e.order.filter(isMonsterKey).every(k => gone(g, e, k))) return {...g, enc: {...e, defeat: {round: e.round}}}; }   // PD-348 run-1 F3: nobody on the party's side is up: the turns stop and the DM chooses (rewind, the monsters leave, end), instead of the rounds running on. Whoever has just come and joins from the next round is up: without them the fight was lost for this and going on for over.js, and Full auto stood still for good (MD-245)
  const foes = e.order.filter(isMonsterKey), late = (e.join || []).some(j => isMonsterKey(j.key) && !gone(g, e, j.key));
  const left = e.burst || [], calm = x => left.length ? x : rescueAfter(g, tend(x));   // a death effect comes before anybody can see to the fallen (run 11 friction 019)
  if (!late && foes.every(k => gone(g, e, k))) return calm({...g, ...awardOf(g, e, foes), pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => !(isMonsterKey(k) && e.down[k]))), oa: (g.oa || []).filter(o => !(e.down[o.mover] && isMonsterKey(o.mover)) && !(e.down[o.reactor] && isMonsterKey(o.reactor))), enc: {...fresh(), down: e.down, ...(left.length ? {burst: left} : {}), report: {rounds: e.round, foes: foes.map(k => k.slice(2)), party: e.order.filter(k => !isMonsterKey(k) && e.down[k]).length}}});   // the summary the card shows
  return g;
}
const nextLive = (e, from, pos, dying) => {   // the next index after `from` whose token is still on the map and not down; wrapping bumps the round
  const n = e.order.length;
  for (let i = 1; i <= n; i++) { const j = (from + i) % n, k = e.order[j]; if ((pos[k] || (isLost(e, k) && !e.down[k])) && (!e.down[k] || (dying && dying[k] && dying[k].st === 'dying'))) return {turn: j, wrapped: from + i >= n}; }
  return null;
};

/** Reduce an encounter op. Returns the new g, or undefined when the op is not an encounter op. */
export function reduceEnc(g, op, ctx, h) {   // h: {dm, owns(g, a, key), keyOk}
  const d = isObj(op.d) ? op.d : {}, a = op.a, e = g.enc, isDM = a === h.dm;
  switch (op.k) {
    case 'g/enc': {   // the DM starts or stops the encounter
      if (!isDM) return g;
      if (d.stop) {
        if (!e || e.phase !== 'combat') return {...g, enc: null};
        const out = e.order.filter(k => e.down[k]).map(k => k[0] === 'c' ? cname(g, k) : k.slice(2));   // a fight ended by hand leaves no victory report: one line in the event list says how it went
        return rescueAfter(g, tend(say({...g, ...awardOf(g, e, e.order.filter(k => isMonsterKey(k) && e.down[k])), enc: null, pos: Object.fromEntries(Object.entries(g.pos).filter(([k]) => !(isMonsterKey(k) && e.down[k])))}, `Encounter ended by the DM after ${e.round} round${e.round === 1 ? '' : 's'}; ${out.length ? 'down: ' + out.join(', ') : 'nobody is down'}.`)));
      }
      if (d.calm === true) {   // nobody has seen a foe for a round: the ones out of sight are out of this fight (no XP for them), and the party moves freely again
        if (!quietFight(g)) return g; const {lost: _l, unseen: _u, ...on} = e, here = k => !isLost(e, k) || e.down[k];
        const o = checkEnd({...g, enc: {...on, order: e.order.filter(here), join: (e.join || []).filter(j => here(j.key)), turn: 0}});
        return o.enc.phase === 'free' ? say(o, 'No enemy is in sight: the fight is over for now.') : g;
      }
      return g.map ? afterChange({...g, enc: fresh()}) : g;
    }
    case 'g/veil': {   // PD-348.23: the DM's device takes a foe nobody sees off the board; where it goes from here is not in the log. `go`: the DM walked it there by hand, so also on its own turn (PD-428)
      if (!isDM || !e || e.phase !== 'combat' || !isMonsterKey(d.key) || !g.pos[d.key] || e.down[d.key] || (activeKey(g) === d.key && d.go !== true) || !(e.order.includes(d.key) || (e.join || []).some(j => j.key === d.key))) return g;
      const {[d.key]: _p, ...pos} = g.pos, o = {...g, pos, oa: (g.oa || []).filter(x => x.mover !== d.key && x.reactor !== d.key)};
      return say({...o, enc: {...e, lost: {...(e.lost || {}), [d.key]: true}, ...(visibleMonsters(o).length ? {} : {unseen: {round: e.round, turn: e.turn}})}}, `${d.key.slice(2)} is out of sight.`, {k: 'talk', a: d.key, w: 'is out of sight'});
    }
    case 'g/queue': {   // a player queues a move for a token they own (free phase only)
      if (g.dying && g.dying[d.key]) return g;   // unconscious, stable or dead: no moving
      if (!e || e.phase !== 'free' || !h.keyOk(d.key) || !(isDM || h.owns(g, a, d.key)) || !g.pos[d.key] || !Array.isArray(d.path) || !d.path.length || d.path.length > 80) return g;
      const last = d.path[d.path.length - 1];
      if (!isObj(last) || !Number.isInteger(last.x) || !Number.isInteger(last.y)) return g;
      if (e.queue.filter(q => q.a === a).length >= QUEUE_MAX) return g;
      return {...g, enc: {...e, report: null, queue: [...e.queue, {id: a + ':' + op.s, a, key: d.key, path: d.path.map(p => ({x: p.x | 0, y: p.y | 0, ...(p.q ? {q: 1} : {})})), ...(d.way === true ? {way: true} : {})}]}};   // the party is on the move again: the fight report (the aftermath) is over
    }
    case 'g/idle': {   // the DM: keep exploring (the count starts again), or the DM's device found nowhere left to go
      if (!isDM || !e || e.phase !== 'free') return g;
      const idle = d.done ? quietNeed(g) * Math.max(1, standing(g)) : 0;
      return idle === (e.idle || 0) && !e.ways ? g : {...g, enc: {...e, idle, ways: 0}};
    }
    case 'g/unqueue': {   // retract: the submitter or the DM
      const q = e && e.queue.find(x => x.id === d.id);
      return q && (isDM || q.a === a) ? {...g, enc: {...e, queue: e.queue.filter(x => x !== q)}} : g;
    }
    case 'g/qgo': {   // the DM says the next move is available: the head of the queue runs (untracked); an illegal one is dropped
      if (!isDM || !e || e.phase !== 'free' || !e.queue.length) return g;
      const q = d.id === undefined ? e.queue[0] : e.queue.find(x => x.id === d.id); if (!q) return g;   // PD-425: a named one goes before one the DM holds
      const rest = e.queue.filter(x => x !== q), tok = g.pos[q.key], last = q.path[q.path.length - 1];
      let pos = g.pos, walks = g.walks;
      const others = Object.entries(g.pos).filter(([k]) => k !== q.key).map(([k, o]) => ({...o, hostile: isMonsterKey(k) !== isMonsterKey(q.key) && !isOut(g, k)})).concat(captives(g));
      if (tok && g.map && fits(g.map, last.x, last.y, sizeAt(tok, last)) && !pathCost(groundFor(g, q.key), tok, q.path, others, (g.mode && g.mode.diag) || '555', 0, distOf(g)).error) { const end = landed(g.map, tok, last, others); pos = {...g.pos, [q.key]: end}; walks = noteWalk(g, op.s, q.key, tok, q.path, false, end); }   // the whole path is walked: a closed door in the way stops it
      return afterChange({...g, pos, ...(walks ? {walks} : {}), enc: {...e, queue: rest, report: null}});
    }
    case 'g/init': {   // the DM submits the rolls: [{key, total}] for exactly the combatants; starts combat
      if (!isDM || !e || e.phase !== 'rolling' || !Array.isArray(d.rolls)) return g;
      const ok = new Set(combatants(g)), seenK = new Set(), rows = [];
      for (const r of d.rolls) if (isObj(r) && ok.has(r.key) && !seenK.has(r.key) && Number.isFinite(r.total)) { seenK.add(r.key); rows.push({key: r.key, total: r.total}); }
      if (!rows.length) return g;
      rows.sort((x, y) => y.total - x.total);   // stable: ties keep submitted order (the DM breaks them)
      const n = (g.combats | 0) + 1;   // each fight has its number: turn ids repeat from fight to fight, so nothing kept by turn or round may outlive one (run 10 friction 017: movement used in the last fight was still counted)
      const down = {...e.down, ...Object.fromEntries(rows.filter(r => (g.dying || {})[r.key]).map(r => [r.key, true]))};   // who lies there from before is down in this fight too, also on a new map
      const o = {...g, combats: n, use: {}, oa: [], enc: {...e, n, phase: 'combat', order: rows.map(r => r.key), init: Object.fromEntries(rows.map(r => [r.key, r.total])), turn: 0, round: 1, acts: {}, stance: {}, ...(e.leg ? {leg: {}} : {}), queue: [], down}, reacted: {}, award: null, ...(g.rest && !g.rest.rows.some(r => r.st === 'ask') ? {rest: null} : {})};   // the next fight starts: an unclaimed offer for the last one is gone, and so is a rest everyone has answered (run 16, 024)
      return (g.dying || {})[rows[0].key] && rows.some(r => !down[r.key]) ? passTurn(o, {...o.enc, turn: -1}) : o;   // MD-68: the best roll may be that of somebody out cold: the turn goes to the first who has one (nobody ended it, and the fight stood still)
    }
    case 'g/eact': {   // spend the action or bonus action; only the token whose turn it is
      const n = Number.isInteger(d.n) && d.n > 0 && d.n < 1000 ? ` and regains ${d.n} HP` : '';
      if (e && e.phase === 'free' && d.did === 'potion' && g.pos[d.key] && d.key[0] === 'c' && !(g.dying && g.dying[d.key]) && (isDM || h.owns(g, a, d.key))) return say(g, `${cname(g, d.key)} drinks a healing potion${n}.`, {k: 'heal', a: d.key, t: d.key, n: n ? d.n : undefined, w: 'potion'});   // no fight: it costs no action (run 11)
      if (!e || e.phase !== 'combat' || !rulesetOfTable(g).turn.SPENDS.includes(d.act) || activeKey(g) !== d.key || !(isDM || h.owns(g, a, d.key))) return g;
      if (d.next === true) {   // MD-86: one more attack of the same action
        const c = e.acts[d.key]; if (!c || !(c.more > 0) || d.act !== 'action' || typeof d.atk !== 'string' || !d.atk || d.atk.length > 60) return g;
        const more = Math.max(0, Math.min(c.more - 1, Number.isInteger(d.more) ? d.more : 0)); return {...g, enc: {...e, acts: {...e.acts, [d.key]: {...c, atk: d.atk, more, made: [...(c.made || []), d.atk].slice(0, 9)}}}};
      }
      const T = rulesetOfTable(g).turn, cur = e.acts[d.key] || T.unspent(), by = cur.byHand || [];
      if (d.undo === true) return by.includes(d.act) ? {...g, enc: {...e, acts: {...e.acts, [d.key]: {...T.giveBack(cur, d.act), byHand: by.filter((_, i) => i !== by.lastIndexOf(d.act))}}}} : g;   // only a mark set by hand comes off: an attack, a dash or a shield really used it (run 10)
      let next = T.take(cur, d.act, d.act === 'action' && typeof d.atk === 'string' && !!d.atk); if (!next) return g;
      if (d.acts !== undefined) { if (!Number.isInteger(d.acts) || d.acts < 2 || d.acts > 3 || d.act !== 'action') return g; for (let i = 1; i < d.acts; i++) if (!(next = T.take(next, 'action'))) return g; }   // MD-141: an attack that takes more than one
      const go = d.act === 'action' && typeof d.atk === 'string' && d.atk.length <= 60 && Number.isInteger(d.more) && d.more > 0 && d.more <= 7 ? {more: d.more, made: [d.atk]} : {};   // MD-86: Multiattack, Extra Attack: this many more
      const atk = d.act === 'action' && typeof d.atk === 'string' && d.atk.length <= 60 ? {atk: d.atk} : {};   // which weapon the action attacked with: an off-hand attack needs to know (PD-370)
      if (d.did === 'potion' && d.act === 'action') g = say(g, `${cname(g, d.key)} drinks a healing potion${n}.`, {k: 'heal', a: d.key, t: d.key, n: n ? d.n : undefined, w: 'potion'});   // PD-413: what a person did with the action is told like a bot's
      return {...g, enc: {...e, acts: {...e.acts, [d.key]: {...next, ...atk, ...go, ...(d.leveled === true && d.act === 'action' ? {leveled: true} : {}), ...(d.hand === true ? {byHand: [...by, d.act]} : {})}}}};
    }
    case 'g/hand': {   // PD-365: draw, stow or drop a weapon or shield; the reducer works out what it costs (handCost), so the free change is once a turn whoever sends it
      if (!e || e.phase !== 'combat' || !['draw', 'stow', 'drop'].includes(d.act) || typeof d.item !== 'string' || !d.item || d.item.length > 40 || activeKey(g) !== d.key || !(isDM || h.owns(g, a, d.key))) return g;
      const c = handCost(g, d.key, d.act, d.shield === true); if (!c.ok) return g;
      const cur = e.acts[d.key] || rulesetOfTable(g).turn.unspent(), lost = (e.dropped || {})[d.key] || [];
      let dropped = lost;
      if (d.act === 'drop') { if (lost.includes(d.item) || lost.length >= 8) return g; dropped = [...lost, d.item]; } else if (lost.includes(d.item)) dropped = lost.filter(x => x !== d.item);
      const paid = c.use === 'none' || c.use === 'free' ? {...cur, [c.use]: true} : rulesetOfTable(g).turn.take(cur, c.use); if (!paid) return g;   // 'free' is the turn's one free change, not an action
      const o = {...g, enc: {...e, acts: c.use === 'none' ? e.acts : {...e.acts, [d.key]: paid}, dropped: {...(e.dropped || {}), [d.key]: dropped}}}, what = typeof d.name === 'string' ? d.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
      const did = `${d.act === 'draw' ? (lost.includes(d.item) ? 'picks up' : d.shield === true ? 'puts on' : 'draws') : d.act === 'drop' ? 'drops' : d.shield === true ? 'takes off' : 'puts away'} the ${what}`;
      return what ? say(o, `${cname(g, d.key)} ${did}${c.use === 'action' ? ' (action)' : ''}.`, {k: 'guard', a: d.key, w: did}) : o;   // the table sees a change of weapon (run 9)
    }
    case 'g/endturn': {
      const k = activeKey(g);
      if (!k || e.defeat || !(isDM || h.owns(g, a, k))) return g;
      const x = g.dying && g.dying[k];
      if (x && x.st === 'dying' && x.due && !isDM) return g;   // the save comes first; the DM may pass over it
      if (d.hand === true) g = say(g, null, {k: 'turn', a: k});   // PD-459: ended by a person, not by a bot
      return passTurn(x && x.due ? {...g, dying: {...g.dying, [k]: {...x, due: false}}} : g);
    }
    case 'g/down': {   // the DM marks a token down (or fled); the active token going down passes the turn; the last foe ends the fight
      if (isDM && d.key && d.key[0] === 'c' && g.pos[d.key] && !(g.dying && g.dying[d.key]) && !(e && e.phase === 'combat')) {   // a character falls outside a fight: dying all the same, and any move they had waiting is off
        const g1 = dropAll(g, d.key), dead = d.dead === true, D = rulesetOfTable(g).down, x0 = D.fallen(dead, d.crit === true), is = `is ${D.fallWords(dead, x0)}`;
        return settle(say({...g1, dying: {...(g.dying || {}), [d.key]: x0}, ...(e ? {enc: {...e, queue: (e.queue || []).filter(q => q.key !== d.key)}} : {})}, `${cname(g, d.key)} ${is}.`, {k: 'down', t: d.key, w: is}));
      }
      if (!isDM || !e || e.phase !== 'combat' || !(g.pos[d.key] || isLost(e, d.key)) || !e.order.includes(d.key)) return g;
      const hitAt = typeof d.by === 'string' && ((g.oa || []).find(o => o.mover === d.key && o.reactor === d.by && o.tid === tidOf(g)) || {}).at, tk = g.pos[d.key];
      if (hitAt && fits(g.map, hitAt.x, hitAt.y, tk.sz || 1) && !Object.entries(g.pos).some(([k, o]) => k !== d.key && overlaps(hitAt.x, hitAt.y, tk.sz || 1, o))) g = {...g, pos: {...g.pos, [d.key]: {...tk, x: hitAt.x, y: hitAt.y}}};   // an opportunity attack lands before the mover leaves: it falls there, and a death effect starts there (run 12 friction 027)
      const wasActive = activeKey(g) === d.key;
      g = dropAll(g, d.key);   // whoever falls drops the one they carry
      g = dropStance(g, d.key); if (d.fled !== true && !e.down[d.key]) g = addBody(g, d.key, a + ':' + op.s);   // PD-469: it can be searched
      const p = g.pos[d.key], nm = d.key.slice(2), boom = isMonsterKey(d.key) && d.fled !== true && !e.down[d.key] && g.map && p && deathOf(nm) ? {burst: [...(e.burst || []), {name: nm, x: p.x, y: p.y, sz: p.sz || 1, hits: caught(g, d.key, nm)}]} : {};
      let e2 = {...g.enc, down: {...e.down, [d.key]: true}, ...boom}, g2 = {...g, enc: e2};
      if (d.key[0] === 'c' && !(g.dying && g.dying[d.key])) { const D = rulesetOfTable(g).down, x0 = D.fallen(d.dead === true, d.crit === true, woundsOf(g, d.key)), is = `is ${D.fallWords(d.dead === true, x0)}`; g2 = say({...g2, dying: {...(g.dying || {}), [d.key]: x0}}, `${cname(g, d.key)} ${is}.`, {k: 'down', t: d.key, w: is}); }
      else if (d.key[0] !== 'c' && !e.down[d.key]) g2 = say(g2, null, d.fled === true ? {k: 'guard', a: d.key, w: 'flees'} : {k: 'down', t: d.key});
      if (isMonsterKey(d.key)) { const {[d.key]: _t, ...pos} = g2.pos; g2 = {...g2, pos, oa: (g2.oa || []).filter(o => o.mover !== d.key && o.reactor !== d.key)}; }   // its token goes at once, not when the fight ends (owner, 2026-12-23): the body's mark stays, and its square is free
      const ended = checkEnd(g2); if (ended !== g2) return ended;   // the fight is over or lost: nobody's turn
      return wasActive ? passTurn(g2) : g2;
    }
    case 'g/dsave': {   // a dying character's death saving throw: the roll (1-20) comes from its player, its bot, or the DM; the result is worked out here
      const x = g.dying && g.dying[d.key];
      if (!x || x.st !== 'dying' || !x.due || !Number.isInteger(d.n) || d.n < 1 || d.n > 20 || !(isDM || h.owns(g, a, d.key))) return g;
      const nm = cname(g, d.key), D = rulesetOfTable(g).down;
      if (D.getsUp(d.n)) {   // a natural 20: back on their feet with 1 HP (their player taps the heal)
        const {[d.key]: _gone, ...rest} = g.dying, down = e ? Object.fromEntries(Object.entries(e.down).filter(([k]) => k !== d.key)) : null;
        return say(lieProne({...g, dying: rest, ...(e ? {enc: {...e, down}} : {}), fx: [...(g.fx || []), {id: a + ':' + op.s, key: d.key, kind: 'heal', n: 1, label: `${nm} rolled a natural 20 on a death save: back at 1 HP`}].slice(-10)}, d.key), `${nm}: death save 20. ${e && e.phase === 'combat' ? 'Awake again with 1 HP, lying on the ground.' : 'Back on their feet with 1 HP!'}`, [{k: 'dsave', a: d.key, n: 20}, {k: 'up', t: d.key, w: !anyUp(g) ? 'rolls a 20 with everyone down, and gets up' : e && e.phase === 'combat' ? 'is awake again, lying on the ground' : 'is back on their feet'}]);
      }
      const {s: s2, f: f2, st} = D.deathSave(x, d.n), tally = D.tallyWords({s: s2, f: f2});
      return onward(say({...g, dying: {...g.dying, [d.key]: {s: s2, f: f2, st, due: st === 'dying' && !(e && e.phase === 'combat')}}}, `${nm}: ${D.saveName} ${d.n} (${tally})${st === 'stable' ? ': stable' : st === 'dead' ? ': dead' : ''}.`, {k: 'dsave', a: d.key, n: d.n, w: st === 'stable' ? 'stable' : st === 'dead' ? 'dead' : D.saveMark({s: s2, f: f2}, d.n), x: tally}), d.key);
    }
    case 'g/burst': {   // the DM has dealt with (or skipped) a death effect; when the fight is already over, the fallen are seen to now
      if (!isDM || !e || !(e.burst || []).some(b => b.name === d.name)) return g;
      const burst = e.burst.filter(b => b.name !== d.name), o = {...g, enc: {...e, burst}};
      return burst.length || e.phase === 'combat' ? o : rescueAfter(o, tend(o));
    }
    case 'g/dfail': {   // damage at 0 HP: a failed death save, two from a critical hit; as much as the maximum kills (SRD). It ends being stable
      const x = g.dying && g.dying[d.key]; if (!isDM || !x || x.st === 'dead' || ![1, 2].includes(d.n)) return g;
      const D = rulesetOfTable(g).down, now = D.hurtDown(x, d.n, d.dead === true, woundsOf(g, d.key)), {st} = now; if (now === x) return g;   // rules under which a blow does nothing more to the fallen
      const o = say({...g, dying: {...g.dying, [d.key]: {...now, due: st === 'dying' && !!x.due}}}, `${cname(g, d.key)} is hurt while down: ${st === 'dead' ? 'dead' : D.hurtWords(now)}.`, {k: 'down', t: d.key, w: `is hurt while down: ${st === 'dead' ? 'dead' : D.hurtWords(now)}`});
      return st === 'dead' && x.due ? onward(o, d.key) : settle(o);
    }
    case 'g/stabilize': {   // the DM rules a dying character stable (a Medicine check, a spell, a potion)
      const x = g.dying && g.dying[d.key];
      return isDM && x && x.st === 'dying' ? onward(say({...g, dying: {...g.dying, [d.key]: rulesetOfTable(g).down.stable(x)}}, `${cname(g, d.key)} is stabilised.`, {k: 'up', t: d.key, w: 'is stabilised'}), d.key) : g;
    }
    case 'g/revive': {   // the DM brings a character back (healed above 0 HP): out of dying and back into the order
      if (!isDM || !g.dying || !g.dying[d.key]) return g;
      const {[d.key]: _gone, ...rest} = g.dying;
      return say(lieProne({...g, dying: rest, ...(e ? {enc: {...e, down: Object.fromEntries(Object.entries(e.down).filter(([k]) => k !== d.key))}} : {})}, d.key), d.life === true && g.dying[d.key].st === 'dead' ? `${cname(g, d.key)} is brought back to life.` : e && e.phase === 'combat' ? `${cname(g, d.key)} is awake again, lying on the ground.` : `${cname(g, d.key)} is back on their feet.`, {k: 'up', t: d.key, w: d.life === true && g.dying[d.key].st === 'dead' ? 'is brought back to life' : e && e.phase === 'combat' ? 'is awake again' : 'is back on their feet'});
    }
    case 'g/leave': {   // the DM leaves the map: to no map (to: null) or on to another one (g/map follows); tokens are cleared, the party is placed again
      if (!isDM) return g;
      g = rescued(g, true);
      if (g.rest && !g.rest.rows.some(r => r.st === 'ask')) g = {...g, rest: null};   // a rest everyone has answered and a closed vote belong to the place left behind (runs 8 and 9); an open one still wants its answers
      if (g.vote && !g.vote.open) g = {...g, vote: null};
      return {...g, enc: null, map: d.keep ? g.map : null, pos: {}, oa: [], tpl: [], conc: [], dlog: [], exams: [], tries: [], elog: [], bodies: [], feats: [], dying: Object.fromEntries(Object.entries(g.dying || {}).filter(([, x]) => x.st === 'dead' || (x.st === 'stable' && g.flight && g.flight.st === 'gone')))};   // the dead stay dead, and whoever was carried out of a lost fight is still out cold (MD-53); the door lines belong to the map left behind (run-1 F10)
    }
    default: return undefined;
  }
}
