/* MD-109: a standard emoji for every token: no pictures to load, and each phone draws its own. The switch is this device's choice.
   A monster is known by its name alone, so a player's phone learns nothing the name does not say. No match: '' and the token keeps its letters. */
export const EMOJI_KEY = 'md.table.emoji';
export const emojiOn = () => { try { return localStorage.getItem(EMOJI_KEY) !== 'off'; } catch { return true; } };
export const setEmoji = on => { try { if (on) localStorage.removeItem(EMOJI_KEY); else localStorage.setItem(EMOJI_KEY, 'off'); } catch {} };

/* the first line that fits wins, so what is special stands above what is common (a dragon turtle, a winter wolf, a minotaur skeleton) */
const FOES = [
  ['👹', 'bugbear'], ['🐢', 'dragon turtle|turtle|tortoise'], ['🧌', 'troll|ogre(?! zombie)|ettin'], ['🧛', 'vampire'], ['🧟', 'zombie|ghoul|ghast|mummy'], ['💀', 'skeleton|lich|wight'], ['👻', 'ghost|spect(?:er|re)|wraith|shadow|stalker|spirit(?! naga)|poltergeist'],
  ['🐲', 'wyrmling|pseudodragon|kobold|dragon veteran|dragonborn'], ['🐉', 'dragon|wyvern|drake|couatl'],
  ['🐺', 'wolf(?! spider)|worg|warg'], ['🐕', 'hell hound|blink dog|death dog|mastiff|\\bdog|hound|jackal|hyena|gnoll'], ['🐻', 'bear(?!ded)'], ['🐗', 'boar'], ['🐀', '\\brats?\\b|wererat'], ['🐅', 'tiger'], ['🐆', 'panther|leopard'], ['🦁', '\\blion|manticore|chimera|sphinx|lamia'], ['🐈', '\\bcat|rakshasa'],
  ['🕸️', 'ettercap'], ['🕷️', 'spider|drider'], ['🦂', 'scorpion'], ['🦟', 'stirge|mosquito'], ['🪰', '\\bfly\\b'], ['🐝', 'wasp|\\bbees?\\b'], ['🪲', 'beetle|ankheg|rust monster|bulette'], ['🐛', 'centipede|worm|remorhaz|grick|carrion'], ['🐜', '\\bants?\\b|insects?'],
  ['🐍', 'snakes?|naga|medusa|yuan|serpent|hydra|marilith'], ['🐊', 'crocodile|alligator|basilisk|behir'], ['🦎', 'lizard|salamander|troglodyte'], ['🐸', 'frog|toad|hezrou|bullywug'],
  ['🦇', '\\bbats?\\b|darkmantle|cloaker'], ['🦉', '\\bowl'], ['🦅', 'eagle|hawk|griffon|hippogriff|\\broc\\b|harpy|vulture|vrock|bird|axe beak'], ['🐦', 'ravens?|crow\\b'], ['🐓', 'cockatrice'],
  ['🐙', 'octopus|kraken|otyugh|roper|squid'], ['🦈', 'shark|sahuagin'], ['🐟', 'quippers?|fish|aboleth|merrow'], ['🐋', 'whale|plesiosaur'], ['🦀', 'crab|chuul'], ['🧜', 'merfolk|mermaid'], ['🐠', 'sea horse'],
  ['🦄', 'unicorn'], ['🐎', 'horse|pony|nightmare|pegasus|centaur'], ['🐴', 'mule|donkey'], ['🐪', 'camel'], ['🐘', 'elephant'], ['🦣', 'mammoth'], ['🦏', 'rhinoceros'], ['🦌', 'deer|elk'], ['🐂', 'minotaur|gorgon|\\bbull|\\box\\b'], ['🐐', 'goat|satyr'], ['🦍', '\\bape|baboon|gorilla|girallon'], ['🦡', 'badger|weasel'], ['🦖', 'tyrannosaurus|tarrasque|allosaurus'], ['🦕', 'triceratops|saurus'],
  ['🍄', 'fung|shrieker|myconid|mushroom'], ['🌳', '\\btree|treant|dryad'], ['🌿', 'shrub|shambling|plant|vine|blight'],
  ['🌪️', 'air elemental|djinni|dust'], ['🔥', 'fire elemental|magm|efreeti|azer|balor'], ['🌊', 'water elemental'], ['🧊', 'ice (?:mephit|devil)|gelatinous'], ['♨️', 'steam'], ['✨', 'will.*wisp|sprite|pixie|faerie'],
  ['🗡️', 'flying sword'], ['🧳', 'mimic'], ['🧶', 'rug of'], ['🛡️', 'animated armor|shield guardian'], ['🗿', 'golem|gargoyle|earth elemental|xorn|galeb'], ['🤖', 'homunculus|construct|automaton'],
  ['🫠', 'ooze|pudding|jelly|slime|lemure|mouther|doppelganger'], ['👁️', 'beholder|eye'], ['😇', '\\bdeva|planetar|solar|angel'], ['😈', 'succubus|incubus|erinyes|\\bimp\\b|quasit'], ['👿', 'devil|demon|fiend|dretch|glabrezu|nalfeshnee'],
  ['🧙‍♀️', '\\bhag\\b|witch'], ['👹', '\\boni\\b|orc\\b|hobgoblin|giant$|cyclops'], ['👺', 'goblin|grimlock'], ['🧝', 'drow|\\belf|elves'], ['🧔', 'duergar|dwarf|berserker|tribal|barbarian'], ['🧑‍🦳', 'gnome'],
  ['🧙', '(?:\\b|arch)mage\\b|wizard|sorcerer|warlock|druid'], ['🥷', 'assassin|spy|bandit|thief|rogue|thug|scout'], ['🤺', 'gladiator|knight|veteran|captain|duelist'], ['💂', 'guard|soldier'], ['🤴', 'noble|\\bking|queen|prince'], ['🛐', 'priest|acolyte|cult'], ['🧑‍🌾', 'commoner|villager|peasant'],
].map(([e, w]) => [e, new RegExp(w, 'i')]);
/* who a character is; the class is on its badge */
const FOLK = [['🧝', /\belf|drow/i], ['🧔', /dwarf/i], ['🐲', /dragonborn/i], ['😈', /tiefling/i], ['👹', /orc/i], ['🧑‍🦳', /gnome/i], ['🧑‍🦱', /halfling/i], ['🧑', /human/i]];
const pick = (list, name) => { const f = list.find(([, re]) => re.test(name)); return f ? f[0] : ''; };
const seen = new Map();
/** "Goblin 2" -> 👺 */
export function foeEmoji(name) { const n = String(name || '').replace(/\s+\d+$/, '').replace(/--/g, '-'); if (!seen.has(n)) { if (seen.size > 500) seen.clear(); seen.set(n, pick(FOES, n)); } return seen.get(n); }
export const folkEmoji = species => pick(FOLK, String(species || ''));
/** What tells two of the same picture apart: the number of a monster, nothing for the only one. */
export const numberOf = name => (/\s(\d+)$/.exec(String(name || '')) || [])[1] || '';

