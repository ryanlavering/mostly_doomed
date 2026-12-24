// The start screen of play.html (PD-476) and the way back to it: Continue, Just me, New table, Join a table, Characters. The table pane says when it shows and does what is chosen.
import { el, button, icon, iconed } from './icons.js';
import { startPicture } from './mapart.js';

/** `api` (from the pane): {cont(), solo(), host(), join(), lan: {needed, get(), set(v)}, sheet()}. Returns {el, menu, sync({table, drawer, on})}. */
export function makeStart({ name, characters }) {
  return api => {
    const root = el('div', 'startscreen'), hero = el('div', 'hero'), stack = el('div', 'startstack'), menu = el('div', 'startmenu');
    hero.innerHTML = startPicture();
    const choice = (label, sub, glyph, fn, cls = '') => { const b = iconed(button(cls, null, fn), glyph, 25); b.dataset.start = label; const t = el('span', 'lbl'); t.append(el('b', '', label)); if (sub) t.append(el('small', '', sub)); b.append(t); return b; };
    const cont = button('gold cont', null, () => api.cont()); cont.dataset.start = 'Continue'; { const t = el('span', 'lbl'); t.append(el('b'), el('small')); cont.append(t); iconed(cont, 'sword', 26); cont.append(cont.firstChild); } cont.hidden = true;

    /* a new table needs a name, and on localhost the address its invites point at */
    const newTable = () => {
      let kept = ''; try { kept = localStorage.getItem('game_table/name') || ''; } catch {}
      const back = el('div', 'askback'), box = el('form', 'askbox'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'New table');
      const field = (label, input) => { const l = el('label', '', label); l.append(input); return l; };
      const who = el('input'); who.type = 'text'; who.maxLength = 24; who.value = kept; who.autocomplete = 'nickname'; who.placeholder = 'Your name';
      box.append(el('h2', '', 'New table'), field('Your name', who));
      if (api.lan.needed) { const lan = el('input'); lan.type = 'text'; lan.value = api.lan.get(); lan.placeholder = api.lan.hint; lan.onchange = () => api.lan.set(lan.value.trim()); lan.setAttribute('aria-label', 'LAN address for invite links');
        const l = field('Address for invites', lan); l.append(el('small', '', `This page is on localhost. Other devices need your computer's LAN address, for example ${api.lan.hint}.`)); box.append(l); }
      const row = el('div', 'askrow2'), go = button('gold', 'Start table'); go.type = 'submit';
      const close = () => back.remove();
      row.append(button('', 'Cancel', close), go); box.append(row); back.append(box);
      box.onsubmit = e => { e.preventDefault(); close(); api.host(who.value.trim()); };
      back.onkeydown = e => { if (e.key === 'Escape') close(); };
      root.append(back); who.focus();
    };
    menu.append(cont, choice('Just me', 'Bots play whoever you do not', 'one', () => api.solo()), choice('New table', 'Invite others with a link or a code', 'many', newTable), choice('Join a table', 'Paste or scan an invite', 'door', () => api.join()),
      choice('Characters', '', 'book', characters, 'wide'));
    stack.append(el('h1', 'gothic', name), menu); root.append(hero, stack);

    /* the game's name over the map on a desktop: the way back to this screen */
    const brand = button('hbrand', null, () => api.back()); brand.setAttribute('aria-label', `${name}: back to the start screen`); brand.append(el('b', 'gothic', name), el('span'));
    brand.insertAdjacentHTML('afterbegin', icon('back', 20));

    function sync({ table, drawer, on }) {
      const home = drawer.querySelector('.home');
      if (home) { if (brand.parentNode !== home) home.append(brand); const map = table.view().game.map; const t = (map && map.label) || ''; if (brand.lastChild.textContent !== t) brand.lastChild.textContent = t; }
      if (!on) return;
      /* what the table's own top line says, so nothing is told here that the table hides */
      const stored = table.active; cont.hidden = !stored;
      if (!stored) return;
      const v = table.view(), g = v.ready ? v.game : null, turn = drawer.querySelector('.hturn > b'), round = g && g.enc && g.enc.phase === 'combat' && !g.enc.defeat ? g.enc.round : 0;
      const title = 'Continue: ' + ((g && g.map && g.map.label) || 'your table');
      const sub = !g ? 'Waiting for the others' : !g.map ? 'Setting the scene' : [round ? `Round ${round}` : '', turn ? turn.textContent : ''].filter(Boolean).join(', ');
      const t = cont.querySelector('b'), s = cont.querySelector('small'); if (t.textContent !== title) t.textContent = title; if (s.textContent !== sub) s.textContent = sub;
    }
    return { el: root, menu, sync };
  };
}
