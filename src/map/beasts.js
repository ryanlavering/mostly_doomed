/* MD-253 (owner, 2026-12-31: "we should definitely add familiars, tamable wild, farm, and wild animals to the game"), step 1: animals that live in a place and want nothing from anybody. Pure (no DOM): the caller gives the dice.
   An animal is one of the features of a place (features.js) with `who` and a public `beast`: a row of BEASTS. No initiative, no red ring, no health bar. What it does when somebody comes near:
     stay: it does not mind; scatter: it hops out of the way; run: it is off, and leaves the map the second time; warn: it says so first, then it can come to a fight.
   Only those that warn have a `kind` (the creature in the monster list) and a `foe` for the DM's device alone, like a guest of a tavern (patrons.js, table/brawl.js): nobody gets experience for a hen. */
/** name, many: of more than one, way, n: [fewest, most] of them, call: the noise it makes, looks: what anybody sees, won: what it does for who wins it over, dc: of that; kinds: the creature it is, by the name each rule set has for it; pic: whose picture it has (tokenpic.js, emoji.js), if not its own. */
export const BEASTS = {
  hen: { name: 'a hen', many: 'hens', pic: 'cockatrice', way: 'scatter', n: [2, 3], dc: 8, call: 'Bawk?', looks: ['It walks like a landlord.', 'It has lost something, and suspects you.', 'One eye for the floor, one for you.'], won: 'It sits down on a boot and stays there for a while.' },
  goat: { name: 'a goat', many: 'goats', way: 'stay', n: [1, 2], dc: 9, call: 'Meh.', looks: ['It is eating a notice that says "Do not feed the goat".', 'It looks at you, then at your hat.', 'Half a rope hangs from its collar. The other half was lunch.'], won: 'It leans against a leg and eats only one button.' },
  sheep: { name: 'a sheep', many: 'sheep', way: 'scatter', n: [2, 3], dc: 8, call: 'Baa.', looks: ['It waits for somebody else to decide.', 'There are burrs in its wool, and one spoon.', 'It chews. It has always chewed.'], won: 'It follows for three steps, then forgets why.' },
  mule: { name: 'a mule', many: 'mules', way: 'stay', n: [1, 1], dc: 11, call: 'Hee. No.', looks: ['It has made up its mind. Nobody knows about what.', 'Its packs are empty and it means to keep them so.', 'It is standing exactly where it wants to stand.'], won: 'It rests its chin on a shoulder. It is a heavy chin.' },
  cat: { name: 'a cat', many: 'cats', way: 'stay', n: [1, 1], dc: 12, call: 'Mrow.', looks: ['It was here first, and you should know that.', 'It is asleep, except for one eye.', 'It is washing, and does not want to discuss it.'], won: 'It allows one stroke. Two would be forward.' },
  dog: { name: 'a dog', many: 'dogs', way: 'stay', n: [1, 1], dc: 8, call: 'Woof!', looks: ['Its tail has started without it.', 'It carries a stick far too long for the door.', 'It has one ear up and one ear down.'], won: 'It rolls over. This is the best day of its life.' },
  camel: { name: 'a camel', many: 'camels', way: 'stay', n: [1, 2], dc: 12, call: 'Hrrrnk.', looks: ['It looks down on you, and not only because it is tall.', 'It is chewing something it has chewed before.', 'Somebody has tied a little bell to it. It hates the little bell.'], won: 'It does not spit. From a camel that is a compliment.' },
  rats: { name: 'a fat rat', many: 'fat rats', pic: 'rat', way: 'run', n: [1, 2], dc: 13, call: 'Squeak.', looks: ['It is carrying a whole crust, and looks proud.', 'It sits up and washes its whiskers.'], won: 'It takes a crumb from a hand, with both of its own.' },
  deer: { name: 'a deer', many: 'deer', way: 'run', n: [1, 2], dc: 14, call: 'Snff?', looks: ['It has stopped chewing. It has heard something.', 'It stands very still, and hopes that counts as hidden.', 'All legs and ears.'], won: 'It takes a step nearer, and blows warm air into a hand.' },
  owl: { name: 'an owl', many: 'owls', way: 'run', n: [1, 1], dc: 14, call: 'Who?', looks: ['It turns its head all the way round to look at you twice.', 'It seems to be marking your homework.'], won: 'It closes one eye, slowly. You have been approved.' },
  raven: { name: 'a raven', many: 'ravens', way: 'run', n: [1, 3], dc: 12, call: 'Kraa!', looks: ['It is waiting. It has time.', 'It has found a button, and is thinking it over.'], won: 'It leaves a button on a boot. It was a good button.' },
  gull: { name: 'a gull', many: 'gulls', pic: 'eagle', way: 'run', n: [2, 3], dc: 13, call: 'Mine!', looks: ['It has eyes only for your rations.', 'It stands on one leg, to save the other for later.'], won: 'It takes half a biscuit, and gives back a quarter.' },
  frog: { name: 'a frog', many: 'frogs', way: 'scatter', n: [2, 3], dc: 10, call: 'Brrp.', looks: ['It is damp, and at peace.', 'It is nobody\'s prince.'], won: 'It sits in an open palm, and is a little cold.' },
  crab: { name: 'a crab', many: 'crabs', way: 'scatter', n: [2, 3], dc: 11, call: 'Click.', looks: ['It walks past you, sideways, without a word.', 'It has raised one claw. It may be a greeting.'], won: 'It taps a finger with one claw, quite gently.' },
  lizard: { name: 'a lizard', many: 'lizards', way: 'scatter', n: [1, 2], dc: 12, call: 'Tss.', looks: ['It is doing nothing, and doing it well.', 'It has been sunning itself since the last dynasty.'], won: 'It climbs onto a sleeve, for the warmth.' },
  boar: { name: 'a boar', many: 'boars', way: 'warn', n: [1, 1], dc: 13, call: 'Hrumph!', kinds: ['Boar'], looks: ['It has dug up half the ground here, and is not done.', 'There is a broken arrow in its hide. It does not seem to mind.'], warns: ['It lowers its head and scrapes the ground.', 'It snorts, and turns its tusks this way.'], won: 'It grunts, and goes back to its roots.' },
  bear: { name: 'a black bear', many: 'black bears', way: 'warn', n: [1, 1], dc: 14, call: 'Grrrmf.', kinds: ['Black Bear', 'Grizzly Bear'], looks: ['It is scratching its back on something, and it is a good back.', 'There is honey on its nose, and a bee that has given up.'], warns: ['It gets up on its hind legs, and goes on getting up.', 'It clacks its teeth and blows.'], won: 'It sniffs at an open hand, sighs, and sits down.' },
  badger: { name: 'a badger', many: 'badgers', way: 'warn', n: [1, 1], dc: 13, call: 'Hsss!', kinds: ['Giant Badger'], looks: ['It is the size of a dog and has the temper of two.', 'It is digging, and throws the earth at whoever asks.'], warns: ['All its hair stands up. It was wide before.', 'It shows a great many teeth for its size.'], won: 'It lets go of its temper, and digs on.' },
};
/** Step 2: what each is good for once it belongs to somebody (table/pets.js), and what it costs in copper where farm animals are sold; without a price it is a wild one, except a cat, which nobody owns. */
export const KEEP = {
  hen: { use: 'watch', cp: 2 }, goat: { use: 'help', cp: 100 }, sheep: { use: 'watch', cp: 200 }, mule: { use: 'carry', cp: 800 }, cat: { use: 'watch' }, dog: { use: 'help', cp: 2500 }, camel: { use: 'carry', cp: 5000 }, rats: { use: 'watch' }, deer: { use: 'watch' },
  owl: { use: 'watch' }, raven: { use: 'watch' }, gull: { use: 'watch' }, frog: { use: 'watch' }, crab: { use: 'help' }, lizard: { use: 'watch' }, boar: { use: 'help' }, bear: { use: 'help' }, badger: { use: 'help' },
};
/** Who lives where. The cellars and sewers have rats enough on the monster side; these are the peaceful ones. */
export const HOMES = {
  'warehouse': ['cat', 'rats'], 'tavern': ['cat', 'dog'], 'street-market': ['hen', 'hen', 'goat', 'mule', 'dog', 'cat', 'sheep'], 'sewer': ['rats', 'frog'], 'crypt': ['raven', 'cat'], 'cave': ['bear', 'lizard'], 'mine': ['mule', 'rats'],
  'forest': ['deer', 'deer', 'boar', 'owl', 'badger', 'bear'], 'desert': ['camel', 'lizard'], 'swamp': ['frog', 'frog', 'boar'], 'coast': ['gull', 'crab', 'goat'], 'ruined-keep': ['raven', 'goat', 'sheep', 'hen'], 'cellar': ['cat', 'rats'], 'upper-floor': ['cat'], 'farm': ['sheep', 'goat', 'mule'],
};
/** MD-277: a farm always has livestock, in the paddock, and some of these about the yard. */
export const YARD = ['hen', 'hen', 'dog', 'cat'];
/** How often a place has any: where nobody wants a fight, out of doors, inside. */
export const ODDS = { stop: .8, out: .5, in: .3 };
/** How near somebody comes before it does something, in squares; how far it gets in one go. */
export const NEAR = { scatter: 1, run: 3, warn: 2, stay: 0 }, FAR = { scatter: 3, run: 7 };

