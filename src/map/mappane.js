/* v5.2 map pane: a 2D canvas in the Table drawer (docs/design/v5.2-map.md, JC-129). Players see the projected map from the op log;
   the DM edits the FULL map, stored on this device only (localStorage, never an op) and publishes projectMap() as g/map. Tap-tap movement with a priced path preview. */
import { lights } from './flare.js';
import { floorsOf } from './floors.js';
import { drawTile, liftCover, bandOf, drawChest, kitOf, solidify } from './tiles.js';
import { castOwn, dmCast } from '../table/castrun.js';
import { stanceWords, standCost, slowed, stanceOf, helpless, walkPays } from '../table/stance.js';
import { TABLE_CONDS, namesOn } from '../table/conds.js';
import { distOf } from '../table/range.js';
import { originOk } from '../table/spells.js';
import { designFog } from './provisional.js';
import { shapeCells, floodCells } from './shapes.js';
import { byDanger, nextName, namesInUse, rowOf } from './newmon.js';
import * as hist from './undo.js';
import { editOf, isEditing, setEdit, draftPos, commitPlan } from './editmode.js';
import { editView, boardTool, isPaint, toolHelp, resetBar, thingPicked, ui as bar } from './editbar.js';
import { wholeSheet, waysSheet, featsSheet, blankMap, setLock } from './wholemap.js';
import { makeMap, setKind, kindAt, encode, decode, seen, blocks } from './grid.js';
import { isDark, seenFrom, outOfLight, darkView, lampsOn, partyOn } from '../table/lamps.js';
import { litCells, dimness } from './light.js';   // MD-102
import { goneByLantern, drawLanterns } from './lamppost.js';   // MD-297
import { moodPart, seesOn, farInLight, tintsOf } from './scenetables.js';
import { notices, inEarshot, approach, dueRound } from './lurk.js';
import { countMoves, millRound } from './mill.js';   // MD-89
import { haloConds, colorMap, arcs } from './halo.js';
import { findWay, doorInWay, stands, overlaps, fits, sidesOf, landed } from './path.js';
import { provokes } from './oa.js';
import { warnedOf } from '../table/pd-game.js';
import { planPlace, planReveal, refusal } from './actions.js';
import { projectMap, rowCid } from '../table/project.js';
import { PAUSED } from '../table/pause.js';
import { askFirst, offWhy, allowSettings } from '../table/allowpane.js';
import { tokenMeant, plays } from '../table/now.js';
import { autopilotOn } from '../table/encpane.js';
import { tidOf, reactionSpent, isOut, captives, isLost, activeKey } from '../table/encounter.js';
import { rulesetOfTable } from '../rulesets/table.js';
import * as bgm from './bg.js';
import { isGone } from '../table/dead.js';
import { fightBox, roomy, cellFor, framing } from './frame.js';
import { fleeing } from '../table/flight.js';   // MD-53
import { unaware } from '../table/quiet.js';   // MD-171
import { walks } from '../table/flee.js';
import { pickMode } from '../table/habits.js';   // MD-178
import { dragOf, isAlly, plainName, foundAs } from '../table/npc.js';
import { lettersFor } from '../table/initials.js';
import { tokenBar } from '../table/hppane.js';
import * as mo from './motion.js';
import { drawShot, lookOfSpell } from './shots.js';
import { badgeFor, drawBadge, roundBadge } from './classbadge.js';
import { noteUnder } from './motiondraw.js';
import { drawTag, numberOf, FOE_DISC } from './emoji.js';
import { tokenLook, partyPics, picFor, drawPic, isPic, fade } from './tokenpic.js';
import { unveiling } from './unveil.js';
import { describeCell } from './describe.js';
import { attachInspect, describing, setDescribing } from './inspect.js';
import { homeSheets } from '../table/sheets.js';
import { drawMire } from './mireart.js';   // MD-209
import { GROUND, groundFor } from '../table/mire.js';
import { cellsOf, targets, snap45, SHAPES, ABILITIES } from './template.js';
import { layersFor, tokenLayer, layerControls, layersOff, playerViewOn, renderPlayerView } from './layers.js';

const HP_TONE = { ok: '#3fae5a', half: '#e0a02a', low: '#e0483a' };
/** PD-442: a token's hit points as a small bar along its foot, sized with the token. A rough one (what players see of a monster) is three blocks. */
function drawBar(x, b, left, top, r) {
  const h = Math.max(3, Math.round(r * .12)), w = Math.round(r * .84), X = Math.round(left + (r - w) / 2), Y = Math.round(top + r - h - 1), gap = b.of ? Math.max(1, Math.round(r * .04)) : 0;
  x.fillStyle = '#000'; x.fillRect(X - 1, Y - 1, w + 2, h + 2); x.fillStyle = '#4a4f5c';
  if (!b.of) { x.fillRect(X, Y, w, h); x.fillStyle = HP_TONE[b.tone]; if (b.f > 0) x.fillRect(X, Y, Math.max(1, Math.round(w * b.f)), h); return; }
  for (let i = 0; i < b.of; i++) { const a = Math.round((w + gap) * i / b.of), z = Math.round((w + gap) * (i + 1) / b.of) - gap; x.fillStyle = i < b.n ? HP_TONE[b.tone] : '#4a4f5c'; x.fillRect(X + a, Y, z - a, h); }
}
const st = { cell: 40, tool: 'move', sel: null, dest: null, placeKey: '', local: null, localSig: '', aim: null };
const imgs = new Map();
const hueOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 50% 50%)`; };
import { host } from '../table/host.js';
import { lockBonus, cleanDc, dcAt, lockPart, lockStep, LOCK_STEP_KEY } from '../table/locks.js';
import { entryPart, MAX_ENTRIES, wayDir } from './entries.js';
import { featPart, plainFeat, FEATS_MAX } from './features.js';
import { talkTo, leanOf, coldWords, insultWords } from './patrons.js';
import { BEASTS, beastWarns } from './beasts.js';
import { petOf, petWatches, spiritOf } from '../table/pets.js';
import { peoplePart, tells, person } from './people.js';
import { chestPart } from './chests.js';
import { trapPart, NEAR as TRAP_NEAR } from './traps.js';
import { openFeats, featsOn, lookFinds, capFirst } from '../table/feats.js';
import { hunches, answered } from '../table/secrets.js';
import { keyFor, keyName as ringName } from '../table/keys.js';
import { aboutThere } from './vault.js';
import { mostSharp, lookAfter } from './sharp.js';
import { drawWay, drawExit, drawPin, drawAim } from './waymark.js';
import { listeners, guestMay } from '../table/orders.js';
import { deadTag } from '../table/dead.js';
import { openBodies, atBody } from '../table/bodies.js';
import { bodyRule, houseRule } from '../table/allow.js';
import { keyOf } from '../table/owners.js';
import { inHand, handKey, handEntry } from '../table/hand.js';
/** PD-469: where a monster fell. */
/** MD-24: a thing in the room: a small cream star, unlike cover (squares), tokens (discs) and prizes (diamonds); hollow and violet while only the DM knows of it, dim when it has told what it hid. */
function drawFeat(x, f, C, hidden) { const R = Math.max(5, C * .36), cx = f.x * C + C / 2, cy = f.y * C + C / 2; x.save(); if (f.told) x.globalAlpha = .45; x.beginPath(); if (f.who) { x.arc(cx, cy - R * .42, R * .42, 0, 7); x.moveTo(cx + R * .8, cy + R); x.arc(cx, cy + R, R * .8, 0, Math.PI, true); } else for (let i = 0; i < 8; i++) { const r = i % 2 ? R * .38 : R, a = i * Math.PI / 4; x.lineTo(cx + r * Math.sin(a), cy - r * Math.cos(a)); } x.closePath(); x.lineJoin = 'round'; x.lineWidth = Math.max(1.5, C * .07); if (hidden) x.strokeStyle = '#c9a0ff'; else { x.strokeStyle = '#1a1206'; x.stroke(); x.fillStyle = '#fff3d6'; x.fill(); } if (hidden) x.stroke(); x.restore(); }
/** MD-242: a guest of a tavern looks like what they are, with a plain rim: no foe until there is a fight. False without a picture. */
function drawGuest(x, f, C, again) {
  const kind = f.beast ? BEASTS[f.beast].pic || f.beast : f.kind; if (!kind) return false; const em = picFor('m:' + kind, kind, '', '', again), at = f.beast ? mo.look('b:' + f.id, f) : f, cx = at.x * C + C / 2, cy = (at.y - (at.lift || 0)) * C + C / 2;
  x.save(); x.beginPath(); x.arc(cx, cy, C / 2 - 3, 0, 7); x.fillStyle = em ? FOE_DISC : hueOf(kind); x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#000'; x.stroke();
  if (em) drawPic(x, em, cx, cy, C); else { x.fillStyle = '#fff'; x.font = `700 ${C * .42}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(f.beast ? kind[0].toUpperCase() : f.name[0], cx, cy); } x.restore(); return true;
}
/** MD-253: the animal that came along, small, at the foot of its hero's token (the corner that is free: badge, letters and bar have the others). False when it is not there. */
function drawPet(x, g, key, cx, cy, r, C, again) { const own = key[0] === 'c' && r >= 18, l = own ? [petOf(g, key), spiritOf(g, key)].filter(p => p && !p.away) : []; l.forEach((p, i) => {
    const h = mo.hopOf(p), to = h && g.pos[h.to] && seen(g.map, g.pos[h.to]) ? g.pos[h.to] : null, y = cy - i * r * .5; if (!to) return petAt(x, p, cx, y, r, again); const n = to.sz * C;   // MD-298
    petAt(x, p, cx + ((to.x + .12) * C + n * .2 - cx - r * .34) * h.f, y + ((to.y - h.lift) * C + n * .62 - y - r * .22) * h.f, r, again, 1 + .4 * h.f); }); return l.length > 0; }   // a familiar above an animal, when somebody has both
