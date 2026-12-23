/* v5.1 Table drawer (docs/design/v5.1-table.md): mounts the game_table library with the pretty-dice game, draws the party, the tracker strip, the roll feed and the DM's request inbox,
   and bridges the local bag to the table by polling (no edits in the sheet/tracker code). Loaded lazily from the Party button; hosted pages only. */
import { handsUp, HELD_OPS, PAUSED } from './pause.js';
import { bringBack } from './hppane.js';
import { mountTable } from '../../lib/game_table/src/ui.js';
import { openLoopbackRoom } from '../../lib/game_table/src/net-loopback.js';
import { game } from './pd-game.js';
import { renderExams } from './exam.js';
import { projectTracker, publicCard, publicRoll, rebuildTracker } from './project.js';
import { passivePerception, speedOf, initiativeBonus, deathOf } from '../characters.js';
import { acOf } from '../armor.js';
/** A character's public card. AC and speed come from the sheet's own sums with the rules pack (host().defenseOf), so armor and a shield in hand count (run 10 friction 003: the table worked AC out without the pack, and every shield and armor was skipped). */
const cardFor = ch => {
  let d = null; try { d = pd() && pd().defenseOf && pd().defenseOf(ch.id); } catch {}
  if (!d) { let ac = ch.ac; try { const a = (!ch.system || ch.system === '5e') && acOf(ch, null); if (a && Number.isFinite(a.ac)) ac = a.ac; } catch {} d = { ac, speed: speedOf(ch) }; }
  return publicCard(ch, { ac: d.ac, hp: ch.hp && { cur: ch.hp.cur ?? ch.hp.max, max: ch.hp.max }, conds: ch.conditions, pp: passivePerception(ch), speed: d.speed, init: initiativeBonus(ch) });
};
import { renderMap, refitMap, publishMap, revealDue, autoReveal, resolveDoors, bgWhisper, exportLocal, importLocal, loadLocal, hiddenRowsOf, clearLocal, syncRoom, monsterWithheld, noteWithheld, mapNote, creep, lurkRoll, lurkTick } from '../map/mappane.js';
import { renderSceneRoll, SCENE_CSS } from './scenepane.js';
import { renderEnc, renderFx, renderDoors, rollInitiative, tickEntry, tickTracker, autopilotOn } from './encpane.js';
import { renderXp, tickFx } from './xppane.js';
import { tickLoot } from './loot.js';
import { renderRest, renderRestOffer, renderHitDice, tickRest } from './restpane.js';
import { renderBurst, tickBurst, isBurst } from './burstpane.js';
import { renderTries } from './triespane.js';
import { dodgesSave } from './stance.js';
import { allySave, isAlly } from './npc.js';
import { damageRow } from './spellpane.js';
import { renderVote, renderAsk } from './votepane.js';
import { renderNow, stripNote } from './nowpane.js';
import { tickAllow, asksDM, changedLog } from './allowpane.js';
import { packSheets, takeSheets, sendHome } from './handover.js';
import { registerGuard } from './hands.js';
import { initials, lettersFor } from './initials.js';
import { loadStore, restoreSnap, captureNow, autoSnapshot, deleteSnap } from './snapctl.js';
import { stageNow } from './flow.js';
import { moreSections, moreOpen, plays, elsewhere } from './now.js';
import { tickBots, tickHits, takeOA, oaAttack, meOf, playTurn, entryOf } from './botrun.js';
import { showCover } from './passcover.js';
import { sheetName } from './sheetlink.js';
import { withIcon } from './classicon.js';
import { tickPops, forgetPops, showPops, POP_CSS } from './pops.js';
import { activeKey, tidOf } from './encounter.js';
import { targets as areaTargets } from '../map/template.js';
import { host } from './host.js';
import { deadTag, isGone } from './dead.js';
import { dmCall } from './allow.js';

