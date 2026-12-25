/* MD-33: the story the party is in (docs/design/stories.md). Two parts:
   public, g.story = {list: [{id, title, of, notes: [{how, from, at, text}], foe?, end?}]}: what has been found, the story of now last; op g/story, from the DM only.
   On the DM's device alone, md.table.story.<room> = {plan, had, since, hunt, key}: every clue to come, the villain and the end (map/stories.js), and `key`, the villain's token once it is laid out. How far the story is = the notes in g.story, so going back in time takes it back too. */
import { houseRule } from './allow.js';
import { featsOn } from './feats.js';
import { tell } from './events.js';
import { makeStory, cleanStory, clueAt } from '../map/stories.js';

export const STORIES_MAX = 6, NOTES_MAX = 8;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const storyOn = g => houseRule(g, 'story') === 'on' && featsOn(g);
/** The story of now, as everybody knows it; null before its first clue, and when it is over. */
export const storyNow = g => { const s = ((g.story || {}).list || []).at(-1); return s && !s.end ? s : null; };
/** g/story {id, title, of, n, note: {how, from, at, text}}: clue number n was found; {id, foe}: the villain was seen; {id, end, drop?}: it is over; {clear: true}: a new game. */
export function reduceStory(g, op, { dm }) {
  switch (op.k) { case 'g/story': break; default: return undefined; }
  const d = isObj(op.d) ? op.d : {}; if (op.a !== dm) return g;
  if (d.clear === true) return g.story ? { ...g, story: null } : g;
  if (typeof d.id !== 'string' || !/^\w{1,12}$/.test(d.id)) return g;
  const list = (g.story || {}).list || [], s = list.find(x => x.id === d.id), put = o => ({ ...g, story: { list: s ? list.map(x => x === s ? o : x) : [...list, o].slice(-STORIES_MAX) } });
  if (isObj(d.note)) {
    const text = str(d.note.text, 160), title = str(d.title, 60), of = Math.max(1, Math.min(NOTES_MAX, d.of | 0)), notes = s ? s.notes : []; if (!text || !title || (s && s.end) || d.n !== notes.length || notes.length >= (s ? s.of : of)) return g;
    const note = { how: ['who', 'dm'].includes(d.note.how) ? d.note.how : 'note', from: str(d.note.from, 40), at: str(d.note.at, 40), text }, o = s ? { ...s, notes: [...notes, note] } : { id: d.id, title, of, notes: [note] };
    return tell(put(o), null, { k: 'story', w: `${o.title}: part ${o.notes.length} of ${o.of} is in the journal${note.how === 'dm' ? `. “${text.replace(/^“|”$/g, '')}”` : ''}` });
  }
  if (!s || s.end) return g;
  if (str(d.foe, 40)) return tell(put({ ...s, foe: str(d.foe, 40) }), null, { k: 'story', w: `So this is ${str(d.foe, 40)}` + (typeof d.key === 'string' && d.key[0] === 'm' ? `: ${d.key.slice(2, 42)}` : '') });
  if (str(d.end, 160)) return tell(put({ ...s, end: str(d.end, 160), ...(d.drop === true ? { drop: true } : {}) }), null, d.drop === true ? false : { k: 'story', w: `${s.title}, the end. ${str(d.end, 160)}` });
  return g;
}

