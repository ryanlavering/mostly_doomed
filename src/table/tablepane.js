/* v5.1 Table drawer (docs/design/v5.1-table.md): mounts the game_table library with the pretty-dice game, draws the party, the tracker strip, the roll feed and the DM's request inbox,
   and bridges the local bag to the table by polling (no edits in the sheet/tracker code). Loaded lazily from the Party button; hosted pages only. */
import { standing } from './turns.js';
import { folds } from './folds.js';
import { undoPoint, tickUndo, undoWhisper, undoQuestion, undoPending } from './undo.js';
import { handsUp, HELD_OPS, PAUSED } from './pause.js';
import { bringBack } from './hppane.js';
import { mountTable } from '../../lib/game_table/src/ui.js';
import { openLoopbackRoom } from '../../lib/game_table/src/net-loopback.js';
import { game } from './pd-game.js';
import { renderExams } from './exam.js';
import { projectTracker, publicRoll, rebuildTracker } from './project.js';
import { deathOf } from '../characters.js';
import { renderMap, refitMap, publishMap, realFor, revealDue, autoReveal, resolveDoors, settleFeats, untold, tellUntold, bgWhisper, exportLocal, importLocal, loadLocal, hiddenRowsOf, clearLocal, syncRoom, monsterWithheld, noteWithheld, mapNote, creep, lurkRoll, lurkTick, millTick, } from '../map/mappane.js';
import { playerViewOn } from '../map/layers.js';
import { isEditing } from '../map/editmode.js';   // PD-458
import { tickMenuPause } from './menupause.js';
import { tieBox } from './tiebreak.js';   // MD-169
import { renderSceneRoll, sceneDone, sceneRolls, SCENE_CSS } from './scenepane.js';
import { TRADE_CSS } from './tradepane.js';
import { STORY_CSS } from './storypane.js';
import { tickStory, exportStory, importStory } from './story.js';   // MD-33
import { tickSaga, exportSaga, importSaga } from './saga.js';   // MD-251
import { tickCampaign, exportCampaign, importCampaign } from './campaign.js';   // MD-244
import { tickQuests, exportQuests, importQuests, QUEST_CSS } from './quests.js';
import { tickFolk, exportCast, importCast } from './cast.js';   // MD-252
import { renderChoice } from './sagapane.js';
import { tickOnward, leaving, moveOn } from './onward.js';
import { tickNewcomers, tickPoints } from './deus.js';
import { renderOver, tickOver, OVER_CSS } from './over.js';
import { seenShare } from './sweep.js';
import { waitK } from '../map/walk.js';
import { tickLamps, packTorches } from './lamppane.js';
import { renderEnc, encRules, renderFx, takeHits, renderDoors, rollInitiative, tickEntry, tickTracker, autopilotOn, nextMapRow, arriving } from './encpane.js';
import { renderXp, tickFx, tickAward, tickLevels } from './xppane.js';
import { tickLoot } from './loot.js';
import { tickBodies } from './bodies.js';
import { tickChests } from './chests.js';
import { tickPatrons } from './brawl.js';
import { tickHerd } from './herd.js';
import { tickPets } from './petrun.js';
import { tickTraps } from './traps.js';
import { tickWorld } from './worldpane.js';
import { noteRest, exportWorld, importWorld } from './journey.js';
import { renderRest, renderRestOffer, renderHitDice, tickRest } from './restpane.js';
import { tickBurst } from './burstpane.js';
import { deathOf as burstOf, sentence, savedAs } from './burst.js';
import { toWrap, levelRows, renderWrap } from './wrap.js';
import { tickConc, renderConc } from './concpane.js';   // MD-35
import { tickChain } from './chainrun.js';
import { renderChain } from './chainpane.js';
import { boostSave, tickPowers } from './powers.js';
import { renderChecks, tickChecks } from './inspire.js';
import { tickShape } from './shape.js';
import { tickBoons } from './boons.js';
import { tickCast, castCard, castHeld, rollFailed, rollSaveFor, coverWords, saySave } from './castrun.js';
import { renderTries } from './triespane.js';
import { damageRow } from './spellpane.js';
import { renderVote, renderAsk } from './votepane.js';
import { renderFlight, tickFlight } from './flightpane.js';   // MD-53
import { tickHard } from './hard.js';
import { tickSneak, tickCreep } from './sneak.js';   // MD-171
import { stripNote } from './nowpane.js';
import { makeRoom } from './makeroom.js';
import { LOG_CSS } from './logview.js';
import { drawHome, dropHome, HOME_CSS } from './home.js';
import { startState, startCard } from './tostartpane.js';   // MD-23
import { connNote, CONN_CSS } from './connsay.js';
import { tickDecide, waits, decides, renderDecide, asksAward, decideBox, manual, playsItself, speakUp } from './decide.js';
import { DSAVE_CSS } from './partyrow.js';   // PD-466
import { sheetId, openSheet, pushSheet, homeSheets } from './sheets.js';
import { leftFor, backHere, foldModals } from './fold.js';
import { tickAllow, asksDM, changedLog, deniedWhy } from './allowpane.js';
import { packSheets, takeSheets, sendHome } from './handover.js';
import { tickRebuke } from './rebukerun.js';   // MD-293
import { tickGuests, guestWhisper, guestCards, dropVisits } from './guestpane.js';   // MD-129
import { tickGuestClock } from './guestclock.js';
import { tickDoor, doorCard, doorOn } from './door.js';
import { tickAwake } from './awake.js';
import { tickCalls } from './orderspane.js';
import { tickStandIn, standInCards, standBack, comeHome, watchStandIn } from './standinpane.js';   // MD-18
import { registerGuard } from './hands.js';
import { initials, lettersFor } from './initials.js';
import { loadStore, restoreSnap, captureNow, autoSnapshot, deleteSnap } from './snapctl.js';
import { stageNow } from './flow.js';
import { plays, elsewhere } from './now.js';
import { legendCards } from './legendpane.js';   // MD-185
import { tickBots, tickHits, takeOA, oaAttack, meOf, playTurn, entryOf } from './botrun.js';
import { ownRoll, after, dropMat, deathMeans } from './ownroll.js';   // MD-16
import { showCover } from './passcover.js';
import { sheetName } from './sheetlink.js';
import { withIcon } from './classicon.js';
import { showMoments, readers, MOMENTS_CSS } from './moments.js';
import { tickPops, forgetPops, showPops, showDice, POP_CSS } from './pops.js';
import { calmDue, activeKey, tidOf } from './encounter.js';
import { standoff, quitters } from './standoff.js';
import { targets as areaTargets } from '../map/template.js';
import { host } from './host.js';
import { onePageOn, watchPages } from './onepage.js';
import { deadTag, isGone } from './dead.js';
import { dmCall } from './allow.js';
import { cardFor, hexOf, isSolo, renderWho, PARTY_CSS } from './party.js';   // PD-451
import { uidOf, firstOf, isMine, entriesOf, guestEntry, isGuests, guestly } from './owners.js';
import { inHand, putAway, handEntry, setShut } from './hand.js';
import { note as chronicle } from './chronicle.js';   // MD-263
import { ensureCover, tickPhone, several, onePerson, setOnePerson } from './phone.js';   // MD-19

const POLL_MS = 500;
const CSS = `
#tabledrawer{position:fixed;top:0;right:0;bottom:0;width:min(420px,100vw);z-index:60;background:var(--gt-bg);color:var(--gt-fg);overflow:auto;padding:max(10px,env(safe-area-inset-top)) 10px 16px;border-left:1px solid var(--gt-line);box-shadow:-8px 0 24px #0008}
#tabledrawer .tdgrip{display:none}@media (min-width:841px){body.tableopen #app{width:max(min(100%,700px),calc(100% - min(var(--tablew,420px),90vw)))}#tabledrawer{width:min(var(--tablew,420px),90vw)}#tabledrawer .tdgrip{display:block;position:fixed;top:0;bottom:0;right:calc(min(var(--tablew,420px),90vw) - 5px);width:10px;z-index:9;cursor:col-resize;touch-action:none}#tabledrawer .tdgrip:hover,#tabledrawer .tdgrip:focus-visible,#tabledrawer .tdgrip.on{background:var(--gt-accent,#6aa5ff);opacity:.55;outline:none}}
#tabledrawer[hidden]{display:none}
@media (max-width:840px){body.tableopen:not(:has(#bagsheet:not([hidden]))) #undotoast{display:none}}   /* on a phone the table covers the page: a sheet's Undo bar would sit on the map (run 7 friction 021); it is back when the table closes */
@media(max-width:340px){#tabledrawer select{font-size:.85rem;padding-inline:4px}#tabledrawer .prow button.small{padding-inline:6px;font-size:.85rem}}@media (max-width:600px),(pointer:coarse){#tabledrawer input[type=checkbox]{width:22px;height:22px;vertical-align:middle}}#tabledrawer details.roster>summary{list-style:none;cursor:pointer;min-height:44px;display:flex;align-items:center}#tabledrawer details.roster>summary::-webkit-details-marker{display:none}#tabledrawer details.roster>summary>.between{display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px}#tabledrawer details.roster>summary::after{content:'\\25BE';margin-left:8px}#tabledrawer details.roster[open]>summary::after{content:'\\25B4'}
@media (max-width:600px),(pointer:coarse){#tabledrawer button,#tabledrawer select{min-height:44px}#tabledrawer button.small{padding:0 12px}#tabledrawer .row{gap:8px}}   /* phone touch targets (v5.3 friction F-7) */
#tabledrawer[data-mode=design]{--gt-bg:#241d10;border-left-color:#c8963c}
#tabledrawer details.addbag>summary{display:flex;align-items:center;gap:8px;cursor:pointer}#tabledrawer details.addbag>summary .between{flex:1}#tabledrawer details.addbag>summary h2{margin:0}#tabledrawer details.addbag .botrow{flex-basis:100%}
#tabledrawer .askrow small{flex:1 1 100%}#tabledrawer .askrow input[type=number]{flex:0 0 5em;width:5em}#tabledrawer .askrow input[type=checkbox]{flex:none}#tabledrawer .resedit input[type=text]{flex:1 1 100%}
#tabledrawer .askrow{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;margin-bottom:4px}#tabledrawer .askrow>span{flex:1 1 100%}#tabledrawer .askrow input{flex:1 1 8em;min-width:0}#tabledrawer .askrow b{font-variant-numeric:tabular-nums}#tabledrawer .allowset .row select{flex:1 1 9em;width:auto;min-width:0}#tabledrawer .allowrow{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;margin:6px 0}#tabledrawer .allowrow b{grid-column:1/-1}#tabledrawer .allowrow select{width:100%;min-width:0}
#tabledrawer .nowhand{align-items:center}#tabledrawer .nowhand span{flex:1}
#tabledrawer .tdhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#tabledrawer .lanbox{margin:0 0 8px;font-size:14px;color:var(--gt-mut)}#tabledrawer .lanbox input{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;font-size:16px}
#tabledrawer .tdhead b{font-size:14px;letter-spacing:.05em;text-transform:uppercase;color:var(--gt-mut)}
#tabledrawer .gt{display:grid;gap:10px}#tabledrawer .gt>*{min-width:0}   /* a grid item's minimum is its widest unbreakable text: the strip's one-line text must not widen the drawer */
#tabledrawer .tok{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;font:700 12px/1 system-ui;color:#fff;text-shadow:0 1px 2px #0008;flex:none}
#tabledrawer .card{color:inherit;cursor:auto}
#tabledrawer .prow{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gt-line)}
#tabledrawer [data-exams] .prow{flex-wrap:wrap}#tabledrawer [data-exams] .prow .nm,#tabledrawer [data-exams] .prow .row{flex:1 1 100%}#tabledrawer [data-exams] .row{flex-wrap:wrap}#tabledrawer [data-exams] select{flex:1 1 7.5em;min-width:7.5em}#tabledrawer [data-exams] input{flex:1 1 12em;min-width:0}
#tabledrawer .prow.fight{flex-wrap:wrap}#tabledrawer .prow.fight .nm{flex:1 1 60%}#tabledrawer .prow.fight select{flex:0 1 auto;width:auto;min-width:8.5em}#tabledrawer .prow [data-stance]{display:inline-block;width:auto;height:auto;white-space:nowrap}#tabledrawer .prow.away{opacity:.5}#tabledrawer .prow.act{background:#ffd16622;margin:0 -6px;padding:6px}
#tabledrawer .prow.fight{padding-inline:8px}#tabledrawer .prow.fight[data-bar]{--hpc:#3fae5a40;background:linear-gradient(90deg,var(--hpc) var(--hpf),transparent var(--hpf))}#tabledrawer .prow.fight[data-bar=half]{--hpc:#e0a02a55}#tabledrawer .prow.fight[data-bar=low]{--hpc:#e0483a66}#tabledrawer .prow.fight.act{box-shadow:inset 4px 0 0 #ffd166}#tabledrawer .prow.fight.act .nm{font-weight:700}#tabledrawer label.row.autopilot{display:flex;flex-wrap:nowrap;align-items:center;gap:8px}
#tabledrawer .prow .nm{flex:1;min-width:0;max-width:none;white-space:normal;overflow:visible;text-shadow:none;cursor:default}#tabledrawer .iconed{display:inline-flex;align-items:baseline;max-width:100%}#tabledrawer .cicon{flex:none;min-width:1.35em;margin-right:4px;text-align:center}#tabledrawer .iconed .namelink{text-align:left;min-width:0}#tabledrawer .prow .st{font-size:12px;color:var(--gt-mut)}#tabledrawer button.namelink{display:inline;min-height:0;padding:2px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}@media (max-width:840px){#tabledrawer button.namelink{display:inline-flex;align-items:center;min-height:40px;min-width:40px}}
#tabledrawer .band{font-size:11px;padding:1px 8px;border-radius:99px;background:#2b3140}
#tabledrawer .band.healthy{color:var(--gt-ok)}#tabledrawer .band.bloodied{color:#ffd166}#tabledrawer .band.critical{color:var(--gt-bad)}#tabledrawer .band.defeated{color:var(--gt-mut);text-decoration:line-through}
#tabledrawer .chip{width:auto;height:auto;white-space:nowrap;font-size:11px;background:#33405e;border-radius:99px;padding:1px 7px;margin-left:4px}
#tabledrawer select{width:100%;font:inherit;color:inherit;background:var(--gt-ctl);border:1px solid var(--gt-line);border-radius:10px;padding:10px}
#partybtn[data-live]::after{content:'•';color:#6fcf97;margin-left:4px}
#tabledrawer.page{left:0;width:100%;border-left:0;box-shadow:none}
#tabledrawer .awaybox{margin:24px auto;max-width:420px;display:grid;gap:10px;text-align:center}#tabledrawer .awaybox button{min-height:44px}
#tabledrawer.elsewhere>.startmenu,#tabledrawer.elsewhere>.startscreen,#tabledrawer.elsewhere>.tdroot,#tabledrawer.elsewhere>.lanbox{display:none!important}
#tabledrawer.atstart:not(.elsewhere)>.tdroot,#tabledrawer.atstart>.lanbox,#tabledrawer.page>.tdhead{display:none!important}`;

