/* PD-450: the "Roll the scene" card: a row per characteristic with its die and what the number means; roll them all (real dice on the mat where they can be seen), roll one again, or pick by hand. Begin builds the map, brings the party in, hides what is there and starts.
   The rolls stay on this device; the players get the map with its time and weather, never the trouble or the prize. */
import { isSurface, openWay } from '../map/world.js';
import { leavePlace, joinPlace, fitFor, openPlace, nextBy, waysFrom, edgeWay, loadWorld, heardOf, heardAim } from './journey.js';
import { climbWords } from './windows.js';
import { OPPOSITE, DIR_WORDS, arriveBy } from '../map/entries.js';
import { decode } from '../map/grid.js';
import { host } from './host.js';
import { enterMap } from './encpane.js';
import { startSaga } from './saga.js';
import { castLeft, castOnto } from './cast.js';   // MD-252
import { storyAhead, startCampaign, campaignNow, playable, firstMap } from './campaign.js';   // MD-244
import { questTrouble } from './quests.js';
import { campaigns } from '../map/campaigns.js';
import { storyRecord, featsOfMap, rollsFor } from '../map/storymap.js';
import { restName } from './restpane.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { settled } from './encounter.js';
import { houseRule } from './allow.js';
import { featsOn } from './feats.js';
import { lairNow } from './story.js';
import { TABLES, ROWS, THROW, entryFor, rolled, rollAll, rollRow, fromFaces, sceneWords, sceneLabel, moodOf, tableOf, opening, STOPS } from '../map/scenetables.js';
import { sceneMap } from '../map/scenemap.js';
import { withVault } from '../map/vault.js';
import { hiddenLeft, hideInScene } from '../map/mappane.js';
import { homeSheets } from './sheets.js';
import { decideBox, newScene } from './decide.js';
import { viewBox } from '../map/layers.js';
import { timeOf, timeNo, after, bedtime } from './clock.js';
import { isSolo } from './party.js';
import { deusRows, awaitNewcomers } from './deus.js';
import { gotAway } from './flight.js';
import { toughBox, TOUGH_CSS, fuelScene } from './tough.js';

const KEY = t => 'md.table.scene.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
export const sceneRolls = load;
/** A new place is to be rolled: the old rolls go (what else is kept with them stays). */
export function clearScene(t) { const r = load(t); for (const T of ROWS) delete r[T.id]; delete r.seed; keep(t, r); }
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
const state = { busy: false, note: '', rest: true };
/** The dice of one throw, for the mat: 1d12+3d6+2d8. */
export const throwNotation = () => { const n = {}; for (const [, d] of THROW) n[d] = (n[d] || 0) + 1; return Object.entries(n).sort((a, b) => b[0] - a[0]).map(([d, c]) => `${c}d${d}`).join('+'); };

/** The scene of this table as it was rolled elsewhere (MD-128). */
export const setRolls = (t, rolls) => keep(t, { ...load(t), ...rolls });

