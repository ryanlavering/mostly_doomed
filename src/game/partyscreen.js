// The party screen (docs/design/first-settling.md, lane B): the same from New game, the scene, the table's menu and the start screen's Continue.
// Drawn as the content of the table's Party sheet, so Back, Esc and the phone's Back button work as everywhere else.
import { el, button, iconed } from './icons.js';
import { charCard, publicCard } from './charcard.js';
import { partyOf, sheets, sheetOf, living, fits, fighting, seat, unseat, seatLast, comeAgain, others, tableRules, rulesName } from './roster.js';
import { fillParty, keepCharacter, cardFor, hexOf, PARTY_SIZE } from '../table/party.js';
import { initials } from '../table/initials.js';
import { rulesOf } from '../characters.js';
import { host } from '../table/host.js';
import { isMine, uidOf, entriesOf, firstOf, ALSO_MAX } from '../table/owners.js';
import { handEntry } from '../table/hand.js';
import { several } from '../table/phone.js';

export const MAX_PARTY = 8;   // the table's party row shows eight
const FIGHT = 'In a fight: the party can be changed when it is over.';
const state = { pick: null, note: '', busy: false, gone: null };   // gone: a character of this phone just taken out (MD-19), for Undo
export const picking = () => state.pick;
export function closePick() { state.pick = null; state.note = ''; }
const BESIDE = 'Add a character for somebody beside you';
export const pickTitle = () => !state.pick ? '' : state.pick.uid ? `Swap ${state.pick.name}` : 'Add a character';

/** `x`: {t, g, view, me, isDM, packRef, play(cid), tokenImage, next: {label, run, needs}} */
export function partyScreen(x) {
  const root = el('div', 'pscreen'); root.dataset.partyscreen = '';
  if (state.note) { const p = el('p', 'pnote', state.note); p.setAttribute('role', 'alert'); root.append(p); }
  if (state.pick && !fighting(x.g)) pickView(root, x); else { state.pick = null; partyView(root, x); }
  return root;
}
const redraw = x => x.t.emit('state');
const say = (x, ok, words = 'That did not work. Try again.') => { state.note = ok ? '' : words; redraw(x); };
function backToParty() { const back = document.getElementById('charback'); if (back && back.lastChild) { back.lastChild.textContent = 'Party'; back.setAttribute('aria-label', 'Back to the party'); } }
const sheetButton = cid => () => { if (host().showSheet(cid)) backToParty(); };
/** Who plays a new member: you, until you play somebody; after that a bot. */
const botNext = x => partyOf(x.g).some(({ uid, c }) => !c.bot && (c.seat ? x.isDM : isMine(x.g, x.me, c)));

