/* PD-460: the home screen of a running table (docs/design/table-panel-mobile.md, sections 1, 3, 4 and 9): the top line, the map, the log and actions in one fixed height, the party, and the sheets over them.
   One tree that stays for as long as the table is shown: a redraw replaces what is in its parts, never the parts, so the map's canvas lives through it. Holds no game logic. */
import { gi, giLabel } from '../art/icons.js';
import { refitMap } from '../map/mappane.js';
import { doorSide } from './door.js';   // MD-129
import { tradeSheet } from './tradepane.js';
import { callSheet } from './callpane.js';
import { petSheet } from './petpane.js';   // MD-298
import { petsOf } from './pets.js';
import { partyOver, overWords } from './over.js';
import { offerOf } from './undo.js';
import { canFill, filled, toggleFull } from './fullscreen.js';   // MD-259
import { exploreOn, levelRows } from './wrap.js';
import { nowParts, nameOf } from './nowpane.js';
import { logBox } from './logview.js';
import { storySheet, STORYLINE_CSS } from './storyline.js';   // MD-263
import { moveOn } from './onward.js';   // MD-199
import { sheet, sheetId, sheetDepth, openSheet, pushSheet, backSheet, homeSheets, setSheetRedraw, foldSheet, sheetFolded } from './sheets.js';
import { foldBar, swipe, awayForm, FOLD_CSS } from './fold.js';
import { partyRow, memberCard, glanceCard, takeOverOf, members, row } from './partyrow.js';
import { showToken, enterEdit, mapHeld, followFight } from '../map/mappane.js';
import { viewChip } from '../map/layers.js';
import { orderChip, mayOrder } from './orderspane.js';
import { seeThrough } from './seethrough.js';
import { tallyChip, scoreSheet, SCORE_CSS } from './scorepane.js';
import { playerViewOn } from '../map/layers.js';
import { tickSound } from './sound.js';
import { deviceBox, DEVICE_CSS } from './devicebox.js';   // MD-157
import { cheer, CHEER_CSS } from './cheer.js';
import { bugSheet, BUG_CSS } from './bugreport.js';   // MD-200
import { saveSheet, SAVE_CSS } from './savepane.js';   // MD-281
import { fillParty, PARTY_SIZE, joinedSheet, anyJoined } from './party.js';
import { activeKey, isLost } from './encounter.js';
import { plays } from './now.js';
import { takeButton, foldable, foldBox } from './watch.js';
import { aimButtons, bookOf, foeCard } from './aim.js';
import { host } from './host.js';
import { sortQuestions, questionBox, QUESTION_CSS } from './questions.js';
import { TIE_CSS } from './tiebreak.js';
import { pending, counting } from './allow.js';
import { whySheet } from './allowpane.js';
import { chainSheet, CHAIN_CSS } from './chainpane.js';   // MD-35
import { manual, playsItself } from './decide.js';
import { talesSheet } from './storypane.js';   // MD-33
import { questSheet } from './quests.js';   // MD-244
import { folkSheet } from './cast.js';   // MD-252
import { folkOf } from './folklist.js';
import { openQuests } from './questlist.js';
import { worldSheet, hasWorld, WORLD_CSS } from './worldpane.js';   // MD-30
import { handEntry } from './hand.js';
import { joinChip, leaveRow } from './guestpane.js';   // MD-129
import { takeTile, several } from './phone.js';
import { playerWaits } from './tostart.js';   // MD-23
import { startState, startCard, bringBack, TOSTART_CSS } from './tostartpane.js';
import { diceBox, DICE_CSS } from './ownroll.js';
import { isSolo } from './party.js';

/** The limits of section 8, held by tests/table-home.spec.mjs. */
export const MAX_BUTTONS = 4, MAX_MENU = 8;
/* the menu (MD-157): what belongs together shares an entry, so nothing hangs loose under the eight; at its foot only the ways out */
const MENU = [['party', 'Party', 'party'], ['story', 'Story', 'journal'], ['maptools', 'Map and time', 'brush', 'map'], ['ask', 'Ask or offer', 'talk'], ['people', 'People', 'person'], ['settings', 'Settings', 'gear'], ['help', 'Help', 'help'], ['bug', 'Report a bug', 'bug']];
const MAPTOOLS = [['edit', 'Edit the map', 'brush', 'dm'], ['shown', 'What is shown', 'eye', 'dmmap'], ['snaps', 'Go back in time', 'back', 'dmmap'], ['newscene', 'New scene', 'map', 'flow']];   // MD-199: a new scene starts somewhere else: a tool, no step of the story
const TITLE = { bug: 'Report a bug', save: 'Save game', story: 'Story', help: 'Help', score: 'Score sheet', tales: 'Stories to come', quests: 'Quests', world: 'World map', maptools: 'Map and time', q: 'Waiting for you', why: 'Why?', menu: 'Menu', dice: 'Dice', party: 'Party', log: 'The story so far', shown: 'What is shown', snaps: 'Go back in time', ask: 'Ask or offer', people: 'People', settings: 'Settings', turns: 'Turn order', wrap: 'After the fight', joined: 'Who joined for this game', more: 'More', member: 'Character', foe: 'Foe', roll: 'Roll the scene', chain: 'What follows', trade: 'Trade', familiar: 'Call a familiar', pets: 'Pets' };
/* the names the folded sections had before PD-460: tests and habits still find a section by them */
const OLD = { party: 'party', settings: 'tools', shown: 'shown', snaps: 'snaps', log: 'rolls', people: 'device' };
const TALL = new Set(['tales', 'quests', 'folk', 'score', 'world', 'log', 'turns', 'party', 'joined', 'roll', 'more', 'wrap', 'chain', 'trade', 'familiar', 'pets']);

let ui = null, ctx = null;
const put = (slot, ...nodes) => { const l = nodes.flat().filter(Boolean); if (l.length !== slot.childNodes.length || l.some((n, i) => slot.childNodes[i] !== n)) slot.replaceChildren(...l); };
/** MD-179 (owner, 2026-12-29: the map jumped down a tile and slid back at every change of turn): the same, and the slot keeps the height of what is in it, for the next time. Safari lays a page out in two goes, and in the first a new party row has no height yet: for that moment the map had the row's 62 px too, and one scrolled to its end was moved by them. */
const putHeld = (slot, ...nodes) => { put(slot, ...nodes); const n = slot.firstElementChild, h = n ? n.getBoundingClientRect().height + 'px' : ''; if (slot.style.minHeight !== h) slot.style.minHeight = h; };

