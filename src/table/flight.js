/* MD-53 (owner, 2026-12-24): when half the party or more is down in a fight, whoever is still up votes: stand, or flee to the nearest way out, carrying the wounded. Pure (no DOM).
   g.flight = null | {n: the fight's number, st: 'ask'|'stand'|'flee'|'gone', big: a hard room (MD-170): asked as the fight begins, nobody need be down, quiet: a sneak room (MD-171): nobody has noticed them, 'flee' is creeping by and 'stand' attacking; crept: {key: did nobody hear them}, hold: the votes do not settle it by themselves (MD-169: whoever watches has the last word), downs: how many were down when it was asked, votes: {'c:<cid>': 'stand'|'flee'}, at: {x, y, dir} (the way out, always ground the party has seen), out: [keys], left: [keys]}
   g.carry  = {'c:<the wounded>': 'c:<who carries them>'}: their token goes where the carrier goes. One for each free hand (the carrier's own device knows the hands); each step costs double with one, three times with two.
   A tie stands. 'gone': whoever was on their feet is out; who was not carried is dead. The next place is entered at once, without a rest (flightrun.js). */
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { houseRule } from './allow.js';
import { awardOf } from './xp.js';
import { isDead, rescued, besideSpot } from './npc.js';
import { activeKey, isMonsterKey, isOut, openCell, passTurn } from './encounter.js';
import { seen } from '../map/grid.js';
import { WALKS_KEPT } from '../map/walk.js';
import { DIR_WORDS } from '../map/entries.js';
import { isMine, guestly } from './owners.js';
import { creeping } from './quiet.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const cardOf = (g, k) => Object.entries(g.cards || {}).find(([, c]) => !c.away && 'c:' + c.card.cid === k);
export const nameOf = (g, k) => k[0] === 'c' ? ((cardOf(g, k) || [0, { card: {} }])[1].card.name || 'Someone') : k.slice(2);
export const names = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '';
const fighting = g => !!(g.enc && g.enc.phase === 'combat');
const party = g => Object.keys(g.pos || {}).filter(k => k[0] === 'c' && cardOf(g, k));
/** Who votes: the party's characters on the map who are up. */
export const voters = g => party(g).filter(k => !isOut(g, k));
const hpOf = (g, k) => ((cardOf(g, k) || [0, { card: {} }])[1].card || {}).hp;
/** MD-205 (owner): a bot who is up, but too hurt to fight and with nobody to heal it (its device says so, g/spent; enc.spent), counts as down for the vote. Until it has more than a quarter of its hit points again. */
export const isSpent = (g, k) => { const hp = hpOf(g, k); return !!(g.enc && g.enc.spent && g.enc.spent[k]) && !isOut(g, k) && !(hp && hp.max && (hp.cur ?? hp.max) > Math.ceil(hp.max / 4)); };
/** Who can still fight. */
export const fitOnes = g => voters(g).filter(k => !isSpent(g, k));
const downsOf = g => party(g).length - fitOnes(g).length;
/** Does nobody hold back any longer? The vote was to stand (or there is no way out), an order says so, or half are out and nobody is asked. */
export const rallied = g => !!(fighting(g) && ((g.flight && g.flight.st === 'stand' && g.flight.n === g.enc.n && g.flight.rally) || (g.orders && g.orders.will === 'stand') || (houseRule(g, 'flee') !== 'vote' && party(g).length > 1 && downsOf(g) * 2 >= party(g).length)));
/** How the question begins. */
export const halfWords = hurt => `Half the party is down${hurt ? ' or too hurt to fight' : ''}`;
/** Is the vote open? No person moves or ends a turn meanwhile, and no bot plays. */
export const voteOpen = g => !!(g.flight && g.flight.st === 'ask' && fighting(g) && !g.enc.defeat);
export const fleeing = (g, k) => !!(g.flight && g.flight.st === 'flee' && fighting(g) && k[0] === 'c');
export const gotAway = g => !!(g.flight && g.flight.st === 'gone' && !g.enc);
export const atWay = (g, k) => { const f = g.flight, p = g.pos[k]; return !!(f && f.at && p && Math.max(Math.abs(p.x - f.at.x), Math.abs(p.y - f.at.y)) <= 1); };
export const wayWords = at => !at || !at.dir ? '' : at.dir.length > 1 ? `the way ${DIR_WORDS[at.dir]}` : `the ${DIR_WORDS[at.dir]}`;
export const tallyOf = g => { const v = voters(g).map(k => g.flight.votes[k]); return { flee: v.filter(x => x === 'flee').length, stand: v.filter(x => x === 'stand').length, open: v.filter(x => !x).length }; };

