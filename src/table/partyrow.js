/* PD-460: the party row under the log (design section 3) and a member's card. A view over g.cards and g.npcs: only what the public state holds about the party and its allies, never monsters. */
import { activeKey } from './encounter.js';
import { iconFor } from './classicon.js';
import { marksOn } from './conds.js';
import { stanceWords, stanceOf } from './stance.js';
import { deadTag, isGone } from './dead.js';
import { sheetName } from './sheetlink.js';
import { hpControl, hpOf, hpBar } from './hppane.js';
import { condPick } from './encpane.js';
import { host } from './host.js';
import { openSheet } from './sheets.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
/** Everyone of the party, then its allies: [{key, uid, c (a card entry) | npc, name}]. */
export function members(g) {
  const chars = Object.entries(g.cards || {}).filter(([, c]) => !c.away).map(([uid, c]) => ({ key: 'c:' + c.card.cid, uid, c, name: c.card.name || '?' }));
  const allies = Object.entries(g.npcs || {}).map(([key, npc]) => ({ key, npc, name: key.slice(2) }));
  return [...chars, ...allies];
}
const condsOf = (g, m) => { const l = [...(m.c ? m.c.card.conds || [] : [])]; for (const w of [...Object.keys(marksOn(g, m.key)), ...stanceWords(g, m.key)]) if (!l.some(x => String(x).toLowerCase() === w.toLowerCase())) l.push(cap(w)); return l; };
const ICONS = { prone: '🔻', poisoned: '🤢', grappled: '✊', stunned: '💫', raging: '🔥', dodging: '🌀', restrained: '⛓', frightened: '😱', charmed: '💗', blinded: '🕶', paralyzed: '🧊', unconscious: '💤' };
const downed = (g, m) => !!(g.enc && g.enc.down && g.enc.down[m.key]) || (m.c ? isGone(g, m.key) : false) || (hpOfMember(g, m)?.cur ?? 1) <= 0 || !!(g.dying || {})[m.key];
const hpOfMember = (g, m) => m.c ? m.c.card.hp : m.npc.hp;

