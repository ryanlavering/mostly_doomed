// Hellish Rebuke, the device's side (rebuke.js has the rules): the offer after a blow, and the flames.
import { REBUKE, BLOWS, canRebuke } from './rebuke.js';
import { tidOf } from './turns.js';
import { isMine } from './owners.js';
import { castAt } from './castrun.js';
import { rollDice } from './botbits.js';

const seen = { room: null, last: null, asked: new Set() };
/** Has this device looked at the room yet? What was struck before its first look is not answered. */
export const looking = room => seen.room === room && seen.last !== null;
/** Every tick, on every device: the heroes whose sheets are played here. Once a turn: who let it go is not asked again for the next blow of the same turn. */
export function tickRebuke(t, g, me, isDM, pd) {
  const r = String((t.meta && t.meta.roomId) || ''), ev = g.events || [], last = ev.length ? ev[ev.length - 1].id : ''; if (seen.room !== r) { seen.room = r; seen.last = null; seen.asked.clear(); }
  const from = seen.last === null ? -2 : ev.findIndex(e => e.id === seen.last); seen.last = last; if (from === -2 || !g.enc || g.enc.phase !== 'combat' || g.halt || !pd || !pd.rebukeOf) return;
  for (const e of ev.slice(from + 1)) {
    if (!BLOWS.has(e.k) || !e.t || e.t[0] !== 'c') continue; const tag = `${e.t}|${tidOf(g)}|${g.combats | 0}`, c = Object.values(g.cards).find(x => !x.away && 'c:' + x.card.cid === e.t);
    if (!c || seen.asked.has(tag) || !(c.seat ? isDM : isMine(g, me, c)) || !canRebuke(g, e.t, e.a, e.id) || !pd.rebukeOf(e.t.slice(2))) continue;
    if (t.submit('g/rebuke', { key: e.t, by: e.a, ev: e.id })) seen.asked.add(tag);
  }
}
/** The offer is taken: the slot, the reaction, the flames. */
export function takeRebuke(t, o, pd, rng = Math.random) {
  const s = pd && pd.castRebuke && t.view().game.pos[o.mover] ? pd.castRebuke(o.reactor.slice(2)) : null;
  if (!s) { t.submit('g/react', { id: o.id, take: false }); return false; }
  t.submit('g/react', { id: o.id, take: true, level: s.level, ...(s.innate ? { innate: true } : {}) });
  castAt(t, { by: o.reactor, spell: REBUKE, save: 'dex', dc: s.dc, dmg: s.dmg, type: 'fire', half: true }, [o.mover], rollDice(s.dmg, rng)); return true;
}
