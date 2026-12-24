/* Who travels with whom (owner, 2026-12-23: enemies prefer their own kind; now and then a random mix). Plain data: `like` = words of a creature's name, as in PLACES. A creature's record may name its own band
   (`band: 'goblins'`), so another rule set needs no code. One in no band keeps to creatures of exactly its own name. */
export const BANDS = [
  {id: 'goblins', like: ['goblin', 'hobgoblin', 'bugbear', 'worg']},
  {id: 'orcs', like: ['orc', 'ogre', 'half-ogre', 'hill giant']},
  {id: 'kobolds', like: ['kobold', 'giant lizard', 'dragon wyrmling']},
  {id: 'gnolls', like: ['gnoll', 'hyena']},
  {id: 'lizardfolk', like: ['lizardfolk', 'crocodile']},
  {id: 'underdark', like: ['duergar', 'grimlock', 'drow', 'drider']},
  {id: 'sahuagin', like: ['sahuagin', 'sea hag']},
  {id: 'outlaws', like: ['bandit', 'thug', 'spy', 'assassin']},
  {id: 'watch', like: ['guard', 'knight', 'noble', 'veteran', 'mastiff']},
  {id: 'cult', like: ['cultist', 'cult fanatic', 'imp', 'quasit', 'dretch', 'hell hound']},
  {id: 'temple', like: ['acolyte', 'priest']},
  {id: 'tribe', like: ['tribal warrior', 'berserker', 'druid']},
  {id: 'bones', like: ['skeleton', 'zombie', 'wight']},
  {id: 'ghouls', like: ['ghoul', 'ghast']},
  {id: 'shades', like: ['shadow', 'specter', 'wraith', 'ghost']},
  {id: 'rats', like: ['rat', 'rats', 'wererat']},
  {id: 'wolves', like: ['wolf', 'werewolf']},
  {id: 'spiders', like: ['spider', 'ettercap']},
  {id: 'snakes', like: ['snake', 'snakes']},
  {id: 'bats', like: ['bat', 'bats']},
  {id: 'boars', like: ['boar', 'wereboar']},
  {id: 'mephits', like: ['mephit', 'magmin']},
  {id: 'armor', like: ['animated armor', 'flying sword', 'rug of smothering']},
  {id: 'fey', like: ['satyr', 'sprite', 'dryad', 'blink dog']},
  {id: 'plants', like: ['awakened', 'violet fungus', 'shambling mound']},
];
const word = (name, w) => (' ' + String(name).toLowerCase().replace(/[^a-z]+/g, ' ') + ' ').includes(' ' + w.replace(/[^a-z]+/g, ' ') + ' ');
const known = new Map();
/** The band a creature belongs to: its own `band`, the one listed here (the longest matching word wins: a Giant Wolf Spider is a spider), or its name. */
export function bandOf(m) {
  if (m && m.band) return String(m.band);
  const name = String((m && m.name) || ''); if (known.has(name)) return known.get(name);
  const one = name.replace(/^half\b.*dragon /i, ''); let best = null;
  for (const b of BANDS) for (const w of b.like) if (word(one, w)) { const end = one.toLowerCase().replace(/[^a-z]+/g, ' ').trim().endsWith(w) ? 100 : 0; if (!best || end + w.length > best.n) best = {id: b.id, n: end + w.length}; }
  const id = best ? best.id : 'only:' + name; known.set(name, id); return id;
}