export { sceneMap };
/** Build it and go: the party (everyone at the table, on the map or not) enters. Returns false when there is nobody to play. */
export function beginScene(t, g, rolls, rng = Math.random, rest = false, back = null) {   // back: openPlace()'s answer, a place they have been to
  const party = Object.values(g.cards).filter(c => !c.away && ((g.dying || {})[`c:${c.card.cid}`] || {}).st !== 'dead').map(c => 'c:' + c.card.cid);
  if (!party.length || !rolled(rolls)) return false;
  keep(t, { ...load(t), from: g.combats | 0, pin: null }); newScene(t); awaitNewcomers(t, g); if (!back) goFrom(t, g);
  if (g.enc || g.map) t.submit('g/leave', {}); if (rest) { if (rest.why) t.submit('g/elog', { text: rest.why }); t.submit('g/rest', { kind: rest.kind || 'long' }); }   // PD-452: rested before the next adventure
  { const c = t.view().game.clock, time = entryFor('time', rolls).id; if (!c || timeOf(c) !== time) t.submit('g/clock', { time }); }   // the first scene starts the clock; a time picked by hand sets it on
  if (back && back.win) t.submit('g/elog', { text: climbWords(t.view().game) });   // MD-275
  if (back) return enterMap(t, g, { ...back.rec, ...(back.drop ? { fell: true } : {}), name: sceneLabel(rolls), mood: fuelScene({ ...moodOf(rolls), ...(back.rec.mood && back.rec.mood.floor ? { floor: back.rec.mood.floor } : {}), ...(back.rec.mood && back.rec.mood.lay ? { lay: back.rec.mood.lay } : {}) }) }, rolls, party, back);
  const plain = sceneMap({ ...rolls, fit: fitFor(t, entryFor('place', rolls).id, rolls.via || null) }, rng), made = houseRule(g, 'vault') === 'on' ? withVault(plain, entryFor('place', rolls).id) : plain, rec = made.mood ? { ...made, mood: fuelScene(made.mood) } : made; joinPlace(t, rec, entryFor('place', rolls).id, rolls.via || null, true); return enterMap(t, g, rolls.via && rolls.via.drop ? { ...rec, fell: true } : rec, rolls, party);
}
/** MD-252: the place is kept as it is, and whoever was left in chains there remembers it. */
const goFrom = (t, g) => { castLeft(t, g); leavePlace(t, g); };
/** MD-251: the party goes to a story map (storymap.js), checked before. False when there is nobody to go. `via`: {from, dir} of the way that leads there (MD-244); `rest`: as in beginScene. */
export function beginStoryMap(t, g, sm, via = null, rest = false) {
  const party = Object.values(g.cards).filter(c => !c.away && ((g.dying || {})[`c:${c.card.cid}`] || {}).st !== 'dead').map(c => 'c:' + c.card.cid); if (!party.length) return false;
  const rolls = rollsFor(sm, rollAll()), rec = { ...storyRecord(sm), mood: fuelScene({ ...moodOf(rolls), ...(sm.kit ? { kit: sm.kit } : {}), ...(sm.floor ? { floor: sm.floor } : {}) }) }, n = heardOf(loadWorld(t)), by = n && n.story === sm.id ? { ...via, again: n.id } : null;
  if (by && by.dir) { const m = decode(rec.enc), back = OPPOSITE[by.dir], ways = openWay(m, rec.entries, back); rec.entries = (ways && arriveBy(m, ways, back)) || rec.entries; }
  keep(t, { ...load(t), ...rolls, from: g.combats | 0, pin: null, arrive: null, via: null }); newScene(t); awaitNewcomers(t, g); goFrom(t, g);
  if (g.enc || g.map) t.submit('g/leave', {}); if (rest) { if (rest.why) t.submit('g/elog', { text: rest.why }); t.submit('g/rest', { kind: rest.kind || 'long' }); }
  t.submit('g/clock', { time: entryFor('time', rolls).id }); joinPlace(t, rec, sm.place, by);
  if (!enterMap(t, t.view().game, rec, { ...rolls, laid: true }, party)) return false; { const now = castOnto(t, sm); hideInScene(t, { feats: featsOfMap(now) }); startSaga(t, now); } return true;
}
/* PD-476: play.html keeps a seed with the rolls, so it can show the map Begin will build. Pretty Dice draws none: its own random numbers stay as they were. */
const seeded = on => on ? { seed: 1 + Math.floor(Math.random() * 2 ** 30) } : {};
/** MD-228: the first place of a game is still to be rolled, and it is to be a safe one. */
const isFirst = (t, g) => !g.map && !g.clock && !Object.keys(loadWorld(t).nodes || {}).length && houseRule(g, 'stops') === 'on' && featsOn(g);
async function rollEverything(t, seed) {
  if (state.busy) return; const pd = host() || {}; let got = null;
  if (pd.throwDice) { state.busy = true; t.emit('state'); try { const r = await pd.throwDice(throwNotation(), 'The scene'); got = r && r.ok ? fromFaces(r.faces) : null; } catch {} state.busy = false; }
  const all = { ...rollAll(), ...got }; keep(t, { ...load(t), ...(isFirst(t, t.view().game) ? opening(all) : all), ...seeded(seed), arrive: null, via: null, pin: null }); if (load(t).way) takeWay(t, wayOn(t, t.view().game) ? load(t).way : ''); t.emit('state');
}