function petAt(x, p, cx, cy, r, again, big = 1) {
  const kind = BEASTS[p.beast].pic || p.beast, em = picFor('m:' + kind, kind, '', '', again), R = Math.max(8, r * .24) * big, px = cx + r * .34, py = cy + r * .22;
  x.save(); x.beginPath(); x.arc(px, py, R, 0, 7); x.fillStyle = em ? FOE_DISC : hueOf(kind); x.fill(); x.lineWidth = 1.5; x.strokeStyle = p.spirit ? '#9fd0ff' : '#e8e2d0'; x.stroke(); if (em) drawPic(x, em, px, py, R * 2); else { x.fillStyle = '#fff'; x.font = `700 ${R}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kind[0].toUpperCase(), px, py); } x.restore();
}
/** MD-236: about here somebody said to search: a dashed ring over the squares around it. */
function drawHunch(x, h, C) { const cx = h.x * C + C / 2, cy = h.y * C + C / 2, r = C * 1.7; x.save(); x.setLineDash([C * .35, C * .25]); for (const [w, c] of [[C * .16, 'rgba(0,0,0,.55)'], [C * .08, '#c9a0ff']]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); } x.restore(); }
function drawBody(x, b, C) { const n = b.sz * C, cx = b.x * C + n / 2, cy = b.y * C + n / 2, r = C * .2; x.save(); x.globalAlpha = b.done ? .35 : .9; x.lineCap = 'round'; for (const [w, c] of [[C * .16, '#000'], [C * .08, '#cfc6b0']]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.moveTo(cx - r, cy - r); x.lineTo(cx + r, cy + r); x.moveTo(cx + r, cy - r); x.lineTo(cx - r, cy + r); x.stroke(); } x.restore(); }
const keyName = (g, key) => key[0] === 'c' ? (((Object.values(g.cards).find(c => c.card.cid === key.slice(2)) || {}).card || {}).name || '?') + deadTag(g, key) : key.slice(2);
const tokenFor = (g, key) => key[0] === 'c' ? (Object.values(g.cards).find(c => c.card.cid === key.slice(2)) || {}).token : g.tokens[key];
const bgImgs = new Map();
/** The decoded background for a hash, or null while it is still loading or being whispered to us. */
function bgImage(t, hash, dm, redraw) {
  const hit = bgImgs.get(hash); if (hit) return hit.complete && hit.naturalWidth ? hit : null;
  bgImgs.set(hash, new Image());   // placeholder so the load starts once
  bgm.loadBg(hash).then(url => { if (!url) { bgImgs.delete(hash); bgm.request(t, dm, hash); setTimeout(redraw, 5000); return; } const im = new Image(); im.onload = redraw; im.src = url; bgImgs.set(hash, im); });
  return null;
}
/** A whisper about backgrounds ('bgreq' to the DM, 'bg' chunks to a player); true if consumed. */
export async function bgWhisper(t, from, d, dm, me) {
  if (!d || typeof d !== 'object') return false;
  if (d.t === 'bgreq' && dm === me && bgm.validHash(d.hash) && st.local && st.local.bg && st.local.bg.hash === d.hash) { await bgm.serve(t, from, d.hash); return true; }
  if (d.t === 'bg' && from === dm) { const url = await bgm.take(d); if (url) { bgImgs.delete(d.hash); t.emit('state'); } return true; }
  return false;
}
const lsKey = t => 'md.table.map.' + ((t.meta && t.meta.roomId) || 'x');
/** Everyone the DM can still put on the board: [key, name], characters first, then the tracker's monsters. */
const freeTokens = g => [...Object.values(g.cards).filter(c => c.card.cid).map(c => ['c:' + c.card.cid, c.card.name + deadTag(g, 'c:' + c.card.cid)]), ...(((host() && host().bag && host().bag.init && host().bag.init.rows) || []).filter(r => r.kind !== 'pc' && !rowCid(Object.values(g.cards), r)).map(r => ['m:' + r.name, r.name]))].filter(([k]) => !g.pos[k]);
const MAKE = ' make';   // the choice in the list that opens "Your monsters" (MD-27); no monster's name starts with a space
const pool = () => { try { return host().monsterPool() || []; } catch { return []; } };
/** A monster picked from the packs gets its tracker row when it is placed, not before: a pick that is dropped leaves nothing behind (PD-348.33). */
function rowForNew(t, key) {
  const pd = host(), name = key.slice(2), base = name.replace(/\s+\d+$/, ''), I = pd.bag.init || (pd.bag.init = { round: 1, turn: 0, rows: [] }); if ((I.rows || []).some(r => r.name === name)) return;
  const rec = pool().find(x => x.name === base); if (!rec) return; I.rows = [...(I.rows || []), rowOf(rec, name, houseRule(t.view().game, 'mhp') === 'roll')]; try { pd.save(); } catch {} try { if (typeof pd.renderLog === 'function') pd.renderLog(); } catch {}
}
const SIZES = { Large: 2, Huge: 3, Gargantuan: 4 };
/** Squares a side of a monster takes, from its stat block (run 16, 012: a Large snake got one square). */
const sizeOf = key => { try { return key[0] === 'm' ? SIZES[(host().monsterInfo(key.slice(2).replace(/\s+\d+$/, '')) || {}).size] || 1 : 1; } catch { return 1; } };
/** The in-memory DM map belongs to one room: a new table (another roomId) must not show or save the old one's map (run-2 R2-4). The first key ('x', before the room exists) is not a room. */
export function syncRoom(t) { const k = lsKey(t); if (st.roomKey !== k) { if (st.roomKey && st.roomKey !== 'md.table.map.x') { st.local = null; st.localSig = ''; } st.roomKey = k; } }

/** Tracker rows the DM keeps from players (for hidden monsters), read from the already-loaded local record. */
export const hiddenRowsOf = () => (st.local && st.local.hiddenRows) || [];
/** Once a map exists, a monster's initiative row stays private until its token stands on the board for players; a row added before placement used to be published (and kept in the public op log) (playtest run 10 P1). */
const SHOWMON = 'md.table.showmon';
const showMon = () => { try { return localStorage.getItem(SHOWMON) === '1'; } catch { return false; } };
export const monsterWithheld = (g, r) => !!((st.local || !showMon()) && r && r.kind !== 'pc' && !rowCid(Object.values(g.cards || {}), r) && r.vis !== 'band' && r.vis !== 'exact' && !(g.pos && g.pos['m:' + r.name]) && !isLost(g.enc, 'm:' + r.name));
export const noteWithheld = n => { const was = st.withheld; st.withheld = n; if (was !== n && st.onWithheld) setTimeout(st.onWithheld, 0); return n; };   // the note and the checkbox must appear without another change
const rowLabel = (g, r) => { const id = rowCid(Object.values(g.cards), r), c = id && Object.values(g.cards).find(x => x.card.cid === id); return c ? c.card.name + deadTag(g, 'c:' + id) : r.name; };
/** PD-458: what edit mode holds back until Done: tokens moved, and whether the map that came in wants reveal by sight. */
const draftPart = j => ({ ...(j.draft && typeof j.draft === 'object' && Object.keys(j.draft).length ? { draft: j.draft } : {}), ...(j.wantSight ? { wantSight: true } : {}) });
/** The DM-local record exactly as stored (terrain, fog, hidden monsters, loot), for a snapshot; and its inverse. */
export function rawLocal(t) { try { if (st.local) saveLocal(t, st.local); return localStorage.getItem(lsKey(t)); } catch { return null; } }
export function putRawLocal(t, raw) { try { if (raw) localStorage.setItem(lsKey(t), raw); else localStorage.removeItem(lsKey(t)); } catch {} st.local = null; st.localSig = ''; }
/** Forget this room's DM-local map record (terrain, hidden monsters, loot): Start over. */
export function clearLocal(t) { setEdit(t, null); try { localStorage.removeItem(lsKey(t)); } catch {} st.local = null; st.localSig = ''; }
/** The private initiative of hidden monsters, for one fight: {n: the fight, rolls: {key: {total, acted: the last round it acted in}}} (PD-348.23). */
const lurkPart = j => j.lurk && typeof j.lurk === 'object' && j.lurk.rolls && typeof j.lurk.rolls === 'object' ? { lurk: { n: j.lurk.n | 0, rolls: j.lurk.rolls } } : {};
export function loadLocal(t) { try { const j = JSON.parse(localStorage.getItem(lsKey(t))); if (j && j.enc) { const m = decode(j.enc); if (m) return { ...m, unrevealed: j.unrevealed || [], secret: j.secret || [], label: j.label || '', bg: j.bg || null, staged: j.staged || {}, loot: Array.isArray(j.loot) ? j.loot : [], hiddenRows: Array.isArray(j.hiddenRows) ? j.hiddenRows : [], autoPlaced: Array.isArray(j.autoPlaced) ? j.autoPlaced : [], losSeen: Array.isArray(j.losSeen) ? j.losSeen : [], ...lurkPart(j), ...lockPart(j), ...entryPart(j), ...moodPart(j), ...featPart(j, m), ...peoplePart(j), ...chestPart(j), ...trapPart(j), ...draftPart(j) }; } } catch {} return null; }
function saveLocal(t, m) { try { localStorage.setItem(lsKey(t), JSON.stringify({ enc: encode(m), unrevealed: m.unrevealed, secret: m.secret, label: m.label, bg: m.bg || null, staged: m.staged || {}, loot: m.loot || [], hiddenRows: m.hiddenRows || [], autoPlaced: m.autoPlaced || [], losSeen: m.losSeen || [], ...lurkPart(m), ...lockPart(m), ...entryPart(m), ...moodPart(m), ...featPart(m), ...peoplePart(m), ...chestPart(m), ...trapPart(m), ...draftPart(m) })); } catch {} }
const HAND_RULES = ['md.table.los', 'md.table.automon', 'md.table.showmon', LOCK_STEP_KEY];   // reveal by sight, monster autopilot, monsters shown: the table's, though each device keeps them (P29-1)
/** The DM's whole local map record (cells, fog, secret doors, hidden tokens and rewards, picture hash) and how the table is run, for a DM handoff, or null. */
export function exportLocal(t) { try { if (st.local) saveLocal(t, st.local); const j = JSON.parse(localStorage.getItem(lsKey(t))); return j && j.enc ? { ...j, rules: Object.fromEntries(HAND_RULES.map(k => [k, localStorage.getItem(k)])) } : null; } catch { return null; } }
/** A new DM adopts the previous DM's map record; the next poll republishes the projection. */
export function importLocal(t, j) { if (!j || typeof j.enc !== 'string' || !decode(j.enc)) return; try { localStorage.setItem(lsKey(t), JSON.stringify({ enc: j.enc, unrevealed: Array.isArray(j.unrevealed) ? j.unrevealed : [], secret: Array.isArray(j.secret) ? j.secret : [], label: String(j.label || '').slice(0, 40), bg: j.bg && bgm.validHash(j.bg.hash) ? j.bg : null, staged: j.staged && typeof j.staged === 'object' ? j.staged : {}, hiddenRows: Array.isArray(j.hiddenRows) ? j.hiddenRows.map(x => String(x).slice(0, 40)).slice(0, 60) : [], loot: Array.isArray(j.loot) ? j.loot.slice(0, 60) : [], autoPlaced: Array.isArray(j.autoPlaced) ? j.autoPlaced.filter(x => typeof x === 'string').slice(0, 60) : [], losSeen: Array.isArray(j.losSeen) ? j.losSeen.filter(x => typeof x === 'string').slice(0, 6400) : [], ...lurkPart(j), ...lockPart(j), ...entryPart(j), ...moodPart(j), ...featPart(j, decode(j.enc)), ...peoplePart(j), ...chestPart(j), ...trapPart(j) }));
  if (j.rules && typeof j.rules === 'object') for (const k of HAND_RULES) if (k in j.rules) { if (['0', '1'].includes(j.rules[k])) localStorage.setItem(k, j.rules[k]); else localStorage.removeItem(k); } } catch {} st.local = null; st.localSig = ''; st.losSig = ''; }
/** PD-342 E3: the DM's local map becomes a saved record (a move to the next map); the next poll publishes it. */
export function loadMapRecord(t, r) { const mm = r && decode(r.enc); if (!mm) return false; st.local = { ...mm, unrevealed: r.unrevealed || [], secret: r.secret || [], label: r.name || r.label || '', bg: null, staged: {}, loot: [], hiddenRows: [], ...lockPart(r), ...entryPart(r), ...moodPart(r) }; saveLocal(t, st.local); st.localSig = ''; return true; }
/** What is seen from these squares is known from now on. */
export function lightAt(t, viewers) { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return; const now = look(t.view().game, m, viewers); m.unrevealed = (m.unrevealed || []).filter(c => !now.has(c)); saveLocal(t, m); }
/** The ways of this map, as the DM's record has them. */
export function setEntries(t, entries) { if (!st.local) st.local = loadLocal(t); if (st.local) { st.local.entries = entries; saveLocal(t, st.local); } }
/** A place the party comes back to, as it was left (journey.js): doors, light, what is hidden there; the name and the hour are today's. What sight had shown stays known (losSeen: only while a scene is being set up). */
export function reopenMap(t, local, { label, mood }) { putRawLocal(t, JSON.stringify({ ...local, losSeen: [], label, ...(mood ? { mood } : {}) })); st.local = loadLocal(t); return !!st.local; }
/** PD-346: the DM's device settles door requests against the real map (open, close, unlock, search), then the next poll republishes the new state. */
export function resolveDoors(t, g, rng = Math.random) {
  if (!g.dreq || !g.dreq.length || isEditing(t)) return 0;
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return 0;
  const nameOf = k => k[0] === 'm' ? k.slice(2) : ((Object.values(g.cards).find(c => 'c:' + c.card.cid === k) || {}).card || {}).name || 'Someone', d20 = () => 1 + Math.floor(rng() * 20);
  let n = 0; const spent = [], done = st.doorsDone || (st.doorsDone = new Set());
  for (const r of g.dreq) {
    const tag = lsKey(t) + '|' + r.id; if (done.has(tag)) continue; done.add(tag);   // request ids start over at every table: keyed by room, or a second table's first doors and searches went unanswered
    const who = nameOf(r.key), kind = kindAt(m, r.x, r.y), isSecret = (m.secret || []).includes(r.x + ',' + r.y), tok = g.pos[r.key]; let msg, found = false, used = null;
    if (!tok) msg = `${who} is not on the board.`;
    else if (r.act === 'open') msg = isSecret ? `${who} finds no door there.` : kind === 'D' ? (setKind(m, r.x, r.y, 'O'), n++, `${who} ${r.key[0] === 'm' ? 'gets the door open' : 'opens the door'}.`) : kind === 'L' ? `${who} finds the door locked.` : kind === 'O' ? 'The door is already open.' : `${who} finds no door there.`;
    else if (r.act === 'close') msg = kind === 'O' ? (Object.values(g.pos).some(p => r.x >= p.x && r.x < p.x + (p.sz || 1) && r.y >= p.y && r.y < p.y + (p.sz || 1)) ? `${who} cannot close the door: someone is in it.` : (setKind(m, r.x, r.y, 'D'), n++, `${who} closes the door.`)) : 'There is no open door there.';
    else if (r.act === 'unlock') { if (kind !== 'L' || isSecret) msg = 'That door is not locked.'; else if ((used = keyFor(g, spent))) { spent.push(used.id); setKind(m, r.x, r.y, 'O'); n++; msg = `${who} opens the locked door with ${ringName(used)}. It is used up.`; } else {
      const own = lockBonus((host() || {}).bag, r.key), mod = own ?? r.mod ?? 0, die = r.die || 0, roll = r.n || d20(), total = roll + mod + die, dc = dcAt(m, r.x, r.y), ok = total >= dc; if (ok) { setKind(m, r.x, r.y, 'D'); n++; } else if (lockStep()) { m.lockDcs = { ...(m.lockDcs || {}), [r.x + ',' + r.y]: Math.min(30, dc + lockStep()) }; saveLocal(t, m); }
      msg = ok ? `${who} picks the lock (${total}).` : `${who} fails to pick the lock (${total}).`;   // the DC stays the DM's
      t.submit('g/roll', { roll: { label: `${who} tries the lock`, notation: `d20${mod < 0 ? mod : '+' + mod}`, total, faces: [roll], detail: `d20: ${roll}${mod ? `, ${mod > 0 ? '+' : ''}${mod}` : ''}${die ? `, inspiration +${die}` : ''}. ${ok ? 'The lock opens; the door is still shut.' : 'It stays locked.'}` } }); } }
    else {   // search: one roll for every secret within 10 ft
      const near = (m.secret || []).filter(c => { const [x, y] = c.split(',').map(Number); return [tok, ...hunches(m).filter(h => Math.max(Math.abs(tok.x - h.x), Math.abs(tok.y - h.y)) <= 1)].some(p => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 2); });   // MD-236: or 10 ft of the spot a hint speaks of, for one who searches there
      const pp = Number(((Object.values(g.cards).find(c => 'c:' + c.card.cid === r.key) || {}).card || {}).pp), total = (petWatches(g, r.key) ? Math.max(d20(), d20()) : d20()) + (Number.isFinite(pp) ? pp - 10 : 0) + (r.die || 0);   // a Perception check with the character's own bonus
      if (near.length && total >= 12) { m.secret = m.secret.filter(c => !near.includes(c)); m.feats = m.feats && answered(m.feats, tok); found = true; n++; msg = `${who} finds a hidden door.`; } else { const q = (m.traps || []).find(o => total >= o.dc && Math.max(Math.abs(tok.x - o.x), Math.abs(tok.y - o.y)) <= TRAP_NEAR); if (q) { q.seen = r.key; n++; msg = `${who} finds a trap.`; } else msg = `${who} searches and finds nothing.`; }   // the same words whether or not there was one to find: a number here gave it away (run 8)
    }
    t.submit('g/dres', { id: r.id, msg, ...(found ? { found } : {}), ...(used ? { used: used.id } : {}) });
  }
  if (n) { saveLocal(t, m); st.localSig = ''; st.losSig = ''; }
  return n;
}
/** MD-32: what a trader sold is gone when the party comes back: the DM's record follows the table. */
function followWares(t, g) {
  const on = (g.feats || []).filter(f => f.trade); if (!on.length || isEditing(t)) return; if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m || !m.feats) return; let n = 0;
  m.feats = m.feats.map(f => { const o = on.find(x => x.id === f.id && x.name === f.name); if (!o || (o.off === f.off && JSON.stringify(o.wares) === JSON.stringify(f.wares))) return f; n++; return { ...f, wares: o.wares, ...(o.off ? { off: o.off } : {}) }; }); if (n) saveLocal(t, m);
}
/** MD-242: what a guest of a tavern says to somebody, and how the whole crew takes it from there: noted in the record. */
function guestSays(m, f, ask, rng = Math.random) {
  if (f.beast) return beastSays(m, f, ask, rng);
  const rec = ((host() || {}).monsterPool ? host().monsterPool() : []).find(x => x.name === f.kind) || { name: f.kind }, how = talkTo(f.foe, ask.total, ask.al, leanOf(rec)), crew = m.feats.filter(x => x.foe && x.foe.crew === f.foe.crew), ids = crew.map(x => x.id);
  const all = part => { m.feats = m.feats.map(x => ids.includes(x.id) ? part(x) : x); };
  if (how === 'pal') { const text = (f.hides || {}).text || 'Good to meet you.'; all(({ wary: _w, ...x }) => ({ ...x, foe: { ...x.foe, pal: true }, ...(x.id === f.id ? { told: text } : {}) })); return { text, ids, wary: false }; }
  if (how === 'cold') return { text: coldWords(rng), sour: true };
  const fight = !f.foe.pal && (f.wary || f.foe.temper === 2); all(x => ({ ...x, wary: true, ...(fight ? { foe: { ...x.foe, mad: ask.key } } : {}) })); return { text: insultWords(rng), sour: true, ids, wary: true };
}
/** MD-253: how an animal takes it when somebody tries to win it over: it does something nice, or nothing; one that warns is at ease from then on, or has had enough. */
function beastSays(m, f, ask, rng) {
  const B = BEASTS[f.beast], ok = ask.total >= f.dc, set = part => { m.feats = m.feats.map(x => x.id === f.id ? part(x) : x); }; if (ok) { set(({ wary: _w, ...x }) => ({ ...x, told: B.won, ...(x.foe ? { foe: { ...x.foe, pal: true } } : {}) })); return { text: B.won, ids: [f.id], wary: false }; }
  if (!f.foe || ask.total > f.dc - 5) return { sour: true }; const mad = f.wary && !f.foe.pal; set(x => ({ ...x, wary: true, ...(mad ? { foe: { ...x.foe, mad: ask.key } } : {}) })); return { text: beastWarns(f.beast, rng), sour: true, ids: [f.id], wary: true };
}
/** The guests in the DM's record (table/brawl.js), and a change to it: `fn` gives each as it is now, or null when they are gone. */
export function patronsOf(t) { if (!st.local) st.local = loadLocal(t); return ((st.local || {}).feats || []).filter(f => f.foe); }
export function patronsKeep(t, fn) { if (!patronsOf(t).length) return; st.local.feats = st.local.feats.map(f => f.foe ? fn(f) : f).filter(Boolean); saveLocal(t, st.local); }
/** MD-24: the DM's device answers whoever looks something over, from its own record; a find that gives a secret door away opens it to everybody. True when the map changed. */
export function settleFeats(t, g) {
  followWares(t, g); const asked = (g.feats || []).filter(f => f.ask); if (!asked.length || isEditing(t)) return false;
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return false; const done = st.looksDone || (st.looksDone = new Set()); let door = false;
  for (const f of asked) { const tag = [lsKey(t), f.ask.id, g.restored ? g.restored.at : '', (g.undone && g.undone.id) || ''].join('|'); if (done.has(tag)) continue;
    const guest = (m.feats || []).find(x => x.id === f.id && (x.foe || x.beast)); if (guest) { if (t.submit('g/feattold', { id: f.id, req: f.ask.id, ...guestSays(m, guest, f.ask) })) { done.add(tag); const here = (t.view().game.feats || []).some(x => x.id === f.id); m.feats = m.feats.filter(x => here || x.id !== f.id).map(x => x.id === f.id ? { ...x, by: f.by } : x); } continue; }   // MD-253: an animal may have gone with them
    const r = lookFinds((m.feats || []).find(x => x.id === f.id), f.ask.total, m.secret || []), hunch = r.clue && aboutThere(m, r.clue); if (!t.submit('g/feattold', { id: f.id, req: f.ask.id, ...(r.text ? { text: r.text } : {}), ...(hunch ? { hunch } : {}), ...(r.loot ? { loot: r.loot } : {}) })) continue;
    done.add(tag); m.feats = (m.feats || []).map(x => x.id === f.id ? { ...x, by: f.by, ...(r.text ? { told: r.text } : {}), ...(hunch ? { hunch } : {}) } : x); if (r.door) { m.secret = m.secret.filter(c => c !== r.door); door = true; } }
  saveLocal(t, m); if (door) { st.localSig = ''; st.losSig = ''; } return door;
}
/** MD-25: those who are free, awake and have not told what they know yet: [{id, name, wants, text, door?}]. For the DM's device alone. */
export function untold(t, g) {
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m || !m.people || (g.enc && g.enc.phase === 'combat')) return [];
  return Object.entries(m.people).filter(([id, p]) => !p.told && (g.found || []).some(f => f.kind === 'npc' && f.id === id && !f.out && plainName(f.label) === p.name)).map(([id, p]) => ({ id, name: p.name, wants: p.wants, ...tells(p, m) }));
}
/** What a captive still held wants and knows, for the DM to read; null when nothing is written down. */
export function secretsOf(t, l) { if (!st.local) st.local = loadLocal(t); const m = st.local, p = m && (m.people || {})[l.id]; return p && plainName(l.label) === p.name ? { wants: p.wants, ...tells(p, m) } : null; }
/** They tell the party (`quiet`: they never will). A hidden door they point out opens to everybody. */
export function tellUntold(t, p, quiet = false) {
  const m = st.local; if (!m || !m.people || !m.people[p.id]) return false;
  if (!quiet) {   // MD-208: said where they stand, or stood when they were freed
    const g = t.view().game, f = (g.found || []).find(x => x.kind === 'npc' && x.id === p.id), k = Object.keys(g.npcs || {}).find(k => g.npcs[k].id === p.id && g.pos[k]), at = k ? g.pos[k] : f, w = `${p.name} tells the party: “${p.text}”`;
    if (!t.submit('g/elog', { text: w, ...(at && Number.isInteger(at.x) ? { say: { x: at.x, y: at.y, by: p.name, t: p.text } } : {}) })) return false;
  }
  m.people = { ...m.people, [p.id]: { ...m.people[p.id], told: true } }; if (!quiet && p.door) { m.secret = m.secret.filter(c => c !== p.door); st.localSig = ''; st.losSig = ''; }
  saveLocal(t, m); return true;
}
const LOS_KEY = 'md.table.los';
export const sightOn = () => { try { return localStorage.getItem(LOS_KEY) === '1'; } catch { return false; } };
export const setSight = on => { try { localStorage.setItem(LOS_KEY, on ? '1' : '0'); } catch {} st.losSig = ''; };
/** PD-345: with "reveal by sight" on, the board starts dark and every cell a party token can see is revealed for good (what players have seen stays shown). */
export function darken(t) { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return false; const all = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) all.push(x + ',' + y); m.unrevealed = all; saveLocal(t, m); st.losSig = ''; st.localSig = ''; return true; }
/** The party enters a map in the dark: only what is seen from `viewers` is known, before anything is published (run 8 friction 028: a new map went out whole). */
export function enterDark(t, viewers) {
  if (!darken(t)) return false; const m = st.local; litFrom(t.view().game, m, viewers); saveLocal(t, m); return true;
}
/** The map all dark but for what is seen from `viewers`. */
function litFrom(g, m, viewers) {
  const now = look(g, m, viewers), all = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) all.push(x + ',' + y);
  m.unrevealed = all.filter(c => !now.has(c)); m.losSeen = [...now]; return m;
}
/** The DM puts a character on a dark square: what it sees from there is shown first, and the board takes it like any other. */
function lightFrom(t, g, m, x, y, key) {
  const now = look(g, m, [{ key, x, y }]), dark = new Set(m.unrevealed); m.unrevealed = m.unrevealed.filter(c => !now.has(c));
  if (!g.enc) m.losSeen = [...new Set([...(m.losSeen || []), ...[...now].filter(c => dark.has(c))])]; saveLocal(t, m); publishMap(t, g);
}
/** PD-427: the party arrives at these squares. What sight had lit before anyone stood on the map goes dark again and the way in is lit; squares the DM revealed by hand stay. */
export function lightWayIn(t, g, viewers) {
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return;
  if (!Object.keys(g.pos).some(k => k[0] === 'c')) { m.unrevealed = [...new Set([...(m.unrevealed || []), ...(m.losSeen || [])])]; m.losSeen = []; }
  const now = look(g, m, viewers), dark = new Set(m.unrevealed); m.unrevealed = m.unrevealed.filter(c => !now.has(c));
  if (!g.enc) m.losSeen = [...new Set([...(m.losSeen || []), ...[...now].filter(c => dark.has(c))])]; saveLocal(t, m); publishMap(t, g);
}
export function autoReveal(t, g) {
  if (!sightOn() || isEditing(t)) return 0;
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m || !g.map) return 0;
  const design = !g.enc;
  if (!design && (m.losSeen || []).length) { m.losSeen = []; saveLocal(t, m); }   // the encounter has started: what sight showed is kept from now on
  const viewers = partyOn(g); if (!viewers.length) return 0;
  const sig = (design ? 'd' : 'p') + viewers.map(v => v.x + ',' + v.y).join(';') + '|' + (m.unrevealed || []).length + '|' + (m.losSeen || []).length + '|' + (m.secret || []).length + '|' + m.cells.reduce((n, c) => n + (c === 'O' ? 1 : 0), 0) + lightSig(g, m); if (sig === st.losSig) return 0; st.losSig = sig;
  const seenSet = look(g, m, viewers);
  if (design) {   // PD-348.13: provisional: the fog is worked out again from where the party stands now; the DM's manual reveals are not in losSeen, so they stay
    const r = designFog(m.unrevealed, m.losSeen, seenSet); if (!r.changed) return 0;
    m.unrevealed = r.unrevealed; m.losSeen = r.losSeen; saveLocal(t, m); st.localSig = ''; return 1;
  }
  const before = m.unrevealed.length;
  m.unrevealed = m.unrevealed.filter(c => !seenSet.has(c));
  if (m.unrevealed.length === before) return 0;
  saveLocal(t, m); st.localSig = ''; return before - m.unrevealed.length;
}
/** PD-342 E2: the DM hides things in the scene (monsters as staged tokens, rewards and captives as hidden loot); they join the board when their cell is revealed. */
export function hideInScene(t, { monsters = [], loot = [], feats = null, people = null, chests = null, locks = null, traps = null }) {   // locks: {'x,y': DC} of doors that have none of their own (MD-237)
    // feats: what stands about, in place of what did; people: what the captives keep to themselves (MD-25)
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return false;
  m.staged = { ...(m.staged || {}) }; for (const q of monsters) { m.staged[q.key] = { x: q.x, y: q.y, sz: q.sz || 1, reach: 5, auto: true, ...(q.post ? { post: true } : {}) };   /* post: it guards something (MD-89); auto: Populate scene may reveal it by itself; a token the DM hid by hand never does */ m.hiddenRows = [...new Set([...(m.hiddenRows || []), q.key.slice(2)])]; }
  if (feats) m.feats = feats; if (people) m.people = people; if (traps) m.traps = traps; if (chests) m.chests = { ...(m.chests || {}), ...chests }; if (locks) m.lockDcs = { ...locks, ...(m.lockDcs || {}) }; m.loot = [...(m.loot || []), ...loot]; saveLocal(t, m); return true;
}
/** MD-251: the people and things in the DM's record of the map, changed by `fn`; whoever is new shows when the party sees the spot. */
export function tellFeats(t, fn) { if (!st.local) st.local = loadLocal(t); if (!st.local) return; st.local.feats = fn(st.local.feats || []); saveLocal(t, st.local); }
/** The enemies leave the place, those nobody has seen too (over.js). */
export function leaveHidden(t) { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return; m.staged = Object.fromEntries(Object.entries(m.staged || {}).filter(([k]) => k[0] !== 'm')); m.hiddenRows = []; delete m.lurk; st.hint = ''; saveLocal(t, m); }
/** Take a thing still hidden out of the DM's scene. */
export function dropHiddenLoot(t, id) { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return; m.loot = (m.loot || []).filter(l => l.id !== id); saveLocal(t, m); }
/** Scene setup: how a captive still hidden in the DM's scene is found. */
export function setHiddenCaptive(t, id, state) { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return; m.loot = (m.loot || []).map(l => l.id === id && l.kind === 'npc' ? { ...l, ...(foundAs(l, state) || {}) } : l); saveLocal(t, m); }
const AUTO_LOOT = { includes: id => ['reward', 'reward2', 'captive'].includes(id) || /^treasure-/.test(id) };   // what Populate lays out (reward2: a hard room, MD-170; treasure-: what a mimic held, MD-175)
/* MD-175: what only this device knows of the chests here (chests.js) */
/** What the chest `id` holds; without an id all of them. */
export function chestOf(t, id) { if (!st.local) st.local = loadLocal(t); const c = (st.local || {}).chests || {}; return id === undefined ? c : Object.hasOwn(c, id) ? c[id] : null; }
export function chestKeep(t, id, part) { const c = chestOf(t, id); if (!c) return; st.local.chests = { ...st.local.chests, [id]: { ...c, ...part } }; saveLocal(t, st.local); }
/** MD-238: the traps nobody knows of yet, and one that is known now (table/traps.js). */
export function trapsOf(t) { if (!st.local) st.local = loadLocal(t); return (st.local || {}).traps || []; }
export function trapGone(t, id) { if (!trapsOf(t).length) return; st.local.traps = st.local.traps.filter(q => q.id !== id); saveLocal(t, st.local); }
/** Where something that was the chest `l` stands: there, or beside whoever stands on it; null when there is no room. */
export function chestSpot(t, g, l) { if (!st.local) st.local = loadLocal(t); return st.local && g.map ? revealSpot(g, st.local, '', { x: l.x, y: l.y, sz: 1 }) : null; }
/** A monster this device just made comes onto the board; it goes with the scene like those Populate laid out. */
export function standUp(t, g, key, at) { const m = st.local; t.submit('g/place', { key, ...at, sz: 1, reach: 5, fog: true, ...sightFor(g, m, key) }); m.autoPlaced = [...new Set([...(m.autoPlaced || []), key])]; saveLocal(t, m); }
/** Populate again starts over: forget the hidden auto monsters, the monsters an earlier Populate already revealed (sight reveals are provisional while designing) and the generated reward and captive; returns the monster names removed (their tracker rows go too). */
export function unpopulate(t, g) {
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return [];
  const hidden = Object.entries(m.staged || {}).filter(([k, p]) => k[0] === 'm' && p.auto).map(([k]) => k), placed = (m.autoPlaced || []).filter(k => g && g.pos && g.pos[k]);
  for (const k of placed) t.submit('g/unplace', { key: k });
  for (const l of (g && g.loot || [])) if (AUTO_LOOT.includes(l.id)) t.submit('g/unloot', { id: l.id });
  const gone = [...hidden, ...(m.autoPlaced || [])].map(k => k.slice(2));
  m.staged = Object.fromEntries(Object.entries(m.staged || {}).filter(([k, p]) => !(k[0] === 'm' && p.auto)));
  m.hiddenRows = (m.hiddenRows || []).filter(r => !gone.includes(r)); m.autoPlaced = [];
  m.loot = (m.loot || []).filter(l => !AUTO_LOOT.includes(l.id)); delete m.people; delete m.chests; delete m.traps; saveLocal(t, m); return [...new Set(gone)];
}
/** How many monsters this device still hides on the map. */
export function hiddenLeft(t) { if (!st.local) st.local = loadLocal(t); return Object.keys((st.local || {}).staged || {}).filter(k => k[0] === 'm').length; }
/** The outline of every monster token. */
export const FOE_RING = '#ff4040';
/** Monster names this map holds: on the board, still hidden, or placed by Populate (their tracker rows go when the party leaves the map). */
export function mapMonsters(t, g) { if (!st.local) st.local = loadLocal(t); const m = st.local || {}; return [...new Set([...Object.keys((g && g.pos) || {}), ...Object.keys(m.staged || {}), ...(m.autoPlaced || [])].filter(k => k[0] === 'm').map(k => k.slice(2)).concat(m.hiddenRows || []))]; }
/** Where a hidden monster comes onto the board: its own spot, or the nearest free one in view when somebody stands there by now. null: nowhere, so it stays hidden (run 13 friction 035: a refused token was lost). */
export function revealSpot(g, m, key, p) {
  const sz = p.sz || 1, others = [...Object.entries(g.pos).filter(([k]) => k !== key).map(([, o]) => o), ...captives(g), ...Object.entries(m.staged || {}).filter(([k]) => k !== key).map(([, o]) => o)];
  const ok = (x, y) => stands(m, x, y, sz) && stands(g.map, x, y, sz) && seen(g.map, { x, y, sz }) && !others.some(o => overlaps(x, y, sz, o));
  for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(p.x + dx, p.y + dy)) return { x: p.x + dx, y: p.y + dy };
  return null;
}
/** Called from the DM's poll: anything hidden whose cell players can now see comes onto the board. */
export function revealDue(t, g) {
  if (isEditing(t)) return 0;
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m || !g.map) return 0;
  if (!st.localSig || !st.localSig.startsWith(encode(g.map) + '|')) return 0;   // the board still shows an older map than this device's: judged by that one, a monster hidden in a scene that has just gone dark came out at once
  const shown = (x, y, sz = 1) => { for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (kindAt(g.map, x + i, y + j) !== 'u') return true; return false; };
  const sees = g.enc ? partySees(m, g) : null, inView = (x, y, sz) => shown(x, y, sz) && (!sees || sees(x, y, sz));   // in play with sight on, a monster shows only while somebody sees it, not wherever the map is known (PD-348.23)
  let n = 0;
  for (const [key, p] of Object.entries(m.staged || {})) if (p.veiled && g.enc && g.enc.down[key] && !g.pos[key]) { const { [key]: _s, ...rest } = m.staged; m.staged = rest; n++; }   // killed, or fled, while nobody saw it: it does not come back
  for (const [key, p] of Object.entries(m.staged || {})) if (key[0] === 'm' && p.auto && inView(p.x, p.y, p.sz || 1)) {
    if (p.veiled && g.pos[key] && g.enc && g.enc.phase === 'combat') continue;   // it is just leaving the board
    const at = g.pos[key] ? null : revealSpot(g, m, key, p); if (!at && !g.pos[key]) continue;
    if (at) { t.submit('g/place', { key, ...at, ...sidesOf(p), reach: p.reach || 5, fog: true, ...sightFor(g, m, key) }); g = { ...g, pos: { ...g.pos, [key]: { ...at, ...sidesOf(p) } } }; } const { [key]: _s, ...rest } = m.staged; m.staged = rest; m.hiddenRows = (m.hiddenRows || []).filter(r => r !== key.slice(2)); m.autoPlaced = [...new Set([...(m.autoPlaced || []), key])]; n++;   /* remembered so Populate again can move it */
  }
  if (!g.enc) {   // PD-348.13: while designing, a monster or generated reward that sight showed goes back into hiding when the party moves away
    for (const key of (m.autoPlaced || []).slice()) {
      const p = g.pos[key];
      if (p && !shown(p.x, p.y, p.sz || 1)) { t.submit('g/unplace', { key }); m.staged = { ...(m.staged || {}), [key]: { x: p.x, y: p.y, ...sidesOf(p), reach: p.reach || 5, auto: true } }; m.hiddenRows = [...new Set([...(m.hiddenRows || []), key.slice(2)])]; m.autoPlaced = m.autoPlaced.filter(k => k !== key); st.hint = `${key.slice(2)} is out of the party's sight again, so it is hidden until they see it.`; n++; }   // PD-348.20: a token that goes is explained
    }
    for (const l of g.loot || []) if (AUTO_LOOT.includes(l.id) && !shown(l.x, l.y)) { t.submit('g/unloot', { id: l.id }); m.loot = [...(m.loot || []), l]; n++; }
  }
  const left = []; for (const { moved, ...l } of m.loot || []) { if (moved && (!g.enc || (sees && !sees(l.x, l.y, 1)))) { left.push({ ...l, moved }); continue; }   // MD-31: new in a place whose map is known: it shows when somebody sees it
    if (shown(l.x, l.y)) { t.submit('g/loot', l); n++; } else left.push(l); } m.loot = left;
  if (featsOn(g) && !(g.feats || []).some(f => f.ask)) {   // the DM edited what the party has seen: moved, renamed, taken away, or given something new to hide
    const own = new Map((m.feats || []).map(f => [f.id, plainFeat(f, m)])), old = f => { const o = own.get(f.id); return !o || ['x', 'y', 'name', 'text'].some(k => o[k] !== f[k]) || !!f.told && !o.told; };
    if ((g.feats || []).some(old)) { const list = g.feats.map(f => own.get(f.id)).filter(f => f && shown(f.x, f.y)); if (t.submit('g/feats', { list, set: true })) g = { ...g, feats: list }; } }
  if (featsOn(g)) { const on = new Set((g.feats || []).map(f => f.id)), due = (m.feats || []).filter(f => !on.has(f.id) && shown(f.x, f.y));   // MD-24: the DM's record keeps them all; the ones seen before come back without a word
    for (const again of [true, false]) { const list = due.filter(f => !!f.out === again); if (list.length && t.submit('g/feats', { list: list.map(f => plainFeat(f, m)), again })) { m.feats = m.feats.map(f => list.includes(f) ? { ...f, out: true } : f); n++; } } }
  if (n) saveLocal(t, m); return n;
}
/** What the party sees now, as a test on a footprint; null when reveal by sight is off or nobody is on the map. */
function partySees(m, g) {
  if (!sightOn()) return null; const eyes = partyOn(g); if (!eyes.length) return null;
  const set = look(g, m, eyes);
  return (x, y, sz = 1) => { for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (set.has((x + i) + ',' + (y + j))) return true; return false; };
}
const passiveOf = key => { try { const p = (host().monsterInfo(key.slice(2).replace(/\s+\d+$/, '')) || {}).passive; return Number.isFinite(+p) && p != null ? +p : 10; } catch { return 10; } };
const dexOf = key => { try { return ((host().monsterInfo(key.slice(2).replace(/\s+\d+$/, '')) || {}).mods || {}).dex || 0; } catch { return 0; } };
/** Characters a hidden monster could hear, with the Stealth of the ones who hide. */
const audible = g => Object.entries(g.pos).filter(([k]) => k[0] === 'c' && !isOut(g, k)).map(([key, p]) => { const h = stanceOf(g, key).hide; return { key, x: p.x, y: p.y, sz: p.sz || 1, ...(h !== undefined ? { stealth: h } : {}) }; });
/** MD-171: the sharpest passive Perception that could notice `key`: the foes on the board, and the hidden ones in earshot. */
export function sharpest(t, g, key) {
  const m = loadLocal(t) || {}, q = g.pos[key], secret = new Set(m.secret || []), hid = Object.entries(m.staged || {}).filter(([k, p]) => k[0] === 'm' && p.auto && !g.pos[k] && !(g.enc && g.enc.down[k]) && inEarshot(m, { x: p.x, y: p.y, sz: p.sz || 1 }, q, secret)).map(([k]) => k);
  return Math.max(0, ...Object.keys(g.pos).filter(k => k[0] === 'm' && !isOut(g, k)).concat(hid).map(passiveOf));
}
/** MD-171: the ground from `froms` to a way out is shown to the party, a square to each side. A secret door stays secret, and monsters still show only when somebody sees them. */
export function showWay(t, froms, to) {
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return; const open = new Set();
  for (const f of froms) for (let c = walks(m, f, [], 400).get(to.x + ',' + to.y); c; c = c.prev) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) open.add((c.x + dx) + ',' + (c.y + dy));
  for (const s of m.secret || []) open.delete(s); m.unrevealed = (m.unrevealed || []).filter(c => !open.has(c)); m.losSeen = (m.losSeen || []).filter(c => !open.has(c)); saveLocal(t, m); st.localSig = '';
}
/** One hidden monster's move, on this device only. true: it walked into view and is on its way onto the board. */
function creepOne(t, g, m, key) {
  let hint = ''; const said = v => { if (hint && !playerViewOn(t)) st.hint = hint; return v; };   // not to somebody who looks through the party's eyes
  const p = (m.staged || {})[key]; if (!p || !p.auto || unaware(g, key)) return false; const secret = new Set(m.secret || []), heard = notices(m, { x: p.x, y: p.y, sz: p.sz || 1 }, audible(g), passiveOf(key), secret), name = key.slice(2);
  if (!heard.length) { hint = `${name} (hidden) does not notice the party and stays where it is.`; return said(false); }
  const others = [...Object.values(g.pos), ...captives(g), ...Object.entries(m.staged).filter(([k]) => k !== key).map(([, o]) => o)], sees = partySees(m, g);
  const to = approach(m, { x: p.x, y: p.y, ...sidesOf(p) }, heard, Math.max(0, (monsterSpeed(key) || 30) - slowed(g, key)), { others, secret, inSight: sees || (() => false), D: distOf(g) });
  if (!to) { hint = `${name} (hidden) hears the party but finds no way closer.`; return said(false); }
  const end = landed(m, p, to, others); m.staged = { ...m.staged, [key]: end }; hint = `${name} (hidden) hears the party and moves ${to.ft} ft${to.seen ? ', into view' : ''}. Only you see this.`; said();
  if (to.seen && isLost(g.enc, key) && seen(g.map, end)) { const { [key]: _s, ...rest } = m.staged; m.staged = rest; m.autoPlaced = [...new Set([...(m.autoPlaced || []), key])]; saveLocal(t, m); t.submit('g/place', { key, x: end.x, y: end.y, ...sidesOf(end), reach: p.reach || 5, fog: true, ft: to.ft, ...sightFor(g, m, key) }); return true; }
  saveLocal(t, m); return false;   // one the table has never seen comes onto the board by revealDue, and joins the order from there
}
const allDark = (map, x, y, sz = 1) => { for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (kindAt(map, x + i, y + j) !== 'u') return false; return true; };
/** PD-428: the DM walks a monster off the lit part of the board: the table sees it go as far as the last lit square, then it is hidden where the DM put it. With an opportunity attack on the way it stops at that square first. Returns the DM's note. */
function slipAway(t, g, m, key, to) {
  const tok = g.pos[key], sz = tok.sz || 1, name = key.slice(2), e = g.enc, fight = !!(e && e.phase === 'combat' && !e.down[key] && (e.order.includes(key) || (e.join || []).some(j => j.key === key)));
  const end = landed(m, tok, to.path && to.path.length ? to.path.at(-1) : { x: to.x, y: to.y }, [...Object.entries(g.pos).filter(([k]) => k !== key).map(([, o]) => o), ...Object.values(m.staged || {})]);
  const n = to.path ? to.path.findIndex(p => allDark(g.map, p.x, p.y, sz)) : 0, lit = to.path ? to.path.slice(0, n) : [];
  if (fight && lit.length) {
    t.submit('g/move', { key, from: { x: tok.x, y: tok.y }, path: lit, tell: true });
    if (provokes(tok, lit, warnedOf(g, key), { disengaged: !!((g.use[key] || {}).dis) }).length) return `${name} stops at the edge of the dark: an opportunity attack comes first. Then tap the dark square again.`;
  }
  m.staged = { ...(m.staged || {}), [key]: { x: end.x, y: end.y, ...sidesOf(end), reach: tok.reach || 5, auto: true, ...(fight ? { veiled: true } : {}) } }; m.autoPlaced = (m.autoPlaced || []).filter(k => k !== key);
  if (!fight) m.hiddenRows = [...new Set([...(m.hiddenRows || []), name])];
  saveLocal(t, m);
  if (fight) { t.submit('g/veil', { key, go: true }); let auto = false; try { auto = localStorage.getItem('md.table.automon') === '1'; } catch {} if (auto && !to.still && activeKey(g) === key) t.submit('g/endturn', {}); } else t.submit('g/unplace', { key });   // on autopilot it would walk straight back
  return `${name} is out of the party's sight now. Only you see where it stands; it shows again when they see it.`;
}
/** MD-294: for the monsters' turns, on the DM's device: the map as it is (a secret door still a wall), and the way out of the party's sight. */
export const realFor = t => ({
  map: () => { if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m) return null; const cells = m.cells.slice(); for (const c of m.secret || []) { const [x, y] = c.split(',').map(Number); cells[y * m.w + x] = 's'; } return { ...t.view().game.map, w: m.w, h: m.h, cells }; },
  hide: (key, to) => { const g = t.view().game, m = st.local; if (m && g.pos[key]) slipAway(t, g, m, key, { x: to.x, y: to.y, still: true }); },
});
/** The turn of a foe that is out of sight (called by tickBots on the DM's device). */
export function creep(t, g, key) { if (!st.local) st.local = loadLocal(t); return !!st.local && creepOne(t, g, st.local, key); }
/** The initiative a hidden monster rolled in private, for when it joins the fight; undefined when it has none. */
export const lurkRoll = (g, key) => { const l = st.local && st.local.lurk, r = l && l.n === (g.combats | 0) && l.rolls[key]; return r ? r.total : undefined; };
/** For the DM's own fight list: hidden monsters with a private place in this fight, highest first (P20-1 a). */
export const lurkers = g => { const m = st.local, l = m && m.lurk; return l && g.enc && g.enc.phase === 'combat' && l.n === (g.combats | 0) ? Object.entries(l.rolls).filter(([k]) => (m.staged || {})[k] && !g.pos[k] && !g.enc.order.includes(k) && !g.enc.down[k]).map(([key, r]) => ({ key, total: r.total, acted: r.acted })).sort((a, b) => b.total - a.total) : []; };
/** From the DM's poll, in a fight with reveal by sight on (PD-348.23): foes nobody sees leave the board; hidden monsters in earshot roll initiative in private and, on autopilot, take their turns here. Nothing about them is submitted. */
export function lurkTick(t, g, { auto = true, rng = Math.random } = {}) {
  const e = g.enc; if (!e || e.phase !== 'combat' || e.defeat || g.halt || !g.map || isEditing(t)) return 0; if (!st.local) st.local = loadLocal(t);
  const m = st.local, sees = m && partySees(m, g); if (!sees) return 0; let n = 0;
  for (const [key, p] of Object.entries(g.pos)) {
    if (key[0] !== 'm' || e.down[key] || (m.staged || {})[key] || activeKey(g) === key || sees(p.x, p.y, p.sz || 1) || !(e.order.includes(key) || (e.join || []).some(j => j.key === key))) continue;
    m.staged = { ...(m.staged || {}), [key]: { x: p.x, y: p.y, ...sidesOf(p), reach: p.reach || 5, auto: true, veiled: true } }; m.autoPlaced = (m.autoPlaced || []).filter(k => k !== key); n++; t.submit('g/veil', { key });
  }
  if (!m.lurk || m.lurk.n !== (g.combats | 0)) { m.lurk = { n: g.combats | 0, rolls: {} }; n++; }
  const secret = new Set(m.secret || []);
  for (const [key, p] of Object.entries(m.staged || {})) {
    if (key[0] !== 'm' || !p.auto || g.pos[key] || isLost(e, key) || e.order.includes(key)) continue; const r = m.lurk.rolls[key];
    if (!r) {   // in range of the party: it rolls, and nobody but the DM knows
      const sig = `${key}|${p.x},${p.y}|${Object.entries(g.pos).filter(([k]) => k[0] === 'c').map(([, q]) => q.x + ',' + q.y).join(';')}|${m.cells.join('')}`; if ((st.farOff || (st.farOff = {}))[key] === sig) continue;
      if (!audible(g).some(q => inEarshot(m, { x: p.x, y: p.y, sz: p.sz || 1 }, q, secret))) { st.farOff[key] = sig; continue; }
      const total = 1 + Math.floor(rng() * 20) + dexOf(key), passed = (e.init[activeKey(g)] ?? 0) < total;
      m.lurk = { ...m.lurk, rolls: { ...m.lurk.rolls, [key]: { total, acted: passed ? e.round : e.round - 1 } } }; st.hint = `${key.slice(2)} (hidden) is in earshot: initiative ${total}. Only you see this.${auto ? '' : ' Move it by hand when its turn comes.'}`; n++; continue;
    }
    const due = auto ? dueRound(r, e) : 0; if (!due) continue;
    m.lurk = { ...m.lurk, rolls: { ...m.lurk.rolls, [key]: { ...r, acted: due } } }; creepOne(t, g, m, key); n++;
  }
  if (n) saveLocal(t, m); return n;
}
/** MD-89: from the DM's poll, while the party explores: monsters nobody sees mill about, a round for each round of the party's moves. On this device only; one that walks into view comes onto the board by revealDue. */
export function millTick(t, g, { rng = Math.random } = {}) {
  const e = g.enc; if (!e || e.phase !== 'free' || e.defeat || g.halt || !g.map || isEditing(t)) return 0; if (!st.local) st.local = loadLocal(t);
  const m = st.local, up = Object.entries(g.pos).filter(([k]) => k[0] === 'c' && !isOut(g, k)); if (!m || !up.length) return 0;
  const c = countMoves(st.mill, scrollKeyOf(m), Object.fromEntries(up.map(([k, p]) => [k, p.x + ',' + p.y]))), ways = st.mill && st.mill.map === c.map ? st.mill.ways : {}; st.mill = { ...c, ways };
  if (!c.round || houseRule(g, 'mill') === 'off' || !Object.entries(m.staged || {}).some(([k, p]) => k[0] === 'm' && p.auto && !p.post)) return 0;
  const sees = partySees(m, g), shown = (x, y, sz = 1) => !allDark(g.map, x, y, sz), r = millRound(m, m.staged, ways, { taken: [...Object.values(g.pos), ...captives(g), ...(m.loot || []).filter(l => l.kind === 'npc')], secret: new Set(m.secret || []), inSight: (x, y, sz) => shown(x, y, sz) && (!sees || sees(x, y, sz)), speedOf: monsterSpeed, rng });
  st.mill.ways = r.ways; if (r.n) { m.staged = r.staged; saveLocal(t, m); } return r.n;
}
/** Called from the poll: the DM publishes the projection when it changes. */
export function publishMap(t, g) {
  if (isEditing(t)) return;   // PD-458: the players get the changes at Done, not stroke by stroke
  if (!st.local) st.local = loadLocal(t);
  if (!st.local) return;
  const p = projectMap({ ...st.local, sight: !!g.enc && sightOn() }), sig = p.enc + '|' + p.label + '|' + (st.local.fresh ? 'new' : '') + (p.sight ? 's' : '') + '|' + (p.bg ? p.bg.hash : '') + (p.mood ? '|' + JSON.stringify(p.mood) : '') + (p.ways ? '|w' + JSON.stringify(p.ways) : '');
  if (sig !== st.localSig) { st.localSig = sig; if (t.submit('g/map', st.local.fresh ? { ...p, fresh: true } : p) && st.local.fresh) { delete st.local.fresh; st.localSig = sig.replace('|new', '|'); } }   // PD-469: another map: the old bodies are gone
}

