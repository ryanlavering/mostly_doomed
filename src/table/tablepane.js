/* v5.1 Table drawer (docs/design/v5.1-table.md): mounts the game_table library with the pretty-dice game, draws the party, the tracker strip, the roll feed and the DM's request inbox,
   and bridges the local bag to the table by polling (no edits in the sheet/tracker code). Loaded lazily from the Party button; hosted pages only. */
import { mountTable } from '../../lib/game_table/src/ui.js';
import { openLoopbackRoom } from '../../lib/game_table/src/net-loopback.js';
import { game } from './pd-game.js';
import { projectTracker, publicCard, publicRoll } from './project.js';
import { passivePerception } from '../characters.js';

const POLL_MS = 500;
const CSS = `
#tabledrawer{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);z-index:60;background:var(--gt-bg);color:var(--gt-fg);overflow:auto;padding:max(10px,env(safe-area-inset-top)) 10px 16px;border-left:1px solid var(--gt-line);box-shadow:-8px 0 24px #0008}
#tabledrawer[hidden]{display:none}
#tabledrawer .tdhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#tabledrawer .tdhead b{font-size:14px;letter-spacing:.05em;text-transform:uppercase;color:var(--gt-mut)}
#tabledrawer .gt{display:grid;gap:10px}
#tabledrawer .tok{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;font:700 12px/1 system-ui;color:#fff;text-shadow:0 1px 2px #0008;flex:none}
#tabledrawer .prow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gt-line)}
#tabledrawer .prow.away{opacity:.5}#tabledrawer .prow.act{background:#ffd16622;margin:0 -6px;padding:6px}
#tabledrawer .prow .nm{flex:1;min-width:0;max-width:none;white-space:normal;overflow:visible;text-shadow:none;cursor:default}#tabledrawer .prow .st{font-size:12px;color:var(--gt-mut)}
#tabledrawer .band{font-size:11px;padding:1px 8px;border-radius:99px;background:#2b3140}
#tabledrawer .band.healthy{color:var(--gt-ok)}#tabledrawer .band.bloodied{color:#ffd166}#tabledrawer .band.critical{color:var(--gt-bad)}#tabledrawer .band.defeated{color:var(--gt-mut);text-decoration:line-through}
#tabledrawer .feed{font-size:14px;max-height:220px;overflow:auto}#tabledrawer .feed div{padding:3px 0;border-bottom:1px solid var(--gt-line)}
#tabledrawer .chip{font-size:11px;background:#33405e;border-radius:99px;padding:1px 7px;margin-left:4px}
#tabledrawer select{width:100%;font:inherit;color:inherit;background:var(--gt-ctl);border:1px solid var(--gt-line);border-radius:10px;padding:10px}
#partybtn[data-live]::after{content:'•';color:#6fcf97;margin-left:4px}`;

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const hexOf = s => { const h = hue(s), f = n => { const k = (n + h / 30) % 12, v = 0.5 - 0.25 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };   // HSL(h, .5, .5)
const initialOf = n => (String(n || '?').trim().match(/\b\w/g) || ['?']).slice(0, 2).join('').toUpperCase();
const pd = () => window.__pd;
const LS = k => { try { return localStorage.getItem(k); } catch { return null; } };

let table = null, drawer = null, timer = 0, last = {};

function tokenOf(card, token, $) {
  const nm = card && card.name || '?';
  return $('span', { class: 'tok', style: `background:${(token && token.color) || hexOf(nm)}` }, (token && token.initial) || initialOf(nm));
}

function renderGame({ table: t, view, $ }) {
  const g = view.game, me = view.me, dm = g.dm || view.host, isDM = dm === me;
  const nameOf = u => (view.members.find(m => m.uid === u) || {}).name || 'Former player';
  const kids = [];
  /* tracker strip (the DM's projection) */
  if (g.proj && g.proj.rows.length) {
    kids.push($('div', { class: 'card' }, $('div', { class: 'between' }, $('h2', {}, `Round ${g.proj.round}`), $('span', { class: 'muted' }, 'Initiative')),
      ...g.proj.rows.map(r => $('div', { class: 'prow' + (r.active ? ' act' : '') },
        tokenOf({ name: r.name }, g.tokens['m:' + r.name], $),
        $('div', { class: 'nm' }, $('div', {}, r.name), r.conds && r.conds.length ? $('div', { class: 'st' }, r.conds.join(', ')) : null),
        r.hp ? $('span', { class: 'st' }, `${r.hp.cur}/${r.hp.max}`) : null, $('span', { class: 'band ' + r.band }, r.band)))));
  } else kids.push($('div', { class: 'card' }, $('p', { class: 'muted' }, isDM ? 'Add rows in the Log tab tracker; they appear here for players (hidden rows stay hidden).' : 'Waiting for the DM to start an encounter.')));
  /* party */
  const cards = Object.entries(g.cards);
  kids.push($('div', { class: 'card' }, $('h2', {}, 'Party'),
    cards.length ? cards.map(([u, c]) => $('div', { class: 'prow' + (c.away ? ' away' : '') }, tokenOf(c.card, c.token, $),
      $('div', { class: 'nm' }, $('div', {}, c.card.name || nameOf(u)), $('div', { class: 'st' }, `${nameOf(u)}${c.card.cls ? ' · ' + c.card.species + ' ' + c.card.cls + ' ' + c.card.level : ''}`),
        c.card.conds && c.card.conds.length ? $('div', { class: 'st' }, c.card.conds.join(', ')) : null),
      $('span', { class: 'st' }, `${c.card.hp ? 'HP ' + c.card.hp.cur + '/' + c.card.hp.max : ''}${c.card.ac != null ? ' · AC ' + c.card.ac : ''}${c.card.pp != null ? ' · PP ' + c.card.pp : ''}`))) : $('p', { class: 'muted' }, 'No characters shared yet.'),
    (() => { const chars = (pd() && pd().bag && pd().bag.characters) || [], cur = LS('pd.table.cid') || '';
      const sel = $('select', { 'aria-label': 'My character', onchange: () => { try { localStorage.setItem('pd.table.cid', sel.value); } catch {} last.card = ''; } }, $('option', { value: '' }, 'Share a character…'), ...chars.map(c => $('option', Object.assign({ value: c.id }, c.id === cur ? { selected: '' } : {}), c.name)));
      return sel; })()));
  /* requests */
  if (isDM) {
    if (g.reqs.length) kids.push($('div', { class: 'card' }, $('h2', {}, 'Requests'), ...g.reqs.map(r => $('div', { class: 'prow' }, $('div', { class: 'nm' }, $('div', {}, r.text), $('div', { class: 'st' }, nameOf(r.a))), $('button', { class: 'small', onclick: () => t.submit('g/reqdone', { id: r.id }) }, 'Done')))));
  } else {
    const inp = $('input', { type: 'text', placeholder: 'Ask the DM… (e.g. I deal 5 to Goblin 2)', maxlength: 120 });
    kids.push($('div', { class: 'card' }, inp, $('div', { class: 'row' }, $('button', { onclick: () => { if (inp.value.trim()) { t.submit('g/req', { text: inp.value.trim() }); inp.value = ''; } } }, 'Send to DM'))));
  }
  /* feed */
  kids.push($('div', { class: 'card' }, $('h2', {}, 'Rolls'), $('div', { class: 'feed' }, g.feed.length ? [...g.feed].reverse().slice(0, 30).map(e => $('div', {}, `${nameOf(e.a)} · ${e.label || e.notation}: `, $('b', {}, String(e.total)), e.detail ? ` (${e.detail})` : '')) : $('span', { class: 'muted' }, 'Nothing rolled yet.'))));
  kids.push($('p', { class: 'muted' }, `You are ${isDM ? 'the DM' : 'a player'}.`));
  return $('div', {}, ...kids.map(k => k));
}

/* poll the bag and publish what changed (JC-13: no hooks in the sheet or tracker code) */
function tick() {
  if (!table || !table.active) return;
  const v = table.view(); if (!v.ready || !pd() || !pd().bag) return;
  const bag = pd().bag, g = v.game, me = v.me, dm = g.dm || v.host;
  if (v.iAmHost && !g.dm) { table.submit('g/dm', { to: me }); return; }   // the creator becomes the DM (JC-8)
  const cid = LS('pd.table.cid'), ch = cid && (bag.characters || []).find(c => c.id === cid);
  if (ch) {
    const card = publicCard(ch, { ac: ch.ac, hp: ch.hp && { cur: ch.hp.cur ?? ch.hp.max, max: ch.hp.max }, conds: ch.conditions, pp: passivePerception(ch) }), sig = JSON.stringify(card);
    if (sig !== last.card) { last.card = sig; table.submit('g/card', { card }); if (!(g.cards[me] && g.cards[me].token)) table.submit('g/token', { token: { kind: 'disc', color: hexOf(card.name), initial: initialOf(card.name) } }); }
  }
  const log = bag.log || [];
  if (last.ts === undefined) last.ts = log.length ? log[log.length - 1].ts : Date.now();   // only rolls made after joining
  for (const e of log) if (e.ts > last.ts) { last.ts = e.ts; const r = publicRoll(e); if (r) table.submit('g/roll', { roll: { ...r, at: e.ts } }); }
  if (dm === me) { const I = bag.init || { rows: [] }, sig = JSON.stringify(projectTracker({ rows: I.rows, round: I.round, turn: I.turn })); if (sig !== last.proj) { last.proj = sig; table.submit('g/proj', { proj: JSON.parse(sig) }); } }
}

export function toggleTable(force) {
  if (!drawer) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = new URL('../../lib/game_table/src/table.css', import.meta.url).href; document.head.append(lk);
    drawer = document.createElement('div'); drawer.id = 'tabledrawer'; drawer.setAttribute('role', 'complementary'); drawer.setAttribute('aria-label', 'Table');
    const head = document.createElement('div'); head.className = 'tdhead'; head.innerHTML = '<b>Table</b>';
    const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Close'; x.className = 'gt'; x.onclick = () => toggleTable(false); head.append(x);
    const root = document.createElement('div'); drawer.append(head, root); document.body.append(drawer);
    const loop = /[?&]tablenet=loopback/.test(location.search);
    table = mountTable({ root, appId: 'pretty-dice', game, renderGame, net: loop ? openLoopbackRoom : undefined, base: location.origin + location.pathname });
    window.__pdTable = table;
    timer = setInterval(() => { tick(); const b = document.getElementById('partybtn'); if (b) { if (table.active) b.dataset.live = '1'; else delete b.dataset.live; } }, POLL_MS);
    drawer.hidden = false; return table;
  }
  drawer.hidden = force === undefined ? !drawer.hidden : !force; return table;
}