/** The wounded go where their carrier goes; they are laid down when the carrier falls, when they wake or die, or when the fight is over. */
function runCarry(was, g, op) {
  const all = Object.entries(g.carry || {}); if (!all.length || (g.pos === was.pos && g.dying === was.dying && g.enc === was.enc && g.carry === was.carry)) return g;
  const carry = { ...g.carry }, pos = { ...g.pos }; let walks = g.walks, changed = false;
  for (const [w, by] of all) {
    const c = pos[by], x = (g.dying || {})[w];
    if (!pos[w]) { delete carry[w]; changed = true; continue; }
    if (fighting(g) && c && x && x.st !== 'dead' && !isOut(g, by)) {
      if (pos[w].x === c.x && pos[w].y === c.y) continue;
      pos[w] = { ...pos[w], x: c.x, y: c.y }; changed = true;
      const l = (walks || []).findLast(q => q.key === by); if (l && l.n === op.s) walks = [...walks, { ...l, key: w }].slice(-WALKS_KEPT);
      continue;
    }
    const at = besideSpot({ ...g, pos }, c || pos[w], openCell); delete carry[w]; pos[w] = { ...pos[w], x: at.x, y: at.y }; changed = true;
  }
  return changed ? { ...g, carry, pos, ...(walks ? { walks } : {}) } : g;
}
/** MD-59: by order, without a vote: the party runs for `at` now. */
export function startFlight(g, at) {
  if (!fighting(g) || !voters(g).length || (g.flight && ['flee', 'gone'].includes(g.flight.st))) return g;
  return { ...g, flight: { n: g.enc.n, st: 'flee', ...(g.flight && g.flight.quiet && g.flight.st === 'ask' ? { quiet: true } : {}), downs: downsOf(g), votes: {}, at, out: [], left: [] }, npcs: Object.fromEntries(Object.entries(g.npcs || {}).map(([k, n]) => [k, n.mode === 'fight' ? { ...n, mode: 'flee' } : n])) };
}
/** MD-59: "stand": an open vote is settled, and a flight nobody has got away by yet is called off. */
export const holdFast = g => { const f = g.flight; return f && (f.st === 'ask' || (f.st === 'flee' && !f.out.length)) ? { ...g, flight: { ...f, st: 'stand' } } : g; };
/** MD-211 (owner, 2026-12-30): everybody has voted, and it is a tie: whoever watches decides it, or else a coin. A majority needs neither. */
export const tied = g => { const c = tallyOf(g); return !c.open && c.flee === c.stand; };
function decide(g, say = '', coin = '') {   // say: the word of whoever watches, coin: how it fell; both only for a tie
  const {hold: _h, ...f} = g.flight, c = tallyOf(g), toss = !say && c.flee === c.stand && !!coin, flee = say || toss ? (say || coin) === 'flee' : c.flee > c.stand, w0 = f.quiet ? `${flee ? 'creeps by' : 'attacks'}${say ? ' on your word' : ''} (${c.flee} to creep by, ${c.stand} to attack)` : `${flee ? 'flees' : 'stands and fights'}${say ? ' on your word' : ''} (${c.flee} to flee, ${c.stand} to stand)`, w = toss ? w0.replace(' (', ' by the toss of a coin (') : w0;
  const o = { ...g, flight: { ...f, st: flee ? 'flee' : 'stand', ...(flee || f.quiet || f.big ? {} : { rally: true }) }, ...(flee ? { npcs: Object.fromEntries(Object.entries(g.npcs || {}).map(([k, n]) => [k, n.mode === 'fight' ? { ...n, mode: 'flee' } : n])) } : {}) };
  const back = flee || f.quiet || f.big ? [] : voters(g).filter(k => isSpent(g, k)).map(k => nameOf(g, k)), b = `${names(back)} ${back.length > 1 ? 'go' : 'goes'} back into the fight`;
  const told = tell(o, `The party ${w}${flee && f.at.dir ? `: ${f.at.dir.length > 1 ? wayWords(f.at) : 'out to ' + wayWords(f.at)}` : ''}.`, { k: 'vote', w: `The party ${w}` });
  return back.length ? tell(told, `${b}.`, { k: 'vote', w: b }) : told;
}
/** Whoever was up is out: the fight is over, and who lies there uncarried is lost. */
function escaped(g) {
  const e = g.enc, f = g.flight, on = party(g), lost = on.filter(k => ((g.dying || {})[k] || {}).st !== 'dead'), pals = Object.entries(g.npcs || {}).filter(([k, n]) => !isDead(n) && !n.by && e.down[k]).map(([k]) => k.slice(2));
  const dead = Object.fromEntries(lost.map(k => [k, rulesetOfTable(g).down.fallen(true)])), r = rescued({ ...g, dying: { ...g.dying, ...dead } }, true);
  let o = { ...r, ...awardOf(g, e, e.order.filter(k => isMonsterKey(k) && e.down[k])), enc: null, carry: {}, oa: [], tpl: [], pos: Object.fromEntries(Object.entries(r.pos).filter(([k]) => !(isMonsterKey(k) && e.down[k]))), flight: { ...f, st: 'gone', left: [...on, ...pals.map(p => 'n:' + p)] } };
  const did = f.quiet ? 'crept by, and nobody noticed' : 'got away'; o = tell(o, `${names(f.out.map(k => nameOf(g, k)))} ${did}.`, { k: 'guard', w: `${names(f.out.map(k => nameOf(g, k)))} ${did}` });
  for (const k of lost) o = tell(o, `${nameOf(g, k)} was left behind.`, { k: 'down', t: k, w: 'was left behind' });
  return pals.length ? tell(o, `${names(pals)} ${pals.length > 1 ? 'were' : 'was'} left behind.`, { k: 'down', w: `${names(pals)} ${pals.length > 1 ? 'were' : 'was'} left behind` }) : o;
}
/** MD-171: they have been noticed: those who are still here fight, or run after the ones who are out. */
function noticed(g, how) {
  const { quiet: _q, crept: _c, ...f } = g.flight, st = f.out.length ? 'flee' : 'stand', w = `${how}${st === 'flee' ? ': the others run for it' : ': the fight is on'}`;
  return tell({ ...g, flight: { ...f, st } }, `${w}.`, { k: 'vote', w });
}
/** Did one of the party just go for a foe? */
const struck = (was, g) => { const l = g.events || [], old = was.events || []; return l !== old && l.slice(-4).some(e => !old.includes(e) && e.a && e.a[0] === 'c' && e.t && e.t[0] === 'm'); };
/** After every op: carry, ask, count. */
export function runFlight(was, g, op) {
  if (g === was) return g;
  g = runCarry(was, g, op); const e = g.enc, f = g.flight, drop = () => ({ ...g, flight: null });
  if (f && f.st === 'gone') return op.k === 'g/leave' || e ? drop() : g;
  if (!fighting(g)) {
    if (!f) return g; if (!f.out.length || !g.map) return drop();
    const pos = { ...g.pos }; for (const k of f.out) if (!pos[k] && cardOf(g, k)) { const at = besideSpot({ ...g, pos }, f.at, openCell, true); pos[k] = { x: at.x, y: at.y, sz: 1, reach: 5 }; }   // the foes are beaten or gone after all: they come back in
    return { ...g, pos, flight: null };
  }
  if (creeping(g) && struck(was, g)) return noticed(g, 'The enemies are alarmed');
  if (f && f.st === 'flee') return f.out.length && !voters(g).length ? escaped(g) : g;
  if (e === was.enc && g.dying === was.dying && f === was.flight && g.pos === was.pos) return g;
  if (!fighting(was) && op.k === 'g/init') { const n0 = downsOf(g); return n0 ? { ...g, flight: { n: e.n, st: 'stand', downs: n0, votes: {}, at: null, out: [], left: [] } } : drop(); }   // whoever was already out cold when it began did not fall in this fight
  if (e.defeat) return f ? drop() : g;
  const on = party(g), up = voters(g).length, downs = downsOf(g), half = on.length > 1 && up > 0 && downs * 2 >= on.length && houseRule(g, 'flee') === 'vote' && !(g.orders && g.orders.will === 'stand');
  if (f && f.n === e.n) {
    if (f.st === 'ask') return !half && !f.big && !f.quiet ? drop() : f.at && !f.hold && !tallyOf(g).open && !tied(g) ? decide(g) : g;   // a tie waits for the DM's device, which tosses the coin
    if (downs < f.downs) return { ...g, flight: { ...f, downs } };   // somebody is up again: the next one to fall is a new question
  }
  if (!half || (f && f.n === e.n && downs <= f.downs)) return g;
  return tell({ ...g, flight: { n: e.n, st: 'ask', downs, ...(downs > on.length - up ? { hurt: true } : {}), votes: {}, at: null, out: [], left: [] } }, null, { k: 'vote', w: `${halfWords(downs > on.length - up)}: stand or flee?` });
}
const mayVote = (g, h, a, k) => { const c = cardOf(g, k); return !!c && (isMine(g, a, c[1]) || (a === h.dm && (c[1].seat || guestly(g, c[1])))); };

