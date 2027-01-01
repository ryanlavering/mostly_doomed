/* MD-251: a story map: a place made by hand, with people, things and beats (docs/design/story-maps.md). Pure. It is data from a pack or a file, so all of it is checked here; a bad one is refused with a word why, and nothing in it is ever run as code.
   {id, label, place, time?, rows, entries, folk: [{id, x, y, name, look, says}], things: [the same], beats: [{id, main?, when, do: [step]}]} */
import { sampleExport } from './samples.js';
import { PLACES, TIMES, tableOf } from './scenetables.js';
import { KITS } from './tiles.js';
import { FLOORS } from './floors.js';
import { FEATS_MAX } from './features.js';
import { WRITTEN } from '../table/writing.js';
import { FEELS } from './cast.js';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', ID = /^[a-z0-9-]{1,16}$/, id = v => typeof v === 'string' && ID.test(v) ? v : '';
const list = v => Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
export const LEANS = ['lawful', 'chaotic', 'good', 'evil'], MOST = { rows: 60, cols: 60, beats: 40, steps: 20, opts: 4, foes: 8 };
class Bad extends Error {}
const need = (v, why) => { if (!v) throw new Bad(why); return v; };

function step(s, c) {   // c: {at(x, y), who: ids of people and things, choices, beat}
  need(isObj(s), `${c.beat}: a step is not an object`); const words = n => need(str(s.t, n), `${c.beat}: a step without words`), spot = o => need(c.at(o.x, o.y), `${c.beat}: a step off the map`) && { x: o.x, y: o.y };
  if (s.say !== undefined) return { say: need(c.who.has(s.say) && s.say, `${c.beat}: nobody is called ${str(s.say, 20)}`), ...(str(s.by, 40) ? { by: str(s.by, 40) } : {}), t: words(200) };
  if (s.show !== undefined) return { show: need(WRITTEN.includes(s.show) && s.show, `${c.beat}: shown on what?`), ...(c.who.has(s.at) ? { at: s.at } : spot(s)), by: str(s.by, 40), t: words(200) };
  if (s.log !== undefined) return { log: need(str(s.log, 200), `${c.beat}: a line without words`) };
  if (s.fact !== undefined) return { fact: need(id(s.fact), `${c.beat}: a fact without an id`), from: str(s.from, 40), t: words(160) };
  if (s.gift !== undefined) return { gift: need(str(s.gift, 60), `${c.beat}: a gift of nothing`) };
  if (s.come !== undefined) { const p = person(s.come, c, true); c.who.add(p.id); return { come: p }; }
  if (s.leave !== undefined) return { leave: need(c.who.has(s.leave) && s.leave, `${c.beat}: nobody is called ${str(s.leave, 20)}`) };
  if (s.fight !== undefined) { const l = list(s.fight).slice(0, MOST.foes).map(f => ({ kind: need(isObj(f) && str(f.kind, 40), `${c.beat}: a fight with nobody`), name: str(f.name, 30) || str(f.kind, 40), ...spot(f), ...(f.heroes > 1 ? { heroes: Math.min(8, f.heroes | 0) } : {}), ...(f.level > 1 ? { level: Math.min(20, f.level | 0) } : {}) })); need(l.some(f => !f.heroes && !f.level), `${c.beat}: a fight that may have nobody in it`); for (const f of l) { need((c.kinds.get(f.name) || f.kind) === f.kind, `${c.beat}: ${f.name} is two kinds of creature`); c.kinds.set(f.name, f.kind); } return { fight: need(l.length && l, `${c.beat}: a fight with nobody`) }; }
  if (s.mark !== undefined) return { mark: need(id(s.mark), `${c.beat}: a mark without an id`) };   // MD-278: remembered on the DM's device alone
  if (s.pay !== undefined) return { pay: need(s.pay === 'all' ? 'all' : Number.isInteger(s.pay) && s.pay > 0 && s.pay <= 1e6 && s.pay, `${c.beat}: pays nothing`), ...(str(s.to, 40) ? { to: str(s.to, 40) } : {}) };   // in copper, from each
  if (s.end !== undefined) return { end: need(id(s.end), `${c.beat}: an end without an id`), title: need(str(s.title, 60), `${c.beat}: an end without a title`), t: words(200) };
  if (s.feel !== undefined) return { feel: need(FEELS.includes(s.feel) && s.feel, `${c.beat}: a feeling nobody knows`), who: need(id(s.who), `${c.beat}: whose feeling?`) };   // MD-252: one of the cast will remember this
  if (s.choice !== undefined) {
    const opts = list(s.opts).slice(0, MOST.opts).map(o => ({ id: need(isObj(o) && id(o.id), `${c.beat}: an answer without an id`), label: need(str(o.label, 30), `${c.beat}: an answer without words`), ...(LEANS.includes(o.for) ? { for: o.for } : {}), ...(list(o.knows).length ? { knows: list(o.knows).map(x => need(id(x), `${c.beat}: an answer waits for nothing`)) } : {}) })); need(opts.some(o => !o.knows), `${c.beat}: a choice nobody may be able to make`);
    need(opts.length > 1 && new Set(opts.map(o => o.id)).size === opts.length, `${c.beat}: a choice needs two answers`); const k = need(id(s.choice), `${c.beat}: a choice without an id`); need(!c.choices.has(k), `${c.beat}: ${k} is asked twice`); c.choices.set(k, new Set(opts.map(o => o.id))); return { choice: k, q: need(str(s.q, 140), `${c.beat}: a choice without a question`), opts };
  }
  throw new Bad(`${c.beat}: an unknown step (${Object.keys(s)[0] || 'empty'})`);
}
function person(f, c, who) { need(isObj(f) && id(f.id) && str(f.name, 40), 'somebody or something without a name'); need(c.at(f.x, f.y), `${f.id} is off the map or in a wall`); return { id: f.id, x: f.x, y: f.y, name: str(f.name, 40), look: str(f.look, 140), says: str(f.says, 160), ...(who ? { who: true, ...(id(f.cast) ? { cast: f.cast } : {}) } : {}) }; }
/** {map} when it is sound, else {why}. */
export function cleanStoryMap(j) {
  try {
    need(isObj(j) && id(j.id) && str(j.label, 40), 'a map without a name'); const place = need(PLACES.find(p => p.id === j.place), 'a place the game does not know').id, rows = list(j.rows);
    need(rows.length >= 6 && rows.length <= MOST.rows && rows.every(r => typeof r === 'string' && r.length === rows[0].length && /^[.#,~ht+/LS]+$/.test(r)) && rows[0].length >= 6 && rows[0].length <= MOST.cols, 'the rows of the map do not fit together');
    const at = (x, y) => Number.isInteger(x) && Number.isInteger(y) && !!rows[y] && !!rows[y][x] && !'#~'.includes(rows[y][x]), entries = list(j.entries).slice(0, 8).map(e => ({ x: need(isObj(e) && at(e.x, e.y), 'a way in that is a wall') && e.x, y: e.y, name: str(e.name, 40) || 'A way out' })); need(entries.length, 'no way in');
    const c = { at, who: new Set(), choices: new Map(), kinds: new Map(), beat: '' }, folk = list(j.folk).map(f => person(f, c, true)), things = list(j.things).map(f => person(f, c, false)), all = [...folk, ...things];
    need(all.length <= FEATS_MAX - 2 && new Set(all.map(f => f.id)).size === all.length && new Set(all.map(f => `${f.x},${f.y}`)).size === all.length, 'too many people and things, or two in one spot'); for (const f of all) c.who.add(f.id);
    const beats = []; for (const b of list(j.beats).slice(0, MOST.beats)) {
      c.beat = need(isObj(b) && id(b.id), 'a beat without an id'); need(!beats.some(x => x.id === c.beat), `two beats called ${c.beat}`); const w = isObj(b.when) ? b.when : {}, when = {};
      if (w.enter === true) when.enter = true; if (w.calm === true) when.calm = true;
      if (w.told !== undefined) when.told = list(w.told).map(x => need(all.some(f => f.id === x) && x, `${c.beat}: waits for nobody we know`));
      if (w.at !== undefined) when.at = { x: need(isObj(w.at) && at(w.at.x, w.at.y), `${c.beat}: waits at a wall`) && w.at.x, y: w.at.y, r: Math.max(1, Math.min(12, w.at.r | 0)) };
      if (w.after !== undefined) when.after = list(w.after).map(x => need(list(j.beats).some(y => isObj(y) && y.id === x) && x !== c.beat && x, `${c.beat}: comes after nothing`));
      if (w.chose !== undefined) when.chose = need(Array.isArray(w.chose) && (c.choices.get(w.chose[0]) || new Set()).has(w.chose[1]), `${c.beat}: waits for an answer nobody can give`) && [w.chose[0], w.chose[1]];
      for (const k of ['knows', 'lacks']) if (w[k] !== undefined) when[k] = list(w[k]).map(x => need(id(x), `${c.beat}: ${k} nothing`));
      need(Object.keys(when).length, `${c.beat}: never comes`); beats.push({ id: c.beat, ...(b.main === true ? { main: true } : {}), when, do: list(b.do).slice(0, MOST.steps).map(s => step(s, c)) });
    }
    return { map: { id: j.id, label: str(j.label, 40), place, time: TIMES.some(x => x.id === j.time) ? j.time : 'noon', ...(typeof j.kit === 'string' && Object.hasOwn(KITS, j.kit) ? { kit: j.kit } : {}), ...(typeof j.floor === 'string' && Object.hasOwn(FLOORS, j.floor) ? { floor: j.floor } : {}), rows, entries, folk, things, beats } };
  } catch (e) { if (e instanceof Bad) return { why: e.message }; throw e; }
}
/** Its map as the DM's device keeps one. */
export const storyRecord = m => { const r = sampleExport({ name: m.label, rows: m.rows, entries: m.entries, where: 'outdoor' }); return { ...r, name: m.label }; };
/** Somebody or something of it, for the DM's record of the map: what they say is hidden until somebody asks. */
export const featOf = f => ({ id: f.id, x: f.x, y: f.y, ...(f.who ? { who: true } : {}), name: f.name, text: f.look, dc: 5, ...(f.says ? { hides: { text: f.says } } : {}) });
export const featsOfMap = m => [...m.folk, ...m.things].map(featOf);
/** The scene tables' numbers for it: its kind of place, its hour, clear weather, and nobody who wants a fight. */
export const rollsFor = (m, rolls) => ({ ...rolls, place: tableOf('place').list.findIndex(p => p.id === m.place) + 1, trouble: tableOf('trouble').list.findIndex(x => x.id === 'welcome') + 1, time: Math.max(1, tableOf('time').list.findIndex(x => x.id === m.time) + 1), weather: 1 });

/** Does this beat come now? `s` = {done: [ids], picks: {choice: answer}, facts: Set of what the party knows, told: Set, party: [{x, y}], calm}. */
export function holds(b, s) {
  const w = b.when; return (!w.told || w.told.every(x => s.told.has(x))) && (!w.at || s.party.some(p => Math.max(Math.abs(p.x - w.at.x), Math.abs(p.y - w.at.y)) <= w.at.r)) && canCome(b, s) && (!w.calm || s.calm);
}
const knows = (s, x) => !!s.facts && s.facts.has(x);
/** The answers open to a party that knows `facts` (a Set). One that is not is never shown, nor sent (MD-278). */
export const openTo = (opts, facts) => opts.filter(o => !o.knows || o.knows.every(x => facts.has(x)));
/** Who stands in a fight, for so many heroes of that level. */
export const foesFor = (l, heroes, level) => l.filter(f => heroes >= (f.heroes || 0) && level >= (f.level || 0));
/** Everything it waits for that only the story itself can bring. */
export const canCome = (b, s) => (!b.when.after || b.when.after.some(x => s.done.includes(x))) && (!b.when.chose || s.picks[b.when.chose[0]] === b.when.chose[1]) && (!b.when.knows || b.when.knows.every(x => knows(s, x))) && !(b.when.lacks || []).some(x => knows(s, x));
/** The next beat, or null. `slow`: the party has found nothing new for a while: then the first of the main ones comes by itself, so that the story never waits for somebody who will not talk. */
export function nextBeat(m, s, slow = false) { const left = m.beats.filter(b => !s.done.includes(b.id)); return left.find(b => holds(b, s)) || (slow && left.find(b => b.main && canCome(b, s) && (!b.when.calm || s.calm))) || null; }
/** Is there a main beat that can still come? The party does not walk on before. One that hangs on another's answer counts once that has been given. */
export const unfinished = (m, s) => m.beats.some(b => b.main && !s.done.includes(b.id) && canCome(b, s));