function build($) {
  const el = (tag, attrs, ...k) => $(tag, attrs, ...k);
  const top = el('header', { class: 'htop', 'data-top': '' }), mapin = el('div', { class: 'hmapin' }), over = el('div', { class: 'hover' }), map = el('div', { class: 'hmap' }, mapin, over);
  const log = el('div', { class: 'hlog' }), scroll = el('div', { class: 'ascroll' }), btns = el('div', { class: 'abtns nowbtns' }), act = el('div', { class: 'hact', 'data-now': '', role: 'region', 'aria-label': 'Now' }, scroll, btns);
  const mid = el('div', { class: 'hmid' }, log, act), party = el('div', { class: 'hrowslot' }), deck = el('div', { class: 'hdeck' }, mid, party);
  const veil = el('button', { type: 'button', class: 'hveil', 'aria-label': 'Look at the map', tabindex: '-1', onclick: foldSheet });
  const back = el('button', { type: 'button', class: 'sback', 'aria-label': 'One step back', onclick: backSheet }, '‹'), h = el('h2', {}), x = el('button', { type: 'button', class: 'sx', onclick: () => {
    const full = ctx && ctx.head;   // the game page's full screens: their button goes back a step
    if (full && full.stay) return full.leave();
    if (full && sheetDepth() > 1) return backSheet();
    homeSheets(); if (full && full.leave) full.leave(); } }, '✕');
  const head = el('div', { class: 'shead' }, back, h, x), waits = el('div', { class: 'swaits' }), body = el('div', { class: 'sbody' }), box = el('div', { class: 'hsheet', role: 'dialog' }, head, waits, body);
  foldBox(log, () => redraw());
  /* PD-467: the bar a folded sheet (or the character form left behind the table) is, and the same for a tall question in the actions area */
  const bar = foldBar($, 'data-folded'), actBar = foldBar($, 'data-folded-q'), actVeil = el('div', { class: 'hactveil', title: 'Look at the map' });
  actVeil.hidden = true; const world = el('button', { type: 'button', class: 'hworld', 'data-worldbtn': '', 'aria-label': 'World map', title: 'World map', onclick: () => openSheet('world') }, gi('compass', 24)), book = el('button', { type: 'button', class: 'hbook', 'data-bookbtn': '', 'aria-label': 'The story so far', title: 'The story so far', onclick: () => openSheet('log') }, gi('book', 24)), eye = viewChip($), flag = orderChip($), follow = el('button', { type: 'button', class: 'hfollow', 'data-follow': '', title: 'You moved the map: it stays there. Tap, and it follows the fight again', onclick: () => { followFight(); redraw(); } }, ...giLabel('fighter', 'Follow')), chips = el('div', { class: 'hchips' }, eye, flag); const count = el('div', { class: 'hcount' }); follow.hidden = true; map.append(count, actVeil, follow); mid.append(actBar);
  const home = el('div', { class: 'home', 'data-home': '' }, top, el('div', { class: 'hbody' }, map, deck), bar, veil, box);
  swipe(head, 1, foldSheet);   // PD-467: a swipe down on the sheet's head folds it
  actVeil.addEventListener('click', () => foldAct(true)); actBar.addEventListener('click', () => foldAct(false)); swipe(actBar, -1, () => foldAct(false));
  swipe(act, 1, () => foldAct(true), e => e.target.closest('.qtext') && !actVeil.hidden);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => actSync()).observe(act);
  chips.addEventListener('change', e => e.target.blur());   // a phone keeps the focus on a list after a choice: the button would stay solid
  seeThrough([eye, flag, world, book, follow], () => ctx && { map, g: ctx.t.view().game });   // MD-137
  const made = { count, bar, actBar, actVeil, home, top, map, world, eye, flag, follow, chips, mapin, over, mid, log, book, act, scroll, btns, party, veil, box, back, h, x, waits, body, secs: new Map() }; keepSpots(made); return made;
}
/* MD-157: where each open sheet was scrolled to. A sheet that got shorter in a redraw is moved up by the browser: that is not where the person put it, so it is not remembered. */
const placeOf = cur => cur ? cur.id + '|' + (typeof cur.arg === 'string' ? cur.arg : '') : '';
function keepSpots(ui) {
  const b = ui.body; Object.assign(ui, { spots: new Map(), touch: 0, moved: 0, tall: 0, last: '', pushed: -1 });
  b.addEventListener('touchstart', () => { ui.touch = Date.now(); }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) b.addEventListener(e, ev => { if (!ev.touches.length) ui.touch = 0; }, { passive: true });
  b.addEventListener('scroll', () => noteSpot(ui), { passive: true });
}
/** Where the person has it now. The browser reports a scroll a moment late, so every redraw asks before it draws. */
function noteSpot(ui) {
  const b = ui.body, y = b.scrollTop; if (!ui.last || ui.box.hidden || y === ui.pushed) return;
  if (b.scrollHeight < ui.tall && y >= b.scrollHeight - b.clientHeight - 1) { ui.pushed = y; return; }   // the browser's doing, and still so when the sheet is long again before the next redraw
  ui.pushed = -1; if (Math.abs((ui.spots.get(ui.last) || 0) - y) < 1) return;   // our own
  ui.spots.set(ui.last, y); if (Date.now() - ui.moved > 400) ui.since = Date.now(); ui.moved = Date.now();
}
/** A finger is down on the sheet, or it still glides: at most four seconds. */
const busy = ui => { const now = Date.now(); return (ui.touch && now - ui.touch < 4000) || (now - ui.moved < 150 && now - ui.since < 4000); };
/* the library's roster card (who is here, invite, leave, close) is the People sheet's */
function takeRoster(card) {
  const d = card.querySelector('details'), s = ui.secs.get('people'); if (d) d.open = true;
  if (ui.roster) ui.roster.remove(); ui.roster = card; if (s) s.prepend(card);
}
const redraw = () => { if (ctx) ctx.t.emit('state'); };
/* PD-467: a question that needs more than the actions' own room lies over the map's foot: a tap on the map folds it, its bar brings it back. A new question unfolds. */
function foldAct(on) { if (!ui) return; ui.down = on ? ui.askKey : ''; actSync(); }
function actSync() {
  if (!ui) return;
  if (ui.down && ui.down !== ui.askKey) ui.down = '';
  const down = !!ui.down;
  ui.act.classList.toggle('down', down); ui.mid.classList.toggle('qdown', down); ui.actBar.hidden = !down;
  ui.actVeil.hidden = down || !ui.askKey || !(ui.act.getBoundingClientRect().top < ui.map.getBoundingClientRect().bottom - 2 && ui.act.getBoundingClientRect().right <= ui.map.getBoundingClientRect().right + 1);
}
setSheetRedraw(redraw);
if (typeof document !== 'undefined') {
  document.addEventListener('pd-map-tap', () => { if (row.sel) { row.sel = ''; setTimeout(redraw, 0); } });   // a tap on the map takes the aim back from a party cell
  window.addEventListener('keydown', e => { if (e.key !== 'Escape' || !sheet() || !ui || !ui.home.offsetParent || document.querySelector('.modal-back:not(.down)')) return; e.preventDefault(); e.stopImmediatePropagation(); backSheet(); }, true);
}

