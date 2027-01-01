/* MD-244: a campaign in play (docs/design/quests.md): its facts reach the party the way a story's clues do, and its story maps are put into the world near them once they know enough.
   What the party knows is g.saga.facts (saga.js) and what they have heard of is in g.world; both are public. All else stays on the DM's device, md.table.campaign.<room> =
   {id, title, facts, places, maps, since: new places since they last learned something, n: how many facts they had then, laid?: {fact, name, text, key?: the token that carries it}, heard: [maps], won: [stories that are over]}. */
import { host } from './host.js';
import { featsOn, capFirst } from './feats.js';
import { bodyRule } from './allow.js';
import { factsOf, choiceOf, endOf } from './saga.js';
import { waits } from './decide.js';
import { readers } from './moments.js';
import { undoPending } from './undo.js';
import { quietRounds, isOut } from './encounter.js';
import { hearOf, heardOf, loadWorld, sayHeard } from './journey.js';
import { tellFeats, loadLocal } from '../map/mappane.js';
import { clueAt } from '../map/stories.js';
import { spotsFor } from '../map/features.js';
import { place as spotFor } from '../map/scene.js';
import { cleanPlot, clueOf, dueFact, duePlace } from '../map/plot.js';
import { cleanStoryMap } from '../map/storymap.js';
import { startCast, castNow, messenger, castMet } from './cast.js';   // MD-252

