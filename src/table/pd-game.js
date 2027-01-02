/* v5.1 game module for game_table (seam: {id, init, reduce(g, op, ctx), onLeave}). Design: docs/design/v5.1-table.md.
   Everything here is public to every member: private data never becomes an op (see project.js). */
import { standing } from './turns.js';
import { kindName } from './kinds.js';   // MD-285
import { reduceDm, noteMoved } from './standin.js';
import { runTrail, reduceDeus } from './trail.js';
import { runTally, cleanTally } from './tally.js';
import { runLamps, reduceLamps, cleanLamps, seesIn } from './lamps.js';   // MD-102
import { reduceWorld } from './worldstate.js';   // MD-30
import { reduceStory } from './story.js';   // MD-33
import { reduceSaga } from './saga.js';   // MD-251
import { reduceQuests } from './questlist.js';   // MD-244
import { reduceFolk } from './folklist.js';   // MD-252
import { reduceClock, runClock, cleanClock } from './clock.js';
import { DEFAULT_RULES } from '../characters.js';
import { rulesetOfTable } from '../rulesets/table.js';
import {noteStep, reduceUnstep} from './unstep.js';
import { reducePause } from './pause.js';
import { decode, seen } from '../map/grid.js';
import { cleanCard, rowCid } from './project.js';
import { pathCost, fits, stands, overlaps, landed } from '../map/path.js';
import { provokes, leavingFrom } from '../map/oa.js';
import { reduceOffturn, mayReact } from './offturn.js';
import { reduceRebuke } from './rebuke.js';
import { runGut, reduceGut, gutOf } from './gullet.js';   // MD-186
import { reduceEnc, afterChange, activeKey, tidOf, roundOf, reactionSpent, isOut, captives, countQuiet, isMonsterKey, openCell, isLost } from './encounter.js';
import { reduceXp } from './xp.js';
import { plainName, reduceNpc, freeInFight, dragOf, cleanVitals, isDead, vitals } from './npc.js';
import { reduceRest } from './rest.js';
import { reduceVote } from './vote.js';
import { runOrders, reduceOrders } from './orders.js';   // MD-59
import { unaware } from './quiet.js';   // MD-171
import { runFlight, reduceFlight, voteOpen, cleanFlight, cleanCarry } from './flight.js';   // MD-53
import { reduceAllow, pending, counting, dmCall, CALL_OPS, healRule, houseRule } from './allow.js';
import { reduceResult } from './result.js';
import { reduceConc, cleanConc } from './conc.js';
import { reduceTries } from './tries.js';
import { reduceBodies } from './bodies.js';
import { reduceChests } from './chests.js';
import { reduceTraps } from './traps.js';
import { release, backAgain, rewound } from './taken.js';
import { reduceBrawl } from './brawl.js';
import { reduceHerd } from './herd.js';
import { reducePets, cleanPets } from './pets.js';
import { reduceFeats } from './feats.js';
import { answered } from './secrets.js';
import { noteKeys, keyFor, cleanKeys, useKey } from './keys.js';
import { reduceTrade } from './trade.js';
import { reducePowers, cleanBoons, dropDice, rageTurn } from './powers.js';
import { reduceBoons, failedBoon, boonLaid, spellsOn } from './boons.js';
import { layMire, metMire, haltAt, mirePart, spared, groundFor, followMire } from './mire.js';   // MD-209
import { cannot, reduceStance, afterSave, standCost, standUp, failsSave, saveLaid, auraMet, spotted, walkPays, keepWounds } from './stance.js';
import { runOf } from './conds.js';
import { reduceSpells, cleanSpell, harmWord, befell } from './spells.js';
import { noteWalk, lit, goneFrom } from '../map/walk.js';
import { cleanShot } from '../map/shots.js';
import { targets, clean as cleanTpl, ABILITIES } from '../map/template.js';
import { tell, stamp } from './events.js';
import { moodPart } from '../map/scenetables.js';
import { seenWays } from '../map/entries.js';
import { owns, firstOf, entriesOf, uidOf, alsoId, ALSO_MAX, guestEntry } from './owners.js';
import { reduceGuests, standDown } from './guests.js';   // MD-129
export const FEED_MAX = 200, IMG_MAX = 12000;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const TOKEN_KINDS = ['disc', 'standee'];
const cleanToken = t => {
  if (!isObj(t)) return null;
  const o = {kind: TOKEN_KINDS.includes(t.kind) ? t.kind : 'disc', color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#888888', initial: String(t.initial || '').slice(0, 3)};
  if (typeof t.img === 'string' && t.img.startsWith('data:image/') && t.img.length <= IMG_MAX) o.img = t.img;
  return o;
};

const condsOf = (g, key) => { const r = g.proj && g.proj.rows.find(x => key[0] === 'c' ? rowCid(Object.values(g.cards), x) === key.slice(2) : x.name === key.slice(2)); return (r && r.conds) || []; };
const keyOk = k => typeof k === 'string' && /^[cmn]:.{1,38}$/.test(k);
const activeCid = g => { const r = g.proj && g.proj.rows.find(x => x.active); return r && rowCid(Object.values(g.cards), r); };
const tokenOf = (g, key) => g.pos[key] && {...g.pos[key]};
const othersOf = (g, key) => Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({...p, hostile: isMonsterKey(k) !== isMonsterKey(key) && !isOut(g, k)})).concat(captives(g));
/** Everyone who could react to `key` moving, as map/oa.js provokes() wants them. */
const flitsBy = (g, k) => isMonsterKey(k) && !!(rulesetOfTable(g).threat.knacks(kindName(g, k)) || {}).flyby;   // MD-163: nobody strikes at an owl that flies off
export const reactorsFor = (g, key) => flitsBy(g, key) ? [] : Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({key: k, ...p, ...(rulesetOfTable(g).turn.reactsWithin ? {any: true} : {}), hostile: isMonsterKey(k) !== isMonsterKey(key) && !isOut(g, k), reacted: reactionSpent(g, k) || unaware(g, k) || !rulesetOfTable(g).turn.reacts({foe: isMonsterKey(k), name: k.slice(2), cls: (((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card) || {}).cls}) || !!spellsOn(g, k).turned || !seesIn(g, k, key), conds: condsOf(g, k)}));
/** The same, for a warning before the walk: where only some can strike back, that a foe is one of them is not told beforehand. */
export const warnedOf = (g, key) => { const l = reactorsFor(g, key); return rulesetOfTable(g).turn.reactsSecret ? l.filter(r => !isMonsterKey(r.key)) : l; };
const nameIn = (g, k) => k[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {card: {}}).card.name || '?' : k.slice(2);
/** PD-459: a roll as an event: whose it is by its label or its roller; a label of the DM's that names nobody on the board is left out (a set's name could give a hidden monster away). */
function rollEvent(g, uid, r, dm) {
  const label = String(r.label || '').slice(0, 120), bot = r.notation === 'bot';
  if (bot) return {k: 'talk', w: label};
  const chars = Object.values(g.cards).filter(c => !c.away && c.card.name).map(c => ['c:' + c.card.cid, c.card.name]), foes = Object.keys(g.pos).filter(k => k[0] === 'm').map(k => [k, k.slice(2)]);
  const hit = [...chars, ...foes].sort((x, y) => y[1].length - x[1].length).find(([, n]) => label === n || label.startsWith(n + ' ') || label.startsWith(n + ':')), own = uid !== dm && firstOf(g, uid);
  const a = hit ? hit[0] : own ? 'c:' + own.card.cid : null, rest = hit ? label.slice(hit[1].length).replace(/^[\s·:]+/, '') : a || uid !== dm ? label : '';
  return {k: 'roll', ...(a ? {a} : {}), n: Number.isInteger(r.total) && r.total >= 0 ? r.total : undefined, w: rest || String(r.notation || '').slice(0, 40), x: [r.notation, r.detail].filter(Boolean).join(': ')};
}
/** MD-102: what a monster's token says about the dark: how far it sees, and the light it holds. */
const sightOf = d => ({...(Number.isInteger(d.dv) && d.dv >= 0 && d.dv <= 300 ? {dv: d.dv} : {}), ...(typeof d.lamp === 'string' && d.lamp && d.lamp.length <= 12 ? {lamp: d.lamp} : {})});
/** MD-87: the full size of one that is squeezed in; nothing for all others. */
const bigOf = (d, sz) => Number.isInteger(d.big) && d.big === sz + 1 && d.big <= 4 ? {big: d.big} : {};
const freshUse = (g, key) => { const u = g.use[key], tid = tidOf(g); return u && u.tid === tid ? u : rulesetOfTable(g).turn.freshMove(tid); };
const PACE_IDS = ['ludicrous', 'faster', 'fast', 'normal', 'slow'];
export const CHECK_SKILLS = ['perception', 'investigation', 'medicine', 'insight', 'survival'];
/** MD-19: a member takes one of their further characters out of the party again; not in the middle of a fight, where it holds a place in the order. */
function dropAlso(g, a, cid) {
  const id = alsoId(cid), e = g.cards[id], key = 'c:' + cid;
  if (!e || e.of !== a || (g.enc && g.enc.phase !== 'free' && !g.enc.defeat)) return g;
  const {[id]: _e, ...cards} = g.cards, {[key]: _p, ...pos} = g.pos, not = x => x.key !== key;
  return {...g, cards, pos, dreq: g.dreq.filter(not), fx: g.fx.filter(not), ...(g.enc ? {enc: {...g.enc, queue: g.enc.queue.filter(not)}} : {})};
}
/** The ops that the rule set's check, turn and down decide: at a table of rules this version does not know they change nothing (rule 4 of docs/design/rule-sets.md). */
export const RULE_OPS = new Set(['g/tpl', 'g/tplsave', 'g/checkres', 'g/tryroll', 'g/eact', 'g/act', 'g/hand', 'g/stance', 'g/cond', 'g/ready', 'g/move', 'g/react', 'g/endturn', 'g/down', 'g/dsave', 'g/dfail', 'g/stabilize', 'g/revive', 'g/npc', 'g/capt', 'g/tend', 'g/rest', 'g/restans', 'g/resthd', 'g/award']);
/** Only characters of the table's rule set can join it. */
const ofRules = (g, card) => (card.rules || DEFAULT_RULES) === (g.rules || DEFAULT_RULES);
export const game = {
  id: 'pretty-dice',
  /** PD-348.7: leaving as the DM strands the table (the map and hidden monsters are on this device); say so and point at the handoff. */
  leaveNote(v) {
    const mine = guestEntry(v.game || {}, v.me); if (mine) return `${mine.card.name} goes back to the bots.`;   // MD-129
    const g = v.game || {}, dm = g.dm || v.host, others = (v.members || []).filter(m => !m.me && m.online);
    return dm === v.me && others.length ? `You are the DM and ${others.length} other${others.length === 1 ? ' is' : 's are'} here. If you leave, nobody can run the table and the map and hidden monsters go with you. Cancel and use "Hand over the DM role" under More > This device first.` : '';
  },
  /** Leaving as the DM: who could take over (the people here). The hand-over itself is wired by tablepane (leaveHandoff). */
  leaveChoices(v) {
    const g = v.game || {}, dm = g.dm || v.host;
    return dm === v.me && typeof this.leaveHandoff === 'function' ? (v.members || []).filter(m => !m.me && m.online).map(m => ({uid: m.uid, name: m.name})) : [];
  },
  dropRefused: true, hostNote: 'The host runs the connection only. The DM role stays where it is; to change the DM use "Hand over the DM role" at the bottom of this panel.',   // a refused op is never published: the log is public (see lib/game_table Table.submit)
  init: () => ({trail: {at: 0, by: {}}, tally: null, lamps: {}, dm: null, cards: {}, proj: null, projV: 0, feed: [], tokens: {}, reqs: [], claims: [], released: {}, map: null, pos: {}, use: {}, oa: [], tpl: [], pool: {}, loot: [], found: [], exams: [], tries: [], elog: [], events: [], dying: {}, fx: [], dreq: [], dlog: [], enc: null, npcs: {}, bodies: [], feats: [], boons: {}, flight: null, carry: {}, orders: null, award: null, fights: 0, rest: null, clock: null, world: null, story: null, vote: null, reacted: {}, conc: [], standin: null, mode: {move: 'turn', diag: '555', pace: 'normal'}}),

  reduce(g, op, ctx) { const done = runOrders(g, runGut(g, runFlight(g, rageTurn(followMire(noteKeys(g, game.reduceAll(g, op, ctx))), g, op), op), op)), out = done !== g && (done.pos !== g.pos || done.map !== g.map) && op.k !== 'g/undo' && houseRule(done, 'peek') === 'once' ? spotted(done) : done, n = runTally(g, noteMoved(noteStep(g, runTrail(g, runClock(g, countQuiet(g, out === g ? g : stamp(runLamps(keepWounds(g, out, op)), op), op), op), op), op), g, op), op); return n !== g && ['g/enc', 'g/leave'].includes(op.k) && ((n.decl || []).length || (n.res || []).length) ? {...n, decl: [], res: []} : n; },   // what waited for the DM belongs to the encounter it came from (PD-425)
  reduceAll(g, op, ctx) {
    if (CALL_OPS.has(op.k) && op.a !== (g.dm || ctx.host) && (dmCall(g, g.dm || ctx.host) || voteOpen(g))) return g;   // PD-447: the DM's call comes first, and so does the vote (MD-53)
    const pz = reducePause(g, op, ctx, {dm: g.dm || ctx.host});   // PD-348.34: first, a paused table takes no moves
    if (pz !== undefined) return pz;
    const us = reduceUnstep(g, op, ctx, {dm: g.dm || ctx.host});   // PD-464
    if (us !== undefined) return us;
    if (RULE_OPS.has(op.k) && !rulesetOfTable(g).known) return g;
    if (cannot(g, op)) return g;   // P19-1: paralyzed, stunned, ...: no action, reaction or movement
    const ck = reduceClock(g, op, ctx, {dm: g.dm || ctx.host}); if (ck !== undefined) return ck;
    const wd = reduceWorld(g, op, ctx, {dm: g.dm || ctx.host}); if (wd !== undefined) return wd;
    const sy = reduceStory(g, op, {dm: g.dm || ctx.host}); if (sy !== undefined) return sy;   // MD-33
    const sg = reduceSaga(g, op, ctx, {dm: g.dm || ctx.host, owns}); if (sg !== undefined) return sg;   // MD-251
    const qu = reduceQuests(g, op, {dm: g.dm || ctx.host}); if (qu !== undefined) return qu;   // MD-244
    const fo = reduceFolk(g, op, {dm: g.dm || ctx.host}); if (fo !== undefined) return fo;   // MD-252
    const e = reduceEnc(g, op, ctx, {dm: g.dm || ctx.host, owns, keyOk});
    if (e !== undefined) return e !== g && ['g/init', 'g/leave'].includes(op.k) ? dropDice(e) : e;
    const pw = reducePowers(g, op, ctx, {dm: g.dm || ctx.host, owns, active: activeKey});   // MD-28
    if (pw !== undefined) return pw;
    const bo = reduceBoons(g, op, ctx, {dm: g.dm || ctx.host, owns, mayReact}); if (bo !== undefined) return bo;   // MD-50
    const lm = reduceLamps(g, op, {dm: g.dm || ctx.host, owns, active: activeKey}); if (lm !== undefined) return lm;   // MD-102
    const fl = reduceFlight(g, op, {dm: g.dm || ctx.host, owns}); if (fl !== undefined) return fl;   // MD-53
    const gu = reduceGuests(g, op, {dm: g.dm || ctx.host}); if (gu !== undefined) return gu;   // MD-129
    const od = reduceOrders(g, op, {dm: g.dm || ctx.host}); if (od !== undefined) return od;   // MD-59
    const x = reduceXp(g, op, ctx, {dm: g.dm || ctx.host});   // PD-360
    if (x !== undefined) return x;
    const bd = reduceBodies(g, op, ctx, {dm: g.dm || ctx.host, owns});   // PD-469
    if (bd !== undefined) return bd;
    const trp = reduceTraps(g, op, {dm: g.dm || ctx.host}); if (trp !== undefined) return trp;   // MD-238
    const ch = reduceChests(g, op, ctx, {dm: g.dm || ctx.host});   // MD-175
    if (ch !== undefined) return ch;
    const br = reduceBrawl(g, op, ctx, {dm: g.dm || ctx.host, owns}); if (br !== undefined) return br;   // MD-242
    const hd = reduceHerd(g, op, {dm: g.dm || ctx.host}); if (hd !== undefined) return hd;   // MD-253
    const pt = reducePets(g, op, {dm: g.dm || ctx.host, owns}); if (pt !== undefined) return pt;
    const dx = reduceDeus(g, op, {dm: g.dm || ctx.host}); if (dx !== undefined) return dx;   // MD-51
    const ft = reduceFeats(g, op, ctx, {dm: g.dm || ctx.host, owns});   // MD-24
    if (ft !== undefined) return ft;
    const td = reduceTrade(g, op, ctx, {dm: g.dm || ctx.host, owns}); if (td !== undefined) return td;   // MD-32
    const nr = reduceNpc(g, op, ctx, {dm: g.dm || ctx.host, owns, active: activeKey, free: openCell});   // PD-363
    if (nr !== undefined) return nr !== g && op.k === 'g/npc' ? afterChange(nr) : nr;
    const rs = reduceRest(g, op, ctx, {dm: g.dm || ctx.host});   // PD-361
    if (rs !== undefined) return rs;
    const tr = reduceTries(g, op, ctx, {dm: g.dm || ctx.host, owns});   // PD-413
    if (tr !== undefined) return tr;
    const gt = reduceGut(g, op, g.dm || ctx.host, owns); if (gt !== undefined) return gt;   // MD-186
    const ot = reduceOffturn(g, op, ctx, {dm: g.dm || ctx.host, owns}); if (ot !== undefined) return ot;   // MD-181, MD-182
    const rb = reduceRebuke(g, op, {dm: g.dm || ctx.host, owns}); if (rb !== undefined) return rb;   // MD-293
    const sn = reduceStance(g, op, ctx, {dm: g.dm || ctx.host, owns, active: activeKey, spent: reactionSpent, round: roundOf, use: freshUse});   // PD-413: Dodge, Help, Hide, Ready
    if (sn !== undefined) return sn;
    const sc = reduceSpells(g, op, ctx, {dm: g.dm || ctx.host, owns, active: activeKey});   // PD-413: casting
    if (sc !== undefined) return sc;
    const al = reduceAllow(g, op, ctx, {dm: g.dm || ctx.host, owns, release: (g1, id) => game.reduceAll(g1, {...op, a: g.dm || ctx.host, k: 'g/qgo', d: {id}}, ctx)});   // PD-425
    if (al !== undefined) return al;
    const re = reduceResult(g, op, ctx, {dm: g.dm || ctx.host, owns, keyOk, open: (g1, id) => !g1.halt && (counting(pending(g1, g1.dm || ctx.host), g1) || {}).id === id});
    if (re !== undefined) return re;
    const cn = reduceConc(g, op, ctx, {dm: g.dm || ctx.host, owns});   // MD-35
    if (cn !== undefined) return cn;
    const vt = reduceVote(g, op, ctx, {dm: g.dm || ctx.host});   // PD-362
    if (vt !== undefined) return vt;
    const out = game.reduceBase(g, op, ctx);
    const done = out !== g && ['g/map', 'g/place', 'g/unplace', 'g/move'].includes(op.k) ? afterChange(out) : out;
    return op.k === 'g/move' && done !== g && done.enc && done.enc.phase === 'free' && done.enc.report ? {...done, enc: {...done.enc, report: null}} : done;   // a move after the fight ends the aftermath
  },

  reduceBase(g, op, ctx) {
    const d = isObj(op.d) ? op.d : {}, a = op.a;
    const dm = g.dm || ctx.host;
    switch (op.k) {
      case 'g/dm':   // the DM (default: the host) hands the role on; somebody stands in for a DM who is away (MD-18)
        return reduceDm(g, op, ctx, dm);
      case 'g/rules':   // the rule set of this game (docs/design/rule-sets.md): the DM, once, before anybody is in it
        return a === dm && !g.rules && !g.map && !Object.keys(g.cards).length && typeof d.id === 'string' && /^[\w-]{1,20}$/.test(d.id) ? {...g, rules: d.id} : g;
      case 'g/card': {   // own public card only
        const also = d.also === true;   // MD-19: one more character of this member's, for somebody beside them
        if (also && d.gone === true) return dropAlso(g, a, String(d.cid || ''));
        if (!isObj(d.card) || !ofRules(g, d.card)) return g;
        const cid = d.card.cid;   // a character belongs to the first member to publish it; a second claimant is ignored until the holder leaves (JC-11: the DM confirms a takeover with g/claim)
        if (also && (typeof cid !== 'string' || !cid || cid.length > 40 || !firstOf(g, a))) return g;
        const id = also ? alsoId(cid) : a, was = g.cards[id];
        if (cid && Object.entries(g.cards).some(([u, c]) => u !== id && !c.away && c.card.cid === cid)) return g;
        if (cid && g.released[cid] && g.released[cid] !== a) return g;   // released by the DM to a named claimant only
        const cur = also && !(was && was.of === a) ? null : was;   // last write wins by fold order (no client version: a cleared storage must not freeze the card)
        if (also && !cur && ((was && !was.away) || entriesOf(g, a).filter(([, c]) => c.of).length >= ALSO_MAX)) return g;
        if (cur && cur.guest && cid !== cur.card.cid) return g;   // MD-129: a guest holds that hero; another character of theirs cannot push it out
        const released = cid && g.released[cid] === a ? Object.fromEntries(Object.entries(g.released).filter(([k]) => k !== cid)) : g.released;
        const cards = {...g.cards, [id]: {card: cleanCard(d.card), away: false, token: cur && cur.token, ...(also ? {of: a} : {}), ...(cur && cur.bot ? {bot: true} : {}), ...(cur && cur.guest ? {guest: true} : {})}};
        if (!also && g.cards[alsoId(cid)] && g.cards[alsoId(cid)].of === a) delete cards[alsoId(cid)];   // it is their first card now
        return {...g, released, claims: cid ? g.claims.filter(c => !(c.a === a && c.cid === cid)) : g.claims, cards};
      }
      case 'g/dreq': {   // PD-346: a character next to a door asks to open, close or unlock it, or to search for secret doors; the DM's device resolves it against the real map
        const key = d.key, tok = keyOk(key) && g.pos[key], act = d.act;
        const beast = isMonsterKey(key) && a === dm && act === 'open' && g.enc && g.enc.phase === 'combat' && activeKey(g) === key;   // MD-146: a monster on its turn
        if (!tok || !g.map || !(key[0] === 'c' || beast) || !['open', 'close', 'unlock', 'search'].includes(act) || !(a === dm || owns(g, a, key))) return g;
        const x = act === 'search' ? tok.x : d.x, y = act === 'search' ? tok.y : d.y;
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= g.map.w || y >= g.map.h || (act !== 'search' && Math.max(Math.abs(tok.x - x), Math.abs(tok.y - y)) > (tok.sz || 1))) return g;
        if (g.dreq.some(r => r.key === key && r.act === act && r.x === x && r.y === y)) return g;
        const fight = act === 'unlock' && g.enc && g.enc.phase === 'combat', pick = fight && !keyFor(g), cur = pick && (g.enc.acts[key] || rulesetOfTable(g).turn.unspent());
        if (fight && activeKey(g) !== key) return g;   // a key takes no action (MD-237), but it is one's own turn
        if (pick && cur.action) return g;   // picking a lock is the turn's action (PD-374)
        const mod = act === 'unlock' && Number.isInteger(d.mod) && d.mod >= -5 && d.mod <= 20 ? {mod: d.mod} : {};
        const die = ['unlock', 'search'].includes(act) && Number.isInteger(d.die) && d.die >= 1 && d.die <= 12 ? {die: d.die} : {};   // MD-52: an inspiration die, rolled by who asks
        const thrown = act === 'unlock' && Number.isInteger(d.n) && d.n >= 1 && d.n <= 20 ? {n: d.n} : {};   // MD-88: the d20 of whoever throws their own
        return {...g, ...(pick ? {enc: {...g.enc, acts: {...g.enc.acts, [key]: {...cur, action: true}}}} : {}), dreq: [...g.dreq, {id: a + ':' + op.s, key, act, x, y, ...mod, ...die, ...thrown}].slice(-10)};
      }
      case 'g/dres': {   // the DM's device reports the outcome
        const r = g.dreq.find(q => q.id === d.id);
        if (!(a === dm && r)) return g;
        const msg = String(d.msg || '').slice(0, 100), who = nameIn(g, r.key), mine = msg.startsWith(who + ' ');   // PD-459: the door log is an event too
        if (typeof d.used === 'string') g = useKey(g, d.used, a + ':' + op.s);   // MD-301
        return {...(msg ? tell(g, g.enc && g.enc.phase === 'combat' ? msg : null, {k: 'door', ...(mine ? {a: r.key, w: msg.slice(who.length + 1)} : {w: msg})}) : g), ...(d.found === true ? {feats: answered(g.feats, r)} : {}), dreq: g.dreq.filter(q => q !== r), dlog: [...g.dlog, {id: r.id, msg}].slice(-6)};
      }
      case 'g/fx': {   // PD-342: damage or healing that lands on a character whose sheet is on another device; its player applies it with one tap
        const key = d.key, amt = d.dmg ?? d.heal;
        if (!keyOk(key) || key[0] !== 'c' || !Number.isInteger(amt) || amt < 0 || amt > 999 || !g.pos[key]) return g;
        return {...g, fx: [...g.fx, {id: a + ':' + op.s, key, kind: d.heal !== undefined ? 'heal' : 'damage', n: amt, label: String(d.label || '').slice(0, 80)}].slice(-30)};
      }
      case 'g/hit': {   // P17-1: a hit rolled on a player's own device. Monster HP lives with the DM: the DM's device takes it off and answers with g/hitdone
        const mover = d.oa === true;
        if (!keyOk(d.key) || !keyOk(d.target) || d.target[0] !== 'm' || !(a === dm || owns(g, a, d.key)) || !Number.isInteger(d.n) || d.n < (d.cut === true || d.sear === true ? 0 : 1) || d.n > 999 || !g.enc || g.enc.phase !== 'combat' || !g.pos[d.target] || g.enc.down[d.target] || (g.dying && g.dying[d.key])) return g;
        return {...g, hits: [...(g.hits || []), {id: a + ':' + op.s, key: d.key, target: d.target, n: d.n, ...(d.cut === true ? {cut: true} : {}), ...(d.bane === true ? {bane: true} : {}), ...(d.sear === true ? {sear: true} : {}), ...(mover ? {oa: true} : {})}].slice(-20)};
      }
      case 'g/hitdone': return a === dm && (g.hits || []).some(x => x.id === d.id) ? {...g, hits: g.hits.filter(x => x.id !== d.id)} : g;
      case 'g/fxdone': {
        const f = g.fx.find(x => x.id === d.id);
        return f && f.kind !== 'rest' && (a === dm || owns(g, a, f.key)) ?   // a rest prompt is answered with g/restans, never just dropped
           {...g, fx: g.fx.filter(x => x !== f)} : g;
      }
      case 'g/loot': {   // PD-342 E2: the DM puts a reward or a captive on the board (it appears when its cell is revealed)
        const x = d.x, y = d.y, kind = d.kind === 'npc' ? 'npc' : 'loot';
        if (a !== dm || !g.map || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) return g;
        const id = String(d.id || a + ':' + op.s).slice(0, 30);
        if (g.loot.some(l => l.id === id)) return g;
        return {...g, loot: [...g.loot, {id, x, y, kind, label: String(d.label || '').slice(0, 60), ...(kind === 'loot' && d.chest === true ? {chest: true} : {}), ...(kind === 'npc' && d.awake === true ? {awake: true} : {}), ...(kind === 'npc' && d.fights === true ? {fights: true} : {}), ...(kind === 'npc' && typeof d.about === 'string' && d.about.trim() ? {about: d.about.trim().slice(0, 160)} : {}), ...(kind === 'npc' && typeof d.hero === 'string' ? {hero: d.hero.slice(0, 40)} : {}), ...(kind === 'npc' ? cleanVitals(d) : {})}].slice(-20)};
      }
      case 'g/exam': {   // PD-348 F11: a character within reach of a captive or reward looks it over; the DM decides what check, if any, that takes
        const l = g.loot.find(q => q.id === d.id), key = typeof d.key === 'string' ? d.key : '', tok = g.pos[key];
        if (g.dying && g.dying[key]) return g;   // an unconscious character cannot look things over
        if (!l || !tok || key[0] !== 'c' || !(a === dm || owns(g, a, key)) || Math.max(Math.abs(tok.x - l.x), Math.abs(tok.y - l.y)) > (tok.sz || 1)) return g;
        if (g.exams.some(x => x.item === l.id && x.st !== 'fail')) return g;   // one open look per item; a failed one is dismissed before another starts
        return {...g, exams: [...g.exams, {id: a + ':' + op.s, item: l.id, key, st: 'ask'}].slice(-6)};
      }
      case 'g/check': {   // the DM calls for a skill check (the DC is the DM's to share)
        const x = g.exams.find(q => q.id === d.id), dc = d.dc | 0;
        if (a === dm && x && x.st === 'roll' && d.back === true) return {...g, exams: g.exams.map(q => { if (q !== x) return q; const {skill: _s, dc: _d, ...o} = x; return {...o, st: 'ask'}; })};   // taken back before the roll, to ask again (run 16, 031)
        if (a !== dm || !x || x.st !== 'ask' || !CHECK_SKILLS.includes(d.skill) || dc < 5 || dc > 30) return g;
        return {...g, exams: g.exams.map(q => q === x ? {...q, st: 'roll', skill: d.skill, dc} : q)};
      }
      case 'g/checkres': {   // the character's player (or bot) reports the total; pass or fail is worked out here, from the DM's DC
        const x = g.exams.find(q => q.id === d.id), total = d.total;
        if (!x || x.st !== 'roll' || !Number.isInteger(total) || total < -5 || total > 60 || !(a === dm || owns(g, a, x.key))) return g;
        const pass = rulesetOfTable(g).check.meets(total, x.dc), die = Number.isInteger(d.d20) && d.d20 >= 1 && d.d20 <= 20 && total - d.d20 === d.bonus, who = (Object.values(g.cards).find(c => c.card.cid === x.key.slice(2)) || {card: {}}).card.name || '?', mod = die && d.bonus ? (d.bonus > 0 ? '+' : '') + d.bonus : '';
        const line = {id: a + ':' + op.s, a, label: `${who} · ${x.skill[0].toUpperCase() + x.skill.slice(1)}`.slice(0, 60), notation: '1d20' + mod, faces: die ? [d.d20] : [], total, detail: die ? `1d20: ${d.d20}${mod ? '  ·  ' + mod : ''}` : '', notes: [], at: 0};   // a check is a roll like any other: the table sees the die and the modifier (run 7, verdict 010)
        return tell({...g, feed: [...g.feed, line].slice(-FEED_MAX), exams: g.exams.map(q => q === x ? {...q, st: pass ? 'pass' : 'fail', total} : q), loot: pass ? g.loot.map(l => l.id === x.item ? {...l, known: true} : l) : g.loot}, null, {k: 'check', a: x.key, n: total >= 0 ? total : undefined, w: `${x.skill[0].toUpperCase() + x.skill.slice(1)} check: ${pass ? 'success' : 'failure'}`, x: line.detail});
      }
      case 'g/know': {   // the DM tells the table what the successful look showed; a failed one changes nothing (the condition stays unknown)
        const l = g.loot.find(q => q.id === d.id);
        if (!(a === dm && l && l.known)) return g;
        const x = g.exams.find(q => q.item === l.id), o = {...g, loot: g.loot.map(q => q === l ? {...q, fact: (q.fact && d.more === true ? `${q.fact} ` : '') .concat(String(d.text || '').slice(0, 120)).slice(0, 360)} : q)};
        return d.text ? tell(o, null, {k: 'check', ...(x ? {a: x.key} : {}), w: `${x ? 'learns' : 'The party learns'}: ${String(d.text).slice(0, 120)}`}) : o;   // a second look adds to the first (PD-348.36)
      }
      case 'g/pop': {   // PD-432: HP that just changed, as the number to show over the token; the DM's device alone says so
        const list = (Array.isArray(d.list) ? d.list : []).slice(0, 20).filter(p => isObj(p) && keyOk(p.key) && ((p.up === true && p.key[0] === 'm') || (Number.isInteger(p.n) && p.n !== 0 && Math.abs(p.n) <= 10000)) && Number.isInteger(p.x) && Number.isInteger(p.y) && Number.isInteger(p.sz) && p.sz >= 1 && p.sz <= 4).map(p => ({key: p.key, ...(p.key[0] === 'm' && !(p.n < 0) && !(p.n > 0 && healRule(g) === 'number') ? {up: true} : {n: p.n}), x: p.x, y: p.y, sz: p.sz}));
        return a === dm && list.length ? {...g, pops: [...(g.pops || []), {id: op.s, list}].slice(-6)} : g;
      }
      case 'g/strike': {   // PD-455: an attack is starting, for every device to show: who at whom, never a number. Only between tokens the players see
        const t = g.pos[d.target], s = g.pos[d.key];
        if (!keyOk(d.key) || !keyOk(d.target) || !s || !t || !(a === dm || owns(g, a, d.key)) || (d.key[0] === 'm' && !(g.map && lit(g.map, s.x, s.y, s.sz || 1, goneFrom(g.map, g.pos, g))))) return g;
        return {...g, strikes: [...(g.strikes || []), {n: op.s, key: d.key, target: d.target, ...(d.far === true ? {far: true} : {}), ...(d.miss === true ? {miss: true} : {}), ...cleanShot(d)}].slice(-8)};
      }
      case 'g/elog': {   // PD-348 run 5: a short public line about what just happened (a bot's or monster's attack, a heal); the DM's device writes it so every device can read the last few
        const text = typeof d.text === 'string' ? d.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';   // room for an attack with a rider (run 15, 034)
        const own = keyOk(d.key) && owns(g, a, d.key) && !!g.enc;   // P17-1: a player's own attack is told by the device that rolled it
        // PD-459: `ev` says what kind of thing it was (events.js); a player's device only speaks for its own creature
        const given = d.ev === undefined && isObj(d.say) && a === dm && text ? {k: 'talk', w: text, say: d.say} : d.ev === false || d.ev === undefined ? d.ev : (Array.isArray(d.ev) ? d.ev : [d.ev]).filter(isObj).slice(0, 12).map(e => a === dm ? e : {...e, a: d.key});
        return (a === dm || own) && (text || (a === dm && given)) ? tell(g, text || null, given) : g;
      }
      case 'g/exdone': {   // the DM closes a look (after telling what it showed, or after a failure)
        const x = g.exams.find(q => q.id === d.id);
        return a === dm && x && (x.st === 'pass' || x.st === 'fail' || x.st === 'ask') ? {...g, exams: g.exams.filter(q => q !== x)} : g;
      }
      case 'g/unloot': {   // the DM removes a reward or captive that was put on the board (Populate again starts over); nobody found it
        if (a !== dm || !g.loot.some(q => q.id === d.id)) return g;
        return {...g, exams: g.exams.filter(x => x.item !== d.id), loot: g.loot.filter(q => q.id !== d.id)};
      }
      case 'g/take': {   // a character next to it (or the DM) takes the reward or frees the captive
        const l = g.loot.find(q => q.id === d.id); if (!l) return g;
        const key = typeof d.key === 'string' ? d.key : '', tok = g.pos[key];
        if (g.dying && g.dying[key]) return g;   // nor take or free anything
        if (a !== dm && !(tok && owns(g, a, key) && Math.max(Math.abs(tok.x - l.x), Math.abs(tok.y - l.y)) <= (tok.sz || 1))) return g;
        if (l.chest) return l.opening ? g : {...g, loot: g.loot.map(q => q === l ? {...l, opening: key[0] === 'c' && tok ? key : 'dm'} : q)};   // MD-175: the DM's device answers with g/chest
        if (l.kind === 'npc' && isDead(l)) return g;   // nobody left to free
        if (l.kind === 'npc' && g.enc && g.enc.phase === 'combat') return activeKey(g) === key && key[0] === 'c' && tok && !((g.enc.acts[key] || {}).action) && Math.max(Math.abs(tok.x - l.x), Math.abs(tok.y - l.y)) <= (tok.sz || 1) ? l.hero ? release(g, l, key, true) : freeInFight(g, l, key) : g;   // in a fight it takes the rescuer's action, and the captive stays on the map (PD-363)
        if (l.hero) return release(g, l, key, !!tok);   // MD-240
        const who = key[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === key.slice(2)) || {card: {}}).card.name || '' : '';
        const what = l.kind === 'npc' ? `frees ${String(l.label || 'a captive').replace(/\s*\(.*\)$/, '')}` : `takes ${l.label || 'the reward'}`;
        return tell({...g, exams: g.exams.filter(x => x.item !== l.id), loot: g.loot.filter(q => q !== l), found: [...g.found, {id: l.id, kind: l.kind, label: l.label, by: who, ...(l.kind === 'npc' ? {x: l.x, y: l.y} : {}), ...(l.kind === 'npc' && vitals(l).hp.cur < 1 ? {out: true} : {})}].slice(-20), ...(l.kind === 'loot' && who ? {fx: [...g.fx, {id: a + ':' + op.s, key, kind: 'item', n: 1, label: l.label}].slice(-30)} : {})}, null, {k: 'loot', ...(l.kind === 'npc' && vitals(l).hp.cur > 0 ? {say: {x: l.x, y: l.y, by: plainName(l.label), t: 'Thank you!'}} : {}), ...(who ? {a: key, w: what} : {w: `The DM ${what}`})});   // the taker's own device puts it on the sheet (loot.js)
      }
      case 'g/share': {   // PD-332: a member offers one of their bag characters to the table (a public card, nothing private); the DM can seat it
        if (!isObj(d.card) || !d.card.cid || !ofRules(g, d.card)) return g;
        const cid = String(d.card.cid).slice(0, 40), cur = g.pool[cid];
        if (cur && cur.a !== a) return g;
        if (!cur && Object.keys(g.pool).length >= 30) return g;
        return {...g, pool: {...g.pool, [cid]: {a, card: cleanCard(d.card)}}};
      }
      case 'g/unshare': {
        const cid = String(d.cid || ''), cur = g.pool[cid];
        if (!cur || !(a === dm || a === cur.a)) return g;
        const {[cid]: _p, ...pool} = g.pool; return {...g, pool};
      }
      case 'g/seat': {   // PD-342: the DM adds a character to the party with no member behind it; `bot` says whether a bot plays it (changeable later with g/autoplay)
        if (a !== dm || !isObj(d.card) || !d.card.cid || !ofRules(g, d.card)) return g;
        const id = 'bot:' + String(d.card.cid).slice(0, 30);
        if (Object.values(g.cards).some(c => !c.away && c.card.cid === d.card.cid) && !g.cards[id]) return g;
        g = backAgain(g, d.card.cid); return {...g, cards: {...g.cards, [id]: {card: cleanCard(d.card), away: false, seat: true, ...(d.bot === false ? {} : {bot: true}), token: g.cards[id] ? g.cards[id].token : cleanToken(d.token) || undefined}}};
      }
      case 'g/autoplay': {   // a character is played by a bot (or not): its player (AFK) or the DM
        const cid = String(d.cid || ''), e = Object.entries(g.cards).find(([, c]) => !c.away && c.card.cid === cid);
        if (!e || typeof d.on !== 'boolean' || !(a === dm || a === uidOf(...e))) return g;
        const {bot: _b, ...rest} = e[1];
        return {...g, cards: {...g.cards, [e[0]]: d.on ? {...rest, bot: true} : rest}};
      }
      case 'g/unseat': {
        if (a !== dm || !g.cards[d.id] || !g.cards[d.id].seat) return g;
        const {[d.id]: _x, ...cards} = g.cards; return {...g, cards};
      }
      case 'g/roll': {
        const r = d.roll;
        const faces = r && r.faces === undefined ? [] : r && r.faces;   // faces are optional (the roll log keeps a text detail)
        if (!isObj(r) || !Array.isArray(faces) || !faces.every(Number.isInteger) || r.secret || !(Number.isFinite(r.total) || (typeof r.total === 'string' && r.total.length <= 40))) return g;
        const id = a + ':' + op.s;
        if (g.feed.some(e => e.id === id)) return g;
        return tell({...g, feed: [...g.feed, {id, a, label: String(r.label || '').slice(0, 120), notation: String(r.notation || '').slice(0, 40), faces: faces.slice(0, 40), total: typeof r.total === 'string' ? r.total : r.total, detail: String(r.detail || '').slice(0, 120), notes: (r.notes || []).slice(0, 6).map(n => String(n).slice(0, 80)), at: Number.isFinite(r.at) ? r.at : Number.isFinite(d.at) ? d.at : 0}].slice(-FEED_MAX)}, null, rollEvent(g, a, r, dm));
      }
      case 'g/unroll': {   // the roller took a roll back with Undo: it stays in the list, marked, so nobody can make a bad roll vanish
        if (!Number.isFinite(d.at) || !d.at || !g.feed.some(e => e.a === a && e.at === d.at && !e.undone)) return g;
        const was = g.feed.find(e => e.a === a && e.at === d.at && !e.undone);
        return tell({...g, feed: g.feed.map(e => e.a === a && e.at === d.at ? {...e, undone: true} : e)}, null, {k: 'back', w: `Taken back: ${was.label || was.notation} ${was.total}`});
      }
      case 'g/proj': {   // tracker projection: the DM only
        if (a !== dm || !isObj(d.proj) || !Array.isArray(d.proj.rows)) return g;
        return {...g, proj: d.proj, projV: g.projV + 1};
      }
      case 'g/token': {   // a player sets own token; the DM sets monster tokens (key "m:<name>")
        const t = cleanToken(d.token), key = String(d.key || '');
        if (!t) return g;
        if (key.startsWith('m:')) return a === dm ? {...g, tokens: {...g.tokens, [key.slice(0, 40)]: t}} : g;
        const own = d.cid === undefined ? firstOf(g, a) && a : (entriesOf(g, a).find(([, c]) => c.card.cid === d.cid) || [])[0];   // MD-19: `cid` names another of theirs
        if (!own) return g;
        return {...g, cards: {...g.cards, [own]: {...g.cards[own], token: t}}};
      }
      case 'g/req': {   // player request to the DM; applied only if the DM accepts (separate DM-local step)
        const text = String(d.text || '').slice(0, 120);
        return text ? {...g, reqs: [...g.reqs, {id: a + ':' + op.s, a, text}].slice(-50)} : g;
      }
      case 'g/claim': {   // ask the DM for a character another online device holds (JC-111)
        const cid = String(d.cid || '').slice(0, 40);
        const holder = (Object.entries(g.cards).find(([id, c]) => uidOf(id, c) !== a && !c.away && c.card.cid === cid) || [])[0];
        if (!cid || !holder || g.cards[holder].guest || g.claims.some(c => c.a === a && c.cid === cid)) return g;
        return {...g, claims: [...g.claims, {id: a + ':' + op.s, a, cid, holder}].slice(-20)};
      }
      case 'g/claimdone': {   // the DM grants (frees the character for that claimant) or denies
        const c = a === dm && g.claims.find(x => x.id === d.id);
        if (!c) return g;
        const claims = g.claims.filter(x => x.id !== d.id);
        if (!d.ok || !g.cards[c.holder] || g.cards[c.holder].card.cid !== c.cid) return {...g, claims};
        return {...g, claims, released: {...g.released, [c.cid]: c.a}, cards: {...g.cards, [c.holder]: {...g.cards[c.holder], away: true}}};
      }
      case 'g/map': {   // the DM's projected map (full replace); the DM keeps the real map locally (JC-133)
        const m = a === dm && decode(d.enc);
        const b = d.bg && typeof d.bg.hash === 'string' && /^[0-9a-f]{32}$/.test(d.bg.hash) ? {hash: d.bg.hash, w: Math.min(4000, Math.max(1, d.bg.w | 0)), h: Math.min(4000, Math.max(1, d.bg.h | 0))} : null;   // the image itself is never an op (whispered, 5.2e)
        const pos = m ? Object.fromEntries(Object.entries(g.pos).filter(([, p]) => stands(m, p.x, p.y, p.sz))) : g.pos;   // a new map drops tokens that no longer stand on open floor; fog does not count (Hide all keeps them)
        return m ? {...g, pos, ...(d.fresh === true ? {bodies: [], feats: []} : {}), oa: g.oa.filter(o => pos[o.mover] && pos[o.reactor]), map: {...m, label: String(d.label || '').slice(0, 40), ...(b ? {bg: b} : {}), ...(d.sight === true ? {sight: true} : {}), ...moodPart(d), ...seenWays(m, d.ways), ...(d.fresh !== true && g.map && g.map.w === m.w && g.map.h === m.h ? mirePart(g.map.mire, m) : {})}} : g;   // sight: the party sees by line of sight, so what is out of view is drawn dimmer (PD-348.23)
      }
      case 'g/restore': {   // PD-348.10: the DM puts the public layer back to a snapshot (design: docs/design/encounter-snapshots.md). Validated like g/map and g/place; a bad payload changes nothing
        const p = d.pub, arr = (v, n) => Array.isArray(v) ? v.slice(-n) : [], obj = v => isObj(v) ? v : {};
        if (a !== dm || !isObj(p)) return g;
        const m = p.map === null ? null : (isObj(p.map) ? decode(p.map.enc) : null);
        if (p.map !== null && !m) return g;
        const b = m && p.map.bg && typeof p.map.bg.hash === 'string' && /^[0-9a-f]{32}$/.test(p.map.bg.hash) ? {hash: p.map.bg.hash, w: Math.min(4000, Math.max(1, p.map.bg.w | 0)), h: Math.min(4000, Math.max(1, p.map.bg.h | 0))} : null;
        const e = p.enc === null ? null : isObj(p.enc) && ['free', 'rolling', 'combat'].includes(p.enc.phase) && Array.isArray(p.enc.order) ? {...p.enc, queue: arr(p.enc.queue, 12), order: arr(p.enc.order, 60), init: obj(p.enc.init), acts: obj(p.enc.acts), dropped: obj(p.enc.dropped), down: obj(p.enc.down), turn: p.enc.turn | 0, round: p.enc.round | 0} : undefined;
        if (e === undefined) return g;
        const pos = m ? Object.fromEntries(Object.entries(obj(p.pos)).filter(([k, q]) => keyOk(k) && isObj(q) && Number.isInteger(q.x) && Number.isInteger(q.y) && stands(m, q.x, q.y, q.sz || 1)).map(([k, q]) => [k, {x: q.x, y: q.y, sz: q.sz || 1, ...bigOf(q, q.sz || 1), reach: q.reach || 5, ...sightOf(q), ...gutOf(q)}])) : {};
        const mv = ['turn', 'any', 'dm'].includes(obj(p.mode).move) ? p.mode.move : g.mode.move, dg = ['555', '5105'].includes(obj(p.mode).diag) ? p.mode.diag : g.mode.diag, pace = PACE_IDS.includes(obj(p.mode).pace) ? p.mode.pace : g.mode.pace || 'normal';
        g = rewound(g, p.taken); const back = obj(d.undo), undo = isObj(d.undo) && Array.isArray(back.ids);
        if (undo) {   // PD-464: one step back: the log keeps the line, struck through; what was asked or answered since stays as it is
          const {step: _s, ...rest} = g;
          return tell({...rest, map: m ? {...m, label: String(p.map.label || '').slice(0, 40), ...(b ? {bg: b} : {}), ...seenWays(m, p.map.ways), ...mirePart(p.map.mire, m)} : null, pos, enc: e, loot: arr(p.loot, 20), found: arr(p.found, 40), bodies: arr(p.bodies, 40), feats: arr(p.feats, 20), tpl: arr(p.tpl, 10), oa: arr(p.oa, 20), reacted: obj(p.reacted), use: obj(p.use), dying: obj(p.dying), npcs: obj(p.npcs), conc: cleanConc(p.conc), boons: cleanBoons(p.boons), flight: cleanFlight(p.flight), carry: cleanCarry(p.carry), clock: cleanClock(p.clock) || g.clock || null, lamps: p.lamps === undefined ? g.lamps || {} : cleanLamps(p.lamps), ...(p.keys || g.keys ? {keys: cleanKeys(p.keys)} : {}), ...(p.pets || g.pets ? {pets: cleanPets(p.pets)} : {}), tally: p.tally === undefined ? g.tally || null : cleanTally(p.tally), award: isObj(back.award) ? back.award : null, fx: [], hits: [], walks: [], strikes: [], decl: [], res: [], dreq: [], events: (g.events || []).map(x => back.ids.includes(x.id) ? {...x, gone: true} : x), undone: {id: op.a + ':' + op.s}}, null, {k: 'back', w: `Taken back: ${String(back.label || 'the last step').slice(0, 60)}`});
        }
        return {...g, map: m ? {...m, label: String(p.map.label || '').slice(0, 40), ...(b ? {bg: b} : {}), ...seenWays(m, p.map.ways), ...mirePart(p.map.mire, m)} : null, pos, enc: e, loot: arr(p.loot, 20), found: arr(p.found, 40), bodies: arr(p.bodies, 40), feats: arr(p.feats, 20), tpl: arr(p.tpl, 10), oa: arr(p.oa, 20), reacted: obj(p.reacted), use: obj(p.use), mode: {move: mv, diag: dg, pace}, fx: [], hits: [], walks: [], strikes: [], decl: [], res: [], dreq: [], dlog: [], reqs: [], exams: [], tries: [], elog: [], events: [{k: 'back', r: 0, tn: 0, w: `Back to ${String(d.label || 'an earlier moment').slice(0, 60)}`}], npcs: obj(p.npcs), clock: cleanClock(p.clock) || g.clock || null, lamps: p.lamps === undefined ? g.lamps || {} : cleanLamps(p.lamps), ...(p.keys || g.keys ? {keys: cleanKeys(p.keys)} : {}), ...(p.pets || g.pets ? {pets: cleanPets(p.pets)} : {}), tally: p.tally === undefined ? g.tally || null : cleanTally(p.tally), award: null, rest: null, dying: obj(p.dying), conc: cleanConc(p.conc), boons: cleanBoons(p.boons), flight: cleanFlight(p.flight), carry: cleanCarry(p.carry), restored: {label: String(d.label || 'an earlier moment').slice(0, 60), at: op.s}};
      }
      case 'g/mode': {
        if (a !== dm) return g;
        const mv = ['turn', 'any', 'dm'].includes(d.move) ? d.move : g.mode.move, dg = ['555', '5105'].includes(d.diag) ? d.diag : g.mode.diag, pace = PACE_IDS.includes(d.pace) ? d.pace : g.mode.pace || 'normal';   // pace: how fast bots play (PD-359)
        return {...g, mode: {move: mv, diag: dg, pace}};
      }
      case 'g/place': {
        const sz = Number.isInteger(d.sz) && d.sz >= 1 && d.sz <= 4 ? d.sz : 1;
        if (a !== dm || !g.map || !keyOk(d.key) || !Number.isInteger(d.x) || !Number.isInteger(d.y) || !(d.fog === true ? stands(g.map, d.x, d.y, sz) && seen(g.map, {x: d.x, y: d.y, sz}) : fits(g.map, d.x, d.y, sz)) || othersOf(g, d.key).some(o => overlaps(d.x, d.y, sz, o))) return g;   // the DM clears a cell before putting a token on it; `fog`: a big monster that comes into view may still be partly in the dark (run 13 friction 035)
        const reach = Number.isInteger(d.reach) && d.reach >= 5 && d.reach <= 30 ? d.reach : 5;
        const again = d.key[0] === 'm' && !g.pos[d.key] && g.enc && g.enc.down && g.enc.down[d.key], enc = again ? {enc: {...g.enc, down: Object.fromEntries(Object.entries(g.enc.down).filter(([k]) => k !== d.key))}} : {};   // a new monster with the name of one that fell or fled earlier is up, not taken for the dead one (run 16, 035)
        const back = d.key[0] === 'm' && g.enc && (isLost(g.enc, d.key) || g.enc.unseen), {[d.key]: _l, ...lost} = (g.enc && g.enc.lost) || {}, {unseen: _u, ...e1} = enc.enc || g.enc || {};   // seen again (PD-348.23)
        const ft = back && isLost(g.enc, d.key) && activeKey(g) === d.key && Number.isInteger(d.ft) && d.ft >= 0 && d.ft <= 200 ? {use: {...g.use, [d.key]: {...freshUse(g, d.key), ft: d.ft, came: true}}} : {};   // it walked into view: that much of its movement is used
        return {...g, ...enc, ...(back ? {enc: {...e1, lost}} : {}), ...ft, pos: {...g.pos, [d.key]: {x: d.x, y: d.y, sz, ...bigOf(d.big === undefined && g.pos[d.key] ? g.pos[d.key] : d, sz), reach, ...sightOf(d)}}};
      }
      case 'g/unplace': {
        if (a === dm && !g.pos[d.key] && isLost(g.enc, d.key)) { const {[d.key]: _l, ...lost} = g.enc.lost, k = activeKey(g) === d.key, o = {...g, enc: {...g.enc, lost}}, done = afterChange(o); return done === o && k ? game.reduceAll(o, {k: 'g/endturn', d: {}, a, s: op.s}, ctx) : done; }   // the DM removed a hidden foe
        if (a !== dm || !g.pos[d.key]) return g;
        const {[d.key]: _gone, ...pos} = g.pos; return {...g, pos};
      }
      case 'g/move': {   // compare-and-set on `from`; the reducer prices the path itself; the budget is soft (a warning in the UI, never a refusal)
        const key = d.key, tok = g.map && keyOk(key) && tokenOf(g, key), isDM = a === dm;
        if (!tok || !Array.isArray(d.path) || !d.path.length) return g;
        const forced = isDM && d.forced === true;
        if (!forced && !(d.from && d.from.x === tok.x && d.from.y === tok.y)) return g;
        if (!isDM) { if (!owns(g, a, key) || g.mode.move === 'dm' || (g.mode.move === 'turn' && (g.enc && g.enc.phase === 'combat' ? activeKey(g) !== key : activeCid(g) !== key.slice(2)))) return g; }
        const cut = forced ? null : haltAt(g, key, d.path, p => !pathCost(groundFor(g, key), tok, p, othersOf(g, key), g.mode.diag, 0, rulesetOfTable(g).distance).error);   // MD-209: caught in the webs, or not: that is settled before the next step
        if (cut) { const o = game.reduceAll(g, {...op, d: {...d, path: cut}}, ctx); return o === g || !o.use[key] ? o : {...o, use: {...o.use, [key]: {...o.use[key], came: true}}}; }
        const last = d.path[d.path.length - 1], u = freshUse(g, key);
        if (forced) { if (!Number.isInteger(last.x) || !Number.isInteger(last.y) || !fits(g.map, last.x, last.y, tok.sz) || othersOf(g, key).some(o => overlaps(last.x, last.y, tok.sz, o))) return g; const paid = Number.isInteger(d.ft) && d.ft > 0 && d.ft <= 200 && g.enc && g.enc.phase === 'combat' && activeKey(g) === key ? {use: {...g.use, [key]: {...u, ft: u.ft + d.ft}}} : {};   // MD-294: it walked there, unseen
          return {...g, ...paid, pos: {...g.pos, [key]: landed(g.map, tok, {x: last.x, y: last.y, q: !!tok.big}, othersOf(g, key))}}; }
        const r = pathCost(groundFor(g, key), tok, d.path, othersOf(g, key), g.mode.diag, u.step ? 0 : u.diagN, rulesetOfTable(g).distance);
        if (r.error) return g;
        const fresh = provokes(tok, d.path, reactorsFor(g, key), {disengaged: u.dis}).map(k => ({id: a + ':' + op.s + ':' + k, reactor: k, mover: key, tid: u.tid, at: leavingFrom(tok, d.path, {...g.pos[k], any: rulesetOfTable(g).turn.reactsWithin})}));
        const oa = [...g.oa.filter(o => standing(g, o)), ...fresh].slice(-20);
        const own = g.enc && g.enc.phase === 'combat' && activeKey(g) === key, pays = own ? walkPays(g, key, u) : null, paid = pays && pays !== g.enc.acts[key] && pays.used ? pays : null; if (own && !pays) return g; if (u.step && (d.path.length > 1 || r.ft > 5)) return g;   // under some rules moving takes an action
        const end = landed(g.map, tok, last, othersOf(g, key)), up = standCost(g, key), ft = u.ft + up + r.ft * dragOf(g, key), inTurn = d.tell === true && g.enc && g.enc.phase === 'combat' && activeKey(g) === key;
        const who = key[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === key.slice(2)) || {card: {}}).card.name || '?' : key.slice(2), log = g.elog || [], head = `${who} moves `, again = log.length && log[log.length - 1].startsWith(head);   // PD-413: a person's own move is told too; steps one after another make one line
        const stood = standUp(g, key);
        return {...tell(stood, null, g.enc && g.enc.phase === 'combat' ? {k: 'move', a: key, n: ft - u.ft, ...(up ? {w: 'standing up first'} : {})} : false), ...(inTurn ? {elog: [...(again ? log.slice(0, -1) : log), `${head}${ft} ft${up ? ', standing up first' : ''}.`].slice(-8)} : {}), oa, pos: {...g.pos, [key]: end}, walks: noteWalk(g, op.s, key, tok, d.path, !!u.dash, end), use: {...g.use, [key]: u.step ? {...u, step: false, dis: false} : {...u, ft, diagN: r.diagN, run: runOf(tok, d.path, u.run), ...(paid ? {paid: true} : {})}}, ...(paid ? {enc: {...stood.enc, acts: {...stood.enc.acts, [key]: paid}}} : {})};
      }
      case 'g/react': {   // resolve an opportunity-attack prompt: the reactor's owner or the DM; take = the reaction was used
        const o = g.oa.find(x => x.id === d.id);
        if (!o || !(a === dm || owns(g, a, o.reactor))) return g;
        if (o.spell && d.take) { const nm = k => k[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {card: {}}).card.name || '?' : k.slice(2), lv = Number.isInteger(d.level) && d.level >= 1 && d.level <= 9 ? d.level : 1; g = tell(g, `${nm(o.reactor)} answers ${nm(o.mover)} with ${o.spell}.`, {k: 'spell', a: o.reactor, t: o.mover, w: o.spell, x: d.innate === true ? 'reaction' : `reaction, level ${lv} slot`}); }   // MD-293
        return {...g, oa: g.oa.filter(x => x.id !== d.id), reacted: d.take ? {...g.reacted, [o.reactor]: roundOf(g)} : g.reacted};
      }
      case 'g/act': {
        const T = rulesetOfTable(g).turn;
        if (!g.pos[d.key] || typeof d.act !== 'string' || !Object.hasOwn(T.MOVES, d.act) || !(a === dm || owns(g, a, d.key))) return g;
        const u = freshUse(g, d.key), e = g.enc, live = e && e.phase === 'combat' && activeKey(g) === d.key, cur = live && e.acts[d.key] || T.unspent();
        const next = T.take(cur, T.moveCost(d.bonus)); if ((live && !next) || (T.MOVES[d.act].mark.step && (!live || u.step))) return g;   // MD-50: Cunning Action, Step of the Wind. Dash and Disengage are the turn's action: none left, no dash (run 7 friction 017: bots dashed and then attacked)
        const who = d.key[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === d.key.slice(2)) || {card: {}}).card.name || '?' : d.key.slice(2), told = live && d.tell === true ? {elog: [...(g.elog || []), `${who} ${T.MOVES[d.act].told}.`].slice(-8)} : {};   // a person's own tap is in the event list too; a bot tells it itself (run 10, 026)
        return {...(live ? tell(g, null, {k: 'guard', a: d.key, w: T.MOVES[d.act].does}) : g), ...told, ...(live ? {enc: {...e, acts: {...e.acts, [d.key]: next}}} : {}), use: {...g.use, [d.key]: {...u, ...T.MOVES[d.act].mark}}};
      }
      case 'g/tpl': {   // a spell template: the reducer works out who is hit from the PUBLIC positions (hidden tokens are never here); saves are recorded separately
        const t = g.map && cleanTpl(d, g.map.w, g.map.h), by = typeof d.by === 'string' && keyOk(d.by) ? d.by : null;
        if (!t || (a !== dm && !(by && owns(g, a, by)))) return g;
        const save = ABILITIES.includes(d.save) ? d.save : null, dc = Number.isInteger(d.dc) && d.dc >= 1 && d.dc <= 30 ? d.dc : null;
        const boom = a === dm && typeof d.burst === 'string' && ((g.enc && g.enc.burst) || []).find(b => b.name === d.burst);   // a death effect: who was there when it happened
        const ex = cleanSpell(d, g, a === dm ? 'dm' : ''), e = {id: a + ':' + op.s, a, by, ...t, ...ex, spell: String(d.spell || '').slice(0, 40), save, dc, hits: ex.on ? [ex.on] : (boom && boom.hits ? boom.hits.filter(k => g.pos[k]) : targets({...t, by}, g.pos).filter(k => !(a === dm && Array.isArray(d.among)) || d.among.includes(k))).filter(k => !(k[0] === 'm' && g.enc && g.enc.down && g.enc.down[k]) && !(ex.boon && spared(g, k, ex.boon))), saves: {}};
        if (a === dm && typeof d.burst === 'string' && d.burst) e.burst = d.burst.slice(0, 40);
        if (d.auto === true) { e.auto = true; if (e.dmg && Number.isInteger(d.n) && d.n >= 0 && d.n <= 999) e.n = d.n; }   // PD-465: resolves itself; the caster's damage roll comes with it
        if (rulesetOfTable(g).check.autoFails(save)) for (const k of e.hits) if ((g.dying && g.dying[k]) || (g.enc && g.enc.down && g.enc.down[k]) || failsSave(g, k)) e.saves[k] = false;   // the unconscious fail Strength and Dexterity saves (SRD)
        let laid = {...(e.ends ? e.boon ? boonLaid(g, e.on, e.boon) : saveLaid(g, e.on, e.cond) : e.aura ? auraMet(g, e, tidOf(g)) : g), ...(boom ? {enc: {...g.enc, burst: g.enc.burst.map(b => b === boom ? {...b, laid: true} : b)}} : {}), tpl: [...g.tpl, e].slice(-10)};
        laid = e.on && e.boon ? metMire(laid, e.on, e.boon) : e.on && a === dm && d.ground === 'spirit-guardians' ? metMire(laid, e.on, d.ground) : layMire(laid, e);   // MD-209
        { const shot = by ? cleanShot(d) : {}, s = shot.look && g.pos[by]; if (s && e.on !== by && (by[0] !== 'm' || lit(g.map, s.x, s.y, s.sz || 1, goneFrom(g.map, g.pos, g)))) laid = {...laid, strikes: [...(g.strikes || []), {n: op.s, key: by, target: e.on || '', far: true, ...shot, ...(e.on ? {} : {to: {x: t.x, y: t.y}, hits: e.hits})}].slice(-8)}; }   // MD-198: a spell on its way, for every device to show
        if (e.auto && e.n !== undefined) laid = tell(laid, `${e.spell}: ${e.n} ${harmWord(e)} rolled (${e.dmg}).`, {k: 'roll', ...(by ? {a: by} : {}), n: e.n, w: e.boon === 'sleep' ? e.spell : `${e.spell} damage`, x: `${e.dmg} ${e.type}`});
        if (e.boon && !e.on) laid = e.hits.filter(k => e.saves[k] === false).reduce((x, k) => failedBoon(x, k, e, false, undefined), laid);   // MD-207
        return e.on && e.saves[e.on] === false && (e.cond || e.prone) ? afterSave(laid, e.on, e, false, undefined) : laid;   // failed already: what comes with it does too
      }
      case 'g/tplsave': {   // pass or fail for one target: its owner or the DM. Monster saves are pass/fail only (no totals in the log); the party's own come with `n`, the total rolled
        const e = g.tpl.find(x => x.id === d.id);
        if (!e || typeof d.ok !== 'boolean' || !e.hits.includes(d.key) || !(a === dm || owns(g, a, d.key))) return g;
        if (a === dm && d.sure === true && d.ok && d.key[0] === 'm' && e.saves[d.key] === undefined) g = tell(g, `${d.key.slice(2)} fails the save, and shrugs it off.`, {k: 'cond', t: d.key, w: 'fails the save, and shrugs it off'});   // MD-162
        const {[d.key]: _, ...rolls} = e.rolls || {}; if (d.key[0] !== 'm' && Number.isInteger(d.n) && d.n >= 0 && d.n <= 99) rolls[d.key] = d.n;   // marked by hand: no number, and an old one goes
        const {[d.key]: _d, ...degs} = e.degs || {}; if (d.deg === (d.ok ? 2 : -1) && rulesetOfTable(g).check.outcome(99, 1).deg) degs[d.key] = d.deg;   // MD-76: a critical save, where the rules know one
        const e2 = {...e, saves: {...e.saves, [d.key]: d.ok}, ...(e.degs || Object.keys(degs).length ? {degs} : {}), ...(e.rolls || Object.keys(rolls).length ? {rolls} : {})}, o = {...g, tpl: g.tpl.map(x => x === e ? e2 : x)};
        const kept = a === dm && d.spared === true && d.key[0] === 'm' ? {...e, spared: true} : e;   // MD-148: the condition does not take to this monster; said only once it would have
        if (e.hits.some(k => e2.saves[k] === undefined) || e.hits.every(k => e.saves[k] !== undefined)) return failedBoon(afterSave(o, d.key, kept, d.ok, e.saves[d.key], degs[d.key]), d.key, e, d.ok || kept !== e, e.saves[d.key]);   // told once, when the last save is in (run 11)
        const nm = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {card: {}}).card.name || 'Someone') : k.slice(2), who = ok => e.hits.filter(k => e2.saves[k] === ok).map(nm).join(', '), y = who(true), n = who(false);
        // PD-459: with damage to come, its lines tell who was caught; without, the saves are the news
        const evs = e.auto || (e.dmg && (e.half || e.hits.some(k => !e2.saves[k]))) ? false :   // PD-465: one that resolves itself tells each creature as it gets its share
           e.hits.map(k => ({k: e2.saves[k] ? 'save' : 'burn', t: k, d: (e2.rolls || {})[k], ...(e2.saves[k] ? {} : {w: 'failed'}), x: e.spell || 'Spell area'}));
        return failedBoon(afterSave(tell(o, `${e.spell || 'Spell area'}: ${[y && `${y} saved`, n && `${n} failed`].filter(Boolean).join('; ')}.`.slice(0, 140), evs), d.key, kept, d.ok, e.saves[d.key], degs[d.key]), d.key, e, d.ok || kept !== e, e.saves[d.key]);
      }
      case 'g/tplclose': {
        const e = g.tpl.find(x => x.id === d.id);
        return e && (a === dm || a === e.a) ? {...(a === dm ? befell(g, e) : g), tpl: g.tpl.filter(x => x !== e)} : g;   // befell: a trap's result applied by hand
      }
      case 'g/reqdone':
        return a === dm ? {...g, reqs: g.reqs.filter(r => r.id !== d.id)} : g;
      default: return g;
    }
  },

  onLeave(g, uid, ctx) {
    g = {...g, pool: Object.fromEntries(Object.entries(g.pool || {}).filter(([, p]) => p.a !== uid))};   // a leaver's offered characters stay only while they are here
    let cards = g.cards;   // MD-129: a guest's hero goes back to the bots; a character of their own goes away with them
    for (const [id, c] of entriesOf(g, uid)) cards = c.guest && !c.away ? standDown(cards, id) : {...cards, [id]: {...c, away: true}};
    const dm = g.dm === uid ? null : g.dm;   // falls back to the host
    return {...g, cards, dm, ...(g.standin && g.standin.for === uid ? {standin: null} : {}), ...(g.decl ? {decl: g.decl.filter(x => x.a !== uid)} : {}), ...(g.res ? {res: g.res.filter(x => x.a !== uid || x.kind === 'attack')} : {})};
  }
};
