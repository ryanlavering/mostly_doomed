/* MD-51 (owner, 2026-12-24): some of the party died, the others go on. Two answers, by house rule `dead` (allow.js), at a "Just me" table:
   a point of deus ex machina brings one back between two scenes (g/deus; the points are in g.trail, trail.js); whoever stays dead may be replaced by a newcomer, who comes in by the party's own way in during a later fight (g/recruit).
   Nobody is sure to come (owner, 2026-12-25, MD-80): each round of a fight from the second on has a small chance, by the danger set on the scene card.
   No bot ever spends a point: the player is asked, in Full auto too (MD-168). Who is awaited is this device's business alone: `late` = {who: [cids], at: [x, y] where the party came in, done: [fight, round] last rolled for}. */
import { SHEETS, DEFAULT_RULES, levelOf } from '../characters.js';
import { houseRule } from './allow.js';
import { isGone } from './dead.js';
import { captives } from './encounter.js';
import { toughMode } from './tough.js';
import { deusOf, deusWhy } from './trail.js';
import { changeHp } from './hppane.js';
import { seatCharacter, pickClasses, takeFilled, unseat } from './party.js';
import { startSpots } from '../map/scene.js';
import { host } from './host.js';

const KEY = t => 'md.table.late.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { const v = JSON.parse(localStorage.getItem(KEY(t))); return v && Array.isArray(v.who) ? v : null; } catch { return null; } };
const keep = (t, v) => { try { v ? localStorage.setItem(KEY(t), JSON.stringify(v)) : localStorage.removeItem(KEY(t)); } catch {} };
const seats = g => Object.values(g.cards || {}).filter(c => !c.away);
/** The dead of the party whose seat this device holds. */
export const deadSeats = g => seats(g).filter(c => c.seat && isGone(g, 'c:' + c.card.cid)).map(c => c.card);
const comes = g => ['both', 'new'].includes(houseRule(g, 'dead'));
/** One below the average of the living, never below 1. */
export const newcomerLevel = levels => levels.length ? Math.max(1, Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) - 1) : 1;
/** Nine tenths of the way from this level to the next. */
export const nearlyXp = (lv, table) => { const a = table[lv - 1] || 0, b = table[lv]; return b ? Math.floor(a + (b - a) * 0.9) : a; };

/** Spend a point on `cid`: back on their feet with half their HP. */
export function spendDeus(t, cid) {
  if (deusWhy(t.view().game, cid) !== '' || !t.submit('g/deus', { cid })) return false;
  const pd = host(), ch = pd && pd.bag && (pd.bag.characters || []).find(c => c.id === cid); if (ch && ch.hp) changeHp(t, t.view().game, 'c:' + cid, 'heal', Math.max(1, Math.floor(ch.hp.max / 2)), pd, true, null, true);
  t.emit('state'); return true;
}
export const pointsLeft = g => { const n = deusOf(g).n; return `${n} point${n === 1 ? '' : 's'} left`; };
/** For the card of the next scene: who is dead and what can be done about it. */
export function deusRows({ t, g, $ }) {
  return deadSeats(g).filter(() => houseRule(g, 'dead') !== 'none').map(c => { const can = deusWhy(g, c.cid) === '';
    return $('div', { class: 'prow', 'data-deusrow': c.cid }, $('div', { class: 'nm' }, `${c.name} is dead.`, $('div', { class: 'muted' }, [can && `Deus ex machina: ${pointsLeft(g)}.`, comes(g) && `${can ? 'Or somebody' : 'Somebody'} new may turn up in a later fight.`].filter(Boolean).join(' ') || 'No points left.')),
      can ? $('button', { type: 'button', style: 'min-height:44px', 'aria-label': `Bring ${c.name} back for 1 point`, onclick: () => spendDeus(t, c.cid) }, 'Bring back') : null); });
}