/* the ways to get a new character into the party */
function join(x, ch, also = false) {
  if (also) return fits(x.g, ch) && addAlso(x, ch);
  if (!x.isDM) { if (!fits(x.g, ch)) return false; x.play(ch.id); return true; }
  return seat(x.t, ch, botNext(x));
}
/** MD-19: one more character on this phone, beside one's first. */
function addAlso(x, ch, token = null) {
  if (x.g.own && !x.isDM && !ch.temporary) { const S = host().stays, v = x.t.view(), id = S.begin(ch.id, x.t.meta.roomId, { table: (v.members.find(m => m.uid === (x.g.dm || v.host)) || {}).name || '', won: (x.g.tally || {}).won | 0 }); ch = id && sheets().find(c => c.id === id); if (!ch) return false; }   // MD-258
  const card = cardFor(ch); if (x.t.submit('g/card', { card, also: true }) === false) return false;
  state.gone = null;
  return x.t.submit('g/token', { cid: card.cid, token: token || { kind: 'disc', color: hexOf(card.name), initial: initials(card.name) } }) !== false;
}
function dropAlso(x, c) {
  const ok = x.t.submit('g/card', { also: true, gone: true, cid: c.card.cid }) !== false;
  if (ok) state.gone = { room: x.t.meta && x.t.meta.roomId, cid: c.card.cid, name: c.card.name, token: c.token };
  say(x, ok);
}
function replaceWith(x, ch) {
  const p = state.pick, also = !!(p && p.also); let bot;
  if (!fits(x.g, ch)) return say(x, false, `${ch.name} is not made for these rules.`);
  if (p && p.uid && x.isDM) { bot = !!(x.g.cards[p.uid] || {}).bot; if (!unseat(x.t, p.uid)) return say(x, false); }
  state.pick = null;
  say(x, bot === undefined ? join(x, ch, also) : seat(x.t, ch, bot));
}
async function randomHero(x, swap) {
  if (state.busy) return; state.busy = true; redraw(x);
  let ok = true;
  try {
    if (!x.isDM) { const also = !!(state.pick && state.pick.also), id = await host().randomCharacter({ system: tableRules(x.g) }); if (also) ok = addAlso(x, sheetOf(id)); else x.play(id); }
    else {
      const p = swap && state.pick && state.pick.uid ? state.pick : null, bot = p ? !!(x.t.view().game.cards[p.uid] || {}).bot : true;
      if (p) ok = unseat(x.t, p.uid);
      if (ok) {
        const g = x.t.view().game, n = partyOf(g).filter(({ c }) => { const ch = sheetOf(c.card.cid); return !ch || living(g, ch); }).length;
        const made = await fillParty(x.t, { size: n + 1 }); ok = made.length === 1; if (ok && !bot) ok = x.t.submit('g/autoplay', { cid: made[0], on: false }) !== false;
      }
    }
  } catch (e) { console.warn('random hero', e); ok = false; }
  state.busy = false; state.pick = null; say(x, ok);
}
async function makeOne(x) {
  const made = host().newCharacter(tableRules(x.g), joinMade(x)); backToParty();
  if (await made) return;
  say(x, false, unmade().length ? 'Not finished, so nobody was added yet.' : 'No character was made, so nobody was added.');
}
/** What a character made from here does once it is made, perhaps after a look at the map: it joins, in the place it was made for. */
function joinMade(x) {
  const p = state.pick, room = x.t.meta && x.t.meta.roomId;
  return id => {
    const ch = sheetOf(id), v = x.t.active && x.t.view(); if (!ch || !v || !v.ready || (x.t.meta && x.t.meta.roomId) !== room) return;
    const g = v.game, swap = !!(p && p.uid && g.cards[p.uid]);
    if (fighting(g) || (!swap && partyOf(g).length >= MAX_PARTY)) return say(x, false, `${ch.name} is made, and waits in My characters: ${fighting(g) ? 'there is a fight' : 'the party is full'}.`);
    state.pick = swap || (p && p.also) ? p : null; replaceWith({ ...x, g }, ch);
  };
}
const unmade = () => (host().halfMade ? host().halfMade() : []).filter(h => h.making);
function newOnes(x, swap) {
  const row = el('div', 'pmore'), off = fighting(x.g) || (!swap && partyOf(x.g).length >= MAX_PARTY) || state.busy;
  if (!state.pick) row.append(button('', 'Add from my characters', () => { state.pick = {}; state.note = ''; redraw(x); }));
  const r = button('', swap ? 'Random hero instead' : 'Random hero', () => randomHero(x, swap)); r.dataset.random = '';
  row.append(r, button('', 'Make one', () => makeOne(x)));
  for (const b of row.children) b.disabled = !!off;
  for (const h of unmade()) { const b = button('', `Go on with ${h.name}`, () => { if (host().goOn(h.id, joinMade(x))) backToParty(); }); b.dataset.goon = h.id; row.append(b); }   // MD-45
  return row;
}

