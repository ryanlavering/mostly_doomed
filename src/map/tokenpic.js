/* MD-142 (owner, 2026-12-27): drawn pictures on the tokens. Two sets, both CC0 (NOTICE.md): "crawl" (Dungeon Crawl Stone Soup, 32 px; heroes in layers: body, clothes of the class) and "tiny" (Tiny Dungeon and Tiny Creatures, 16 px).
   The emoji of MD-109 and the letters stay as choices; the choice is this device's own. As with the emoji, a monster is known by its name alone. A picture is a short text, "crawl/goblin" or "crawl/=capedark+=elf1+=rogue1"; '' means letters. */
import { SHEETS } from './art/sheets.js';
import { emojiFor, emojiOn, partyFaces, drawEmoji } from './emoji.js';

export const TOKEN_KEY = 'md.table.tokens', LOOKS = [['tiny', 'simple pictures'], ['crawl', 'detailed pictures'], ['emoji', 'emoji'], ['letters', 'letters']];
/** tiny (the first choice: it reads best at the size of a token; owner, 2026-12-27), crawl, emoji or letters. Who had switched the emoji off before there were pictures keeps the letters. */
export function tokenLook() { try { const v = localStorage.getItem(TOKEN_KEY); return LOOKS.some(([k]) => k === v) ? v : emojiOn() ? 'tiny' : 'letters'; } catch { return 'tiny'; } }
export const setTokenLook = v => { try { localStorage.setItem(TOKEN_KEY, v); if (v === 'emoji') localStorage.removeItem('md.table.emoji'); } catch {} };