/* ---- the DM's device ---- */
const KEY = t => 'md.table.story.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };
export const clearStory = t => { try { localStorage.removeItem(KEY(t)); } catch {} };
export const exportStory = t => load(t);
export function importStory(t, r) { const plan = isObj(r) && cleanStory(r.plan); if (plan) keep(t, { plan, had: (Array.isArray(r.had) ? r.had : []).filter(x => typeof x === 'string').slice(-20), since: r.since | 0, hunt: r.hunt | 0, ...(typeof r.key === 'string' && r.key[0] === 'm' ? { key: r.key.slice(0, 60) } : {}) }); }
const seenOf = (g, plan) => plan ? ((g.story || {}).list || []).find(s => s.id === plan.id) || null : null;
const over = (g, plan) => !!(seenOf(g, plan) || {}).end;
/** {plan, n: clues found, clue: the next one | null, due: all are found and the villain is next} for the DM, or null when this device has no story going. */
export function storyPlan(t, g) { const { plan } = load(t); if (!plan || over(g, plan)) return null; const n = (seenOf(g, plan) || { notes: [] }).notes.length; return { plan, n, clue: plan.clues[n] || null, due: n >= plan.clues.length }; }
/** Begin another one: the one going is left as it is, unfinished. */
export function newStory(t, g, pd, rng = Math.random) {
  const r = load(t), was = seenOf(g, r.plan), had = [...(r.had || []), ...(r.plan ? [r.plan.tpl] : [])].slice(-20); if (was && !was.end) t.submit('g/story', { id: was.id, end: 'Nobody ever learned how it ended.', drop: true });
  const plan = makeStory(rng, { had, newName: () => pd && pd.newName ? pd.newName(rng, Object.values(g.cards || {}).map(c => c.card.name)).split(' ')[0] : 'A stranger' }); keep(t, { plan, had, since: 0, hunt: 0 }); return plan;
}
/** The places where the villain can be, when it is next; [] = no matter. */
export const lairNow = (t, g) => { const p = storyOn(g) && storyPlan(t, g); return p && p.due ? p.plan.lair : []; };
export const HUNT = 2;   // scenes without a fitting place before the villain comes to the party
/** What the story puts into a new scene at `place`: {feat: a clue for the DM's record | null, villain: true when it leads the enemies here}. `fight`: there are enemies here (not a stop). */
export function storyScene(t, g, { map, place, taken = [], fight = true, pd = null, rng = Math.random }) {
  const none = { feat: null, villain: false }; { const r = load(t); if (r.key) { delete r.key; keep(t, r); } }
  if (!storyOn(g)) return none; let p = storyPlan(t, g); if (!p) { newStory(t, g, pd, rng); p = storyPlan(t, g); }
  const r = load(t);
  if (p.due) { if (!fight) return none; const now = p.plan.lair.includes(place) || (r.hunt | 0) >= HUNT; if (!now) keep(t, { ...r, hunt: (r.hunt | 0) + 1 }); return { feat: null, villain: now }; }
  const wait = !(r.since | 0) && p.n > 0 && rng() < .5; keep(t, { ...r, since: (r.since | 0) + 1 }); if (wait) return none;
  return { feat: clueAt({ map, clue: p.clue, rng, taken }), villain: false };
}
/** It is laid out, still unseen: `key` is its token. */
export const villainLaid = (t, key) => keep(t, { ...load(t), key });
const at = g => str(((g.map || {}).label || '').split(',')[0], 40);
/** The DM tells the next clue without anybody finding it. */
export function tellClue(t, g) { const p = storyPlan(t, g); if (!p || !p.clue) return false; const ok = t.submit('g/story', { id: p.plan.id, title: p.plan.title, of: p.plan.clues.length, n: p.n, note: { how: 'dm', from: p.clue.name, at: at(g), text: p.clue.text } }); if (ok) keep(t, { ...load(t), since: 0 }); return !!ok; }
const sent = new Set();
/** The DM's device, after every change: a clue that was found goes into the journal; the villain is named when the party sees it; the story ends with its fall. */
export function tickStory(t, g) {
  const r = load(t), p = storyPlan(t, g); if (!p) return; const s = seenOf(g, p.plan), once = (tag, d) => { const k = [KEY(t), p.plan.id, tag, g.restored ? g.restored.at : '', (g.undone && g.undone.id) || ''].join('|'); if (sent.has(k) || !t.submit('g/story', { id: p.plan.id, ...d })) return false; sent.add(k); return true; };
  const f = p.clue && (g.feats || []).find(x => x.told === p.clue.text && x.name === p.clue.name);
  if (f && once('note' + p.n, { title: p.plan.title, of: p.plan.clues.length, n: p.n, note: { how: p.clue.how, from: f.name, at: at(g), text: p.clue.text } })) { keep(t, { ...load(t), since: 0 }); return; }
  if (!r.key || !s) return; const e = g.enc, n = g.combats | 0;
  if (!s.foe && (g.pos || {})[r.key]) once('foe', { foe: p.plan.foe, key: r.key });
  else if (s.foe && (g.bodies || []).some(b => b.key === r.key) && !(e && e.phase === 'combat' && !((e.down || {})[r.key]))) once('end' + n, { end: p.plan.end });
}