function memberCard(x, { uid, c }, size) {
  const { t, g, me, isDM, view } = x, ch = sheetOf(c.card.cid), fight = fighting(g), dead = ch ? !living(g, ch) : ((g.dying || {})['c:' + c.card.cid] || {}).st === 'dead';
  const name = c.card.name, owner = (view.members.find(m => m.uid === uidOf(uid, c)) || {}).name || 'A player';
  const own = !c.seat && isMine(g, me, c), shared = own && several(g, me, isDM), away = shared && handEntry(g, me) !== c, you = own ? !c.bot && !away : c.seat && !c.bot && isDM;
  const tags = [dead ? 'Dead' : null, you ? 'You' : c.bot ? 'Bot plays' : away ? 'On this phone' : c.seat ? 'The DM plays' : owner, ch && ch.temporary ? 'Temporary' : null];
  const actions = [];
  if (!dead && (isDM || own)) actions.push({ label: c.bot ? 'Play them yourself' : 'Let a bot play', onclick: () => say(x, t.submit('g/autoplay', { cid: c.card.cid, on: !c.bot }) !== false) });
  const theirs = `${owner}'s own character: only ${owner} can change them.`;
  const swapWhy = fight ? FIGHT : isDM ? (c.seat || own ? '' : theirs) : own ? '' : 'The DM changes the party.';
  const removeWhy = fight ? FIGHT : isDM ? (c.seat ? '' : own ? 'You joined with this one: Swap puts somebody else in.' : theirs) : 'The DM removes members.';
  if (own && c.of) actions.push({ label: 'Remove', disabled: fight, why: fight ? FIGHT : '', onclick: () => dropAlso(x, c) });
  else {
    actions.push({ label: 'Swap', disabled: !!swapWhy, why: swapWhy, onclick: () => { state.pick = { uid, name }; state.note = ''; redraw(x); } });
    actions.push({ label: 'Remove', disabled: !!removeWhy, why: removeWhy, onclick: () => say(x, unseat(t, uid)) });
  }
  if (ch && ch.temporary && !ch.temporary.visit && !ch.temporary.lent && !dead) actions.push({ label: 'Keep', onclick: () => say(x, keepCharacter(t, ch.id)) });
  if (own && !away) {
    const which = c.of ? { cid: c.card.cid } : {};
    const file = () => {
      const f = el('input'); f.type = 'file'; f.accept = 'image/*'; f.hidden = true; f.setAttribute('aria-label', 'Token picture'); document.body.append(f);
      f.onchange = async () => { const img = f.files[0] && await x.tokenImage(f.files[0]).catch(() => null); f.remove(); if (img) say(x, t.submit('g/token', { ...which, token: { ...(c.token || {}), kind: (c.token && c.token.kind) || 'disc', img } }) !== false); else say(x, false, 'That picture could not be made small enough.'); };
      f.click();
    };
    actions.push({ label: 'Token picture', onclick: file });
    if (c.token && c.token.img) actions.push({ label: 'Remove picture', onclick: () => say(x, t.submit('g/token', { ...which, token: { kind: c.token.kind || 'disc', color: c.token.color, initial: c.token.initial } }) !== false) });
  }
  const open = ch && !away ? sheetButton(ch.id) : undefined;   // MD-19: another's on this phone shows what the table sees, and no sheet
  const opts = { size, packRef: x.packRef, tags, actions, open, img: c.token && c.token.img };   // the picture they gave their token
  const card = ch && !away ? charCard(ch, opts) : publicCard(c.card, opts); card.dataset.member = c.card.cid; return card;
}