/* MD-129: the door's code stands between the map and the deck on a wide screen, while the door is open */
function placeDoor(t) {
  const side = doorSide(t), old = ui.map.parentNode.querySelector(':scope > [data-doorside]');
  if (!side) { if (!old) return; old.remove(); } else if (ui.map.nextSibling !== side) ui.map.after(side); else return;
  refitMap(); setTimeout(() => t.emit('state'), 0);   // the map has another width now
}
/** Is there a column beside the map (the container rule below)? */
const roomy = () => !!ui && ui.home.clientWidth >= 760;
/** Draw the table's present moment. `parts`: {board (the mappane's parts), tools, shown, B (tablepane's cards by band), nowOpts}. */
export function drawHome({ t, g, view, me, isDM, $, B, board, tools, zoom, shown, nowOpts }) {
  if (!ui) { ui = build($); ui.home.takeRoster = takeRoster; } ctx = { t, head: ctx && ctx.head };
  const m = board || null, aim = (m && m.aim) || null, now = nowParts({ table: t, g, me, isDM, $, opts: { ...nowOpts, aim } }), stage = now.stage;
  const names = u => (view.members.find(x => x.uid === u) || {}).name || 'away';
  const who = g.enc && g.enc.phase === 'combat' && !g.enc.defeat ? activeKey(g) : '';
  placeDoor(t);
  /* PD-463: everything that asks this person something, one at a time; the one a countdown runs for is in view */
  const cd = isDM && counting(pending(g, me), g), asked = sortQuestions(B.over ? B.needs : [...now.asks, ...now.readies, ...B.needs, ...now.hands, ...B.later], cd ? (cd.res ? 'res:' : 'allow:') + cd.id : manual(t) ? 'chain' : '');   // MD-35: in Manual the line that is due comes first
  const cur = sheet(), away = cur && cur.id === 'q' ? cur.arg : '', queue = asked.queue.filter(q => q.key !== away), top1 = queue[0] || null;
  const stops = asked.queue.filter(q => q.stop), waiting = !g.halt && stops.length > 0;
  /* top line: whose turn, pause or a raised hand, the menu */
  const dark = !!who && isLost(g.enc, who) && plays(g, who, me, { isDM, ...nowOpts }) !== 'me';   // MD-146: a foe nobody sees is not announced
  const title = g.halt ? 'Paused' : B.over ? overWords(g, partyOver(g)).title : isDM && waiting ? 'Needs you' : who && !dark ? (now.mine ? 'Your turn' : `${nameOf(g, who)}'s turn`) : now.chip;
  const sub = title === now.chip ? (m && m.name) || (g.enc ? '' : g.own ? 'No scene yet' : 'The players wait') : now.chip;
  const hand = several(g, me, isDM) ? handEntry(g, me) : null, whose = hand ? `${hand.card.name}'s view. ` : '';   // MD-19: whose view it is, all the time
  put(ui.top, $('button', { type: 'button', class: 'hturn', 'aria-label': `${whose}${title}. ${sub}. Open ${g.enc ? 'the turn order' : 'the details'}`, onclick: () => openSheet(g.enc || g.map ? 'turns' : 'party') },
    $('b', {}, title), $('span', {}, hand ? $('em', { class: 'hwho', 'data-whose': hand.card.cid }, `${hand.card.name}'s view`) : null, hand ? ' · ' : null, $('span', { class: 'modebadge', title: g.enc ? 'An encounter is running: changes are live' : 'Designing the scene: players are not in a fight yet' }, now.mode), ' · ', $('span', { class: 'badge' }, sub))),
    takeButton({ t, g, me, isDM, $ }), joinChip({ t, view, $ }), now.corner, $('button', { type: 'button', class: 'hico', 'data-menubtn': '', 'aria-label': 'Menu', 'aria-expanded': String(sheetId() === 'menu' && !sheetFolded()), onclick: () => (sheetId() === 'menu' && !sheetFolded() ? homeSheets() : openSheet('menu')) }, '☰', asked.later.length ? $('i', { class: 'qbadge', 'aria-label': `${asked.later.length} waiting` }, String(asked.later.length)) : null));
  /* the map */
  /* MD-23: what a game with friends needs before its first scene: in place of the empty map, or one line over the buttons once a map is up */
  const first = startState({ t, g, view, isDM, solo: isSolo(t, view), canRoll: isDM && B.roll.length > 0 }), firstCard = startCard({ t, s: first, $, folds: !!g.map, acts: { invite: nowOpts.invite, roll: () => openSheet('roll') } }), waits = playerWaits({ g, me, isDM });
  const empty = !m || !m.scroller ? (firstCard && !g.map ? $('div', { class: 'hempty' }, firstCard) : waits ? $('div', { class: 'hempty' }, $('p', { class: 'pwait', 'data-pwait': waits.id }, waits.text))
    : $('p', { class: 'muted hempty' }, ...(m && m.empty ? m.empty : [isDM ? 'No map yet. Roll a scene, or build your own.' : g.own ? 'No map yet.' : 'The DM has not shared a map yet.']))) : null;
  put(ui.mapin, m && m.scroller ? m.scroller : empty);
  if (m && m.scroller) ui.map.setAttribute('data-board', ''); else ui.map.removeAttribute('data-board');
  put(ui.over, m && m.off);
  const o = !!g.map && mayOrder(g, isDM, me); if (!g.map || (!isDM && !o)) ui.chips.remove(); else { ui.eye.hidden = !isDM; if (isDM) ui.eye.show(t, g); ui.flag.hidden = !o; if (o) ui.flag.show(t, g); if (!ui.chips.isConnected) ui.map.insertBefore(ui.chips, ui.actVeil); }   // MD-56, MD-59
  put(ui.count, tallyChip(g, $, () => openSheet('score'), isDM && isSolo(t, view))); tickSound(t, g, { cheer: cheer(t, g, ui.map, $), lost: (partyOver(g) || {}).kind === 'dead', all: isDM && !playerViewOn(t) });   // MD-95, MD-99, MD-92
  ui.follow.hidden = !g.map || !mapHeld();   // MD-159
  if (!g.map) ui.book.remove(); else if (!ui.book.isConnected) ui.map.insertBefore(ui.book, ui.actVeil);   // MD-263
  if (!hasWorld(g) || !g.map) ui.world.remove(); else if (!ui.world.isConnected) ui.map.insertBefore(ui.world, ui.actVeil);
  /* log */
  put(ui.log, logBox({ t, g, $ }));
  /* actions */
  const sel = row.sel && members(g).find(x => x.key === row.sel), selHp = sel && (sel.c ? sel.c.card.hp : sel.npc.hp);
  const text = $('span', { class: 'nowtext' }, sel ? `${sel.name}${selHp ? `: ${selHp.cur}/${selHp.max} HP` : ''}` : now.text);
  /* PD-463: a place picked on the map or a tapped party member comes first (a countdown does not wait); a card that only waits for somebody else leaves the buttons */
  const aimed = sel ? null : aimButtons({ t, g, me, isDM, $, aim, mine: now.mine || now.monMine });
  const ask = top1 && (top1.rank === 0 || (!(aimed || sel) && (top1.stop || !offerOf(t)))) ? top1 : null;   // PD-464: nor does what can wait cover the line that has Undo
  /* PD-462: what the map says about the tapped thing is the hint, in place of the usual line */
  const past = !!(m && m.echo && now.again);   // MD-127: one more blow to make: the line says what it does, the last one is in the log
  const told = !past && !sel && m && m.status && m.said && m.status.childNodes.length && !ask && !now.foeAim ? m.status : null;
  if (!told && m && m.status) m.status.classList.add('aside');
  const b = (label, onclick, attrs = {}) => $('button', Object.assign({ type: 'button', onclick }, attrs), label);
  let buttons = now.buttons;
  const setup = stage === 'party' || stage === 'scene', canRoll = isDM && B.roll.length > 0;
  if (setup && isDM) {
    const n = Object.values(g.cards).filter(c => !c.away).length;
    if (stage === 'party') buttons = [
      B.solo && n < PARTY_SIZE ? b(`Fill to ${PARTY_SIZE}`, ev => { ev.target.disabled = true; fillParty(t).catch(e => console.warn('fill party', e)); }, { class: n ? '' : 'primary' }) : !n ? b('Add characters', () => openSheet('party'), { class: 'primary' }) : null,
      canRoll ? b('Roll the scene', () => openSheet('roll'), { class: n ? 'primary' : '' }) : null,
      b('Build a map', () => enterEdit(t))].filter(Boolean);
    else buttons = [...buttons, canRoll ? b('Roll the scene', () => openSheet('roll')) : null, b('Set up…', () => openSheet('turns'))].filter(Boolean);
  } else if (stage === 'party' && !handEntry(g, me)) buttons = [b('Pick a character', () => openSheet('party'), { class: 'primary' })];
  const wrapping = B.wrapOn && !g.halt && (stage === 'after' || stage === 'explore') && (!playsItself(t) || levelRows(g, me, isDM).length > 0);   // PD-465; in Full auto the rest happens by itself (MD-256)
  if (wrapping) buttons = [b('Keep exploring', () => exploreOn(t, g, isDM), { class: 'primary' }), b('After the fight', () => openSheet('wrap'), { title: 'XP, new levels, a rest' }), ...buttons].slice(0, MAX_BUTTONS);
  else if (B.next && canRoll && !setup) buttons = [g.enc && g.enc.defeat ? b('Next adventure', () => openSheet('roll')) : b('Next place', () => { moveOn(t, g); }, { class: 'primary' }), ...buttons].slice(0, MAX_BUTTONS);
  if (firstCard && !g.map && firstCard.classList.contains('tostart')) for (const x of buttons) x.classList.remove('primary');   // MD-23: the card's row has the one gold button
  const foe = !sel && aim && !aim.thing && (aim.peek || aim.sel), book = foe && foe[0] === 'm' ? bookOf(g, isDM, foe) : null;   // MD-123: beside the words, so it takes no place from the four buttons
  const read = book ? $('button', { type: 'button', class: 'aread', title: 'What the Book says about it', 'aria-label': `Read about ${foe.slice(2)}`, onclick: book }, ...giLabel('book', 'Read')) : null;
  let hint = $('div', { class: 'ahint' }, $('div', { class: 'ht' }, told || text, now.left ? $('small', {}, now.left) : null), read);
  const glance = sel && !ask && roomy() && ui.home.clientHeight > 500 ? glanceCard({ t, g, me, isDM, key: sel.key }) : null; if (glance) hint = $('div', { class: 'hglance', 'data-glance': sel.key }, glance);   // MD-255
  if (aimed) buttons = aimed.filter(Boolean);
  if (sel) {
    const to = takeOverOf(g, isDM, sel.key);
    buttons = [to ? b(to.label, () => t.submit('g/autoplay', { cid: sel.key.slice(2), on: to.on }), { title: to.title }) : null,
      b(`${sel.name.split(' ')[0]}'s card`, () => openSheet('member', sel.key), { class: 'primary' }), b('Close', () => { row.sel = ''; redraw(); }, { 'aria-label': `Stop looking at ${sel.name}` })].filter(Boolean);
  }
  buttons = buttons.slice(0, MAX_BUTTONS);
  const status = m && m.status, form = m && m.form, said = status && (m.said || !!status.querySelector('button'));
  if (ask) buttons = ask.status ? buttons.slice(0, Math.max(0, MAX_BUTTONS - ask.node.querySelectorAll('button').length)) : [];   // the question's answers stand where the buttons were
  const offered = !!offerOf(t), said2 = x => offered && x && (g.elog || []).includes(x.textContent.trim()), notes = B.over ? [] : now.notes.filter(x => !said2(x));   // PD-464: what the log line with Undo says is not said twice
  const content = [ask ? questionBox($, ask, queue.length - 1, redraw) : hint, ...notes, ...(B.over ? [] : [...asked.notes, ...now.extras]), B.over || told || past || said2(status) ? null : status, form, g.map && !B.over ? firstCard : null];
  put(ui.scroll, content); put(ui.btns, buttons);
  const show = !!(buttons.length || ask || asked.notes.length || now.notes.length || said || form || setup || stage === 'explore' || g.halt || (g.map && firstCard));
  ui.act.dataset.stage = stage; ui.act.className = 'hact' + (show ? '' : ' off') + (now.mine ? ' mine' : '') + (ask ? ' need' : '') + (ask && !ask.stop && !ask.status ? ' low' : ''); ui.mid.classList.toggle('acting', show);
  if (ask && ui.asking !== ask.key) { ui.asking = ask.key; ui.scroll.scrollTop = 0; }
  ui.mid.classList.toggle('folded', foldable({ now }));
  ui.askKey = ask && !form ? ask.key : ''; ui.actBar.label(ask ? ask.text : ''); actSync();
  /* party */
  putHeld(ui.party, partyRow({ g, me, $, names, add: nowOpts.flow ? !(g.enc && g.enc.phase !== 'free' && !g.enc.defeat) : setup && isDM, addLabel: nowOpts.flow ? 'Edit' : '', onTap: key => { if (takeTile(t, g, me, isDM, key)) return; if (row.sel === key) return openSheet('member', key); row.sel = key; showToken(t, key); redraw(); } }));
  drawSheets({ t, g, view, me, isDM, $, B, now, m, tools, zoom, shown, asked, waiting: waiting && stops[0], nowOpts, first });
  return ui.home;
}

