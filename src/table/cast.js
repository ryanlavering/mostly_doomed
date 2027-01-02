/* MD-252: people who come back, on the DM's device (docs/design/quests.md): who they are, what they remember of the party, and who turns up next. What everybody has seen of them is g.folk (folklist.js); the rest stays here, md.table.cast.<room> =
   {cast: [the campaign's people, map/cast.js], folk: {id: {small?: {name, trade, look}, feels, at, last: new places when last met, said: [lines], met, heir?: the heir has taken over, dead?}}, n: new places since somebody came back,
    laid: [{id, name, text, i?}]: who stands here now, held?: {id, name, look, st: 'held' | 'seen' | 'dead'}: the captive of this place}. */
import { featsOn } from './feats.js';
import { coinK, houseRule } from './allow.js';
import { folkOf } from './folklist.js';
import { isDead, plainName } from './npc.js';
import { loadWorld } from './journey.js';
import { clueAt } from '../map/stories.js';
import { anyPrize } from '../map/treasure.js';
import { FEELS, CAST_ID, TROUBLE, cleanCast, fullName, nextLine, smallLine, withCast } from '../map/cast.js';
import { inThe } from '../map/people.js';
import { rulesetOfTable } from '../rulesets/table.js';

const KEY = t => 'md.table.cast.' + ((t.meta && t.meta.roomId) || 'x'), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), s = (v, n) => String(v || '').slice(0, n), none = () => ({ cast: [], folk: {}, n: 0, laid: [] });
const load = t => { try { const r = JSON.parse(localStorage.getItem(KEY(t))); if (isObj(r)) return { ...none(), ...r }; } catch {} return none(); };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearCast = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportCast = t => load(t);
/** The next DM's device takes them on, checked like new ones. */
export function importCast(t, r) {
  if (!isObj(r)) return; const facts = (Array.isArray(r.cast) ? r.cast : []).flatMap(p => (isObj(p) && Array.isArray(p.lines) ? p.lines : []).flatMap(l => isObj(l) && Array.isArray(l.knows) ? l.knows : [])), { cast = [] } = cleanCast(r.cast, facts), folk = {};
  for (const [id, f] of Object.entries(isObj(r.folk) ? r.folk : {}).slice(-60)) if (CAST_ID.test(id) && isObj(f) && (cast.some(p => p.id === id) || isObj(f.small) && f.small.name)) folk[id] = { ...(isObj(f.small) ? { small: { name: s(f.small.name, 36), trade: s(f.small.trade, 24), look: s(f.small.look, 140) } } : {}), feels: FEELS.includes(f.feels) ? f.feels : '', at: s(f.at, 40), last: f.last | 0, met: f.met | 0, said: (Array.isArray(f.said) ? f.said : []).filter(Number.isInteger).slice(0, 20), ...(f.heir === true ? { heir: true } : {}), ...(f.dead === true ? { dead: true } : {}) };
  const ok = x => isObj(x) && CAST_ID.test(x.id) && x.name, h = r.held; keep(t, { cast, folk, n: r.n | 0, laid: (Array.isArray(r.laid) ? r.laid : []).filter(ok).slice(0, 20).map(x => ({ id: x.id, name: s(x.name, 40), text: s(x.text, 200), ...(Number.isInteger(x.i) ? { i: x.i } : {}) })), ...(ok(h) ? { held: { id: h.id, name: s(h.name, 36), look: s(h.look, 140), st: ['held', 'seen', 'dead'].includes(h.st) ? h.st : 'held' } } : {}) });
}
export const castOn = g => houseRule(g, 'cast') === 'on' && featsOn(g);
/** A campaign begins: its people come in; those the party knows already stay. */
export const startCast = (t, cast = []) => { const r = load(t); keep(t, { ...r, cast, folk: Object.fromEntries(Object.entries(r.folk).filter(([, f]) => f.small)) }); };