/** A new scene begins: the dead who come no further are to be replaced. */
export function awaitNewcomers(t, g) {
  const n = takeFilled(t), dead = comes(g) ? deadSeats(g).map(c => c.cid) : [], who = dead.slice(n); for (const cid of dead.slice(0, n)) unseat(t, cid);   // their place was filled by hand
  keep(t, who.length ? { who } : null);
}
/** The chance that somebody comes within FEW rounds, by the danger (owner, 2026-12-25: about half at the lowest, about 10% at doomed), and what that makes it each round. */
export const COMES = { easy: .5, medium: .4, hard: .3, deadly: .2, doomed: .1 }, FEW = 3;
export const roundChance = mode => 1 - (1 - (COMES[mode] || COMES.hard)) ** (1 / FEW);
/** Is a roll due? Once in each round of a fight from the second on, while somebody of the party stands. A round played again after an undo is not rolled again. Pure. */
export function timeFor(g, late) {
  const e = g.enc; if (!e || e.defeat || g.halt || !g.map) return false;
  if (!Object.keys(g.pos).some(k => k[0] === 'c' && !(g.dying || {})[k])) return false;
  const [fight, round] = late.done || [-1, 0]; return e.phase === 'combat' && e.round >= 2 && ((g.combats | 0) !== fight || e.round > round);
}
/** The points of deus ex machina a game begins with, by the danger when its first scene opens (owner, 2026-12-25, MD-81). Moving the slider later changes nothing in hand. */
export const START_POINTS = { easy: 3, medium: 3, hard: 2, deadly: 1, doomed: 0 };
export function tickPoints(t, g, solo) { if (solo && g.enc && !(g.trail || {}).deus) t.submit('g/deus', { start: START_POINTS[toughMode()] }); }
let busy = false;
/** Every tick on the device that runs a Just me table. */
export async function tickNewcomers(t, g, solo, rng = Math.random) {
  const late = solo && !busy && load(t); if (!late) return;
  if (!late.at) { const k = g.enc && Object.keys(g.pos).find(x => x[0] === 'c' && !(g.dying || {})[x]); if (k) keep(t, { ...late, at: [g.pos[k].x, g.pos[k].y] }); return; }
  if (!timeFor(g, late)) return;
  const pd = host(); if (!pd || !pd.randomCharacter || !pd.charOps) return;
  const next = { ...late, done: [g.combats | 0, g.enc.round] }; keep(t, next); if (rng() >= roundChance(toughMode())) return;
  let left = late.who; busy = true;
  try {
    if (comes(g)) for (const cid of late.who) {   // one at a time: the first who is still dead
      left = left.filter(x => x !== cid);
      const now = t.view().game, old = seats(now).find(c => c.card.cid === cid && c.seat); if (!old || !isGone(now, 'c:' + cid)) continue;   // brought back, or sent away
      const alive = seats(now).filter(c => !isGone(now, 'c:' + c.card.cid)), system = now.rules || DEFAULT_RULES, S = SHEETS[system] || {}, known = Object.keys(S.classes || {}).filter(k => !(S.notRolled || []).includes(k)), sheet = id => (pd.bag.characters || []).find(c => c.id === id);
      const want = pickClasses(alive.map(c => c.card.cls), 1, rng)[0], level = newcomerLevel(alive.map(c => (sheet(c.card.cid) ? levelOf(sheet(c.card.cid)) : c.card.level) || 1));
      const id = await pd.randomCharacter({ system, class: !known.length || known.includes(want) ? want : known[Math.floor(rng() * known.length)], level, temporary: { room: (t.meta && t.meta.roomId) || 'x', at: Date.now(), since: (now.combats | 0) - (now.enc && now.enc.phase === 'combat' ? 1 : 0) } });
      if (S.xp) pd.charOps.edit(id, { xp: nearlyXp(level, S.xp) });
      seatCharacter(t, sheet(id), !!old.bot);
      const g2 = t.view().game, at = startSpots(g2.map, ['c:' + id], late.at, [...Object.values(g2.pos), ...captives(g2)])[0];
      if (at) t.submit('g/place', at); t.submit('g/recruit', { cid: id, for: cid }); break;
    }
    keep(t, left.length ? { ...next, who: left } : null); pd.save();
  } finally { busy = false; t.emit('state'); }
}