/** The rest between two scenes when the party moves on by itself (owner, 2026-12-23): a short one, unless somebody still alive is spent: out of hit points, spell slots or the like.
    MD-220 (owner, 2026-12-30): a night's sleep only from 8 in the evening, when somebody is worn (past midnight in any case), or by day when half of those alive are down. The house rule `nights`, or no clock, leaves it as it was. */
export function restFor(g, pd) {
  const R = rulesetOfTable(g).rest.WORDS, live = Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => ({ name: c.card.name, cid: c.card.cid, st: ((g.dying || {})['c:' + c.card.cid] || {}).st })), s = live.map(c => ({ ...c, why: pd && pd.spent ? pd.spent(c.cid) : '' })).find(c => c.why), long = why => ({ kind: 'long', why: `${why}: the party takes ${R.long[1]}.` });
  if (houseRule(g, 'nights') === 'spent' || !g.clock || !(pd && pd.worn)) return s ? long(`${s.name} is ${s.why}`) : { kind: 'short' };
  const { night, late } = bedtime(g.clock), worn = live.map(c => ({ ...c, ...pd.worn(c.cid) })), down = worn.filter(c => c.st || c.down).length, tired = worn.find(c => c.tired);
  if (down && down * 2 >= live.length) return long(down === live.length ? 'Nobody can go on like this' : 'Half the party cannot go on like this');
  if (late) return long('It is past midnight'); if (night && tired) return long(`Night has fallen, and ${tired.name} is ${s && s.cid === tired.cid ? s.why : 'worn out'}`);
  return { kind: 'short', ...(s && !night ? { why: `${s.name} is ${s.why}, but the day is not over: the party takes ${R.short[1]}.` } : {}) };
}
/** MD-5: the way on, picked on the scene card: '' is a journey, anywhere. The place is then one that makes sense past that way, or the one they know there. */
function takeWay(t, dir) {
  const by = dir && nextBy(t, dir), place = by && (by.node ? by.node.place : by.places[Math.floor(Math.random() * by.places.length)]), at = by ? tableOf('place').list.findIndex(p => p.id === place) + 1 : 0;
  const had = load(t), fresh = by ? rollAll() : {}; for (const k in fresh) if (had[k]) delete fresh[k];   // what nobody has rolled yet is rolled now
  keep(t, { ...had, ...fresh, way: by ? dir : '', ...(at ? { place: at } : {}), arrive: by ? OPPOSITE[dir] : null, via: by && !by.node ? { from: by.from, dir: by.dir, ...(by.again ? { again: by.again } : {}) } : null });
}
/** The way picked, when the party still stands where it leads from: {dir, known: they have been past it}. */
function wayOn(t, g) { const r = load(t), by = r.way && g.map && waysFrom(t).some(w => w.dir === r.way) && nextBy(t, r.way); return by ? { dir: r.way, known: !!by.node } : null; }
/** Begin, by the way picked if any. */
function begin(t, g, rng, rest) {
  const way = wayOn(t, g), had = load(t), tale = !g.map && had.camp && campaigns().find(c => c.id === had.camp); keep(t, { ...had, way: '', camp: '', ...(way ? {} : { arrive: null, via: null }) }); if (tale) { startCampaign(t, g, tale); const m = firstMap(tale); if (m) return beginStoryMap(t, g, m, null, rest); }
  if (!way) return beginScene(t, g, load(t), rng, rest);
  edgeWay(t, way.dir); { const by = nextBy(t, way.dir), s = by && by.again && storyAhead(t, by.again); if (s) return beginStoryMap(t, g, s.map, { from: by.from, dir: by.dir }, rest); }
  if (!way.known) return beginScene(t, g, load(t), rng, rest);
  const by = nextBy(t, way.dir); goFrom(t, g); return beginScene(t, g, load(t), rng, rest, openPlace(t, by, !!rest));
}
/** MD-32: is the next place a stop, where nobody wants a fight? `n` = scenes fought in since the last one: from the third one time in two, from the fifth always. */
export { STOPS };
export const stopDue = (g, n, rng = Math.random) => houseRule(g, 'stops') === 'on' && featsOn(g) && (n >= 5 || n >= 3 && rng() < .5);
/** MD-65: after two places of one kind another kind, when one makes sense there. */
export const notThrice = (places, kinds) => { const o = kinds.length > 1 && kinds.at(-1) === kinds.at(-2) ? places.filter(p => p !== kinds.at(-1)) : places; return o.length ? o : places; };
/** MD-227: the rooms over a tavern are private: three times in four there is nobody up there to fight. */
export const quietUp = (from, dir, place, rng = Math.random) => from === 'tavern' && dir === 'up' && place === 'upper-floor' && rng() < .75;
/** MD-244: the long road ends where the party wanted to go, when nobody has been there yet. */
const longRoad = (t, w) => { const n = heardAim(t, t.view().game, w); return n && !w.recs[n.id] && (n.quest || (t.view().game.orders || {}).place) ? { places: [n.place], again: n.id } : null; };
/** The party moves on by itself (onward.js): new rolls, the danger as it was set, a rest, and in. */
export function beginNext(t, g, rngFor = null, arrive = null, resting = true, far = null) {   // far: {by: fallTo()'s answer} for a party that goes down a hole (MD-239), or takeTrip()'s answer, a place further off than the next (MD-270); arrive: the way in must lead back there (entries.js); resting: false when they had to run (MD-53)
  const w = loadWorld(t), here = (w.nodes[w.here] || {}).place || '', by = far ? far.by : arrive && nextBy(t, OPPOSITE[arrive]) || longRoad(t, w); let rest = resting ? restFor(g, host()) : null, back = null;
  const ahead = by ? by.again && storyAhead(t, by.again) : storyAhead(t); if (ahead) { const ok = beginStoryMap(t, g, ahead.map, by && by.from ? { from: by.from, dir: by.dir } : null, rest || false); t.emit('state'); return ok; }   // MD-244: this way leads to the story map they have heard of, and so does the long road
  if (by && by.node) { goFrom(t, g); back = openPlace(t, by, !!rest && rest.kind === 'long', !!far && far.met); if (back && rest && rest.kind === 'short') rest = null; }   // a way through a place they know is no rest
  const head = g.orders && g.orders.head; if (head && by && by.places) { const l = by.places.filter(p => isSurface(p) === (head === 'up')); if (l.length) by.places = l; }   // MD-138
  const due = by && by.again ? questTrouble(g, by.again) : '', n = (load(t).fought | 0) + ((g.combats | 0) > (load(t).from | 0) ? 1 : 0), may = by && by.places ? by.places.filter(p => STOPS.includes(p)) : STOPS, lair = back ? [] : lairNow(t, g), near = by && by.places ? by.places.filter(p => lair.includes(p)) : lair, stop = due ? due === 'welcome' : !back && !lair.length && resting && may.length > 0 && stopDue(g, n); if (due) near.length = 0; if (near.length && by && by.places) by.places = near;   // MD-33: a place where the villain of the story can be, when a way leads to one
  if (stop && !due && by && by.places) by.places = may;
  const kinds = [...(load(t).kinds || []), here].filter(Boolean).slice(-2); if (by && by.places && !stop && !near.length) by.places = notThrice(by.places, kinds);
  const place = back ? back.place : near.length && !(by && by.places) ? near[Math.floor(Math.random() * near.length)] : stop && !(by && by.places) ? may[Math.floor(Math.random() * may.length)] : by && by.places ? by.places[Math.floor(Math.random() * by.places.length)] : '', at = tableOf('place').list.findIndex(p => p.id === place) + 1, calm = stop || !back && !near.length && !!by && quietUp(here, by.dir, place);
  const r = { ...load(t), ...rollAll(), ...(at ? { place: at } : {}), ...(calm || due ? { trouble: tableOf('trouble').list.findIndex(x => x.id === (due || 'welcome')) + 1 } : {}), fought: stop ? 0 : n, kinds, ...seeded(rngFor), arrive, via: by && !back ? { from: by.from, dir: by.dir, ...(by.drop ? { drop: by.drop } : {}), ...(by.again ? { again: by.again } : {}) } : null, ...(g.clock ? { time: timeNo(after(g.clock, rest ? rest.kind : '')) } : {}) }; keep(t, r); const ok = beginScene(t, g, r, rngFor ? rngFor(r) : Math.random, rest || false, back); t.emit('state'); return ok;
}