const can = new Map();
/** Does this device have the picture? An older phone draws an empty box for a newer one: then the letters are better. */
export function draws(e) {
  if (can.has(e)) return can.get(e); let ok = true;
  try { const print = s => { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.font = '18px system-ui'; x.textBaseline = 'top'; x.fillText(s, 0, 2); return x.getImageData(0, 0, 24, 24).data.join(); }; const p = print(e); ok = p !== print('\u{1FAFF}\u{FE0F}') && p !== print('\u{10FFFE}') && /[1-9]/.test(p); } catch {}
  can.set(e, ok); return ok;
}
/** The picture for a token, or '' for letters. `beast`: the form a druid is in. */
export function emojiFor(key, name, species = '', beast = '') {
  if (!emojiOn()) return ''; const e = beast ? foeEmoji(beast) : key[0] === 'c' ? folkEmoji(species) || '🧑' : foeEmoji(name) || (key[0] === 'n' ? '🧑' : ''); return e && draws(e) ? e : '';
}
/** A foe's picture lies on a pale disc: spiders, bats and rats are dark. */
export const FOE_DISC = '#d3cbb8';
/** The picture, and top left the few letters that tell it from another like it: a monster's number, a character's initials. */
export function drawEmoji(x, e, cx, cy, r) { x.fillStyle = '#fff'; x.font = `${Math.round(r * .68)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, cx, cy + r * .03); }
export function drawTag(x, text, cx, cy, r) {
  if (!text || r < 18) return; const h = Math.max(9, r * .3), f = Math.round(h * .85); x.save(); x.font = `700 ${f}px system-ui`; const w = Math.max(h, x.measureText(text).width + h * .4), left = cx - r * .5, top = cy - r * .5;
  x.fillStyle = '#10131a'; x.strokeStyle = '#e8e2d0'; x.lineWidth = 1; x.beginPath(); x.rect(left, top, w, h); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, left + w / 2, top + h / 2 + 1); x.restore();
}
