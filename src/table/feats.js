/* MD-24: what stands about in a room, once the party has seen it (docs/design/room-features.md). Pure (no DOM).
   g.feats = [{id, x, y, name, text, by?: {key: total}, told?, ask?: {id, key, total}}]: public, so only what anybody sees who looks. What one hides and its DC stay in the DM's record of the map (m.feats, map/features.js), and so does every one not seen yet.
   A character next to one looks it over, once each; the DM's device answers from its record (settleFeats in map/mappane.js). "Nothing more to see" is all that is said when the roll was too low, and when there was nothing. */
import { houseRule } from './allow.js';
import { tell } from './events.js';
import { activeKey, isOut } from './encounter.js';
import { atBody } from './bodies.js';
import { writtenOn } from './writing.js';
import { plainFeat, FEATS_MAX } from '../map/features.js';
import { BEASTS, theBeast, inWords } from '../map/beasts.js';
import { follows } from './pets.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const featsOn = g => houseRule(g, 'feats') === 'on';
/** The ones on the board: none with the house rule off. */
export const openFeats = g => featsOn(g) ? g.feats || [] : [];
const and = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];
/** "a cracked altar" as one speaks of it the second time. */
export const the = name => name.replace(/^an? /, 'the ');
/** What one does with it, in words. */
export const lookWords = f => f.beast ? `Win over ${theBeast(f)}` : f.who ? `Talk to ${f.name}` : `Look over ${the(f.name)}`;
export const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
/** What one looks with: by eye out of doors, inside by thinking; a person (MD-25) one has to win over. */
/** The word on a button next to it. */
export const lookVerb = f => f.beast ? 'Win it over' : f.who ? 'Talk' : 'Look it over';
/** Why there is no more of that for somebody who has tried. */
export const lookDone = f => f.beast ? 'Tried it already' : f.who ? 'Talked to already' : 'Looked it over already';
export const lookSkill = (g, f) => f && f.beast ? 'animal handling' : f && f.who ? 'persuasion' : g.map && g.map.mood && g.map.mood.out ? 'perception' : 'investigation';
/** Why `key` cannot look over `f` now: '' when it can, null when there is no offer to make (not next to it, not up, looked already, nothing left in it). */
export function lookWhy(g, f, key) {
  const e = g.enc;
  if (!featsOn(g) || g.halt || f.told || f.ask || !key || key[0] !== 'c' || (f.by || {})[key] !== undefined || !g.pos[key] || !atBody(g.pos[key], f) || (g.dying && g.dying[key]) || isOut(g, key)) return null;
  if (!e || e.phase === 'free') return '';
  if (e.phase !== 'combat' || e.defeat || f.who) return null;   // nobody chats in a fight
  if (activeKey(g) !== key) return 'On your own turn.';
  return (e.acts[key] || {}).action ? 'Your action is used this turn.' : '';
}

/** MD-214: what the look showed, over the thing itself. Nothing found: what anybody sees there, for the first who looks; the next one has nothing new to read. */
function plaque(f, key, text, loot) {
  const first = !Object.keys(f.by || {}).some(k => k !== key), t = text ? text + (loot ? ` There is also ${loot}.` : '') : first ? f.text : '';
  return t ? { say: { x: f.x, y: f.y, by: capFirst(f.name), t, on: writtenOn(f.name, t), ...(text ? {} : { soft: true }) } } : {};   // soft: play goes on under it
}

/** MD-242: what a guest who may turn nasty says to it: `sour` = not won over, so nothing is told; `ids` with `wary`: how the whole crew takes it. */
function answered(g, f, d, id) {
  const { ask, ...rest } = f, t = typeof d.text === 'string' ? d.text.trim().slice(0, 220) : '', sour = d.sour === true, ids = Array.isArray(d.ids) ? d.ids : [];
  const mood = x => { if (!x.kind || typeof d.wary !== 'boolean' || !ids.includes(x.id)) return x; const { wary: _w, ...o } = x; return d.wary ? { ...o, wary: true } : o; };
  const o = { ...g, feats: g.feats.map(x => mood(x === f ? { ...rest, ...(t && !sour ? { told: t } : {}) } : x)) };
  const along = f.beast && t && !sour ? follows(o, f, ask.key, id) : null;   // MD-253: it goes with them from here
  if (f.beast) return tell(along || o, null, { k: 'check', a: ask.key, n: Math.max(0, ask.total), say: { x: f.x, y: f.y, by: capFirst(theBeast(f)), t: BEASTS[f.beast].call, soft: true }, w: t && !sour ? `wins over ${theBeast(f)}. ${t}${along ? ' Then it comes along.' : ''}` : `tries to win over ${theBeast(f)}. ${t || 'It is not interested.'}` });
  return tell(o, null, { k: 'check', a: ask.key, n: Math.max(0, ask.total), ...(t ? { say: { x: f.x, y: f.y, by: f.name.split(/,| the /)[0], t } } : {}), w: `talks to ${f.name}: ${t ? `“${t}”` : 'nothing worth hearing'}` });
}