/** Do the thing, then back to the map. */
const toMap = () => homeSheets();

/** PD-452: the adventure is over and the next can be rolled: the party is down, or nothing is left to find, or it has fought here and no monster is left, seen or hidden (with one left, the card came and went between two fights).
    `hidden`: monsters this device still hides; `from`: the table's fight count when the scene began. */
export const adventureOver = (g, hidden = 0, from = 0) => !!g.enc && !!(g.enc.defeat || (g.enc.phase === 'free' && (settled(g) || ((g.combats | 0) > from && !hidden && !Object.keys(g.pos || {}).some(k => k[0] === 'm' && !(g.enc.down || {})[k])))));
/** The same for this table, from what this device knows. */
export const sceneDone = (t, g) => adventureOver(g, hiddenLeft(t), load(t).from | 0);

/** MD-244: at the first place of a game: a campaign, if there is one to be had. */
function campaignRow({ t, g, $, off }) {
  if (g.map || g.world || campaignNow(t, g)) return null; const l = campaigns(() => t.emit('state')).filter(playable), on = l.find(c => c.id === load(t).camp); if (!l.length) return null;
  return $('div', { 'data-campaign': '' }, $('label', { class: 'scenerow', 'data-wayon': '' }, $('span', { class: 'nm' }, 'Story'), $('select', Object.assign({ 'aria-label': 'Story', 'data-keep': 'scene-camp', onchange: ev => { keep(t, { ...load(t), camp: ev.target.value }); t.emit('state'); } }, off),
    $('option', { value: '' }, 'None: free play'), ...l.map(c => $('option', Object.assign({ value: c.id }, c === on ? { selected: '' } : {}), c.title)))), on && on.teaser ? $('p', { class: 'muted' }, on.teaser) : null, on && firstMap(on) ? $('p', { class: 'muted', 'data-firstmap': '' }, 'This story begins in a place of its own, not in the one rolled here.') : null);
}
export function renderSceneRoll({ table: t, g, $, next = false, rngFor = null }) {
  const runs = g.clock ? timeNo(after(g.clock, next && state.rest ? 'long' : '')) : 0;   // the time of day runs on from the last scene, unless it is picked by hand
  if (runs && !load(t).pin && load(t).time !== runs) keep(t, { ...load(t), time: runs });
  const rolls = load(t), all = rolled(rolls), who = Object.values(g.cards).filter(c => !c.away).length;
  const ways = g.map ? waysFrom(t) : [], way = wayOn(t, g), word = d => DIR_WORDS[d][0].toUpperCase() + DIR_WORDS[d].slice(1), kept = !!(way && way.known);   // MD-5
  const set = (id, n) => { const had = load(t), now = { ...had, [id]: n }; keep(t, { ...(had.seed ? {} : seeded(rngFor)), ...(id === 'place' && rolled(now) && isFirst(t, g) ? opening(now, ['place']) : now), ...(id === 'time' ? { pin: true } : {}) }); t.emit('state'); }, off = state.busy ? { disabled: '' } : {};
  const row = T => { const n = rolls[T.id] | 0; return $('div', { class: 'scenerow', 'data-scenerow': T.id }, $('span', { class: 'nm' }, T.name),
    $('select', Object.assign({ 'aria-label': `${T.name}: pick by hand`, 'data-keep': 'scene-' + T.id, onchange: ev => { if (+ev.target.value) set(T.id, +ev.target.value); } }, off), n ? null : $('option', { value: '' }, T.id === 'size' ? 'any' : 'not rolled'),
      ...T.list.map((_, i) => $('option', Object.assign({ value: i + 1 }, i + 1 === n ? { selected: '' } : {}), `${i + 1} · ${entryFor(T.id, { ...rolls, [T.id]: i + 1 }).name}`))),
    $('button', Object.assign({ class: 'small', 'aria-label': `Roll ${T.name.toLowerCase()} (d${T.die})`, title: `Roll the ${T.name.toLowerCase()} again`, onclick: () => set(T.id, rollRow(T.id)) }, off), `d${T.die}`)); };
  return $('div', { class: 'card', 'data-key': 'sceneroll' }, $('h2', {}, next ? 'Next adventure' : 'Roll the scene'),
    $('button', Object.assign({ class: all ? '' : 'primary', 'data-rollall': '', onclick: () => rollEverything(t, rngFor) }, off), state.busy ? 'Rolling…' : all ? 'Roll all again' : 'Roll all'),
    ways.length ? $('div', { class: 'scenerow', 'data-wayon': '' }, $('span', { class: 'nm' }, 'Way on'), $('select', Object.assign({ 'aria-label': 'Way on', 'data-keep': 'scene-way', onchange: ev => { takeWay(t, ev.target.value); t.emit('state'); } }, off),
      $('option', { value: '' }, 'A journey, anywhere'), ...ways.map(w => $('option', Object.assign({ value: w.dir }, way && way.dir === w.dir ? { selected: '' } : {}), `${word(w.dir)}: ${w.to ? w.to + ', been there' : 'unknown'}`)))) : null,
    campaignRow({ t, g, $, off }),
    ...ROWS.filter(T => !kept || ['time', 'weather'].includes(T.id)).map(row), toughBox({ $ }),
    next && !gotAway(g) ? $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'data-restfirst': '', onchange: ev => { state.rest = ev.target.checked; t.emit('state'); } }, state.rest ? { checked: '' } : {})), ` ${restName(g, 'long', true)} first`) : null,
    runs ? $('p', { class: 'muted', 'data-clock': '' }, rolls.pin ? 'You set the time of day.' : `The time of day runs on from the last scene${next && state.rest ? ' and the rest' : ''}.`) : null,
    ...(isSolo(t, t.view()) ? deusRows({ t, g, $ }) : []),   // MD-51
    decideBox({ t, $ }), viewBox({ t, g, $ }),   // PD-466, MD-56
    $('p', { class: 'scenewords', role: 'status' }, kept ? 'Back to a place you know: it is as you left it.' : all ? sceneWords(rolls) : 'Roll, or pick each line by hand.'),
    $('button', Object.assign({ class: all ? 'primary' : '', 'data-begin': '', title: who ? '' : 'Add a character first', onclick: () => { state.note = ''; if (!begin(t, t.view().game, rngFor ? rngFor(load(t)) : Math.random, next && state.rest && !gotAway(g))) { state.note = 'The scene could not be built.'; t.emit('state'); } else toMap(); } }, all && who && !state.busy ? {} : { disabled: '' }), 'Begin'),
    who ? null : $('p', { class: 'muted' }, 'Add a character to the table first.'), state.note ? $('p', { class: 'warn' }, state.note) : null);
}
export const SCENE_CSS = TOUGH_CSS + '#tabledrawer .scenerow{display:grid;grid-template-columns:4.7em minmax(0,1fr) 3.2em;gap:6px;align-items:center;margin:6px 0}#tabledrawer .scenerow .nm{font-weight:600;max-width:none;overflow:visible;text-shadow:none}#tabledrawer .scenerow select{width:100%;min-width:0;min-height:40px;padding-inline:8px 4px}#tabledrawer .scenerow[data-wayon] select{grid-column:2/4;min-height:44px}#tabledrawer .scenerow button{min-height:40px;width:100%;padding:0}#tabledrawer .scenewords{min-height:4.2em;margin:.6em 0;white-space:normal}';
