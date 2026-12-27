/* When nobody in the party is left standing (owner, 2026-12-24: "Everyone is dead / game over needs to be cleaned up and clarified"). One panel in place of a pile of questions, and three moments that do not look alike:
   'down'  everyone has fallen in the fight: roll their fate, or try the round again;
   'fate'  the enemies have left them for dead: the death saves run to their end, one after another (5e);
   'out'   somebody made it, nobody is awake: hours later the stable wake with 1 HP (5e: 1d4 hours), and play goes on;
   'dead'  everyone is dead. Only that is Game over; by house rule `ends` also when the last of the first heroes is dead and others live (`first`, MD-116).
   Ends the fight by "the monsters leave"; the saves are the ordinary ones (botrun.js, npc rules in encounter.js). */
import { host } from './host.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { decideMode } from './decide.js';
import { loadStore, restoreSnap } from './snapctl.js';
import { undoPoint } from './undo.js';
import { leaveHidden } from '../map/mappane.js';
import { waitK } from '../map/walk.js';
import { tallied, heirs } from './tally.js';
import { cleanAllow, houseRule } from './allow.js';
import { epitaphBox } from './scorepane.js';
import { openSheet } from './sheets.js';

export const FATE_MS = 6000, WAKE_MS = 2500;   // Full auto: long enough to read the panel; from the last save to the waking
/** The house rule ends the game here, though somebody still lives. */
export const firstGone = g => !!(g.tally && g.tally.end && g.tally.first) && houseRule(g, 'ends') === 'first' && !!g.map && !!g.enc && heirs(g).length > 0;
/** {kind, rows: [{key, name, st, s, f}]} when nobody in the party is up, else null. A character who is not on the map does not count; an ally who still fights does (enc.defeat knows). Pure. */
export function partyOver(g) {
  const e = g.enc; if (!e || !g.map) return null;
  if (firstGone(g)) return { kind: 'dead', first: true, rows: Object.entries(g.tally.first).map(([cid, name]) => ({ key: 'c:' + cid, name, st: 'dead', s: 0, f: 3 })) };
  const rows = Object.values(g.cards || {}).filter(c => !c.away && (g.pos || {})['c:' + c.card.cid]).map(c => { const key = 'c:' + c.card.cid, x = (g.dying || {})[key]; return { key, name: c.card.name, st: x ? x.st : 'up', s: x ? x.s : 0, f: x ? x.f : 0 }; });
  if (!rows.length || rows.some(r => r.st === 'up')) return null;
  const dead = rows.every(r => r.st === 'dead'), friend = Object.keys(g.npcs || {}).some(k => (g.pos || {})[k] && !(e.down || {})[k]);
  if (e.phase !== 'free' && !e.defeat && !(dead && !friend)) return null;   // the fight goes on: an ally still stands, or the last fall is a moment old
  return { kind: dead ? 'dead' : e.defeat ? 'down' : rows.some(r => r.st === 'dying') ? 'fate' : 'out', rows };
}
const list = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '';
const names = (o, st) => list(o.rows.filter(r => r.st === st).map(r => r.name.split(' ')[0]));
/** The panel's title and lines. Pure. */
export function overWords(g, o, isDM = true) {
  const n = o.rows.length, dead = names(o, 'dead'), dying = names(o, 'dying'), stable = names(o, 'stable'), be = (st, one, many) => o.rows.filter(r => r.st === st).length > 1 ? many : one;
  if (o.first) return { title: 'Game over', lines: [`${g.tally.end.nm} was the last of the first heroes.`, `Still standing around: ${list(heirs(g).map(c => c.name.split(' ')[0]))}.`] };
  if (o.kind === 'dead') return { title: 'Game over', lines: [n > 1 ? `Everyone is dead: ${list(o.rows.map(r => r.name.split(' ')[0]))}.` : `${o.rows[0].name} is dead.`, (g.combats | 0) > 1 ? `They lasted ${g.combats} fights. Mostly doomed; now entirely.` : 'It was a short adventure. Mostly doomed; now entirely.'] };
  if (o.kind === 'down') return { title: 'Everyone is down', lines: ['The fight is lost, but not everyone is dead yet.', [dying && `Dying: ${dying}.`, stable && `Out cold: ${stable}.`, dead && `Dead: ${dead}.`].filter(Boolean).join(' '), ...(isDM ? [] : ['The DM decides what happens.'])] };
  if (o.kind === 'fate') return { title: 'Left for dead', lines: [`The enemies are gone. ${rulesetOfTable(g).down.fateText}`, ...o.rows.map(r => `${r.name.split(' ')[0]}: ${r.st === 'dying' ? rulesetOfTable(g).down.shortTally(r) : r.st === 'stable' ? 'will live' : 'dead'}`)] };
  return { title: 'Somebody made it', lines: [`${stable} will wake with 1 HP in a few hours.`, ...(dead ? [`${dead} ${be('dead', 'is', 'are')} dead.`] : [])] };
}

