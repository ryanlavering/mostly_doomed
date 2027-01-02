/* MD-33: the story the party is in (docs/design/stories.md). Two parts:
   public, g.story = {list: [{id, title, of, notes: [{how, from, at, text}], foe?, end?}]}: what has been found, the story of now last; op g/story, from the DM only.
   On the DM's device alone, md.table.story.<room> = {plan, had, since, hunt, key, on, thanked}: every clue to come, the villain and the end (map/stories.js), `owe` = {story id: what is said in thanks for it, '' = nothing}, and `key`, the villain's token once it is laid out; `on` = the token that carries the next clue, found when its body is searched; `thanked` = the stories somebody has said thanks for. How far the story is = the notes in g.story, so going back in time takes it back too. */
import { coinK, houseRule, bodyRule } from './allow.js';
import { featsOn } from './feats.js';
import { tell } from './events.js';
import { anyPrize } from '../map/treasure.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { makeStory, cleanStory, clueAt, thanksFor } from '../map/stories.js';
import { loadStories } from '../map/ownstories.js';

export const STORIES_MAX = 6, NOTES_MAX = 8;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const storyOn = g => houseRule(g, 'story') === 'on' && featsOn(g);
/** The story of now, as everybody knows it; null before its first clue, and when it is over. */
export const storyNow = g => { const s = ((g.story || {}).list || []).at(-1); return s && !s.end ? s : null; };
/** What a story is called until it has ended (MD-180): its title gives the plot away, so it is sent with the end and not before. A game from before that has it in its record already: ask here for what to show. */
export const HUSHED = 'A story';
/** What is open about the story they are in, in a line for everybody; '' when nothing is. */
export const openLine = g => { const s = ((g.story || {}).list || []).at(-1); return !s || s.end ? '' : s.foe ? `${s.foe[0].toUpperCase()}${s.foe.slice(1)} has shown up. This is not over.` : s.notes.length < s.of ? `Part ${s.notes.length} of ${s.of} of a story. There is more to find.` : 'That is all there is to find. Somebody is waiting for you.'; };
export const titleOf = s => s.end && !s.drop && s.title ? s.title : HUSHED;
/** g/story {id, title, of, n, note: {how, from, at, text}}: clue number n was found; {id, foe}: the villain was seen; {id, end, title?, drop?}: it is over; {clear: true}: a new game. */
export function reduceStory(g, op, { dm }) {
  switch (op.k) { case 'g/story': break; default: return undefined; }
  const d = isObj(op.d) ? op.d : {}; if (op.a !== dm) return g;
  if (d.clear === true) return g.story ? { ...g, story: null } : g;
  if (typeof d.id !== 'string' || !/^\w{1,12}$/.test(d.id)) return g;
  const list = (g.story || {}).list || [], s = list.find(x => x.id === d.id), put = o => ({ ...g, story: { list: s ? list.map(x => x === s ? o : x) : [...list, o].slice(-STORIES_MAX) } });
  if (isObj(d.note)) {
    const text = str(d.note.text, 160), title = str(d.title, 60), of = Math.max(1, Math.min(NOTES_MAX, d.of | 0)), notes = s ? s.notes : []; if (!text || !title || (s && s.end) || d.n !== notes.length || notes.length >= (s ? s.of : of)) return g;
    const note = { how: ['who', 'dm', 'body'].includes(d.note.how) ? d.note.how : 'note', from: str(d.note.from, 40), at: str(d.note.at, 40), text }, o = s ? { ...s, notes: [...notes, note] } : { id: d.id, title, of, notes: [note] };
    return tell(put(o), null, { k: 'story', w: `Part ${o.notes.length} of ${o.of} of a story is found${note.how === 'dm' ? `. “${text.replace(/^“|”$/g, '')}”` : note.how === 'body' ? `. ${note.from[0].toUpperCase()}${note.from.slice(1)}: ${text}` : ''}` });
  }
  if (!s || s.end) return g;
  if (str(d.foe, 40)) return tell(put({ ...s, foe: str(d.foe, 40) }), null, { k: 'story', w: `So this is ${str(d.foe, 40)}` + (typeof d.key === 'string' && d.key[0] === 'm' ? `: ${d.key.slice(2, 42)}` : '') });
  const title = str(d.title, 60) || s.title;
  if (str(d.end, 160)) return tell(put({ ...s, title, end: str(d.end, 160), ...(d.drop === true ? { drop: true } : {}) }), null, d.drop === true ? false : { k: 'story', w: `${title}, the end. ${str(d.end, 160)}` });
  return g;
}

