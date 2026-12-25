// MD-63: stories of your own: the checks of the form, how they are kept and how they travel in a file. Pure (a storage is handed in).
// Each is a template like those in stories.js, plus `only`: not drawn by itself. All of it is checked on reading, so a bad one never reaches the draw.
import { STORIES } from './stories.js';
import { PLACES } from './scenetables.js';
import { freeName } from './freename.js';

export const KEY = 'mostlydoomed.stories', DRAFT_KEY = 'md.storyform', MOST_STORIES = 60, FILE_MOST = 300000, FORMAT = 'mostly-doomed-stories';
/** The lengths cleanStory lets through. `trade`: a person's clue is called "name, trade", 40 together, and a made-up name takes up to 20 of them. */
export const LIMITS = { title: 60, foe: 40, name: 40, trade: 20, look: 140, text: 160, end: 160, thanks: 160 };
export const CLUES = [3, 4], WAYS = 8;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const places = v => PLACES.map(p => p.id).filter(id => Array.isArray(v) && v.includes(id));
const newId = rng => 'u' + Math.floor(rng() * 36 ** 8).toString(36).padStart(8, '0');

/** A template that was stored or came in a file; null when it is none. */
export function cleanTemplate(j) {
  if (!isObj(j) || typeof j.id !== 'string' || !/^u\w{1,11}$/.test(j.id) || !Array.isArray(j.clues) || j.clues.length < CLUES[0] || j.clues.length > CLUES[1]) return null;
  const way = v => { if (!Array.isArray(v)) return null; const who = v[0] === 'who'; if (!who && v[0] !== 'note') return null;
    const name = str(v[1], who ? LIMITS.trade : LIMITS.name), text = str(who ? v[2] : v[3], LIMITS.text), look = str(who ? v[3] : v[2], LIMITS.look);
    return !name || !text ? null : who ? ['who', name, text, ...(look ? [look] : [])] : ['note', name, look, text]; };
  const clues = j.clues.map(l => Array.isArray(l) ? l.slice(0, WAYS).map(way).filter(Boolean) : []);
  const title = str(j.title, LIMITS.title), foe = str(j.foe, LIMITS.foe), end = str(j.end, LIMITS.end);
  return title && foe && end && clues.every(l => l.length) ? { id: j.id, title, foe, lair: places(j.lair), clues, end, thanks: str(j.thanks, LIMITS.thanks), ...(j.only === true ? { only: true } : {}) } : null;
}
const cleanList = l => { const seen = new Set(); return (Array.isArray(l) ? l : []).map(cleanTemplate).filter(s => s && !seen.has(s.id) && seen.add(s.id)).slice(0, MOST_STORIES); };
export const loadStories = storage => { try { return cleanList(JSON.parse(storage.getItem(KEY) || '[]')); } catch { return []; } };
/** Keep this list. {ok} or {error}. */
export function storeStories(storage, list) {
  if (list.length > MOST_STORIES) return { error: `There is room for ${MOST_STORIES} stories.` };
  try { if (list.length) storage.setItem(KEY, JSON.stringify(list)); else storage.removeItem(KEY); return { ok: true }; } catch { return { error: 'This device has no room for it.' }; }
}

/* ---- the form ---- */
export const blankWay = () => ({ how: 'note', name: '', look: '', text: '' });
export const blankForm = () => ({ title: '', foe: '', lair: [], clues: [[blankWay()], [blankWay()], [blankWay()]], end: '', thanks: '', only: false });
export const formOf = s => ({ title: s.title, foe: s.foe, lair: [...s.lair], end: s.end, thanks: s.thanks || '', only: !!s.only,
  clues: s.clues.map(l => l.map(v => v[0] === 'who' ? { how: 'who', name: v[1], text: v[2], look: v[3] || '' } : { how: 'note', name: v[1], look: v[2], text: v[3] })) });
export const isForm = f => isObj(f) && Array.isArray(f.lair) && Array.isArray(f.clues) && f.clues.length > 0 && f.clues.every(l => Array.isArray(l) && l.length && l.every(isObj));
/** A copy of one of ours to begin with: the first way of telling each clue only, so nothing unchanged turns up beside what was rewritten. */
export const copyForm = (s, taken) => ({ ...formOf({ ...s, clues: s.clues.map(l => l.slice(0, 1)) }), title: freeName(s.title, taken, LIMITS.title - 10) });
/** {story} when the form is whole, {errors: {field: words}} always. `taken`: the titles others have. */
export function recordOf(f, { taken = [], id = '', rng = Math.random } = {}) {
  const errors = {}, need = (key, value, words) => { if (!str(value, 999)) errors[key] = words; };
  need('title', f.title, 'Give it a title.'); need('foe', f.foe, 'Name the villain.'); need('end', f.end, 'Say how it ends.');
  if (!errors.title && taken.some(x => x.toLowerCase() === str(f.title, LIMITS.title).toLowerCase())) errors.title = 'There is a story of that name already.';
  if (f.clues.length < CLUES[0] || f.clues.length > CLUES[1]) errors.clues = `A story has ${CLUES[0]} or ${CLUES[1]} clues.`;
  f.clues.forEach((l, i) => l.forEach((w, j) => { const k = x => `c.${i}.${j}.${x}`, who = w.how === 'who';
    need(k('name'), w.name, who ? 'Say who it is.' : 'Say what lies there.'); if (!who) need(k('look'), w.look, 'Say what anybody sees.'); need(k('text'), w.text, who ? 'Say what they tell.' : 'Say what it says.'); }));
  const story = Object.keys(errors).length ? null : cleanTemplate({ id: id || newId(rng), title: f.title, foe: f.foe, lair: f.lair, end: f.end, thanks: f.thanks, only: f.only === true,
    clues: f.clues.map(l => l.map(w => w.how === 'who' ? ['who', w.name, w.text, w.look] : ['note', w.name, w.look, w.text])) });
  return story ? { story, errors } : { errors };
}

/* ---- files ---- */
export const fileOf = list => ({ format: FORMAT, version: 1, stories: list });
/** The text of a file added to one's own. One already here is never written over: the same is left out, a different one of the same id or title comes in as a copy.
    Returns {added: [titles], bad: how many could not be read} or {error}. */
export function mergeStories(storage, text, rng = Math.random) {
  let o = null; try { o = JSON.parse(text); } catch {}
  if (!isObj(o) || o.format !== FORMAT || !Array.isArray(o.stories)) return { error: 'That is not a file of stories.' };
  if (o.version !== 1) return { error: 'That file is from a newer version of the game.' };
  const list = loadStories(storage), added = [], same = s => JSON.stringify({ ...s, id: '', title: '' }); let bad = 0;
  for (const raw of o.stories.slice(0, MOST_STORIES)) {
    const s = cleanTemplate(raw); if (!s) { bad++; continue; }
    if (list.some(x => x.title === s.title && same(x) === same(s))) continue;
    const titles = [...STORIES, ...list].map(x => x.title);
    if (list.some(x => x.id === s.id)) s.id = newId(rng);
    if (titles.some(x => x.toLowerCase() === s.title.toLowerCase())) s.title = freeName(s.title, titles, LIMITS.title - 10);
    list.push(s); added.push(s.title);
  }
  if (!added.length) return bad && bad === Math.min(o.stories.length, MOST_STORIES) ? { error: 'None of the stories in that file could be read.' } : { added, bad };
  const kept = storeStories(storage, list); return kept.error ? kept : { added, bad };
}