const POLL_MS = 500;
const CSS = `
#tabledrawer{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);z-index:60;background:var(--gt-bg);color:var(--gt-fg);overflow:auto;padding:max(10px,env(safe-area-inset-top)) 10px 16px;border-left:1px solid var(--gt-line);box-shadow:-8px 0 24px #0008}
#tabledrawer .tdgrip{display:none}@media (min-width:841px){body.tableopen #app{width:max(min(100%,700px),calc(100% - min(var(--tablew,420px),90vw)))}#tabledrawer{width:min(var(--tablew,420px),90vw)}#tabledrawer .tdgrip{display:block;position:fixed;top:0;bottom:0;right:calc(min(var(--tablew,420px),90vw) - 5px);width:10px;z-index:9;cursor:col-resize;touch-action:none}#tabledrawer .tdgrip:hover,#tabledrawer .tdgrip:focus-visible,#tabledrawer .tdgrip.on{background:var(--gt-accent,#6aa5ff);opacity:.55;outline:none}}
#tabledrawer[hidden]{display:none}
@media (max-width:840px){body.tableopen:not(:has(#bagsheet:not([hidden]))) #undotoast{display:none}}   /* on a phone the table covers the page: a sheet's Undo bar would sit on the map (run 7 friction 021); it is back when the table closes */
@media(max-width:340px){#tabledrawer select{font-size:.85rem;padding-inline:4px}#tabledrawer .prow button.small{padding-inline:6px;font-size:.85rem}}#tabledrawer .mapstatus{min-height:4.5em;display:flow-root;scroll-margin:80px;position:sticky;bottom:0;z-index:3;pointer-events:none}#tabledrawer .mapstatus:not(:empty){background:var(--gt-card);border-radius:8px}#tabledrawer .mapstatus button{pointer-events:auto}@media (max-width:600px),(pointer:coarse){#tabledrawer input[type=checkbox]{width:22px;height:22px;vertical-align:middle}}#tabledrawer details.roster>summary{list-style:none;cursor:pointer;min-height:44px;display:flex;align-items:center}#tabledrawer details.roster>summary::-webkit-details-marker{display:none}#tabledrawer details.roster>summary>.between{display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px}#tabledrawer details.roster>summary::after{content:'\\25BE';margin-left:8px}#tabledrawer details.roster[open]>summary::after{content:'\\25B4'}
@media (max-width:600px),(pointer:coarse){#tabledrawer button,#tabledrawer select{min-height:44px}#tabledrawer button.small{padding:0 12px}#tabledrawer .row{gap:8px}}   /* phone touch targets (v5.3 friction F-7) */
#tabledrawer[data-mode=design]{--gt-bg:#241d10;border-left-color:#c8963c}#tabledrawer[data-mode=design] [data-now]{border-bottom-color:#c8963c}#tabledrawer [data-now] .modebadge{font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:11px}#tabledrawer[data-mode=design] [data-now] .modebadge{background:#c8963c;color:#1a1405}#tabledrawer[data-mode=play] [data-now] .modebadge{background:#2f6b4a;color:#fff}
#tabledrawer details.addbag>summary{display:flex;align-items:center;gap:8px;cursor:pointer}#tabledrawer details.addbag>summary .between{flex:1}#tabledrawer details.addbag>summary h2{margin:0}#tabledrawer details.addbag .botrow{flex-basis:100%}
#tabledrawer .nowmsg.tall{height:9.5em}#tabledrawer .nowmsg:has(.resedit){height:auto}#tabledrawer .askrow small{flex:1 1 100%}#tabledrawer .askrow input[type=number]{flex:0 0 5em;width:5em}#tabledrawer .askrow input[type=checkbox]{flex:none}#tabledrawer .resedit input[type=text]{flex:1 1 100%}
#tabledrawer .askrow{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;margin-bottom:4px}#tabledrawer .askrow>span{flex:1 1 100%}#tabledrawer .askrow input{flex:1 1 8em;min-width:0}#tabledrawer .askrow b{font-variant-numeric:tabular-nums}#tabledrawer .allowset .row select{flex:1 1 9em;width:auto;min-width:0}#tabledrawer .allowrow{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;margin:6px 0}#tabledrawer .allowrow b{grid-column:1/-1}#tabledrawer .allowrow select{width:100%;min-width:0}
#tabledrawer [data-now]{position:sticky;top:0;z-index:5;background:var(--gt-bg);border-bottom:1px solid var(--gt-line);padding:6px 0 8px;margin-bottom:8px}#tabledrawer .nowline{display:flex;align-items:center;gap:8px;min-height:44px}#tabledrawer .nowtext{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.25;overflow-wrap:anywhere;font-weight:600}#tabledrawer .nowcorner{flex:none;min-width:48px;min-height:44px;padding:0 12px;font-size:1rem}#tabledrawer .nowhand{margin-top:6px;align-items:center}#tabledrawer .nowhand span{flex:1}#tabledrawer .nowbtns{display:flex;gap:8px;margin-top:6px}#tabledrawer .nowbtns button{flex:1 1 0;min-height:44px}#tabledrawer .nowwait{margin-top:6px}#tabledrawer .nowmsg{height:5.6em;overflow-y:auto;overscroll-behavior:contain;margin:4px 0;line-height:1.4;font-size:.9rem}#tabledrawer .nowmsg p{margin:0}#tabledrawer .nowmsg:has(.nowlast.all){height:12em}#tabledrawer .mapstatus,#tabledrawer .card,#tabledrawer canvas,#tabledrawer details.more{scroll-margin-top:140px}   /* scrolled-to things must land below the sticky strip */
#tabledrawer details.more{border:1px solid var(--gt-line);border-radius:10px;margin:0 0 10px;padding:0 10px}#tabledrawer details.more>summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600}#tabledrawer details.more[open]>summary{border-bottom:1px solid var(--gt-line);margin-bottom:8px}#tabledrawer details.more .card{border:0;padding-left:0;padding-right:0}
#tabledrawer .tdhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#tabledrawer .lanbox{margin:0 0 8px;font-size:12px;color:var(--gt-mut)}#tabledrawer .lanbox input{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;font-size:16px}
#tabledrawer .tdhead b{font-size:14px;letter-spacing:.05em;text-transform:uppercase;color:var(--gt-mut)}
#tabledrawer .gt{display:grid;gap:10px}#tabledrawer .gt>*,#tabledrawer [data-now]{min-width:0}   /* a grid item's minimum is its widest unbreakable text: the strip's one-line text must not widen the drawer */
#tabledrawer .tok{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;font:700 12px/1 system-ui;color:#fff;text-shadow:0 1px 2px #0008;flex:none}
#tabledrawer .card{color:inherit;cursor:auto}
#tabledrawer .prow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gt-line)}
#tabledrawer [data-exams] .prow{flex-wrap:wrap}#tabledrawer [data-exams] .prow .nm,#tabledrawer [data-exams] .prow .row{flex:1 1 100%}#tabledrawer [data-exams] .row{flex-wrap:wrap}#tabledrawer [data-exams] select{flex:1 1 7.5em;min-width:7.5em}#tabledrawer [data-exams] input{flex:1 1 12em;min-width:0}
#tabledrawer .prow.fight{flex-wrap:wrap}#tabledrawer .prow.fight .nm{flex:1 1 60%}#tabledrawer .prow.fight select{flex:0 1 auto;width:auto;min-width:8.5em}#tabledrawer .prow [data-stance]{display:inline-block;width:auto;height:auto;white-space:nowrap}#tabledrawer .prow.away{opacity:.5}#tabledrawer .prow.act{background:#ffd16622;margin:0 -6px;padding:6px}
#tabledrawer .prow.fight{padding-inline:8px}#tabledrawer .prow.fight[data-bar]{--hpc:#3fae5a40;background:linear-gradient(90deg,var(--hpc) var(--hpf),transparent var(--hpf))}#tabledrawer .prow.fight[data-bar=half]{--hpc:#e0a02a55}#tabledrawer .prow.fight[data-bar=low]{--hpc:#e0483a66}#tabledrawer .prow.fight.act{box-shadow:inset 4px 0 0 #ffd166}#tabledrawer .prow.fight.act .nm{font-weight:700}#tabledrawer label.row.autopilot{display:flex;flex-wrap:nowrap;align-items:center;gap:8px}
#tabledrawer .prow .nm{flex:1;min-width:0;max-width:none;white-space:normal;overflow:visible;text-shadow:none;cursor:default}#tabledrawer .iconed{display:inline-flex;align-items:baseline;max-width:100%}#tabledrawer .cicon{flex:none;min-width:1.35em;margin-right:4px;text-align:center}#tabledrawer .iconed .namelink{text-align:left;min-width:0}#tabledrawer .prow .st{font-size:12px;color:var(--gt-mut)}#tabledrawer button.namelink{display:inline;min-height:0;padding:2px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}@media (max-width:840px){#tabledrawer button.namelink{display:inline-flex;align-items:center;min-height:40px;min-width:40px}}
#tabledrawer .band{font-size:11px;padding:1px 8px;border-radius:99px;background:#2b3140}
#tabledrawer .band.healthy{color:var(--gt-ok)}#tabledrawer .band.bloodied{color:#ffd166}#tabledrawer .band.critical{color:var(--gt-bad)}#tabledrawer .band.defeated{color:var(--gt-mut);text-decoration:line-through}
#tabledrawer .feed{font-size:14px;max-height:220px;overflow:auto}#tabledrawer .feed .undone{text-decoration:line-through;opacity:.65}#tabledrawer .feed div{padding:3px 0;border-bottom:1px solid var(--gt-line)}
#tabledrawer .chip{width:auto;height:auto;white-space:nowrap;font-size:11px;background:#33405e;border-radius:99px;padding:1px 7px;margin-left:4px}
#tabledrawer select{width:100%;font:inherit;color:inherit;background:var(--gt-ctl);border:1px solid var(--gt-line);border-radius:10px;padding:10px}
#partybtn[data-live]::after{content:'•';color:#6fcf97;margin-left:4px}`;

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const hexOf = s => { const h = hue(s), f = n => { const k = (n + h / 30) % 12, v = 0.5 - 0.25 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };   // HSL(h, .5, .5)
const initialOf = initials;
const pd = host;
const ec_idx = kids => Math.min(kids.length, 2);   // right after the board and the encounter card
const LS = k => { try { return localStorage.getItem(k); } catch { return null; } };

let table = null, drawer = null, timer = 0, last = {}, inbox = {secrets: [], offer: null};   // inbox: private whispers (not in the op log)
const applyInit = init => { const b = pd().bag; b.init = init; try { pd().save(); } catch {} try { if (typeof pd().renderLog === 'function') pd().renderLog(); } catch {} };


/** Resize a picked image to a small square data URL under the library's 12 KB token cap (JC-128): center-crop, 96 px, JPEG quality stepped down. */
export async function tokenImage(file) {
  const bmp = await createImageBitmap(file), side = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas');
  for (const px of [96, 72, 56]) {
    cv.width = cv.height = px; const x = cv.getContext('2d'); x.clearRect(0, 0, px, px);
    x.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, px, px);
    for (const q of [0.8, 0.6, 0.4]) { const u = cv.toDataURL('image/jpeg', q); if (u.length <= 12000) return u; }
  }
  return null;
}

function tokenOf(card, token, $) {
  if (token && token.img) return $('img', { class: 'tok', src: token.img, alt: '', style: 'object-fit:cover' });
  const nm = card && card.name || '?';
  return $('span', { class: 'tok', title: nm, style: `background:${(token && token.color) || hexOf(nm)}` }, lettersFor(nm, token && token.initial));
}

/* PD-347 R2: the drawer has five bands in every stage: the Now strip, the board, what needs this person, the stage card, and folded More sections.
   The person's open/closed choice for a More section holds until the stage changes (moreOpen in now.js); it lives in sessionStorage because the drawer is rebuilt on every op. */