/** A tap on a cell aims it (`aim`), a second one opens the card. */
export const row = { sel: '' };
/* a cell has room for a first name, unless two share it */
const shortName = (all, m) => { const first = n => n.split(' ')[0]; return all.filter(x => first(x.name) === first(m.name)).length > 1 || !m.c ? m.name : first(m.name); };
function cell({ g, me, $, m, short, one, up, names, weapon, onTap }) {
  const hp = hpOfMember(g, m), bar = hpBar(hp), conds = condsOf(g, m), down = downed(g, m), c = m.c;
  const who = !c ? 'ally' : m.uid === me && !c.bot && !c.seat ? 'you' : c.bot ? '🤖' : c.seat ? 'DM' : names(m.uid);
  const mineSeat = c && c.seat && !c.bot && (g.dm || '') === me;
  const label = mineSeat ? 'you' : who, st = conds.length ? (ICONS[conds[0].toLowerCase()] || conds[0].slice(0, 4)) + (conds.length > 1 ? '+' : '') : '';
  const icon = down ? '💀' : iconFor(c && c.card.cls) || (c ? '' : '🕊️');
  return $('button', { type: 'button', class: `mem${one ? ' one' : ''}${up ? ' up' : ''}${row.sel === m.key ? ' sel' : ''}${down ? ' down' : ''}${c ? '' : ' ally'}`, 'data-mem': m.key, 'aria-pressed': String(row.sel === m.key),
    'aria-label': `${m.name}${hp ? `, ${hp.cur} of ${hp.max} HP` : ''}${conds.length ? ', ' + conds.join(', ') : ''}${up ? ', up now' : ''}`, onclick: () => onTap(m.key) },
    $('span', { class: 'mnm' }, icon ? $('i', { 'aria-hidden': 'true' }, icon) : null, (one ? m.name : short) + (c ? deadTag(g, m.key) : '')),
    $('span', { class: 'mbar', 'data-tone': bar ? bar.tone : null }, $('i', { style: `width:${bar ? bar.pct : 0}%` })),
    $('span', { class: 'mst' }, $('span', {}, hp ? `${hp.cur}` : '', hp ? $('span', { class: 'mx' }, `/${hp.max}`) : null, one && c && c.card.ac != null ? ` · Armour ${c.card.ac}` : '', one && weapon ? ` · ${weapon}` : '', st ? ' ' + st : ''), $('span', { class: label === 'you' ? 'me' : 'pl' }, label)));
}
const weaponOf = m => { try { const h = host(); return (h.handsOf(m.key.slice(2)) || []).find(x => x.kind === 'weapon' && x.state === 'held')?.name || ''; } catch { return ''; } };
/** The row: up to four in one line, up to eight in two, then the eighth is "+n". `add` puts a cell for changing who is going (setup). */
export function partyRow({ g, me, $, names, onTap, add = false, addLabel = '' }) {
  const all = members(g), act = g.enc && g.enc.phase === 'combat' ? activeKey(g) : '';
  if (row.sel && !all.some(m => m.key === row.sel)) row.sel = '';
  const n = all.length + (add ? 1 : 0), room = add ? 7 : 8, shown = n > 8 ? all.slice(0, room - 1) : all.slice(0, room), rest = all.length - shown.length;
  const cells = shown.map(m => cell({ g, me, $, m, short: shortName(all, m), one: all.length === 1 && !add, up: m.key === act, names, weapon: all.length === 1 && m.c ? weaponOf(m) : '', onTap }));
  if (rest > 0) cells.push($('button', { type: 'button', class: 'mem more', 'data-mem': 'rest', 'aria-label': `${rest} more: the turn order`, onclick: () => openSheet('turns') }, `+${rest}`));
  if (add) cells.push($('button', { type: 'button', class: 'mem add', 'data-mem': 'add', 'aria-label': addLabel && all.length ? 'Edit the party' : all.length ? 'Change who is going' : 'Add characters', onclick: () => openSheet('party') }, all.length ? addLabel || '＋ Change' : '＋ Add characters'));
  return $('div', { class: `hparty n${Math.min(4, Math.max(1, cells.length))}${add && addLabel ? ' hedit' : ''}`, 'data-partyrow': '', role: 'group', 'aria-label': 'Party' }, ...cells);
}
/** Take over or give back (PD-452): the DM, for a character the DM's device holds. null when it does not apply. */
export function takeOverOf(g, isDM, key) {
  const c = isDM && key[0] === 'c' && Object.values(g.cards).find(x => !x.away && x.seat && 'c:' + x.card.cid === key);
  return !c || isGone(g, key) ? null : { label: c.bot ? 'Take over' : 'Give back', title: c.bot ? 'You play this character from their next step' : 'A bot plays this character again', on: !c.bot };
}
/** A member's card: HP, conditions, who plays, and what the DM may do to it. */
export function memberCard({ table: t, g, me, isDM, $, key, aim }) {
  const m = members(g).find(x => x.key === key); if (!m) return [$('p', { class: 'muted' }, 'Not at the table any more.')];
  const hp = hpOfMember(g, m), conds = condsOf(g, m), c = m.c, dy = (g.dying || {})[key], [hpb, hpe] = c ? hpControl({ table: t, g, me, isDM, pd: host(), $ }, key) : [];
  const to = takeOverOf(g, isDM, key), fight = g.enc && g.enc.phase === 'combat' && (g.enc.order || []).includes(key), down = !!(g.enc && g.enc.down && g.enc.down[key]), mine = !!c && m.uid === me;
  return [$('div', { class: 'card', 'data-member': key }, $('h2', {}, c ? sheetName($, key.slice(2), m.name + deadTag(g, key)) : m.name),
    $('p', { class: 'muted' }, c ? [c.card.species, c.card.cls, c.card.level].filter(Boolean).join(' ') : 'rescued ally'),
    hp ? $('div', { class: 'row' }, $('span', {}, `HP ${hp.cur}/${hp.max}`), c && c.card.ac != null ? $('span', {}, `AC ${c.card.ac}`) : null, c && c.card.pp != null ? $('span', {}, `PP ${c.card.pp}`) : null, hpb) : null, hpe,
    $('p', {}, conds.length ? conds.join(', ') : 'No conditions'),
    dy ? $('p', { class: 'muted' }, dy.st === 'dying' ? `Dying: ${dy.s} saves, ${dy.f} failures.` : dy.st === 'stable' ? 'Stable, unconscious.' : 'Dead.') : null,
    $('div', { class: 'row' },
      to ? $('button', { class: 'small', title: to.title, onclick: () => t.submit('g/autoplay', { cid: key.slice(2), on: to.on }) }, to.label) : null,
      c && mine && !isDM ? $('button', { class: 'small', onclick: () => t.submit('g/autoplay', { cid: key.slice(2), on: !c.bot }) }, c.bot ? 'Play it yourself' : 'Let a bot play it') : null,
      isDM && fight && !down && !dy ? condPick({ t, g, $ }, key) : null,
      isDM && fight && !down ? $('button', { class: 'small', onclick: () => t.submit('g/down', { key }) }, 'Down') : null,
      isDM && aim && aim.remove && g.pos[key] ? $('button', { class: 'small', 'aria-label': 'Remove token', onclick: () => aim.remove(key) }, 'Remove from the map') : null,
      stanceOf(g, key).prone ? $('span', { class: 'chip' }, 'prone') : null))];
}