const KEY = t => 'md.table.campaign.' + ((t.meta && t.meta.roomId) || 'x'), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), words = l => (Array.isArray(l) ? l : []).filter(x => typeof x === 'string').map(x => x.slice(0, 16)).slice(-40);
const load = t => { try { const r = JSON.parse(localStorage.getItem(KEY(t))); return isObj(r) && Array.isArray(r.facts) && Array.isArray(r.maps) ? r : null; } catch { return null; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearCampaign = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportCampaign = t => load(t);
/** The next DM's device takes it on, checked like a new one. */
export function importCampaign(t, r) {
  if (!isObj(r) || !/^[a-z0-9-]{1,40}$/.test(r.id)) return; const maps = (Array.isArray(r.maps) ? r.maps : []).map(m => cleanStoryMap(m).map).filter(Boolean), { plot } = cleanPlot(r, maps.map(m => m.id)); if (!plot) return; const l = r.laid, s = (v, n) => String(v || '').slice(0, n);
  keep(t, { id: r.id, title: s(r.title, 60), ...plot, maps, since: r.since | 0, n: r.n | 0, heard: words(r.heard), won: words(r.won), ...(isObj(l) && plot.facts.some(f => f.id === l.fact) ? { laid: { fact: l.fact, name: s(l.name, 40), text: s(l.text, 160), ...(typeof l.key === 'string' ? { key: l.key.slice(0, 60) } : {}) } } : {}) });
}
const overIn = g => ((g.story || {}).list || []).filter(x => x.end && !x.drop).map(x => x.id);
/** Begin it at this table; what the party knows already counts. */
export const startCampaign = (t, g, c) => startCast(t, c.cast) || keep(t, { id: c.id, title: c.title, facts: c.facts, places: c.places, maps: c.maps, cast: c.cast || [], since: 0, n: factsOf(g).length, heard: [], won: overIn(g) });
/** The story map this campaign begins on, or null (MD-278). */
export const firstMap = c => { const p = c.places.find(x => x.first); return p ? c.maps.find(m => m.id === p.map) || null : null; };
export const playable = c => c.facts.length > 0;
const knownIn = g => new Set(factsOf(g).map(f => f.id));
/** {id, title, known, of, due} for the DM's page, or null. */
export function campaignNow(t, g) { const r = load(t), known = knownIn(g); return r && { id: r.id, title: r.title, known: r.facts.filter(f => known.has(f.id)).length, of: r.facts.length, due: !!dueFact(r, known) }; }
export const mapOf = (t, id) => (((load(t) || {}).maps) || []).find(m => m.id === id) || null;
/** The story map they have heard of, to go to now: {id: its place in the world, map}, or null. */
export const storyAhead = (t, id = (heardOf(loadWorld(t)) || {}).id) => { const n = loadWorld(t).nodes[id], map = n && n.story && mapOf(t, n.story); return map ? { id, map } : null; };

export const SURE = 2, COMES = 4;   // new places without news: then the next fact lies where nobody can miss it; then somebody brings it
const namer = (g, pd, rng) => () => pd && pd.newName ? pd.newName(rng, Object.values(g.cards || {}).map(c => c.card.name)).split(' ')[0] : 'A stranger';
/** What the campaign puts into a new place: {feat: for the DM's record | null, carried: one of the enemies has it}. `full`: a story has something here already. */
export function factScene(t, g, { map, taken = [], fight = true, full = false, pd = null, rng = Math.random }) {
  const none = { feat: null, carried: false }, r = load(t); if (!r || endOf(g)) return none; const { laid: _l, ...rest } = r, next = { ...rest, since: (r.since | 0) + 1 }, sure = (r.since | 0) >= SURE, fact = dueFact(r, knownIn(g));
  keep(t, next); if (!fact || !featsOn(g) || !sure && (full || rng() < .5)) return none;
  const ways = fact.by.filter(c => c[0] === 'cast' ? castNow(t, c[1]) : c[0] !== 'chapter'), fit = ways.filter(c => fight ? c[0] !== 'cast' : c[0] !== 'note'), l = fit.length ? fit : ways, clue = clueOf(l[Math.floor(rng() * l.length)], namer(g, pd, rng), id => castNow(t, id)), laid = { fact: fact.id, name: clue.name, text: clue.text };
  if (fight && !full && !sure && clue.how === 'note' && bodyRule(g) !== 'off' && rng() < 1 / 3) { keep(t, { ...next, laid }); return { ...none, carried: true }; }
  const feat = clueAt({ map, clue, rng, taken }); if (!feat) return none; if (sure && map.entries && map.entries[0]) { const e = map.entries[0], d = s => Math.max(Math.abs(s.x - e.x), Math.abs(s.y - e.y)), near = spotsFor(map).filter(s => d(s) >= 2 && !taken.some(u => u.x === s.x && u.y === s.y)).sort((a, b) => d(a) - d(b))[0]; if (near) Object.assign(feat, { x: near.x, y: near.y }); }
  keep(t, { ...next, laid }); return { ...none, feat: { ...feat, id: 'f8' }, ...(clue.cast ? { cast: clue.cast } : {}) };
}
export const factCarried = (t, key) => { const r = load(t); if (r && r.laid) keep(t, { ...r, laid: { ...r.laid, key } }); };
const at = g => ((g.map || {}).label || '').split(',')[0].slice(0, 40);
const learn = (t, g, f, from) => t.submit('g/saga', { fact: { id: f.id, t: f.says, from, at: at(g) } }) !== false;
/** The DM tells the next one without anybody finding it. */
export function tellFact(t, g) { const r = load(t), f = r && dueFact(r, knownIn(g)); return !!f && learn(t, g, f, ''); }
/** Somebody is grateful: now and then they know the next thing, unless there was news a moment ago. */
export function factFrom(t, g, name, rng = Math.random) { const r = load(t), f = r && (r.since | 0) >= 1 && rng() < .5 && dueFact(r, knownIn(g)); return !!f && learn(t, g, f, name); }
/** Somebody comes up to the party and says it. */
function comes(t, g, r, f, rng) {
  const who = Object.keys(g.pos).filter(k => k[0] === 'c' && !(g.dying || {})[k] && !isOut(g, k)), p = who.length && g.pos[who[0]]; if (!p) return false;
  const m = messenger(t, g, rng), own = m && f.by.find(c => c[0] === 'cast' && c[1] === m.id), ways = f.by.filter(c => c[0] === 'who'), clue = m ? { how: 'who', cast: m.id, name: m.name, text: own ? own[2] : f.says } : ways.length ? clueOf(ways[Math.floor(rng() * ways.length)], namer(g, host(), rng)) : { ...clueOf(['who', 'a messenger', f.says], namer(g, host(), rng)) };
  const spot = spotFor(g.map, [{}], { x: p.x, y: p.y }, rng, { minFar: 1, maxFar: 6, taken: [...Object.values(g.pos), ...(g.feats || []), ...(g.loot || [])], near: p })[0], by = capFirst(clue.name.split(',')[0]);
  if (spot) tellFeats(t, l => [...l.filter(x => x.id !== 'f8'), { id: 'f8', x: spot.x, y: spot.y, who: true, name: clue.name, text: 'Has come a long way to find you.', dc: 5 }]);
  const said = `${by}: “${clue.text}”`; t.submit('g/elog', { text: said, ev: { k: 'talk', w: said, ...(spot ? { say: { x: spot.x, y: spot.y, by, t: clue.text } } : {}) } }); if (clue.cast) castMet(t, t.view().game, clue.cast, clue.name, clue.text); return learn(t, g, f, clue.name);
}
const levelOf = g => { const l = Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => Number(c.card.level) || 1); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 0; };
let last = 0;
/** Every tick on the DM's device. True when something was done. */
export function tickCampaign(t, g, now = Date.now(), rng = Math.random) {
  const r = load(t); if (!r || endOf(g) || g.halt || undoPending()) return false; const known = knownIn(g);
  if (known.size !== r.n) { keep(t, { ...r, n: known.size, since: known.size > r.n ? 0 : r.since }); return true; }   // learned, here or on a story map; or taken back
  const due = dueFact(r, known), l = r.laid;
  if (l && due && due.id === l.fact) {
    if ((g.feats || []).some(x => x.told === l.text && x.name === l.name)) return learn(t, g, due, l.name);
    if (l.key && (g.bodies || []).some(b => b.key === l.key && b.done)) { const said = `${capFirst(l.name)}, on ${l.key.slice(2)}: ${l.text}`.slice(0, 280); t.submit('g/elog', { text: said, ev: { k: 'talk', w: said } }); return learn(t, g, due, `on ${l.key.slice(2)}, ${l.name}`.slice(0, 40)); }
  }
  const won = overIn(g).filter(x => !r.won.includes(x)); if (won.length) { keep(t, { ...r, won: [...r.won, ...won].slice(-40) }); return due && due.by.some(c => c[0] === 'chapter') ? learn(t, g, due, '') : true; }
  if (!g.map || !g.enc || g.enc.phase !== 'free' || g.enc.defeat || choiceOf(g) || g.flight && g.flight.st === 'gone' || waits(t) || readers(t).size || now - last < 1000) return false;
  if (due && (r.since | 0) >= COMES && quietRounds(g) >= 1 && loadLocal(t)) { last = now; return comes(t, g, r, due, rng); }
  if (sayHeard(t, g)) return true;
  const p = !heardOf(loadWorld(t)) && duePlace(r, known, r.heard, levelOf(g)), m = p && r.maps.find(x => x.id === p.map);
  if (m) { last = now; if (!hearOf(t, g, { map: m.id, heard: p.heard, place: m.place }, rng)) return false; keep(t, { ...r, heard: [...r.heard, m.id] }); const w = `The party has heard of ${p.heard}. It is on the world map`; t.submit('g/elog', { text: w + '.', ev: { k: 'story', w } }); return true; }
  return false;
}