/* [the names, in the crawl set, in the tiny set]; the first line that fits wins, so what is special stands above what is common. "-": the crawl set has none, the tiny one stands in. */
const FOES = [
  ['zombie brute|ogre zombie', 'zombiebig', 'zombie'], ['zombie', 'zombie', 'zombie'], ['skeletal giant|minotaur skeleton', 'skelbig', 'skeleton'], ['warhorse skeleton', 'skelbeast', 'skeleton'], ['skeletal champion', 'skeletonknight', 'skeleton'], ['skelet', 'skeleton', 'skeleton'],
  ['mummy lord', 'mummylord', 'mummy'], ['mummy', 'mummy', 'mummy'], ['ghoul|ghast', 'ghoul', 'ghoul'], ['vampire spawn', 'vampirespawn', 'vampire'], ['vampire', 'vampire', 'vampire'], ['lich', 'lich', 'lich'], ['wight', 'wight', 'undead'], ['wraith', 'wraith', 'shadow'], ['shadow', 'shadow', 'shadow'],
  ['stalker', 'mist', 'air'], ['ghost|spect(?:er|re)|spirit(?! naga)|poltergeist', 'ghost', 'ghost'],
  ['bugbear', 'bugbear', 'bugbear'], ['hobgoblin', 'hobgoblin', 'orc'], ['goblin dog', 'hound', 'hound'], ['goblin', 'goblin', 'goblin'], ['kobold', 'kobold', 'kobold'], ['orc (?:commander|chief|war ?lord)', 'orcchief', 'orc'], ['orc (?:veteran|scrapper)', 'orcfighter', 'orc'], ['\\borc\\b', 'orc', 'orc'],
  ['yeti', 'yeti', 'yeti'], ['troll', 'troll', 'troll'], ['ettin', 'ettin', 'giant'], ['ogre', 'ogre', 'ogre'], ['\\boni\\b', 'oni', 'fiend'], ['cyclops', 'cyclops', 'cyclops'],
  ['fire giant', 'giantfire', 'giant'], ['frost giant', 'giantfrost', 'giant'], ['stone giant', 'giantstone', 'giant'], ['(?:storm|cloud) giant', 'giantstorm', 'giant'], ['giant$', 'giant', 'giant'],
  ['dragon turtle|turtle|tortoise', 'turtle', 'turtle'], ['dragon veteran|dragonborn', '=dragon1+=fighter1', 'redknight'], ['pseudodragon|drake', 'drake', 'drake'], ['wyvern', 'wyvern', 'drake'], ['couatl', 'nagaguard', 'snake'],
  ['black dragon', 'dragonblack', 'dragonblack'], ['(?:blue|bronze) dragon', 'dragonblue', 'dragonblue'], ['(?:gold|brass|copper) dragon', 'dragongold', 'dragon'], ['green dragon', 'dragon', 'dragongreen'], ['(?:white|silver) dragon', 'dragonwhite', 'dragonwhite'], ['dragon', 'dragongreen', 'dragon'],
  ['wolf(?! spider)|worg|warg', 'wolf', 'wolf'], ['hell hound', 'hellhound', 'hound'], ['gnoll', 'gnoll', 'hound'], ['hyena|jackal', 'jackal', 'dog'], ['mastiff|\\bdog|hound', 'hound', 'dog'], ['owlbear', '-', 'owlbear'],
  ['polar bear', 'bearwhite', 'bearwhite'], ['black bear', 'bearblack', 'bear'], ['bear(?!ded)', 'bear', 'bear'], ['boar', 'boar', 'boar'], ['\\brats?\\b|wererat', 'rat', 'rat'],
  ['manticore|chimera', 'manticore', 'lion'], ['sphinx', 'sphinx', 'sphinx'], ['lamia', 'lamia', 'lamia'], ['tiger', '-', 'tiger'], ['\\blion', '-', 'lion'], ['rakshasa', 'rakshasa', 'tiger'], ['panther|leopard|\\bcat', 'cat', 'cat'],
  ['ettercap|drider', 'spiderbig', 'spider'], ['spider', 'spider', 'spider'], ['scorpion', 'scorpion', 'scorpion'], ['stirge|mosquito', 'mosquito', 'mosquito'], ['\\bfly\\b', 'fly', 'mosquito'], ['wasp', 'wasp', 'bee'], ['\\bbees?\\b', 'bee', 'bee'], ['fire beetle|ankheg|rust monster', 'beetlered', 'beetle'], ['beetle|bulette', 'beetle', 'beetle'],
  ['centipede', 'centipede', 'centipede'], ['worm|remorhaz|grick|carrion', 'worm', 'worm'], ['insects?', 'ant', 'ant'], ['\\bants?\\b', 'ant', 'ant'],
  ['medusa', 'naga', 'naga'], ['hydra', 'hydra', 'hydra'], ['guardian naga', 'nagaguard', 'naga'], ['naga|yuan|marilith', 'lamia', 'naga'], ['constrictor', 'snakebig', 'snakebig'], ['snakes?|serpent|viper', 'snake', 'snake'],
  ['crocodile|alligator', 'crocodile', 'crocodile'], ['basilisk|behir', 'basilisk', 'lizard'], ['salamander', 'salamander', 'lizard'], ['lizard|troglodyte', 'lizard', 'lizard'], ['hezrou', 'demontoad', 'frog'], ['toad', 'toad', 'frog'], ['frog|bullywug', 'frog', 'frog'],
  ['cloaker|darkmantle', 'cloaker', 'bat'], ['\\bbats?\\b', 'bat', 'bat'], ['\\bowl', '-', 'owl'], ['hippogriff', 'hippogriff', 'hippogriff'], ['griffon', 'griffon', 'griffon'], ['harpy', 'harpy', 'eagle'], ['vrock', 'demonwing', 'raven'], ['cockatrice', '-', 'cockatrice'], ['ravens?|crow\\b|vulture', 'raven', 'raven'], ['eagle|hawk|\\broc\\b|bird|axe beak', '-', 'eagle'],
  ['octopus|kraken|squid', 'kraken', 'tentacle'], ['otyugh|roper', 'mouther', 'tentacle'], ['shark', 'shark', 'shark'], ['sahuagin|merrow|merfolk|mermaid', 'merfolk', 'merfolk'], ['sea horse', '-', 'seahorse'], ['whale|plesiosaur', '-', 'whale'], ['quippers?|fish|aboleth', 'fish', 'fish'], ['crab|chuul', 'crab', 'crab'],
  ['unicorn', '-', 'unicorn'], ['pegasus', '-', 'pegasus'], ['nightmare', '-', 'nightmare'], ['centaur', 'centaur', 'horse'], ['horse|pony|mule|donkey', '-', 'horse'], ['camel', '-', 'camel'], ['elephant|mammoth', 'elephant', 'elephant'], ['rhinoceros|triceratops', '-', 'rhino'], ['deer|elk', '-', 'deer'], ['minotaur', 'minotaur', 'minotaur'], ['gorgon|\\bbull|\\box\\b', 'bull', 'minotaur'], ['satyr', 'satyr', 'goat'], ['goat', '-', 'goat'], ['sheep', 'sheep', 'sheep'],
  ['\\bape|baboon|gorilla|girallon', '-', 'gorilla'], ['badger', '-', 'badger'], ['weasel', '-', 'weasel'], ['tyrannosaurus|tarrasque|allosaurus|saurus', 'basilisk', 'lizard'],
  ['fung|shrieker|myconid|mushroom', 'fungus', 'fungus'], ['dryad', 'dryad', 'tree'], ['\\btree|treant', 'tree', 'tree'], ['shrub|shambling|plant|vine|blight', 'vine', 'plant'],
  ['djinni', 'air', 'djinn'], ['air elemental|dust', 'air', 'air'], ['magm', 'magma', 'fire'], ['efreeti', 'efreet', 'firebig'], ['azer', 'azer', 'firebig'], ['balor', 'balor', 'fiend'], ['fire elemental', 'fire', 'firebig'], ['water elemental', 'water', 'water'], ['ice (?:mephit|devil)', 'demonice', 'ice'], ['gelatinous', 'jellyblue', 'jelly'], ['steam', 'steam', 'steam'], ['will.*wisp', 'orb', 'wisp'], ['sprite|pixie|faerie', 'sprite', 'sprite'],
  ['flying sword|broom', 'sword', 'sword'], ['mimic', '-', 'mimic'], ['rug of', 'cloaker', 'pudding'], ['animated armor', 'armor', 'armor'], ['shield guardian|construct|automaton', 'construct', 'golemiron'], ['clay golem', 'golemclay', 'golemclay'], ['flesh golem', 'golemflesh', 'undead'], ['iron golem', 'golemiron', 'golemiron'], ['golem|animated statue', 'golemstone', 'golemstone'], ['gargoyle', 'gargoyle', 'gargoyle'], ['earth elemental|galeb', 'earth', 'earth'], ['xorn', 'xorn', 'earth'], ['homunculus', 'homunculus', 'imp'],
  ['pudding', 'pudding', 'pudding'], ['ooze', 'ooze', 'pudding'], ['jelly|slime', 'jelly', 'slime'], ['lemure', 'lemure', 'slime'], ['mouther', 'mouther', 'slime'], ['doppelganger', 'doppelganger', 'undead'], ['beholder|eye', 'eye', 'beholder'], ['\\bdeva|planetar|solar|angel', 'angel', 'angel'],
  ['succubus|incubus|erinyes', 'succubus', 'fiend'], ['quasit', 'quasit', 'imp'], ['\\bimp\\b', 'imp', 'imp'], ['pit fiend', 'demonpit', 'fiend'], ['horned devil', 'demonbig', 'fiend'], ['chain devil', 'chain', 'demon'], ['bearded devil|dretch', 'demongreen', 'demon'], ['nalfeshnee|glabrezu', 'demonbig', 'fiend'], ['devil|demon|fiend', 'demon', 'demon'],
  ['\\bhag\\b|witch', 'witch', 'hag'], ['drow', 'drow', 'ranger'], ['\\belf|elves', 'elf', 'ranger'], ['duergar|dwarf', 'dwarf', 'dwarf1'], ['grimlock', 'orc', 'goblin'], ['gnome', 'gnome', 'elder'],
  ['berserker|tribal|barbarian', '=human4+=barbarian1', 'viking'], ['druid', 'druid', 'elder'], ['necromancer', 'necromancer', 'darkknight'], ['(?:\\b|arch)mage\\b|wizard|sorcerer|warlock', 'wizard', 'wizard'],
  ['assassin|spy|thief|rogue', '=capedark+=human2+=rogue2', 'hood'], ['bandit captain', '=human4+=ranger2', 'rogue'], ['bandit', 'bandit', 'rogue'], ['thug', 'thug', 'man2'], ['scout', '=human1+=ranger1', 'ranger'], ['gladiator', '=human3+=fighter2', 'squire'], ['knight|veteran|captain|duelist', '=cape1+=human4+=fighter1', 'knight'], ['guard|soldier', 'guard', 'guard'],
  ['noble|\\bking|queen|prince', 'noble', 'woman2'], ['cult', 'cultist', 'hood'], ['acolyte', 'acolyte', 'elder'], ['priest', 'priest', 'sage'], ['commoner|villager|peasant', '=human1+=plain1', 'man1'],
].map(([w, c, t]) => [new RegExp(w, 'i'), c, t]);
const seen = new Map();
/** The picture of a monster by its name: foePic('Goblin 2', 'crawl') -> 'crawl/goblin'; '' when nobody knows it. */
export function foePic(name, set) {
  const n = String(name || '').replace(/\s+\d+$/, '').replace(/--/g, '-'); if (!seen.has(n)) { if (seen.size > 500) seen.clear(); seen.set(n, FOES.find(([re]) => re.test(n)) || null); }
  const f = seen.get(n); return !f ? '' : set === 'tiny' || f[1] === '-' ? 'tiny/' + f[2] : 'crawl/' + f[1];
}