const initialOf = initials;
const pd = host;
/** MD-27: the DM's own monsters that the tracker names, to go with the DM role. */
const monstersInUse = () => { try { return pd().ownMonsters(((pd().bag.init || {}).rows || []).filter(r => r.kind !== 'pc').map(r => r.name)); } catch { return []; } };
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

function renderGame({ table: t, view, $ }) {
  if (!table) table = t;   // a stored table is drawn while it is still being mounted, and the game page asks for it
  ensureCover(t, view.game, view.me, (view.game.dm || view.host) === view.me);   // MD-19: before anything is on screen
  setShut(view.game, view.me, (view.game.dm || view.host) === view.me);
  const g = view.game, me = view.me, dm = g.dm || view.host, isDM = dm === me;
  const nameOf = u => (view.members.find(m => m.uid === u) || {}).name || 'Former player';
  const B = { tracker: [], needs: [], later: [], enc: [], doors: [], roll: [], idle: [], party: [], held: [], rolls: [], device: [], ask: [], snaps: [], maps: [], rules: [] };   // PD-460: every card goes into the band it belongs to; home.js places the bands
  let board = null, tools = [], shown = [], zoom = null;
  if (isDM && isEditing(t)) { const mp = renderMap({ table: t, view, $, isDM, onChange: () => t.emit('state') }); if (mp.board) return mp.board; }   // PD-458: edit mode is the whole drawer
  /* tracker strip (the DM's projection) */
  if (g.proj && g.proj.rows.length) {
    B.tracker.push($('div', { class: 'card' }, $('div', { class: 'between' }, $('h2', {}, `Round ${g.proj.round}`), $('span', { class: 'muted' }, 'Initiative')),
      ...g.proj.rows.map(r => $('div', { class: 'prow' + (r.active ? ' act' : '') },
        tokenOf({ name: r.name }, g.tokens['m:' + r.name], $),
        $('div', { class: 'nm' }, $('div', {}, r.name), r.conds && r.conds.length ? $('div', { class: 'st' }, r.conds.join(', ')) : null),
        r.hp ? $('span', { class: 'st' }, `${r.hp.cur}/${r.hp.max}`) : null, $('span', { class: 'band ' + r.band }, r.band)))));
  }   // no tracker rows: nothing to show (the old 'Add rows in the Log tab tracker' hint card is gone)
  { const mp = renderMap({ table: t, view, $, isDM, onChange: () => t.emit('state') }); board = mp.parts || null; tools = mp.tools; shown = mp.shown || []; zoom = mp.zoom || null; }
  { const fx = renderFx({ table: t, g, me, isDM, pd: pd(), $ }); if (fx) B.needs.push(fx); }
  const wrap = toWrap(t, g) && (isDM || levelRows(g, me, false).length > 0), parts = {};   // PD-465: after a fight these are in Wrap up, not in the line of questions
  { const xp = !(isDM && (asksAward(t) || (manual(t) && !wrap))) && renderXp({ table: t, g, isDM, $ }); if (xp) { if (wrap) parts.xp = xp; else if (!playsItself(t)) B.later.push(xp); }   // in Full auto it is given out a moment later
    }   // PD-360
  { const rc = (arriving() || !g.map) && playsItself(t) && Object.values(g.cards).every(c => c.away || c.bot || guestly(g, c)) ? null : renderRest({ table: t, g, isDM, $ }); if (rc) { if (wrap) parts.rest = rc; else B.later.push(rc); } }   // PD-361
  { const hc = renderHitDice({ table: t, pd: pd(), $ }); if (hc) B.needs.push(hc); }   // PD-373
  { const ro = renderRestOffer({ table: t, g, isDM, $ }); if (ro) B.ask.push(ro); }
  if (!manual(t)) B.needs.push(...renderConc({ table: t, g, isDM, $ }));   // MD-35: in Manual they are lines of the list
  { const tc = renderTries({ table: t, g, me, isDM, pd: pd(), $ }); if (tc) B.needs.push(tc); }   // PD-413
  { const fl = renderFlight({ t, g, me, isDM, $ }); if (fl) B.needs.unshift(fl); }   // MD-53
  { const ch = renderChoice({ t, g, me, isDM, $ }); if (ch) B.needs.unshift(ch); }   // MD-251
  { const vc = renderVote({ table: t, g, view, $ }); if (vc) B.needs.push(vc); }   // PD-362
  if (isDM) { const uc = undoQuestion({ table: t, g, $ }); if (uc) B.needs.push(uc); }   // PD-464
  { const ex = renderExams({ table: t, g, me, isDM, pd: pd(), $ }); if (ex) B.needs.push(ex); }
  { const bi = renderChecks({ table: t, g, $ }); if (bi) B.needs.unshift(bi); }   // MD-52
  { const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || (((pd() && pd().bag && pd().bag.characters) || []).find(c => c.id === k.slice(2)) || {}).name || '?' : k.slice(2), mineKey = k => inHand(g, me, k);
    const dy = Object.entries(g.dying || {}).filter(([k]) => isDM || mineKey(k));   // PD-353: death saves, stabilise
    const byBots = playsItself(t) && dy.every(([k]) => ((entryOf(g, k) || [0, {}])[1] || {}).bot);   // Full auto: nothing to ask; the party's cards show the saves
    if (dy.length) (!byBots && dy.some(([, x]) => x.st === 'dying') ? B.needs : B.idle).push($('div', { class: 'card', 'data-pending': dy.some(([, x]) => x.st === 'dying' && x.due) ? '' : null, 'data-dying': '', 'data-split': '' }, $('h2', {}, 'Dying'), ...dy.map(([k, x]) => {
      const c = (entryOf(g, k) || [0, { bot: false, seat: false }])[1], auto = c.bot || (c.seat && !isDM), tally = `${x.s} success${x.s === 1 ? '' : 'es'}, ${x.f} failure${x.f === 1 ? '' : 's'}`;
      return $('div', Object.assign({ class: 'prow', 'data-dying-key': k, 'data-qk': 'dying:' + k }, x.st === 'dying' && x.due && !auto ? {} : { 'data-nonstop': '' }), $('div', { class: 'nm' }, x.st === 'stable' ? `${nameKey(k)} is stable (unconscious).` : x.st === 'dead' ? `${nameKey(k)} is dead.` : `${nameKey(k)} is dying: ${tally}.${x.due ? (auto ? ' Rolling…' : ' A death save is due.') : ' Next save on their turn.'}`),
        x.st === 'dying' ? $('div', { class: 'row' }, x.due && !auto ? $('button', { class: 'small primary', onclick: () => after(ownRoll(t, { key: k, title: `${nameKey(k)}: death save`, sub: '10 or more is a success', means: deathMeans(t.view().game, k), save: true, dice: [20], back: true }, rng => 1 + Math.floor(rng() * 20)), n => t.submit('g/dsave', { key: k, n })) }, 'Roll death save') : null, isDM ? $('button', { class: 'small', onclick: () => t.submit('g/stabilize', { key: k }) }, 'Stabilise') : null) : x.st === 'dead' && isDM ? $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => bringBack(t, t.view().game, k, pd()) }, 'Bring back to life')) : null);
    }))); }
  { const solo0 = isDM && isSolo(t, view, drawer && drawer.solo), next = solo0 && sceneDone(t, g); B.solo = solo0; B.next = !!next; const asked = !!(page && page.flow) && sheetId() === 'roll' && !!g.map; if (isDM && (!g.enc || next || asked) && typeof (host() || {}).monsterPool === 'function') B.roll.push(renderSceneRoll({ table: t, g, $, next: next || asked, rngFor: page && page.scene ? page.scene.rng : null })); }   // PD-450, PD-452
  { const ec = renderEnc({ table: t, g, me, isDM, $, open: ['turns', 'more'].includes(sheetId()) }); if (ec) B.enc.push(ec); }
  { const dc = renderDoors({ table: t, g, me, isDM, $ }); if (dc) B.doors.push(dc); }
  /* spell areas (5.3e): who is hit, who has saved. Rolling goes through the 5.0 hook when it exists, never automatically (JC-138/139); until then the owner or DM marks pass/fail by hand */
  if (g.tpl.length) {
    const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
    const mineKey = k => inHand(g, me, k);
    const hasRoll = typeof (pd() || {}).rollSave === 'function';
    const rollOne = async (e, k) => { try { const r0 = await rollSaveFor(g, pd(), e, k, t); if (r0 && r0.cancelled) return; const r = boostSave(t, k, r0, e.dc); saySave(g, k, r0, r, e);
      if (r && r.ok && typeof r.pass === 'boolean') { t.submit('g/tplsave', { id: e.id, key: k, ...savedAs(t.view().game, r, e.dc, e) }); } else { inbox.hint = `Could not roll ${nameKey(k)}'s save${r && r.error ? ' (' + r.error + ')' : ''}; mark Saved or Failed by hand.`; t.emit('state'); } } catch (er) { inbox.hint = `Could not roll ${nameKey(k)}'s save; mark Saved or Failed by hand.`; t.emit('state'); } };
    const dm = g.dm || view.host, self = e => !!e.auto && !castHeld(g, e, dm);   // PD-465: an area that resolves itself has a card only while somebody is waited for
    B.needs.push(...g.tpl.filter(e => !e.auto || (!manual(t) && castCard(g, e, me, isDM, dm))).map(e => $('div', Object.assign({ class: 'card', 'data-key': 'tpl:' + e.id }, e.save && e.hits.some(k => e.saves[k] === undefined) ? { 'data-pending': '' } : {},
      // PD-463: play waits while this person has a save to roll or damage to roll or apply
      (e.save && e.hits.some(k => e.saves[k] === undefined && (isDM || mineKey(k)))) || (e.dmg && e.hits.length && (isDM || (e.a === me && !putAway(g, me, e.by) && e.n === undefined)) && !(e.save && !e.half && e.hits.every(k => e.saves[k] === true))) ? {} : { 'data-nonstop': '' }),
      $('div', { class: 'between' }, $('h2', {}, e.burst && burstOf(e.burst) ? `${e.burst} bursts: roll the saves` : e.on ? `${e.spell || 'Spell'} on ${nameKey(e.on)}` : `${e.spell || 'Area'} · ${e.shape} ${e.size} ft`), $('span', { class: 'badge' }, e.save ? `${e.save.toUpperCase()}${!isDM && !(e.by && e.by[0] === 'c') ? ' save' : ` DC ${e.dc || '?'}`}` : 'no save')),
      $('p', { class: 'muted' }, e.burst && burstOf(e.burst) ? isDM ? sentence(burstOf(e.burst)) : 'You are close enough to be hit.' : `${e.on ? 'From' : 'Placed by'} ${e.by ? nameKey(e.by) : 'the DM'}.`),
      ...(e.hits.length ? e.hits.map(k => { const st0 = e.saves[k], can = isDM || mineKey(k);
        return $('div', { class: 'row' }, $('span', { class: 'who' }, nameKey(k)), $('span', { class: 'badge' }, st0 === true ? 'saved' : st0 === false ? 'failed' : e.save ? `pending${coverWords(g, e, k)}` : 'hit'),
          ...(st0 === undefined && can && e.save ? [hasRoll ? $('button', { class: 'small primary', onclick: () => { inbox.hint = ''; rollOne(e, k); } }, 'Roll save') : null, $('button', { class: 'small', onclick: () => t.submit('g/tplsave', { id: e.id, key: k, ok: true }) }, 'Saved'), $('button', { class: 'small', onclick: () => t.submit('g/tplsave', { id: e.id, key: k, ok: false }) }, 'Failed')] : [])); }) : [$('p', { class: 'muted' }, 'Nobody is in the area.')]),
      isDM && hasRoll && e.save && (!e.auto || rollFailed(e)) && e.hits.some(k => k[0] === 'm' && e.saves[k] === undefined) ? $('button', { onclick: async () => { inbox.hint = ''; for (const k of e.hits.filter(k => k[0] === 'm' && e.saves[k] === undefined)) await rollOne(e, k); } }, 'Roll all monster saves') : null,
      inbox.hint && isDM ? $('p', { class: 'muted', role: 'status' }, inbox.hint) : null,
      (isDM || (e.a === me && !putAway(g, me, e.by))) ? $('div', { class: 'row' }, $('button', { class: 'small', 'aria-label': `Close ${e.spell || 'the area'}`, onclick: () => t.submit('g/tplclose', { id: e.id }) }, 'Close')) : null,
      ...(isDM ? (() => { const lm = loadLocal(t), hid = lm && lm.staged ? areaTargets(e, lm.staged) : []; return hid.length ? [$('p', { class: 'muted' }, `Also in this area, hidden from players and not tracked here: ${hid.map(nameKey).join(', ')}. Roll ${hid.length > 1 ? 'their' : 'its'} save yourself.`)] : []; })() : []),
      ...damageRow({ t, g, x: e, me, isDM, pd: pd(), $, self: self(e) }),
      isDM && !e.dmg && !e.burst ? $('p', { class: 'muted' }, 'Apply damage in the tracker; the hits and saves are listed here.') : null)));
  }
  /* opportunity-attack prompts: the reactor's player and the DM; the game offers, never rolls (JC-131) */
  {
    const mineKey = k => inHand(g, me, k);
    const nameKey = k => k[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === k.slice(2)) || {}).card || {}).name || '?' : k.slice(2);
    const oaWith = (k, mover) => { try { const a = pd() && (isDM || mineKey(k)) && oaAttack(g, k, pd(), mover); return a && a.label ? String(a.label).replace(/\s*\(.*\)$/, '').slice(0, 20) : ''; } catch { return ''; } };   // says what will be rolled
    const rebukeCost = (P, o) => { const r = P && P.rebukeOf && P.rebukeOf(o.reactor.slice(2)); return r ? $('small', {}, r.innate ? 'once per long rest' : `level ${r.level} slot`) : null; };
    const mine = g.oa.filter(o => standing(g, o) && (isDM || mineKey(o.reactor)));
    if (mine.length) B.needs.push($('div', { class: 'card', 'data-pending': '', 'data-split': '' }, $('h2', {}, mine.some(o => o.spell) ? 'Reactions' : 'Opportunity attacks'), inbox.hint ? $('p', { class: 'muted' }, inbox.hint) : null, ...mine.map(o => $('div', Object.assign({ class: 'prow', 'data-qk': 'oa:' + o.id }, isDM && elsewhere(g, me, o.reactor) ? { 'data-status': '' } : {}), $('div', { class: 'nm' }, o.spell ? `${nameKey(o.reactor)} can answer ${nameKey(o.mover)} with ${o.spell}` : `${nameKey(o.reactor)} can attack ${nameKey(o.mover)}`, isDM && elsewhere(g, me, o.reactor) ? $('div', { class: 'st' }, `${nameOf((entryOf(g, o.reactor) || [])[0])} decides`) : null),
      isDM && elsewhere(g, me, o.reactor) ? null : o.spell ? $('button', { class: 'small primary', 'aria-label': `Cast ${o.spell}`, onclick: () => takeOA(t, g, o, pd(), { own: true }) }, 'Cast', rebukeCost(pd(), o)) : $('button', { class: 'small primary', 'aria-label': `Strike${oaWith(o.reactor, o.mover) ? ` with ${oaWith(o.reactor, o.mover)}` : ''}`, onclick: () => {   // rolled against AC, damage applied, written to Recent events (run-5 friction 015)
        if (!takeOA(t, g, o, pd(), { own: true, say: (n, own, ev) => { mapNote(n); if (isDM && g.enc && !own) t.submit('g/elog', { text: n, ...(ev !== undefined ? { ev } : {}) }); } })) { inbox.hint = 'Roll that attack on the sheet or tracker; the reaction is marked used.'; mapNote('Roll that attack on the sheet; the reaction is marked used.'); } } }, 'Strike', oaWith(o.reactor, o.mover) ? $('small', {}, oaWith(o.reactor, o.mover)) : null),
      $('button', { class: 'small', onclick: () => t.submit('g/react', { id: o.id, take: false }) }, 'Let it go'))))); }
  if (isDM && !g.halt) B.needs.push(...legendCards({ t, g, pd: pd(), state: last.bots, $, opts: { own: true, say: (n, own, ev) => { mapNote(n); if (g.enc && !own) t.submit('g/elog', { text: n, ...(ev !== undefined ? { ev } : {}) }); } } }));
  /* party: PD-348.14, two stable pieces. "The party" is who is in and who plays them; "Add from my bag" is what I can bring in. No dropdowns: rows with buttons, and a fold that remembers whether it is open. */
  const cards = Object.entries(g.cards);
  const allMine = ((pd() && pd().bag && pd().bag.characters) || []).filter(c => !c.temporary && !(g.own && pd().stays && entriesOf(g, me).some(([, e]) => !e.away && e.card.cid === pd().stays.copyId(c.id, t.meta.roomId)))), goneMine = c => isGone(g, 'c:' + c.id) || deathOf(c).dead;   // PD-441: dead at this table, or on the sheet
  const bagChars = [...allMine.filter(c => !goneMine(c)), ...allMine.filter(goneMine)], inParty = new Set(Object.values(g.cards).filter(c => !c.away).map(c => c.card.cid));
  const cardOf = ch => cardFor(ch);
  const playedBy = (u, c) => c.bot ? 'a bot' : c.seat ? 'the DM' : nameOf(uidOf(u, c));
  B.party.push($('div', { class: 'card', 'data-party': '' }, $('h2', {}, stageNow(g) === 'party' ? 'Assemble party' : 'The party'),
    cards.length ? cards.map(([u, c]) => $('div', { class: 'prow' + (c.away ? ' away' : '') }, tokenOf(c.card, c.token, $),
      $('div', { class: 'nm' }, $('div', {}, withIcon($, c.card.cls, isGone(g, 'c:' + c.card.cid), sheetName($, c.card.cid, (c.card.name || nameOf(u)) + deadTag(g, 'c:' + c.card.cid)))), $('div', { class: 'st' }, `${c.card.cls ? c.card.species + ' ' + c.card.cls + ' ' + c.card.level + ' · ' : ''}played by ${playedBy(u, c)}${c.away ? ' (away)' : ''}${(((pd() || {}).bag || {}).characters || []).some(x => x.id === c.card.cid && x.temporary) ? ' · temporary' : ''}`),
        c.card.conds && c.card.conds.length ? $('div', { class: 'st' }, c.card.conds.join(', ')) : null,
        $('div', { class: 'st' }, `${c.card.hp ? 'HP ' + c.card.hp.cur + '/' + c.card.hp.max : ''}${c.card.ac != null ? ' · AC ' + c.card.ac : ''}${c.card.pp != null ? ' · PP ' + c.card.pp : ''}`)),
      (isDM || isMine(g, me, c)) && !c.away && !(isDM && c.guest) ? $('label', { class: 'st', title: 'A bot plays this character (AFK)' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': `Bot plays ${c.card.name || 'this character'}`, onchange: ev => t.submit('g/autoplay', { cid: c.card.cid, on: ev.target.checked }) }, c.bot ? { checked: '' } : {})), ' bot') : null,
      isDM && c.seat ? $('button', { class: 'small', 'aria-label': `Remove ${c.card.name || 'this character'} from the party`, onclick: () => t.submit('g/unseat', { id: u }) }, 'Remove') : null)) : $('p', { class: 'muted' }, 'Nobody yet. Add someone from your bag below.'),
    (() => { const mine = handEntry(g, me); if (!mine) return null; const which = mine.of ? { cid: mine.card.cid } : {};
      const f = $('input', { type: 'file', accept: 'image/*', hidden: '', 'aria-label': 'Token picture', onchange: async () => { const u = f.files[0] && await tokenImage(f.files[0]).catch(() => null); if (u) t.submit('g/token', { ...which, token: { ...(mine.token || {}), kind: (mine.token && mine.token.kind) || 'disc', img: u } }); else if (f.files[0]) alert('That picture could not be made small enough.'); } });
      return $('div', { class: 'row' }, f, $('button', { class: 'small', onclick: () => f.click() }, 'Token picture'), mine.token && mine.token.img ? $('button', { class: 'small', onclick: () => t.submit('g/token', { ...which, token: { kind: mine.token.kind || 'disc', color: mine.token.color, initial: mine.token.initial } }) }, 'Remove picture') : null); })()));
  const solo = isDM && isSolo(t, view, drawer && drawer.solo);   // PD-451: a Just me table picks its party by ticking
  if (solo) { const w = renderWho({ table: t, g, $ }); if (w) B.party.push(w); }
  if (pd() && typeof pd().randomCharacter === 'function') {   // PD-332/334/342: my characters, a creator round trip, quick random ones, and what the DM can seat
    const cur = LS('md.table.cid') || '', botOn = LS('md.table.newbot') !== '0';
    const offers = Object.entries(g.pool || {}).filter(([cid]) => !inParty.has(cid)).map(([cid, p]) => ({ cid, card: p.card, from: nameOf(p.a), dead: isGone(g, 'c:' + cid) })).sort((a, b) => a.dead - b.dead);
    const mineLocal = bagChars.filter(c => !inParty.has(c.id) && !(g.pool && g.pool[c.id])).map(c => ({ cid: c.id, card: cardOf(c), from: 'my bag' }));
    const botBox = isDM ? $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Played by a bot', onchange: ev => { try { localStorage.setItem('md.table.newbot', ev.target.checked ? '1' : '0'); } catch {} } }, botOn ? { checked: '' } : {})) : null;
    const seat = c => t.submit('g/seat', { bot: botBox.checked, card: c.card, token: { kind: 'disc', color: hexOf(c.card.name), initial: initialOf(c.card.name) } });
    const line = c => `${c.card.species ? c.card.species + ' ' : ''}${c.card.class || c.card.cls || ''}${c.card.level ? ' ' + c.card.level : ''}`.trim();
    const off = dead => dead ? { disabled: '', title: 'Dead. Bring them back to life to play them again.' } : {};
    const bagRow = c => { const mineNow = cur === c.id, dead = goneMine(c);
      return $('div', { class: 'prow', 'data-bag': c.name }, $('div', { class: 'nm' }, $('div', {}, withIcon($, c.class || c.cls, dead, sheetName($, c.id, c.name + deadTag(g, 'c:' + c.id, dead)))), $('div', { class: 'st' }, `${[c.species, c.class || c.cls, c.level].filter(Boolean).join(' ')}`)),
        inParty.has(c.id) ? $('span', { class: 'st' }, 'in the party')
          : isDM ? $('button', { class: 'small', ...(dead ? {} : { 'data-bag-add': '' }), 'aria-label': `Add ${c.name} to the party`, ...off(dead), onclick: () => seat({ card: cardOf(c) }) }, 'Add')
          : mineNow ? $('span', { class: 'st' }, 'you play this one')
          : $('button', { class: 'small', 'aria-label': `Play ${c.name}`, ...off(dead), onclick: () => { try { localStorage.setItem('md.table.cid', c.id); } catch {} last.card = ''; t.emit('state'); } }, 'Play')); };
    const offerRow = c => $('div', { class: 'prow', 'data-offer': c.card.name }, $('div', { class: 'nm' }, $('div', {}, withIcon($, c.card.cls, c.dead, c.card.name + deadTag(g, 'c:' + c.cid))), $('div', { class: 'st' }, `offered by ${c.from} · ${line(c)}`)),
      isDM ? $('button', { class: 'small', 'data-bag-add': '', 'aria-label': `Add ${c.card.name} to the party`, ...off(c.dead), onclick: () => seat(c) }, 'Add') : null);
    const mineRows = bagChars.map(c => $('div', { class: 'prow' }, $('div', { class: 'nm' }, withIcon($, c.class || c.cls, goneMine(c), sheetName($, c.id, c.name + deadTag(g, 'c:' + c.id, goneMine(c))))),
      $('label', { class: 'st', title: 'Offer this character to tables: the DM (or a bot seat) can use it here, and it is offered automatically whenever you join a table' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': `Offer ${c.name} to tables`, onchange: ev => { try { pd().setPublic(c.id, ev.target.checked); } catch {} ev.target.checked ? t.submit('g/share', { card: cardOf(c) }) : t.submit('g/unshare', { cid: c.id }); } }, (g.pool && g.pool[c.id]) || c.public ? { checked: '' } : off(goneMine(c)))), ' offer')));
    B.device.push($('div', { class: 'row' },
        $('button', { class: 'small', onclick: () => showCover('Pass the device') }, 'Hand-off cover'),
        several(g, me, isDM) ? $('label', { class: 'st', style: 'flex:1 1 100%;min-height:44px;display:flex;align-items:center;gap:8px;font-size:14px' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'One person plays them all', onchange: ev => { setOnePerson(ev.target.checked); t.emit('state'); } }, onePerson() ? { checked: '' } : {})), ' One person plays them all') : null,
        $('label', { class: 'st' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Cover the screen after my turn', onchange: ev => { try { localStorage.setItem('md.table.passafter', ev.target.checked ? '1' : '0'); } catch {} } }, LS('md.table.passafter') === '1' ? { checked: '' } : {})), ' after my turn')));
    const open = (() => { try { const v = sessionStorage.getItem('md.table.addbag'); return v === null ? !solo && !cards.some(([, c]) => !c.away) : v === '1'; } catch { return true; } })();   // open while nobody is in the party (a Just me table has Who is going? instead); after that it stays as the person left it
    B.party.push($('details', Object.assign({ class: 'card addbag', 'data-addbag': '', ...folds(v => { try { sessionStorage.setItem('md.table.addbag', v ? '1' : '0'); } catch {} }) }, open ? { open: '' } : {}),
      $('summary', {}, $('div', { class: 'between' }, $('h2', {}, 'Add from my bag'), $('span', { class: 'st' }, `${bagChars.filter(c => !inParty.has(c.id) && !goneMine(c)).length + (isDM ? offers.filter(c => !c.dead).length : 0)}`))),
      $('div', { class: 'row' },
        typeof pd().newCharacter === 'function' ? $('button', { class: 'small', onclick: async () => { const back = sheetId(); toggleTable(false); try { const made = pd().newCharacter(); leftFor('New character', () => toggleTable(true)); await made; } finally { if (drawer.hidden) { toggleTable(true); if (back) openSheet(back); } else t.emit('state'); } } }, 'New character')   /* PD-460: back to the sheet it was made from, unless the person came back by the bar already (PD-467) */ : null,
        $('button', { class: 'small', onclick: async () => { const id = await pd().randomCharacter(), ch = pd().bag.characters.find(c => c.id === id); last.made = `${ch ? ch.name : 'A character'} is in your bag.`; t.emit('state'); } }, 'Random character'),
        isDM ? $('label', { class: 'st botrow' }, botBox, ' new ones are played by a bot') : null),
      last.made ? $('p', { class: 'muted', role: 'status', 'data-made': '' }, last.made) : null,   // said here, not under the board: that note scrolls the panel up to itself (PD-440)
      bagChars.length ? bagChars.map(bagRow) : $('p', { class: 'muted' }, 'Your bag has no characters yet. Make one above.'),
      isDM && offers.length ? $('div', {}, $('div', { class: 'st' }, 'Offered by players'), ...offers.map(offerRow)) : null,
      bagChars.length ? $('details', Object.assign({ class: 'mychars', ...folds(v => { try { sessionStorage.setItem('md.table.sharing', v ? '1' : '0'); } catch {} }) }, (() => { try { return sessionStorage.getItem('md.table.sharing') === '1'; } catch { return false; } })() ? { open: '' } : {}), $('summary', {}, $('span', {}, 'Sharing')), ...mineRows) : null));
  }
  /* my character is held by someone else: ask the DM */
  { const want = LS('md.table.cid'), mine = firstOf(g, me), held = want && Object.entries(g.cards).find(([u, c]) => uidOf(u, c) !== me && !c.away && c.card.cid === want);
    if (held && !(mine && mine.card.cid === want)) (isDM || mine ? B.held : B.later).push($('div', { class: 'card', 'data-qk': 'held', 'data-nonstop': '', 'data-after': '' }, $('p', { class: 'muted' }, `${held[1].card.name} is already played by ${nameOf(uidOf(...held))} on another device.`),
      g.claims.some(c => c.a === me && c.cid === want) ? $('p', {}, 'Waiting for the DM to confirm…') : $('button', { onclick: () => t.submit('g/claim', { cid: want }) }, 'Ask the DM to move it here'))); }
  if (inbox.offer) B.needs.push($('div', { class: 'card', 'data-pending': '', 'data-qk': 'offer', 'data-nonstop': '' }, $('p', {}, `${nameOf(inbox.offer.from)} wants to hand you the DM role, with the tracker.`),
    $('div', { class: 'row' }, $('button', { onclick: () => { const o = inbox.offer; inbox.offer = null; try { (pd() || {}).takeMonsters(o.monsters); } catch {} const home = comeHome(t); if (!home || home.moved) { applyInit(o.init); importLocal(t, o.map); } if (!home) { importWorld(t, o.world); importStory(t, o.story); importSaga(t, o.saga); importCampaign(t, o.campaign); importQuests(t, o.quests); importCast(t, o.cast); } takeSheets(t, t.view().game, o.sheets, pd()); t.whisper(o.from, { t: 'ack' }); t.emit('state'); } }, 'Accept'), $('button', { class: 'small', onclick: () => { inbox.offer = null; t.emit('state'); } }, 'Decline'))));
  if (!isDM && g.restored && inbox.seenRestore !== g.restored.at) B.needs.push($('div', { class: 'card', 'data-pending': '', 'data-restored': '', 'data-qk': 'restored:' + g.restored.at, 'data-nonstop': '', role: 'status' }, $('p', {}, `The DM put the table back to "${g.restored.label}".`), $('button', { class: 'small', onclick: () => { inbox.seenRestore = g.restored.at; t.emit('state'); } }, 'OK')));
  /* requests */
  if (isDM) {
    if (g.claims.length) B.later.push($('div', { class: 'card', 'data-pending': '', 'data-split': '' }, $('h2', {}, 'Character claims'), ...g.claims.map(c => $('div', { class: 'prow', 'data-qk': 'claim:' + c.id, 'data-nonstop': '' }, $('div', { class: 'nm' }, $('div', {}, `${nameOf(c.a)} asks to play ${(g.cards[c.holder] && g.cards[c.holder].card.name) || 'a character'}`), $('div', { class: 'st' }, `now on ${nameOf(uidOf(c.holder, g.cards[c.holder]))}'s device`)),
      $('button', { class: 'small', onclick: () => t.submit('g/claimdone', { id: c.id, ok: true }) }, 'Move'), $('button', { class: 'small', onclick: () => t.submit('g/claimdone', { id: c.id, ok: false }) }, 'No')))));
    { const cl = changedLog($); if (cl) B.rolls.push(cl); }   // PD-425
    if (inbox.secrets.length) B.rolls.push($('div', { class: 'card' }, $('h2', {}, 'Secret rolls'), ...inbox.secrets.slice(-10).reverse().map(r => $('div', { class: 'prow' }, $('div', { class: 'nm' }, `${r.who} · ${r.roll.label || r.roll.notation}: `, $('b', {}, String(r.roll.total)), r.roll.detail ? ` (${r.roll.detail})` : '')))));
    const others = view.members.filter(m => !m.me && m.online);
    const bagInit = pd() && pd().bag && pd().bag.init;
    if (g.proj && g.proj.rows.length && !(bagInit && bagInit.rows && bagInit.rows.length)) (page && page.flow ? B.held : B.tracker).push($('div', { class: 'card' }, $('p', { class: 'muted' }, 'This device has no tracker, but the table shows an encounter.'),
      $('button', { onclick: () => { applyInit(rebuildTracker(g.proj)); last.proj = ''; } }, 'Rebuild from table'), $('p', { class: 'muted' }, 'Approximate: monsters shown only as a band get a ≈band tag and no HP.')));
    if (others.length) {   // the drawer is rebuilt on every op, so the chosen person is kept in inbox.handTo (a redraw between choosing and tapping used to blank the select and the tap did nothing)
      const sel = $('select', { 'aria-label': 'Hand over DM role', onchange: () => { inbox.handTo = sel.value; inbox.handNote = ''; } }, $('option', { value: '' }, 'Hand over the DM role to…'), ...others.map(m => $('option', Object.assign({ value: m.uid }, m.uid === inbox.handTo ? { selected: '' } : {}), m.name)));
      const send = to => { if (!to) { inbox.handNote = 'Choose who gets the DM role first.'; t.emit('state'); return; }
        const ok = t.whisper(to, { t: 'offer', map: exportLocal(t), world: exportWorld(t), story: exportStory(t), saga: exportSaga(t), campaign: exportCampaign(t), quests: exportQuests(t), cast: exportCast(t), sheets: packSheets(t, t.view().game, pd()), monsters: monstersInUse(), init: (pd().bag.init) || { rows: [], turn: 0, round: 1 } });
        if (ok) { inbox.pendingTo = to; inbox.handNote = ''; } else inbox.handNote = `${nameOf(to)} is not reachable right now, so nothing was sent. Try again in a moment.`;
        t.emit('state'); };
      B.device.push($('div', { class: 'card' }, sel, $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => send(sel.value || inbox.handTo) }, 'Hand over')),
        inbox.handNote ? $('p', { class: 'muted', role: 'status', 'data-hand-note': '' }, inbox.handNote) : null,
        inbox.pendingTo ? $('div', { class: 'row' }, $('p', { class: 'muted' }, `Waiting for ${nameOf(inbox.pendingTo)} to accept…`), $('button', { class: 'small', onclick: () => send(inbox.pendingTo) }, 'Send again')) : null)); }
  }
  if (isDM) {
    if (g.reqs.length) B.later.push($('div', { class: 'card', 'data-pending': '', 'data-split': '' }, $('h2', {}, 'Requests'), ...g.reqs.map(r => $('div', { class: 'prow', 'data-qk': 'req:' + r.id, 'data-nonstop': '' }, $('div', { class: 'nm' }, $('div', { class: 'qline' }, r.text), $('div', { class: 'st' }, nameOf(r.a))), $('button', { class: 'small', onclick: () => t.submit('g/reqdone', { id: r.id }) }, 'Done')))));
  } else if (!g.own) {   // MD-129: at a table that runs itself nobody reads this
    const inp = $('input', { type: 'text', 'data-keep': 'askdm', placeholder: 'Ask the DM… (e.g. I deal 5 to Goblin 2)', maxlength: 120 });
    B.ask.push($('div', { class: 'card' }, inp, $('div', { class: 'row' }, $('button', { onclick: () => { const text = inp.value.trim(); inp.value = ''; if (text) t.submit('g/req', { text }); } }, 'Send to DM'))));
  }
  { const ak = renderAsk({ table: t, g, view, $ }); if (ak) B.ask.push(ak); }   // PD-362: after Ask the DM, which tests and habits find as the first text box
  /* DM: how the game goes on (design section 5: rules of play are Settings) */
  if (isDM && g.map && g.enc) { B.rules.push(...encRules({ table: t, g, $ })); }
  if (isDM && g.map) {   // PD-348.10: Start over goes back to how the encounter started; with no start on record it clears the table
    B.snaps.push($('div', { class: 'row' }, $('button', { class: 'small', 'aria-label': 'Start over', title: 'End the encounter and clear the map for everyone', onclick: () => startOver(t, g) }, 'Start over')));
    B.snaps.push(snapCard(t, g, $));
  }
  if (isDM) B.needs.unshift(...renderChain({ table: t, g, $ }));   // MD-35
  if (isDM) { B.needs.unshift(...renderDecide({ table: t, g, $ })); const box = decideBox({ t, $ }); if (box) B.rules.unshift(...[box, playsItself(t) && tieBox({ t, $ })].filter(Boolean)); }   // PD-466
  {   // nobody is up: one panel, and besides it only a death save that is this person's to roll
    const newGame = () => { setStart(true); drawer.start.newGame(); }, over = renderOver({ t, g, isDM, solo: B.solo, $, newGame });
    if (over) { B.over = true; B.needs = [over, ...B.needs.filter(n => n && n.matches && n.matches('[data-dying]')).flatMap(n => { for (const r of [...n.querySelectorAll('[data-dying-key]')]) if (!r.querySelector('.primary')) r.remove(); return n.querySelector('.primary') ? [n] : []; })]; B.later = []; }
  }
  B.needs.unshift(...standInCards({ t, view, $ }));   // MD-18
  B.needs.push(...guestCards({ t, view, $ }));   // MD-129
  if (!g.map && tools.length) B.maps.push($('div', { class: 'card', 'data-stage': 'party', 'data-key': 'maps' }, $('h2', {}, 'Or choose a map yourself'), ...tools));
  B.wrapOn = wrap; B.wrap = [];
  if (wrap && sheetId() === 'wrap') {   // built only while it is open: the same cards are in other sheets too
    if (isDM) { parts.offer = renderRestOffer({ table: t, g, isDM, $ });
      parts.next = $('div', { class: 'card', 'data-wrapnext': '' }, $('h2', {}, 'Next place'), ...(B.next && B.roll.length ? [$('button', { class: 'primary', onclick: () => { moveOn(t, g); homeSheets(); } }, 'Next place')] : nextMapRow({ t, g, $ }))); }
    B.wrap = renderWrap({ g, me, isDM, $, parts });
  }
  if (isDM && isSolo(t, view)) B.device.push(doorCard({ t, $, lan: isLocalHost(location.hostname) && !savedLan() }));   // MD-129
  B.device.push(...(drawer.lanbox ? [drawer.lanbox] : []), ...(page ? [] : [$('div', { class: 'row' }, $('button', { class: 'small', 'aria-label': 'Close the table', title: 'Back to the dice; the table goes on', onclick: () => toggleTable(false) }, 'Close the table panel'))]));
  if (page && page.flow) {   // the game page has one party screen (docs/design/first-settling.md); the tracker strip goes with the turn order
    B.idle.push(...B.tracker); B.tracker = [];
    const first = startCard({ t, $, s: startState({ t, g, view, isDM, solo: isSolo(t, view), canRoll: B.roll.length > 0 }), acts: { invite: drawer.invite, roll: () => pushSheet('roll') } });   // MD-23: the DM waits for players here
    B.party = [first, sheetId() === 'party' ? page.flow.party({ t, g, view, me }) : null].filter(Boolean);
  }
  drawer.dataset.mode = g.enc ? 'play' : 'design';   // design (setting the scene, no encounter running) and play look different, at all times
  if (page && page.scene) { B.roll = B.roll.map(card => page.flow.scene(page.scene.card(card, { t, g, view, editParty: page.flow.editParty }), { t, g, maps: B.maps })); B.maps = []; }   // PD-476: play.html lays the scene out its own way
  return drawHome({ t, g, view, me, isDM, $, B, board, tools: g.map ? tools : [], zoom: g.map ? zoom : null, shown, nowOpts: { invite: drawer.invite, flow: page && page.flow, newGame: () => { setStart(true); drawer.start.newGame(); }, start: page && page.start ? () => setStart(true) : null, leave: page ? null : () => toggleTable(false), autoMon: autopilotOn(g), offer: !!inbox.offer, memberName: nameOf, say: (n, own, ev) => { mapNote(n); if (isDM && g.enc && !own) t.submit('g/elog', { text: n, ...(ev !== undefined ? { ev } : {}) }); } } });
}

function wireWhispers(table) {
  table.game.leaveHandoff = (tb, to) => { if (tb.whisper(to, { t: 'offer', map: exportLocal(tb), world: exportWorld(tb), story: exportStory(tb), saga: exportSaga(tb), campaign: exportCampaign(tb), quests: exportQuests(tb), cast: exportCast(tb), sheets: packSheets(tb, tb.view().game, pd()), monsters: monstersInUse(), init: (pd().bag.init) || { rows: [], turn: 0, round: 1 } })) { inbox.pendingTo = to; inbox.leaveAfter = to; tb.emit('state'); } else throw new Error('they are not reachable'); };   // the Leave flow's automatic hand-over (PD-348): the same offer as More > This device, and the DM leaves on the ack
  table.on('state', () => chronicle(table));
  table.on('refused', ({ k, late }) => { const v = table.view(), g = v.game; if (late) stripNote(table, 'Some of what you did while away came too late, and was left out.'); else if (g && g.halt && v.me !== (g.dm || v.host) && HELD_OPS.has(k)) stripNote(table, PAUSED); });   // P17-2: nothing done while paused is dropped without a word
  table.on('whisper', (from, d) => {
    if (!d || typeof d !== 'object') return;
    const v2 = table.view(), who = (v2.members.find(m => m.uid === from) || {}).name || 'Player', dm2 = v2.game.dm || v2.host;
    if (undoWhisper(table, from, d)) return;   // PD-464
    if (guestWhisper(table, from, d)) return;   // MD-129
    if (d.t === 'standback') { standBack(table, from, d); table.emit('state'); return; }   // MD-18
    if (d.t === 'bgreq' || d.t === 'bg') { bgWhisper(table, from, d, dm2, v2.me); return; }
    if (d.t === 'secret' && dm2 === v2.me) { const roll = publicRoll({ ...d.roll, secret: false }) || {}; inbox.secrets.push({ who, roll }); stripNote(table, `${who} rolled in secret: ${roll.total}${roll.label ? ` (${roll.label})` : ''}. It is kept under Rolls.`); }   // only the DM keeps these
    else if (d.t === 'why' && from === dm2 && typeof d.why === 'string') deniedWhy(table, d.why);   // PD-463: the reason, after
    else if (d.t === 'offer' && from === dm2 && d.init && Array.isArray(d.init.rows)) inbox.offer = { from, init: d.init, map: d.map, world: d.world, story: d.story, saga: d.saga, sheets: d.sheets, monsters: d.monsters };
    else if (d.t === 'ack' && inbox.pendingTo === from && dm2 === v2.me) { inbox.pendingTo = null; table.submit('g/dm', { to: from }); if (inbox.leaveAfter === from) { inbox.leaveAfter = null; setTimeout(() => table.leave(), 400); } }   // the leave flow: go once the new DM has the role
    table.emit('state');
  });
}

/** Start over: no question, a snapshot just before and Undo on the line (PD-464). */
function startOver(t, g) {
  const init = loadStore(t).initial; undoPoint(t, 'over', 'start over');
  if (init) restoreSnap(t, g, init); else { t.submit('g/leave', {}); clearLocal(t); applyInit({ rows: [], turn: 0, round: 1 }); }
  t.emit('state');
}

/** PD-348.10 S3: the DM's Snapshots card: take one now, and put the table back to the start, a snapshot, or the final state (no question: Undo is on the line, PD-464). */
function snapCard(t, g, $) {
  const st = loadStore(t), time = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const row = (s, kind, del) => $('div', { class: 'prow', 'data-snap': kind }, $('div', { class: 'nm' }, $('div', {}, s.label), $('div', { class: 'st' }, `${kind === 'initial' ? 'Start of the encounter' : kind === 'final' ? 'Final state' : s.auto ? 'Automatic' : 'Snapshot'} · ${time(s.at)}`)),
    $('button', { class: 'small', onclick: () => { undoPoint(t, 'rewind', `back to ${s.label}`); restoreSnap(t, g, s); t.emit('state'); } }, 'Restore'), del ? $('button', { class: 'small', 'aria-label': 'Delete snapshot', onclick: () => { deleteSnap(t, s.at); t.emit('state'); } }, 'Delete') : null);
  const all = [st.initial, ...st.snaps, st.final].filter(Boolean);
  const inp = $('input', { type: 'text', 'aria-label': 'Snapshot label', 'data-keep': 'snaplabel', placeholder: 'Label (optional)', maxlength: '40' });
  return $('div', { class: 'card', 'data-snaps': '' },
    $('div', { class: 'row' }, inp, $('button', { onclick: () => { const label = inp.value.trim(); inp.value = ''; captureNow(t, g, 'snap', label || undefined); t.emit('state'); } }, 'Snapshot now')),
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
  { const S = (pd() || {}).stays; if (S && (pd().bag || {}).characters) S.sweep(table && table.active && table.meta ? table.meta.roomId : ''); }   // MD-258: who is home again
  if (!table || !table.active) { dropMat(); dropVisits(); return; }   // MD-16: the table left: the mat goes with it
  syncRoom(table);
  { const v = table.view(); if (v.ready) { const own = v.me === (v.game.dm || v.host) && soloNow(); tickDoor(table, own); tickAwake(own && doorOn(table)); } }   // MD-129: the door stays open behind the start screen too
  if (page && drawer.atStart && soloNow()) return;   // PD-476: the start screen is up: a Just me game waits
  { const pb = document.getElementById('partybtn'), want = table.active ? (table.view().ready && isDMnow() && handsUp(table.view().game).length ? 'Table !' : table.view().ready && isDMnow() && asksDM(table.view()) ? 'Table !' : 'Table') : 'Start game'; if (pb && pb.textContent !== want) pb.textContent = want; }   // once a game exists the button is the way back to it (run-4 R4-4)
  const v = table.view(); if (!v.ready || !pd() || !pd().bag) return;
  const bag = pd().bag, g = v.game, me = v.me, dm = g.dm || v.host;
  try { registerGuard(table, pd()); } catch (e) { console.warn('hand guard', e); }   // PD-365: the sheet follows the table's weapon rule during that character's fight
  if (pd().refreshSheet && pd().handsOf) { const sig = JSON.stringify(Object.values(g.cards).filter(c => (bag.characters || []).some(x => x.id === c.card.cid)).map(c => (pd().handsOf(c.card.cid) || []).map(h => h.id + h.state))); if (last.hands !== undefined && sig !== last.hands) pd().refreshSheet(); last.hands = sig; }   // PD-370: an open sheet shows a weapon drawn or dropped at the table at once
  if (v.iAmHost && !g.dm) { table.submit('g/dm', { to: me }); return; }   // the creator becomes the DM (JC-8)
  const stand = tickStandIn(table, v, monstersInUse); if (stand === 'busy') return;   // MD-18: before anything this device would publish as DM
  if (dm === me && tickMenuPause(table, g)) return;   // MD-157: the change itself brings the next tick
  tickGuests(table, table.view(), soloNow());   // MD-129
  if (dm !== me) takeHits(table, table.view().game, me, pd());
  const cid = LS('md.table.cid'), ch = cid && (bag.characters || []).find(c => c.id === cid);
  if (ch && !guestEntry(table.view().game, me)) {
    const mine = firstOf(g, me), busy = Object.entries(g.cards).some(([u, c]) => u !== me && !c.away && c.card.cid === cid);
    if (!busy && !(mine && mine.card.cid === cid && !mine.away)) last.card = '';   // the character was freed for us (leave or DM-granted claim): publish again
    const card = cardFor(ch), sig = JSON.stringify(card);
    if (sig !== last.card) { last.card = sig; table.submit('g/card', { card }); if (!(firstOf(g, me) || {}).token) table.submit('g/token', { token: { kind: 'disc', color: hexOf(card.name), initial: initialOf(card.name) } }); }
  }
  for (const [id, e] of entriesOf(g, me)) {   // MD-19: the others on this phone are kept up to date the same way, and come back when their member does
    const also = e.of && (bag.characters || []).find(c => c.id === e.card.cid); if (!also) continue;
    const card = cardFor(also), sig = JSON.stringify(card), sent = last.also || (last.also = {});
    if (e.away) delete sent[id];   // asked again until it takes: just after joining the table may not take it yet
    if (sent[id] !== sig) { sent[id] = sig; table.submit('g/card', { card, also: true }); if (!e.token) table.submit('g/token', { cid: card.cid, token: { kind: 'disc', color: hexOf(card.name), initial: initialOf(card.name) } }); }
  }
  for (const c of bag.characters || []) if (c.public && !(g.pool && g.pool[c.id]) && !Object.values(g.cards).some(x => !x.away && x.card.cid === c.id) && !(last.shared || (last.shared = {}))[c.id]) { last.shared[c.id] = 1; table.submit('g/share', { card: cardFor(c) }); }   // PD-332: public characters offer themselves on joining
  const log = bag.log || [];   // `foe`: a monster's save. Its total and modifier are the DM's; the table reads whether it held (MD-124)
  if (last.ts === undefined) last.ts = log.length ? log[log.length - 1].ts : Date.now();   // only rolls made after joining
  for (const e of log) if (e.ts > last.ts) { last.ts = e.ts; if (e.foe) continue; const r = publicRoll({ ...e, label: rollLabel(bag, e) }); if (r) table.submit('g/roll', { roll: { ...r, at: e.ts } }); else if (e.secret && dm !== me) { const sr = publicRoll({ ...e, label: rollLabel(bag, e), secret: false }); if (sr) stripNote(table, table.whisper(dm, { t: 'secret', roll: sr }) ? 'Your secret roll went to the DM only.' : 'The DM cannot be reached: your secret roll was not sent.'); } }   // a secret roll goes to the DM only (JC-117)
  { const ak = activeKey(g), prev = last.active; last.active = ak;
    if (ak && ak !== prev && ak[0] === 'c' && pd().playAs && plays(g, ak, me, { isDM: dm === me }) === 'me') pd().playAs(ak.slice(2));   // R4-3: the Sheet tab shows whose turn it is, when I play them   // PD-342 E4: after my turn, cover the screen for the next person (opt-in: 'Pass the device after my turn')
    if (prev && ak !== prev && LS('md.table.passafter') === '1' && inHand(g, me, prev) && !several(g, me, dm === me)) showCover(`Pass the device${ak ? ': ' + (ak[0] === 'c' ? ((Object.values(g.cards).find(c => c.card.cid === ak.slice(2)) || {}).card || {}).name || '' : ak.slice(2)) + ' is up' : ''}`); }
  tickPhone(table, table.view().game, me, dm === me);   // MD-19: whose view this is, before anything acts for them
  tickDecide(table, g, dm === me && soloNow());   // PD-466: before anything that goes by itself
  if (dm === me) tickGuestClock(table, table.view(), { hold: !!table.view().game.halt || waits(table) || undoPending() });   // MD-129: nobody waits long for a guest
  tickChain(table, g, dm === me);   // MD-35: before anything that goes by itself
  tickAllow(table, table.view().game, me, dm === me);   // PD-425
  tickUndo(table, g, me);   // PD-464
  packTorches(table, table.view().game);   // MD-108
  tickPowers(table, g, me, dm === me, pd());   // MD-28
  tickChecks(table, table.view().game);   // MD-52
  tickShape(table, table.view().game, me, dm === me, pd());   // MD-52: after the hits of the last tick have landed on the sheets
  tickBoons(table, table.view().game, me, dm === me, pd());   // MD-50
  let asked = dm === me && (tickHard(table, table.view().game) || tickSneak(table, table.view().game));   // MD-170: before the first bot moves
  tickFlight(table, table.view().game, me, dm === me);   // MD-53
  if (dm === me && !waits(table) && tickCreep(table, table.view().game)) asked = true;   // MD-171: heard or not, before they go on
  tickHits(table, g, dm === me, pd());   // P17-1
  tickRebuke(table, table.view().game, me, dm === me, pd());   // MD-293
  if (dm === me) tickCalls(table, table.view().game);   // MD-129: a guest's order is weighed before the bots act on it
  tickBots(table, asked ? table.view().game : g, pd(), last.bots = last.bots || {}, { autoMonsters: autopilotOn(g), fought: g1 => (g1.bodies || []).length > 0 || (sceneRolls(table).from !== undefined && (g1.combats | 0) > sceneRolls(table).from), share: g1 => seenShare(loadLocal(table), g1.map), solo: dm === me && soloNow(), mat: soloNow() || !(table.view().members || []).some(m => !m.me && m.online), creep: (g1, k) => creep(table, g1, k), real: dm === me ? realFor(table) : null, rolled: k => lurkRoll(table.view().game, k), say: (n, own, ev) => { mapNote(n, { quiet: true }); if (dm === me && g.enc && !own) table.submit('g/elog', { text: n, ...(ev !== undefined ? { ev } : {}) }); } });   // PD-342: a character flagged as bot-played is played by the device that holds it (its player's, or the DM's for a seat); the DM device plays monsters
  if (dm === me) tickOver(table, table.view().game, soloNow());
  if (dm === me) tickOnward(table, table.view().game, soloNow(), page && page.scene ? page.scene.rng : null);   // nothing new for three rounds: on to the next scene
  if (dm === me) tickPoints(table, table.view().game, soloNow());   // MD-81
  if (dm === me) tickNewcomers(table, table.view().game, soloNow() && !arriving()).catch(e => console.warn('newcomer', e));   // MD-51
  if (!g.halt) tickBurst(table, g, dm === me, pd());   // PD-371
  tickCast(table, table.view().game, me, dm === me, pd(), x => { const lm = loadLocal(table); return lm && lm.staged ? areaTargets(x, lm.staged).map(k => k.slice(2)) : []; });   // PD-465
  if (dm === me && !decides(table) && !manual(table)) tickAward(table, g, soloNow(), 5000, playsItself(table));   // PD-452
  if (dm === me && soloNow() && !decides(table) && !manual(table)) tickLevels(table, table.view().game, pd());
  tickConc(table, table.view().game, dm === me, pd());   // MD-35
  tickFx(table, g, me, dm === me, pd()); tickRest(table, g, me, dm === me, pd()); tickLoot(table, g, me, dm === me, pd());   // PD-360: XP for characters this device holds without a person
  { const g = table.view().game;   // as it is now: what the bots queued a moment ago sets off at once
  if (dm === me && !g.halt && g.enc && g.enc.phase === 'free' && g.enc.queue.length && !dmCall(g, dm) && !waits(table) && LS('md.table.autorelease') !== '0') {   // PD-342: a bot's queued move is released for the DM (a person's is the DM's to release)
    const out = leaving(table), byBot = x => Object.values(g.cards).some(c => !c.away && c.bot && 'c:' + c.card.cid === x.key), crew = Object.values(g.cards).every(c => c.away || c.bot || guestly(g, c)), rel = last.rel || (last.rel = new Set()), stay = readers(table);   // MD-40: a party of only bots has nobody to wait for: they set out together, one just behind the other
    const q0 = g.enc.queue.find(x => !x.hold && !stay.has(x.key) && (!g.allow || x.a === dm || byBot(x))) || g.enc.queue[0];
    const theirs = q => isGuests(g, q.key) && (q.a === dm || !g.allow);   // MD-129: nobody has to tap for a guest's hero: the walk the table queued for it, or the guest's own where nobody asks
    const go = crew || out ? g.enc.queue.filter(x => !x.hold && (byBot(x) || theirs(x) || (out && x.a === dm))) : [q0].filter(q => byBot(q) || theirs(q) || (Object.values(g.cards).some(c => !c.away && 'c:' + c.card.cid === q.key) && g.allow && q.a === dm));
    go.filter(q => !rel.has(q.id) && !stay.has(q.key)).forEach((q, i) => { rel.add(q.id); setTimeout(() => { try { if (waits(table) || readers(table).has(q.key)) { rel.delete(q.id); return; } const cur = table.view().game; if (cur.enc && cur.enc.queue.some(x => x.id === q.id)) table.submit('g/qgo', { id: q.id }); } catch {} rel.delete(q.id); }, crew || out ? 40 + 90 * i * waitK(g) : 600 * waitK(g)); });
  }
  }
  if (stand !== 'hold') sendHome(table, dm === me, pd());   // the bots' sheets that came with the DM role go when it does (P29-3)
  if (dm === me) for (const [id, c] of Object.entries(g.cards)) if (c.seat && !c.away) {   // run-1 F5: a seat held by this device is republished when its HP or conditions change, so the table, the strip and snapshots see them (they were frozen at the moment of seating)
    const ch = (bag.characters || []).find(x => x.id === c.card.cid); if (!ch) continue;
    const card = cardFor(ch), sg = JSON.stringify(card), sl = last.seatSig || (last.seatSig = {});
    if (sl[id] !== sg) { const first = sl[id] === undefined; sl[id] = sg; const key3 = x => JSON.stringify([x.hp, x.ac, x.speed, x.init, x.dv || 0, x.slots || 0]); if (!first || key3(c.card) !== key3(card)) table.submit('g/seat', { bot: !!c.bot, card, token: c.token }); }
  }
  if (dm === me) { tickTracker(table, g); watchStandIn(table, table.view().game); tickEntry(table, g); const rk = g.enc && g.enc.phase === 'combat' ? g.enc.round : 0; if (rk && rk !== last.autoRound) { last.autoRound = rk; try { autoSnapshot(table, g); } catch {} } else if (!rk) last.autoRound = 0; }
  if (dm === me) tickPops(table, g, pd()); else forgetPops();
  showDice(table, g, dm === me && !playerViewOn(table)); showPops(table, g, dm === me && !playerViewOn(table)); showMoments(table, table.view().game);
  if (dm === me) noteRest(table, table.view().game);   // MD-31
  if (dm === me) tickWorld(table, table.view().game);   // MD-30
  if (dm === me && !g.halt && tickChests(table, table.view().game, pd())) table.emit('state');   // MD-175: what an opened chest held
  if (dm === me && !g.halt && !arriving() && tickTraps(table, table.view().game, pd())) table.emit('state');   // MD-238
  if (dm === me && !g.halt && tickPatrons(table, table.view().game, pd())) table.emit('state');   // MD-242
  if (dm === me && !g.halt && !arriving() && tickHerd(table, table.view().game)) table.emit('state');   // MD-253
  if (dm === me) tickBodies(table, table.view().game, pd());   // PD-469: what a searched body held
  if (dm === me && settleFeats(table, table.view().game)) table.emit('state');   // MD-24: what a look over something showed
  if (tickPets(table, table.view().game)) table.emit('state');   // MD-253
  if (dm === me) tickStory(table, table.view().game);   // MD-33
  if (dm === me && !arriving() && tickSaga(table, table.view().game)) table.emit('state');   // MD-251
  if (dm === me && !arriving() && tickCampaign(table, table.view().game)) table.emit('state');   // MD-244
  if (dm === me && !arriving() && tickQuests(table, table.view().game)) table.emit('state');
  if (dm === me && !arriving() && tickFolk(table, table.view().game)) table.emit('state');
  if (dm === me && speakUp(table)) for (const p of untold(table, table.view().game)) if (tellUntold(table, p)) table.emit('state');   // MD-25: a freed captive tells what they know
  if (dm === me && resolveDoors(table, g)) table.emit('state');   // PD-346: doors opened, closed, unlocked or found
  if (dm === me && !arriving() && !waits(table)) tickLamps(table, table.view().game);   // MD-102: the bots make light before they look around
  if (dm === me && autoReveal(table, table.view().game)) table.emit('state');   // PD-345: sight reveals the map first, then what stood in it
  if (dm === me && playsItself(table) && !g.halt && !waits(table) && calmDue(g)) table.submit('g/enc', { calm: true });   // MD-67
  if (dm === me) { last.standoff = standoff(last.standoff, g);   // MD-73
    if (last.standoff && last.standoff.due && playsItself(table) && !g.halt && !waits(table)) { last.standoff = null; const go = quitters(g); if (go.length) { table.submit('g/elog', { text: 'Nobody can get at the other.', ev: { k: 'talk', w: `${go.map(k => k.slice(2)).join(', ')} ${go.length > 1 ? 'have' : 'has'} had enough, and ${go.length > 1 ? 'leave' : 'leaves'}` } }); for (const key of go) { table.submit('g/down', { key, fled: true }); table.submit('g/unplace', { key }); } } } }
  if (dm === me && !waits(table) && lurkTick(table, g, { auto: autopilotOn(g) })) table.emit('state');   // PD-348.23: monsters out of the party's sight live on this device only
  if (dm === me && !waits(table) && !arriving() && autopilotOn(g) && millTick(table, g)) table.emit('state');   // MD-89: and mill about while the party explores
  if (dm === me && !arriving()) revealDue(table, g);   // PD-342: hidden monsters, rewards and captives join the board when their cell is revealed
  if (dm === me && g.enc && g.enc.phase === 'rolling' && !waits(table)) { if (!last.rolling || Date.now() - last.rolling > 2000) { last.rolling = Date.now(); table.submit('g/init', { rolls: rollInitiative(g) }); } } else last.rolling = 0;   // MD-289: asked again when it is still waiting: at the fastest pace one fight can end and the next begin between two looks
    // PD-342: a visible monster starts initiative by itself
  if (dm === me) { publishMap(table, g); const I = bag.init || { rows: [] }, hr = hiddenRowsOf(), wn = noteWithheld((I.rows || []).filter(r => monsterWithheld(g, r)).length), sig = JSON.stringify(projectTracker({ rows: (I.rows || []).map(r => hr.includes(r.name) || monsterWithheld(g, r) ? { ...r, vis: 'hidden' } : r), round: I.round, turn: I.turn })); const rows = JSON.parse(sig).rows.length; if (rows) last.hadRows = true; if (sig !== last.proj && (rows || last.hadRows)) { last.proj = sig; table.submit('g/proj', { proj: JSON.parse(sig) }); } }   // a new DM device with an empty tracker must not wipe the table's last projection: it offers Rebuild instead
}

// Invite links must not point at localhost: a phone cannot reach it. The browser cannot learn the PC's LAN address, so the DM types it once (host:port, e.g. 192.168.1.20:8123) and it is remembered.
export const isLocalHost = h => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1)$/.test(h);
export function inviteBase(loc = location, saved = '') {
  const lan = String(saved || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (isLocalHost(loc.hostname) && /^[\w.-]+(:\d+)?$/.test(lan)) return loc.protocol + '//' + lan + loc.pathname;
  return loc.origin + loc.pathname;
}
const LAN_KEY = 'md.table.lan';
const savedLan = () => { try { const m = /[?&]lan=([^&]+)/.exec(location.search); if (m) localStorage.setItem(LAN_KEY, decodeURIComponent(m[1])); return localStorage.getItem(LAN_KEY) || ''; } catch { return ''; } };

/* the pane beside the dice, and (MD-216) the side of the game's own page, where the map keeps 420 px (look.css) */
const PANE = { key: 'md.table.width', prop: '--tablew', usual: 420, most: () => innerWidth * 0.9, name: 'Resize the table pane' }, SIDE = { key: 'md.table.side', prop: '--side', usual: 380, most: () => innerWidth - 420, name: 'Resize the side panel' };
/** Desktop: the left edge of the pane drags to make it wider or narrower; arrow keys do the same, a double click goes back to the usual width. Kept on this device. */
function widthGrip(d, { key, prop, usual, most, name }) {
  const clampW = w => Math.round(Math.max(320, Math.min(most(), w)));
  const grip = document.createElement('div'); grip.className = 'tdgrip'; grip.tabIndex = 0; grip.title = 'Drag to resize; double-click for the usual width';
  for (const [k, v] of Object.entries({ role: 'separator', 'aria-orientation': 'vertical', 'aria-label': name, 'aria-valuemin': 320 })) grip.setAttribute(k, v);
  let w = usual; const show = n => { w = n; document.documentElement.style.setProperty(prop, w + 'px'); grip.setAttribute('aria-valuenow', clampW(w)); grip.setAttribute('aria-valuemax', clampW(1e5)); };
  const done = () => { try { localStorage.setItem(key, String(w)); } catch {} refitMap(true); if (table && table.active) table.emit('state'); };
  { let n = usual; try { n = +localStorage.getItem(key) || usual; } catch {} show(n); }   // as it was kept: a window too small for it now only shows it narrower (the CSS holds the limits)
  let from = null;
  grip.onpointerdown = e => { if (e.button) return; e.preventDefault(); from = { x: e.clientX, w: clampW(w) }; grip.setPointerCapture(e.pointerId); grip.classList.add('on'); };
  grip.onpointermove = e => { if (from) show(clampW(from.w + from.x - e.clientX)); };
  grip.onpointerup = grip.onpointercancel = e => { if (!from) return; const moved = e.clientX !== from.x; from = null; grip.classList.remove('on'); if (moved) done(); };
  grip.ondblclick = () => { show(usual); done(); };
  grip.onkeydown = e => { const n = { ArrowLeft: 40, ArrowRight: -40 }[e.key]; if (n) { e.preventDefault(); show(clampW(clampW(w) + n)); done(); } };
  return grip;
}
let page = null;   // PD-475, play.html: {el, title, start, scene} = the table is the whole page, with no way to close it
/* PD-476: play.html opens on a start screen. A reload in this tab goes back to where it was; a fresh visit starts there, with Continue for a stored table. */
const IN_KEY = 'md.play.in';
function syncStart() { if (!drawer || !drawer.start) return; const on = drawer.atStart || !table.active; drawer.classList.toggle('atstart', on); drawer.start.el.hidden = !on; drawer.start.sync({ table, drawer, on }); }
function setStart(on, step) { drawer.atStart = on; try { sessionStorage.setItem(IN_KEY, on ? '0' : '1'); } catch {} syncStart(); if (on && step === 'who') drawer.start.who(); if (table.active) table.emit('state'); }
function watchStart() {
  if (!drawer.start) return;
  if (table.active && !drawer.was) { drawer.was = true; drawer.atStart = false; try { sessionStorage.setItem(IN_KEY, '1'); } catch {} }
  else if (!table.active && drawer.was) { drawer.was = false; drawer.atStart = true; }
  page.flow.watch();
  syncStart();
}
/** The sibling of toggleTable: mount the table in `el` as the whole page. */
export function mountTablePage(el, opts = {}) { page = { ...opts, el }; document.body.classList.add('tablepage'); return toggleTable(true); }
/** Another page of this browser holds the table (PD-475): say so, and offer to move it here. */
function awayNote(take) {
  awayDone();
  const box = document.createElement('div'); box.className = 'awaybox'; box.dataset.away = '';
  const p = document.createElement('p'); p.textContent = 'The table is open in another window or tab.';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.textContent = 'Use the table here'; b.onclick = () => { b.disabled = true; take(); };
  box.append(p, b); drawer.classList.add('elsewhere'); drawer.append(box);
}
function awayDone() { drawer.classList.remove('elsewhere'); const b = drawer.querySelector(':scope > .awaybox'); if (b) b.remove(); }
const soloNow = () => isSolo(table, table.view(), drawer && drawer.solo);
export function toggleTable(force) {
  if (!drawer) {
    const st = document.createElement('style'); st.textContent = CSS + STORY_CSS + QUEST_CSS + POP_CSS + MOMENTS_CSS + SCENE_CSS + PARTY_CSS + LOG_CSS + HOME_CSS + OVER_CSS + DSAVE_CSS + TRADE_CSS + CONN_CSS; document.head.append(st);
    const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = new URL('../../lib/game_table/src/table.css', import.meta.url).href; document.head.append(lk);
    drawer = document.createElement('div'); drawer.id = 'tabledrawer'; drawer.setAttribute('role', 'complementary'); drawer.setAttribute('aria-label', (page && page.title) || 'Table');
    const head = document.createElement('div'); head.className = 'tdhead'; head.innerHTML = '<b></b>'; head.firstChild.textContent = (page && page.title) || 'Table';
    const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Close'; x.setAttribute('aria-label', 'Close the table'); x.className = 'gt'; x.onclick = () => toggleTable(false); if (!page) head.append(x);
    const root = document.createElement('div'); root.className = 'tdroot'; if (page) { drawer.classList.add('page'); drawer.append(head, widthGrip(drawer, SIDE)); } else drawer.append(head, widthGrip(drawer, PANE));
    if (isLocalHost(location.hostname)) {   // invite links built from localhost do not work on other devices
      const box = document.createElement('div'); box.className = 'lanbox'; box.dataset.lan = '1';
      const lab = document.createElement('label'); lab.textContent = 'Invite link address (this page is on localhost; phones need your PC\u2019s LAN address, e.g. 192.168.1.20:' + (location.port || '80') + ')';
      const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = '192.168.1.20:' + (location.port || '80'); inp.value = savedLan(); inp.setAttribute('aria-label', 'LAN address for invite links');
      inp.onchange = () => { try { localStorage.setItem(LAN_KEY, inp.value.trim()); } catch {} if (table) { table.base = inviteBase(location, inp.value); table.emit('state'); } };
      lab.append(inp); box.append(lab); drawer.append(box); drawer.lanbox = box;
    }
    const lobbyBtn = txt => [...root.querySelectorAll('button')].find(b => b.textContent.trim() === txt);
    const justMe = async () => { drawer.solo = true; let n = ''; try { n = localStorage.getItem('game_table/name') || ''; } catch {} try { await table.start(n.trim() || 'Me'); } catch (e) { console.warn(e); } };
    const click = txt => { const b = lobbyBtn(txt); if (b) b.click(); };
    drawer.invite = () => click('Add players');
    const menu = document.createElement('div'); menu.className = 'startmenu'; menu.style.cssText = 'display:grid;gap:8px;margin:0 0 12px';   // PD-342 E0: Start game -> Just me | Table (New | Join)
    const mk = (label, sub, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.dataset.start = label; b.innerHTML = `<b></b><br><small></small>`; b.querySelector('b').textContent = label; b.querySelector('small').textContent = sub; b.onclick = fn; return b; };
    menu.append(mk('Just me', 'Set up and play a scene on this device, no invites', justMe), mk('New table', 'Invite other players to your table', () => click('Start table')), mk('Join a table', 'Paste or scan an invite', () => click('Join table')));
    if (page && page.start) {   // PD-476: the start screen; New game, the party and New scene are game/gameflow.js's
      const LAN = 'md.table.lan', flow = page.flow;
      flow.bind({ table: () => table, drawer, setStart, startSolo: justMe,
        startHost: name => { const inp = root.querySelector('input[placeholder="Your name"]'); if (inp) inp.value = name || 'Host'; click('Start table'); },
        invite: drawer.invite,
        play: cid => { try { localStorage.setItem('md.table.cid', cid); } catch {} last.card = ''; table.emit('state'); },
        tokenImage });
      drawer.start = page.start({ flow, back: () => setStart(true),
        join: () => { drawer.solo = false; drawer.atStart = true; click('Join table'); },
        lan: { needed: isLocalHost(location.hostname), hint: '192.168.1.20:' + (location.port || '80'), get: savedLan, set: v => { try { localStorage.setItem(LAN, v); } catch {} table.base = inviteBase(location, v); if (drawer.lanbox) drawer.lanbox.querySelector('input').value = v; } } });
      drawer.menu = drawer.start.menu; drawer.append(drawer.start.el);
    } else { drawer.append(menu); drawer.menu = menu; }
    drawer.append(root); ((page && page.el) || document.body).append(drawer);
    const loop = /[?&]tablenet=loopback/.test(location.search);
    table = mountTable({ root, appId: 'pretty-dice', key: 'md.game_table/v1', game, renderGame, net: loop ? openLoopbackRoom : undefined, base: inviteBase(location, savedLan()), makeRoom });
    foldModals(drawer);   // PD-467
    /* MD-280: a class and not #tabledrawer:has([data-home]): with that, every change in the panel made the browser work out the style of everything in it again (about 40 ms with a large world map open) */
    const homed = () => { for (const [cls, sel] of [['homed', '[data-home]'], ['mapedit', '[data-editmap]']]) drawer.classList.toggle(cls, !!drawer.querySelector(sel)); }; new MutationObserver(homed).observe(drawer, { childList: true, subtree: true }); homed();
    /* MD-22: the library's Join window says what others can see too, however it was opened (the button, or an invite link) */
    new MutationObserver(recs => { for (const r of recs) for (const n of r.addedNodes) { const h = n.classList && n.classList.contains('modal-back') && n.querySelector('.modal > h2'); if (h && h.textContent === 'Join table') h.after(connNote()); } }).observe(document.body, { childList: true });
    wireWhispers(table); window.__pdTable = table; table.pdInbox = inbox;   // tests read the private inbox
    if (drawer.start) { drawer.was = table.active; let inside = false; try { inside = sessionStorage.getItem(IN_KEY) === '1'; } catch {} drawer.atStart = !table.active || !inside; table.on('state', watchStart); watchStart(); }
    if (onePageOn(location.search)) watchPages(table, { away: awayNote, back: awayDone });
    setInterval(() => { try { if (timer && !document.hidden && table.active && waitK(table.view().game) < .5) tick(); } catch {} }, 170);   // MD-42: Ludicrous does not wait for the ordinary round of looking
    timer = setInterval(() => { watchStart(); if (drawer.menu && !drawer.start) drawer.menu.hidden = !!(table.active || (table.view && table.view().ready)); tick(); const lb = drawer.lanbox; if (!root.querySelector('[data-home]')) { if (lb && lb.parentNode !== drawer) drawer.insertBefore(lb, drawer.start ? drawer.start.el : drawer.menu); if (sheetId()) dropHome(); } if (lb) { const v = table.view(); lb.hidden = !!(table.active && v && v.me && !v.iAmHost) || !!(drawer.solo && table.active && !(v.members || []).some(m => !m.me)); if (!table.active && drawer.solo && !(drawer.start ? drawer.start.el.hidden : drawer.menu.hidden) && drawer.wasOn) drawer.solo = false; drawer.wasOn = !!table.active; }   /* only the host makes invite links */ const b = document.getElementById('partybtn'); if (b) { if (table.active) b.dataset.live = '1'; else delete b.dataset.live; } }, POLL_MS);
    drawer.hidden = false; if (!page) document.body.classList.add('tableopen'); return table;
  }
  if (page) { if (table.active) table.emit('state'); return table; }
  drawer.hidden = force === undefined ? !drawer.hidden : !force; if (drawer.hidden) dropHome(); else backHere(); document.body.classList.toggle('tableopen', !drawer.hidden);
  if (!drawer.hidden && table.active) table.emit('state');   // the bag may have changed meanwhile: a new character must be there to add, without a reload
  return table;
}
