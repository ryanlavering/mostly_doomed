/* The time of day runs (owner, 2026-12-23): "For continuing adventures it should run based on start + actual game time. Long rests early in the night snap to dawn, even if that's over 8 hours away." Pure, no DOM.
   g.clock = null | {t: seconds since midnight of the first day, moon: the day of a new moon, was?: t before a rest nobody has taken yet}
   It starts at the time of the first scene. A round of a fight is 6 seconds, a move while exploring its share of a round, a short rest an hour, a long rest 8 hours or until dawn. */
import { TIMES } from '../map/scenetables.js';
import { tell } from './events.js';
import { isMonsterKey, isOut } from './encounter.js';
import { rulesetOfTable } from '../rulesets/table.js';

const H = 3600, DAY = 24 * H, MONTH = 29;
const FROM = [['night', 0], ['dawn', 5], ['morning', 7], ['noon', 11], ['afternoon', 14], ['evening', 18], ['night', 21]];
const START = {dawn: 6, morning: 8, noon: 12, afternoon: 15, evening: 19, night: 22, moonless: 22};   // the hour a scene at that time begins, when nothing says more
const mod = (a, b) => ((a % b) + b) % b;
/** MD-229: a moment in the game's own time: "day 2, 9:40 pm". */
export function momentOf(t) { const m = Math.floor(mod(t, DAY) / 60), h = Math.floor(m / 60); return `day ${Math.floor(t / DAY) + 1}, ${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }
const nightOf = t => Math.floor((t - 5 * H) / DAY);   // the hours after midnight belong to the evening before
const dark = (t, moon) => [0, 1, MONTH - 1].includes(mod(nightOf(t) - moon, MONTH));
/** The id of the time of day (scenetables.js). */
export function timeOf(c) { const s = mod(c.t, DAY), id = FROM.filter(([, h]) => h * H <= s).at(-1)[0]; return id === 'night' && dark(c.t, c.moon) ? 'moonless' : id; }
/** MD-220: is it time to sleep: from 8 in the evening to 5 in the morning; `late` = past midnight. */
export function bedtime(c) { const h = mod(c.t, DAY) / H; return { night: h >= 20 || h < 5, late: h < 5 }; }
/** Its number in the Time row. */
export const timeNo = c => TIMES.findIndex(x => x.id === timeOf(c)) + 1;
/** The clock after a rest: how long one takes is the rules' (5e's when none are passed). */
export const after = (c, kind, R = rulesetOfTable(null).rest) => ({t: R.ends(c.t, kind), moon: c.moon});
/** The clock set to a time by hand: the start, or the next time it is that late. */
export function setTo(c, id) {
  if (c && timeOf(c) === id) return {t: c.t, moon: c.moon};
  let t = START[id] * H; if (c) { t += Math.floor(c.t / DAY) * DAY; if (t <= c.t) t += DAY; }
  const moon = id === 'moonless' ? nightOf(t) : id === 'night' && (!c || dark(t, c.moon)) ? nightOf(t) - 14 : c ? c.moon : -14;
  return {t, moon};
}
export const cleanClock = c => c && Number.isFinite(c.t) && c.t >= 0 && c.t < 1e9 && Number.isInteger(c.moon) ? {t: c.t, moon: c.moon, ...(Number.isFinite(c.was) ? {was: c.was} : {})} : null;
/** g/clock {time}: who runs the game says what time it is. */
export function reduceClock(g, op, ctx, {dm}) {
  switch (op.k) {
    case 'g/clock': { const id = op.d && op.d.time; return op.a === dm && Object.hasOwn(START, id) ? {...g, clock: setTo(g.clock, id)} : g; }
    default: return undefined;
  }
}
const taken = r => r.rows.some(x => x.st === 'taken');
/** What an accepted op took: `g` before, `n` after. */
export function runClock(g, n, op) {
  if (!g.clock || n === g || n.clock !== g.clock) return n;
  let c = g.clock;
  if (n.rest !== g.rest) {
    if (g.rest && !taken(g.rest) && c.was !== undefined && (!n.rest || n.rest.id !== g.rest.id)) c = {t: c.was, moon: c.moon};   // offered, and nobody took it: no time went by
    if (n.rest && (!g.rest || n.rest.id !== g.rest.id)) { const later = {...after(c, n.rest.kind, rulesetOfTable(n).rest), was: c.t}; return n.rest.kind === 'long' ? told({...n, clock: later}) : {...n, clock: later}; }
  }
  const a = g.enc, b = n.enc;
  if (a && b && a.phase === 'combat' && b.phase === 'combat' && b.round > a.round) c = {...c, t: c.t + 6 * (b.round - a.round)};
  else if (op.k === 'g/qgo' && n.pos !== g.pos) c = {...c, t: c.t + Math.round(6 / Math.max(1, Object.keys(n.pos).filter(k => !isMonsterKey(k) && !isOut(n, k)).length))};
  return c === g.clock ? n : {...n, clock: c};
}
const told = n => { const name = 'The ' + rulesetOfTable(n).rest.WORDS.long[1].replace(/^an? /, ''), w = TIMES.find(x => x.id === timeOf(n.clock)).words; return tell(n, `${name} ends ${w}.`, {k: 'rest', w: `${name} ends ${w}`}); };
