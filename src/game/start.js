// The start screen (PD-476) and New game's first step: Continue, New game, Join a game, Characters. The table pane says when it shows; gameflow.js does what is chosen.
import { ARTISTS } from '../art/icons.js';
import { el, button, icon, iconed } from './icons.js';
import { startPicture } from './mapart.js';
import { charCard } from './charcard.js';
import { PACK_SRD51 } from '../pack-srd51.js';
import { NOTICE as PF2_NOTICE } from '../rulesets/pf2/notice.js';
import { packBox } from './packbox.js';
import { storyBox } from './storybox.js';
import { connNote } from '../table/connsay.js';   // MD-23
import { savedList } from './savedlist.js';   // MD-100
import { doomCard, cleanOffer } from './doom.js';   // MD-128
import { homecoming } from './homecoming.js';   // MD-258
import { openGuide } from './guide.js';   // MD-124
import { all as savedGames, asked, putAside } from './saves.js';

/** `api` (from the pane): {back(), flow, join(), lan: {needed, hint, get(), set(v)}}. Returns {el, menu, sync({table, drawer, on}), who(), newGame()}. */
export function makeStart({ name, characters }) {
  return api => {
    const flow = api.flow, root = el('div', 'startscreen'), hero = el('div', 'hero'), stack = el('div', 'startstack'), menu = el('div', 'startmenu');
    hero.innerHTML = startPicture();
    const choice = (label, sub, glyph, fn, cls = '') => { const b = iconed(button(cls, null, fn), glyph, 25); b.dataset.start = label; const t = el('span', 'lbl'); t.append(el('b', '', label)); if (sub) t.append(el('small', '', sub)); b.append(t); return b; };
    const contbox = el('div', 'contbox'), cont = button('gold cont', null, () => flow.resume(false)); cont.dataset.start = 'Continue';
    { const t = el('span', 'lbl'); t.append(el('b'), el('small', 'where'), el('small', 'names')); cont.append(t); iconed(cont, 'sword', 26); cont.append(cont.firstChild); }
    const contParty = button('contparty', 'Edit party', () => flow.resume(true)); contParty.dataset.start = 'Edit party';
    contbox.append(cont, contParty); contbox.hidden = true;

    /* ---- the screens over the start screen ---- */
    let over = null;
    const close = () => { if (over) over.remove(); over = null; };
    const screen = (title, sub, inner = () => false) => {   // inner: a way back inside the screen comes first (MD-135)
      const back = () => { if (!inner()) close(); }; close(); over = el('div', 'gflow'); over.setAttribute('role', 'dialog'); over.setAttribute('aria-label', title);
      const head = el('div', 'gfhead'), b = button('', '‹ Back', back), t = el('div'); t.append(el('b', '', title)); if (sub) t.append(el('small', '', sub));
      head.append(b, t); const body = el('div', 'gfbody'); over.append(head, body); over.onkeydown = e => { if (e.key === 'Escape') back(); }; root.append(over); b.focus(); return body;
    };
    /* step 1. The rules are chosen here, when there is more than one set of them */
    let chosen = '';
    function who(asked = false) {
      const body = screen('Who plays?', 'New game, step 1 of 3'), rules = flow.rules(), info = flow.game(), friends = (info && info.dm && info.friends) || [];
      if (!rules.list.some(r => r.id === chosen)) chosen = rules.last;
      const say = el('p', 'preason'); say.setAttribute('role', 'alert'); say.hidden = true;
      const go = async (mode, name_) => { const all = [...body.querySelectorAll('button')]; for (const b of all) b.disabled = true; if (await flow.begin(mode, name_, chosen)) return close(); for (const b of all) b.disabled = false; say.textContent = 'That did not work. Try again.'; say.hidden = false; };
      const big = (label, sub, glyph, fn) => { const b = iconed(button('gfchoice', null, fn), glyph, 28); b.dataset.who = label; const t = el('span'); t.append(el('b', '', label), el('small', '', sub)); b.append(t); return b; };
      if (rules.list.length > 1) {
        const pick = el('select'); for (const r of rules.list) pick.append(new Option(r.name, r.id)); pick.value = chosen;
        const l = el('label', '', 'Rules'), about = el('small', 'gftrial'), tell = () => { const r = rules.list.find(x => x.id === pick.value); about.textContent = (r && r.trial) || ''; about.hidden = !about.textContent; };
        pick.onchange = () => { chosen = pick.value; tell(); }; tell(); l.append(pick, about); body.append(l);
      }
      body.append(big('Just me', friends.length ? `Bots play whoever you do not. The game of ${friends.join(', ')} ends.` : 'Bots play whoever you do not', 'one', () => go('solo')),
        big('With friends', friends.length ? `${friends.join(', ')} stay${friends.length > 1 ? '' : 's'} at the table` : 'Invite others with a link or a code', 'many', () => friends.length ? go('friends') : who(true)), say);
      if (!asked) return;
      let kept = ''; try { kept = localStorage.getItem('game_table/name') || ''; } catch {}
      const form = el('form', 'gfbody'); form.style.padding = '0';
      const field = (label, input) => { const l = el('label', '', label); l.append(input); return l; };
      const nm = el('input'); nm.type = 'text'; nm.maxLength = 24; nm.value = kept; nm.autocomplete = 'nickname'; nm.placeholder = 'Your name';
      form.append(field('Your name', nm));
      if (api.lan.needed) {
        const lan = el('input'); lan.type = 'text'; lan.value = api.lan.get(); lan.placeholder = api.lan.hint; lan.onchange = () => api.lan.set(lan.value.trim()); lan.setAttribute('aria-label', 'LAN address for invite links');
        const l = field('Address for invites', lan); l.append(el('small', '', `This page is on localhost. Other devices need your computer's LAN address, for example ${api.lan.hint}.`)); form.append(l);
      }
      const send = button('gold', 'Next: invite friends'); send.type = 'submit'; form.append(connNote(), send);
      form.onsubmit = e => { e.preventDefault(); try { localStorage.setItem('game_table/name', nm.value.trim()); } catch {} go('friends', nm.value.trim()); };
      body.append(form); nm.focus();
    }
    /* a game is stored: say what ends, and offer to keep the temporary heroes first */
    function ending(joining, then, next = joining ? 'join' : 'new') {
      const info = flow.game(); if (!info) return then();
      const what = info.place || info.title, body = screen(joining ? 'Join another game?' : 'Start a new game?', '');
      const p = el('p', '', info.dm ? `${what[0].toUpperCase() + what.slice(1)} is kept in Saved games, and you can go on with it later. Your characters are kept too.` : `This leaves ${what}. Your characters are kept.`); p.dataset.ends = '';
      body.append(p);
      if (info.dm && info.friends.length) body.append(el('p', 'preason', `At the table: ${info.friends.join(', ')}. The game waits for you while it is put aside.`));
      const stay = button('', 'Keep playing', () => { close(); flow.resume(false); });
      const aside = info.dm ? button('gold', joining ? 'Save it and join' : 'Save it and start new', e => { e.target.disabled = true; e.target.textContent = 'Saving…'; putAside(flow.table(), next); }) : null;
      const go = button(info.dm ? '' : 'gold', !info.dm ? (joining ? 'Leave and join' : 'Leave and start new') : joining ? 'End it and join' : 'End it and start new', () => survivors(then));
      body.append(stay, ...(aside ? [aside] : []), go);
    }
    function survivors(then) {
      const list = flow.survivors(); if (!list.length) return then();
      const body = screen('Keep any of these?', 'Temporary heroes still standing');
      body.append(el('p', '', 'Keep puts a hero in My characters. The others are gone with this game.'));
      for (const c of list) {
        const card = charCard(c, { size: 'small', actions: [{ label: 'Keep', onclick: () => { if (flow.keep(c.id)) { const b = card.querySelector('.chc-acts button'); b.textContent = 'Kept'; b.disabled = true; } } }] });
        body.append(card);
      }
      const on = button('gold', 'Continue', then); on.dataset.kept = ''; body.append(on);
    }
    /* the licence of the rules asks for these words where people can read them, and for no other mention of their publisher (MD-43; NOTICE.md has the same) */
    function credits() {
      const body = screen('About this game', ''), part = (title, ...lines) => { body.append(el('h2', '', title)); for (const x of lines) { const p = el('p'); for (const bit of x.split(/(https:\/\/\S+[\w/])/)) { if (!bit.startsWith('https://')) { p.append(bit); continue; } const a = el('a', '', bit); a.href = bit; a.target = '_blank'; a.rel = 'noopener'; p.append(a); } body.append(p); } };
      part('Rules', PACK_SRD51.license.attribution, 'It has been arranged for this game.');
      part('Second edition rules', ...PF2_NOTICE);   // MD-127: what the ORC License asks to be shown
      part('Lettering', 'Grenze Gotisch, Alegreya and Uncial Antiqua, under the SIL Open Font License 1.1.');
      part('Pictures', 'On the tokens: Tiny Dungeon by Kenney and Tiny Creatures by Clint Bellanger, or the tiles of Dungeon Crawl Stone Soup by its artists. All given to everybody under CC0 1.0.');
      part('Icons', `From game-icons.net, made by ${Object.values(ARTISTS).slice(0, -1).join(', ')} and ${Object.values(ARTISTS).at(-1)}, under CC BY 3.0. The colours are ours.`);   // MD-142
      part('Libraries', 'Trystero and qrcode-generator, both under the MIT licence.');
      part('Your own monsters'); body.append(packBox());
      part('Your own stories'); body.append(storyBox());   // MD-63
    }
    /* MD-128: one tap, a whole game on a card. A running game of one's own is saved when Play is pressed; one with friends, or somebody else's, is asked about first */
    const OFFER = 'md.play.doom', usualFirst = () => flow.rules().list;   // MD-134: always the usual rules at first, whatever the last game used; others are chosen on the card or in New game
    function doomed() {
      const info = flow.game(); if (info && !info.setting && (!info.dm || info.friends.length)) return ending(false, doomed, 'doomed');
      const saves = !!info && info.dm && !info.setting && !info.over && info.party.length > 0, names = ((window.__pd.bag || {}).characters || []).map(c => c.name);
      let card = null; card = doomCard(screen('Get doomed already!', 'A whole game, rolled', () => !!card && card.back()), { rules: usualFirst(), names, mine: flow.mine, kept: saves ? info.place || info.title : '',
        play: async offer => {
          if (saves && flow.game()) { try { sessionStorage.setItem(OFFER, JSON.stringify(offer)); } catch { return false; } return putAside(flow.table(), 'doom'); }
          return flow.doom(offer);
        } });
    }
    /** After the running game was saved the page starts anew: the offer is played as it was. */
    async function playOffer() { let o = null; try { o = cleanOffer(JSON.parse(sessionStorage.getItem(OFFER))); sessionStorage.removeItem(OFFER); } catch {} if (!o || !await flow.doom(o)) doomed(); }
    const newGame = () => { const info = flow.game(); if (info && !info.setting) ending(false, () => who()); else who(); };
    const join = () => { const go = async () => { close(); await flow.end(); api.join(); }; if (flow.game()) ending(true, go); else go(); };

    const saved = choice('Saved games', ' ', 'book', () => savedList({ body: screen('Saved games', 'On this device'), flow, count, playing: () => { const i = flow.game(); return i && !i.setting ? i.place || i.title : ''; } }), 'wide');
    const count = n => { saved.querySelector('small').textContent = n ? `${n} game${n === 1 ? '' : 's'}` : 'None yet'; };
    savedGames().then(l => count(l.length));
    let then = asked();   // MD-100: what the page was asked before it started anew
    const doom = button('doombtn gold cont', null, doomed); doom.dataset.start = 'Get doomed already!';
    { const t = el('span', 'lbl'); t.append(el('b', '', 'Get doomed already!'), el('small', '', 'Heroes, place and danger: rolled')); doom.append(t); iconed(doom, 'die', 26); doom.append(doom.firstChild); }
    menu.append(contbox, doom, choice('New game', 'Choose who plays, the party and the place', 'plus', newGame), choice('Join a game', 'Paste or scan an invite', 'door', join),
      choice('Characters', '', 'book', characters, 'wide'), saved);
    const about = button('creditlink', 'About', credits); about.dataset.start = 'About';
    const book = button('creditlink', 'The Book', () => window.__pd.openBook()); book.dataset.start = 'The Book';   // MD-123: monsters, spells and the rest, to look up
    const how = button('creditlink', 'How to play', () => openGuide()); how.dataset.start = 'How to play';   // MD-124
    const foot = el('div', 'startfoot'); foot.append(how, book, about); const back = homecoming({ stays: window.__pd.stays, sheet: id => window.__pd.showSheet(id) }); stack.append(el('h1', 'gothic', name), back.el, menu, foot); root.append(hero, stack);

    /* the game's name over the map on a desktop: the way back to this screen */
    const brand = button('hbrand', null, () => api.back()); brand.setAttribute('aria-label', `${name}: back to the start screen`); brand.append(el('b', 'gothic', name), el('span'));
    brand.insertAdjacentHTML('afterbegin', icon('back', 20));

    const put = (n, t) => { if (n.textContent !== t) n.textContent = t; };
    function sync({ table, drawer, on }) {
      const home = drawer.querySelector('.home');
      if (home) { if (brand.parentNode !== home) home.append(brand); const map = table.view().game.map; put(brand.lastChild, (map && map.label) || ''); }
      if (on && then && (then !== 'play' || table.view().ready)) { const what = then; then = ''; setTimeout(() => { if (what === 'new') who(); else if (what === 'doomed') doomed(); else if (what === 'doom') playOffer(); else if (what === 'join') api.join(); else if (what === 'play') flow.resume(false); else { const b = screen('That did not work', ''); b.append(el('p', '', what === 'full' ? 'This device has no room for that game now. It is still in Saved games. Delete a saved game or some characters, then try again.' : 'The game could not be put aside, so it is still here: Continue goes on with it.')); } }, 0); }
      if (!on) { close(); return; }
      back.sync();
      /* what the table's own top line says, so nothing is told here that the table hides */
      const info = flow.game(); contbox.hidden = !info; for (const x of ['gold', 'cont']) doom.classList.toggle(x, !info); doom.classList.toggle('second', !!info);
      if (!info) return;
      const turn = drawer.querySelector('.hturn > b');
      put(cont.querySelector('b'), 'Continue: ' + (info.place || 'your table'));
      put(cont.querySelector('.where'), !info.ready ? 'Waiting for the others' : !info.place ? 'Setting the scene' : [info.round ? `Round ${info.round}` : '', turn ? turn.textContent : ''].filter(Boolean).join(', '));
      put(cont.querySelector('.names'), info.party.join(', '));
      contParty.hidden = !info.ready;
    }
    return { el: root, menu, sync, who: () => who(), newGame };
  };
}
