/* MD-102: who has what to make light with, from the sheets on this device; bots light what the party needs by themselves. */
import { host } from './host.js';
import { handsFor } from './hands.js';
import { whoLights, lampChoices, lampOf, isDark, blindHere, partyOn } from './lamps.js';
import { settled } from './encounter.js';
import { lampTick } from '../map/mappane.js';
import { motionMode } from '../map/motion.js';

const GROPE = 1500; let dark = { map: '', at: 0, had: false };   // MD-105: a moment in the dark before a bot strikes a light

const sheetOf = key => (((host() || {}).bag || {}).characters || []).find(c => c.id === key.slice(2));
/** For lampChoices: does the sheet know the spell, and is a hand free? */
export const hasFor = (g, key) => { const ch = sheetOf(key); return { spell: name => !!ch && (ch.spells || []).some(s => s && s.name === name), hand: !!ch && handsFor(g, key, host()).now > 0 }; };
/** From the DM's poll, outside fights: hidden monsters get their eyes and torches, and one bot at a time makes light. */
export function tickLamps(t, g) {
  if (!isDark(g)) return; if (lampTick(t, g)) t.emit('state');
  if (g.halt || !g.enc || g.enc.phase !== 'free') return;
  const map = `${g.map.label}|${g.map.w}x${g.map.h}`; if (dark.map !== map) dark = { map, at: Date.now(), had: false }; if (partyOn(g).some(p => lampOf(g, p.key))) dark.had = true;
  if (dark.had && settled(g)) return;   // a place they had light in and are done with: nobody strikes a new one after the rest just to walk out (owner, 2026-12-26)
  if (motionMode() === 'full' && Date.now() - dark.at < GROPE) return;
  const bot = k => Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === k) && !!sheetOf(k), x = whoLights(g, bot, k => hasFor(g, k)); if (x) t.submit('g/lamp', x);
}
/** What to offer a person who plays `key` outside a fight: [{kind, name, why}], the first that works in front; nothing where it is light. */
export function offerLamp(g, key) {
  if (!key || !(g.pos || {})[key] || !isDark(g) || lampOf(g, key) || !sheetOf(key)) return null;
  const c = lampChoices(g, key, hasFor(g, key)).filter(x => !x.why)[0]; return c ? { ...c, needed: blindHere(g, key) } : null;
}
