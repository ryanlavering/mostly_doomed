/* PD-460: the party row under the log (design section 3) and a member's card. A view over g.cards and g.npcs: only what the public state holds about the party and its allies, never monsters. */
import { gi } from '../art/icons.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { giveBack, standUp, homeFileRow } from './guestpane.js';   // MD-129
import { activeKey } from './encounter.js';
import { iconFor } from './classicon.js';
import { marksOn } from './conds.js';
import { stanceWords, stanceOf } from './stance.js';
import { deadTag, isGone } from './dead.js';
import { openSheetFor } from './sheetlink.js';
import { hpControl, hpOf, hpBar } from './hppane.js';
import { barOf } from '../map/motion.js';
import { cheered } from './cheer.js';
import { condPick } from './encpane.js';
import { host } from './host.js';
import { keepCharacter, mayKeep, wasKept } from './party.js';
import { openSheet } from './sheets.js';
import { uidOf, isMine } from './owners.js';
import { handEntry, putAway } from './hand.js';
import { heeds, orderWords } from './orders.js';
import { lookWords } from './feats.js';
import { takenOf } from './taken.js';
import { petWords, spiritWords } from './pets.js';
import { petRows } from './petpane.js';   // MD-298

const cap = s => s[0].toUpperCase() + s.slice(1);
/** Everyone of the party, then its allies: [{key, uid, c (a card entry) | npc, name}]. */
export function members(g) {
  const chars = Object.entries(g.cards || {}).filter(([, c]) => !c.away).map(([id, c]) => ({ key: 'c:' + c.card.cid, uid: uidOf(id, c), c, name: c.card.name || '?' }));
  const allies = Object.entries(g.npcs || {}).map(([key, npc]) => ({ key, npc, name: key.slice(2) }));
  return [...chars, ...allies];
}
/** MD-58 (owner, 2026-12-24): during a fight the tiles stand in turn order; after it they are back where they were. Who is not in the order (yet) comes last. */
export function inTurnOrder(g) { const all = members(g), o = g.enc && g.enc.phase === 'combat' ? g.enc.order : [], at = m => { const i = o.indexOf(m.key); return i < 0 ? o.length : i; }; return all.sort((a, b) => at(a) - at(b)); }
const condsOf = (g, m) => { const l = [...(m.c ? m.c.card.conds || [] : [])]; for (const w of [...Object.keys(marksOn(g, m.key)), ...stanceWords(g, m.key)]) if (!l.some(x => String(x).toLowerCase() === w.toLowerCase())) l.push(cap(w)); return l; };
const ICONS = { ...Object.fromEntries(['prone', 'poisoned', 'grappled', 'stunned', 'raging', 'dodging', 'restrained', 'frightened', 'charmed', 'blinded', 'paralyzed'].map(k => [k, k])), unconscious: 'asleep' };
const downed = (g, m) => !!(g.enc && g.enc.down && g.enc.down[m.key]) || (m.c ? isGone(g, m.key) : false) || (hpOfMember(g, m)?.cur ?? 1) <= 0 || !!(g.dying || {})[m.key];
const formOf = (g, m) => ((g.boons || {})[m.key] || {}).form;   // MD-52: in a beast's form the beast's numbers show
const hpOfMember = (g, m) => { const f = formOf(g, m); return f ? { cur: f.hp, max: f.max } : m.c ? m.c.card.hp : m.npc.hp; };