const blank = { feels: '', at: '', last: -9, met: 0, said: [] }, recOf = (r, id) => ({ ...blank, ...(r.folk[id] || {}) });
/** Somebody as they are now: {id, name (and trade), look, safe, lines}; the heir when they have died; null when there is nobody left. */
function nowOf(r, id) {
  const p = r.cast.find(x => x.id === id), f = recOf(r, id); if (f.dead) return null; if (!p) return f.small ? { id, name: f.small.trade ? fullName(f.small) : f.small.name, short: f.small.name, look: f.small.look } : null;
  const o = f.heir ? { ...p, ...p.heir, safe: false } : p; return { id, name: fullName(o), short: o.name, trade: o.trade, look: o.look, safe: !!o.safe, lines: p.lines, ...(f.heir ? { heir: p.heir } : {}) };
}
/** {name, look} of a cast member now, or null: for a carrier of news and the people of a story map. */
export const castNow = (t, id) => nowOf(load(t), id);
const placeOf = t => loadWorld(t).n | 0, where = g => s(((g.map || {}).label || '').split(',')[0].replace(/^the /i, ''), 40);
const put = (r, id, o) => ({ ...r, folk: { ...r.folk, [id]: { ...recOf(r, id), ...o } } });
/** Somebody of the cast is laid out in this place by others (a fact, a story map): when they have spoken, they have been met. */
export const castHere = (t, id, name, text) => { const r = load(t); keep(t, { ...r, laid: [...r.laid, { id, name, text: s(text, 200) }].slice(-20) }); };
/** Somebody of the cast who can come to the party with news: {id, name}, or null. */
export function messenger(t, g, rng = Math.random) { if (!castOn(g)) return null; const r = load(t), l = r.cast.map(p => nowOf(r, p.id)).filter(Boolean); return l.length ? l[Math.floor(rng() * l.length)] : null; }
/** They have met one of the cast, who said this. */
export function castMet(t, g, id, name, text) { const r = load(t), p = nowOf(r, id), at = where(g); keep(t, put(r, id, { met: recOf(r, id).met + 1, last: placeOf(t), at: at.toLowerCase() })); t.submit('g/folk', { id: folkId(r, id), name, look: p ? p.look : '', at, t: text }); }
/** What the party did for somebody, or to them. */
export function feel(t, id, feels) { const r = load(t); if (FEELS.includes(feels) && (r.cast.some(p => p.id === id) || r.folk[id])) keep(t, put(r, id, { feels })); }
/** A small one is to be remembered: `name` with a trade after a comma if there is one. */
export function remember(t, g, name, feels, { look = '', at = where(g) } = {}) {
  const [nm, ...rest] = String(name).split(', ').map(x => x.trim()); if (!castOn(g) || !nm || /^the /i.test(nm)) return; const r = load(t), old = Object.keys(r.folk).find(k => (r.folk[k].small || {}).name === nm), ids = Object.keys(r.folk).filter(k => /^s\d+$/.test(k)).map(k => +k.slice(1)), id = old || 's' + (Math.max(0, ...ids) + 1);
  const smalls = Object.keys(r.folk).filter(k => r.folk[k].small); if (!old && smalls.length >= 30) delete r.folk[smalls[0]];
  keep(t, put(r, id, { small: { name: s(nm, 36), trade: s(rest.join(', '), 24), look: s(look, 140) }, feels, at: s(at, 40).toLowerCase(), last: placeOf(t), said: [] }));
}
export const AWAY = 3;   // new places until the same one turns up again
/** Somebody they have met, or are to meet, in a place where people are: what goes into the DM's record of the map, or null. */
export function castScene(t, g, { map, taken = [], levels = [1], rng = Math.random }) {
  const r = { ...load(t), laid: [] }; delete r.held; r.n = (r.n | 0) + 1; keep(t, r); if (!castOn(g)) return null;
  const known = new Set(((g.saga || {}).facts || []).map(f => f.id)), at = placeOf(t), ids = [...r.cast.map(p => p.id), ...Object.keys(r.folk).filter(k => r.folk[k].small)], can = [];
  for (const id of ids) {
    const p = nowOf(r, id), f = recOf(r, id); if (!p || at - f.last < AWAY) continue;
    const line = p.heir && !f.said.includes(-1) ? { t: p.heir.says, i: -1 } : p.lines ? nextLine(p, { known, feels: f.feels, said: f.said }) : smallLine(f.feels, f.at, f.said, rng); if (line) can.push({ p, line, small: !p.lines, feels: f.feels });
  }
  if (!can.length || rng() >= .3 + .15 * r.n) return null; const main = can.filter(x => !x.small), pool = main.length && rng() < .6 ? main : can, { p, line, small, feels } = pool[Math.floor(rng() * pool.length)];
  const loot = small && feels === 'helped' ? anyPrize({ levels, coin: rulesetOfTable(g).reward.COIN * coinK(g), less: true }, rng) : '', met = recOf(r, p.id).met || small, f = clueAt({ map, rng, taken, loot, clue: { how: 'who', name: p.name, look: met ? s(`You know this face. ${p.look}`, 140) : p.look || 'Looks as if there is something to tell.', text: line.t } }); if (!f) return null;
  keep(t, { ...r, n: 0, laid: [{ id: p.id, name: p.name, text: line.t, i: line.i }] }); return { ...f, id: 'fa', dc: 1 };
}
/** The captive of a new place: now and then it is somebody they know. `who`: the person made up for it (map/people.js); the same, or another. */
export function castCaptive(t, g, who, rng = Math.random) {
  if (!castOn(g)) return who; const r = load(t), l = Object.keys(r.folk).map(id => nowOf(r, id)).filter(p => p && !p.safe && (p.lines ? recOf(r, p.id).met : recOf(r, p.id).feels === 'helped') && placeOf(t) - recOf(r, p.id).last >= AWAY), p = l.length && rng() < .2 ? l[Math.floor(rng() * l.length)] : null;
  const o = p ? { ...who, name: p.short, about: s(`You know this face. ${p.look}`, 140), knows: 'talk', talk: TROUBLE[Math.floor(rng() * TROUBLE.length)] } : who; keep(t, { ...r, held: { id: p ? p.id : 'new', name: o.name, look: p ? p.look : o.about, st: 'held' } }); return o;
}
/** The story map with its people as they are now. */
export function castOnto(t, m) {
  const r = load(t), o = withCast(m, id => recOf(r, id).met || recOf(r, id).heir ? nowOf(r, id) : null), all = [...o.folk, ...o.beats.flatMap(b => b.do).filter(x => x.come).map(x => x.come)].filter(f => f.cast && r.cast.some(p => p.id === f.cast)); keep(t, { ...r, laid: all.map(f => ({ id: f.cast, name: f.name, text: f.says || '' })) }); return o;
}
/** The captive of this place has died: one of the cast has an heir; one of the small ones is gone. */
function closeHeld(t, g, r, h) {
  const { held: _h, ...rest } = r; keep(t, rest); if (h.st === 'dead') { if (h.id === 'new') return; const p = r.cast.find(x => x.id === h.id), f = recOf(r, h.id); keep(t, put(rest, h.id, p && !f.heir ? { heir: true, said: f.said, last: placeOf(t), met: 0 } : { dead: true })); if (folkOf(g).some(x => x.id === h.id)) t.submit('g/folk', { id: h.id, dead: true }); }
}
const settle = (t, r, h, feels, g, at) => { const { held: _h, ...rest } = r; keep(t, rest); if (h.id === 'new') return remember(t, g, h.name, feels, { look: h.look, at }); const now = load(t); keep(t, put(now, h.id, { feels, at: s(at, 40).toLowerCase(), last: placeOf(t), ...(now.folk[h.id] && now.folk[h.id].small ? { said: [] } : {}) })); };
/** Every tick on the DM's device. True when something was done. */
export function tickFolk(t, g) {
  if (g.halt) return false; const r = load(t); if (!r.laid.length && !r.held) return false; const now = where(g);
  const f = r.laid.length && (g.feats || []).find(x => x.told && r.laid.some(l => l.name === x.name && (!l.text || l.text === x.told))), l = f && r.laid.find(x => x.name === f.name && (!x.text || x.text === f.told));
  if (l) {
    const p = nowOf(r, l.id), was = recOf(r, l.id); keep(t, put({ ...r, laid: r.laid.filter(x => x !== l) }, l.id, { met: was.met + 1, last: placeOf(t), ...(was.small ? {} : { at: now.toLowerCase() }), ...(Number.isInteger(l.i) ? { said: [...was.said, l.i] } : {}) }));
    t.submit('g/folk', { id: folkId(r, l.id), name: l.name, look: p ? p.look : '', at: now, t: f.told }); return true;
  }
  const h = r.held; if (!h || !g.map) return false;
  if ((g.found || []).some(x => x.kind === 'npc' && plainName(x.label) === h.name)) { settle(t, r, h, 'helped', g, now); const id = Object.keys(load(t).folk).find(k => k === h.id || (load(t).folk[k].small || {}).name === h.name); if (id) t.submit('g/folk', { id, name: h.name, look: h.look, at: now, t: '' }); return true; }
  const loot = (g.loot || []).find(x => x.kind === 'npc' && plainName(x.label) === h.name), ally = (g.npcs || {})['n:' + h.name], st = isDead(loot) || isDead(ally) ? 'dead' : loot || ally ? 'seen' : h.st; if (st === 'dead') { closeHeld(t, g, r, { ...h, st }); return true; }
  if (st !== h.st) keep(t, { ...r, held: { ...h, st, at: now } }); return false;
}
/** When the heir has the part, they are somebody else on the public list. */
const folkId = (r, id) => recOf(r, id).heir ? s(id, 14) + '-h' : id;
/** The party goes on from here: whoever they saw in chains and left there will remember it, and whoever they have with them is free. Before the place is left. */
export function castLeft(t, g) {
  const r = load(t), h = r.held; if (!r.laid.length && !h) return; const bare = { ...r, laid: [] }, ally = h && (g.npcs || {})['n:' + h.name]; if (!h || !castOn(g)) { const { held: _h, ...rest } = bare; return keep(t, rest); }
  if (ally && !isDead(ally) && (ally.by || ally.hp.cur > 0)) settle(t, bare, h, 'helped', g, h.at || where(g)); else if (h.st === 'seen') settle(t, bare, h, 'harmed', g, h.at || where(g)); else { const { held: _h, ...rest } = bare; keep(t, rest); }
}
/** The sheet: everybody the party knows. */
export function folkSheet({ g, $ }) {
  const l = [...folkOf(g)].reverse(); if (!l.length) return [$('p', { class: 'muted' }, castOn(g) ? 'The party knows nobody yet. Whoever they free, or do something for, may turn up again.' : 'People who come back are off in the house rules.')];
  return l.map(p => $('div', { class: 'card', 'data-folk': p.id }, $('h3', {}, p.name), p.look ? $('p', { class: 'muted' }, p.look) : null, p.t ? $('p', {}, `“${p.t}”`) : null, $('p', { class: 'muted' }, p.dead ? 'Dead.' : p.at ? `Last met ${inThe(p.at)}.` : '')));
}