function drawSheets({ t, g, view, me, isDM, $, B, now, m, tools, zoom, shown, asked, waiting, nowOpts, first }) {
  const cur = sheet(), id = cur ? cur.id : '';
  const area = m && m.area;
  const q = id === 'q' ? [...asked.queue, ...asked.later].find(x => x.key === cur.arg) : null;
  if (id === 'q' && !q) setTimeout(() => { if (sheet() && sheet().id === 'q' && sheet().arg === cur.arg) backSheet(); }, 0);   // answered: the sheet goes
  if (id === 'wrap' && !B.wrapOn) setTimeout(() => { if (sheet() && sheet().id === 'wrap') homeSheets(); }, 0);   // the fight is wrapped up
  const allowed = ([, , , w]) => !w || (w === 'map' && !!g.map) || (isDM && (w === 'dm' || w === 'map' || (w === 'flow' ? !!nowOpts.flow : g.map)));
  const go = { edit: () => { homeSheets(); enterEdit(t); }, party: () => nowOpts.flow ? nowOpts.flow.editParty() : pushSheet('party'), newscene: () => nowOpts.flow.newScene(), newgame: () => { homeSheets(); nowOpts.newGame(); } };
  const entry = ([key, label, icon]) => $('button', { type: 'button', class: 'mi', 'data-go': key, onclick: go[key] || (() => pushSheet(key)) }, $('span', { class: 'ic', 'aria-hidden': 'true' }, gi(icon, 20)), key === 'maptools' && !isDM ? 'Map' : label);   // MD-215: a player's has the zoom and no clock
  const menu = () => [...asked.later.map(x => $('button', { type: 'button', class: 'qwaiting', 'data-later': x.key, onclick: () => pushSheet('q', x.key) }, $('small', {}, 'Waiting for you'), x.text)), $('div', { class: 'menulist' }, ...MENU.filter(allowed).slice(0, MAX_MENU).map(entry)),
    $('div', { class: 'mfoot' }, ...(petsOf(g).length ? [$('button', { type: 'button', class: 'mout', 'data-go': 'pets', onclick: () => pushSheet('pets') }, `Pets (${petsOf(g).length})`)] : []), ...(isDM && nowOpts.flow && Object.keys(g.cards || {}).length ? [$('button', { type: 'button', class: 'mout', 'data-go': 'save', onclick: () => pushSheet('save') }, ...giLabel('journal', 'Save game'))] : []), ...(canFill() ? [$('button', { type: 'button', class: 'mout', 'data-full': '', 'aria-pressed': String(filled()), onclick: () => toggleFull().then(ok => { if (ok) homeSheets(); }) }, filled() ? 'Leave full screen' : 'Full screen')] : []), ...(isDM && nowOpts.flow ? [$('button', { type: 'button', class: 'mout', 'data-go': 'newgame', onclick: go.newgame }, ...giLabel('dice', 'New game'))] : []),
      ...(nowOpts.leave ? [$('button', { type: 'button', class: 'mout', title: 'The table goes on; the Table button brings you back', onclick: () => nowOpts.leave() }, ...giLabel('dice', 'Back to the dice'))] : []),
      ...leaveRow({ t, view, $ }),   // MD-129: a guest's way out
      ...(nowOpts.start ? [$('button', { type: 'button', class: 'mout', 'data-tostart': '', title: 'The table is kept: Continue brings you back', onclick: () => { homeSheets(); nowOpts.start(); } }, '‹ Start screen')] : []))];   // PD-476, play.html
  const mi = (attr, icon, label, run) => $('button', { type: 'button', class: 'mi', ...attr, onclick: run }, $('span', { class: 'ic', 'aria-hidden': 'true' }, gi(icon, 20)), label);
  const story = () => [mi({ 'data-go': 'log' }, 'scroll', 'The story so far', () => pushSheet('log')),
    hasWorld(g) ? mi({ 'data-toworld': '' }, 'compass', 'World map', () => pushSheet('world')) : null,   // MD-30
    mi({ 'data-toquests': '' }, 'flag', `Quests${openQuests(g).length ? ` (${openQuests(g).length})` : ''}`, () => pushSheet('quests')),   // MD-244
    folkOf(g).length ? mi({ 'data-tofolk': '' }, 'ally', `People you know (${folkOf(g).length})`, () => pushSheet('folk')) : null,   // MD-252
    isDM ? mi({ 'data-totales': '' }, 'journal', 'Stories to come', () => pushSheet('tales')) : null,
    isDM && g.enc ? mi({ 'data-tochain': '' }, 'list', 'What follows', () => pushSheet('chain')) : null].filter(Boolean);   // MD-35
  const help = () => [first && first.away ? mi({ 'data-toneeds': '' }, 'flag', 'What you need to start', () => { homeSheets(); bringBack(t); }) : null,   // MD-23: put away, and back
    bookOf(g, isDM) ? mi({ 'data-tobook': '' }, 'book', 'The Book', bookOf(g, isDM)) : null,   // MD-123
    (host() || {}).openGuide ? mi({ 'data-toguide': '' }, 'help', 'How to play', () => host().openGuide()) : null].filter(Boolean);   // MD-124
  const encounter = [...B.enc, ...B.doors, ...(m && m.legend ? [m.legend] : [])];
  const bodies = {
    score: id === 'score' ? scoreSheet({ t, g, $, solo: isDM && isSolo(t, view) }) : [],
    world: worldSheet({ t, g, $, open: id === 'world', wide: roomy() }),
    tales: id === 'tales' && isDM ? talesSheet({ t, g, $ }) : [],
    quests: id === 'quests' ? questSheet({ t, g, $, isDM }) : [],
    folk: id === 'folk' ? folkSheet({ g, $ }) : [],
    trade: id === 'trade' ? tradeSheet({ t, g, me, isDM, $, id: cur.arg }) : [],
    pets: id === 'pets' ? petSheet({ t, g, $, me, isDM }) : [],
    familiar: id === 'familiar' ? callSheet({ t, g, $, key: cur.arg }) : [],
    chain: id === 'chain' ? chainSheet({ t, g, $ }) : [],
    q: q ? [$('div', { class: 'qsheet' }, q.full || q.node)] : [], why: id === 'why' ? whySheet({ t, $, arg: cur.arg }) : [],
    maptools: [zoom, id === 'maptools' ? $('div', { class: 'menulist' }, ...MAPTOOLS.filter(allowed).map(entry)) : null],
    story: id === 'story' ? [$('div', { class: 'menulist' }, ...story())] : [], help: id === 'help' ? [$('div', { class: 'menulist' }, ...help())] : [],
    menu: menu(), joined: id === 'joined' ? joinedSheet({ t, g, $ }) : [],
    party: [...B.party, isDM && anyJoined(t, g) ? $('button', { type: 'button', class: 'mi', 'data-tojoined': '', onclick: () => pushSheet('joined') }, $('span', { class: 'ic', 'aria-hidden': 'true' }, gi('person', 20)), 'Who joined for this game') : null, ...B.held, ...(B.maps || []), ...B.tracker], log: id === 'log' ? [storySheet(t, $, cur.arg), ...B.rolls] : B.rolls,
    bug: bugSheet({ t, isDM, $, open: id === 'bug' }),
    save: saveSheet({ $, flow: isDM && nowOpts.flow, open: id === 'save' }),
    dice: id === 'dice' ? [diceBox({ t, $ })] : [],
    shown, snaps: B.snaps, ask: B.ask, people: B.device, settings: [deviceBox({ t, $, isDM }), ...tools, ...B.rules],
    turns: [...encounter, ...B.idle, id !== 'more' && area ? area : null], more: id !== 'more' ? [] : [...now.more, area, $('button', { type: 'button', class: 'mi', onclick: () => pushSheet('turns') }, 'Doors, loot and everyone\'s turn ›')],
    member: id === 'member' ? memberCard({ table: t, g, me, isDM, $, key: cur.arg, aim: m && m.aim }) : [], foe: id === 'foe' ? foeCard({ table: t, g, me, isDM, $, key: cur.arg, aim: m && m.aim }) : [], roll: B.roll, wrap: B.wrap,
  };
  noteSpot(ui); const at = placeOf(cur), still = at === ui.last && busy(ui);   // MD-157: a finger on the sheet: what is under it is left alone until it lets go
  if (still) { clearTimeout(ui.later); ui.later = setTimeout(redraw, 120); }
  else for (const [key, nodes] of Object.entries(bodies)) {
    let s = ui.secs.get(key); if (!s) { s = $('section', { 'data-sheet': key, ...(OLD[key] ? { 'data-more': OLD[key] } : {}) }); ui.secs.set(key, s); ui.body.append(s); }
    put(s, nodes); s.hidden = key !== id;
  }
  const down = sheetFolded(), form = !cur && awayForm();   // PD-467; never over the foot of an open sheet
  ui.box.hidden = !cur; ui.veil.hidden = !cur || down; ui.box.classList.toggle('tall', TALL.has(id)); ui.box.classList.toggle('world', id === 'world'); ui.box.classList.toggle('down', down);
  ui.bar.hidden = !(down || form); ui.bar.onclick = down ? () => openSheet(cur.id, cur.arg) : form ? form.go : null; if (form) ui.bar.label(form.title);
  if (!cur) { if (ctx) ctx.head = null; ui.last = ''; ui.spots.clear(); return; }
  const title = id === 'why' ? `Tell ${cur.arg.name} why?` : id === 'foe' ? cur.arg.slice(2) : id === 'member' ? (members(g).find(x => x.key === cur.arg) || {}).name || TITLE.member : id === 'turns' ? (g.enc ? (g.enc.phase === 'combat' ? 'Turn order' : 'Here') : g.map ? 'Set the scene' : 'Party') : id === 'maptools' && !isDM ? 'Map' : TITLE[id];
  ui.h.textContent = title; if (down) ui.bar.label(title); ui.box.setAttribute('aria-label', title); ui.back.hidden = sheetDepth() < 2;
  ctx.head = nowOpts.flow ? nowOpts.flow.head(id, g) : null;   // the game page's scene and party screens
  if (ctx.head) { ui.h.textContent = ctx.head.title; ui.box.setAttribute('aria-label', ctx.head.title); ui.h.dataset.sub = ctx.head.sub; ui.x.dataset.back = ctx.head.back; }
  ui.x.setAttribute('aria-label', ctx.head ? `Back: ${ctx.head.back}` : id === 'log' ? 'Close the log' : 'Close this sheet');
  if (ui.last !== at) {   // another sheet: where it was left if this is the way back to it, else its top
    ui.last = at; if (sheetDepth() < 2) for (const k of [...ui.spots.keys()]) if (k !== at) ui.spots.delete(k);
    ui.body.scrollTop = ui.spots.get(at) || 0;
  } else if (!still) { const want = ui.spots.get(at) || 0; if (Math.abs(ui.body.scrollTop - want) > 1) ui.body.scrollTop = want; }   // drawn anew under the reader: the same lines stay in view
  ui.tall = ui.body.scrollHeight; if (!still) ui.pushed = Math.abs(ui.body.scrollTop - (ui.spots.get(at) || 0)) > 1 ? ui.body.scrollTop : -1;   // drawn while it is too short for that spot: not the reader's doing
  put(ui.waits, waiting && id !== 'score' && !(id === 'q' && waiting.key === cur.arg) ? $('div', { class: 'row' }, $('span', {}, `Play waits: ${waiting.text}`), $('button', { type: 'button', onclick: foldSheet }, 'Show')) : null);
}
/** The table is not on screen (closed, left, or hidden): nothing stays open. */
export function dropHome() { row.sel = ''; homeSheets(); }

