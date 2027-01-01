/* MD-53: the vote to stand or flee, on screen and by itself (the rules: flight.js; the bots: fleebot.js). The DM's device names the way out, because only it knows where the ways are; the op carries none the party has not seen. */
import { usable } from './windows.js';
import { voteOpen, gotAway, voters, tied, tallyOf, wayWords, names, nameOf, halfWords } from './flight.js';
import { castVote, nearestWay, noBetter } from './fleebot.js';
import { ranFrom } from './journey.js';
import { decides, playsItself } from './decide.js';
import { dmCall } from './allow.js';
import { undoPending } from './undo.js';
import { host } from './host.js';
import { questNerve } from './questlist.js';   // MD-244
import { loadLocal } from '../map/mappane.js';
import { waitK } from '../map/walk.js';
import { goThrough } from './onward.js';
import { isMine } from './owners.js';
import { putAway } from './hand.js';
import { wayPast } from './sneak.js';   // MD-171
import { tieOn, tieClock, tieLine, tieRow } from './tiebreak.js';

const THINK_MS = 1400;
const entry = (g, k) => Object.entries(g.cards || {}).find(([, c]) => !c.away && 'c:' + c.card.cid === k);
/** The characters this person answers for: their own, the DM's seats that no bot plays, and, where the big moments are theirs, the bots too. */
function mineToAsk(t, g, me, isDM) { return voters(g).filter(k => { const e = entry(g, k); return e && ((isMine(g, me, e[1]) && !putAway(g, me, k)) || (e[1].seat && isDM)) && (!e[1].bot || (isDM && decides(t))); }); }
let mem = { id: '', at: 0 };
const sort = f => f.big ? 'big' : f.quiet ? 'quiet' : '';
const tieId = g => `flight:${sort(g.flight)}${g.flight.n}:${g.flight.downs}:${g.restored ? g.restored.at : ''}`, toss = (t, rng = Math.random) => t.submit('g/flightvote', { count: true, coin: rng() < .5 ? 'stand' : 'flee' });
/** Every tick: the way out, and the bots' votes one after another. */
export function tickFlight(t, g, me, isDM, now = Date.now(), rng = Math.random) {
  if (isDM && voteOpen(g) && g.halt && g.flight.hold) tieClock(tieId(g), true);
  if (!voteOpen(g) || g.halt || undoPending() || dmCall(g, g.dm || t.view().host)) return;
  const f = g.flight; if (!f.at) { if (isDM) { const shun = ranFrom(t), way = f.quiet ? wayPast(t, g) : nearestWay(g, usable(g, (loadLocal(t) || {}).entries), !!(g.map.mood && g.map.mood.out), shun); if (way === undefined) return;
    if (!f.quiet && noBetter(g, way, shun) && !mineToAsk(t, g, me, isDM).length && voters(g).every(k => entry(g, k)[1].bot)) { t.submit('g/flightway', { none: true, back: true }); return; }   // MD-261: bots by themselves stay; a person is asked all the same
    t.submit('g/flightway', way ? { ...way, ...(playsItself(t) && tieOn() && !mineToAsk(t, g, me, isDM).length ? { hold: true } : {}) } : { none: true }); } return; }
  if (isDM && !tallyOf(g).open) { if (!tied(g) || !f.hold || !(playsItself(t) && tieOn()) || mineToAsk(t, g, me, isDM).length || tieClock(tieId(g))) toss(t, rng); return; }   // MD-211: a majority has decided; only a tie is asked about, and nobody's answer is a coin
  const id = `${sort(f)}${f.n}:${f.downs}:${g.restored ? g.restored.at : ''}`; if (mem.id !== id) mem = { id, at: now };
  if (now - mem.at < THINK_MS * waitK(g)) return;
  const asked = mineToAsk(t, g, me, isDM), k = voters(g).find(x => { const e = entry(g, x); return !f.votes[x] && e[1].bot && !asked.includes(x) && (isMine(g, me, e[1]) || (e[1].seat && isDM)); }); if (!k) return;
  const pd = host(), hp = entry(g, k)[1].card.hp, c = castVote(g, k, (pd && pd.nerve ? pd.nerve(k.slice(2)) : 0) + questNerve(g), hp && hp.max ? Math.max(0, hp.cur) / hp.max : 1, rng);
  mem.at = now - THINK_MS * waitK(g) * .5; t.submit('g/flightvote', { v: c.v, keys: [k], why: c.why });
}
export function renderFlight({ t, g, me, isDM, $ }) {
  if (gotAway(g)) {
    const f = g.flight, out = names(f.out.map(k => nameOf(g, k).split(' ')[0])), left = names(f.left.map(k => nameOf(g, k).split(' ')[0]));
    return $('div', { class: 'card', 'data-qk': 'fled', 'data-fled': '', ...(isDM ? {} : { 'data-status': '' }) }, $('p', { class: 'qline' }, `${out} ${f.quiet ? 'crept by' : 'got away'}.${left ? ` Left behind: ${left}.` : ''}`), $('div', { class: 'st' }, f.quiet ? 'Nobody noticed. On to whatever is behind the way out.' : 'No time to rest: whatever is behind the way out, they are in it now.'),
      isDM && !playsItself(t) ? $('div', { class: 'row' }, $('button', { type: 'button', class: 'primary', 'data-through': '', onclick: () => goThrough(t) }, 'Go through')) : null);
  }
  if (!voteOpen(g)) return null;
  const f = g.flight, c = tallyOf(g), ask = f.at ? mineToAsk(t, g, me, isDM) : [], open = ask.filter(k => !f.votes[k]), said = ask.length > open.length && f.votes[ask[0]];
  const vote = v => () => t.submit('g/flightvote', { v, keys: open.length ? open : ask }), b = (v, label) => $('button', { type: 'button', class: said === v ? 'primary' : '', 'data-flightvote': v, 'aria-pressed': String(said === v), onclick: vote(v) }, label);
  const big = !!f.big, quiet = !!f.quiet, asks = quiet ? 'They have not noticed you. Creep by, or attack?' : big ? 'Overwhelmed? There are far more enemies here than usual. Run now, or try their luck?' : `${halfWords(f.hurt)}. Stand, or flee?`, STAND = quiet ? 'Attack' : big ? 'Try their luck' : 'Stand', FLEE = quiet ? 'Creep by' : big ? 'Run' : 'Flee', qk = `flight:${sort(f)}${f.n}:${f.downs}`;   // MD-170
  if (isDM && f.hold && !ask.length && f.at && playsItself(t)) {   // MD-169
    const even = tied(g), say = v => () => t.submit('g/flightvote', { say: v });
    return $('div', { class: 'card', 'data-qk': qk, 'data-flight': '' }, $('p', { class: 'qline' }, even ? `${asks} It is a tie: you decide.` : asks), $('div', { class: 'st' }, `Way out: ${wayWords(f.at)}. The party${c.open ? ' so far' : ''}: ${c.stand} to ${quiet ? 'attack' : 'stand'}, ${c.flee} to ${quiet ? 'creep by' : 'flee'}.`),
      even ? tieLine($, tieId(g), 'a coin decides.') : null, even ? tieRow($, t, tieId(g), [[STAND, say('stand')], [FLEE, say('flee')], ['Toss a coin', () => toss(t), true]]) : null);
  }
  const who = open.length && open.length < c.open + c.flee + c.stand ? ` (${names(open.map(k => nameOf(g, k).split(' ')[0]))})` : '';
  return $('div', { class: 'card', 'data-qk': qk, 'data-flight': '', ...(open.length || isDM ? {} : { 'data-status': '' }) }, $('p', { class: 'qline' }, `${asks}${who}`),
    $('div', { class: 'st', role: 'status' }, [f.at && `Way out: ${wayWords(f.at)}.${quiet ? ' Each rolls Stealth; they are heard once more than half have failed.' : ' The wounded are carried, if there are hands for them.'}`, c.flee + c.stand > 0 && `${quiet ? 'Creep by' : 'Flee'} ${c.flee}, ${quiet ? 'attack' : 'stand'} ${c.stand}, ${c.open} to go.`].filter(Boolean).join(' ')),
    ask.length || isDM ? $('div', { class: 'row' }, ...(ask.length ? [b('stand', STAND), b('flee', FLEE)] : []), isDM && !decides(t) && !playsItself(t) && c.flee + c.stand > 0 && !open.length ? $('button', { type: 'button', class: 'small', title: 'Wait for nobody else', onclick: () => toss(t) }, 'Count now') : null) : null);
}