/* ---- MD-102: light ---- */
/** The lights of hidden monsters, which only this device knows: a torch down the passage is seen before the one who holds it. */
const hiddenLamps = m => Object.entries(m.staged || {}).filter(([, p]) => p && p.lamp).map(([key, p]) => ({ key, x: p.x, y: p.y, sz: p.sz || 1, lamp: p.lamp }));
/** What these viewers see of the DM's own map. */
const look = (g, m, viewers) => seenFrom(g, m, viewers, { secret: new Set(m.secret || []), more: m === st.local ? hiddenLamps(m) : [] });
/** What can change the view of a dark map while nobody moves. */
const lightSig = (g, m) => isDark(g, m) ? '|d' + JSON.stringify([Object.entries(g.lamps || {}).map(([k, l]) => k + l.kind), Object.values(g.cards || {}).map(c => c.card.dv || 0), m === st.local ? hiddenLamps(m) : [], Object.entries(g.pos).filter(([, p]) => p.lamp).map(([k, p]) => [k, p.x, p.y, (g.enc && g.enc.down[k]) || 0])]) : '';
/** What a monster's token says about the dark, for g/place: only where it is dark. */
function sightFor(g, m, key) {
  if (key[0] !== 'm' || !isDark(g, m)) return {}; const R = rulesetOfTable(g).light, i = (() => { try { return host().monsterInfo(key.slice(2).replace(/\s+\d+$/, '')); } catch { return null; } })() || {}, dv = Number.isInteger(i.sight) && R.FUEL ? i.sight : R.monsterSight(i.name || key.slice(2), i.type || i.kind || '');
  return { dv, ...(R.carriesLight(i.type || i.kind || '', dv) ? { lamp: R.FOE_LAMP } : {}) };
}
/** From the DM's poll: monsters laid out in a dark place get their eyes and their torches. */
export function lampTick(t, g) {
  if (!st.local) st.local = loadLocal(t); const m = st.local; if (!m || !isDark(g, m) || isEditing(t)) return 0; let n = 0;
  for (const [key, p] of Object.entries(m.staged || {})) if (key[0] === 'm' && p.dv === undefined) { m.staged = { ...m.staged, [key]: { ...p, ...sightFor(g, m, key) } }; n++; }
  if (n) saveLocal(t, m); return n;
}