/** Is anybody up in this snapshot? One taken when all had fallen leads straight back here. */
export const standing = s => { const down = ((s && s.pub) || {}).dying || {}; return Object.entries((s && s.party) || {}).some(([cid, p]) => !down['c:' + cid] && !(p.hp && p.hp.cur <= 0)); };
/** The newest round start with somebody up: still the lost fight's when the fight is over. */
const roundBack = t => { const st = loadStore(t), first = firstGone(t.view().game); return [...st.snaps.filter(x => x.auto).reverse(), st.initial].find(s => standing(s) && !(first && ((s.pub || {}).tally || {}).end)) || null; };
const again = t => { const r = roundBack(t); if (!r) return; undoPoint(t, 'rewind', `back to ${r.label}`); restoreSnap(t, t.view().game, r); if (!t.view().game.enc) t.submit('g/enc', {}); t.emit('state'); };   // back before the encounter: it begins again
/** The enemies leave, those still hidden too; the saves that are left are rolled. */
function fate(t) {
  const g = t.view().game; if (!g.enc || !g.enc.defeat) return; leaveHidden(t);
  for (const k of (g.enc.order || []).concat((g.enc.join || []).map(j => j.key)).filter(k => k[0] === 'm' && !g.enc.down[k])) t.submit('g/down', { key: k, fled: true });
  t.emit('state');
}
function wake(t, o) {
  const pd = host(), here = new Set(((pd && pd.charOps && pd.charOps.list()) || []).map(c => c.id)), up = o.rows.filter(r => r.st === 'stable');
  t.submit('g/elog', { text: `Hours later ${list(up.map(r => r.name))} wake${up.length > 1 ? '' : 's'} with 1 HP.` });
  for (const { key } of up) { const cid = key.slice(2); if (here.has(cid)) pd.healChar(cid, 1); else t.submit('g/fx', { key, heal: 1, label: 'Awake again after a few hours: 1 HP' }); }
  if (pd) pd.save();
}

/** The one card, or null. `newGame()`: the start screen's New game. */
export function renderOver({ t, g, isDM, solo, $, newGame }) {
  const o = partyOver(g); if (!o) return null;
  const w = overWords(g, o, isDM), b = (label, fn, attrs = {}) => $('button', { type: 'button', onclick: fn, ...attrs }, label), back = isDM && roundBack(t);
  const retry = back ? b(back.round ? `Try round ${back.round} again` : 'Try the fight again', () => again(t), { 'data-over': 'again', title: 'Back to how it was then: hit points and spell slots too' }) : null;
  const score = o.kind === 'dead' && tallied(g) ? b('Score sheet', () => openSheet('score'), { 'data-over': 'score' }) : null;
  const on = o.first ? b('Play on', () => { t.submit('g/allowset', { ...cleanAllow(t.view().game.allow || { on: false, res: 'off' }), ends: 'party' }); t.emit('state'); }, { 'data-over': 'on', title: 'At this table the game then ends when the whole party is dead' }) : null;
  const buttons = !isDM ? [score].filter(Boolean) : o.kind === 'dead' ? [b('New game', newGame, { class: 'primary', 'data-over': 'new' }), on, score, retry].filter(Boolean) : o.kind === 'down' ? [b('Roll their fate', () => fate(t), { class: 'primary', 'data-over': 'fate', title: 'The enemies leave them for dead, and the death saves are rolled to the end' }), retry]
    : o.kind === 'out' && !(solo && decideMode(t) !== 'manual') ? [b('Hours later', () => wake(t, o), { class: 'primary', 'data-over': 'wake' })] : [];
  return $('div', { class: 'card overcard', 'data-qk': 'over:' + o.kind, 'data-overkind': o.kind, role: 'status', ...(isDM ? {} : { 'data-status': '' }) }, $('h2', {}, w.title), ...w.lines.filter(Boolean).map(x => $('p', {}, x)), score ? epitaphBox(g, $) : null, buttons.length ? $('div', { class: 'row' }, ...buttons.filter(Boolean)) : null);
}
let mem = { key: '', at: 0 };
/** Every tick on the device that runs the table. Full auto rolls the fate by itself; at a Just me table the stable wake by themselves (Manual: on a tap). Game over always waits for a person. */
export function tickOver(t, g, solo, now = Date.now()) {
  const o = partyOver(g), key = o ? `${t.meta && t.meta.roomId}:${o.kind}:${g.combats | 0}:${g.restored ? g.restored.at : ''}` : ''; if (mem.key !== key) mem = { key, at: now };
  if (!o || !solo || g.halt) { mem.at = now; return; }
  const mode = decideMode(t);
  if (o.kind === 'down' && mode === 'auto' && now - mem.at > FATE_MS) { mem.at = now; fate(t); }
  if (o.kind === 'out' && mode !== 'manual' && now - mem.at > WAKE_MS * waitK(g)) { mem.at = now + 5000; wake(t, o); }
}
export const OVER_CSS = `
#tabledrawer .overcard p{font-size:15px!important;line-height:20px!important}#tabledrawer .overcard h2{font-size:18px!important}
#tabledrawer .home .hact:has([data-overkind]){max-height:none}`;