/* ---- the DM's device ---- */
const KEY = t => 'md.table.story.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearStory = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportStory = t => load(t);
const owed = v => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k, x]) => /^\w{1,12}$/.test(k) && typeof x === 'string').slice(-20).map(([k, x]) => [k, str(x, 160)]));
export function importStory(t, r) { const plan = isObj(r) && cleanStory(r.plan); if (plan) keep(t, { plan, had: (Array.isArray(r.had) ? r.had : []).filter(x => typeof x === 'string').slice(-20), since: r.since | 0, hunt: r.hunt | 0, ...(typeof r.key === 'string' && r.key[0] === 'm' ? { key: r.key.slice(0, 60) } : {}), ...(typeof r.on === 'string' && r.on[0] === 'm' ? { on: r.on.slice(0, 60) } : {}), thanked: (Array.isArray(r.thanked) ? r.thanked : []).filter(x => typeof x === 'string').slice(-20), owe: owed(r.owe) }); }
const seenOf = (g, plan) => plan ? ((g.story || {}).list || []).find(s => s.id === plan.id) || null : null;
const over = (g, plan) => !!(seenOf(g, plan) || {}).end;
/** {plan, n: clues found, clue: the next one | null, due: all are found and the villain is next} for the DM, or null when this device has no story going. */
export function storyPlan(t, g) { const { plan } = load(t); if (!plan || over(g, plan)) return null; const n = (seenOf(g, plan) || { notes: [] }).notes.length; return { plan, n, clue: plan.clues[n] || null, due: n >= plan.clues.length }; }
/** Begin another one: the one going is left as it is, unfinished. `pick`: the template wanted; '' draws one. A story is a copy of its template. */
export function newStory(t, g, pd, rng = Math.random, pick = '') {
  const r = load(t), was = seenOf(g, r.plan), had = [...(r.had || []), ...(r.plan ? [r.plan.tpl] : [])].slice(-20); if (was && !was.end) t.submit('g/story', { id: was.id, end: 'Nobody ever learned how it ended.', drop: true });
  const plan = makeStory(rng, { had, own: loadStories(localStorage), pick, newName: () => pd && pd.newName ? pd.newName(rng, Object.values(g.cards || {}).map(c => c.card.name)).split(' ')[0] : 'A stranger' }); keep(t, { plan, had, since: 0, hunt: 0, thanked: r.thanked || [], owe: owed({ ...r.owe, [plan.id]: plan.thanks }) }); return plan;
}
/** The places where the villain can be, when it is next; [] = no matter. */
export const lairNow = (t, g) => { const p = storyOn(g) && storyPlan(t, g); return p && p.due && !load(t).met ? p.plan.lair : []; };
export const HUNT = 2;   // scenes without a fitting place before the villain comes to the party
/** What the story puts into a new scene at `place`: {feat: a clue for the DM's record | null, villain: true when it leads the enemies here}. `fight`: there are enemies here (not a stop). */
export function storyScene(t, g, { map, place, taken = [], fight = true, pd = null, rng = Math.random }) {
  const none = { feat: null, villain: false, carried: false }; { const r = load(t); if (r.key || r.on) { delete r.key; delete r.on; keep(t, r); } }
  if (!storyOn(g)) return none; let p = storyPlan(t, g); if (!p) { newStory(t, g, pd, rng); p = storyPlan(t, g); }
  const r = load(t);
  if (p.due) {   // `met`: it was in the last fight and lived: one scene without it, then it is looked for again (MD-71)
    if (!fight) return none; if (r.met) { keep(t, { ...r, met: false, hunt: 0 }); return none; }
    const now = p.plan.lair.includes(place) || (r.hunt | 0) >= HUNT; keep(t, now ? { ...r, met: true } : { ...r, hunt: (r.hunt | 0) + 1 }); return { ...none, villain: now };
  }
  const wait = !(r.since | 0) && p.n > 0 && rng() < .5; keep(t, { ...r, since: (r.since | 0) + 1 }); if (wait) return none;
  if (fight && p.n > 0 && p.clue.how === 'note' && bodyRule(g) !== 'off' && rng() < 1 / 3) return { ...none, carried: true };   // one of the enemies has it on them
  return { ...none, feat: clueAt({ map, clue: p.clue, rng, taken }) };
}
/** It is laid out, still unseen: `key` is its token. */
export const villainLaid = (t, key) => keep(t, { ...load(t), key });
export const clueCarried = (t, key) => keep(t, { ...load(t), on: key });
/** At a stop: somebody the party talked to in a story that ended well is here, says thanks and hands something over, once for each story. A feature `f9` for the DM's record, or null. */
export function thanksAt(t, g, { map, taken = [], levels = [1], rng = Math.random }) {
  if (!storyOn(g)) return null; const r = load(t), done = r.thanked || [], words = x => Object.hasOwn(r.owe || {}, x.id) ? r.owe[x.id] : thanksFor(x.title), s = ((g.story || {}).list || []).find(x => x.end && !x.drop && !done.includes(x.id) && words(x) && x.notes.some(n => n.how === 'who')); if (!s) return null;
  const f = clueAt({ map, rng, taken, loot: anyPrize({ levels, coin: rulesetOfTable(g).reward.COIN * coinK(g), less: true }, rng), clue: { how: 'who', name: s.notes.find(n => n.how === 'who').from, look: 'Waves with both hands. You have met before.', text: words(s) } }); if (!f) return null;
  keep(t, { ...r, thanked: [...done, s.id].slice(-20) }); return { ...f, id: 'f9' };
}
const at = g => str(((g.map || {}).label || '').split(',')[0], 40);
/** The DM tells the next clue without anybody finding it. */
export function tellClue(t, g) { const p = storyPlan(t, g); if (!p || !p.clue) return false; const ok = t.submit('g/story', { id: p.plan.id, title: HUSHED, of: p.plan.clues.length, n: p.n, note: { how: 'dm', from: p.clue.name, at: at(g), text: p.clue.text } }); if (ok) keep(t, { ...load(t), since: 0 }); return !!ok; }
const sent = new Set();
/** The DM's device, after every change: a clue that was found goes into the journal; the villain is named when the party sees it; the story ends with its fall. */
export function tickStory(t, g) {
  const r = load(t), p = storyPlan(t, g); if (!p) return; const s = seenOf(g, p.plan), once = (tag, d) => { const k = [KEY(t), p.plan.id, tag, g.restored ? g.restored.at : '', (g.undone && g.undone.id) || ''].join('|'); if (sent.has(k) || !t.submit('g/story', { id: p.plan.id, ...d })) return false; sent.add(k); return true; };
  const f = p.clue && (g.feats || []).find(x => x.told === p.clue.text && x.name === p.clue.name);
  if (f && once('note' + p.n, { title: HUSHED, of: p.plan.clues.length, n: p.n, note: { how: p.clue.how, from: f.name, at: at(g), text: p.clue.text } })) { keep(t, { ...load(t), since: 0 }); return; }
  if (r.on && p.clue && (g.bodies || []).some(b => b.key === r.on && b.done) && once('note' + p.n, { title: HUSHED, of: p.plan.clues.length, n: p.n, note: { how: 'body', from: `on ${r.on.slice(2)}, ${p.clue.name}`, at: at(g), text: p.clue.text } })) { const { on: _o, ...rest } = load(t); keep(t, { ...rest, since: 0 }); return; }
  if (!r.key || !s) return; const e = g.enc, n = g.combats | 0;
  if (!s.foe && (g.pos || {})[r.key]) once('foe', { foe: p.plan.foe, key: r.key });
  else if (s.foe && (g.bodies || []).some(b => b.key === r.key) && !(e && e.phase === 'combat' && !((e.down || {})[r.key]))) once('end' + n, { end: p.plan.end, title: p.plan.title });
}
