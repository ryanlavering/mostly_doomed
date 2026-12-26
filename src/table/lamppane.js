/* MD-102: who has what to make light with, from the sheets on this device; bots light what the party needs by themselves. */
import { host } from './host.js';
import { handsFor } from './hands.js';
import { fuelCounts, whoLights, lampChoices, lampOf, isDark, blindHere, partyOn } from './lamps.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { settled } from './encounter.js';
import { lampTick } from '../map/mappane.js';
import { motionMode } from '../map/motion.js';

const GROPE = 1500; let dark = { map: '', at: 0, had: false };   // MD-105: a moment in the dark before a bot strikes a light

const sheetOf = key => (((host() || {}).bag || {}).characters || []).find(c => c.id === key.slice(2));
/** For lampChoices: does the sheet know the spell, and is a hand free? */
export const hasFor = (g, key, pd = host()) => { const ch = ((pd && pd.bag && pd.bag.characters) || []).find(c => c.id === key.slice(2)); return { spell: name => !!ch && (ch.spells || []).some(s => s && s.name === name), hand: !!ch && handsFor(g, key, pd).now > 0, fuel: name => countOf(ch, name) }; };
/* MD-108: torches are things on the sheet. A stack is one item with `uses`; one without is a single torch. */
const isFuel = (i, name) => String(i.name || '').trim().toLowerCase().replace(/e?s$/, '') === name.toLowerCase().replace(/e?s$/, '');
export const countOf = (ch, name) => ((ch && ch.items) || []).filter(i => isFuel(i, name)).reduce((n, i) => n + (Number.isInteger(i.uses) ? i.uses : 1), 0);
/** The items of a sheet with one less of it. */
export function lessOne(items, name) { const i = items.find(x => isFuel(x, name) && x.uses !== 0); return !i ? items : i.uses > 1 ? items.map(x => x === i ? { ...i, uses: i.uses - 1 } : x) : items.filter(x => x !== i); }
/** Lights it; where torches are counted the sheet has one less once the table has taken it. */
export function lightUp(t, key, kind) {
  const g = t.view().game, L = rulesetOfTable(g).light.LAMPS[kind], pd = host(), ch = sheetOf(key), counts = L && L.item && fuelCounts(g); if (!t.submit('g/lamp', { key, kind })) return false;
  if (counts && ch && lampOf(t.view().game, key) === kind) { pd.charOps.edit(ch.id, { items: lessOne(ch.items || [], L.item) }); pd.save(); const n = countOf(sheetOf(key), L.item); t.submit('g/elog', { key, text: n ? `${ch.name} has ${n} more torch${n === 1 ? '' : 'es'}.` : `That was ${ch.name}'s last torch.` }); }
  return true;
}
/** MD-108: what the party is short of and could pay for: ['Torch'] where torches are counted, nobody has the Light spell, somebody needs a light, there is less than one torch for each, and somebody with coins has not got a few already. */
export function shortOf(g) {
  const L = rulesetOfTable(g).light, pd = host(); if (!fuelCounts(g) || !L.FUEL || !pd || !pd.purseOf) return []; const up = Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead'), on = up.map(c => sheetOf('c:' + c.card.cid)).filter(Boolean);
  if (!on.length || up.every(c => c.card.dv) || on.some(c => (c.spells || []).some(s => s && s.name === L.LAMPS.light.spell))) return [];
  return on.reduce((n, c) => n + countOf(c, 'Torch'), 0) < on.length && on.some(c => countOf(c, 'Torch') < L.FUEL && pd.purseOf(c.id).cp > 0) ? ['Torch'] : [];
}
/** Every device, for the characters it holds: the first time torches are counted in a game each gets a few, once. */
export function packTorches(t, g) {
  const n = rulesetOfTable(g).light.FUEL, pd = host(); if (!n || !g.map || !fuelCounts(g) || !pd || !pd.charOps) return; const at = 'md.table.torches.' + ((t.meta && t.meta.roomId) || 'x'), mine = Object.values(g.cards || {}).filter(c => !c.away).map(c => c.card.cid).filter(id => sheetOf('c:' + id)); if (!mine.length) return;
  let had = []; try { const v = JSON.parse(localStorage.getItem(at)); if (Array.isArray(v)) had = v; } catch {} const due = mine.filter(id => !had.includes(id)); if (!due.length) return;
  for (const id of due) { const short = n - countOf(sheetOf('c:' + id), 'Torch'); if (short > 0) pd.charOps.addItem(id, { name: 'Torch', type: 'tool', uses: short, notes: 'Burns for 1 hour.' }); }
  try { localStorage.setItem(at, JSON.stringify([...had, ...due].slice(-60))); } catch {} pd.save(); if (pd.refreshSheet) pd.refreshSheet();
}
/** From the DM's poll, outside fights: hidden monsters get their eyes and torches, and one bot at a time makes light. */
export function tickLamps(t, g) {
  if (!isDark(g)) return; if (lampTick(t, g)) t.emit('state');
  if (g.halt || !g.enc || g.enc.phase !== 'free') return;
  const map = `${g.map.label}|${g.map.w}x${g.map.h}`; if (dark.map !== map) dark = { map, at: Date.now(), had: false }; if (partyOn(g).some(p => lampOf(g, p.key))) dark.had = true;
  if (dark.had && settled(g)) return;   // a place they had light in and are done with: nobody strikes a new one after the rest just to walk out (owner, 2026-12-26)
  if (motionMode() === 'full' && Date.now() - dark.at < GROPE) return;
  const bot = k => Object.values(g.cards || {}).some(c => !c.away && c.bot && 'c:' + c.card.cid === k) && !!sheetOf(k), x = whoLights(g, bot, k => hasFor(g, k)); if (x) lightUp(t, x.key, x.kind);
}
/** What to offer a person who plays `key` outside a fight: [{kind, name, why}], the first that works in front; nothing where it is light. */
export function offerLamp(g, key) {
  if (!key || !(g.pos || {})[key] || !isDark(g) || lampOf(g, key) || !sheetOf(key)) return null;
  const c = lampChoices(g, key, hasFor(g, key)).filter(x => !x.why)[0]; return c ? { ...c, needed: blindHere(g, key) } : null;
}
