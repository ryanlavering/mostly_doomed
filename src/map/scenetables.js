/* PD-450: the scene tables. One row per characteristic, each with its die; the entry under the number rolled is what the scene is like. Plain data and pure functions (no DOM),
   so a new entry needs no code. `far` = how many squares one can see at most outdoors (12 = the normal sight of the board); both sides see equally far. */
export const FAR = 12;

/** `out` = open to the sky, so time and weather count. `like` = the creature types (or names) that belong here; the rest come only when too few fit. */
import { KITS } from './tiles.js';
import { FLOORS, layOk } from './floors.js';
export const PLACES = [
  {id: 'warehouse', kit: 'store', name: 'Warehouse', the: 'A warehouse', like: ['bandit', 'thug', 'spy', 'guard', 'wererat', 'rat', 'kobold', 'mimic', 'cultist']},
  {id: 'tavern', kit: 'room', name: 'Tavern', the: 'A tavern', like: ['bandit', 'thug', 'spy', 'berserker', 'scout', 'noble', 'cultist', 'mastiff']},
  {id: 'street-market', kit: 'street', name: 'Street market', the: 'A street market', out: true, like: ['bandit', 'thug', 'spy', 'guard', 'cultist', 'mastiff', 'goblin', 'raven']},
  {id: 'sewer', kit: 'drain', name: 'Sewer', the: 'A sewer', dark: true, like: ['rat', 'ooze', 'crocodile', 'wererat', 'kobold', 'centipede', 'ghoul', 'otyugh', 'insects']},
  {id: 'crypt', kit: 'tomb', name: 'Crypt', the: 'A crypt', dark: true, like: ['undead', 'cultist', 'cult fanatic', 'bats', 'animated armor', 'gargoyle']},
  {id: 'cave', kit: 'cave', name: 'Cave', the: 'A cave', dark: true, like: ['bat', 'bear', 'spider', 'goblin', 'grimlock', 'orc', 'darkmantle', 'stirge', 'grick', 'fungus', 'ogre', 'troll']},
  {id: 'mine', kit: 'cave', name: 'Mine', the: 'An old mine', dark: true, like: ['kobold', 'duergar', 'goblin', 'hobgoblin', 'rust monster', 'ooze', 'mephit', 'centipede', 'spider', 'svirfneblin', 'bat']},
  {id: 'forest', kit: 'wood', name: 'Forest', the: 'A forest', out: true, like: ['wolf', 'bear', 'boar', 'spider', 'goblin', 'worg', 'ettercap', 'owl', 'dryad', 'sprite', 'satyr', 'awakened', 'bandit', 'scout', 'druid', 'panther', 'stirge']},
  {id: 'desert', floor: 'earth', name: 'Desert', the: 'A desert', out: true, like: ['hyena', 'gnoll', 'vulture', 'snake', 'dust mephit', 'scorpion', 'lion', 'jackal', 'tribal', 'lizard', 'death dog', 'lamia']},
  {id: 'swamp', floor: 'grass', name: 'Swamp', the: 'A swamp', out: true, like: ['lizardfolk', 'crocodile', 'frog', 'toad', 'snake', 'zombie', 'stirge', 'insects', 'ooze', 'will', 'hag', 'mephit']},
  {id: 'coast', floor: 'earth', name: 'Coast', the: 'A rocky coast', out: true, like: ['crab', 'sahuagin', 'harpy', 'lizardfolk', 'bandit', 'sea hag', 'eagle', 'steam mephit', 'hawk']},
  {id: 'ruined-keep', kit: 'ruin', name: 'Ruined keep', the: 'A ruined keep', out: true, like: ['orc', 'goblin', 'hobgoblin', 'bugbear', 'undead', 'bandit', 'gargoyle', 'animated armor', 'flying sword', 'ogre', 'raven', 'harpy']},
  {id: 'cellar', kit: 'store', name: 'Cellar', the: 'A cellar', dark: true, like: ['rat', 'wererat', 'ooze', 'spider', 'centipede', 'kobold', 'cultist', 'mimic', 'insects', 'bandit']},   // these two are not on the die: a building leads there (world.js), or a pick by hand
  {id: 'upper-floor', kit: 'room', name: 'Upper floor', the: 'An upper floor', like: ['bandit', 'thug', 'spy', 'cultist', 'noble', 'bat', 'rat', 'mimic', 'animated armor', 'flying sword']},
  {id: 'farm', kit: 'farm', name: 'Farm', the: 'A farm', out: true, like: ['wolf', 'goblin', 'bandit', 'thug', 'gnoll', 'worg', 'boar', 'rat', 'zombie', 'orc', 'bugbear', 'scout', 'kobold', 'raven', 'ankheg']},   // MD-277: a road leads there (world.js)
];
export const LAYOUTS = [
  {id: 'one-big-space', name: 'One big space'}, {id: 'two-halves', name: 'Two halves'}, {id: 'ring', name: 'Ring'},
  {id: 'maze-of-rooms', name: 'Maze of rooms'}, {id: 'long-passage', name: 'Long passage'}, {id: 'split-by-water-or-a-chasm', name: 'Split by water'},
];
export const TIMES = [
  {id: 'dawn', name: 'Dawn', words: 'at dawn', far: 10}, {id: 'noon', name: 'Noon', words: 'at noon', far: FAR}, {id: 'afternoon', name: 'Afternoon', words: 'in the afternoon', far: FAR},
  {id: 'evening', name: 'Evening', words: 'in the evening', far: 9}, {id: 'night', name: 'Night', words: 'at night', far: 6}, {id: 'moonless', name: 'Moonless night', words: 'on a moonless night', far: 4},
  {id: 'morning', name: 'Morning', words: 'in the morning', far: FAR},   // not on the die: the clock brings it (clock.js), or a pick by hand
];
export const WEATHERS = [
  {id: 'clear', name: 'Clear', words: 'under a clear sky', far: FAR}, {id: 'clear', name: 'Clear', words: 'under a clear sky', far: FAR}, {id: 'wind', name: 'Wind', words: 'in a hard wind', far: FAR},
  {id: 'rain', name: 'Rain', words: 'in the rain', far: 9}, {id: 'storm', name: 'Storm', words: 'in a storm', far: 7}, {id: 'fog', name: 'Fog', words: 'in fog', far: 5},
  {id: 'thick-fog', name: 'Thick fog', words: 'in thick fog', far: 3}, {id: 'snow', name: 'Snow', words: 'in falling snow', far: 7},
];
const HEAT = {id: 'heat', name: 'Heat', words: 'in blazing heat', far: FAR};   // the eighth weather, where snow would be silly
const HOT = ['desert', 'swamp', 'coast'];
/** What the trouble does with the monsters, the captive and the prize is in scenesetup.js. */
export const TROUBLES = [
  {id: 'ambush', name: 'Ambush', words: 'Something lies in wait close by.'}, {id: 'guards', name: 'Guards', words: 'Something is guarding PRIZE.'},
  {id: 'nest', name: 'Nest', words: 'It is a nest: many small ones.'}, {id: 'captive', name: 'Captive held', words: 'Somebody is being held here.'},
  {id: 'race', name: 'Race for the prize', words: 'Others are after PRIZE too.'}, {id: 'wounded', name: 'Wounded survivor', words: 'A survivor lies near the way in.'},
  {id: 'two-groups', name: 'Two groups', words: 'Two groups are about.'}, {id: 'quiet', name: 'Quiet', words: 'Nothing stirs, at first.'},
  {id: 'welcome', name: 'Welcome', words: 'Nobody here wants a fight.'},   // not on the die: a stop between scenes (MD-32), or a pick by hand
];
export const PRIZES = [   // what each holds goes by the party's level and the danger: treasure.js
  {id: 'coins', name: 'Strongbox', the: 'a strongbox'}, {id: 'potion', name: 'Healing potion', the: 'a small flask'}, {id: 'dagger', name: 'Fine dagger', the: 'a fine dagger'},
  {id: 'scroll', name: 'Spell scroll', the: 'a sealed scroll'}, {id: 'cup', name: 'Jeweled cup', the: 'a jeweled cup'}, {id: 'potions', name: 'Two healing potions', the: 'a padded case'},
];
/** The rows of the card, in order: the die has as many sides as the table has entries (Time has one more, Morning; Trouble one, Welcome; Place two, Cellar and Upper floor). */
export const TABLES = [
  {id: 'place', name: 'Place', list: PLACES}, {id: 'layout', name: 'Layout', list: LAYOUTS}, {id: 'time', name: 'Time', list: TIMES},
  {id: 'weather', name: 'Weather', list: WEATHERS}, {id: 'trouble', name: 'Trouble', list: TROUBLES}, {id: 'prize', name: 'Prize', list: PRIZES},
].map(t => ({...t, die: {time: 6, place: 12, trouble: 8}[t.id] || t.list.length}));
/** How big a new map is (owner, 2026-12-24): a name for a range, in squares; the sides fall somewhere in it, and one map in three stands upright. The smaller ones come up more often: `of` ten rolls.
    Rolled with the rest, but a scene without it is whole too: that is a map of the old size (rolls kept from before). */