function partyView(root, x) {
  const { t, g, isDM, view } = x, party = partyOf(g), fight = fighting(g), empty = !party.length;
  if (fight) root.append(el('p', 'preason', FIGHT));
  else if (!isDM) root.append(el('p', 'preason', 'The DM changes the party. You choose your own character.'));
  if (isDM && !fight) {
    const top = el('div', 'ptop'), standing = party.filter(({ c }) => ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').length;
    if (standing < PARTY_SIZE) {
      const f = iconed(button(empty ? 'gold' : '', empty ? 'Fill with random heroes' : 'Fill the empty places', () => {
        state.busy = true; redraw(x); fillParty(t).then(made => { state.busy = false; say(x, made.length > 0); }, e => { console.warn('fill party', e); state.busy = false; say(x, false); });
      }), 'die', 20); f.dataset.fill = ''; f.disabled = state.busy; top.append(f);
    }
    const again = comeAgain(g);
    if (again.length && !party.some(({ c }) => c.seat)) {
      const b = button('psame', null, () => say(x, seatLast(t), 'Not everyone could join.')); b.dataset.same = '';
      b.append(el('b', '', 'Same party as last time'), el('small', '', again.map(r => r.ch.name).join(', '))); top.append(b);
    }
    if (top.childNodes.length) root.append(top);
  }
  const list = el('div', 'pcards'), size = party.length > PARTY_SIZE ? 'small' : 'full';
  list.append(...party.map(m => memberCard(x, m, size)));
  for (let i = party.length; i < PARTY_SIZE && isDM; i++) list.append(el('div', 'pempty', 'Empty place'));
  if (!isDM && !party.some(({ uid }) => uid === x.me) && !fight) list.append(button('gold', 'Choose my character', () => { state.pick = {}; redraw(x); }));
  if (!fight && state.gone && state.gone.room === (t.meta && t.meta.roomId) && sheetOf(state.gone.cid) && !party.some(({ c }) => c.card.cid === state.gone.cid)) {
    const was = state.gone, row = el('div', 'pundo'), u = button('', 'Undo', () => say(x, addAlso(x, sheetOf(was.cid), was.token))); u.setAttribute('aria-label', `Undo: ${was.name} leaves the party`);
    row.setAttribute('role', 'status'); row.append(el('span', '', `${was.name} is out of the party.`), u); list.append(row);
  }
  root.append(list, newOnes(x, false));
  const mine = entriesOf(g, x.me);
  if (!isDM && firstOf(g, x.me)) {
    const full = mine.filter(([, c]) => c.of).length >= ALSO_MAX || party.length >= MAX_PARTY, b = button('pbeside', BESIDE, () => { state.pick = { also: true }; state.note = ''; redraw(x); });
    b.disabled = fight || full || state.busy; b.dataset.beside = ''; root.append(b);
    if (full && !fight) root.append(el('p', 'preason', mine.length > ALSO_MAX ? 'A phone holds four characters at most.' : 'The party is full.'));
  }
  if (others(view).length) root.append(sharing(x));
  const foot = el('div', 'pfoot'), n = button('gold', x.next.label, x.next.run); n.dataset.next = '';
  if (x.next.needs && empty) { n.disabled = true; foot.append(el('p', '', 'Add at least one character first.')); }
  foot.append(n); root.append(foot);
}

/* offered to tables: the DM (or a bot) can play such a character, and it is offered again whenever you join */
function sharing(x) {
  const { t, g } = x, d = el('details', 'pshare'); try { d.open = sessionStorage.getItem('md.table.sharing') === '1'; } catch {}
  d.ontoggle = () => { try { sessionStorage.setItem('md.table.sharing', d.open ? '1' : '0'); } catch {} };
  d.append(el('summary', '', 'Lend my characters to the table'));
  const half = new Set(unmade().map(h => h.id));
  for (const c of sheets().filter(c => !half.has(c.id) && !c.temporary && living(g, c) && fits(g, c))) {
    const l = el('label'), box = el('input'); box.type = 'checkbox'; box.checked = !!((g.pool && g.pool[c.id]) || c.public); box.setAttribute('aria-label', `Offer ${c.name} to tables`);
    box.onchange = () => { host().setPublic(c.id, box.checked); say(x, box.checked ? t.submit('g/share', { card: cardFor(c) }) !== false : t.submit('g/unshare', { cid: c.id }) !== false); };
    l.append(box, el('span', '', c.name)); d.append(l);
  }
  return d;
}

function pickView(root, x) {
  const { g, isDM, view } = x, p = state.pick, swap = !!p.uid, inParty = new Set(partyOf(g).map(({ c }) => c.card.cid));
  const half = new Set(unmade().map(h => h.id)), mine = sheets().filter(c => !c.temporary && !inParty.has(c.id) && !half.has(c.id)), list = el('div', 'pcards');
  const verb = swap ? 'Choose' : isDM || p.also ? 'Add' : 'Play';
  const why = c => !fits(g, c) ? `Made for ${rulesName(rulesOf(c))}. This game uses ${rulesName(tableRules(g))}.` : !living(g, c) ? 'Dead characters stay out of the party.' : '';
  const rank = c => !fits(g, c) ? 2 : !living(g, c) ? 1 : 0;   // who cannot come goes last
  for (const c of [...mine].sort((a, b) => rank(a) - rank(b))) {
    const no = why(c), card = charCard(c, { size: 'small', packRef: x.packRef, tags: [living(g, c) ? null : 'Dead'], open: sheetButton(c.id),
      actions: [{ label: verb, primary: !no, disabled: !!no, why: no, onclick: () => replaceWith(x, c) }] });
    card.dataset.pick = c.name; list.append(card);
  }
  if (isDM) for (const [cid, o] of Object.entries(g.pool || {})) {
    if (inParty.has(cid) || sheetOf(cid)) continue;
    const from = (view.members.find(m => m.uid === o.a) || {}).name || 'a player';
    const card = publicCard(o.card, { size: 'small', packRef: x.packRef, tags: [`Lent by ${from}`], actions: [{ label: verb, primary: true, onclick: () => {
      let bot = botNext(x); if (swap) { bot = !!(g.cards[p.uid] || {}).bot; if (!unseat(x.t, p.uid)) return say(x, false); }
      state.pick = null; say(x, x.t.submit('g/seat', { bot, card: o.card, token: { kind: 'disc', initial: o.card.name.slice(0, 2) } }) !== false);
    } }] });
    card.dataset.pick = o.card.name; list.append(card);
  }
  if (!list.childNodes.length) list.append(el('p', 'preason', 'No other characters of yours. Roll a random hero, or make one.'));
  root.append(list, newOnes(x, swap));
}