/** The death saves of somebody who is dying, as marks (owner, 2026-12-24): three rounds for the good ones, three crosses for the bad; `D` = the rules' down part, which says how many. null for anyone else. */
export function deathMarks($, dy, D) {
  if (!dy || dy.st !== 'dying') return null; const M = D.MARKS, line = (n, kind, of) => Array.from({ length: of }, (_, i) => $('i', { class: `${kind}${i < n ? ' on' : ''}` }));
  return $('span', { class: 'dsaves', role: 'img', 'data-dsaves': `${dy.s}/${dy.f}`, 'aria-label': `${D.saveName[0].toUpperCase()}${D.saveName.slice(1)}s: ${D.shortTally(dy)}` }, ...line(dy.s, 'ok', M.good), M.good ? $('i', { class: 'gap' }) : null, ...line(dy.f, 'bad', M.bad));
}
/** MD-292 (owner, 2027-01-01): the spell slots on a tile: a strip under the health, a group for each spell level, the spent ones dark. Empty for whoever has none, so the lines of all tiles stay level. */
const slotsOf = m => (m.c && m.c.card.slots) || [];
const slotStrip = ($, l) => $('span', { class: 'mslots', ...(l.length ? { title: 'Spell slots left. ' + l.map(([lv, n, of]) => `Level ${lv}: ${n} of ${of}`).join(', ') } : {}) }, ...l.map(([lv, n, of]) => $('span', { 'data-lv': lv, style: `flex:${of}` }, ...Array.from({ length: of }, (_, i) => $('i', i < n ? { class: 'on' } : {})))));
/** A tap on a cell aims it (`aim`), a second one opens the card. */
export const row = { sel: '' };
/* a cell has room for a first name, unless two share it */
const shortName = (all, m) => { const first = n => n.split(' ')[0]; return all.filter(x => first(x.name) === first(m.name)).length > 1 || !m.c ? m.name : first(m.name); };
function cell({ g, me, $, m, crew, magic, short, one, up, names, weapon, onTap }) {
  const hp = barOf(m.key, hpOfMember(g, m), 'row', !!g.enc), bar = hpBar(hp), conds = condsOf(g, m), down = downed(g, m), c = m.c, dy = (g.dying || {})[m.key], D = rulesetOfTable(g).down, marks = deathMarks($, dy, D), slots = slotsOf(m);
  const who = !c ? 'ally' : c === handEntry(g, me) && !c.bot && !c.seat ? 'you' : c.bot ? 'bot' : c.seat ? 'DM' : names(m.uid);
  const mineSeat = c && c.seat && !c.bot && (g.dm || '') === me;
  const lv = c ? c.card.level || 1 : 0;   // MD-99
  const label = mineSeat ? 'you' : who, ci = conds.length ? ICONS[conds[0].toLowerCase()] : '', st = formOf(g, m) ? [gi('beast')] : conds.length ? [gi(ci || 'magic'), conds.length > 1 ? '+' : ''] : [];
  const icon = dy && dy.st === 'dying' ? 'dying' : dy && dy.st === 'stable' ? 'asleep' : down ? 'skull' : iconFor(c && c.card.cls) || (c ? '' : 'ally');
  return $('button', { type: 'button', class: `mem${one ? ' one' : ''}${up ? ' up' : ''}${row.sel === m.key ? ' sel' : ''}${down ? ' down' : ''}${c ? cheered(c.card.cid) ? ' cheered' : '' : ' ally'}`, 'data-mem': m.key, 'aria-pressed': String(row.sel === m.key),
    'aria-label': `${m.name}${lv ? `, level ${lv}` : ''}${hp ? `, ${hp.cur} of ${hp.max} HP` : ''}${conds.length ? ', ' + conds.join(', ') : ''}${marks ? `, dying, ${D.saveName}s ${D.shortTally(dy)}` : dy && dy.st === 'stable' ? ', stable, unconscious' : ''}${slots.length ? `, ${slots.reduce((a, s) => a + s[1], 0)} of ${slots.reduce((a, s) => a + s[2], 0)} spell slots` : ''}${up ? ', up now' : ''}`, onclick: () => onTap(m.key) },
    $('span', { class: 'mnm' }, icon ? $('i', { 'aria-hidden': 'true' }, gi(icon)) : null, (one ? m.name : short) + (c ? deadTag(g, m.key) : '')),
    marks || $('span', { class: 'mbar', 'data-tone': bar ? bar.tone : null }, $('i', { style: `width:${bar ? bar.pct : 0}%` })),
    magic && !marks ? slotStrip($, slots) : null,
    $('span', { class: 'mst' }, $('span', {}, hp ? `${hp.cur}` : '', hp ? $('span', { class: `mx${hp.max > 99 ? ' big' : ''}` }, `/${hp.max}`) : null, one && c && c.card.ac != null ? ` · Armour ${formOf(g, m) ? formOf(g, m).ac : c.card.ac}` : '', one && weapon ? ` · ${weapon}` : '', st.length ? ' ' : '', ...st), lv ? $('span', { class: 'mlv' }, 'L' + lv) : null, crew && label === 'bot' ? null : $('span', { class: label === 'you' ? 'me' : 'pl' }, label === 'bot' ? gi('bot') : label)));
}
const weaponOf = m => { try { const h = host(); return (h.handsOf(m.key.slice(2)) || []).find(x => x.kind === 'weapon' && x.state === 'held')?.name || ''; } catch { return ''; } };
/** The row: up to four in one line, up to eight in two, then the eighth is "+n". `add` puts a cell for changing who is going (setup). */
export function partyRow({ g, me, $, names, onTap, add = false, addLabel = '' }) {
  const all = inTurnOrder(g), act = g.enc && g.enc.phase === 'combat' ? activeKey(g) : '';
  if (row.sel && !all.some(m => m.key === row.sel)) row.sel = '';
  const n = all.length + (add ? 1 : 0), room = add ? 7 : 8, shown = n > 8 ? all.slice(0, room - 1) : all.slice(0, room), rest = all.length - shown.length;
  const crew = all.every(m => !m.c || (m.c.bot && m.c !== handEntry(g, me)));   // all bots: the robot on every tile says nothing, and the level needs the room (MD-99)
  const magic = shown.some(m => slotsOf(m).length);
  const cells = shown.map(m => cell({ g, me, $, m, crew, magic, short: shortName(all, m), one: all.length === 1 && !add, up: m.key === act, names, weapon: all.length === 1 && m.c ? weaponOf(m) : '', onTap }));
  for (const { c } of takenOf(g)) cells.push($('div', { class: 'mem down taken', 'data-taken': c.card.cid, title: `${c.card.name} is held captive in a place still to come` }, $('span', { class: 'mnm' }, $('i', { 'aria-hidden': 'true' }, gi('restrained')), c.card.name.split(' ')[0]), $('span', { class: 'mst' }, $('span', {}, 'Taken'))));   // MD-240
  if (rest > 0) cells.push($('button', { type: 'button', class: 'mem more', 'data-mem': 'rest', 'aria-label': `${rest} more: the turn order`, onclick: () => openSheet('turns') }, `+${rest}`));
  if (add) cells.push($('button', { type: 'button', class: 'mem add', 'data-mem': 'add', 'aria-label': addLabel && all.length ? 'Edit the party' : all.length ? 'Change who is going' : 'Add characters', onclick: () => openSheet('party') }, all.length ? addLabel || '＋ Change' : '＋ Add characters'));
  return $('div', { class: `hparty${crew ? ' crew' : ''}${magic ? ' magic' : ''} n${Math.min(4, Math.max(1, cells.length))}${add && addLabel ? ' hedit' : ''}`, 'data-partyrow': '', role: 'group', 'aria-label': 'Party' }, ...cells);
}
/** Take over or give back (PD-452): the DM, for a character the DM's device holds. null when it does not apply. */
export function takeOverOf(g, isDM, key) {
  const c = isDM && key[0] === 'c' && Object.values(g.cards).find(x => !x.away && x.seat && 'c:' + x.card.cid === key);
  return !c || isGone(g, key) ? null : { label: c.bot ? 'Take over' : 'Give back', title: c.bot ? 'You play this character from their next step' : 'A bot plays this character again', on: !c.bot };
}
/** A member's card: the character's card (charcard.js), then what may be done. This device's own sheet (yours, or a seat the DM holds) shows from the bag; anyone else's from the public card. */
export function memberCard({ table: t, g, me, isDM, $, key, aim }) {
  const m = members(g).find(x => x.key === key); if (!m) return [$('p', { class: 'muted' }, 'Not at the table any more.')];
  const hp = hpOfMember(g, m), conds = condsOf(g, m), c = m.c, dy = (g.dying || {})[key], [hpb, hpe] = c ? hpControl({ table: t, g, me, isDM, pd: host(), $ }, key) : [];
  const to = takeOverOf(g, isDM, key), fight = g.enc && g.enc.phase === 'combat' && (g.enc.order || []).includes(key), down = !!(g.enc && g.enc.down && g.enc.down[key]), mine = !!c && isMine(g, me, c);
  const f = formOf(g, m), beast = f ? $('p', { 'data-form': '' }, $('b', {}, `${f.name} form`), `: ${f.hp}/${f.max} HP · Armour ${f.ac} · Speed ${f.speed} ft · ${f.atk.join(' · ')}.`, c.card.hp ? ` Own HP ${c.card.hp.cur}/${c.card.hp.max}.` : '') : null;
  if (hpb && hpb.tagName === 'BUTTON') hpb.textContent = 'Damage or heal';   // the card above shows the number
  return [$('div', { class: 'card', 'data-member': key }, beast, c ? sheetCard(t, g, m, { me, isDM, conds }) : [$('h2', {}, m.name), $('p', { class: 'muted' }, 'rescued ally'), hp ? $('p', {}, `HP ${hp.cur}/${hp.max}`) : null, $('p', {}, conds.length ? conds.join(', ') : 'No conditions')],
    dy ? $('p', { class: 'muted dsline' }, deathMarks($, dy, rulesetOfTable(g).down), dy.st === 'dying' ? (rulesetOfTable(g).down.MARKS.good ? `Dying: ${dy.s} of 3 good death saves, ${dy.f} of 3 bad.` : `Dying ${dy.f} of ${rulesetOfTable(g).down.MARKS.bad}.`) : dy.st === 'stable' ? 'Stable, unconscious.' : 'Dead.') : null,
    $('div', { class: 'row' },
      hpb && hpb.tagName === 'BUTTON' ? hpb : null,
      to ? $('button', { class: 'small', title: to.title, onclick: () => t.submit('g/autoplay', { cid: key.slice(2), on: to.on }) }, to.label) : null,
      c && c.guest && !c.away && isDM ? $('button', { class: 'small', 'data-giveback': '', onclick: () => giveBack(t, c.card.cid) }, 'Give back to the bots') : null,
      c && mine && c.guest ? $('button', { class: 'small', onclick: () => standUp(t) }, 'Give back to the bots') : c && mine && !isDM ? $('button', { class: 'small', onclick: () => t.submit('g/autoplay', { cid: key.slice(2), on: !c.bot }) }, c.bot ? 'Play them yourself' : 'Let a bot play them') : null,
      isDM && fight && !down && !dy ? condPick({ t, g, $ }, key) : null,
      isDM && fight && !down ? $('button', { class: 'small', onclick: () => t.submit('g/down', { key }) }, 'Down') : null,
      isDM && aim && aim.remove && g.pos[key] ? $('button', { class: 'small', 'aria-label': 'Remove token', onclick: () => aim.remove(key) }, 'Remove from the map') : null,
      stanceOf(g, key).prone && !c ? $('span', { class: 'chip' }, 'prone') : null), c && c.seat && isDM ? homeFileRow(t, g, key.slice(2), $) : null, petRows(t, g, key, { me, isDM, $ }), hpe)];
}
/** The sheet is read only where this device holds the character for this seat; another player's is known by its public card alone. */
function sheetCard(t, g, m, { me, isDM, conds, glance = null }) {
  const c = m.c, key = m.key, cid = c.card.cid, held = (c.seat ? isDM : isMine(g, me, c) && !putAway(g, me, key)) && !!(((host() || {}).bag || {}).characters || []).find(x => x.id === cid);
  const tags = [c.bot ? 'A bot plays' : isMine(g, me, c) && !c.seat ? 'You' : null].filter(Boolean), color = c.token && c.token.color;
  const opts = { conds, color, tags, act: held ? view => openSheetFor(cid, view) : undefined, open: held ? () => openSheetFor(cid) : undefined, actions: held ? [{ label: 'Open sheet', onclick: () => openSheetFor(cid) }] : [] };
  if (held) { if (mayKeep(host().bag.characters.find(x => x.id === cid))) opts.keep = () => keepCharacter(t, cid); else if (wasKept(cid)) tags.push('In your bag'); }   // MD-265
  if (glance) Object.assign(opts, { size: 'glance', actions: [], open: undefined, act: undefined, now: glance });
  const node = held ? host().memberCard(cid, opts) : host().publicMemberCard(c.card, opts);
  if (held && !glance) node.querySelector('.chc-acts button').dataset.sheet = cid;
  return node;
}
/** What somebody is about, in a few words: from what everybody at the table can see. */
export function aimOf(g, key) {
  const e = g.enc, dy = (g.dying || {})[key]; if (dy || !e || e.defeat || isGone(g, key)) return ''; const heard = ['go', 'foe', 'will'].some(k => heeds(g, key, k)) || (g.orders || {}).head || (g.orders || {}).place ? orderWords(g) : '', load = (g.carry || {})[key];
  if (load) return `Carries ${load.slice(2)}`.replace(load.slice(2), (Object.values(g.cards || {}).find(c => 'c:' + c.card.cid === load) || { card: { name: 'somebody' } }).card.name);
  if (e.phase === 'combat') { const i = (e.order || []).indexOf(key), n = i < 0 ? -1 : (i - e.turn + e.order.length) % e.order.length; return [n === 0 ? 'Takes a turn' : n === 1 ? 'Is up next' : 'Fights', heard && `order: ${heard}`].filter(Boolean).join(', '); }
  const f = (g.feats || []).find(x => x.ask && x.ask.key === key); if (f) return lookWords(f); if (heard) return `Order: ${heard}`; return (e.queue || []).some(q => q.key === key) ? 'On the way somewhere' : e.phase === 'free' ? 'Looks around' : '';
}
/** MD-255 (owner, 2026-12-31): a tapped member beside the map, where there is room for it: the card at a glance. null for an ally without a sheet. */
export function glanceCard({ t, g, me, isDM, key }) {
  const m = members(g).find(x => x.key === key); return m && m.c ? sheetCard(t, g, m, { me, isDM, conds: condsOf(g, m).filter(x => !/^concentrating/i.test(x)), glance: [['Now', aimOf(g, key)], ...(petWords(g, key) ? [['Animal', petWords(g, key)]] : []), ...(spiritWords(g, key) ? [['Familiar', spiritWords(g, key)]] : [])] }) : null;
}
export const DSAVE_CSS = `
#tabledrawer .dsaves{display:flex;align-items:center;gap:2px;height:9px}#tabledrawer .dsaves i{flex:none;width:8px;height:8px;box-sizing:border-box;border:1px solid #9aa3ad;border-radius:50%}#tabledrawer .dsaves .gap{width:3px;border:0}
#tabledrawer .dsaves .bad{border-radius:1px}#tabledrawer .dsaves .ok.on{background:#58c26a;border-color:#58c26a}#tabledrawer .dsaves .bad.on{border-color:#ff6b5e;background:linear-gradient(45deg,transparent 38%,#fff 38% 62%,transparent 62%),linear-gradient(-45deg,transparent 38%,#fff 38% 62%,transparent 62%),#d23b2e}
#tabledrawer .dsline .dsaves{display:inline-flex;height:16px;margin-right:8px;vertical-align:middle}#tabledrawer .dsline .dsaves i{width:14px;height:14px}#tabledrawer .dsline .dsaves .gap{width:5px}`;
