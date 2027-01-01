/* MD-24: what stands about in a place (docs/design/room-features.md): furniture, graves, wells. Pure (the dice come in as `rng`), plain data and no DOM, so a new one needs no code.
   A row: [name, what anybody sees who looks at it, what a closer look finds when it hides something, where it stands].
   Where: 'w' against a wall or on cover, 'o' on open ground, 'r' beside water (anywhere dry when there is none).
   The third text, the DC and the door are for the DM's device only: nothing here may reach a player before it is found. */
import { foePart } from './patrons.js';
import { beastPart } from './beasts.js';
import { kindAt } from './grid.js';
import { reach } from './gen.js';
import { anyPrize } from './treasure.js';
import { tradePart } from './traders.js';

export const FEATURES = {
  'warehouse': [
    ['a stack of crates', 'Marked "Turnips". Nobody guards turnips this well.', 'Under the straw: more straw, and a customs stamp somebody carved from a potato.', 'w'],
    ['a clerk\'s desk', 'Ink, a ledger, and a mug with something living in it.', 'The ledger has two sets of numbers. The second set is honest.', 'w'],
    ['a rope hoist', 'The hook sways a little. There is no wind.', 'The rope is cut nearly through, and freshly.', 'o'],
    ['a row of barrels', 'One of them is ticking. No, that is the roof dripping.', 'The last barrel has a false bottom and smells of brandy.', 'w'],
    ['a broken cart', 'Three wheels, and a note that says "back soon".', 'The note is dated eleven years ago.', 'o'],
    ['a heap of sacks', 'Somebody has been sleeping here, and badly.', 'A list of the night watch, with the lazy ones underlined.', 'w'],
    ['a weighing scale', 'It is off by a tenth, in the owner\'s favour.', 'Lead has been glued under one of the pans.', 'o'],
    ['a rolled carpet', 'Long, heavy and roughly the size of a guest.', 'It is only a carpet. The stain is the interesting part.', 'w'],
    ['a notice board', '"Days without an accident: 0."', 'Behind the notices: a sketch of this building with one wall drawn thicker.', 'w'],
  ],
  'tavern': [
    ['the bar', 'Sticky enough to hold a mug upside down.', 'A tally of debts is cut into the underside. One name is yours, spelled wrong.', 'w'],
    ['a stone hearth', 'The fire is low and the pot has been on since spring.', 'Half a burnt letter: "...do not let them see the..."', 'w'],
    ['a stuffed boar\'s head', 'It looks surprised. So would you.', 'One glass eye turns. Somebody has been watching the room through it.', 'w'],
    ['a dartboard', 'Most of the holes are in the wall.', 'The bull\'s-eye is a portrait of the tax collector.', 'w'],
    ['a round table', 'Cards, dice and a hand nobody dared to finish.', 'There are five aces on this table.', 'o'],
    ['a row of kegs', 'The labels say ale, dark ale, and "ask first".', 'The third keg has never held ale.', 'w'],
    ['an out-of-tune harpsichord', 'Three keys are missing. The bard is too.', 'The bard\'s farewell note is under the lid. It rhymes.', 'w'],
    ['a coat stand', 'One cloak, still wet.', 'The lining has eleven pockets, all recently emptied.', 'w'],
    ['a painting of the founder', 'The eyes follow you, mostly to see whether you pay.', 'The frame is worn on one side, where hands have taken hold of it.', 'w'],
  ],
  'street-market': [
    ['a fish stall', 'Fresh today, if today was Tuesday.', 'The fishmonger wrapped the wares in somebody\'s secret letters.', 'w'],
    ['a public well', 'A bucket, a rope and a long way down.', 'Scratched inside the rim: "do not drink", in very small letters.', 'o'],
    ['a statue of a hero', 'The plaque lists the hero\'s victories. It is a short plaque.', 'Fresh flowers, and a card: "Told you so."', 'o'],
    ['a fortune teller\'s booth', '"Closed due to unforeseen circumstances."', 'The crystal ball is a doorknob.', 'w'],
    ['a pillory', 'Vacant. Enquire at the watch house.', 'The lock has been oiled, and from the inside.', 'o'],
    ['a barrow of cabbages', 'My cabbages, says the sign, twice.', 'One cabbage is wax.', 'o'],
    ['a rat catcher\'s cart', 'Business is good. That is the bad news.', 'The rats in the cage wear tiny numbered collars.', 'o'],
    ['a wanted poster', 'Bad likeness, good price.', 'Under it is an older poster of the officer who signed this one.', 'w'],
    ['a pie stand', 'Meat pies. The sign does not go into detail.', 'The recipe book has a page torn out, at "M".', 'w'],
  ],
  'sewer': [
    ['a rusted grate', 'Things have caught in it. Best not to list them.', 'Someone has filed through two of the bars.', 'r'],
    ['a heap of rubbish', 'It moved. It settled. Let us say it settled.', 'A boot, with the owner\'s name in it and no owner.', 'w'],
    ['a valve wheel', 'The arrow says "open". The rust says no.', 'The numbers beside it are a code for the gate above.', 'w'],
    ['a chalk mark', 'Thieves\' signs: an eye, a coin and a very rude goose.', 'It is a warning: "Something big, sleeps by day."', 'w'],
    ['a rat\'s nest', 'Woven from string, straw and somebody\'s wig.', 'The rats have collected nineteen left-hand gloves.', 'w'],
    ['a small raft', 'Made of doors. Somewhere, doors are missing.', 'There is a map of the pipes burnt into the planks.', 'r'],
    ['a dripping pipe', 'Drip. Drip. You will hear it in your dreams.', 'Behind the drip the bricks are newer than the rest.', 'w'],
    ['a worker\'s lantern', 'Cold for a year. The hook has tooth marks.', 'The worker\'s last note: "It likes the light."', 'w'],
    ['a shrine to the drain god', 'A candle, a cork and a small wet offering.', 'The god accepts coppers. The god has forty-one of them, all bent.', 'w'],
  ],
  'crypt': [
    ['a cracked altar', 'The crack runs right through the word "eternal".', 'The dark stain is wine. The other dark stain is not.', 'o'],
    ['a stone coffin', '"Here lies". The rest has been scratched out.', 'The scratches are on the inside.', 'o'],
    ['a row of urns', 'Aunts, mostly.', 'One urn holds only a note: "Went out."', 'w'],
    ['a weeping angel statue', 'It is only damp. It is surely only damp.', 'The angel points at the floor, where somebody has knelt very often.', 'w'],
    ['a shelf of skulls', 'Sorted by size. Somebody had a long winter.', 'One of them has a gold tooth painted on.', 'w'],
    ['a burnt-out brazier', 'The ash is warm. Nobody has been here for a century.', 'Bones in the ash, and a button from the town guard.', 'o'],
    ['a faded mural', 'A king, a feast, and something under the table.', 'Every guest at the feast has been given the same face.', 'w'],
    ['a book of the dead', 'Chained to its stand, in case it gets ideas.', 'The last entry is dated tomorrow.', 'w'],
    ['an iron bell', 'A sign says "Do not ring". The rope is well worn.', 'The clapper has been wrapped in cloth, by somebody sensible.', 'o'],
  ],
  'cave': [
    ['a pile of bones', 'Picked clean and stacked. A tidy eater.', 'One of the bones has been carved into a flute.', 'w'],
    ['a glowing fungus', 'It pulses when you talk. It seems to prefer gossip.', 'Something has been harvesting it, with a knife.', 'w'],
    ['an old campfire', 'Four bedrolls. Three have been rolled up.', 'A journal: "Day 6. Did not hear it again. Too quiet."', 'o'],
    ['a stone like a throne', 'Water made it. Somebody else has been sitting in it.', 'There are claw marks on both arm rests, at a relaxed angle.', 'o'],
    ['a cave painting', 'Hunters, a beast, then fewer hunters.', 'In the last picture the beast is wearing the hat.', 'w'],
    ['a still pool', 'So clear that you look twice. The second time you look older.', 'Blind fish circle something square on the bottom.', 'o'],
    ['a cluster of crystals', 'They hum one note, slightly flat.', 'Behind them someone has hidden a pickaxe with a broken heart carved in it.', 'w'],
    ['a rock fall', 'A hand sticks out. It is a glove. It is only a glove.', 'The rocks were pushed, not fallen.', 'w'],
    ['a dripping stalactite', 'Ten thousand years of work, and it missed the bucket.', 'The bucket belongs to somebody, and it is nearly full.', 'o'],
  ],
  'mine': [
    ['a tipped mine cart', 'The brake is on. A bit late.', 'Its load is slate, painted gold. An investor cried here.', 'o'],
    ['a rack of pickaxes', 'One is missing. So is one miner.', 'A shift list, with the same name crossed out on three days.', 'w'],
    ['a canary cage', 'The door is open. The canary was smart.', 'A tiny feather and a tiny resignation letter.', 'w'],
    ['a powder keg', '"Do not smoke", says the half-burnt sign.', 'It is full of sand. Somebody sold the powder.', 'w'],
    ['a sagging prop', 'It creaks when you look at it. Look elsewhere.', 'Carved into the wood: "Dig no deeper. Signed, everybody."', 'w'],
    ['a foreman\'s stool', 'It has a cushion. The foreman had enemies.', 'Under the cushion: a list of the enemies.', 'o'],
    ['a glinting vein', 'Fool\'s gold. It has worked on better fools.', 'The scrapes around it were made by claws, not tools.', 'w'],
    ['a miner\'s shrine', 'A candle stub and a very small helmet.', 'The offerings stop in the week that the digging broke through.', 'w'],
    ['a winch', 'The cable goes down. Something down there pulls back.', 'The counter says forty went down. It says thirty-eight came up.', 'o'],
  ],
  'farm': [
    ['a scarecrow', 'It is better dressed than most of you.', 'The pockets hold seed, string and a letter to another scarecrow.', 'o'],
    ['a plough', 'Left in the middle of a furrow, and in the middle of a word.', 'The blade has been sharpened for something other than soil.', 'o'],
    ['a beehive', 'It hums one note, and means it.', 'Behind the combs somebody keeps a tin, and a great deal of courage.', 'o'],
    ['a water trough', 'Green at the edges, and something has been drinking from it.', 'The bottom is paved with lost horseshoes.', 'w'],
    ['a prize pumpkin', 'It has a ribbon and a small fence of its own.', 'It is hollow, and has been for some time.', 'o'],
    ['a pitchfork in a post', 'Thrown, by the look of it, and thrown well.', 'The notches in the post are a tally. It is a long one.', 'w'],
    ['a milk churn', 'Full yesterday. Cheese tomorrow.', 'The lid has a false top, with a smuggler\'s price list under it.', 'w'],
    ['a dog house', 'The name over the door is "Lord Biscuit".', 'Under the blanket lie eleven left shoes.', 'w'],
    ['an almanac on a nail', 'It promises rain, and has been right once.', 'One day next month is ringed in red, with no reason given.', 'w'],
  ],
  'forest': [
    ['a hollow oak', 'Big enough for a bear, or for one brave idiot.', 'An owl has filed its regrets in here, as pellets.', 'o'],
    ['a ring of mushrooms', 'Neat, round, and clearly expecting guests.', 'There are very small dancing shoes in the moss.', 'o'],
    ['a forgotten grave', '"He said it was a friendly bear."', 'The earth has been dug over, and more than once.', 'o'],
    ['a hunter\'s snare', 'Sprung. It caught a hunter\'s hat.', 'The knot is one that only soldiers use.', 'o'],
    ['a standing stone', 'Old runes. Older moss. Fresh graffiti.', 'The runes say "This way up."', 'o'],
    ['a fallen tree', 'If it made a sound, nobody is left to say so.', 'It did not fall. There are teeth marks all around the trunk.', 'o'],
    ['an old well', 'No house, no road, only a well. That is normal.', 'Somebody has let down a rope with knots in it.', 'o'],
    ['a woodcutter\'s stump', 'The axe is still in it. Everybody has had a go.', 'The rings of the tree stop at one bad year, and so does the woodcutter\'s diary.', 'o'],
    ['a beehive', 'They know that you are here. They are voting.', 'The honey is black and smells of thunder.', 'o'],
  ],
  'desert': [
    ['a half-buried statue', 'Two vast feet and a boast.', 'The boast has a spelling mistake. Someone was surely executed.', 'o'],
    ['a camel skeleton', 'Still looks annoyed.', 'The saddle was cut, and not worn through.', 'o'],
    ['a dry well', 'You drop a stone. It never quite arrives.', 'There are handholds, and the lowest are the newest.', 'o'],
    ['a lost caravan wagon', 'Sand to the axles, and a sign: "Shortcuts R Us".', 'The driver\'s map is upside down.', 'o'],
    ['a sun-bleached tent', 'One pole, no owner, excellent airflow.', 'A water skin, with the word "poison?" and that question mark.', 'o'],
    ['a stone sundial', 'It is late. It has been late for centuries.', 'The shadow does not point where the sun says it should.', 'o'],
    ['a vulture\'s perch', 'The vulture has gone. It left a list, probably.', 'It has collected rings, from fingers of several sizes.', 'o'],
    ['a buried pillar', 'Only the top shows. It goes down a long way.', 'The carvings show this place with trees, and with something in the trees.', 'o'],
    ['a glassy patch of sand', 'Lightning did this. Or somebody with a grudge.', 'There is an outline in the glass, with its arms up.', 'o'],
  ],
  'swamp': [
    ['a sunken boat', 'The name on it is "Unsinkable II".', 'Unsinkable I is underneath it.', 'r'],
    ['a witch\'s post', 'Skulls, ribbons and a "no visitors" sign.', 'The ribbons are bookmarks. Each skull has a name tag.', 'o'],
    ['a rotten jetty', 'Three planks good, one plank very bad.', 'Marks on a post show the water rising, a hand each year.', 'r'],
    ['a dead willow', 'It leans over as if it is listening.', 'Dozens of teeth hang in the branches, on red thread.', 'o'],
    ['a fisher\'s basket', 'Whatever was in it opened it from the inside.', 'The eel left a skin as long as a horse.', 'r'],
    ['a sunken grave', 'The headstone says "Not here". Helpful.', 'The box floats up at high water. It is empty this week.', 'o'],
    ['a bubbling pool', 'It burps. Nobody apologises.', 'Between two bubbles you can see a paved floor.', 'r'],
    ['a frog idol', 'Fat, smug, and freshly dusted.', 'Something wet has been leaving it flies.', 'o'],
    ['a crooked signpost', 'All four arms say "Out".', 'Somebody has turned it. The post is loose in its hole.', 'o'],
  ],
  'coast': [
    ['a wrecked rowing boat', 'A hole in the floor, and a cup to bail with.', 'The hole was made with a drill.', 'o'],
    ['a tide pool', 'Tiny crabs hold a tiny war.', 'The crabs are fighting over a wedding ring made of tin.', 'r'],
    ['a ship\'s figurehead', 'She has seen worse than you.', 'Her crew cut their names into her back. Two are fresh.', 'o'],
    ['a message in a bottle', 'It says "Help". It is not dated.', 'On the back: "Never mind."', 'r'],
    ['a heap of driftwood', 'Sorted, stacked, and salted against damp.', 'It is a signal fire, ready to be lit.', 'o'],
    ['a sailor\'s grave', '"Gone fishing."', 'The oar that marks it is newer than the grave.', 'o'],
    ['a rusted anchor', 'Far too big for any ship that ever came here.', 'The chain goes into the rock and not into the sea.', 'o'],
    ['a gull colony', 'They have opinions and they have aim.', 'Among the nests: a spyglass, in use as a perch.', 'o'],
    ['a lobster trap', 'Empty, with a rude claw print.', 'It holds a sealed jar, and the seal is a smuggler\'s.', 'r'],
  ],
  'ruined-keep': [
    ['a broken throne', 'Two legs left. It ruled for longer than the king did.', 'Beneath the seat, in a child\'s hand: "Mine next."', 'w'],
    ['a suit of armour', 'Empty. You check twice. Still empty.', 'A mouse family has lived in the helmet for generations. They have a crest.', 'w'],
    ['a torn tapestry', 'A glorious battle. The torn part is who won.', 'The stitching on the back tells it the other way round.', 'w'],
    ['a cold forge', 'The last sword is still on the anvil, half finished.', 'The smith was making a key.', 'w'],
    ['a fallen chandelier', 'It landed on somebody important, judging by the shoes.', 'The chain was unhooked.', 'o'],
    ['a castle well', 'Handy in a siege. Less so with that smell.', 'Halfway down, there is an iron ring in the wall.', 'o'],
    ['a weapon rack', 'Everything good is gone. One spoon remains.', 'The spoon is sharpened.', 'w'],
    ['a war table', 'Small lead soldiers, all facing the exit.', 'The plan was a good one. It needed one more day.', 'o'],
    ['a family portrait', 'Six faces, five smiles.', 'The sixth has been painted over and then painted back.', 'w'],
  ],
  'cellar': [
    ['a wine rack', 'All the good years have been drunk.', 'One bottle is glued to the rack.', 'w'],
    ['a shelf of preserves', 'Pickles, plums, and one jar that is looking back.', 'The label on that one says "Uncle".', 'w'],
    ['a coal heap', 'Black, dusty, and lately walked upon.', 'The footprints go in. They do not come out.', 'w'],
    ['a washtub', 'The water is pink. Somebody mixed the colours.', 'It was not a colour.', 'o'],
    ['a stack of old chairs', 'Too broken to use, too good to burn. So here they wait.', 'Every one of them is missing the same leg.', 'w'],
    ['a rat trap', 'It has caught a smaller rat trap.', 'The cheese is wood. Hard times.', 'w'],
    ['a dusty trunk', 'Moths hold the lease.', 'Theatre costumes, among them a very good fake beard.', 'w'],
    ['a butcher\'s hook', 'Clean. Suspiciously clean.', 'The beam above it is scored with tally marks.', 'o'],
    ['a boiler', 'It grumbles like a landlord.', 'Somebody has been feeding it account books.', 'w'],
  ],
  'upper-floor': [
    ['a four-poster bed', 'The curtains are drawn. Something snores, or the pipes do.', 'It is the pipes. Under the pillow is a knife all the same.', 'w'],
    ['a tall mirror', 'Your reflection looks more tired than you feel.', 'It is a beat late.', 'w'],
    ['a writing desk', 'A letter begins "My dearest" and then gives up.', 'There are nineteen earlier tries in the drawer, to nineteen people.', 'w'],
    ['a wardrobe', 'It leads to coats. Only coats. You check.', 'The heel marks at the back say that someone hid here for some time.', 'w'],
    ['a bookcase', 'Forty volumes of sermons, unread, and one book with a cracked spine.', 'The well-read one is "Poisons for the Busy Host".', 'w'],
    ['a chamber pot', 'Occupied.', 'You looked. There is nothing. You will always have looked.', 'w'],
    ['a rocking chair', 'It is still rocking.', 'A thread is tied to the leg, and it runs under the door.', 'o'],
    ['a grandfather clock', 'It stopped at the moment he did. Grandfather, that is.', 'The weights have been swapped for sandbags.', 'w'],
    ['a sewing dummy', 'It wears a dress and a disappointed air.', 'The pins are in the shape of a constellation, or of a grudge.', 'o'],
  ],
};
/** The most a map holds. */
export const FEATS_MAX = 20;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '';
const looks = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, n]) => /^c:.{1,38}$/.test(k) && Number.isInteger(n)).slice(0, 12));
/** What everybody may know of one, checked: {id, x, y, name, text, by?: who has looked it over, told?: what that showed, hunch?: [x, y], about where that says to search (MD-236)}; null when it is no feature of that map. */
export function plainFeat(f, m) {
  if (!f || typeof f !== 'object') return null; const id = str(f.id, 20), name = str(f.name, 40), at = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  return id && name && at(f.x, m.w) && at(f.y, m.h) ? { id, x: f.x, y: f.y, ...(f.who === true ? { who: true, ...(str(f.kind, 40) ? { kind: str(f.kind, 40), ...(f.wary === true ? { wary: true } : {}) } : {}), ...beastPart(f) } : {}), name, text: str(f.text, 140), ...tradePart(f), ...(Object.keys(looks(f.by)).length ? { by: looks(f.by) } : {}), ...(str(f.told, 220) ? { told: str(f.told, 220) } : {}), ...(Array.isArray(f.hunch) && at(f.hunch[0], m.w) && at(f.hunch[1], m.h) ? { hunch: [f.hunch[0], f.hunch[1]] } : {}) } : null;
}
/** The part of the DM's record of a map that holds them, whole and checked (`out`: the party has seen it); nothing when there are none. */
export function featPart(j, m = j) {
  const list = (Array.isArray(j && j.feats) ? j.feats : []).slice(0, FEATS_MAX).map(f => { const p = plainFeat(f, m); if (!p) return null; const h = f.hides && typeof f.hides === 'object' ? f.hides : null;
    return { ...p, dc: Math.max(5, Math.min(25, f.dc | 0)), ...(p.who && str(f.wants, 120) ? { wants: str(f.wants, 120) } : {}), ...(h ? { hides: { text: str(h.text, 160), ...(h.loot ? { loot: str(h.loot, 60) } : {}), ...(/^\d+,\d+$/.test(h.door) ? { door: h.door } : {}), ...(/^\d+,\d+$/.test(h.clue) ? { clue: h.clue } : {}) } } : {}), ...(f.out === true ? { out: true } : {}), ...(p.kind ? foePart(f.foe) : {}) }; }).filter(Boolean);
  return list.length ? { feats: list } : {};
}