export function reduceFeats(g, op, ctx, h) {   // h: {dm, owns}
  const d = isObj(op.d) ? op.d : {}, a = op.a, had = g.feats || [];
  switch (op.k) {
    case 'g/feats': {   // {list, again}: they have come into view; again = the party has seen them before. {list, set}: the DM changed the map: these are the ones in sight now
      if (a !== h.dm || !g.map || !featsOn(g) || !Array.isArray(d.list)) return g;
      if (d.set === true) return { ...g, feats: d.list.map(f => plainFeat(f, g.map)).filter((f, i, l) => f && l.findIndex(x => x && x.id === f.id) === i).slice(0, FEATS_MAX) };
      const ids = new Set(had.map(f => f.id)), list = [];
      for (const raw of d.list) { const f = plainFeat(raw, g.map); if (f && !ids.has(f.id)) { ids.add(f.id); list.push(f); } }
      if (!list.length) return g; const o = { ...g, feats: [...had, ...list].slice(0, FEATS_MAX) };
      return d.again === true ? o : tell(o, null, { k: 'sight', w: `In sight: ${and(inWords(list))}` });
    }
    case 'g/featlook': {   // {id, key, total}: a character looks one over; in a fight that is the turn's action
      const f = had.find(x => x.id === d.id), key = typeof d.key === 'string' ? d.key : '', e = g.enc;
      if (!f || !Number.isInteger(d.total) || d.total < -10 || d.total > 60 || !(a === h.dm || h.owns(g, a, key)) || lookWhy(g, f, key) !== '') return g;
      return { ...g, ...(e && e.phase === 'combat' ? { enc: { ...e, acts: { ...e.acts, [key]: { ...(e.acts[key] || { action: false, bonus: false }), action: true } } } } : {}),
        feats: had.map(x => x === f ? { ...f, by: { ...(f.by || {}), [key]: d.total }, ask: { id: a + ':' + op.s, key, total: d.total, ...(f.kind && /^([lnc][ge]|[lc]n|n)$/.test(d.al) ? { al: d.al } : {}) } } : x) };
    }
    case 'g/feattold': {   // {id, req, text?, loot?, hunch?}: the DM's device says what it showed, and about where to search (MD-236); no text = nothing more to see
      const f = had.find(x => x.id === d.id); if (a !== h.dm || !f || !f.ask || f.ask.id !== d.req) return g; if (f.kind || f.beast) return answered(g, f, d, `${a}:${op.s}`);
      const { ask, ...rest } = f, text = typeof d.text === 'string' ? d.text.trim().slice(0, 220) : '', loot = text && typeof d.loot === 'string' ? d.loot.trim().slice(0, 60) : '', key = ask.key, hunch = (p => p && p.hunch ? { hunch: p.hunch } : {})(plainFeat({ ...rest, hunch: d.hunch }, g.map));
      const o = { ...g, feats: had.map(x => x === f ? { ...rest, ...(text ? { told: text, ...(f.trade ? { off: 10 } : {}), ...hunch } : {}) } : x), fx: loot ? [...g.fx, { id: `${a}:${op.s}`, key, kind: 'item', n: 1, label: loot }].slice(-30) : g.fx };   // loot.js puts it on the sheet, once
      return tell(o, null, { k: 'check', a: key, n: Math.max(0, ask.total), ...(f.who ? { say: { x: f.x, y: f.y, by: f.name.split(',')[0], t: text.replace(/^“([^“”]*)”$/, '$1') } } : plaque(f, key, text, loot)), w: f.who ? `talks to ${f.name}: ${text ? `“${text}”` : 'nothing worth hearing'}${loot ? ` ${f.name} hands over ${loot}.` : ''}` : `looks over ${the(f.name)}: ${text || 'nothing more to see'}${loot ? ` There is also ${loot}.` : ''}` });
    }
    default: return undefined;
  }
}
/** What the DM's device answers to a look, from its own record `f` of the thing: {text, loot?, door?, clue?}, or {} for nothing. A clue only says where to search (MD-236). `secret`: the doors still to be found. */
export function lookFinds(f, total, secret = []) {
  const h = f && f.hides; if (!h || total < f.dc) return {};
  const door = h.door && secret.includes(h.door) ? h.door : '', [x, y] = door ? door.split(',').map(Number) : [f.x, f.y], dx = x - f.x, dy = y - f.y;
  const way = Math.abs(dx) >= Math.abs(dy) ? dx < 0 ? 'west' : 'east' : dy < 0 ? 'north' : 'south';
  return { text: (h.text || 'Something is tucked away here.') + (door ? ` It gives away a hidden door to the ${way}.` : ''), ...(h.loot ? { loot: h.loot } : {}), ...(door ? { door } : {}), ...(h.clue && secret.includes(h.clue) ? { clue: h.clue } : {}) };
}