const MORE_KEY = 'pd.table.more';
const loadMore = () => { try { return JSON.parse(sessionStorage.getItem(MORE_KEY) || '{}') || {}; } catch { return {}; } };
const saveMore = (id, stage, open) => { try { const m = loadMore(); m[id] = { stage, open }; sessionStorage.setItem(MORE_KEY, JSON.stringify(m)); } catch {} };
const MORE_TITLE = { party: 'Party', tools: 'Map tools', tracker: 'Log tab tracker', snaps: 'Snapshots', rolls: 'Rolls', device: 'This device' };
function assemble({ t, g, me, isDM, $, B, board, tools, nowOpts }) {
  const stage = stageNow(g), role = isDM ? 'dm' : 'player', saved = loadMore();
  const mode = g.enc ? 'play' : 'design'; if (drawer) drawer.dataset.mode = mode;   // design (setting the scene, no encounter running) and play look different, at all times
  const out = [renderNow({ table: t, g, me, isDM, $, opts: nowOpts })];
  if (board) { board.style.setProperty('--board-max', stage === 'party' || stage === 'scene' ? '70dvh' : '55dvh'); out.push(board); }
  if (board && isDM && tools.length) {   // the DM changes the map from the map: one tap opens Map tools and brings it into view (owner phone review: it was a scroll away)
    const h = board.querySelector('h2'), row = $('div', { class: 'between' });
    const edit = $('button', { class: 'small', 'aria-label': 'Edit map', title: 'Open Map tools: new map, sample, saved maps, picture, what players see', onclick: () => {
      saveMore('tools', stage, true); t.emit('state');
      setTimeout(() => { const d = document.querySelector('#tabledrawer details[data-more="tools"]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 80); } }, 'Edit map');
    const over = $('button', { class: 'small', 'aria-label': 'Start over', title: 'End the encounter and clear the map for everyone', onclick: () => { inbox.confirmOver = true; t.emit('state'); } }, 'Start over');
    if (h) { h.replaceWith(row); row.append(h, $('div', { class: 'row' }, edit, over)); }
    if (inbox.confirmOver) { const init = loadStore(t).initial;   // PD-348.10: Start over goes back to how the encounter started; with no start on record it clears the table
      const cc = $('div', { class: 'card', role: 'alertdialog', 'aria-label': 'Start over?', 'data-confirm-over': '' }, $('h2', {}, 'Start over?'),
        $('p', {}, init ? `Go back to how this encounter started (${init.pub.map ? init.pub.map.label || 'the map' : 'no map'}, ${Object.keys(init.pub.pos).length} tokens). Everything since is discarded, for everyone.` : 'No starting point is saved for this table, so this clears the encounter, the map, tokens and hidden monsters for everyone. Your saved maps and characters stay.'),
        $('div', { class: 'row' }, $('button', { onclick: () => { inbox.confirmOver = false; if (init) restoreSnap(t, g, init); else { t.submit('g/leave', {}); clearLocal(t); applyInit({ rows: [], turn: 0, round: 1 }); } t.emit('state'); } }, 'Start over'),
          $('button', { class: 'small', onclick: () => { inbox.confirmOver = false; t.emit('state'); } }, 'Cancel')));
      out.splice(1, 0, cc);   // right under the Now strip, not after the board where it looked like a dead button (run-1 F4)
      if (!inbox.overShown) { inbox.overShown = true; setTimeout(() => { try { cc.scrollIntoView({ block: 'nearest' }); } catch {} }, 60); } }
    else inbox.overShown = false;
  }
  out.push(...B.needs);
  if (stage === 'party') {   // the party is the stage card until a map exists; choosing a map is its last step
    { const c = B.party[0], h = c && c.querySelector && c.querySelector('h2'); if (h) h.textContent = 'Assemble party'; }   // the first card is the party; Add from my bag keeps its own name
    out.push(...B.party, ...B.held, ...B.stage);   // the scene card builds its own map (PD-450)
    if (tools.length) out.push($('div', { class: 'card', 'data-stage': 'party', 'data-key': 'maps' }, $('h2', {}, 'Or choose a map yourself'), ...tools));
  } else out.push(...B.stage);
  out.push(...B.ask);
  const secs = moreSections(g, role, stage);
  if (B.tracker.length && g.enc) secs.splice(Math.max(0, secs.findIndex(x => x.id === 'rolls')), 0, { id: 'tracker', open: false });   // until the Order list shows bands (R3), the tracker stays reachable during a table encounter
  const cards = Object.values(g.cards).filter(c => !c.away), bots = cards.filter(c => c.bot).length, last = g.feed[g.feed.length - 1];
  const nodes = { party: [...B.party, ...B.held], tools, tracker: B.tracker, snaps: B.snaps, rolls: B.rolls, device: B.device };
  if (role === 'dm' && g.map) nodes.snaps = [snapCard(t, g, $)];
  const sum = { party: `${cards.length}${bots ? ` (${bots} bot${bots === 1 ? '' : 's'})` : ''}`, tools: (g.map && g.map.label) || '', tracker: g.proj ? `Round ${g.proj.round}` : '', rolls: last ? `${last.label || last.notation}: ${last.total}${last.undone ? ' (undone)' : ''}` : '', device: '' };
  const more = [];
  for (const sec of secs) {
    const n = nodes[sec.id]; if (!n || !n.length) continue;
    more.push($('details', Object.assign({ class: 'more', 'data-more': sec.id, ontoggle: ev => saveMore(sec.id, stage, ev.target.open) }, moreOpen(sec.id, stage, sec.open, saved) ? { open: '' } : {}),
      $('summary', {}, $('span', {}, MORE_TITLE[sec.id]), sum[sec.id] ? $('span', { class: 'st' }, ' · ' + sum[sec.id]) : null), ...n));
  }
  return $('div', {}, ...out, ...more);
}

function renderGame({ table: t, view, $ }) {
  const g = view.game, me = view.me, dm = g.dm || view.host, isDM = dm === me;
  const nameOf = u => (view.members.find(m => m.uid === u) || {}).name || 'Former player';
  const kids = [], B = { tracker: [], needs: [], stage: [], party: [], held: [], rolls: [], device: [], ask: [] };   // PD-347 R2: every card goes into the band it belongs to; the bands are assembled at the end
  let board = null, tools = [];
  /* tracker strip (the DM's projection) */
  if (g.proj && g.proj.rows.length) {
    B.tracker.push($('div', { class: 'card' }, $('div', { class: 'between' }, $('h2', {}, `Round ${g.proj.round}`), $('span', { class: 'muted' }, 'Initiative')),
      ...g.proj.rows.map(r => $('div', { class: 'prow' + (r.active ? ' act' : '') },
        tokenOf({ name: r.name }, g.tokens['m:' + r.name], $),
        $('div', { class: 'nm' }, $('div', {}, r.name), r.conds && r.conds.length ? $('div', { class: 'st' }, r.conds.join(', ')) : null),
        r.hp ? $('span', { class: 'st' }, `${r.hp.cur}/${r.hp.max}`) : null, $('span', { class: 'band ' + r.band }, r.band)))));
  }   // no tracker rows: nothing to show (the old 'Add rows in the Log tab tracker' hint card is gone)
  { const mp = renderMap({ table: t, view, $, isDM, onChange: () => t.emit('state') }); board = mp.board; tools = mp.tools; }   // the board comes first: it is what a table looks at (F-8)
  { const fx = renderFx({ table: t, g, me, isDM, pd: pd(), $ }); if (fx) B.needs.push(fx); }
  { const xp = renderXp({ table: t, g, isDM, $ }); if (xp) B.needs.push(xp); }   // PD-360
  { const rc = renderRest({ table: t, g, isDM, $ }); if (rc) B.needs.push(rc); }   // PD-361
  { const hc = renderHitDice({ table: t, pd: pd(), $ }); if (hc) B.needs.push(hc); }   // PD-373
  { const ro = renderRestOffer({ table: t, g, isDM, $ }); if (ro) B.ask.push(ro); }
  { const bc = renderBurst({ table: t, g, isDM, pd: pd(), $ }); if (bc) B.needs.push(...bc); }   // PD-371
  { const tc = renderTries({ table: t, g, me, isDM, pd: pd(), $ }); if (tc) B.needs.push(tc); }   // PD-413
  { const vc = renderVote({ table: t, g, view, $ }); if (vc) B.needs.push(vc); }   // PD-362
  { const ex = renderExams({ table: t, g, me, isDM, pd: pd(), $ }); if (ex) B.needs.push(ex); }
  { const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || (((pd() && pd().bag && pd().bag.characters) || []).find(c => c.id === k.slice(2)) || {}).name || '?' : k.slice(2), mineKey = k => k[0] === 'c' && g.cards[me] && g.cards[me].card.cid === k.slice(2);
    const dy = Object.entries(g.dying || {}).filter(([k]) => isDM || mineKey(k));   // PD-353: death saves, stabilise
    if (dy.length) B.needs.push($('div', { class: 'card', 'data-pending': dy.some(([, x]) => x.st === 'dying' && x.due) ? '' : null, 'data-dying': '' }, $('h2', {}, 'Dying'), ...dy.map(([k, x]) => {
      const c = (entryOf(g, k) || [0, { bot: false, seat: false }])[1], auto = c.bot || (c.seat && !isDM), tally = `${x.s} success${x.s === 1 ? '' : 'es'}, ${x.f} failure${x.f === 1 ? '' : 's'}`;
      return $('div', { class: 'prow', 'data-dying-key': k }, $('div', { class: 'nm' }, x.st === 'stable' ? `${nameKey(k)} is stable (unconscious).` : x.st === 'dead' ? `${nameKey(k)} is dead.` : `${nameKey(k)} is dying: ${tally}.${x.due ? (auto ? ' Rolling…' : ' A death save is due.') : ' Next save on their turn.'}`),
        x.st === 'dying' ? $('div', { class: 'row' }, x.due && !auto ? $('button', { class: 'small primary', onclick: () => t.submit('g/dsave', { key: k, n: 1 + Math.floor(Math.random() * 20) }) }, 'Roll death save') : null, isDM ? $('button', { class: 'small', onclick: () => t.submit('g/stabilize', { key: k }) }, 'Stabilise') : null) : x.st === 'dead' && isDM ? $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => bringBack(t, t.view().game, k, pd()) }, 'Bring back to life')) : null);
    }))); }
  if (isDM && !g.enc && typeof (host() || {}).monsterPool === 'function') B.stage.push(renderSceneRoll({ table: t, g, $ }));   // PD-450
  { const ec = renderEnc({ table: t, g, me, isDM, $ }); if (ec) B.stage.push(ec); }
  { const dc = renderDoors({ table: t, g, me, isDM, $ }); if (dc) B.stage.push(dc); }
  /* spell areas (5.3e): who is hit, who has saved. Rolling goes through the 5.0 hook when it exists, never automatically (JC-138/139); until then the owner or DM marks pass/fail by hand */
  if (g.tpl.length) {
    const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
    const mineKey = k => k[0] === 'c' && g.cards[me] && g.cards[me].card.cid === k.slice(2);
    const hasRoll = typeof (pd() || {}).rollSave === 'function';
    const rollOne = async (e, k) => { try { const nm = k.slice(2); let r = isAlly(k) && e.dc ? allySave((g.npcs || {})[k], e.dc, dodgesSave(g, k, e.save)) : await pd().rollSave(nm, e.save, { dc: e.dc, ...(dodgesSave(g, k, e.save) ? { adv: true, why: 'dodging' } : {}) });
      if (r && !r.ok && k[0] === 'm' && /\s+\d+$/.test(nm)) r = await pd().rollSave(nm.replace(/\s+\d+$/, ''), e.save, { dc: e.dc });   // pack copies are "Goblin 1", "Goblin 2": roll as the base monster (run 6 P2)
      if (r && r.ok && typeof r.pass === 'boolean') { t.submit('g/tplsave', { id: e.id, key: k, ok: r.pass }); } else { inbox.hint = `Could not roll ${nameKey(k)}'s save${r && r.error ? ' (' + r.error + ')' : ''}; mark Saved or Failed by hand.`; t.emit('state'); } } catch (er) { inbox.hint = `Could not roll ${nameKey(k)}'s save; mark Saved or Failed by hand.`; t.emit('state'); } };
    B.needs.push(...g.tpl.map(e => $('div', Object.assign({ class: 'card', 'data-key': 'tpl:' + e.id }, e.save && e.hits.some(k => e.saves[k] === undefined) ? { 'data-pending': '' } : {}),
      $('div', { class: 'between' }, $('h2', {}, e.on ? `${e.spell || 'Spell'} on ${nameKey(e.on)}` : `${e.spell || 'Area'} · ${e.shape} ${e.size} ft`), $('span', { class: 'badge' }, e.save ? `${e.save.toUpperCase()}${!isDM && !(e.by && e.by[0] === 'c') ? ' save' : ` DC ${e.dc || '?'}`}` : 'no save')),
      $('p', { class: 'muted' }, `Placed by ${e.by ? nameKey(e.by) : 'the DM'}.`),
      ...(e.hits.length ? e.hits.map(k => { const st0 = e.saves[k], can = isDM || mineKey(k);
        return $('div', { class: 'row' }, $('span', { class: 'who' }, nameKey(k)), $('span', { class: 'badge' }, st0 === true ? 'saved' : st0 === false ? 'failed' : e.save ? 'pending' : 'hit'),
          ...(st0 === undefined && can && e.save ? [hasRoll ? $('button', { class: 'small', onclick: () => { inbox.hint = ''; rollOne(e, k); } }, 'Roll save') : null, $('button', { class: 'small', onclick: () => t.submit('g/tplsave', { id: e.id, key: k, ok: true }) }, 'Saved'), $('button', { class: 'small', onclick: () => t.submit('g/tplsave', { id: e.id, key: k, ok: false }) }, 'Failed')] : [])); }) : [$('p', { class: 'muted' }, 'Nobody is in the area.')]),
      isDM && hasRoll && e.save && e.hits.some(k => k[0] === 'm' && e.saves[k] === undefined) ? $('button', { onclick: async () => { inbox.hint = ''; for (const k of e.hits.filter(k => k[0] === 'm' && e.saves[k] === undefined)) await rollOne(e, k); } }, 'Roll all monster saves') : null,
      inbox.hint && isDM ? $('p', { class: 'muted', role: 'status' }, inbox.hint) : null,
      (isDM || e.a === me) ? $('div', { class: 'row' }, $('button', { class: 'small', 'aria-label': `Close ${e.spell || 'the area'}`, onclick: () => t.submit('g/tplclose', { id: e.id }) }, 'Close')) : null,
      ...(isDM ? (() => { const lm = loadLocal(t), hid = lm && lm.staged ? areaTargets(e, lm.staged) : []; return hid.length ? [$('p', { class: 'muted' }, `Also in this area, hidden from players and not tracked here: ${hid.map(nameKey).join(', ')}. Roll ${hid.length > 1 ? 'their' : 'its'} save yourself.`)] : []; })() : []),
      ...damageRow({ t, g, x: e, me, isDM, pd: pd(), $ }),
      isDM && !e.dmg && !isBurst(e) ? $('p', { class: 'muted' }, 'Apply damage in the tracker; the hits and saves are listed here.') : null)));
  }
  /* opportunity-attack prompts: the reactor's player and the DM; the game offers, never rolls (JC-131) */
  { const tidNow = tidOf(g);
    const mineKey = k => k[0] === 'c' && g.cards[me] && g.cards[me].card.cid === k.slice(2);
    const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
    const oaLabel = (k, mover) => { try { const a = pd() && (isDM || mineKey(k)) && oaAttack(g, k, pd(), mover); return a && a.label ? `Attack: ${String(a.label).replace(/\s*\(.*\)$/, '').slice(0, 20)}` : 'Attack'; } catch { return 'Attack'; } };   // says what will be rolled
    const mine = g.oa.filter(o => o.tid === tidNow && (isDM || mineKey(o.reactor)));
    if (mine.length) B.needs.push($('div', { class: 'card', 'data-pending': '' }, $('h2', {}, 'Opportunity attacks'), inbox.hint ? $('p', { class: 'muted' }, inbox.hint) : null, ...mine.map(o => $('div', { class: 'prow' }, $('div', { class: 'nm' }, `${nameKey(o.reactor)} can attack ${nameKey(o.mover)}`, isDM && elsewhere(g, me, o.reactor) ? $('div', { class: 'st' }, `${nameOf((entryOf(g, o.reactor) || [])[0])} decides`) : null),
      isDM && elsewhere(g, me, o.reactor) ? null : $('button', { class: 'small', onclick: () => {   // rolled against AC, damage applied, written to Recent events (run-5 friction 015)
        if (!takeOA(t, g, o, pd(), { say: n => { mapNote(n); if (isDM && g.enc) t.submit('g/elog', { text: n }); } })) { inbox.hint = 'Roll that attack on the sheet or tracker; the reaction is marked used.'; mapNote('Roll that attack on the sheet; the reaction is marked used.'); } } }, oaLabel(o.reactor, o.mover)),
      $('button', { class: 'small', onclick: () => t.submit('g/react', { id: o.id, take: false }) }, 'Pass'))))); }
  /* party: PD-348.14, two stable pieces. "The party" is who is in and who plays them; "Add from my bag" is what I can bring in. No dropdowns: rows with buttons, and a fold that remembers whether it is open. */
  const cards = Object.entries(g.cards);
  const allMine = (pd() && pd().bag && pd().bag.characters) || [], goneMine = c => isGone(g, 'c:' + c.id) || deathOf(c).dead;   // PD-441: dead at this table, or on the sheet
  const bagChars = [...allMine.filter(c => !goneMine(c)), ...allMine.filter(goneMine)], inParty = new Set(Object.values(g.cards).filter(c => !c.away).map(c => c.card.cid));
  const cardOf = ch => cardFor(ch);
  const playedBy = (u, c) => c.bot ? 'a bot' : c.seat ? 'the DM' : nameOf(u);
  B.party.push($('div', { class: 'card', 'data-party': '' }, $('h2', {}, 'The party'),
    cards.length ? cards.map(([u, c]) => $('div', { class: 'prow' + (c.away ? ' away' : '') }, tokenOf(c.card, c.token, $),
      $('div', { class: 'nm' }, $('div', {}, withIcon($, c.card.cls, isGone(g, 'c:' + c.card.cid), sheetName($, c.card.cid, (c.card.name || nameOf(u)) + deadTag(g, 'c:' + c.card.cid)))), $('div', { class: 'st' }, `${c.card.cls ? c.card.species + ' ' + c.card.cls + ' ' + c.card.level + ' · ' : ''}played by ${playedBy(u, c)}${c.away ? ' (away)' : ''}`),
        c.card.conds && c.card.conds.length ? $('div', { class: 'st' }, c.card.conds.join(', ')) : null,
        $('div', { class: 'st' }, `${c.card.hp ? 'HP ' + c.card.hp.cur + '/' + c.card.hp.max : ''}${c.card.ac != null ? ' · AC ' + c.card.ac : ''}${c.card.pp != null ? ' · PP ' + c.card.pp : ''}`)),
      (isDM || u === me) && !c.away ? $('label', { class: 'st', title: 'A bot plays this character (AFK)' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': `Bot plays ${c.card.name || 'this character'}`, onchange: ev => t.submit('g/autoplay', { cid: c.card.cid, on: ev.target.checked }) }, c.bot ? { checked: '' } : {})), ' bot') : null,
      isDM && c.seat ? $('button', { class: 'small', 'aria-label': `Remove ${c.card.name || 'this character'} from the party`, onclick: () => t.submit('g/unseat', { id: u }) }, 'Remove') : null)) : $('p', { class: 'muted' }, 'Nobody yet. Add someone from your bag below.'),
    (() => { const mine = g.cards[me]; if (!mine) return null;
      const f = $('input', { type: 'file', accept: 'image/*', hidden: '', 'aria-label': 'Token picture', onchange: async () => { const u = f.files[0] && await tokenImage(f.files[0]).catch(() => null); if (u) t.submit('g/token', { token: { ...(mine.token || {}), kind: (mine.token && mine.token.kind) || 'disc', img: u } }); else if (f.files[0]) alert('That picture could not be made small enough.'); } });
      return $('div', { class: 'row' }, f, $('button', { class: 'small', onclick: () => f.click() }, 'Token picture'), mine.token && mine.token.img ? $('button', { class: 'small', onclick: () => t.submit('g/token', { token: { kind: mine.token.kind || 'disc', color: mine.token.color, initial: mine.token.initial } }) }, 'Remove picture') : null); })()));
  if (pd() && typeof pd().randomCharacter === 'function') {   // PD-332/334/342: my characters, a creator round trip, quick random ones, and what the DM can seat
    const cur = LS('pd.table.cid') || '', botOn = LS('pd.table.newbot') !== '0';
    const offers = Object.entries(g.pool || {}).filter(([cid]) => !inParty.has(cid)).map(([cid, p]) => ({ cid, card: p.card, from: nameOf(p.a), dead: isGone(g, 'c:' + cid) })).sort((a, b) => a.dead - b.dead);
    const mineLocal = bagChars.filter(c => !inParty.has(c.id) && !(g.pool && g.pool[c.id])).map(c => ({ cid: c.id, card: cardOf(c), from: 'my bag' }));
    const botBox = isDM ? $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Played by a bot', onchange: ev => { try { localStorage.setItem('pd.table.newbot', ev.target.checked ? '1' : '0'); } catch {} } }, botOn ? { checked: '' } : {})) : null;
    const seat = c => t.submit('g/seat', { bot: botBox.checked, card: c.card, token: { kind: 'disc', color: hexOf(c.card.name), initial: initialOf(c.card.name) } });
    const line = c => `${c.card.species ? c.card.species + ' ' : ''}${c.card.class || c.card.cls || ''}${c.card.level ? ' ' + c.card.level : ''}`.trim();
    const off = dead => dead ? { disabled: '', title: 'Dead. Bring them back to life to play them again.' } : {};
    const bagRow = c => { const mineNow = cur === c.id, dead = goneMine(c);
      return $('div', { class: 'prow', 'data-bag': c.name }, $('div', { class: 'nm' }, $('div', {}, withIcon($, c.class || c.cls, dead, sheetName($, c.id, c.name + deadTag(g, 'c:' + c.id, dead)))), $('div', { class: 'st' }, `${[c.species, c.class || c.cls, c.level].filter(Boolean).join(' ')}`)),
        inParty.has(c.id) ? $('span', { class: 'st' }, 'in the party')
          : isDM ? $('button', { class: 'small', ...(dead ? {} : { 'data-bag-add': '' }), 'aria-label': `Add ${c.name} to the party`, ...off(dead), onclick: () => seat({ card: cardOf(c) }) }, 'Add')
          : mineNow ? $('span', { class: 'st' }, 'you play this one')
          : $('button', { class: 'small', 'aria-label': `Play ${c.name}`, ...off(dead), onclick: () => { try { localStorage.setItem('pd.table.cid', c.id); } catch {} last.card = ''; t.emit('state'); } }, 'Play')); };
    const offerRow = c => $('div', { class: 'prow', 'data-offer': c.card.name }, $('div', { class: 'nm' }, $('div', {}, withIcon($, c.card.cls, c.dead, c.card.name + deadTag(g, 'c:' + c.cid))), $('div', { class: 'st' }, `offered by ${c.from} · ${line(c)}`)),
      isDM ? $('button', { class: 'small', 'data-bag-add': '', 'aria-label': `Add ${c.card.name} to the party`, ...off(c.dead), onclick: () => seat(c) }, 'Add') : null);
    const mineRows = bagChars.map(c => $('div', { class: 'prow' }, $('div', { class: 'nm' }, withIcon($, c.class || c.cls, goneMine(c), sheetName($, c.id, c.name + deadTag(g, 'c:' + c.id, goneMine(c))))),
      $('label', { class: 'st', title: 'Offer this character to tables: the DM (or a bot seat) can use it here, and it is offered automatically whenever you join a table' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': `Offer ${c.name} to tables`, onchange: ev => { try { pd().setPublic(c.id, ev.target.checked); } catch {} ev.target.checked ? t.submit('g/share', { card: cardOf(c) }) : t.submit('g/unshare', { cid: c.id }); } }, (g.pool && g.pool[c.id]) || c.public ? { checked: '' } : off(goneMine(c)))), ' offer')));
    B.device.push($('div', { class: 'row' },
        $('button', { class: 'small', onclick: () => showCover('Pass the device') }, 'Hand-off cover'),
        $('label', { class: 'st' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Cover the screen after my turn', onchange: ev => { try { localStorage.setItem('pd.table.passafter', ev.target.checked ? '1' : '0'); } catch {} } }, LS('pd.table.passafter') === '1' ? { checked: '' } : {})), ' after my turn')));
    const open = (() => { try { const v = sessionStorage.getItem('pd.table.addbag'); return v === null ? !cards.some(([, c]) => !c.away) : v === '1'; } catch { return true; } })();   // open while nobody is in the party; after that it stays as the person left it
    B.party.push($('details', Object.assign({ class: 'card addbag', 'data-addbag': '', ontoggle: ev => { try { sessionStorage.setItem('pd.table.addbag', ev.target.open ? '1' : '0'); } catch {} } }, open ? { open: '' } : {}),
      $('summary', {}, $('div', { class: 'between' }, $('h2', {}, 'Add from my bag'), $('span', { class: 'st' }, `${bagChars.filter(c => !inParty.has(c.id) && !goneMine(c)).length + (isDM ? offers.filter(c => !c.dead).length : 0)}`))),
      $('div', { class: 'row' },
        typeof pd().newCharacter === 'function' ? $('button', { class: 'small', onclick: async () => { toggleTable(false); try { await pd().newCharacter(); } finally { toggleTable(true); } } }, 'New character') : null,
        $('button', { class: 'small', onclick: async () => { const id = await pd().randomCharacter(), ch = pd().bag.characters.find(c => c.id === id); last.made = `${ch ? ch.name : 'A character'} is in your bag.`; t.emit('state'); } }, 'Random character'),
        isDM ? $('label', { class: 'st botrow' }, botBox, ' new ones are played by a bot') : null),
      last.made ? $('p', { class: 'muted', role: 'status', 'data-made': '' }, last.made) : null,   // said here, not under the board: that note scrolls the panel up to itself (PD-440)
      bagChars.length ? bagChars.map(bagRow) : $('p', { class: 'muted' }, 'Your bag has no characters yet. Make one above.'),
      isDM && offers.length ? $('div', {}, $('div', { class: 'st' }, 'Offered by players'), ...offers.map(offerRow)) : null,
      bagChars.length ? $('details', Object.assign({ class: 'mychars', ontoggle: ev => { try { sessionStorage.setItem('pd.table.sharing', ev.target.open ? '1' : '0'); } catch {} } }, (() => { try { return sessionStorage.getItem('pd.table.sharing') === '1'; } catch { return false; } })() ? { open: '' } : {}), $('summary', {}, $('span', {}, 'Sharing')), ...mineRows) : null));
  }
  /* my character is held by someone else: ask the DM */
  { const want = LS('pd.table.cid'), mine = g.cards[me], held = want && Object.entries(g.cards).find(([u, c]) => u !== me && !c.away && c.card.cid === want);
    if (held && !(mine && mine.card.cid === want)) B.held.push($('div', { class: 'card' }, $('p', { class: 'muted' }, `${held[1].card.name} is already played by ${nameOf(held[0])} on another device.`),
      g.claims.some(c => c.a === me && c.cid === want) ? $('p', {}, 'Waiting for the DM to confirm…') : $('button', { onclick: () => t.submit('g/claim', { cid: want }) }, 'Ask the DM to move it here'))); }
  if (inbox.offer) B.needs.push($('div', { class: 'card', 'data-pending': '' }, $('p', {}, `${nameOf(inbox.offer.from)} wants to hand you the DM role, with the tracker.`),
    $('div', { class: 'row' }, $('button', { onclick: () => { const o = inbox.offer; inbox.offer = null; applyInit(o.init); importLocal(t, o.map); takeSheets(t, t.view().game, o.sheets, pd()); t.whisper(o.from, { t: 'ack' }); t.emit('state'); } }, 'Accept'), $('button', { class: 'small', onclick: () => { inbox.offer = null; t.emit('state'); } }, 'Decline'))));
  if (!isDM && g.restored && inbox.seenRestore !== g.restored.at) B.needs.push($('div', { class: 'card', 'data-pending': '', 'data-restored': '', role: 'status' }, $('p', {}, `The DM put the table back to "${g.restored.label}".`), $('button', { class: 'small', onclick: () => { inbox.seenRestore = g.restored.at; t.emit('state'); } }, 'OK')));
  /* requests */
  if (isDM) {
    if (g.claims.length) B.needs.push($('div', { class: 'card', 'data-pending': '' }, $('h2', {}, 'Character claims'), ...g.claims.map(c => $('div', { class: 'prow' }, $('div', { class: 'nm' }, $('div', {}, `${nameOf(c.a)} asks to play ${(g.cards[c.holder] && g.cards[c.holder].card.name) || 'a character'}`), $('div', { class: 'st' }, `now on ${nameOf(c.holder)}'s device`)),
      $('button', { class: 'small', onclick: () => t.submit('g/claimdone', { id: c.id, ok: true }) }, 'Move'), $('button', { class: 'small', onclick: () => t.submit('g/claimdone', { id: c.id, ok: false }) }, 'No')))));
    { const cl = changedLog($); if (cl) B.rolls.push(cl); }   // PD-425
    if (inbox.secrets.length) B.rolls.push($('div', { class: 'card' }, $('h2', {}, 'Secret rolls'), ...inbox.secrets.slice(-10).reverse().map(r => $('div', { class: 'prow' }, $('div', { class: 'nm' }, `${r.who} · ${r.roll.label || r.roll.notation}: `, $('b', {}, String(r.roll.total)), r.roll.detail ? ` (${r.roll.detail})` : '')))));
    const others = view.members.filter(m => !m.me && m.online);
    const bagInit = pd() && pd().bag && pd().bag.init;
    if (g.proj && g.proj.rows.length && !(bagInit && bagInit.rows && bagInit.rows.length)) B.device.push($('div', { class: 'card' }, $('p', { class: 'muted' }, 'This device has no tracker, but the table shows an encounter.'),
      $('button', { onclick: () => { applyInit(rebuildTracker(g.proj)); last.proj = ''; } }, 'Rebuild from table'), $('p', { class: 'muted' }, 'Approximate: monsters shown only as a band get a ≈band tag and no HP.')));
    if (others.length) {   // the drawer is rebuilt on every op, so the chosen person is kept in inbox.handTo (a redraw between choosing and tapping used to blank the select and the tap did nothing)
      const sel = $('select', { 'aria-label': 'Hand over DM role', onchange: () => { inbox.handTo = sel.value; inbox.handNote = ''; } }, $('option', { value: '' }, 'Hand over the DM role to…'), ...others.map(m => $('option', Object.assign({ value: m.uid }, m.uid === inbox.handTo ? { selected: '' } : {}), m.name)));
      const send = to => { if (!to) { inbox.handNote = 'Choose who gets the DM role first.'; t.emit('state'); return; }
        const ok = t.whisper(to, { t: 'offer', map: exportLocal(t), sheets: packSheets(t, t.view().game, pd()), init: (pd().bag.init) || { rows: [], turn: 0, round: 1 } });
        if (ok) { inbox.pendingTo = to; inbox.handNote = ''; } else inbox.handNote = `${nameOf(to)} is not reachable right now, so nothing was sent. Try again in a moment.`;
        t.emit('state'); };
      B.device.push($('div', { class: 'card' }, sel, $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => send(sel.value || inbox.handTo) }, 'Hand over')),
        inbox.handNote ? $('p', { class: 'muted', role: 'status', 'data-hand-note': '' }, inbox.handNote) : null,
        inbox.pendingTo ? $('div', { class: 'row' }, $('p', { class: 'muted' }, `Waiting for ${nameOf(inbox.pendingTo)} to accept…`), $('button', { class: 'small', onclick: () => send(inbox.pendingTo) }, 'Send again')) : null)); }
  }
  if (isDM) {
    if (g.reqs.length) B.needs.push($('div', { class: 'card', 'data-pending': '' }, $('h2', {}, 'Requests'), ...g.reqs.map(r => $('div', { class: 'prow' }, $('div', { class: 'nm' }, $('div', {}, r.text), $('div', { class: 'st' }, nameOf(r.a))), $('button', { class: 'small', onclick: () => t.submit('g/reqdone', { id: r.id }) }, 'Done')))));
  } else {
    const inp = $('input', { type: 'text', 'data-keep': 'askdm', placeholder: 'Ask the DM… (e.g. I deal 5 to Goblin 2)', maxlength: 120 });
    B.ask.push($('div', { class: 'card' }, inp, $('div', { class: 'row' }, $('button', { onclick: () => { const text = inp.value.trim(); inp.value = ''; if (text) t.submit('g/req', { text }); } }, 'Send to DM'))));
  }
  { const ak = renderAsk({ table: t, g, view, $ }); if (ak) B.ask.push(ak); }   // PD-362: after Ask the DM, which tests and habits find as the first text box
  /* feed */
  B.rolls.push($('div', { class: 'card' }, $('h2', {}, 'Rolls'), $('div', { class: 'feed' }, g.feed.length ? [...g.feed].reverse().slice(0, 30).map(e => $('div', e.undone ? { class: 'undone' } : {}, e.undone ? $('b', {}, 'Undone ') : null, `${nameOf(e.a)} · ${e.label || e.notation}: `, $('b', {}, String(e.total)), e.detail ? ` (${e.detail})` : '')) : $('span', { class: 'muted' }, 'Nothing rolled yet.'))));
  return assemble({ t, g, me, isDM, $, view, B, board, tools, nowOpts: { autoMon: autopilotOn(g), offer: !!inbox.offer, memberName: nameOf, say: (n, own) => { mapNote(n); if (isDM && g.enc && !own) t.submit('g/elog', { text: n }); } } });
}

function wireWhispers(table) {
  table.game.leaveHandoff = (tb, to) => { if (tb.whisper(to, { t: 'offer', map: exportLocal(tb), sheets: packSheets(tb, tb.view().game, pd()), init: (pd().bag.init) || { rows: [], turn: 0, round: 1 } })) { inbox.pendingTo = to; inbox.leaveAfter = to; tb.emit('state'); } else throw new Error('they are not reachable'); };   // the Leave flow's automatic hand-over (PD-348): the same offer as More > This device, and the DM leaves on the ack
  table.on('refused', ({ k }) => { const v = table.view(), g = v.game; if (g && g.halt && v.me !== (g.dm || v.host) && HELD_OPS.has(k)) stripNote(table, PAUSED); });   // P17-2: nothing done while paused is dropped without a word
  table.on('whisper', (from, d) => {
    if (!d || typeof d !== 'object') return;
    const v2 = table.view(), who = (v2.members.find(m => m.uid === from) || {}).name || 'Player', dm2 = v2.game.dm || v2.host;
    if (d.t === 'bgreq' || d.t === 'bg') { bgWhisper(table, from, d, dm2, v2.me); return; }
    if (d.t === 'secret' && dm2 === v2.me) { const roll = publicRoll({ ...d.roll, secret: false }) || {}; inbox.secrets.push({ who, roll }); stripNote(table, `${who} rolled in secret: ${roll.total}${roll.label ? ` (${roll.label})` : ''}. It is kept under Rolls.`); }   // only the DM keeps these
    else if (d.t === 'offer' && from === dm2 && d.init && Array.isArray(d.init.rows)) inbox.offer = { from, init: d.init, map: d.map, sheets: d.sheets };
    else if (d.t === 'ack' && inbox.pendingTo === from && dm2 === v2.me) { inbox.pendingTo = null; table.submit('g/dm', { to: from }); if (inbox.leaveAfter === from) { inbox.leaveAfter = null; setTimeout(() => table.leave(), 400); } }   // the leave flow: go once the new DM has the role
    table.emit('state');
  });
}

/** PD-348.10 S3: the DM's Snapshots card: take one now, and put the table back to the start, a snapshot, or the final state (asks first: it rewinds everyone). */
function snapCard(t, g, $) {
  const st = loadStore(t), time = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ask = inbox.confirmSnap;
  const row = (s, kind, del) => $('div', { class: 'prow', 'data-snap': kind }, $('div', { class: 'nm' }, $('div', {}, s.label), $('div', { class: 'st' }, `${kind === 'initial' ? 'Start of the encounter' : kind === 'final' ? 'Final state' : s.auto ? 'Automatic' : 'Snapshot'} · ${time(s.at)}`)),
    $('button', { class: 'small', onclick: () => { inbox.confirmSnap = s.at; t.emit('state'); } }, 'Restore'), del ? $('button', { class: 'small', 'aria-label': 'Delete snapshot', onclick: () => { deleteSnap(t, s.at); t.emit('state'); } }, 'Delete') : null);
  const all = [st.initial, ...st.snaps, st.final].filter(Boolean), target = ask && all.find(x => x.at === ask);
  const inp = $('input', { type: 'text', 'aria-label': 'Snapshot label', 'data-keep': 'snaplabel', placeholder: 'Label (optional)', maxlength: '40' });
  return $('div', { class: 'card', 'data-snaps': '' },
    $('div', { class: 'row' }, inp, $('button', { onclick: () => { const label = inp.value.trim(); inp.value = ''; captureNow(t, g, 'snap', label || undefined); t.emit('state'); } }, 'Snapshot now')),
    target ? $('div', { class: 'card', role: 'alertdialog', 'aria-label': 'Restore?', 'data-confirm-snap': '' }, $('h2', {}, 'Restore this?'),
      $('p', {}, `Put the table back to "${target.label}": map, tokens, turn, loot and hidden monsters, and each character's HP, spell slots, resources and weapons in hand. Play since then is discarded, for everyone.${Object.keys(target.party || {}).some(c => !(target.sheets || {})[c]) ? ' For characters on other devices, or in older snapshots, only HP comes back.' : ''}`),
      $('div', { class: 'row' }, $('button', { onclick: () => { inbox.confirmSnap = null; restoreSnap(t, g, target); t.emit('state'); } }, 'Restore'), $('button', { class: 'small', onclick: () => { inbox.confirmSnap = null; t.emit('state'); } }, 'Cancel'))) : null,
    st.initial ? row(st.initial, 'initial') : null, ...st.snaps.slice().reverse().map(x => row(x, 'snap', true)), st.final ? row(st.final, 'final') : null,
    all.length ? null : $('p', { class: 'muted' }, 'Nothing saved yet. Start encounter saves the beginning; a snapshot is saved at the start of every combat round.'));
}

/* a sheet roll taken back with Undo is marked on the table too (run 7: the table never heard of it) */
window.addEventListener('pd:undone', e => { if (table && table.active) for (const at of (e.detail && e.detail.ats) || []) table.submit('g/unroll', { at }); });
/** Who rolled what, for a roll made from a character: "Vex · Perception". Other rolls keep their notation (a DM's set name could give away a hidden monster). */
const rollLabel = (bag, e) => { const c = e.character && (bag.characters || []).find(x => x.id === e.character); return c ? [c.name, e.set && String(e.set).split(' · ')[0]].filter(Boolean).join(' · ') : e.label || (/ save$/.test(e.set || '') ? String(e.set) : undefined); };   // a monster's save has its name; the bonus stays in the DM's own log (run 16, 007)
/* poll the bag and publish what changed (JC-13: no hooks in the sheet or tracker code) */
const isDMnow = () => { const v = table.view(); return v.me === (v.game.dm || v.host); };
function tick() {
  if (!table || !table.active) return;
  syncRoom(table);
  { const pb = document.getElementById('partybtn'), want = table.active ? (table.view().ready && isDMnow() && handsUp(table.view().game).length ? 'Table ✋' : table.view().ready && isDMnow() && asksDM(table.view()) ? 'Table !' : 'Table') : 'Start game'; if (pb && pb.textContent !== want) pb.textContent = want; }   // once a game exists the button is the way back to it (run-4 R4-4)
  const v = table.view(); if (!v.ready || !pd() || !pd().bag) return;
  const bag = pd().bag, g = v.game, me = v.me, dm = g.dm || v.host;
  try { registerGuard(table, pd()); } catch (e) { console.warn('hand guard', e); }   // PD-365: the sheet follows the table's weapon rule during that character's fight
  if (pd().refreshSheet && pd().handsOf) { const sig = JSON.stringify(Object.values(g.cards).filter(c => (bag.characters || []).some(x => x.id === c.card.cid)).map(c => (pd().handsOf(c.card.cid) || []).map(h => h.id + h.state))); if (last.hands !== undefined && sig !== last.hands) pd().refreshSheet(); last.hands = sig; }   // PD-370: an open sheet shows a weapon drawn or dropped at the table at once
  if (v.iAmHost && !g.dm) { table.submit('g/dm', { to: me }); return; }   // the creator becomes the DM (JC-8)
  const cid = LS('pd.table.cid'), ch = cid && (bag.characters || []).find(c => c.id === cid);
  if (ch) {
    const mine = g.cards[me], busy = Object.entries(g.cards).some(([u, c]) => u !== me && !c.away && c.card.cid === cid);
    if (!busy && !(mine && mine.card.cid === cid && !mine.away)) last.card = '';   // the character was freed for us (leave or DM-granted claim): publish again
    const card = cardFor(ch), sig = JSON.stringify(card);
    if (sig !== last.card) { last.card = sig; table.submit('g/card', { card }); if (!(g.cards[me] && g.cards[me].token)) table.submit('g/token', { token: { kind: 'disc', color: hexOf(card.name), initial: initialOf(card.name) } }); }
  }
  for (const c of bag.characters || []) if (c.public && !(g.pool && g.pool[c.id]) && !Object.values(g.cards).some(x => !x.away && x.card.cid === c.id) && !(last.shared || (last.shared = {}))[c.id]) { last.shared[c.id] = 1; table.submit('g/share', { card: cardFor(c) }); }   // PD-332: public characters offer themselves on joining
  const log = bag.log || [];
  if (last.ts === undefined) last.ts = log.length ? log[log.length - 1].ts : Date.now();   // only rolls made after joining
  for (const e of log) if (e.ts > last.ts) { last.ts = e.ts; const r = publicRoll({ ...e, label: rollLabel(bag, e) }); if (r) table.submit('g/roll', { roll: { ...r, at: e.ts } }); else if (e.secret && dm !== me) { const sr = publicRoll({ ...e, label: rollLabel(bag, e), secret: false }); if (sr) stripNote(table, table.whisper(dm, { t: 'secret', roll: sr }) ? 'Your secret roll went to the DM only.' : 'The DM cannot be reached: your secret roll was not sent.'); } }   // a secret roll goes to the DM only (JC-117)
  { const ak = activeKey(g), prev = last.active; last.active = ak;
    if (ak && ak !== prev && ak[0] === 'c' && pd().playAs && plays(g, ak, me, { isDM: dm === me }) === 'me') pd().playAs(ak.slice(2));   // R4-3: the Sheet tab shows whose turn it is, when I play them   // PD-342 E4: after my turn, cover the screen for the next person (opt-in: 'Pass the device after my turn')
    if (prev && ak !== prev && LS('pd.table.passafter') === '1' && g.cards[me] && prev === 'c:' + g.cards[me].card.cid) showCover(`Pass the device${ak ? ': ' + (ak[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === ak.slice(2)) || {}).card || {}).name || '' : ak.slice(2)) + ' is up' : ''}`); }
  tickAllow(table, g, me, dm === me);   // PD-425
  tickHits(table, g, dm === me, pd());   // P17-1
  tickBots(table, g, pd(), last.bots = last.bots || {}, { autoMonsters: autopilotOn(g), mat: !(table.view().members || []).some(m => !m.me && m.online), creep: (g1, k) => creep(table, g1, k), rolled: k => lurkRoll(table.view().game, k), say: (n, own) => { mapNote(n, { quiet: true }); if (dm === me && g.enc && !own) table.submit('g/elog', { text: n }); } });   // PD-342: a character flagged as bot-played is played by the device that holds it (its player's, or the DM's for a seat); the DM device plays monsters
  if (!g.halt) tickBurst(table, g, dm === me, pd());   // PD-371
  tickFx(table, g, me, dm === me, pd()); tickRest(table, g, me, dm === me, pd()); tickLoot(table, g, me, dm === me, pd());   // PD-360: XP for characters this device holds without a person
  if (dm === me && !g.halt && g.enc && g.enc.phase === 'free' && g.enc.queue.length && !dmCall(g, dm) && LS('pd.table.autorelease') !== '0') {   // PD-342: a bot's queued move is released for the DM (a person's is the DM's to release)
    const q = g.enc.queue.find(x => !x.hold && (!g.allow || x.a === dm || Object.values(g.cards).some(c => !c.away && c.bot && 'c:' + c.card.cid === x.key))) || g.enc.queue[0], e = Object.values(g.cards).find(c => !c.away && 'c:' + c.card.cid === q.key);
    if (e && (e.bot || (g.allow && q.a === dm)) && last.rel !== q.id) { last.rel = q.id; setTimeout(() => { try { const cur = table.view().game; if (cur.enc && cur.enc.queue.some(x => x.id === q.id)) table.submit('g/qgo', { id: q.id }); } catch {} }, 600); }
  }
  sendHome(table, dm === me, pd());   // the bots' sheets that came with the DM role go when it does (P29-3)
  if (dm === me) for (const [id, c] of Object.entries(g.cards)) if (c.seat && !c.away) {   // run-1 F5: a seat held by this device is republished when its HP or conditions change, so the table, the strip and snapshots see them (they were frozen at the moment of seating)
    const ch = (bag.characters || []).find(x => x.id === c.card.cid); if (!ch) continue;
    const card = cardFor(ch), sg = JSON.stringify(card), sl = last.seatSig || (last.seatSig = {});
    if (sl[id] !== sg) { const first = sl[id] === undefined; sl[id] = sg; const key3 = x => JSON.stringify([x.hp, x.ac, x.speed, x.init]); if (!first || key3(c.card) !== key3(card)) table.submit('g/seat', { bot: !!c.bot, card, token: c.token }); }
  }
  if (dm === me) { tickTracker(table, g); tickEntry(table, g); const rk = g.enc && g.enc.phase === 'combat' ? g.enc.round : 0; if (rk && rk !== last.autoRound) { last.autoRound = rk; try { autoSnapshot(table, g); } catch {} } else if (!rk) last.autoRound = 0; }
  if (dm === me) tickPops(table, g, pd()); else forgetPops();
  showPops(table, g, dm === me);
  if (dm === me && resolveDoors(table, g)) table.emit('state');   // PD-346: doors opened, closed, unlocked or found
  if (dm === me && autoReveal(table, g)) table.emit('state');   // PD-345: sight reveals the map first, then what stood in it
  if (dm === me && lurkTick(table, g, { auto: autopilotOn(g) })) table.emit('state');   // PD-348.23: monsters out of the party's sight live on this device only
  if (dm === me) revealDue(table, g);   // PD-342: hidden monsters, rewards and captives join the board when their cell is revealed
  if (dm === me && g.enc && g.enc.phase === 'rolling') { if (!last.rolling) { last.rolling = true; table.submit('g/init', { rolls: rollInitiative(g) }); } } else last.rolling = false;   // PD-342: a visible monster starts initiative by itself
  if (dm === me) { publishMap(table, g); const I = bag.init || { rows: [] }, hr = hiddenRowsOf(), wn = noteWithheld((I.rows || []).filter(r => monsterWithheld(g, r)).length), sig = JSON.stringify(projectTracker({ rows: (I.rows || []).map(r => hr.includes(r.name) || monsterWithheld(g, r) ? { ...r, vis: 'hidden' } : r), round: I.round, turn: I.turn })); const rows = JSON.parse(sig).rows.length; if (rows) last.hadRows = true; if (sig !== last.proj && (rows || last.hadRows)) { last.proj = sig; table.submit('g/proj', { proj: JSON.parse(sig) }); } }   // a new DM device with an empty tracker must not wipe the table's last projection: it offers Rebuild instead
}

// Invite links must not point at localhost: a phone cannot reach it. The browser cannot learn the PC's LAN address, so the DM types it once (host:port, e.g. 192.168.1.20:8123) and it is remembered.
export const isLocalHost = h => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1)$/.test(h);
export function inviteBase(loc = location, saved = '') {
  const lan = String(saved || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (isLocalHost(loc.hostname) && /^[\w.-]+(:\d+)?$/.test(lan)) return loc.protocol + '//' + lan + loc.pathname;
  return loc.origin + loc.pathname;
}
const LAN_KEY = 'pd.table.lan';
const savedLan = () => { try { const m = /[?&]lan=([^&]+)/.exec(location.search); if (m) localStorage.setItem(LAN_KEY, decodeURIComponent(m[1])); return localStorage.getItem(LAN_KEY) || ''; } catch { return ''; } };

const WIDTH_KEY = 'pd.table.width', clampW = w => Math.round(Math.max(320, Math.min(innerWidth * 0.9, w)));
/** Desktop: the left edge of the pane drags to make it wider or narrower; arrow keys do the same, a double click goes back to the usual width. Kept on this device. */
function widthGrip(d) {
  const grip = document.createElement('div'); grip.className = 'tdgrip'; grip.tabIndex = 0; grip.title = 'Drag to resize; double-click for the usual width';
  for (const [k, v] of Object.entries({ role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the table pane', 'aria-valuemin': 320 })) grip.setAttribute(k, v);
  let w = 420; const show = n => { w = clampW(n); document.documentElement.style.setProperty('--tablew', w + 'px'); grip.setAttribute('aria-valuenow', w); grip.setAttribute('aria-valuemax', clampW(1e5)); };
  const done = () => { try { localStorage.setItem(WIDTH_KEY, String(w)); } catch {} refitMap(); if (table && table.active) table.emit('state'); };
  { let n = 420; try { n = +localStorage.getItem(WIDTH_KEY) || 420; } catch {} show(n); }
  let from = null;
  grip.onpointerdown = e => { if (e.button) return; e.preventDefault(); from = { x: e.clientX, w: d.getBoundingClientRect().width }; grip.setPointerCapture(e.pointerId); grip.classList.add('on'); };
  grip.onpointermove = e => { if (from) show(from.w + from.x - e.clientX); };
  grip.onpointerup = grip.onpointercancel = e => { if (!from) return; const moved = e.clientX !== from.x; from = null; grip.classList.remove('on'); if (moved) done(); };
  grip.ondblclick = () => { show(420); done(); };
  grip.onkeydown = e => { const n = { ArrowLeft: 40, ArrowRight: -40 }[e.key]; if (n) { e.preventDefault(); show(w + n); done(); } };
  return grip;
}
export function toggleTable(force) {
  if (!drawer) {
    const st = document.createElement('style'); st.textContent = CSS + POP_CSS + SCENE_CSS; document.head.append(st);
    const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = new URL('../../lib/game_table/src/table.css', import.meta.url).href; document.head.append(lk);
    drawer = document.createElement('div'); drawer.id = 'tabledrawer'; drawer.setAttribute('role', 'complementary'); drawer.setAttribute('aria-label', 'Table');
    const head = document.createElement('div'); head.className = 'tdhead'; head.innerHTML = '<b>Table</b>';
    const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Close'; x.setAttribute('aria-label', 'Close the table'); x.className = 'gt'; x.onclick = () => toggleTable(false); head.append(x);
    const root = document.createElement('div'); drawer.append(head, widthGrip(drawer));
    if (isLocalHost(location.hostname)) {   // invite links built from localhost do not work on other devices
      const box = document.createElement('div'); box.className = 'lanbox'; box.dataset.lan = '1';
      const lab = document.createElement('label'); lab.textContent = 'Invite link address (this page is on localhost; phones need your PC\u2019s LAN address, e.g. 192.168.1.20:' + (location.port || '80') + ')';
      const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = '192.168.1.20:' + (location.port || '80'); inp.value = savedLan(); inp.setAttribute('aria-label', 'LAN address for invite links');
      inp.onchange = () => { try { localStorage.setItem(LAN_KEY, inp.value.trim()); } catch {} if (table) table.base = inviteBase(location, inp.value); };
      lab.append(inp); box.append(lab); drawer.append(box);
    }
    const menu = document.createElement('div'); menu.className = 'startmenu'; menu.style.cssText = 'display:grid;gap:8px;margin:0 0 12px';   // PD-342 E0: Start game -> Just me | Table (New | Join)
    const mk = (label, sub, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.dataset.start = label; b.innerHTML = `<b></b><br><small></small>`; b.querySelector('b').textContent = label; b.querySelector('small').textContent = sub; b.onclick = fn; return b; };
    const lobbyBtn = txt => [...root.querySelectorAll('button')].find(b => b.textContent.trim() === txt);
    menu.append(mk('Just me', 'Set up and play a scene on this device, no invites', async () => { drawer.solo = true; let n = ''; try { n = localStorage.getItem('game_table/name') || ''; } catch {} try { await table.start(n.trim() || 'Me'); } catch (e) { console.warn(e); } }),
      mk('New table', 'Invite other players to your table', () => { const b = lobbyBtn('Start table'); if (b) b.click(); }),
      mk('Join a table', 'Paste or scan an invite', () => { const b = lobbyBtn('Join table'); if (b) b.click(); }));
    drawer.append(menu); drawer.menu = menu;
    drawer.append(root); document.body.append(drawer);
    const loop = /[?&]tablenet=loopback/.test(location.search);
    table = mountTable({ root, appId: 'pretty-dice', game, renderGame, net: loop ? openLoopbackRoom : undefined, base: inviteBase(location, savedLan()) });
    wireWhispers(table); window.__pdTable = table; table.pdInbox = inbox;   // tests read the private inbox
    timer = setInterval(() => { if (drawer.menu) drawer.menu.hidden = !!(table.active || (table.view && table.view().ready)); tick(); const lb = drawer.querySelector('.lanbox'); if (lb) { const v = table.view(); lb.hidden = !!(table.active && v && v.me && !v.iAmHost) || !!(drawer.solo && table.active && !(v.members || []).some(m => !m.me)); if (!table.active && drawer.solo && !drawer.menu.hidden && drawer.wasOn) drawer.solo = false; drawer.wasOn = !!table.active; }   /* only the host makes invite links */ const b = document.getElementById('partybtn'); if (b) { if (table.active) b.dataset.live = '1'; else delete b.dataset.live; } }, POLL_MS);
    drawer.hidden = false; document.body.classList.add('tableopen'); return table;
  }
  drawer.hidden = force === undefined ? !drawer.hidden : !force; document.body.classList.toggle('tableopen', !drawer.hidden);
  if (!drawer.hidden && table.active) table.emit('state');   // the bag may have changed meanwhile: a new character must be there to add, without a reload
  return table;
}