const LEAST = 2, MOST = 10, PER = 60;
/** How many for that much floor. */
export const countFor = floor => Math.max(LEAST, Math.min(MOST, Math.round(floor / PER)));

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], isDoor = k => k === 'D' || k === 'L' || k === 'O', apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The squares where something may stand, each with what is around it: dry ground one can walk to, off the ways in and out, not in or before a door, not in a passage one square wide. */
export function spotsFor(m) {
  const e = m.entries[0], secret = m.secret || [], shut = new Set(secret), got = reach(m, e.x, e.y, secret), out = [];
  for (const i of got) {
    const x = i % m.w, y = Math.floor(i / m.w), k = m.cells[i]; if (!'odht'.includes(k) || m.entries.some(w => apart(w, { x, y }) < 2)) continue;
    const near = SIDES.map(([dx, dy]) => kindAt(m, x + dx, y + dy)), wall = n => n === 's', cover = k === 'h' || k === 't';
    if (SIDES.some(([dx, dy], j) => isDoor(near[j]) && !shut.has(`${x + dx},${y + dy}`))) continue;
    if (wall(near[0]) && wall(near[1]) || wall(near[2]) && wall(near[3])) continue;
    out.push({ x, y, wall: cover || near.some(wall), open: !cover && !near.some(wall), wet: near.includes('w') });
  }
  return out;
}
const FITS = { w: s => s.wall, o: s => s.open, r: s => s.wet };