export const HOME_CSS = WORLD_CSS + SAVE_CSS + STORYLINE_CSS + SCORE_CSS + CHEER_CSS + QUESTION_CSS + FOLD_CSS + CHAIN_CSS + TOSTART_CSS + DICE_CSS + DEVICE_CSS + TIE_CSS + BUG_CSS + `
#tabledrawer .hdoor{display:none}#tabledrawer [data-mapview]{margin-bottom:8px}#tabledrawer .hsheet [data-mapview] button.small{min-height:44px;font-size:15px}
@container (min-width:760px){@media (min-width:900px){#tabledrawer .hdoor{display:flex;flex-direction:column;justify-content:center;flex:none;width:220px;box-sizing:border-box;padding:10px;text-align:center;border-left:1px solid var(--gt-line);overflow:auto}#tabledrawer .hdoor b{font-size:18px}#tabledrawer .hdoor p{margin:0;font-size:14px}}}
#tabledrawer.homed{padding:0;overflow:clip;display:flex;flex-direction:column}
#tabledrawer.homed>.tdhead,#tabledrawer.homed>.lanbox,#tabledrawer.homed>.startmenu{display:none}
#tabledrawer.homed>.gt{flex:1;min-height:0;display:block;overflow:clip;height:100%}
#tabledrawer .home{position:relative;height:100%;display:flex;flex-direction:column;overflow:clip;container-type:inline-size;padding-top:env(safe-area-inset-top,0px);box-sizing:border-box}
#tabledrawer .home button{box-sizing:border-box;margin:0;min-width:40px;min-height:40px}#tabledrawer .home .palette button{min-width:44px;min-height:44px}#tabledrawer .home .prow button{min-height:44px}#tabledrawer .home [hidden]{display:none!important}
#tabledrawer .htop{flex:none;height:46px;box-sizing:border-box;display:flex;align-items:center;gap:5px;padding:0 4px;background:var(--gt-bg);border-bottom:1px solid var(--gt-line);z-index:3}
#tabledrawer .home .hturn{flex:1;min-width:0;height:44px;text-align:left;padding:0 6px;border:0;background:none;color:inherit}
#tabledrawer .hturn>b,#tabledrawer .hturn>span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tabledrawer .hturn>b{font-size:16px;line-height:20px}#tabledrawer .hturn>span{font-size:14px;line-height:17px;color:var(--gt-mut)}
#tabledrawer .hturn .hwho{font-style:normal;font-weight:700;color:#ffd166}
#tabledrawer .hturn .modebadge,#tabledrawer .hturn .badge{font:inherit;padding:0;background:none;color:inherit;border:0}
#tabledrawer .htop .nowrole{flex:none;align-self:center}#tabledrawer .home .nowcorner,#tabledrawer .home .hico{flex:none;width:44px;height:40px;padding:0;font-size:18px}
#tabledrawer[data-mode=design] .htop,#tabledrawer[data-mode=design] .hdeck{background:#241d10;border-color:#c8963c}
#tabledrawer .hbody{flex:1;min-height:0;display:flex;flex-direction:column}
#tabledrawer .hmap{flex:1;min-height:0;position:relative;background:#050608;overflow:clip}
#tabledrawer .hmapin{position:absolute;inset:0}#tabledrawer .hempty{margin:0;padding:24px 16px;text-align:center}#tabledrawer .hempty button{display:block;margin:8px auto}
#tabledrawer .hover{position:absolute;left:0;right:0;top:0;z-index:2;pointer-events:none}#tabledrawer .hover>*{pointer-events:auto}
#tabledrawer .hover [data-describing]{margin:4px}#tabledrawer .hover [data-layers-off]{margin:4px;padding:4px 8px;border-radius:8px;background:#1d2026e6;font-size:14px;align-items:center}
#tabledrawer .hchips{position:absolute;left:8px;right:110px;bottom:8px;display:flex;gap:6px;z-index:1;pointer-events:none}#tabledrawer .hord[hidden]{display:none}#tabledrawer .hord.on{border-color:#ffd166;color:#ffd166}#tabledrawer .hview{position:relative;pointer-events:auto;flex:0 1 auto;height:44px;min-width:44px;max-width:150px;box-sizing:border-box;display:flex;align-items:center;gap:6px;padding:0 12px;border-radius:22px;background:#1d2026e6;border:1px solid var(--gt-line);font-size:14px}#tabledrawer .hview span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tabledrawer .hview>span:first-child{flex:none}#tabledrawer .hview select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;cursor:pointer}#tabledrawer .hview:focus-within{outline:2px solid #7cc4ff}#tabledrawer .home .hfollow{position:absolute;right:8px;bottom:60px;height:44px;padding:0 14px;border-radius:22px;background:#1d2026e6;border:1px solid #ffd166;color:#ffd166;font-size:14px;z-index:1}#tabledrawer .hmap,#tabledrawer .mapscroll{touch-action:pan-x pan-y}#tabledrawer .hview,#tabledrawer .hworld,#tabledrawer .hfollow{transition:opacity .2s}#tabledrawer .thru:not(:focus-within){opacity:.3}@media(hover:hover){#tabledrawer .thru:hover{opacity:1}}
#tabledrawer .hover [data-unpublished]{margin:4px;padding:4px 8px;border-radius:8px;background:#1d2026e6;font-size:14px}
#tabledrawer .hdeck{flex:none;position:relative;background:var(--gt-bg);border-top:1px solid var(--gt-line);padding-bottom:env(safe-area-inset-bottom,0px);z-index:3}
#tabledrawer .hmid{height:150px;position:relative;display:flex;flex-direction:column}
#tabledrawer .hlog{flex:1;min-height:0;overflow:clip;padding:0 6px;touch-action:none}
/* PD-461: watching, the log folds to one line and the map has the room; what a tap opens then floats over the map's foot, so the map stays put */
#tabledrawer .hmid.folded{height:44px}#tabledrawer .hmid.folded .hlog{height:43px}#tabledrawer .htop .take{flex:none;max-width:104px;height:40px;padding:0 8px;border-radius:9px;border:1px solid #47618a;background:#1c2a3f;color:inherit;font-size:14px;line-height:16px;font-weight:600}#tabledrawer .htop [data-joinchip]{height:44px;min-width:56px}#tabledrawer .take small{display:block;font-size:14px;font-weight:400;color:#9ecbff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tabledrawer .hmid.acting .hlog{flex:none;height:43px}
#tabledrawer .hact{position:absolute;left:0;right:0;bottom:0;min-height:107px;max-height:min(58dvh,360px);box-sizing:border-box;display:flex;flex-direction:column;gap:3px;padding:2px 6px 4px;background:var(--gt-bg)}
#tabledrawer .hact:not(:has(.card)),#tabledrawer .hact.low{max-height:150px}
#tabledrawer .hact.mine{background:linear-gradient(#ffd16618,#ffd16618),var(--gt-bg)}#tabledrawer .hact.need{background:#4a390f;box-shadow:0 -6px 16px #000a}#tabledrawer .hact.off{display:none}
#tabledrawer[data-mode=design] .hact{background:#241d10}
#tabledrawer .ascroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;line-height:1.3}
#tabledrawer .ahint{display:flex;align-items:center;gap:8px;min-height:34px;font-size:15px;line-height:18px}#tabledrawer .ahint .ht{flex:1;min-width:0}#tabledrawer .ahint .aread{flex:none;min-height:44px;min-width:44px;margin:0;padding:0 12px;font-size:15px}#tabledrawer .ahint .nowtext{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}#tabledrawer .ahint small{display:block;font-size:14px;color:#c3c8d1}
#tabledrawer .aflag{flex:none;width:28px;height:28px;border-radius:50%;text-align:center;font:800 19px/28px system-ui;color:#1a1405;background:#ffd166}
#tabledrawer .abtns{flex:none;display:flex;gap:6px}#tabledrawer .abtns:empty{display:none}
#tabledrawer .home .abtns button{flex:1 1 0;min-width:0;height:48px;padding:0 3px;border-radius:10px;font-size:15px;line-height:1.1;overflow:hidden}#tabledrawer .abtns button small{display:block;font-size:13px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tabledrawer .ascroll p{margin:2px 0}#tabledrawer .ascroll .card{margin:4px 0;padding:6px 8px}#tabledrawer .ascroll .card h2{font-size:15px;margin:0 0 2px}#tabledrawer .ascroll .row{margin-top:4px;flex-wrap:wrap}
#tabledrawer .readybox .nowattack .arow{display:flex;gap:6px;align-items:center}#tabledrawer .readybox .nowattack select{flex:1;min-width:0;width:auto;padding:4px 6px}
#tabledrawer .ascroll .mapstatus:empty{display:none}
#tabledrawer .ahint .mapstatus p{margin:0;color:inherit;font-size:15px;line-height:17px}#tabledrawer .ahint .ht{line-height:16px}#tabledrawer .ahint small{line-height:16px}#tabledrawer .ahint .mapstatus .row{margin:2px 0}#tabledrawer .ahint .ht:has(.mapstatus)>small{display:none}
/* while an area is being aimed the squares must stay free to tap: the form keeps to the fixed height and scrolls there, its Cast and Cancel always in view */
#tabledrawer .hact:has([data-spellform]){min-height:150px;max-height:150px}#tabledrawer .hact:has([data-spellform]) :is(.ahint,[data-spellform] h2){display:none}#tabledrawer .hact [data-spellform]{border:0;background:none;padding:0;margin:0}#tabledrawer .hact [data-spellform] .row:last-child{position:sticky;bottom:0;background:var(--gt-bg)}
#tabledrawer .hrowslot{box-sizing:content-box;border-top:1px solid var(--gt-line)}
#tabledrawer .hparty{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:4px;min-height:62px;box-sizing:border-box}
#tabledrawer .hparty.n1{grid-template-columns:minmax(0,1fr)}#tabledrawer .hparty.n2{grid-template-columns:repeat(2,minmax(0,1fr))}#tabledrawer .hparty.n3{grid-template-columns:repeat(3,minmax(0,1fr))}
#tabledrawer .home .mem{position:relative;height:54px;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:2px 5px;border-radius:9px;border:1px solid #363c47;background:var(--gt-card);color:inherit;font-size:14px;line-height:17px;text-align:left}
#tabledrawer .mem .mnm{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}#tabledrawer .mem .mnm i{font-style:normal;font-size:12px;margin-right:3px}
#tabledrawer .mem .mbar{display:block;height:8px;border-radius:4px;overflow:hidden;background:#4a4f5c}#tabledrawer .mem .mbar i{display:block;height:100%;background:#3fae5a}#tabledrawer .mem .mbar[data-tone=half] i{background:#e0a02a}#tabledrawer .mem .mbar[data-tone=low] i{background:#e0483a}
#tabledrawer .mem:not(.one){container-type:inline-size}@container (max-width:68px){#tabledrawer .mem .mx{display:none}}@container (max-width:90px){#tabledrawer .mem .mx.big{display:none}}#tabledrawer .hparty.magic .mem{gap:1px}#tabledrawer .hparty.magic .mbar{height:6px;flex:none}#tabledrawer .mem .mslots{display:flex;gap:3px;height:5px;flex:none}#tabledrawer .mem .mslots>span{display:flex;gap:1px;min-width:0}#tabledrawer .mem .mslots i{flex:1;min-width:0;border-radius:1px;background:#4a4f5c}#tabledrawer .mem .mslots i.on{background:#6db3ff}#tabledrawer .mem.one .mslots{grid-column:1/-1}
#tabledrawer .mem .mst{display:flex;justify-content:space-between;gap:3px;color:#c9cdd5;white-space:nowrap;overflow:hidden}#tabledrawer .mem .mst>span{overflow:hidden;text-overflow:ellipsis}#tabledrawer .mem .me{color:#ffd166;font-weight:700;flex:none}#tabledrawer .mem .pl{flex:none;max-width:60%}
@media (max-width:430px){#tabledrawer .hparty.n4:not(.crew) .mx{display:none}}#tabledrawer .mem .mst>span:first-child{flex:none}#tabledrawer .mem .mst>.mlv{flex:none;margin-left:auto;color:#ffe08a;font-weight:600}
#tabledrawer .home .mem.up{border:2px solid #ffd166;padding:1px 4px;background:#3a3220;overflow:visible}#tabledrawer .mem.up::before{content:'';position:absolute;left:50%;top:-8px;margin-left:-7px;border:7px solid transparent;border-top:0;border-bottom-color:#ffd166}
#tabledrawer .mem.sel{outline:2px dashed #fff;outline-offset:-4px}#tabledrawer .mem.down{opacity:.6}#tabledrawer .home .mem.ally{border-style:dashed;border-color:#7cc4ff}
#tabledrawer .home .mem.add,#tabledrawer .home .mem.more{text-align:center;border-style:dashed;align-items:center}#tabledrawer .mem.one{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;align-items:center;align-content:center}#tabledrawer .mem.one .mst{grid-column:1/-1}
#tabledrawer .hveil{position:absolute;z-index:19;inset:46px 0 0;border:0;border-radius:0;background:#0005;width:100%}
#tabledrawer .hsheet{position:absolute;z-index:20;left:0;right:0;bottom:0;max-height:68%;display:flex;flex-direction:column;background:var(--gt-card);border-top:1px solid #4a5468;border-radius:16px 16px 0 0;box-shadow:0 -8px 24px #000a}
#tabledrawer .hsheet.tall{max-height:calc(100% - 60px)}
#tabledrawer .shead{flex:none;position:relative;display:flex;align-items:center;gap:4px;padding:8px 6px 2px 12px;touch-action:none}#tabledrawer .shead::before{content:'';position:absolute;left:50%;top:4px;width:44px;height:4px;margin-left:-22px;border-radius:2px;background:#5a6273}
#tabledrawer .shead h2{flex:1;min-width:0;margin:0;font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tabledrawer .home .shead button{flex:none;width:44px;height:44px;padding:0;border:0;background:none;color:inherit;font-size:22px}
#tabledrawer .swaits{flex:none}#tabledrawer .swaits .row{margin:0 8px 6px;padding:2px 4px 2px 10px;border-radius:8px;background:#4a390f;align-items:center;font-size:14px}#tabledrawer .swaits span{flex:1}
#tabledrawer .sbody{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 10px calc(12px + env(safe-area-inset-bottom,0px))}
#tabledrawer .sbody section>.card{margin:0 0 8px}
#tabledrawer .menulist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#tabledrawer .home .mi{display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 10px;text-align:left;border-radius:10px;width:100%}#tabledrawer .home .mout{width:100%;min-height:44px;margin-top:8px;border:0;background:none;color:var(--gt-mut)}#tabledrawer .mfoot{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px}#tabledrawer .mi .ic{flex:none;width:22px;text-align:center}
@media (max-width:350px){#tabledrawer .home .abtns button{font-size:14px;flex:1 1 auto;min-width:min-content;padding:0 2px}#tabledrawer .abtns{gap:4px}#tabledrawer .hparty{gap:3px;padding:4px 3px}#tabledrawer .home .mem{padding:2px 3px}#tabledrawer .mem:not(.one) .mx{display:none}#tabledrawer .mem .mnm{letter-spacing:-.4px}}
@container (min-width:760px){
 #tabledrawer .hbody{flex-direction:row}
 #tabledrawer .hdeck{width:350px;display:flex;flex-direction:column;border-top:0;border-left:1px solid var(--gt-line)}
 #tabledrawer .hact:has(.hglance){max-height:78%}#tabledrawer .hglance{padding:4px 0}#tabledrawer .hmid,#tabledrawer .hmid.folded{flex:1;height:auto;min-height:0}#tabledrawer .hmid.acting .hlog{flex:1;height:auto}#tabledrawer .hact{position:static;flex:none;max-height:60%}
 #tabledrawer .hsheet{left:auto;width:350px;top:46px;max-height:none!important;border-radius:0;box-shadow:none;border-left:1px solid var(--gt-line)}#tabledrawer .hveil{right:350px;width:auto;background:transparent}
}`;
