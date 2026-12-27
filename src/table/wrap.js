/* PD-465: after a fight the main buttons are Wrap up and Explore on (docs/design/table-panel-mobile.md, sections 4 and 8). Wrap up is one sheet holding what there is to do then: who made it, XP, level up,
   keep a stranger, a rest, the next adventure or map. The parts are the panes' own (xppane, party, restpane, scenepane, encpane); this file only says when, and puts them in order.
   Nothing here is shared game state, and nothing waits for it: which fight this device still has to wrap up is kept on it. */
import { levelUpReady, levelOf } from '../characters.js';
import { isDead } from './npc.js';
import { putOff } from './questions.js';
import { homeSheets } from './sheets.js';
import { host } from './host.js';
import { handEntry } from './hand.js';
import { isMine } from './owners.js';

const KEY = t => 'md.table.wrap.' + String((t.meta && t.meta.roomId) || 'x');
const read = t => { try { return JSON.parse(localStorage.getItem(KEY(t))) || {}; } catch { return {}; } };
const write = (t, v) => { try { localStorage.setItem(KEY(t), JSON.stringify(v)); } catch {} };
const over = g => !!(g.enc && g.enc.phase === 'free' && !g.enc.defeat);
const mapOf = g => (g.map && g.map.label) || '';
/** A fight that has just ended is noted (its report goes as soon as somebody moves, the buttons do not). */
function noteFight(t, g) {
  if (!over(g) || !(g.combats | 0) || !(g.enc.report || g.award)) return;
  const m = read(t); if (m.n !== (g.combats | 0) || m.map !== mapOf(g)) write(t, { n: g.combats | 0, map: mapOf(g) });
}
/** Is there a fight to wrap up here? */
export function toWrap(t, g) {
  noteFight(t, g); const m = read(t); if (!g.enc && m.n && !m.done) { write(t, { ...m, done: true }); return false; }   // the scene was left: a new one does not inherit the buttons
  return over(g) && m.n === (g.combats | 0) && m.map === mapOf(g) && !m.done; }
/** Explore on: the buttons go, and what was not taken waits in the menu. */
export function exploreOn(t, g, isDM) {
  const m = read(t); write(t, { ...m, done: true });
  if (g.award) putOff('xp:' + g.award.id); putOff('survivors');
  if (isDM && over(g)) t.submit('g/idle', {});
  homeSheets(); t.emit('state');
}

/** The characters this person may level up now: the sheet is on this device, and it is theirs (the DM's: every one seated here). */
export function levelRows(g, me, isDM) {
  const bag = ((host() || {}).bag || {}).characters || [];
  return Object.entries(g.cards || {}).filter(([, c]) => !c.away && (handEntry(g, me) === c || (isDM && c.seat))).map(([, c]) => bag.find(x => x.id === c.card.cid)).filter(x => x && levelUpReady(x));
}
/** Is there more to this fight than the XP and a rest: a level to take or a stranger to keep? */
export const leftToWrap = g => levelRows(g, '', true).length > 0 || Object.values(g.cards || {}).some(c => !c.away && !c.guest && (((host() || {}).bag || {}).characters || []).some(x => x.id === c.card.cid && x.temporary && !x.temporary.visit));
/** Who made it and who fell. A player is told their own. */
function whoMadeIt(g, me, isDM, $) {
  const rows = Object.entries(g.cards || {}).filter(([, c]) => !c.away && (isDM || isMine(g, me, c))).map(([, c]) => {
    const x = (g.dying || {})['c:' + c.card.cid], hp = c.card.hp;
    return `${c.card.name}: ${x ? x.st === 'dead' ? 'fell and died' : x.st === 'stable' ? 'down, stable' : 'down, dying' : hp ? `${hp.cur}/${hp.max} HP` : 'made it'}`;
  });
  if (isDM) for (const n of Object.values(g.npcs || {})) rows.push(`${n.name || n.label || 'Ally'}: ${isDead({ kind: 'npc', ...n }) ? 'fell' : 'made it'}`);
  return rows.length ? $('div', { class: 'card', 'data-whomadeit': '' }, $('h2', {}, isDM ? 'Who made it' : 'You'), ...rows.map(r => $('p', {}, r))) : null;
}
/** The sheet's content. `parts`: the panes' own cards, only those that apply. */
export function renderWrap({ g, me, isDM, $, parts }) {
  const level = levelRows(g, me, isDM);
  return [whoMadeIt(g, me, isDM, $), parts.xp,
    level.length ? $('div', { class: 'card', 'data-levelup': '' }, $('h2', {}, 'Level up'), ...level.map(c => $('div', { class: 'prow' }, $('div', { class: 'nm' }, `${c.name} can reach level ${levelOf(c) + 1}`),
      $('button', { class: 'small primary', 'aria-label': `Level up ${c.name}`, onclick: () => { homeSheets(); host().showSheet(c.id, 'levelup'); } }, 'Level up')))) : null,
    parts.survivors, parts.rest, parts.offer, parts.next].filter(Boolean);
}