/** The features of a map: [{id, x, y, name, text, dc, hides?}]. `m` = {w, h, cells, entries, secret}; `danger` 0 (easy) to 5 (doomed) moves the DC between 10 and 15; `levels` and `tough` size the prizes (treasure.js); `taken` = squares in use ([{x, y}]).
    hides = {text} and, for some, `loot` (a small prize) or `door` ('x,y', a secret door of this map). About one in three hides something: half of those a sentence, a third a prize, the rest a door. */
export function featuresFor({ map: m, place, rng = Math.random, danger = 2, taken = [], levels = [1], tough , coin, hidden = true}) {   // hidden: may one of them give a hidden door away outright? Not where the map's hint is a clue of its own (MD-236)
  const rows = FEATURES[place]; if (!rows || !m.entries || !m.entries[0]) return [];
  const pick = l => l[Math.floor(rng() * l.length)], used = [...taken], out = [], left = [...rows], doors = hidden ? [...(m.secret || [])] : [];
  const floor = m.cells.filter(k => 'odhtw'.includes(k)).length, spots = spotsFor(m), want = Math.min(countFor(floor), rows.length);
  while (out.length < want && left.length) {
    const [name, text, found, at] = left.splice(Math.floor(rng() * left.length), 1)[0];
    const free = spots.filter(s => used.every(u => apart(u, s) >= 1) && out.every(f => apart(f, s) >= 3)); if (!free.length) break;
    const fit = free.filter(FITS[at]), spot = pick(fit.length ? fit : free), f = { id: 'f' + (out.length + 1), x: spot.x, y: spot.y, name, text, dc: Math.max(10, Math.min(15, 9 + Math.round(danger) + Math.floor(rng() * 3))) };
    if (rng() < 1 / 3) {
      const n = rng(), door = n >= 5 / 6 && doors.shift();
      f.hides = { text: found, ...(n >= 1 / 2 && n < 5 / 6 ? { loot: anyPrize({ levels, tough, coin, less: true }, rng) } : door ? { door } : {}) };
    }
    out.push(f);
  }
  return out;
}