export const SIZES = [
  {id: 'tiny', name: 'Tiny', long: [14, 17], short: [12, 14], of: 2}, {id: 'small', name: 'Small', long: [18, 21], short: [14, 16], of: 3}, {id: 'medium', name: 'Medium', long: [22, 27], short: [16, 20], of: 3},
  {id: 'large', name: 'Large', long: [29, 35], short: [21, 26], of: 1}, {id: 'huge', name: 'Huge', long: [37, 46], short: [28, 34], of: 1},
];
const SIZE = {id: 'size', name: 'Size', list: SIZES, die: 10}, OF_TEN = SIZES.flatMap((s, i) => Array(s.of).fill(i + 1));
/** The rows as the card shows them. */
export const ROWS = [...TABLES.slice(0, 2), SIZE, ...TABLES.slice(2)];
export const tableOf = id => ROWS.find(t => t.id === id);
/** The sides of a new map: {w, h}. */
export function sidesOf(size, rng = Math.random) {
  const at = ([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1)), long = at(size.long), short = at(size.short);
  return rng() < 1 / 3 ? {w: short, h: long} : {w: long, h: short};
}

/** The entry for a number; `rolls` = {place: 1..12, ...}. Snow turns into heat where it is hot. */
export function entryFor(id, rolls) {
  const e = tableOf(id).list[(rolls[id] | 0) - 1] || null;
  return e && e.id === 'snow' && HOT.includes((entryFor('place', rolls) || {}).id) ? HEAT : e;
}
export const rolled = rolls => TABLES.every(t => !!entryFor(t.id, rolls || {}));
export const rollRow = (id, rng = Math.random) => { const n = 1 + Math.floor(rng() * tableOf(id).die); return id === 'size' ? OF_TEN[n - 1] : n; };
export const rollAll = (rng = Math.random) => Object.fromEntries([...TABLES, SIZE].map(t => [t.id, rollRow(t.id, rng)]));
/** Where nobody wants a fight (MD-32). */
export const STOPS = ['tavern', 'street-market'];
/** MD-228 (owner, 2026-12-30): a game starts in a safe place, a tavern or a market where nobody wants a fight, and the first clue of the story is there to be found. `rolls` made so. `kept`: the rows the player chose, which stay: with a trouble of their own it is as they say, and a place that is no stop has an ordinary trouble. */
export function opening(rolls, kept = [], rng = Math.random) {
  if (kept.includes('trouble')) return rolls; const list = tableOf('place').list, calm = TROUBLES.findIndex(x => x.id === 'welcome') + 1, stop = r => STOPS.includes(entryFor('place', r).id);
  const to = STOPS[Math.floor(rng() * STOPS.length)], r = kept.includes('place') || stop(rolls) ? { ...rolls } : { ...rolls, place: list.findIndex(p => p.id === to) + 1 };
  return stop(r) ? { ...r, trouble: calm } : r.trouble === calm ? { ...r, trouble: rollRow('trouble', rng) } : r;
}
/** The one throw that rolls every row, and which row each die belongs to: [['place', 12], ...]. */
export const THROW = TABLES.map(t => [t.id, t.die]);
/** Numbers as they landed, by die size ({12: [4], 6: [2, 5, 1], 8: [3, 3]}), given to the rows in order; null when a die is missing. */
export function fromFaces(faces) {
  const left = Object.fromEntries(Object.entries(faces || {}).map(([k, v]) => [k, [...v]])), out = {};
  for (const [id, die] of THROW) { const n = (left[die] || []).shift(); if (!Number.isInteger(n) || n < 1 || n > die) return null; out[id] = n; }
  return out;
}
/** How far one sees: the worse of time and weather, outdoors; indoors neither counts. */
export function farOf(rolls) { const p = entryFor('place', rolls); return p && p.out ? Math.min(FAR, entryFor('time', rolls).far, entryFor('weather', rolls).far) : FAR; }
/** What everybody may know of the scene: goes with the published map. {far, time, sky, out} */
export const moodOf = rolls => ({far: farOf(rolls), time: entryFor('time', rolls).id, sky: entryFor('weather', rolls).id, ...(entryFor('place', rolls).out ? {out: true} : {}), ...(entryFor('place', rolls).dark ? {dark: true} : {}), ...(entryFor('place', rolls).kit ? {kit: entryFor('place', rolls).kit} : {}), ...(entryFor('place', rolls).floor ? {floor: entryFor('place', rolls).floor} : {})});   // dark: MD-102; kit: what gives cover there (tiles.js)
const TIME_IDS = TIMES.map(t => t.id), SKY_IDS = [...new Set(WEATHERS.map(w => w.id)), 'heat'];
/** A mood as it comes in an op or a stored record, checked; null when there is none. */
export function cleanMood(m) {
  if (!m || typeof m !== 'object' || !TIME_IDS.includes(m.time) || !SKY_IDS.includes(m.sky)) return null;
  return {far: Math.min(FAR, Math.max(2, Number.isInteger(m.far) ? m.far : FAR)), time: m.time, sky: m.sky, ...(m.out === true ? {out: true} : {}), ...(m.dark === true ? {dark: true} : {}), ...(m.fuel === true ? {fuel: true} : {}), ...(typeof m.kit === 'string' && Object.hasOwn(KITS, m.kit) ? {kit: m.kit} : {}), ...(typeof m.floor === 'string' && Object.hasOwn(FLOORS, m.floor) ? {floor: m.floor} : {}), ...(layOk(m.lay) ? {lay: m.lay} : {})};
}
/** MD-286: of a mood, what the story keeps: {time, sky, out?}; null when there is none. */
export const skyOf = m => { const c = cleanMood(m); return c ? { time: c.time, sky: c.sky, ...(c.out ? { out: true } : {}) } : null; };
/** The same for a story from before it was kept, out of the name of the place ("Coast, evening, wind") and the hour by the clock, if there is one; null when the name says nothing. */
export function skyFromName(label, time = '') {
  const [what, ...rest] = String(label || '').toLowerCase().split(',').map(x => x.trim()), named = l => l.find(x => rest.includes(x.name.toLowerCase())), t = named(TIMES), w = named([...WEATHERS, HEAT]), p = tableOf('place').list.find(x => x.name.toLowerCase() === what);
  return t || w ? { time: time || (t || { id: 'noon' }).id, sky: (w || { id: 'clear' }).id, ...(p && p.out ? { out: true } : {}) } : null;
}
/** The part of a stored or published map that says so; nothing when there is no mood. */
export const moodPart = j => { const m = cleanMood(j && j.mood); return m ? {mood: m} : {}; };
/** How many squares one sees on a map. */
export const seesOn = map => (map && map.mood && map.mood.far) || FAR;
/** How many squares one sees out there where there is light: only the weather counts (MD-297). */
export const farInLight = map => { const m = map && map.mood; return m && m.out ? Math.min(FAR, (WEATHERS.find(w => w.id === m.sky) || { far: FAR }).far) : seesOn(map); };
const TINT = {dawn: '#ff9a7a22', evening: '#ff7a2a2e', night: '#0a1f6a55', moonless: '#030a3a77', rain: '#4a6f9f26', storm: '#24344f44', fog: '#c9d1d938', 'thick-fog': '#c9d1d95e', snow: '#ffffff2e', heat: '#ffc83320'};
/** The washes over the whole board for the time and the weather, outdoors only. */
export const tintsOf = map => map && map.mood && map.mood.out ? [TINT[map.mood.time], TINT[map.mood.sky]].filter(Boolean) : [];
/** How far an attack can be aimed there, in squares: only the dark or the weather shortens it, never the board's normal 60 ft of exploring by sight (a longbow shoots farther by day). */
export const aimsOn = map => { const n = seesOn(map); return n < FAR ? n : Infinity; };
/** The map's name: public, so only what one sees on arriving. */
export const sceneLabel = rolls => [entryFor('place', rolls).name, entryFor('time', rolls).name.toLowerCase(), entryFor('weather', rolls).name.toLowerCase()].join(', ').slice(0, 40);
/** The scene in words, for whoever rolled it. */
export function sceneWords(rolls) {
  const p = entryFor('place', rolls), t = entryFor('time', rolls), w = entryFor('weather', rolls), far = farOf(rolls);
  const first = p.out ? `${p.the} ${t.words}, ${w.words}.` : `${p.the} ${t.words}${p.dark ? ', dark inside' : ''}. Outside: ${w.name.toLowerCase()}.`;
  return `${first} ${entryFor('trouble', rolls).words.replace('PRIZE', entryFor('prize', rolls).the)}${far < FAR ? ` Nobody sees farther than ${far * 5} ft.` : ''}`;
}
const speeds = s => Object.fromEntries([...String(s || '').matchAll(/(?:^|,\s*)(?:(\w+)\s+)?(\d+)/g)].map(m => [m[1] || 'walk', +m[2]]));
/** A creature that lives in water only: never on a map one walks on. */
export const landBound = m => { const s = speeds(m.speed); return !(s.swim && (s.walk || 0) <= 10 && !s.fly); };
/** The monsters that belong in a place, out of the whole pool; everything on land when fewer than four do. */
export function poolFor(pool, placeId, ok = () => true) {
  const land = pool.filter(landBound), p = PLACES.find(x => x.id === placeId), hit = m => { const s = (m.name + ' ' + m.type).toLowerCase(); return p.like.some(w => new RegExp('\\b' + w).test(s)); };
  const fit = p ? land.filter(m => hit(m) && ok(m)) : []; return fit.length >= 4 ? fit : land;
}
