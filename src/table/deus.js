/* MD-51 (owner, 2026-12-24): some of the party died, the others go on. Two answers, by house rule `dead` (allow.js), at a "Just me" table:
   a point of deus ex machina brings one back between two scenes (g/deus; the points are in g.trail, trail.js); whoever stays dead may be replaced by a newcomer, who comes in by the party's own way in during a later fight (g/recruit).
   Nobody is sure to come (owner, 2026-12-25, MD-80): each round of a fight from the second on has a small chance, by the danger set on the scene card.
   No bot ever spends a point: the player is asked, in Full auto too (MD-168). Who is awaited is this device's business alone: `late` = {who: [cids], at: [x, y] where the party came in, done: [fight, round] last rolled for}. */
import { SHEETS, DEFAULT_RULES, levelOf } from '../characters.js';
import { houseRule } from './allow.js';
import { isGone } from './dead.js';
import { captives } from './encounter.js';
import { toughMode } from './tough.js';
import { deusOf, deusWhy, leftDead, isLeft } from './trail.js';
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

/* MD-226: where the party came into this place: whoever was left for dead comes the same way. {at the place, by its number and name; x, y} */
const IN = t => 'md.table.in.' + ((t.meta && t.meta.roomId) || 'x'), placeId = g => `${(g.tally || {}).maps || 0}|${(g.map && g.map.label) || ''}`;
const cameIn = (t, g) => { try { const v = JSON.parse(localStorage.getItem(IN(t))); if (v && v.id === placeId(g)) return [v.x, v.y]; } catch {} return null; };
const upHere = g => Object.keys(g.pos || {}).find(k => k[0] === 'c' && !(g.dying || {})[k]);
/** Every tick on the device that runs the table. */
export function tickCameIn(t, g) { const k = g.map && upHere(g); if (!k || cameIn(t, g)) return; try { localStorage.setItem(IN(t), JSON.stringify({ id: placeId(g), x: g.pos[k].x, y: g.pos[k].y })); } catch {} }
const sheetOf = cid => { const pd = host(); return pd && pd.bag && (pd.bag.characters || []).find(c => c.id === cid); };
export const LATE_WORDS = ['You checked my pulse through my boot.', 'Left at the crossroads. Then left again. It was right.', 'I followed the trail of bodies. Then I followed the wrong trail of bodies.', 'Somebody with cold hands woke me. They did not leave a name.', 'Who wrote “dead” on my forehead?', 'I asked the way four times. Twice it was the same goat.'];
/* MD-295 (owner, 2027-01-01): one brought back after their place was given away takes the place of whoever has been dead longest. With nobody dead the party is larger than it was, and the next one who dies for good is not replaced. `over`: by how many, on this device. */
const OVER = t => 'md.table.over.' + ((t.meta && t.meta.roomId) || 'x');
export const overOf = t => { try { return Math.max(0, localStorage.getItem(OVER(t)) | 0); } catch { return 0; } };
const setOver = (t, n) => { try { n > 0 ? localStorage.setItem(OVER(t), String(n)) : localStorage.removeItem(OVER(t)); } catch {} };
/** The dead who still have a place, the longest dead first. */
export const longDead = g => { const l = ((g.tally || {}).lost || []).map(x => x.cid); return deadSeats(g).map(c => c.cid).sort((a, b) => l.lastIndexOf(a) - l.lastIndexOf(b)); };
function takePlace(t, cid) {
  const old = longDead(t.view().game).filter(x => x !== cid)[0]; if (!old) { setOver(t, overOf(t) + 1); return; }
  unseat(t, old); const late = load(t); if (late) { const who = late.who.filter(x => x !== old); keep(t, who.length ? { ...late, who } : null); }
}
/** They walk in where the party did, and have something to say about it. */
function catchUp(t, cid) {
  const g = t.view().game, k = 'c:' + cid, near = upHere(g); if (!g.map || g.pos[k] || !near) return;   // between two places: they set out with the others
  const p = startSpots(g.map, [k], cameIn(t, g) || [g.pos[near].x, g.pos[near].y], [...Object.values(g.pos), ...captives(g)])[0]; if (!p || !t.submit('g/place', p)) return;
  const ch = sheetOf(cid), words = LATE_WORDS[Math.floor(Math.random() * LATE_WORDS.length)], w = 'catches up with the party after many wrong turns'; t.submit('g/elog', { text: `${(ch && ch.name) || 'Somebody'} ${w}.`, ev: { k: 'talk', a: k, w, say: { x: p.x, y: p.y, by: ((ch && ch.name) || '').split(' ')[0], t: words } } });
}
/** Spend a point on `cid`: back on their feet with half their HP, at the level they had. One who was left behind catches up with the party (MD-226). */
export function spendDeus(t, cid) {
  const g0 = t.view().game, had = seats(g0).some(c => c.card.cid === cid), late = isLeft(g0, cid), pd = host(), ch = sheetOf(cid); if (!had && !ch) return false;
  if (deusWhy(g0, cid) !== '' || !t.submit('g/deus', { cid })) return false;
  const half = ch && ch.hp ? Math.max(1, Math.floor(ch.hp.max / 2)) : 0; if (half && !had) pd.charOps.hp(cid, 'heal', half); else if (half) changeHp(t, t.view().game, 'c:' + cid, 'heal', half, pd, true, null, true);
  if (!had) { takePlace(t, cid); seatCharacter(t, sheetOf(cid)); }   // on their feet already
  if (late) catchUp(t, cid);
  t.emit('state'); return true;
}
export const pointsLeft = g => { const n = deusOf(g).n; return `${n} point${n === 1 ? '' : 's'} left`; };
const MOST = 6;
/** For the card of the next scene and the score sheet: who is dead and what can be done about it; then who was left behind and can still be sent for. */
export function deusRows({ t, g, $ }) {
  const bring = (cid, name) => $('button', { type: 'button', style: 'min-height:44px', 'aria-label': `Bring ${name} back for 1 point`, onclick: () => spendDeus(t, cid) }, 'Bring back');
  const left = leftDead(g).filter(x => deusWhy(g, x.cid) === '' && sheetOf(x.cid)).slice(0, MOST).map(x => $('div', { class: 'prow', 'data-deusrow': x.cid, 'data-left': '' }, $('div', { class: 'nm' }, `${x.nm} was left for dead${x.at ? `: ${x.at}` : ''}.`, $('div', { class: 'muted' }, `Deus ex machina: ${pointsLeft(g)}. Comes back at level ${levelOf(sheetOf(x.cid))}.`)), bring(x.cid, x.nm)));
  return deadSeats(g).filter(() => houseRule(g, 'dead') !== 'none').map(c => { const can = deusWhy(g, c.cid) === '';
    return $('div', { class: 'prow', 'data-deusrow': c.cid }, $('div', { class: 'nm' }, `${c.name} is dead.`, $('div', { class: 'muted' }, [can && `Deus ex machina: ${pointsLeft(g)}.`, comes(g) && `${can ? 'Or somebody' : 'Somebody'} new may turn up in a later fight.`].filter(Boolean).join(' ') || 'No points left.')),
      can ? bring(c.cid, c.name) : null); }).concat(left);
}

/** A new scene begins: the dead who come no further are to be replaced. */
export function awaitNewcomers(t, g) {
  const n = takeFilled(t), dead = comes(g) ? longDead(g) : [], over = Math.min(overOf(t), Math.max(0, dead.length - n)), who = dead.slice(n + over); for (const cid of dead.slice(0, n + over)) unseat(t, cid);   // their place was filled by hand, or the party was one too many (MD-295)
  if (over) setOver(t, overOf(t) - over);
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
export function tickPoints(t, g, solo) { if (solo) tickCameIn(t, g); if (solo && g.enc && !(g.trail || {}).deus) t.submit('g/deus', { start: START_POINTS[toughMode()] }); }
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