let darkSig = '', darkOf = null, glowSheet = null;
/** A light's colour `#rrggbb` at strength k, as it falls on black. */
const shine = (hex, k) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k))})`;
const knownOf = m => { const o = []; m.cells.forEach((k, n) => { if (k !== 'u') o.push(n % m.w + ',' + Math.floor(n / m.w)); }); return o; };
/** Day for night: `k` = how much of it (1 = all). */
export const NIGHT = [24, 38, 80], night = (k = 1) => `rgba(${NIGHT},${(.52 * k).toFixed(3)})`;
/** A dark place: what lies in no light is black but for what darkvision makes out, as "day for night": blue, darker and flatter, and still easy to read (owner, 2026-12-26); the dim part of a light fades into it step by step (MD-120: no ring of another colour between the two); every light has its warm circle, a spell a cold one, cut off by the walls. The DM's view shows the rest through the dark. */
function drawDark(x, g, m, C, cv, all, draw, eyes = partyOn(g)) {   // eyes: whose view it is (MD-107)
  const secret = new Set(m.secret || []), one = !all && eyes.length === 1 && partyOn(g).length > 1;
  const more = all && m === st.local ? hiddenLamps(m) : [], burning = lampsOn(g, more), F = flares.see({ room: st.roomKey, board: scrollKeyOf(m), lamps: burning, held: Object.entries(g.lamps || {}).map(([key, l]) => ({ key, kind: l.kind })), cells: () => knownOf(m), now: Date.now(), mode: mo.motionMode() });   // MD-105
  const late = burning.filter(l => (F.of.get(l.key) || {}).reach !== undefined).map(l => l.key), sig = m.cells.join('') + eyes.map(p => p.key + p.x + ',' + p.y).join(';') + lightSig(g, m) + all + late.join();
  if (sig !== darkSig) { darkSig = sig; darkOf = { view: darkView(g, m, eyes, { secret, more }), lamps: burning.map(l => ({ ...l, cells: litCells(m, [l], secret) })), before: late.length ? darkView({ ...g, lamps: Object.fromEntries(Object.entries(g.lamps || {}).filter(([k]) => !late.includes(k))) }, m, eyes, { secret, more }) : null }; }
  const { view, lamps, before } = darkOf, n = { lit: 0, dark: 0, touch: 0 }, bright = new Map(), shade = new Map(), deep = new Map(), veil = new Set(); 
  for (const l of lamps) { const f = F.of.get(l.key) || {}, up = f.reach !== undefined, h = (l.sz - 1) / 2;
    for (const [c, v] of l.cells) { const [i, j] = c.split(',').map(Number), far = Math.hypot(i - l.x - h, j - l.y - h) / (l.bright + l.dim + .5); if (up && (!f.reach || far > f.reach)) continue;
      const b = up && f.reach < .8 ? 1 : v, s = up ? f.shade : 0; if (b > (bright.get(c) || 0)) bright.set(c, b); deep.set(c, Math.min(dimness(Math.hypot(i - l.x - h, j - l.y - h), l), deep.get(c) ?? 1)); shade.set(c, Math.min(s, shade.has(c) ? shade.get(c) : 1)); } }
  const next = (i, j, w) => { for (let d = 1; d < 3; d++) for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) if (Math.max(Math.abs(a), Math.abs(b)) === d && view.get((i + a) + ',' + (j + b)) === w) return d; return 0; };   // how near the other kind of light is
  const fill = (i, j, c) => { x.fillStyle = c; x.fillRect(i * C, j * C, C, C); };
  for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) { if (m.cells[j * m.w + i] === 'u') continue; const c = i + ',' + j; let how = view.get(c);
    if (before && how === 'lit' && !bright.has(c)) { how = before.get(c); if (!how && !all && !F.known.has(c)) { veil.add(c); continue; } }   // the light has not got there yet
    if (how) n[how]++;
    if (!all && how && m.cells[j * m.w + i] === 's') { fill(i, j, night()); continue; }   // the top of a wall is above any torch: it stays in the night
    if (all) { if (how === 'dark') fill(i, j, night(.3)); else if (how !== 'lit' && !bright.has(c)) fill(i, j, '#00000030'); }   // MD-107: the DM sees the place; light and darkvision are a hint over it
    else if (how === 'dark') fill(i, j, night(next(i, j, 'lit') === 1 ? .82 : 1)); else if (how === 'touch') fill(i, j, '#00000066'); else if (how === 'lit') { if (bright.get(c) !== 2) fill(i, j, night(.1 + .6 * (deep.get(c) ?? 1))); const s = shade.get(c); if (s) fill(i, j, `rgba(0,0,0,${s})`); } else fill(i, j, one ? '#000000c0' : '#00000099'); }
  const shown = lamps.filter(l => all || view.has(l.x + ',' + l.y)), GW = Math.ceil(m.w * C), GH = Math.ceil(m.h * C);
  if (shown.length) {   // all lights go onto one black sheet, where the brighter one counts, and then over the map: two torches side by side are no brighter than one (owner, 2026-12-26)
    const sheet = glowSheet || (glowSheet = document.createElement('canvas')); if (sheet.width !== GW || sheet.height !== GH) { sheet.width = GW; sheet.height = GH; }
    const y = sheet.getContext('2d'); y.globalCompositeOperation = 'source-over'; y.fillStyle = '#000'; y.fillRect(0, 0, GW, GH); y.globalCompositeOperation = 'lighten';
    for (const l of shown) {
      const f = F.of.get(l.key) || {}, up = f.reach !== undefined; if (up && !f.reach) continue;
      const h = l.sz * C / 2, p = g.pos[l.key] || {}, cx = (p.fx ?? l.x) * C + h, cy = (p.fy ?? l.y) * C + h, r = (l.bright + l.dim + .5) * C * (up ? f.reach : 1), gr = y.createRadialGradient(cx, cy, Math.min(C * .3, r / 3), cx, cy, r), cold = l.kind === 'light';
      gr.addColorStop(0, up ? shine(f.tone, .69) : cold ? shine('#dfe9ff', .4) : shine('#ffb552', .46)); gr.addColorStop(l.bright / (l.bright + l.dim + .5), up ? shine(f.tone, .4) : cold ? shine('#cfdcff', .18) : shine('#ff8c2c', .22)); gr.addColorStop(1, up ? shine(f.tone, f.reach < .6 ? .19 : .06) : '#000');
      y.save(); y.beginPath(); for (const c of l.cells.keys()) if ((all || view.has(c)) && bright.has(c)) { const [i, j] = c.split(',').map(Number); if (m.cells[j * m.w + i] !== 's') y.rect(i * C, j * C, C, C); } y.clip(); y.fillStyle = gr; y.beginPath(); y.arc(cx, cy, r, 0, 7); y.fill(); y.restore();
    }
    x.save(); if (all) x.globalAlpha = .4; x.globalCompositeOperation = 'screen'; x.drawImage(sheet, 0, 0); x.restore();
  }
  cv.dataset.light = `lit ${n.lit} dark ${n.dark} touch ${n.touch} lamps ${shown.length}`; if (F.rising) cv.dataset.flare = Math.max(...late.map(k => F.of.get(k).n)); else delete cv.dataset.flare;
  flares.again(F.left, () => { if (cv.isConnected && st.lastDraw === draw) draw(); }); return veil;
}
const flares = lights(), news = unveiling();
let dimSig = '', dimSet = new Set();
/** What the party has seen but does not see now, from the public map alone, so every device draws the same (PD-348.23). */
function dimCells(g, eyes = partyOn(g)) {
  if (!g.map || !g.map.sight) return new Set(); const sig = g.map.cells.join('') + eyes.map(p => p.key + p.x + ',' + p.y).join(';') + seesOn(g.map) + ((g.map.mood || {}).time || '') + lightSig(g, g.map);
  if (sig !== dimSig) { dimSig = sig; dimSet = isDark(g) ? outOfLight(g, eyes) : goneByLantern(g.map, eyes, { radius: seesOn(g.map), far: farInLight(g.map) }); } return dimSet;
}
const monsterSpeed = key => { try { return (host().monsterInfo(key.slice(2).replace(/\s+\d+$/, '')) || {}).pace ?? 30; } catch { return 30; } };   // MD-148: a flier flies
/** Who is carried is drawn small at the foot of the carrier: the first on the right, a second on the left. */
/** MD-186: whoever was swallowed is drawn small in the monster, above its HP bar, side by side: how far in from its corner. */
const inGut = (g, key, p) => { const all = Object.keys(g.pos).filter(k => g.pos[k].in === p.in), n = (g.pos[p.in] || {}).sz || 1; return { x: Math.min(n - .55, n * .2 + all.indexOf(key) * .5), y: n - .8 }; };
const carriedLeft = (g, key) => Object.keys(g.carry).filter(k => g.carry[k] === g.carry[key]).indexOf(key) === 1;
function speedOf(g, key) { const c = key[0] === 'c' && Object.values(g.cards).find(x => x.card.cid === key.slice(2)); return Math.max(0, ((c && c.card.speed) || (key[0] === 'm' ? monsterSpeed(key) : 30)) - slowed(g, key)); }
function budget(g, key) { const u = g.use[key], used = u && u.tid === tidOf(g) ? u : { ft: 0, dash: false };
  const T = rulesetOfTable(g).turn, e = g.enc, ft = used.ft + standCost(g, key);
  if (e && e.phase === 'combat' && activeKey(g) === key && !walkPays(g, key, used)) return { used: ft, max: ft };   // MD-127: where walking takes an action, none left means no step
  return { used: ft, max: T.reach(speedOf(g, key), used) }; }

/* The board scroller keeps its scroll position across re-renders (every op rebuilds the card); it resets only when the map size changes (run 10 P2). */
/* a phone drawer is long: after an action that adds or removes a card, bring the named part into view (run 13 P2s) */
function bring(sel, block = 'center') { requestAnimationFrame(() => requestAnimationFrame(() => { const e = document.querySelector('#tabledrawer ' + sel); if (e && e.scrollIntoView) e.scrollIntoView({ block, behavior: 'smooth' }); })); }
const NORMAL = 40, MINC = 6, MAXC = 72;   // px per cell: as drawn when there is room, and the zoom limits (small enough to see any map whole)
const QUEUED_ASK = 'The DM sees your move; you can take it back with Retract.';
const QUEUED = 'Move queued. The DM releases it; Retract takes it back.';
/** PD-413: aim a spell chosen in the palette. `s`: {key, name, shape, size, save, dc, range, dmg, type, half, go()}; go() spends the action and the slot when Cast is tapped and says whether it went. */
export function aimSpell(t, s) { st.aim = { shape: s.shape, size: s.size, save: s.save, dc: s.dc, spell: s.name, x: null, y: null, dir: 0, cast: s }; st.sel = null; t.emit('state'); bring('[data-spellform]', 'start'); }
/** MD-48: the smallest cell a map in play opens with; a map past medium size gets larger ones. A huge map on a phone is then larger than the pane, and the view goes with the party (follow); Fit still shows it whole. */
const least = (g = st.g) => !(g && g.enc && g.map) ? MINC : Math.max(g.map.w, g.map.h) > 27 ? 18 : 12;
/** The pane has a new width: fit the map to it at the next redraw. */
export function refitMap(keep = false) { if (!keep || !st.ownZoom) st.autoFit = true; }   // keep: not over a zoom of the person's own
/* PD-476: a window that changes size (a phone turned, a desktop window dragged) fits the map again, unless the person zoomed it. A phone's address bar only changes the height. */
if (typeof window !== 'undefined') { let w = innerWidth, h = innerHeight; window.addEventListener('resize', () => { const turned = innerWidth !== w || (innerWidth >= 900 && innerHeight !== h); w = innerWidth; h = innerHeight; if (turned && !st.ownZoom && st.redo) { st.autoFit = true; st.redo(); } }); }
/** MD-19: the phone changes hands: what was tapped, aimed or told about it goes. */
export function forgetLook() { st.hint = ''; st.sel = st.dest = st.aim = st.peek = st.from = st.to = st.thing = null; }
export function mapNote(text, { quiet = false } = {}) { st.hint = String(text || ''); if (!quiet) { st.tapped = Date.now(); bring('.mapstatus', 'nearest'); } }   // quiet: what a bot or monster did on its own must not move the page under the reader (PD-433)   // the note sits right under the board: scroll just far enough to show it (run 14 P2)
const scrollKeyOf = m => m ? m.w + 'x' + m.h + '|' + (m.label || '') + '|' + st.roomKey : '';
function newBoard(m) { const key = scrollKeyOf(m); if (st.scrollKey !== key) { st.scrollKey = key; st.scroll = { l: 0, t: 0 }; st.sliding = 0; st.movedAt = ''; st.thing = null; st.cell = NORMAL; st.autoFit = true; st.ownZoom = false; st.base = 0; st.framed = false; st.framedAt = ''; st.hand = st.brought = false; if (st.pops) st.pops.replaceChildren(); return true; } return false; }   // PD-348.17: another map opens whole. Asked before the board is drawn: asked after it, the fit waited for a second redraw, and on a quiet player's phone none came (PD-339)
/* PD-460: one scroller and one canvas for as long as the page lives: a redraw draws into them, so a touch or a pinch survives it. The map sits in the middle while it is smaller than its room. */
function scroller(cv, m, redo) {
  let d = st.sc;
  if (!d) { d = st.sc = document.createElement('div'); d.className = 'mapscroll'; const pops = st.pops = document.createElement('div'); pops.className = 'hpops'; pops.setAttribute('aria-hidden', 'true'); d.append(pops);   // MD-159: the badges (pops.js) lie on the map itself and move as it moves
    d.addEventListener('scroll', () => { if (Date.now() - st.flick < 200) st.flick = Date.now(); if (d.isConnected && !(st.sliding > Date.now())) st.scroll = { l: d.scrollLeft, t: d.scrollTop }; }, { passive: true });
    d.addEventListener('wheel', e => { handMoved(); if (st.zoom) { e.preventDefault(); st.zoom(e); } }, { passive: false });
    let from = null;   // PD-461: a finger that slides the map, or a hand on the scrollbar
    d.addEventListener('touchstart', e => { from = e.touches[0]; st.sliding = 0; }, { passive: true });
    d.addEventListener('touchmove', e => { if (e.touches.length > 1 || (from && Math.hypot(e.touches[0].clientX - from.clientX, e.touches[0].clientY - from.clientY) > 10)) { if (e.touches.length === 1) st.flick = Date.now(); handMoved(); } }, { passive: true });
    d.addEventListener('pointerdown', e => { if (e.target === d) handMoved(); }, { passive: true }); }
  d.style.cssText = 'overflow:auto;width:100%;height:100%;display:grid;grid-template:max-content / max-content;place-content:safe center';
  cv.style.display = 'block'; if (cv.parentElement !== d) d.prepend(cv);
  st.redo = redo;
  st.zoom = e => { const r = cv.getBoundingClientRect(), box = d.getBoundingClientRect(), C = st.cell, k = e.deltaY < 0 ? 1.12 : 1 / 1.12, next = Math.max(MINC, Math.min(MAXC, e.deltaY < 0 ? Math.max(C + 1, Math.round(C * k)) : Math.min(C - 1, Math.round(C * k))));
    if (next === C || !e.deltaY) return; st.ownZoom = true; const fx = (e.clientX - r.left) / C, fy = (e.clientY - r.top) / C; st.autoFit = false; st.cell = next; st.scroll = { l: Math.max(0, fx * next - (e.clientX - box.left)), t: Math.max(0, fy * next - (e.clientY - box.top)) }; redo(); };
  const set = () => { if (!d.isConnected || st.touching || st.painting || st.sliding > Date.now() || Date.now() - st.flick < 200) return;   /* MD-159: a map still gliding from a finger is not set back to where it was a moment ago */ const want = st.scroll || { l: 0, t: 0 }; d.scrollLeft = want.l; d.scrollTop = want.t; };
  requestAnimationFrame(() => { set(); requestAnimationFrame(set); });
  return d;
}
/** PD-461: the view was moved for the person (a tap on a party tile): it stays so until the next turn. */
function personMoved() { st.sliding = 0; if (st.g) st.movedAt = tidOf(st.g); }
/** MD-159 (owner, 2026-12-28: "If I've repositioned the map by hand, zooms during fights seem to make the map jump around"): moved or zoomed by hand in a fight, the map is the person's until the fight is over, or until they ask it to follow again. */
function handMoved() { personMoved(); if (st.fight && !st.hand) { st.hand = true; setTimeout(() => { if (st.redo) st.redo(); }, 350); } }
/** Is the map in the person's hands in this fight? Then the home screen shows Follow. */
export const mapHeld = () => !!st.fight && (!!st.hand || !!st.ownZoom);
export function followFight() { st.hand = st.ownZoom = st.brought = false; st.movedAt = st.framedAt = ''; st.sliding = st.flick = 0; if (st.base) st.framed = st.cell !== st.base; else st.autoFit = true; if (st.redo) st.redo(); }
/** The view slides to `to`. After its time it is there, however slow the device was and whatever stopped it half way (owner, 2026-12-28: the map in the wrong place). A finger on the map ends it (st.sliding = 0). */
const arrive = (d, to) => { if (Math.abs(d.scrollLeft - to.l) > 1 || Math.abs(d.scrollTop - to.t) > 1) d.scrollTo({ left: to.l, top: to.t, behavior: 'instant' }); st.scroll = to; };
function slide(d, to, still) {
  st.scroll = st.slideTo = to; st.sliding = still ? 0 : Date.now() + 2000; d.scrollTo({ left: to.l, top: to.t, behavior: still ? 'auto' : 'smooth' }); if (still) return;
  setTimeout(() => { if (st.slideTo !== to || !st.sliding || st.cell !== +d.dataset.slid || st.touching) return; st.sliding = 0; arrive(d, to); }, 700); d.dataset.slid = st.cell;
}
const whereAll = g => g ? JSON.stringify([g.pos, tidOf(g)]) : '';
/** MD-83: the map to `cell` px a square with (x, y) in the middle, in one smooth move. */
function glideTo(d, cv, cell, x, y) {
  const was = cv.getBoundingClientRect(), W = d.clientWidth, H = d.clientHeight, still = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = (v, max) => Math.round(Math.max(0, Math.min(max, v)));
  const to = { l: hold(x * cell - W / 2, cv.dataset.w * cell - W), t: hold(y * cell - H / 2, cv.dataset.h * cell - H) }, same = cell === st.cell; st.scroll = st.slideTo = to;
  if (same) return slide(d, to, still);
  st.cell = cell; if (!still) { st.zooming = Date.now() + 450; st.sliding = st.zooming; st.zoomAt = whereAll(st.g); } st.redo(); d.scrollLeft = to.l; d.scrollTop = to.t; if (still) return;
  const now = cv.getBoundingClientRect(), [a] = [cv, st.pops].filter(Boolean).map(n => n.animate([{ transformOrigin: '0 0', transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 400, easing: 'ease-in-out' }));
  a.finished.catch(() => {}).then(() => { st.zooming = 0; if (st.slideTo === to && st.sliding && st.cell === cell && !st.touching) arrive(d, to); if (!st.autoFit) delete cv.dataset.fitting; if (st.g && whereAll(st.g) !== st.zoomAt && st.redo) st.redo(); });   // somebody moved while it zoomed, and follow() left that alone: look again (MD-160)
}
/** MD-83: in a fight the map comes as close as it can with everybody involved in view, and goes back when they spread out or the fight ends. Not over a zoom of the person's own. True: the map is where it should be. `mine`: the token this person is to move. */
function frame(g, d, cv, shown, key, mine) {
  if (st.ownZoom || st.autoFit || !st.base || !st.redo) return false; const e = g.enc, p = g.pos[key], back = () => { st.framed = false; st.framedAt = tidOf(g); glideTo(d, cv, st.base, p.x + .5, p.y + .5); return true; };
  if (e.phase !== 'combat') return st.framed ? back() : false;
  const box = fightBox(shown.filter(([k]) => !isLost(e, k)).map(([k]) => [k, g.pos[k]]).filter(([, q]) => q), e.order, { out: k => isGone(g, k) || !!(e.down || {})[k], mine, also: fleeing(g, 'c') ? g.flight.at : null }); if (!box) return st.framed ? back() : false;
  const w = +cv.dataset.w, h = +cv.dataset.h, b = roomy(box, w, h), C = st.cell, l = d.scrollLeft - cv.offsetLeft, u = d.scrollTop - cv.offsetTop, seen = Math.max(0, box.x0) * C >= l - 1 && Math.max(0, box.y0) * C >= u - 1 && Math.min(w, box.x1) * C <= l + d.clientWidth + 1 && Math.min(h, box.y1) * C <= u + d.clientHeight + 1;
  const want = cellFor(b, d.clientWidth, d.clientHeight), does = framing({ want, cell: C, base: st.base, seen, framed: st.framed, fresh: st.framedAt !== tidOf(g) });
  if (does === 'out') return back(); if (does !== 'move') return does === 'stay';
  st.framed = true; st.framedAt = tidOf(g); glideTo(d, cv, want, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); return true;
}
/** PD-461: while this person watches a fight, a map that is zoomed in slides to whoever is up. Never to a creature they cannot see, never under a finger or while something is aimed at. */
function follow(t, g, me, isDM, shown) {
  const e = g.enc; if (!e || !['combat', 'free'].includes(e.phase) || e.defeat || g.halt) return;
  const walk = e.phase === 'free', key = walk ? middle(g, me, shown) : activeKey(g), tid = tidOf(g);
  if (!key || isLost(e, key) || !shown.some(([k]) => k === key)) return; const own = !walk && plays(g, key, me, { isDM, autoMon: autopilotOn(g) }) === 'me';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const d = st.sc, cv = st.cv, p = g.pos[key]; if (!d || !cv || !d.isConnected || !p || st.movedAt === tid || st.touching || st.painting || st.aim || st.sel || st.dest || st.peek || st.thing || st.zooming > Date.now() || (!walk && (st.hand || (st.ownZoom && st.brought)))) return;
    if (!walk) st.brought = true;   // with a zoom of the person's own the fight is brought into view once, as it begins
    if (frame(g, d, cv, shown, key, own ? key : '') || own) return;
    if (d.scrollWidth <= d.clientWidth + 1 && d.scrollHeight <= d.clientHeight + 1) return;
    const C = cv.getBoundingClientRect().width / +cv.dataset.w, half = (p.sz || 1) / 2, x = (p.x + half) * C + cv.offsetLeft, y = (p.y + half) * C + cv.offsetTop;
    const off = (at, from, size) => at < from + size * .2 || at > from + size * .8, from = st.slideTo && st.sliding > Date.now() ? st.slideTo : { l: d.scrollLeft, t: d.scrollTop };
    if (!off(x, from.l, d.clientWidth) && !off(y, from.t, d.clientHeight)) return;
    const clamp = (v, max) => Math.round(Math.max(0, Math.min(max, v))), to = { l: clamp(x - d.clientWidth / 2, d.scrollWidth - d.clientWidth), t: clamp(y - d.clientHeight / 2, d.scrollHeight - d.clientHeight) };
    if (Math.abs(to.l - from.l) < 2 && Math.abs(to.t - from.t) < 2) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    slide(d, to, still);
  }));
}
/** MD-48: whom the view goes with while the party walks about: the character this person plays, else whoever is nearest to the middle of the party. */
function middle(g, me, shown) {
  const l = shown.filter(([k]) => k[0] === 'c' && g.pos[k] && !(g.dying && g.dying[k])).map(([k]) => ({ k, ...g.pos[k] })); if (!l.length) return null;
  const held = handEntry(g, me), own = held && !held.bot && l.find(p => p.k === keyOf(held)); if (own) return own.k;
  const x = l.reduce((n, p) => n + p.x, 0) / l.length, y = l.reduce((n, p) => n + p.y, 0) / l.length; return l.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0].k;
}
/** PD-460: bring a token into the middle of the board (a tap on its party cell). Nothing moves when the whole map is in view. */
/** MD-212: whoever speaks is brought into sight, unless the map is in the person's hands. */
export function showSpot(x, y) {
  const d = st.sc, cv = st.cv; if (!d || !cv || !d.isConnected || mapHeld()) return; const C = cv.getBoundingClientRect().width / +cv.dataset.w, m = cv.getBoundingClientRect(), v = d.getBoundingClientRect(), l = m.left + x * C, t = m.top + y * C;
  if (l >= v.left && l + C <= v.right && t >= v.top && t + C <= v.bottom) return;
  d.scrollLeft = (x + .5) * C - d.clientWidth / 2; d.scrollTop = (y + .5) * C - d.clientHeight / 2; st.scroll = { l: d.scrollLeft, t: d.scrollTop };
}
export function showToken(t, key) {
  st.hint = ''; st.sel = st.dest = st.peek = st.thing = null; personMoved();
  requestAnimationFrame(() => requestAnimationFrame(() => { const d = st.sc, cv = st.cv, p = st.g && st.g.pos[key]; if (!d || !cv || !d.isConnected || !p) return;
    const C = cv.getBoundingClientRect().width / +cv.dataset.w, half = (p.sz || 1) / 2; d.scrollLeft = (p.x + half) * C - d.clientWidth / 2; d.scrollTop = (p.y + half) * C - d.clientHeight / 2; st.scroll = { l: d.scrollLeft, t: d.scrollTop }; }));
}

const canvasAt = () => { const c = document.querySelector('#tabledrawer canvas[data-map]'); return c ? c.getBoundingClientRect() : null; };
const drawerEl = () => document.getElementById('tabledrawer');
/** PD-458: the one way into map edit mode. A running game pauses; the squares stay where they are on the glass. With no map yet a blank one is made (and dropped again at Done if nothing was done to it). */
export function enterEdit(t) {
  syncRoom(t); const g = t.view().game, at = canvasAt(), d = drawerEl(); let fresh = false;
  if (!st.local) st.local = loadLocal(t); if (!st.local) { fresh = true; st.local = blankMap(); saveLocal(t, st.local); }
  hist.reset(st.local); resetBar(); st.sel = st.dest = st.aim = st.peek = st.from = st.to = st.thing = null; st.hint = ''; st.placeKey = '';
  st.back = { drawer: d ? d.scrollTop : 0, scroll: st.scroll }; st.anchor = at ? { x: at.left, y: at.top } : null; st.scroll = null;
  st.entered = Date.now(); const paused = !!g.enc && !g.halt; setEdit(t, { paused, fresh, key: scrollKeyOf(st.local) });
  if (paused) t.submit('g/pause', { on: true });
  t.emit('state');
}
/** The one way out: the players get the map and the tokens, then play goes on. */
export function doneEdit(t) {
  const E = editOf(t); if (!E) return; const at = canvasAt(), m = st.local || (st.local = loadLocal(t));
  setEdit(t, null); resetBar(); st.sel = st.dest = st.from = st.to = null; st.hint = ''; st.placeKey = ''; st.painting = st.touching = false; st.card = null; st.anchor = null;
  if (m && E.fresh && !hist.historyOf(m).done.length) clearLocal(t);
  else if (m) {
    const draft = m.draft, sight = m.wantSight; delete m.draft; delete m.wantSight; hist.reset(m); if (sight) setSight(true); saveLocal(t, m);
    const g = t.view().game; publishMap(t, g);
    const pub = decode(projectMap(m).enc);
    for (const op of commitPlan(g.pos, draft, k => isLost(g.enc, k))) {
      const { key, x, y, sz } = op.d;
      if (op.k === 'g/place' && !fits(pub, x, y, sz)) {   // darkened after the token was put there: a monster waits unseen, a character lights its own square
        if (key[0] === 'm') { m.staged = { ...(m.staged || {}), [key]: { x, y, sz } }; m.hiddenRows = [...new Set([...(m.hiddenRows || []), key.slice(2)])]; saveLocal(t, m); if (g.pos[key]) t.submit('g/unplace', { key }); continue; }
        lightFrom(t, t.view().game, m, x, y, key);
      }
      t.submit(op.k, op.k === 'g/place' ? { ...op.d, ...sightFor(g, m, key) } : op.d);
    }
  }
  const newMap = !!m && E.key !== scrollKeyOf(m), back = st.back; st.back = null; st.scroll = back && !newMap ? back.scroll : { l: 0, t: 0 }; if (newMap) { st.scrollKey = ''; }
  if (E.paused) t.submit('g/pause', { on: false });
  t.emit('state');
  /* the squares stay where they were on the glass: the board's own scroll first, then the drawer's. Done again a moment later, once the ops have redrawn it, unless the DM has touched it since */
  let touched = false, shown = false; const stop = () => { touched = true; }, d0 = drawerEl(); if (d0) for (const ev of ['pointerdown', 'wheel']) d0.addEventListener(ev, stop, { once: true, passive: true });
  const settle = () => { const d = drawerEl(); if (!d || touched || isEditing(t)) return; if (back && !newMap && !E.fresh) d.scrollTop = back.drawer; const c = d.querySelector('canvas[data-map]'); if (!c) return;
    if (newMap || E.fresh) { if (!shown) { shown = true; d.scrollTop = 0; (c.closest('[data-board]') || c).scrollIntoView({ block: 'nearest' }); } return; }   // a map that was not there before: show it (once), wherever the DM went in from
    if (!at) return;
    const sc = c.parentElement, r = c.getBoundingClientRect(); sc.scrollLeft += r.left - at.left; sc.scrollTop += r.top - at.top; const r2 = c.getBoundingClientRect(); d.scrollTop += r2.top - at.top; st.scroll = { l: sc.scrollLeft, t: sc.scrollTop }; };
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(settle))); setTimeout(settle, 120); setTimeout(settle, 450);
}
/** Edit mode's board: the map can be slid anywhere under the finger, so it has room on every side. */
const MOST_DOTS = 5e6;
const PAD = () => Math.max(innerWidth, innerHeight);
function editScroller(cv, m, redo) {
  const P = PAD(), d = document.createElement('div'); d.className = 'mapscroll';
  d.style.cssText = 'display:grid;grid-template:max-content / max-content;place-content:start'; cv.style.display = 'block'; cv.style.margin = P + 'px'; d.append(cv);   // the canvas stays the scroller's own child: the two-finger pan and zoom ask its parent
  d.addEventListener('scroll', () => { st.scroll = { l: d.scrollLeft, t: d.scrollTop }; }, { passive: true });
  const set = () => {
    if (!d.isConnected) return; const a = d.getBoundingClientRect(); if (!a.width || !a.height) return;
    if (st.scroll && st.wide && Math.abs(st.wide - a.width) > 1) st.scroll = null; st.wide = a.width;   // another width (the window, a turned phone): fitted again
    if (st.anchor) { const see = 80, mid = (v, len, room) => len <= room ? Math.max(0, Math.min(room - len, v)) : Math.max(see - len, Math.min(room - see, v));   // where it was; a map that fits moves just far enough to be whole beside the toolbar (PD-460), a larger one is nudged only when it would be out of reach
      st.scroll = { l: P - mid(st.anchor.x - a.left, m.w * st.cell, a.width), t: P - mid(st.anchor.y - a.top, m.h * st.cell, a.height) }; st.anchor = null; }
    else if (!st.scroll) { const c = Math.max(least(), Math.min(NORMAL, Math.floor(Math.min(a.width / m.w, a.height / m.h)))); if (c !== st.cell) { st.cell = c; st.autoFit = false; return redo(); }
      st.scroll = { l: P - Math.max(0, (a.width - m.w * st.cell) / 2), t: P - Math.max(0, (a.height - m.h * st.cell) / 2) }; }
    d.scrollLeft = st.scroll.l; d.scrollTop = st.scroll.t;
  };
  queueMicrotask(set); requestAnimationFrame(set);
  return d;
}

/** The map for the drawer: {board, tools}. `board` is the card with the canvas, its everyday toolbar and the status line (null before a map exists); `tools` are the DM's map files, picture, visibility and rules rows. */
export function renderMap({ table: t, view, $, isDM, onChange, preview = null }) {   // MD-56: preview {eyes}: the DM's device draws what a player gets; what a tap does stays the DM's (`boss`)
  syncRoom(t);
  st.onWithheld = onChange;
  if (isDM && playerViewOn(t) && view.game.map && !editOf(t)) return renderPlayerView({ table: t, view, $, onChange, render: renderMap, local: st.local || (st.local = loadLocal(t)), sight: !!view.game.enc && sightOn() });   // PD-454
  if (isDM && playerViewOn(t) && !view.game.map && !editOf(t) && (st.local || (st.local = loadLocal(t)))) { const l = st.local; return renderMap({ table: t, view: { ...view, game: { ...view.game, map: { w: l.w, h: l.h, cells: l.cells.map(() => 'u'), label: l.label } } }, $, isDM: false, onChange, preview: { eyes: '' } }); }   // MD-91: a map on its way to the players is dark in their view; the DM's own was drawn for a moment
  /* a stroke in progress must keep its canvas: a re-render (a published map, a poll) replaces the element under the finger, and iOS Safari then stops delivering the touch (owner report: painting locked up Safari) */
  if ((st.painting || st.touching) && st.card && Date.now() - (st.paintTs || 0) < 4000) return st.card;
  st.painting = st.touching = false;   // a gesture that never ended
  const E = isDM && !preview ? editOf(t) : null, me = view.me, boss = isDM || !!preview, eyes = preview ? preview.eyes : me, redo = () => onChange && onChange();   // PD-458: edit mode draws the tokens as they will be after Done
  if (E && !st.local) st.local = loadLocal(t) || blankMap();
  const g = E ? { ...view.game, pos: draftPos(view.game.pos, st.local.draft, st.local), oa: [] } : view.game;
  [st.tool, st.shape] = E ? boardTool() : ['move', 'free'];
  if (st.queued) { const on = !!(g.enc && (g.enc.queue || []).some(q => q.key === st.queued.key)); if (on) st.queued.seen = true; else if (st.queued.seen) { if (st.hint === QUEUED || st.hint === QUEUED_ASK) st.hint = ''; st.queued = null; } }   // released or taken back: the note goes with it (run 7 friction 002)
  { const es = (g.enc ? g.enc.phase : '') + '|' + (g.restored ? g.restored.at : ''); if (st.encSig !== es) { if (st.encSig !== undefined) st.hint = ''; st.encSig = es; } }   // a note about the last fight or move does not outlive the phase change or a restore (run-4 R4-6/R4-9)
  const m = isDM ? st.local || (st.local = loadLocal(t)) : g.map, kids = [], tools = [];   // kids: the board's own band; tools: map files, picture, what players see, rules (the drawer puts them in Map tools, or in the party card before a map exists)
  const of = (key, id) => key === keyOf(g.cards[id]), mine = key => isDM || (preview ? key[0] !== 'm' : inHand(g, me, key));
  const rec = boss ? st.local || (st.local = loadLocal(t)) || m : m;   // the DM's own record, whatever is drawn
  { const tn = tidOf(g); const act = g.enc && g.enc.phase === 'combat' ? g.enc.order[g.enc.turn] : null; if (st.tid !== tn) { if (st.tid !== undefined && (!boss || st.sel && st.sel === st.actWas && st.sel !== act)) st.sel = null; st.dest = st.peek = st.thing = null; st.moving = false; st.tid = tn; st.actWas = act; } }   // a new turn drops a stale selection; the DM keeps one of a token whose turn it was not (P18-1 f)
  /* a hidden monster's initiative row is hidden from players too, on the DM's device only (the tracker has no such control; the published projection drops the row) (playtest run 7 P1) */
  const hideRow = key => { if (key[0] !== 'm') return; rec.hiddenRows = [...new Set([...(rec.hiddenRows || []), key.slice(2)])]; };
  const showRow = key => { if (key[0] === 'm') rec.hiddenRows = (rec.hiddenRows || []).filter(n => n !== key.slice(2)); };
  /* why a player cannot move this token right now; the reducer drops such moves silently, so the UI says so before the player plans one (5.4 session playtest) */
  const blockReason = key => { if (g.enc && g.enc.phase === 'combat' && helpless(g, key)) return `${keyName(g, key)} is ${helpless(g, key)} and cannot move.`; if (boss) return ''; if (g.halt) return 'Paused by the DM: nobody moves until the game goes on.'; if (g.mode.move === 'dm') return 'The DM moves the tokens at this table.'; if (g.enc && g.enc.phase === 'free') return '';   // PD-342: free movement queues moves for the DM to release
    if (g.enc && g.enc.phase === 'rolling') return 'Initiative is being rolled.';
    if (g.enc && g.enc.phase === 'combat') return g.enc.order[g.enc.turn] === key ? '' : `It is ${keyName(g, g.enc.order[g.enc.turn])}'s turn, not yours yet.`;
    if (g.mode.move !== 'turn') return '';
    const act = g.proj && g.proj.rows.find(r => r.active); if (!act) return 'Movement opens when the encounter starts (or the DM allows moving any time).'; return rowCid(Object.values(g.cards), act) === key.slice(2) ? '' : `It is ${rowLabel(g, act)}'s turn, not yours yet.`; };
  if (!m && isDM) tools.push($('div', { class: 'row' }, $('button', { class: 'primary', title: 'Paint a map, or pick a sample or a saved one', onclick: () => enterEdit(t) }, 'Build a map')));
  if (!m && isDM) tools.push($('div', { class: 'row' }, $('label', { class: 'muted' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Show monsters to players', onchange: e => { try { localStorage.setItem(SHOWMON, e.target.checked ? '1' : '0'); } catch {} redo(); } }, showMon() ? { checked: '' } : {})), ' Show monsters in the players\' initiative until a map exists (shown names cannot be taken back)')));   // playtest run 11: monsters added before any map were published by default
  if (!m && isDM && st.withheld > 0) tools.push($('p', { class: 'muted', 'data-withheld': st.withheld }, `${st.withheld} monster row${st.withheld > 1 ? 's' : ''} in the tracker ${st.withheld > 1 ? 'are' : 'is'} private. Tick the box above to show monsters in the players' initiative.`));
  if (!m) return st.card = { board: null, tools: [...tools, isDM && st.hint ? $('p', { role: 'status' }, st.hint) : '', $('p', { class: 'muted' }, isDM ? 'It stays on this device until you tap Done; players see only what you reveal.' : 'The DM has not shared a map yet.')] };
  if (newBoard(m) && E) st.scroll = null; const C = st.cell, cv = st.cv || (st.cv = $('canvas', { 'aria-label': 'Map', 'data-map': '1' }));
  /* MD-142: as sharp as the screen, up to twice; a large map less, for the phone's memory. Everything below still counts in the W by H of the page */
  const W = m.w * C, H = m.h * C, Q = Math.max(1, Math.min(mostSharp(), window.devicePixelRatio || 1, Math.sqrt(MOST_DOTS / (W * H)))), qw = Math.round(W * Q), qh = Math.round(H * Q);
  if (cv.width !== qw || cv.height !== qh) { cv.width = qw; cv.height = qh; } cv.dataset.w = m.w; cv.dataset.h = m.h; if ((st.autoFit || st.zooming > Date.now()) && !E) cv.dataset.fitting = ''; else delete cv.dataset.fitting;
  cv.style.cssText = `touch-action:${E && isPaint(st.tool) ? 'none' : 'pan-x pan-y'};max-width:none;background:#000;border-radius:8px${Q === 1 ? '' : `;width:${W}px;height:${H}px`}`;
  if (st.wired) st.wired.abort(); const { signal } = (st.wired = new AbortController());
  /* MD-107: one character's view: the light and the sight of that one only; monsters it does not see are not there, companions it does not see are faint */
  const one = preview && preview.eyes && g.cards[preview.eyes] && g.pos[keyOf(g.cards[preview.eyes])] ? keyOf(g.cards[preview.eyes]) : '', oneSees = one && (g.map.sight || isDark(g)) ? seenFrom(g, g.map, [{ key: one, ...g.pos[one] }]) : null;
  const inView = (key, p) => !oneSees || key === one || Array.from({ length: (p.sz || 1) ** 2 }, (_, n) => `${p.x + n % (p.sz || 1)},${p.y + Math.floor(n / (p.sz || 1))}`).some(c => oneSees.has(c));
  const staged = isDM ? Object.entries(m.staged || {}) : [], tokens = Object.entries(g.pos).filter(([k, p]) => isDM || of(k, eyes) || seen(g.map, p) && (k[0] !== 'm' || inView(k, p))).sort(([a, p], [b, q]) => !!((g.carry || {})[a] || p.in) - !!((g.carry || {})[b] || q.in));   // players do not see tokens standing in unknown fog
  /* condition halos (owner request): a ring of coloured arcs per token; fixed colours for the standard conditions, a rotating palette for anything else */
  /* PD-454: layers change what is drawn, and what a tap or a hover finds there, never the rules */
  const unseenFeats = isDM && featsOn(g) ? (m.feats || []).filter(f => !(g.feats || []).some(o => o.id === f.id)) : [], featNotes = isDM && featsOn(g) ? m.feats || [] : [];
  const L = layersFor(isDM), drawn = key => (m.staged || {})[key] && !g.pos[key] ? L.hidden : L[tokenLayer(key)];
  if (preview) for (const f of ['sel', 'peek']) if (st[f] && !tokens.some(([k]) => k === st[f])) st[f] = st.dest = null;   // what this view does not show is not picked in it
  if (st.sel && !drawn(st.sel)) st.sel = st.dest = null; if (st.peek && !drawn(st.peek)) st.peek = null;
  const condsFor = key => { const cards = Object.values(g.cards), l = [], rows = (g.proj && g.proj.rows) || [];
    if (key[0] === 'c') { const c = cards.find(x => x.card.cid === key.slice(2)); if (c) l.push(...(c.card.conds || [])); }
    const r = key[0] === 'c' ? rows.find(x => rowCid(cards, x) === key.slice(2)) : rows.find(x => x.name === key.slice(2)); if (r) l.push(...(r.conds || [])); for (const n of namesOn(g, key)) { const c = n[0].toUpperCase() + n.slice(1); if (!l.some(x => String(x).toLowerCase() === n)) l.push(c); } return haloConds(l); };
  const haloData = () => { const per = new Map(), all = []; for (const [key] of tokens) { const l = condsFor(key); if (l.length) { per.set(key, l); all.push(...l); } } return { per, cmap: colorMap(all) }; };
  const again = () => cv.isConnected && st.lastDraw && st.lastDraw();   // MD-142: the pictures have come
  const draw = () => {
    const x = cv.getContext('2d'); x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); x.clearRect(0, 0, W, H);
    mo.note(t, view.game); const here = mo.onTheWay(view.game), eyesNow = one ? partyOn(here).filter(p => p.key === one) : undefined, gone = L.sight ? dimCells(here, eyesNow) : new Set();   // MD-106: sight and light go with the tokens as they are drawn
    const hid = new Set(isDM && L.sight ? m.unrevealed : []), sec = new Set(isDM ? m.secret : []);
    const bim = m.bg && bgImage(t, m.bg.hash, view.game.dm || view.host, () => cv.isConnected && draw()); if (bim) x.drawImage(bim, 0, 0, m.w * C, m.h * C);
    else if (m.bg) { x.fillStyle = '#111'; x.fillRect(0, 0, W, H); x.fillStyle = '#9aa'; x.font = '14px system-ui'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('Loading the map picture…', 12, 24); }
    const kit = kitOf(m.mood), flo = floorsOf(m.mood), shownAt = (i, j) => i < 0 || j < 0 || i >= m.w || j >= m.h ? undefined : !L.hidden && sec.has(i + ',' + j) ? 's' : m.cells[j * m.w + i];
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
      const k = shownAt(i, j); x.imageSmoothingEnabled = false; drawTile(x, k, i, j, C, shownAt, !!m.bg, kit, flo(i, j)); x.imageSmoothingEnabled = true;   // a picture shows through floor
      x.strokeStyle = '#ffffff14'; if (L.grid) x.strokeRect(i * C + .5, j * C + .5, C - 1, C - 1);
      if (gone.has(i + ',' + j)) { x.fillStyle = '#00000055'; x.fillRect(i * C, j * C, C, C); }   // seen before, not now: a third darker
      if (hid.has(i + ',' + j)) { x.fillStyle = E ? '#000a' : '#0007'; x.fillRect(i * C, j * C, C, C); }
      if (L.hidden && sec.has(i + ',' + j)) { x.fillStyle = '#d9b8ff'; x.font = `800 ${C * .6}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('S', i * C + C * .5, j * C + C * .54); }
    }
    { const n = E ? 0 : drawMire(x, m, (g.map || {}).mire, C, (i, j) => !blocks(shownAt(i, j)) && !hid.has(i + ',' + j)); if (n) cv.dataset.mire = n; else delete cv.dataset.mire; }   // MD-209
    let veil = null; st.lastDraw = draw; if (L.sight && !E && isDark(g, m)) veil = drawDark(x, here, m, C, cv, isDM, draw, eyesNow); else { delete cv.dataset.light; delete cv.dataset.flare; flares.again(Infinity); }   // MD-102
    if (L.sight) for (const c of tintsOf(m)) { x.fillStyle = c; x.fillRect(0, 0, m.w * C, m.h * C); }   // time and weather (PD-450)
    { const n = L.sight && !E && !m.bg ? drawLanterns(x, m, C, sec) : 0; if (n) cv.dataset.lanterns = n; else delete cv.dataset.lanterns; }   // MD-297
    if (!E && L.entries) for (const en of (isDM ? m.entries : m.ways) || []) drawExit(x, { name: '', ...en }, wayDir(m, en), C, W, H);   // the ways in and out, by name; players have those they have seen, without the names (MD-82). PD-461: under the tokens
    if (!E && fleeing(g, 'c')) drawWay(x, { ...g.flight.at, name: 'Way out' }, g.flight.at.dir || wayDir(m, g.flight.at), C, W, H);   // MD-53: everybody sees where they run to
    if (st.from && painter()) { x.fillStyle = '#ffd16699'; for (const p of shapeSet()) x.fillRect(p.x * C + 2, p.y * C + 2, C - 4, C - 4); }
    if (st.sel && st.dest && st.dest.path) { x.fillStyle = '#7cc4ff66'; for (const p of st.dest.path) x.fillRect(p.x * C + 3, p.y * C + 3, C - 6, C - 6); }
    if (E) for (const f of m.feats || []) drawFeat(x, f, C); else for (const f of L.rewards ? mo.withStrays(openFeats(g)) : []) { x.globalAlpha = inView('', f) ? 1 : .3; if (!drawGuest(x, f, C, again)) drawFeat(x, f, C); } x.globalAlpha = 1; const rings = isDM && !E && L.hidden && featsOn(g) ? hunches(g) : []; for (const h of rings) drawHunch(x, h, C); cv.dataset.rings = rings.length;   // MD-262 (owner, 2026-12-31): for the DM's eyes only; the party has the words of the hint
    for (const f of L.hidden && !E ? [...unseenFeats, ...(isDM && m.traps) || []] : []) drawFeat(x, f, C, true);
    for (const l of L.rewards ? g.loot || [] : []) { if (l.chest) { x.globalAlpha = inView('', l) ? 1 : .3; drawChest(x, l.x, l.y, C); x.globalAlpha = 1; continue; } const cx = l.x * C + C / 2, cy = l.y * C + C / 2; x.save(); x.globalAlpha = inView('', l) ? 1 : .3; x.fillStyle = l.kind === 'npc' ? '#9ad1ff' : '#ffd166'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, cy - C * .32); x.lineTo(cx + C * .28, cy); x.lineTo(cx, cy + C * .32); x.lineTo(cx - C * .28, cy); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#000'; x.font = `700 ${C * .3}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; const em = l.kind === 'npc' ? picFor('n:', plainName(l.label), '', '', again) : ''; if (em) { x.fillStyle = '#9ad1ff'; x.beginPath(); x.arc(cx, cy, C * .46, 0, 7); x.fill(); x.stroke(); drawPic(x, em, cx, cy, C * .94); } else x.fillText(l.kind === 'npc' ? 'N' : '$', cx, cy); x.restore(); }
    for (const b of L.rewards && bodyRule(g) !== 'off' ? g.bodies || [] : []) if (seen(g.map, b)) drawBody(x, b, C);   // PD-469: a quiet mark, under the tokens
    if (!E && g.orders && g.orders.go) { const o = g.orders.go; if (o.k === 'way' && o.x !== undefined) drawWay(x, { ...o, name: 'This way' }, o.dir, C, W, H); else if (o.k === 'pin') drawPin(x, o, C); }   // MD-59
    const HD = haloData(), bars = [], moving = [];   // PD-455: a token is drawn where it has got to, not where the state already has it
    /* MD-104: cover stands in front of whoever is in it (of a big one, before its feet); what tells about the token comes on top of both */
    const look = tokenLook(), faces = partyPics(Object.values(g.cards).map(c => c.card), look), face = key => picFor(key, keyName(g, key), faces[key.slice(2)], (((g.boons || {})[key] || {}).form || {}).name, again);   // MD-109, MD-142
    cv.dataset.faces = look; const greys = [];
    const pets = [], over = [], fronts = new Map(), crowd = mo.withStruck(tokens, g.map, g.pos, g.bodies, g);
    for (const [key, p] of crowd) if (L[tokenLayer(key)]) { const at = mo.look(key, p), band = bandOf(at.x, at.y, p.sz); for (const [i, j] of band.at) { const k = shownAt(i, j), c = i + ',' + j; if (k !== 'h' && k !== 't') continue; if (!fronts.has(c)) fronts.set(c, {pic: [liftCover(cv, k, i, j, C, kit, cv.width / W, shownAt, flo(i, j)), i * C, j * C, C, C], bands: []}); fronts.get(c).bands.push(band); } }
    for (const [key, p] of crowd) {
      if (!L[tokenLayer(key)]) continue; x.globalAlpha = inView(key, p) ? 1 : .4;
      const tk = tokenFor(g, key), gut = !!p.in && inGut(g, key, p), up = !gut && (g.carry || {})[key], fit = up || gut ? .55 : 1, r = p.sz * C * fit, at = mo.look(key, p), cx = at.x * C + r / 2 + (gut ? gut.x * C : up && !carriedLeft(g, key) ? C * (1 - fit) : 0), cy = (at.y - at.lift) * C + r / 2 + (gut ? gut.y * C : up ? C * (1 - fit) : 0), em = tk && tk.img ? '' : face(key), pic = isPic(em), badge = pic && !isGone(g, key) ? '' : badgeFor(g, key, r);   // MD-142: a drawn hero wears the class
      if (at.moving) { moving.push(`${key} ${at.phase} ${at.x.toFixed(2)},${at.y.toFixed(2)}`); noteUnder(x, at, C, r, (tk && tk.color) || hueOf(key)); }
      const grey = key[0] !== 'm' && isOut(g, key) && !mo.awaits(key); if (grey) greys.push(key);   // MD-260
      x.save(); x.beginPath(); x.arc(cx, cy, r / 2 - 3, 0, 7); x.clip(); if (at.lean) { x.translate(cx, cy); x.rotate(at.lean); x.translate(-cx, -cy); }
      if (tk && tk.img) { let im = imgs.get(tk.img); if (!im) { im = new Image(); im.onload = draw; im.src = tk.img; imgs.set(tk.img, im); } if (im.complete && im.naturalWidth) x.drawImage(im, cx - r / 2, cy - r / 2, r, r); else { x.fillStyle = '#555'; x.fillRect(cx - r / 2, cy - r / 2, r, r); } }
      else { x.fillStyle = em && key[0] === 'm' ? FOE_DISC : (tk && tk.color) || hueOf(key); x.fillRect(cx - r / 2, cy - r / 2, r, r); x.fillStyle = '#fff'; x.font = `700 ${C * .42 * fit}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; const beast = ((g.boons || {})[key] || {}).form; if (!em) x.fillText(beast ? lettersFor(beast.name, '') : lettersFor(keyName(g, key), tk && tk.initial), cx, cy); }   // MD-52: a druid in a form is marked with the beast's letters
      if (grey) fade(x, () => x.fillRect(cx - r, cy - r, r * 2, r * 2));
      x.restore(); const foe = key[0] === 'm', ring = (c, w) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r / 2 - 3, 0, 7); x.stroke(); x.lineWidth = 1; };
      if (st.sel === key) { x.fillStyle = '#ffd16688'; x.fillRect(cx - r / 2, cy - r / 2, r, r); x.strokeStyle = '#ffd166'; x.lineWidth = 3; x.strokeRect(cx - r / 2 + 1.5, cy - r / 2 + 1.5, r - 3, r - 3); x.lineWidth = 1; }   // the chosen token stands on a lit square, so it shows on a small phone map too (P23-2 a)
      if (foe) { ring('#000', 6); ring(st.sel === key ? '#ffd166' : FOE_RING, 3.5); } else if (isAlly(key)) { ring('#000', 6); ring(st.sel === key ? '#ffd166' : '#5fd38a', 3.5); } else ring(st.sel === key ? '#ffd166' : '#000', st.sel === key ? 3 : 1.5);   // monsters wear a red ring edged in black, so it shows on a red token too (owner, 2026-12-21)
      const hc = L.bars && HD.per.get(key);
      if (hc) { const ar = arcs(hc.length), lw = Math.max(3, C * .09); x.lineWidth = lw + 2; x.strokeStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(cx, cy, r / 2 - 1, 0, 7); x.stroke(); x.lineWidth = lw; hc.forEach((l, i) => { x.strokeStyle = HD.cmap.get(l.toLowerCase()); x.beginPath(); x.arc(cx, cy, r / 2 - 1, badge ? roundBadge(ar[i].from) : ar[i].from, badge ? roundBadge(ar[i].to) : ar[i].to); x.stroke(); }); x.lineWidth = 1; }
      if (em) { x.save(); x.translate(cx, cy); x.rotate(at.lean || 0); drawPic(x, em, 0, 0, r, grey); x.restore(); }   // owner, 2026-12-26: in front of the ring
      over.push(() => { if (!up && !gut && drawPet(x, g, key, cx, cy, r, C, again)) pets.push(key); if (g.orders && g.orders.foe === key) drawAim(x, cx, cy, r); if (badge) drawBadge(x, badge, cx, cy, r); if (em) drawTag(x, key[0] !== 'c' ? numberOf(keyName(g, key)) : r < 28 ? '' : lettersFor(keyName(g, key), tk && tk.initial), cx, cy, r, pic && key[0] === 'c'); });   // MD-59
      const hb = L.bars && mo.barOf(key, tokenBar(g, key, host(), eyes, isDM)); if (hb) { over.push(() => drawBar(x, hb, cx - r / 2, cy - r / 2, r)); bars.push(`${key} ${hb.of ? hb.n + '/' + hb.of : Math.round(hb.f * 100) + '%'}`); }
    }
    x.globalAlpha = 1; x.imageSmoothingEnabled = false; for (const f of fronts.values()) { const q = cv.width / W, dot = n => Math.round(n * C * q) / q; x.save(); x.beginPath(); for (const b of f.bands) x.rect(dot(b.x), dot(b.y), dot(b.x + b.w) - dot(b.x), dot(b.y + b.h) - dot(b.y)); x.clip(); x.drawImage(...f.pic); x.restore(); } x.imageSmoothingEnabled = true; for (const f of over) f(); cv.dataset.pets = pets.join(' ');
    if (L.sight && !E && !isDM) { const late = news.see({ board: st.roomKey + scrollKeyOf(m) + one, known: knownOf(m), gone, walking: here !== view.game && Object.entries(here.pos).some(([k, p]) => k[0] === 'c' && p.fx !== undefined) }); veil = new Set([...(veil || []), ...late]); if (late.size) cv.dataset.veil = late.size; else delete cv.dataset.veil; }
    if (veil) for (const c of veil) { const [i, j] = c.split(',').map(Number); for (const c1 of ['#000', ...tintsOf(m)]) { x.fillStyle = c1; x.fillRect(i * C, j * C, C, C); if (c1 === '#000' && L.grid) { x.lineWidth = 1; x.strokeStyle = '#ffffff14'; x.strokeRect(i * C + .5, j * C + .5, C - 1, C - 1); } } }   // MD-105: nothing shows there before the light does; it looks like any square nobody has seen
    { const air = mo.inTheAir(); for (const s of air) drawShot(x, s, s.u, C); if (air.length) cv.dataset.air = air.map(s => `${s.look} ${s.u.toFixed(2)}`).join('; '); else delete cv.dataset.air; }   // MD-198
    cv.dataset.fronts = [...fronts.keys()].join(' ');
    if (!E) for (const q of [st.thing, st.peek && g.pos[st.peek]]) if (q) { const n = (q.sz || 1) * C; x.save(); x.setLineDash([5, 4]); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(q.x * C + 2, q.y * C + 2, n - 4, n - 4); x.restore(); }   // PD-462: what a tap aimed at
    cv.dataset.bars = bars.join('; '); if (moving.length) cv.dataset.moving = moving.join('; '); else delete cv.dataset.moving;
    mo.animate(cv, draw); lookAfter(cv.width / W);
    cv.dataset.grey = greys.join(' ');
    for (const [key, p] of L.hidden ? staged : []) { const r = p.sz * C, cx = p.x * C + r / 2, cy = p.y * C + r / 2; x.save(); x.setLineDash([5, 4]); x.strokeStyle = st.sel === key ? '#ffd166' : '#c9a0ff'; x.fillStyle = '#c9a0ff33'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, r / 2 - 3, 0, 7); x.fill(); x.stroke(); x.restore(); const em = face(key); if (em) { drawPic(x, em, cx, cy, r); drawTag(x, numberOf(keyName(g, key)), cx, cy, r); } x.fillStyle = '#e6d4ff'; x.font = `700 ${C * .36}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (!em) x.fillText(lettersFor(keyName(g, key)), cx, cy); }
    const areaOf = tp => cellsOf(tp, m.w, m.h);
    for (const tp of g.tpl || []) { x.fillStyle = '#ff7a3d33'; for (const [i, j] of areaOf(tp)) x.fillRect(i * C + 1, j * C + 1, C - 2, C - 2); for (const k of tp.hits) { const p = g.pos[k]; if (p && drawn(k)) { x.strokeStyle = tp.saves[k] === true ? '#6bd48a' : tp.saves[k] === false ? '#ff5d5d' : '#ff7a3d'; x.lineWidth = 3; x.strokeRect(p.x * C + 2, p.y * C + 2, p.sz * C - 4, p.sz * C - 4); x.lineWidth = 1; } } }
    const aim = aimTpl(); if (aim) {
      x.fillStyle = '#ffd16655'; for (const [i, j] of areaOf(aim)) x.fillRect(i * C + 1, j * C + 1, C - 2, C - 2);
      x.fillStyle = '#ffd166'; x.beginPath(); x.arc(aim.x * C, aim.y * C, 5, 0, 7); x.fill();
      if (aim.shape !== 'sphere') { const rd = aim.dir * Math.PI / 180; x.strokeStyle = '#ffd166'; x.lineWidth = 2; x.beginPath(); x.moveTo(aim.x * C, aim.y * C); x.lineTo(aim.x * C + Math.cos(rd) * C * 1.5, aim.y * C + Math.sin(rd) * C * 1.5); x.stroke(); x.lineWidth = 1; }
      for (const k of aimHits(aim)) { const p = g.pos[k] || (m.staged || {})[k]; if (p && drawn(k)) { x.strokeStyle = '#ffd166'; x.lineWidth = 3; x.strokeRect(p.x * C + 2, p.y * C + 2, p.sz * C - 4, p.sz * C - 4); x.lineWidth = 1; } }
    }
    if (E) (m.entries || []).forEach((en, i) => { const d = Math.round(C * .76), X = en.x * C + (C - d) / 2, Y = en.y * C + (C - d) / 2;   // PD-458: a numbered marker
      x.fillStyle = '#1d5c3f'; x.strokeStyle = '#7fe3a4'; x.lineWidth = 2; x.fillRect(X, Y, d, d); x.strokeRect(X, Y, d, d); x.fillStyle = '#fff'; x.font = `700 ${Math.max(10, C * .42)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), en.x * C + C / 2, en.y * C + C / 2); x.lineWidth = 1; });
  };
  /* aiming (5.3e): tap the origin (nearest grid corner), tap again to point it (snaps to 45 degrees on a phone), Cast */
  const aimTpl = () => st.aim && st.aim.x != null ? { shape: st.aim.shape, x: st.aim.x, y: st.aim.y, dir: st.aim.dir, size: st.aim.size, ...(st.aim.shape === 'line' ? { w: (st.aim.cast && st.aim.cast.w) || 5 } : {}) } : null;
  const aimHits = a => targets(a, { ...g.pos, ...(isDM ? m.staged || {} : {}) });   // the DM's preview includes hidden tokens; the op never does
  const corner = e => { const r = cv.getBoundingClientRect(), k = r.width / m.w; return { x: Math.max(0, Math.min(m.w, Math.round((e.clientX - r.left) / k))), y: Math.max(0, Math.min(m.h, Math.round((e.clientY - r.top) / k))), px: (e.clientX - r.left) / k, py: (e.clientY - r.top) / k }; };
  const at = e => { const r = cv.getBoundingClientRect(); return { x: Math.floor((e.clientX - r.left) / (r.width / m.w)), y: Math.floor((e.clientY - r.top) / (r.height / m.h)) }; };
  const stagedAt = c => staged.find(([, p]) => c.x >= p.x && c.x < p.x + p.sz && c.y >= p.y && c.y < p.y + p.sz);
  const tokenAt = c => tokens.find(([, p]) => c.x >= p.x && c.x < p.x + p.sz && c.y >= p.y && c.y < p.y + p.sz);
  const paint = c => {
    if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return;
    const id = c.x + ',' + c.y, tool = st.tool;
    if (m.feats && (tool === 'erase' || blocks(tool))) m.feats = m.feats.filter(f => f.x !== c.x || f.y !== c.y);   // no altar inside a wall
    if (tool === 'erase') { m.secret = m.secret.filter(s => s !== id); if (m.entries) m.entries = m.entries.filter(q => q.x !== c.x || q.y !== c.y); setKind(m, c.x, c.y, 'o'); }   // back to plain floor
    else if (tool === 'reveal') { m.unrevealed = m.unrevealed.filter(s => s !== id); m.losSeen = (m.losSeen || []).filter(s => s !== id); }   // a hand reveal is permanent, not sight's
    else if (tool === 'hide') { if (!m.unrevealed.includes(id)) m.unrevealed.push(id); }
    else if (tool === 'secret') m.secret = m.secret.includes(id) ? m.secret.filter(s => s !== id) : [...m.secret, id];
    else if (blocks(tool) && (tokenAt(c) || stagedAt(c))) st.hint = 'A token is standing there; move it first, then paint the wall.';   // painting a wall under a token used to delete the token silently (run 8)
    else setKind(m, c.x, c.y, tool);
  };
  /* PD-340: a shape is drawn from one end to the other: drag, or tap the start and then the end. st.from is the start, st.to where the finger is; nothing is painted before the end is given. A secret door is always one square. */
  const shapeNow = () => st.tool === 'secret' ? 'free' : st.shape || 'free', shaping = () => shapeNow() !== 'free' && shapeNow() !== 'fill', dropShape = () => { st.from = st.to = null; st.fromTap = false; };
  const shapeSet = () => st.from && shaping() ? shapeCells(shapeNow(), st.from, st.to || st.from, m.w, m.h) : [];
  /* PD-415: what is on a square, by hover or with Describe on. Read afresh each time: HP and conditions move on while the pointer rests. */
  const about = key => {
    const g1 = t.view().game, row = ((g1.proj && g1.proj.rows) || []).find(r => r.name === key.slice(2)), down = isOut(g1, key), conds = [...new Set([...condsFor(key), ...stanceWords(g1, key).map(w => TABLE_CONDS.includes(w) ? w[0].toUpperCase() + w.slice(1) : w)])];
    if (key[0] === 'c') { const c = (Object.values(g1.cards).find(q => q.card.cid === key.slice(2)) || { card: {} }).card, dy = (g1.dying || {})[key]; return { name: c.name, what: [c.species, c.cls, c.level].filter(Boolean).join(' '), hp: c.hp ? `${c.hp.cur}/${c.hp.max} HP` : '', state: [c.ac != null ? `AC ${c.ac}` : '', dy ? { dying: 'dying', stable: 'unconscious but stable', dead: 'dead' }[dy.st] : ''].filter(Boolean).join(', '), conds }; }
    if (isAlly(key)) { const n = (g1.npcs || {})[key] || {}; return { name: key.slice(2), what: 'rescued ally', hp: n.hp ? `${n.hp.cur}/${n.hp.max} HP` : '', state: down ? 'unconscious' : '', conds }; }
    const bag = isDM && host() && host().bag, own = bag && ((bag.init && bag.init.rows) || []).find(r => r.name === key.slice(2));   // the numbers are the DM's; players get the health band they already see in the list
    return { name: key.slice(2), what: own && own.ac ? `AC ${own.ac}` : '', hp: own && own.hp ? `${own.hp.cur}/${own.hp.max} HP` : (row && row.band) || '', state: down ? 'down' : '', conds };
  };
  const inspect = attachInspect(cv, { signal, at, busy: () => st.painting || !!st.aim, describe: (x, y, asked) => describeCell({ unread: !isDM && !asked, map: m, tokens: tokens.filter(([k]) => drawn(k)), loot: L.rewards ? g.loot || [] : [], feats: L.rewards ? openFeats(g) : [], info: about, ground: ((g.map || {}).mire || []).map(a => ({ ...GROUND[a.boon], cells: cellsOf(a, m.w, m.h) })), areas: (g.tpl || []).map(a => ({ name: a.spell, save: a.save, dc: a.dc, cells: cellsOf(a, m.w, m.h) })), ...(isDM ? { unrevealed: L.sight ? m.unrevealed : [], secret: L.hidden ? m.secret : [], staged: L.hidden ? staged : [], featNotes: L.hidden ? featNotes : [] } : {}) }, x, y) });
  /* Two fingers pan and zoom the board and never edit it (PD-348.17). While they are down the canvas is only stretched; the real cell size is set when they lift, because replacing the canvas ends the touch.
     One finger: a paint stroke starts at once and is taken back if a second finger follows; everything else (select, move, place) waits for the finger to lift, so the first finger of a pinch or a scroll does nothing. */
  const pts = new Map(); let two = null, tapE = null;
  const painter = () => !!E && !st.aim && isPaint(st.tool), pad = E ? PAD() : 0;   // pad: the room around the board in edit mode
  const pair = () => { const [p, q] = [...pts.values()]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)) }; };
  const zoomTo = (sc, c) => { const k = Math.max(MINC / C, Math.min(MAXC / C, two.k0 * c.d / two.d)), r = sc.getBoundingClientRect(); cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; sc.scrollLeft = pad + two.fx * W * k - (c.x - r.left); sc.scrollTop = pad + two.fy * H * k - (c.y - r.top); two.k = k; };
  for (const ev of ['touchstart', 'touchmove']) cv.addEventListener(ev, e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false, signal });   // the browser would scroll or zoom the page instead
  cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); st.paintTs = Date.now(); cv.dataset.hold = st.paintTs;   // the drawer keeps still while a finger is down
    if (pts.size === 1) { if (!painter()) { tapE = e; st.touching = true; e.stopImmediatePropagation(); } return; }
    tapE = null; handMoved(); e.stopImmediatePropagation(); e.preventDefault(); if (pts.size > 2) return;
    if (st.painting) { st.painting = false; st.lastCell = null; dropShape(); if (Date.now() - st.strokeAt < 350) hist.cancel(m); else hist.end(m); saveLocal(t, m); draw(); redo(); }
    const c = pair(), r = cv.getBoundingClientRect(); st.touching = true; two = { d: c.d, k0: r.width / W, k: r.width / W, fx: (c.x - r.left) / r.width, fy: (c.y - r.top) / r.height }; }, { capture: true, signal });
  cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; if (tapE && Math.hypot(e.clientX - tapE.clientX, e.clientY - tapE.clientY) > 10) tapE = null;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.dataset.hold = st.paintTs = Date.now(); if (two) { e.stopImmediatePropagation(); if (pts.size === 2 && cv.parentElement) zoomTo(cv.parentElement, pair()); } }, { capture: true, signal });
  const liftPt = e => { if (!pts.delete(e.pointerId)) return; const tap = tapE; tapE = null; if (two || tap || st.touching) e.stopImmediatePropagation(); if (pts.size) return;
    delete cv.dataset.hold; const was = st.touching; st.touching = false; if (two) { const sc = cv.parentElement, k = two.k; two = null; st.flick = 0; st.cell = Math.max(MINC, Math.min(MAXC, Math.round(C * k))); st.autoFit = false; st.ownZoom = true; if (sc) st.scroll = { l: pad + (sc.scrollLeft - pad) * st.cell / (C * k), t: pad + (sc.scrollTop - pad) * st.cell / (C * k) }; return redo(); }
    if (tap && e.type === 'pointerup') return onDown(tap); if (was) redo(); };
  cv.addEventListener('pointerup', liftPt, { capture: true, signal }); cv.addEventListener('pointercancel', liftPt, { capture: true, signal });
  /* PD-458: one step of the edit history around a change, kept on this device */
  const change = fn => { hist.begin(m); fn(); const did = hist.end(m); saveLocal(t, m); return did; };
  const toDraft = (key, p) => { m.draft = { ...(m.draft || {}), [key]: p }; };
  const unstage = key => { const { [key]: _, ...rest } = m.staged || {}; m.staged = rest; };
  const nowPub = () => decode(projectMap(m).enc);   // what Done will publish: tokens are judged by it
  /* PD-462: who of this device's characters stands next to a square: whoever is up first */
  const nearOf = c => { const act = g.enc && g.enc.phase === 'combat' ? activeKey(g) : ''; return [...(act && act[0] === 'c' && mine(act) ? [act] : []), ...(g.enc && g.enc.phase === 'combat' && !boss ? [] : Object.keys(g.pos).filter(k => k[0] === 'c' && mine(k)))].find(k => g.pos[k] && !isOut(g, k) && Math.max(Math.abs(g.pos[k].x - c.x), Math.abs(g.pos[k].y - c.y)) <= (g.pos[k].sz || 1)) || null; };
  /** Ways in, placing, moving and taking off: the tools that do not paint. */
  const tokenTap = c => {
    if (st.tool === 'entry') { const list = m.entries || [], i = list.findIndex(q => q.x === c.x && q.y === c.y);
      if (i >= 0) { change(() => { m.entries = list.filter((_, j) => j !== i); }); st.hint = `Way ${i + 1} is gone`; }
      else if (!stands(m, c.x, c.y, 1)) st.hint = 'A way in needs open floor';
      else if (list.length >= MAX_ENTRIES) st.hint = `${MAX_ENTRIES} ways is the most`;
      else { let n = list.length + 1; while (list.some(q => q.name === `Way ${n}`)) n++; change(() => { m.entries = [...list, { x: c.x, y: c.y, name: `Way ${n}` }]; }); st.hint = `Way ${list.length + 1} added`; }
      return; }
    if (st.tool === 'feat') { const list = m.feats || [], had = list.find(f => f.x === c.x && f.y === c.y), picked = thingPicked(), [name, text, found] = picked || [];   // MD-24
      if (had) { change(() => { m.feats = list.filter(f => f !== had); }); st.hint = `${capFirst(had.name)} is gone`; }
      else if (!stands(m, c.x, c.y, 1)) st.hint = 'It needs open floor';
      else if (list.length >= FEATS_MAX) st.hint = `${FEATS_MAX} things is the most`;
      else { let n = 1; while (list.some(f => f.id === 'h' + n) || (g.feats || []).some(f => f.id === 'h' + n)) n++;
        const pd = host() || {}, p = picked ? null : person(Math.random, { place: '', name: pd.newName ? pd.newName(Math.random, list.map(f => f.name)) : undefined });   // MD-25: somebody to talk to
        change(() => { m.feats = [...list, p ? { id: 'h' + n, x: c.x, y: c.y, who: true, name: p.name, text: p.about, dc: 10, wants: p.wants, hides: { text: p.talk } } : { id: 'h' + n, x: c.x, y: c.y, name, text, dc: 12, hides: { text: found } }]; }); st.hint = p ? `${p.name} is there. See List` : `${capFirst(name)} is there`; }
      return; }
    const hit = tokenAt(c), sg = stagedAt(c), key = (sg || hit || [])[0];
    if (key && !drawn(key)) { st.hint = `${keyName(g, key)} is there, on a layer you switched off.`; st.sel = null; return; }
    if (st.tool === 'remove') { if (!key) { st.hint = 'Nobody stands there'; return; }
      change(() => { if (sg) { unstage(key); if (isLost(g.enc, key)) toDraft(key, null); } else toDraft(key, null); }); st.hint = `${keyName(g, key)} is off the map`; return; }
    if (st.tool === 'move') {
      if (key) { st.sel = st.sel === key ? null : key; return; }
      const who = st.sel, staged0 = who && (m.staged || {})[who], from = staged0 || (who && g.pos[who]); if (!from) return;
      const sz = from.sz || 1, hint = refusal({ local: m, pub: nowPub(), pos: g.pos }, who, c.x, c.y, sz, !!staged0 || who[0] === 'm');
      if (hint) { st.hint = hint; return; }
      change(() => { if (staged0) m.staged = { ...m.staged, [who]: { ...staged0, x: c.x, y: c.y } };
        else if (kindAt(nowPub(), c.x, c.y) === 'u') { m.staged = { ...(m.staged || {}), [who]: { x: c.x, y: c.y, sz } }; hideRow(who); toDraft(who, null); }   // moved into the dark: it waits there unseen
        else toDraft(who, { ...from, x: c.x, y: c.y }); });
      st.hint = `${keyName(g, who)} moved`; st.sel = null; return; }
    const pk = st.placeKey; if (!pk) { st.hint = 'Pick a token first'; return; }
    let plan;
    const did = change(() => {
      if (pk[0] === 'c' && !st.hidden && (sightOn() || m.wantSight) && kindAt(nowPub(), c.x, c.y) === 'u' && stands(m, c.x, c.y, 1) && !(m.secret || []).includes(c.x + ',' + c.y) && !hit && !sg) lightFrom(t, g, m, c.x, c.y, pk);   // PD-339: a sample starts dark, and a character put there became a hidden token
      plan = planPlace({ local: m, pub: nowPub(), pos: g.pos }, pk, c.x, c.y, { hidden: st.hidden, sz: sizeOf(pk) });
      if (plan.do === 'stage') { m.staged = { ...(m.staged || {}), [pk]: plan.pos }; hideRow(pk); }
      else if (plan.do === 'submit') toDraft(pk, { x: c.x, y: c.y, sz: plan.op.d.sz });
    });
    if (plan.do === 'refuse' || !did) { st.hint = plan.hint || st.hint; return; }
    if (pk[0] === 'm') rowForNew(t, pk); if (plan.do === 'stage') st.hidden = false;   // one-shot: the next token is visible again (playtest F9)
    const taken = draftPos(view.game.pos, m.draft, m), kin = plan.do === 'submit' && pk[0] === 'm' ? freeTokens({ ...g, pos: taken }).find(([k]) => k[0] === 'm' && k !== pk && !(m.staged || {})[k] && k.replace(/\s+\d+$/, '') === pk.replace(/\s+\d+$/, '')) : null;   // the next one of the same pack is ready to place (run 16, 035)
    st.placeKey = kin ? kin[0] : ''; st.hint = plan.hint || (kin ? `Next: ${kin[1]}. Tap its square.` : `${keyName(g, pk)} placed${plan.do === 'stage' ? ', hidden' : ''}`);
  };
  const editTap = (e, c) => {
    const id = c.x + ',' + c.y; st.hint = ''; bar.lockAt = st.tool === 'L' && st.shape === 'free' && m.cells[c.y * m.w + c.x] === 'L' ? id : null;   // PD-458: with Lock in hand, a tap on a locked door sets its DC
    if (bar.lockAt) return redo();
    if (!isPaint(st.tool)) { tokenTap(c); return redo(); }
    hist.begin(m); st.painting = true; st.strokeAt = st.paintTs = Date.now(); cv.dataset.hold = st.paintTs; st.lastCell = c; cv.setPointerCapture(e.pointerId);
    if (shapeNow() === 'fill') { const fog = new Set(m.unrevealed), foggy = st.tool === 'reveal' || st.tool === 'hide'; for (const q of floodCells(c.x, c.y, m.w, m.h, (x, y) => m.cells[y * m.w + x] + (foggy && fog.has(x + ',' + y) ? '~' : ''))) paint(q); }
    else if (shaping()) { st.fromTap = !!st.from; if (!st.from) st.from = c; st.to = c; }
    else paint(c);
    draw();
  };
  /* the previewed move is made: by a second tap on the square, or by Go (PD-462) */
  const commit = () => {
    const key = st.sel, tok = key && g.pos[key], want = st.dest; if (!tok || !want) return;
    if (want.dark) st.hint = slipAway(t, g, m, key, want);
    else if (want.path && offWhy(g, 'move', boss)) st.hint = offWhy(g, 'move', boss);
    else if (want.path && g.enc && g.enc.phase === 'free' && key[0] === 'c') { t.submit('g/queue', { key, path: want.path }); st.hint = !g.allow ? QUEUED : boss ? '' : QUEUED_ASK; st.queued = { key, seen: false }; }
    else if (want.path) { const from0 = { x: tok.x, y: tok.y }; askFirst(t, { type: 'move', key, text: `${keyName(g, key)}: move to ${want.x},${want.y}` }, () => { t.submit('g/move', { key, from: from0, path: want.path, tell: true }); setTimeout(() => { const cur = st.g && st.g.pos[key]; if (cur && cur.x === from0.x && cur.y === from0.y) { st.hint = `${keyName(g, key)} could not move there: the cell was taken, or it is no longer ${keyName(g, key)}'s turn. Tap your token to try again.`; st.tapped = Date.now(); onChange(); } }, 1600); }); }
    st.sel = st.dest = st.thing = null; redo();
  };
  const onDown = e => {
    if (inspect(e)) return;   // Describe is on: a tap reads the square and does nothing else
    if (st.aim) { const k = corner(e); cv.dispatchEvent(new CustomEvent('pd-map-tap', { bubbles: true, detail: { x: Math.floor(k.px), y: Math.floor(k.py) } }));
      const own = st.aim.cast && !st.aim.cast.range && st.aim.shape !== 'sphere' && g.pos[st.aim.cast.key];
      if (own) {   // a spell from yourself: one tap points it, from the nearest corner (or edge) of your square (run 11)
        const n = own.sz || 1, dx = k.px - own.x - n / 2, dy = k.py - own.y - n / 2, d = Math.round((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360);
        st.aim.x = own.x + (dx >= 0 ? n : 0); st.aim.y = own.y + (dy >= 0 ? n : 0); st.aim.dir = innerWidth < 600 ? snap45(d) : d; st.aim.pointed = true; }
      else if (st.aim.x == null || st.aim.shape === 'sphere') { st.aim.x = k.x; st.aim.y = k.y; st.aim.pointed = false; }
      else { let d = Math.atan2(k.py - st.aim.y, k.px - st.aim.x) * 180 / Math.PI; d = Math.round(((d % 360) + 360) % 360); st.aim.dir = innerWidth < 600 ? snap45(d) : d; st.aim.pointed = true; }
      return redo(); }
    const c = at(e); if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return;
    st.tapped = Date.now();   // what is said about a tap is shown with the buttons (PD-460)
    cv.dispatchEvent(new CustomEvent('pd-map-tap', { bubbles: true, detail: c }));   // the replay recorder records the cell
    if (E) return editTap(e, c);
    const hit = tokenAt(c); st.hint = ''; st.peek = null; st.thing = null; const moving = st.moving; st.moving = false;
    /* PD-454: a token on a switched-off layer is not selected, moved or removed by a tap on its square: say why instead */
    { const k = (hit || stagedAt(c) || [])[0]; if (k && !drawn(k)) { st.hint = `${keyName(g, k)} is there, on a layer you switched off.`; st.sel = st.dest = null; return redo(); } }
    if (isDM && !hit && stagedAt(c)) { st.sel = stagedAt(c)[0]; st.dest = null; return redo(); }
    /* PD-462: on your own turn a tap on the other side aims at it */
    const up = g.enc && g.enc.phase === 'combat' ? activeKey(g) : '';
    if (hit && up && hit[0] !== up && (hit[0][0] === 'm') !== (up[0] === 'm') && plays(g, up, me, { isDM: boss, autoMon: autopilotOn(g) }) === 'me') { st.peek = hit[0]; st.sel = st.dest = null; return redo(); }
    // a hidden (staged) token moves with one tap, no rules: it is not on the public board yet (playtest run 2)
    if (isDM && st.sel && (m.staged || {})[st.sel] && !hit && !stagedAt(c) && stands(m, c.x, c.y, m.staged[st.sel].sz || 1)) { m.staged = { ...m.staged, [st.sel]: { ...m.staged[st.sel], x: c.x, y: c.y } }; saveLocal(t, m); return redo(); }
    // movement: select own token, then tap a destination (preview), tap the same cell again to commit
    if (hit && mine(hit[0]) && st.sel !== hit[0]) { st.sel = hit[0]; st.dest = null; return redo(); }
    if (hit && !mine(hit[0]) && !(st.dest && st.dest.x === c.x && st.dest.y === c.y)) { st.peek = hit[0]; st.sel = st.dest = null; return redo(); }   // tapping someone else's token tells you who it is and what is on them
    if (hit && st.sel === hit[0] && c.x === g.pos[hit[0]].x && c.y === g.pos[hit[0]].y) { st.dest = null; return redo(); }   // a second tap on the chosen token keeps it (P23-2 a: it counted as a move of 0 ft, and the choice was gone)
    /* PD-462: a door or a reward is aimed at, not walked into. An open door out of reach is just floor. */
    if (!hit && !moving) { const k = kindAt(g.map || m, c.x, c.y), loot = (g.loot || []).find(l => l.x === c.x && l.y === c.y), near = !!nearOf(c), body = openBodies(g).find(b => c.x >= b.x && c.x < b.x + b.sz && c.y >= b.y && c.y < b.y + b.sz), feat = openFeats(g).find(f => f.x === c.x && f.y === c.y);
      if (loot) { st.thing = { x: c.x, y: c.y, loot: loot.id }; st.dest = null; return redo(); }
      if (body) st.thing = { x: c.x, y: c.y, body: body.id };   // PD-469: aimed at, and still a square to walk to
      else if (feat) st.thing = { x: c.x, y: c.y, feat: feat.id };   // MD-24: the same
      else if (k === 'D' || k === 'L' || (k === 'O' && near)) { st.thing = { x: c.x, y: c.y, door: k }; st.dest = null; if (k !== 'O') return redo(); } }
    if (!st.sel && !hit) { const own = tokenMeant(g, me, boss);   // a tap on a square with nothing chosen means the one whose move it is
      if (own && g.pos[own] && drawn(own)) { const no = blockReason(own); if (no) { st.hint = no; return redo(); } st.sel = own; } }
    if (st.sel && g.pos[st.sel]) {
      if (blockReason(st.sel)) return redo();
      const key = st.sel, tok = g.pos[key], others = Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({ ...p, hostile: (k[0] === 'm') !== (key[0] === 'm') && !isOut(g, k) })).concat(captives(g));
      if (st.dest && st.dest.x === c.x && st.dest.y === c.y) return commit();
      const r = findWay(g.map ? groundFor(g, key) : m, tok, c, others, g.mode.diag, (g.use[key] || {}).diagN || 0, 6000, distOf(g));
      if (!r && isDM && key[0] === 'm' && g.map && allDark(g.map, c.x, c.y, tok.sz || 1)) {   // PD-428: a monster may go where the party cannot see it; the way is found on the DM's own map
        const all = others.concat(Object.values(m.staged || {})), way = findWay(m, tok, c, all, g.mode.diag, (g.use[key] || {}).diagN || 0, 6000, distOf(g)), no = way ? '' : doorInWay(m, tok, c, all) ? 'No way there: a door in between is closed.' : `${keyName(g, key)} cannot get there: no way through, or somebody is on that square.`;
        if (no) { st.dest = null; st.hint = no; return redo(); }
        if (way && g.enc && g.enc.phase === 'combat' && budget(g, key).max < 5) { st.dest = null; st.hint = `${keyName(g, key)} cannot move: speed 0.`; return redo(); }
        st.dest = { x: c.x, y: c.y, dark: true, path: way && way.path, ft: way ? way.ft : 0 }; return redo();
      }
      if (!r && kindAt(g.map || m, c.x, c.y) === 'u') st.hint = isDM ? 'That square is still dark on the players\' map.' : 'You have not seen that square yet: pick one you can see.';
      if (!r && hit) st.hint = `${keyName(g, hit[0])} is on that square.`;
      if (r && g.enc && g.enc.phase === 'combat' && budget(g, key).max < 5) { st.dest = null; st.hint = `${keyName(g, key)} cannot move: speed 0.`; return redo(); }   // grappled, restrained, stunned (run 15, 026)
      st.dest = { x: c.x, y: c.y, door: r && r.path ? null : doorInWay(g.map || m, tok, c, others), path: r && r.path, ft: r && r.ft * dragOf(g, key) }; return redo();
    }
    if ((boss || guestMay(g, me)) && !hit && !st.sel && !st.thing && g.enc && g.enc.phase === 'free' && listeners(g).length) st.thing = { x: c.x, y: c.y, spot: true };   // MD-59: a square to send the party to
    if (st.thing) redo();
  };
  cv.addEventListener('pointerdown', onDown, { signal });
  cv.addEventListener('pointermove', e => { if (st.painting) { st.paintTs = Date.now(); cv.dataset.hold = st.paintTs; if (shapeNow() === 'fill') return; if (shaping()) { st.to = at(e); draw(); return; } const c = at(e), l = st.lastCell || c, n = Math.max(Math.abs(c.x - l.x), Math.abs(c.y - l.y)); for (let i = 1; i <= n; i++) paint({ x: Math.round(l.x + (c.x - l.x) * i / n), y: Math.round(l.y + (c.y - l.y) * i / n) }); if (!n) paint(c); st.lastCell = c; draw(); } }, { signal });   // MD-98: without the signal every redraw left this one behind, and with it the page it was drawn in. Fast strokes fill the cells between events (playtest run 5)
  const endPaint = e => { if (st.painting) { if (e.type === 'pointercancel') dropShape();   // the browser took the finger: a half-drawn shape is not wanted
    st.painting = false; delete cv.dataset.hold; st.lastCell = null;
    if (shaping() && st.from) { if (!st.fromTap && st.to.x === st.from.x && st.to.y === st.from.y) { hist.end(m); redo(); return; } for (const q of shapeSet()) paint(q); dropShape(); }   // one tap is the start: the next one is the end
    solidify(m, kitOf(m.mood), (x, y) => !!(tokenAt({ x, y }) || stagedAt({ x, y })));   // MD-183
    hist.end(m); saveLocal(t, m); redo(); } };
  cv.addEventListener('pointerup', endPaint, { signal }); cv.addEventListener('pointercancel', endPaint, { signal });
  draw();
  if (E) {
    const held = (i, k) => blocks(k) && !!(tokenAt({ x: i % m.w, y: Math.floor(i / m.w) }) || stagedAt({ x: i % m.w, y: Math.floor(i / m.w) }));
    const back = (fn, word) => { const r = fn(m, held); if (!r.ok) return; st.from = st.to = st.sel = null; bar.lockAt = null; st.hint = r.kept ? `${word}, except where a token is standing.` : word; saveLocal(t, m); redo(); };
    const H = hist.historyOf(m), ctx = { $, t, m, redo, close: () => { bar.sheet = null; redo(); }, say: x => { st.hint = x; }, change, swap: next => { hist.swap(m, next); m.fresh = true; st.from = st.to = st.sel = null; st.placeKey = ''; saveLocal(t, m); },
      dark: (map, from) => Object.assign(litFrom(t.view().game, map, [{ x: from[0], y: from[1] }]), { wantSight: true }), pictured: hash => bgImgs.delete(hash) };
    const lock = bar.lockAt && m.cells[bar.lockAt.split(',')[1] * m.w + +bar.lockAt.split(',')[0]] === 'L' ? { at: bar.lockAt, map: cleanDc(m.lockDc), value: String((m.lockDcs || {})[bar.lockAt] || ''), set: v => { setLock(ctx, bar.lockAt, v); redo(); } } : null;
    const help = toolHelp({ placeKey: st.placeKey, picked: st.sel ? keyName(g, st.sel) : '', from: shaping() ? st.from : null });
    return st.card = { tools: [], board: editView({ $, since: Date.now() - (st.entered || 0), redo: tool => { if (tool) { st.from = st.to = st.sel = null; st.hint = ''; } redo(); }, board: editScroller(cv, m, redo), sub: view.game.enc ? 'Play is paused. Players see it at Done' : 'Players see it at Done', hint: st.hint || help, lock,
      can: { undo: !!H.done.length, redo: !!H.undone.length }, undo: () => back(hist.undo, 'Taken back'), redoEdit: () => back(hist.redo, 'Done again'), done: () => doneEdit(t),
      who: () => tokenPickers(), entries: (m.entries || []).length, feats: (m.feats || []).length, sheet: name => name === 'ways' ? waysSheet(ctx) : name === 'feats' ? featsSheet(ctx) : wholeSheet(ctx) }) };
  }
  /** A monster from the packs, chosen to be placed. Its traits (MD-27) are the DM's to read. */
  function pickNew(n) {
    const I = host().bag && host().bag.init, rec = n && pool().find(x => x.name === n);
    st.placeKey = n ? 'm:' + nextName(n, namesInUse(g, I && I.rows, m.staged)) : ''; bar.who = 'place'; st.hint = n ? `${st.placeKey.slice(2)}: tap its square.${rec && rec.traits ? ' ' + rec.traits : ''}` : ''; redo();
  }
  /** The choices of the characters and monsters tool: move, take off, or pick who to place. */
  function tokenPickers() {
    const free = freeTokens(g), set = who => () => { bar.who = who; st.sel = null; st.hint = ''; redo(); };
    const pressed = who => ({ 'aria-pressed': String(bar.who === who), onclick: set(who) });
    const sel = $('select', { 'aria-label': 'Token to place', onchange: () => { st.placeKey = sel.value; bar.who = 'place'; st.hint = ''; redo(); } }, $('option', { value: '' }, 'Place who…'), ...free.map(([k, n]) => $('option', Object.assign({ value: k }, k === st.placeKey ? { selected: '' } : {}), n)));
    const isNew = !!st.placeKey && st.placeKey[0] === 'm' && !free.some(([k]) => k === st.placeKey), base = isNew ? st.placeKey.slice(2).replace(/\s+\d+$/, '') : '', groups = byDanger(pool());
    if (isNew) sel.append($('option', { value: st.placeKey, selected: '' }, st.placeKey.slice(2)));
    return [$('div', { class: 'o' }, $('button', pressed('move'), 'Move'), $('button', pressed('remove'), 'Take off'), $('button', { 'aria-pressed': String(!!st.hidden), 'aria-label': 'Place hidden', title: 'Only you see it until it is revealed', onclick: () => { st.hidden = !st.hidden; bar.who = 'place'; redo(); } }, st.hidden ? 'Placed hidden' : 'Placed in view')),
      $('div', { class: 'o' }, sel, groups.length ? $('select', { 'aria-label': 'New monster', onchange: e => { const v = e.target.value; if (v !== MAKE) return pickNew(v); e.target.value = ''; Promise.resolve(host().makeMonster()).then(n => { if (n) pickNew(n); else redo(); }); } }, $('option', { value: '' }, 'New monster…'), host().makeMonster ? $('option', { value: MAKE }, 'Make your own…') : null, ...groups.map(([cr, names]) => $('optgroup', { label: 'CR ' + cr }, ...names.map(n => $('option', Object.assign({ value: n }, n === base ? { selected: '' } : {}), n))))) : null)];
  }
  const below = [];   // DM rules of play go to the Settings fold (tools), not onto the board
  if (boss) tools.push($('div', { class: 'row' }, $('select', { 'aria-label': 'Movement mode', onchange: e => pickMode(t, { move: e.target.value }) }, ...[['turn', 'Players move on their turn'], ['any', 'Players move any time'], ['dm', 'Only the DM moves']].map(([v, l]) => $('option', Object.assign({ value: v }, g.mode.move === v ? { selected: '' } : {}), l)))), allowSettings({ t, g, $ }));
  st.g = g;   // the freshest game state, for timers that check what happened to a move
  { const fight = !!g.enc && g.enc.phase === 'combat' && !g.enc.defeat; if (fight !== !!st.fight) { st.fight = fight; st.hand = st.brought = false; } }
  { const play = !!g.enc; if (play && !st.play && !st.ownZoom && st.cell < least(g)) st.autoFit = true; st.play = play; }   // MD-48: the map is laid out before play begins
  const info = [];
  if (isDM && !g.enc && st.withheld > 0) info.push($('p', { class: 'muted', 'data-withheld': st.withheld }, `${st.withheld} monster row${st.withheld > 1 ? 's' : ''} in the tracker ${st.withheld > 1 ? 'are' : 'is'} private: players see ${st.withheld > 1 ? 'them' : 'it'} once the token is placed visible on the map.`));
  const myKey = g.pos[handKey(g, me)] ? handKey(g, me) : null;
  if (boss || myKey) {
    if (!st.aim) below.push($('div', { class: 'row' }, $('button', { class: 'small', onclick: () => { homeSheets(); st.aim = { shape: 'cone', size: 15, save: 'dex', dc: 13, spell: '', x: null, y: null, dir: 0 }; st.sel = null; redo(); bring('[data-spellform]', 'start'); } }, 'Cast area')));
    else {
      const A = st.aim, S = A.cast, num = (v, f) => { A[f] = v; }, from = S && g.pos[S.key], far = S && A.x != null && !(from && originOk(from, S, A.x, A.y)) ? (S.range ? `That is more than ${S.range} ft away.` : 'It starts at your own square.') : '';
      below.push($('div', { class: 'card', 'data-spellform': '' }, $('h2', {}, S ? S.name : 'Spell area'), S && A.x == null ? $('p', { class: 'muted' }, `${S.size} ft ${S.shape}, ${S.save ? `DC ${S.dc} ${S.saveName || S.save.toUpperCase()} save` : 'no save'}${S.dmg ? `, ${S.dmg} ${S.type}` : ''}${S.range ? `, within ${S.range} ft` : ', from your square'}`) : null,
        S ? null : $('div', { class: 'row' }, $('select', { 'aria-label': 'Area shape', onchange: e => { A.shape = e.target.value; redo(); } }, ...SHAPES.map(sh => $('option', Object.assign({ value: sh }, A.shape === sh ? { selected: '' } : {}), sh[0].toUpperCase() + sh.slice(1)))),
          $('select', { 'aria-label': 'Area size', onchange: e => { A.size = +e.target.value; redo(); } }, ...[5, 10, 15, 20, 25, 30, 40, 60, 90, 120].map(n => $('option', Object.assign({ value: n }, A.size === n ? { selected: '' } : {}), n + ' ft')))),
        S ? null : $('div', { class: 'row' }, $('select', { 'aria-label': 'Save', onchange: e => { A.save = e.target.value; } }, ...ABILITIES.map(a => $('option', Object.assign({ value: a }, A.save === a ? { selected: '' } : {}), a.toUpperCase() + ' save'))),
          $('input', { type: 'number', 'aria-label': 'Save DC', min: 1, max: 30, value: A.dc, style: 'width:70px', oninput: e => num(+e.target.value, 'dc') }),
          $('input', { type: 'text', 'aria-label': 'Spell name', placeholder: 'Spell', maxlength: 40, value: A.spell, oninput: e => num(e.target.value, 'spell') })),
        $('p', { class: 'muted' }, A.x == null ? (S && !S.range && A.shape !== 'sphere' ? 'Tap the map where you want to point it.' : 'Tap the map where the area starts.') : (aimTpl() ? `Hits ${aimHits(aimTpl()).map(k => keyName(g, k)).join(', ') || 'nobody'}. ` : '') + (A.shape === 'sphere' ? 'Tap to move the centre.' : 'Tap again to point it elsewhere.')), far ? $('p', { class: 'warn' }, far) : null,
        $('div', { class: 'row' }, $('button', Object.assign({ class: 'primary', onclick: () => { const a = aimTpl(); if (!a) return; if (g.halt && !boss) { st.hint = PAUSED; return redo(); }   /* before the slot is spent */ const by = S ? S.key : boss ? undefined : myKey, d = { ...a, by, spell: A.spell, save: A.save, dc: A.dc, ...(S && S.dmg ? { dmg: S.dmg, type: S.type, half: !!S.half } : {}), ...(S && S.cond ? { cond: S.cond, again: !!S.again } : {}), ...(S && S.boon ? { boon: S.boon } : {}), ...(S && S.push ? { push: S.push } : {}), ...(S ? lookOfSpell(S) : {}) }, hit = aimHits(a), pals = hit.filter(k => k[0] !== 'm' && k !== by);   // PD-425: a friend in the area is another question
          askFirst(t, { type: pals.length ? 'friend' : 'attack', key: by, text: `${by ? keyName(g, by) : 'Someone'}: ${S ? (by && by[0] === 'm' ? '' : 'cast ') + S.name : A.spell || 'spell area'}${hit.length ? ` on ${hit.map(k => keyName(g, k)).join(', ')}` : ''}` }, () => { if (S && !S.go()) return; if (S) castOwn(t, d); else if (boss && d.spell.trim()) dmCast(t, d); else t.submit('g/tpl', d); }); st.aim = null; redo(); bring('.mapscroll'); } }, aimTpl() && !far ? {} : { disabled: '' }), S && S.key[0] === 'm' ? 'Use it' : 'Cast'), $('button', { onclick: () => { st.aim = null; redo(); bring('.mapscroll'); } }, 'Cancel'))));
    }
  }
  const hiddenSel = !!(isDM && st.sel && (m.staged || {})[st.sel]);
  if (hiddenSel) info.push($('p', { class: 'muted' }, `${keyName(g, st.sel)} is hidden from players. Tap a cell to move it.`));
  /* PD-462: what the buttons under the log do with what is aimed at; they run against the board as drawn now */
  const dmDo = {
    show: key => { const plan = planReveal({ local: rec, pub: g.map, pos: g.pos }, key); if (plan.do === 'refuse') { st.hint = plan.hint; st.tapped = Date.now(); return redo(); }
      const { [key]: _, ...rest } = rec.staged; rec.staged = rest; showRow(key); saveLocal(t, rec); t.submit(plan.op.k, plan.op.d); st.sel = null; redo(); },
    hide: key => { const tok = g.pos[key], e = g.enc, fight = !!(e && e.phase === 'combat' && !e.down[key] && (e.order.includes(key) || (e.join || []).some(j => j.key === key))); if (!tok) return;
      rec.staged = { ...(rec.staged || {}), [key]: { x: tok.x, y: tok.y, ...sidesOf(tok), reach: tok.reach || 5, ...(fight ? { veiled: true } : {}) } }; rec.autoPlaced = (rec.autoPlaced || []).filter(k => k !== key); if (!fight) hideRow(key); saveLocal(t, rec); t.submit(fight ? 'g/veil' : 'g/unplace', fight ? { key, go: true } : { key }); st.dest = null; redo(); },
    remove: key => { if ((rec.staged || {})[key]) { const { [key]: _, ...rest } = rec.staged; rec.staged = rest; saveLocal(t, rec); if (isLost(g.enc, key)) t.submit('g/unplace', { key }); } else t.submit('g/unplace', { key }); st.sel = st.dest = null; redo(); },
  };
  let danger = null;   // PD-462: {key, who, spent} when the previewed step leaves a foe's reach
  if (st.sel && g.pos[st.sel] && st.dest && st.dest.path) {
    const u = g.use[st.sel], hits = provokes(g.pos[st.sel], st.dest.path, warnedOf(g, st.sel), { disengaged: !!(u && u.dis) });
    if (hits.length) { const who = hits.map(k => keyName(g, k)).join(', '); danger = { key: st.sel, who, spent: !!(g.enc && g.enc.phase === 'combat' && ((g.enc.acts || {})[st.sel] || {}).action) };
      info.push($('p', { class: 'muted' }, `Leaving ${who}'s reach provokes an opportunity attack.`)); }
  }
  if (st.sel && g.pos[st.sel] && blockReason(st.sel)) info.push($('p', { class: 'muted' }, `${keyName(g, st.sel)}: ${blockReason(st.sel)}`));
  else if (st.sel && g.pos[st.sel] && (!st.thing || st.dest)) { const b = budget(g, st.sel); info.push($('p', {}, `${keyName(g, st.sel)}: ${b.used}/${b.max} ft used.`, st.dest ? (st.dest.dark ? ` Tap again to move ${st.dest.path ? `${st.dest.ft} ft ` : ''}out of the party's sight${b.used + st.dest.ft > b.max ? ' (over budget)' : ''}.` : st.dest.path ? ` Tap again to move ${st.dest.ft} ft${b.used + st.dest.ft > b.max ? ' (over budget)' : ''}.` : (st.dest.door ? ` No way there: the door at ${st.dest.door.x},${st.dest.door.y} is closed.` : ' No way there.')) : ' Tap a destination.')); }
  const step = c => c > 24 ? 8 : 4;   // below 24 px a cell is small, so the steps get finer
  const fit = (most = MAXC, min = MINC) => { const d = document.querySelector('#tabledrawer .mapscroll'); if (!d || !d.clientWidth || !d.clientHeight) return false; const mh = d.clientHeight, c = Math.max(min, Math.min(most, Math.floor(Math.min(d.clientWidth / m.w, mh / m.h))));
    if (c === st.cell && most !== MAXC) return true; st.cell = c; st.scroll = { l: 0, t: 0 }; redo(); return true; };
  if (st.autoFit) requestAnimationFrame(() => { if (st.autoFit && !st.painting && !st.touching && fit(document.body.classList.contains('tablepage') && innerWidth >= 900 ? MAXC : NORMAL, least())) { st.autoFit = false; st.base = st.cell; st.framed = false; st.framedAt = ''; delete cv.dataset.fitting; } });   // a small map is not blown up; Fit does that
  const zoom = $('div', { class: 'row', 'data-mapview': '' }, $('button', { class: 'small', onclick: () => { handMoved(); st.autoFit = false; st.ownZoom = true; st.cell = Math.max(MINC, st.cell - step(st.cell)); redo(); } }, 'Zoom −'), $('button', { class: 'small', onclick: () => { handMoved(); st.autoFit = false; st.ownZoom = true; st.cell = Math.min(MAXC, st.cell + step(st.cell)); redo(); } }, 'Zoom +'), $('button', { class: 'small', title: 'Zoom so the whole map is in view', onclick: () => { personMoved(); st.hand = st.ownZoom = false; st.framed = false; fit(); st.base = st.cell; } }, 'Fit'), (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? null : $('button', { class: 'small' + (describing() ? ' primary' : ''), 'aria-pressed': describing() ? 'true' : 'false', title: 'Tap squares to read what is on them; tap again to go back to moving', onclick: () => { setDescribing(!describing()); if (describing()) homeSheets(); redo(); } }, describing() ? 'Describing: tap a square' : 'Describe'));
  const legend = () => { const hd = haloData(); const used = [...new Set([...hd.per.values()].flat().map(l => l.toLowerCase()))].map(n => [[...hd.per.values()].flat().find(l => l.toLowerCase() === n), hd.cmap.get(n)]);
    return used.length ? $('div', { class: 'row muted', 'aria-label': 'Condition colours' }, ...used.map(([n, c]) => $('span', { style: 'display:inline-flex;align-items:center;gap:4px;font-size:.85rem' }, $('span', { style: `width:12px;height:12px;border-radius:50%;background:${c};border:1px solid #fff8;display:inline-block` }), n))) : ''; };
  /* the status sits right UNDER the board, so a line that comes or goes never moves the squares under the finger; above it, that took a reserved empty band of 150 px on every phone (P25-1 a) */
  if (!info.length && !st.aim && !boss && g.mode.move === 'dm') info.push($('p', { class: 'muted' }, 'The DM moves the tokens at this table.'));
  if (!info.length && !st.aim && !g.enc && !g.flight) { const act = g.proj && g.proj.rows.find(r => r.active); if (act) { const mine = inHand(g, me, 'c:' + rowCid(Object.values(g.cards), act)); info.push($('p', { class: 'muted' }, mine ? `Your turn, ${rowLabel(g, act)}. Tap your token, then where it goes.` : `${rowLabel(g, act)}'s turn.`)); } }
  if (isDM) { const vis = new Set(((g.proj && g.proj.rows) || []).map(r => 'm:' + r.name)); const leaks = Object.keys(m.staged || {}).filter(k => vis.has(k)); if (leaks.length) info.push($('div', { class: 'row' }, $('span', { class: 'muted' }, `${leaks.map(k => k.slice(2)).join(', ')} ${leaks.length > 1 ? 'are' : 'is'} hidden on the map but still listed in the initiative.`), $('button', { class: 'small', onclick: () => { leaks.forEach(hideRow); saveLocal(t, m); redo(); } }, 'Hide the row'))); }   // playtest F8
  /* a foe aimed at on your own turn is the target: the line under the log speaks of it */
  const target = !!(st.peek && g.pos[st.peek] && g.enc && g.enc.phase === 'combat' && activeKey(g) && (st.peek[0] === 'm') !== (activeKey(g)[0] === 'm') && plays(g, activeKey(g), me, { isDM: boss, autoMon: autopilotOn(g) }) === 'me');
  { const k = st.sel || (target ? null : st.peek); if (k && g.pos[k]) { const l = condsFor(k), how = k[0] === 'm' ? about(k).hp : ''; if (st.peek || l.length) info.push($('p', { class: 'muted' }, `${keyName(g, k)}: ${l.length ? l.join(', ') : 'no conditions'}.${how ? ` ${how[0].toUpperCase()}${how.slice(1)}.` : ''}`)); } }
  if (st.thing && st.thing.body) { const b = openBodies(g).find(x => x.id === st.thing.body); if (!b) st.thing = null; else info.push($('p', {}, `The body of ${b.key.slice(2)}${g.pos && Object.keys(g.pos).some(k => k[0] === 'c' && atBody(g.pos[k], b)) ? '.' : ', out of reach.'}`)); }
  if (st.thing && st.thing.feat) { const f = openFeats(g).find(x => x.id === st.thing.feat); if (!f) st.thing = null; else info.push($('p', { 'data-feat': f.id }, `${capFirst(f.name)}: ${f.text}${f.told ? ' ' + f.told : f.wary ? ' Wants to be left alone.' : ''}`)); }
  if (st.thing && !st.thing.body && !st.thing.feat && !st.thing.spot) { const q = st.thing, l = q.loot && (g.loot || []).find(x => x.id === q.loot);
    if (q.loot && !l) st.thing = null; else { const kind = q.door ? kindAt(g.map || m, q.x, q.y) : '', near = !!nearOf(q), what = q.door ? ({ D: 'A closed door', O: 'An open door', L: 'A locked door' })[kind] : `${l.kind === 'npc' ? 'Captive' : 'Reward'}: ${l.label}`;
      if (!what) st.thing = null; else info.push($('p', {}, `${what}${near ? '.' : ', out of reach.'}${l && l.about ? ' ' + l.about : ''}${l && l.fact ? ' ' + l.fact : ''}`)); } }
  if (st.hint) info.unshift($('p', { class: 'muted' }, st.hint));
  /* what is waiting on me now lives in the Now strip at the top of the drawer (PD-347 R1) */
  if (describing() && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) setDescribing(false);
  /* PD-460: the parts the home screen places (home.js): the board, the line and buttons about what is tapped, and the area form. */
  const sc = scroller(cv, m, redo);
  follow(t, g, me, boss, tokens.filter(([k]) => drawn(k)));
  /* PD-462: what is aimed at and what can be done to it: home.js and aim.js make the buttons from this */
  const aim = { sel: st.sel && (g.pos[st.sel] || hiddenSel) ? st.sel : null, peek: st.peek, dest: st.dest, thing: st.thing, hidden: hiddenSel, danger, map: g.map || m, near: st.thing ? nearOf(st.thing) : null, meant: (st.sel && st.sel[0] === 'c' && g.pos[st.sel] ? st.sel : null) || tokenMeant(g, me, boss) || Object.keys(g.pos).find(k => k[0] === 'c' && mine(k)) || null, foeSays: k => { const q = about(k); return [q.hp, ...q.conds].filter(Boolean).join(', '); },
    go: commit, clear: () => { st.sel = st.dest = st.peek = st.thing = null; st.moving = false; st.hint = ''; redo(); },
    walk: (key, to) => { st.sel = key; st.dest = to; commit(); }, mayWalk: key => !blockReason(key), diag: key => [g.mode.diag, (g.use[key] || {}).diagN || 0], others: key => Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({ ...p, hostile: (k[0] === 'm') !== (key[0] === 'm') && !isOut(g, k) })).concat(captives(g)),
    budget: key => budget(g, key), moveHint: key => { st.moving = true; st.hint = `Tap where ${keyName(g, key)} goes.`; st.tapped = Date.now(); redo(); },
    ...(boss ? { show: dmDo.show, hide: dmDo.hide, remove: dmDo.remove } : {}) };
  return st.card = { tools, zoom, shown: boss ? [layerControls({ t, $, redo })] : [], board: null, parts: { name: m.label || 'Map', scroller: sc, aim,
    status: $('div', { class: 'mapstatus' + (boss ? ' dm' : ''), 'aria-live': 'polite' }, ...info), said: !!(st.sel || st.peek || st.thing || (st.hint && Date.now() - (st.tapped || 0) < 8000)), echo: !(st.sel || st.peek || st.thing), area: st.aim ? null : below[0] || null, form: st.aim ? below[0] || null : null, off: describing() ? $('div', { class: 'row', 'data-describing': '' }, $('button', { class: 'small', onclick: () => { setDescribing(false); redo(); } }, 'Describing: tap a square · Stop')) : isDM ? layersOff({ $, redo }) : null, legend: L.bars ? legend() : null } };
}