export const isBeast = f => !!f && typeof f.beast === 'string' && Object.hasOwn(BEASTS, f.beast);
/** The public part of a feature that is an animal, checked. `ran`: it has run once already, the next time it is gone; `cp`: it is for sale. */
export const beastPart = f => isBeast(f) && f.who === true ? { beast: f.beast, ...(f.ran === true ? { ran: true } : {}), ...(Number.isInteger(f.cp) && f.cp > 0 && f.cp <= 100000 ? { cp: f.cp } : {}) } : {};
/** "a hen" -> "the hen". */
export const theBeast = f => f.name.replace(/^an? /, 'the ');
const pick = (rng, l) => l[Math.floor(rng() * l.length)];
export const beastWarns = (beast, rng) => pick(rng, BEASTS[beast].warns || [BEASTS[beast].looks[0]]);
/** Those who know animals do not frighten them. */
export const gentle = cls => /druid|ranger/i.test(String(cls || ''));
/** "a hen", "a hen", "an old well" -> "two hens", "an old well". */
export function inWords(feats) {
  const out = [], n = new Map(); for (const f of feats) { if (!isBeast(f)) { out.push(f.name); continue; } if (!n.has(f.beast)) { n.set(f.beast, [0, out.length, f.name]); out.push(''); } n.get(f.beast)[0]++; }
  for (const [b, [k, i, name]] of n) out[i] = k > 1 ? `${['two', 'three', 'four', 'five'][k - 2] || k} ${BEASTS[b].many}` : name; return out;
}