const FOLK = [[/^(?!half).*\belf|drow|half-elf/i, 'elf'], [/dwarf|duergar/i, 'dwarf'], [/halfling/i, 'halfling'], [/gnome/i, 'gnome'], [/dragonborn|kobold|lizard/i, 'dragon'], [/tiefling/i, 'fiend'], [/orc\b|goblin/i, 'orc']];
const TRADES = ['artificer', 'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'], CAPES = { paladin: '=cape1+', fighter: '=cape2+', rogue: '=capedark+' };
const SMALL = { artificer: 'woman1', barbarian: 'wild', bard: 'woman2', cleric: 'sage', druid: 'elder', fighter: 'squire', monk: 'man2', paladin: 'knight', ranger: 'ranger', rogue: 'hood', sorcerer: 'flame', warlock: 'witch', wizard: 'wizard' }, SMALLFOLK = { dwarf: 'dwarf1', dragon: 'lizard', fiend: 'fiend', orc: 'orc' }, SPARE = ['man1', 'woman1', 'man2', 'woman2', 'squire', 'elder'];
const sum = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** The pictures that suit a character, the best first. In the crawl set: the body of the species in the clothes of the class. */
export function heroPics({ cid = '', species = '', cls = '' } = {}, set) {
  const f = FOLK.find(([re]) => re.test(String(species))), folk = f ? f[1] : 'human', c = String(cls).trim().toLowerCase(), trade = TRADES.includes(c) ? c : 'plain';
  if (set === 'tiny') return [...new Set([...(folk === 'dwarf' && ['wizard', 'sorcerer', 'warlock', 'druid'].includes(c) ? [SMALL[c], SMALLFOLK.dwarf] : [SMALLFOLK[folk], SMALL[c]]), ...SPARE])].filter(Boolean).map(x => 'tiny/' + x);
  const n = folk === 'human' ? 4 : 2, from = sum(cid) % n, body = i => `=${folk}${(from + i) % n + 1}`, out = []; for (const o of [1, 2]) for (let i = 0; i < n; i++) out.push(`crawl/${CAPES[trade] || ''}${body(i)}+=${trade}${o}`); return out;
}
/** {cid: picture} for everybody at the table, no two alike while there is a choice. */
export function partyPics(cards, look = tokenLook()) {
  if (look === 'letters') return {}; if (look === 'emoji') return partyFaces(cards);
  const used = new Set(), out = {}; for (const c of cards) { const l = heroPics(c, look), p = l.find(x => !used.has(x)) || l[0]; used.add(p); out[c.cid] = p; } return out;
}