export function reduceFlight(g, op, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm, f = g.flight, e = g.enc;
  switch (op.k) {
    case 'g/overwhelm': {   // MD-170: the fight in a hard room begins: run at once, or try their luck
      if (!isDM || !fighting(g) || e.defeat || (f && (f.st !== 'stand' || f.big)) || !voters(g).length || houseRule(g, 'hard') === 'off' || (g.orders && g.orders.will === 'stand')) return g;
      return tell({ ...g, flight: { n: e.n, st: 'ask', big: true, downs: downsOf(g), votes: {}, at: null, out: [], left: [] } }, null, { k: 'vote', w: 'Far more enemies than usual: run, or try their luck?' });
    }
    case 'g/quiet': {   // MD-171: the enemies of a sneak room come into view, and have noticed nobody
      if (!isDM || !fighting(g) || e.defeat || (f && (f.st !== 'stand' || f.big || f.quiet)) || !voters(g).length || houseRule(g, 'sneak') === 'off') return g;
      const st = g.orders && g.orders.will === 'stand' ? 'stand' : 'ask', w = 'The enemies have not noticed the party';
      return tell({ ...g, flight: { n: e.n, st, quiet: true, downs: downsOf(g), votes: {}, at: null, out: [], left: [] } }, `${w}.`, { k: 'vote', w: st === 'ask' ? `${w}: creep by, or attack?` : w });
    }
    case 'g/spent': {   // MD-205: {key}: this bot is too hurt to fight and nobody can heal it; {key, end: true}: it can go on
      const k = d.key; if (!fighting(g) || e.defeat || typeof k !== 'string' || !voters(g).includes(k) || !mayVote(g, h, a, k) || !(cardOf(g, k)[1].bot || guestly(g, cardOf(g, k)[1])) || !!(e.spent || {})[k] === (d.end !== true)) return g;
      if (d.end === true) { const { [k]: _x, ...spent } = e.spent; return { ...g, enc: { ...e, spent } }; }
      const w = 'is too hurt to go on, and nobody can heal them'; return tell({ ...g, enc: { ...e, spent: { ...e.spent, [k]: true } } }, `${nameOf(g, k)} ${w}.`, { k: 'guard', a: k, w });
    }
    case 'g/creep': {   // {key, total, ok}: how quiet one of them is. A group check: they are heard once more than half have failed
      if (!isDM || !fighting(g) || !creeping(g) || !voters(g).includes(d.key) || (f.crept || {})[d.key] !== undefined || !Number.isInteger(d.total) || typeof d.ok !== 'boolean') return g;
      const crept = { ...f.crept, [d.key]: d.ok }, all = party(g).length + f.out.length, w = d.ok ? 'moves without a sound' : 'makes a noise', o = tell({ ...g, flight: { ...f, crept } }, `${nameOf(g, d.key)} ${w} (Stealth ${d.total}).`, { k: 'guard', a: d.key, w, x: `Stealth ${d.total}` });
      return Object.values(crept).filter(x => !x).length * 2 > all ? noticed(o, 'The enemies hear them') : o;
    }
    case 'g/flightway': {   // the DM's device knows the ways out: the nearest one the party has seen, or none ({none, back: true}: only the one back to enemies they ran from, who are no fewer; MD-261)
      if (!isDM || !voteOpen(g) || f.at) return g;
      if (d.none === true) return tell({ ...g, flight: { ...f, st: 'stand', ...(f.quiet || f.big ? {} : { rally: true }) } }, ...(f.quiet ? ['There is no way past them: the party attacks.', { k: 'vote', w: 'There is no way past them: the party attacks' }] : d.back === true ? [`${f.big ? 'There are far more enemies than usual' : halfWords(f.hurt)}, but the only way out leads back to the enemies they ran from, and those are no fewer.`, { k: 'vote', w: 'The only way out leads back to as many enemies or more: the party stands' }] : [`${f.big ? 'There are far more enemies than usual' : halfWords(f.hurt)}, and there is no way out they know of.`, { k: 'vote', w: 'There is no way out they know of: the party stands' }]));
      if (!Number.isInteger(d.x) || !Number.isInteger(d.y) || d.x < 0 || d.y < 0 || d.x >= g.map.w || d.y >= g.map.h || !seen(g.map, { x: d.x, y: d.y, sz: 1 })) return g;
      return { ...g, flight: { ...f, at: { x: d.x, y: d.y, ...(Object.hasOwn(DIR_WORDS, d.dir) ? { dir: d.dir } : {}) }, ...(d.hold === true ? { hold: true } : {}) } };
    }
    case 'g/flightvote': {   // {v, keys}: a player for their own, the DM for the seats; {count: true, coin}: the DM waits for nobody else, `coin` settles a tie; {say: v}: whoever watches settles a tie
      if (!voteOpen(g)) return g;
      if (d.count === true) return isDM && f.at && Object.keys(f.votes).length ? decide(g, '', ['stand', 'flee'].includes(d.coin) ? d.coin : '') : g;
      if (d.say !== undefined) return isDM && f.at && f.hold && tied(g) && ['stand', 'flee'].includes(d.say) ? decide(g, d.say) : g;
      if (!['stand', 'flee'].includes(d.v) || !Array.isArray(d.keys)) return g;
      const up = voters(g), keys = d.keys.slice(0, 12).filter((k, i, l) => up.includes(k) && l.indexOf(k) === i && mayVote(g, h, a, k) && f.votes[k] !== d.v); if (!keys.length) return g;
      const why = typeof d.why === 'string' ? d.why.replace(/\s+/g, ' ').trim().slice(0, 120) : '', o = { ...g, flight: { ...f, votes: { ...f.votes, ...Object.fromEntries(keys.map(k => [k, d.v])) } } };
      return keys.reduce((x, k) => tell(x, null, { k: 'vote', a: k, w: f.quiet ? d.v === 'flee' ? 'wants to creep by' : 'wants to attack' : d.v === 'flee' ? 'wants to flee' : 'wants to stand and fight', ...(why ? { x: why } : {}) }), o);
    }
    case 'g/out': {   // off the map by the way out, on one's own turn, with whoever one carries
      const k = d.key; if (typeof k !== 'string' || !fleeing(g, k) || activeKey(g) !== k || !(isDM || h.owns(g, a, k)) || isOut(g, k) || !atWay(g, k)) return g;
      const taken = Object.keys(g.carry || {}).filter(w => g.carry[w] === k), go = [k, ...taken], keep = ([x]) => !go.includes(x), friends = Object.keys(g.npcs || {}).filter(n => g.npcs[n].by === k).map(n => n.slice(2)), with_ = names([...taken.map(w => nameOf(g, w)), ...friends]);
      const dying = Object.fromEntries(Object.entries(g.dying || {}).map(([w, x]) => [w, taken.includes(w) && x.st === 'dying' ? { ...x, st: 'stable', due: false } : x]));
      const o = tell({ ...g, dying, pos: Object.fromEntries(Object.entries(g.pos).filter(keep)), carry: Object.fromEntries(Object.entries(g.carry || {}).filter(keep)), oa: (g.oa || []).filter(x => !go.includes(x.mover) && !go.includes(x.reactor)), flight: { ...f, out: [...f.out, ...go] } }, `${nameOf(g, k)} is out${with_ ? `, carrying ${with_}` : ''}.`, { k: 'guard', a: k, w: `is out${with_ ? `, carrying ${with_}` : ''}` });
      return voters(o).length ? passTurn(o) : o;   // the last one out: runFlight ends the fight
    }
    default: return undefined;
  }
}
/** As it comes back from a snapshot. */
export const cleanFlight = v => isObj(v) && ['ask', 'stand', 'flee', 'gone'].includes(v.st) && isObj(v.votes) && (v.at === null || (isObj(v.at) && Number.isInteger(v.at.x) && Number.isInteger(v.at.y))) ? { ...v, n: v.n | 0, downs: v.downs | 0, out: Array.isArray(v.out) ? v.out.slice(0, 20) : [], left: Array.isArray(v.left) ? v.left.slice(0, 20) : [] } : null;
export const cleanCarry = v => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k, b]) => k[0] === 'c' && typeof b === 'string' && b[0] === 'c').slice(0, 20));