/* the sheets: loaded when first wanted; until then, and where one cannot be loaded, the letters show */
const sheets = {};
/** Is the set there to draw with? If not yet, `again` is called once it is. */
export function ready(set, again) {
  let s = sheets[set]; if (!s) { s = sheets[set] = { im: new Image(), ok: false, wait: new Set() }; s.im.onload = () => { s.ok = true; const w = [...s.wait]; s.wait.clear(); for (const f of w) f(); }; s.im.onerror = () => { s.wait.clear(); }; s.im.src = new URL(`./art/${set}.png`, import.meta.url).href; }
  if (!s.ok && again) s.wait.add(again); return s.ok;
}
const kept = new Map();
/** The picture on a canvas of its own (heroes: the layers on one another), so that drawing it larger takes nothing from its neighbours on the sheet. */
function cut(pic) {
  if (kept.has(pic)) return kept.get(pic); const [set, names] = pic.split('/'), S = SHEETS[set], z = S.size, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = z; c.dataset.pic = pic; let ink = 0;
  for (const n of names.split('+')) { const at = S.at[n]; if (!at) continue; ink = Math.max(ink, at[1]); x.drawImage(sheets[set].im, at[0] % 16 * z, Math.floor(at[0] / 16) * z, z, z, 0, 0, z, z); }
  if (kept.size > 200) kept.clear(); const out = { c, z, ink }; kept.set(pic, out); return out;
}
/** Four times as large with hard edges: brought down from there every pixel comes out alike, at any zoom. */
function big(p) { if (!p.big) { const c = p.big = document.createElement('canvas'), n = c.width = c.height = p.z * 4, x = c.getContext('2d'); c.dataset.pic = p.c.dataset.pic; x.imageSmoothingEnabled = false; x.drawImage(p.c, 0, 0, n, n); } return p.big; }
/** What to draw on a token, or '' for letters. `face`: what partyPics chose; `beast`: the form a druid is in; `again`: called when a sheet has come. */
export function picFor(key, name, face = '', beast = '', again) {
  const look = tokenLook(); if (look === 'letters') return ''; if (look === 'emoji') return emojiFor(key, name, face, beast);
  const p = beast ? foePic(beast, look) : key[0] === 'c' ? face || heroPics({ cid: key }, look)[0] : key[0] === 'n' ? villager(name, look) : foePic(name, look); return p && ready(p.split('/')[0], again) ? p : '';
}
/** MD-230 (owner, 2026-12-30: "a villager or basic human type picture, not letters"): somebody the party has freed, or could: plain folk, by their name one of a few. */
const VILLAGERS = ['man1', 'woman1', 'man2', 'woman2'];
export const villager = (name, set) => { const n = sum(name) % 4; return set === 'tiny' ? 'tiny/' + VILLAGERS[n] : `crawl/=human${n + 1}+=plain1`; };
/** One of the drawn sets, not an emoji? */
export const isPic = p => /^(crawl|tiny)\//.test(p);
/* MD-260 (owner, 2026-12-31): whoever is down is drawn in grey. By blending, not with a canvas filter, which Safari has not. */
export const GREY_VEIL = 'rgba(38,40,48,.3)';
/** Takes the colour out of what is on the canvas inside the given shape, and dims it a little. */
export function fade(x, fill) { x.save(); x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; fill(); x.globalCompositeOperation = 'source-over'; x.fillStyle = GREY_VEIL; fill(); x.restore(); }
function greyCopy(src) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = src.width; c.height = src.height; x.drawImage(src, 0, 0); fade(x, () => x.fillRect(0, 0, c.width, c.height));
  x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); c.dataset.pic = src.dataset.pic || ''; c.dataset.grey = '1'; return c;
}
const greyed = p => p.grey || (p.grey = greyCopy(big(p))), greyEmojis = new Map();
function greyEmoji(x, e, cx, cy, r) {
  const m = x.getTransform ? x.getTransform() : null, n = Math.max(8, Math.ceil(r * 1.4 * (m ? Math.hypot(m.a, m.b) || 1 : 1))), id = e + n; let c = greyEmojis.get(id);
  if (!c) { const s = document.createElement('canvas'); s.width = s.height = n; drawEmoji(s.getContext('2d'), e, n / 2, n / 2, n / 1.4); c = greyCopy(s); if (greyEmojis.size > 60) greyEmojis.clear(); greyEmojis.set(id, c); }
  x.drawImage(c, cx - r * .7, cy - r * .7, r * 1.4, r * 1.4);
}
/** Draws it with its middle on (cx, cy) on a token `r` across. A small animal is drawn a little larger than its share, so that it can be made out. */
export function drawPic(x, pic, cx, cy, r, grey = false) {
  if (!isPic(pic)) return grey ? greyEmoji(x, pic, cx, cy, r) : drawEmoji(x, pic, cx, cy, r);
  const p = cut(pic), s = Math.min(r * (pic[0] === 't' ? .84 : 1) / p.ink, r * 1.35 / p.z), w = p.z * s, m = x.getTransform ? x.getTransform() : null, k = s * (m ? Math.hypot(m.a, m.b) || 1 : 1), was = x.imageSmoothingEnabled;   // the small set is square and dark at the edge: it leaves more of the ring to see
  x.imageSmoothingEnabled = k !== 1; x.drawImage(grey ? greyed(p) : k > 1.4 ? big(p) : p.c, cx - w / 2, cy - w / 2, w, w); x.imageSmoothingEnabled = was;
}
