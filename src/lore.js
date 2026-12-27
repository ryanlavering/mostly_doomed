// A line or two about each monster in the game's own words, for the Book. One entry a line: name|words. The longest name found in the monster's own wins ("Giant Rat" before "Rat"). Nothing here gives a number away.
const LORE = `
aboleth|A fish the size of a cart with a memory older than the gods. It wants you to serve it, and it can ask from inside your head.
deva|A winged messenger from somewhere better. Polite, patient, and still carrying a mace.
planetar|A general among angels. It knows when you lie, which makes small talk hard.
solar|The top of the ladder. If one is cross with you, the matter has been discussed at length elsewhere.
animated armor|A suit of armour with nobody in it. It stands very still until you have walked past.
animated broom|Somebody enchanted the cleaning and then stopped paying attention. It sweeps, and you are in the way.
animated statue|Stone that was told to guard something. It is slow, hard and has all the time in the world.
flying sword|A sword that no longer needs a swordsman. It hangs on the wall until it does not.
rug of smothering|A handsome rug. Wipe your feet elsewhere: it rolls up with you inside.
ankheg|A burrowing insect as long as a wagon that spits acid. Farmers know it by the cows that are missing.
azer|A dwarf made of bronze with a beard of fire. Proud of its work, and hot to the touch.
basilisk|An eight-legged lizard whose look turns flesh to stone. The garden of lifelike statues is the hint.
behir|A long blue serpent with too many legs and lightning in its throat. It swallows first.
bugbear|A big, hairy, quiet cousin of the goblins. It prefers to hit you once, hard, from behind a door.
bulette|A shark that swims through earth. When the ground bulges towards you, stand on a rock.
centaur|Half horse, half archer, wholly opinionated about whose forest this is.
chimera|A lion, a goat and a dragon that share one body and one bad temper.
chuul|An armoured lobster as tall as a door. It smells magic, and its tentacles numb what the claws hold.
cloaker|It looks like a cloak hanging in a dark cave. Nobody hangs cloaks in dark caves.
cockatrice|An ugly mix of chicken and lizard. Laugh, get pecked, turn to stone.
couatl|A feathered serpent that guards something sacred and has waited a very long time for the right people. Perhaps not you.
darkmantle|A small squid of the ceiling. It drops on your head and brings its own darkness.
balor|A demon as tall as a house with a whip, a sword and fire all over. It explodes when it dies, out of spite.
dretch|The bottom of the demon heap: squat, stupid and foul to smell. They come in crowds.
glabrezu|A demon that would rather tempt you than kill you, and has pincers in case you say no.
hezrou|A toad-like demon foot soldier. The stench arrives first.
marilith|Six arms, six swords and a snake's body. A demon that commands armies and does its own fencing.
nalfeshnee|A bloated demon with silly little wings and a clever, greedy mind. Nobody laughs twice.
quasit|A tiny demon that turns invisible, bites and giggles. It serves a wizard until the wizard slips.
vrock|A demon vulture that shrieks, sheds spores and dances when there are more of them.
barbed devil|A devil covered in spikes that guards things. Wrestling it is a poor plan.
bearded devil|A foot soldier of the hells whose beard bites. Its glaive leaves wounds that do not close.
bone devil|A tall, skeletal overseer with a scorpion's tail. It enjoys rank, and pulling it.
chain devil|It wears chains and nothing else, and they move by themselves. It takes pride in its work.
erinyes|A fallen angel with a longbow. Beautiful, exact, and there on business.
horned devil|Heavy infantry with wings. It does as it is told, and it has been told about you.
ice devil|An insect of frost with a spear and a plan. It walls you in before it begins.
imp|A small red devil that turns invisible and offers contracts. Do not sign.
lemure|What is left of a soul after the hells have finished with it. It shuffles forward because it was pushed.
pit fiend|A lord of the hells. It has read the contract, and you have not.
plesiosaurus|A long-necked reptile of the sea. It does not hate you; you are simply the size of a fish.
triceratops|Three horns, a bony collar and short sight. Whatever moves gets charged.
tyrannosaurus rex|The loudest thing in the jungle. If you can read this, run.
doppelganger|It can look like anyone, for instance the friend who went to look for firewood.
dragon wyrmling|A dragon fresh from the egg: the size of a pony, with the pride of an emperor and breath to match.
young dragon|Old enough to have a hoard, young enough to count it every night. It breathes, bites and flies away when it pleases.
adult dragon|A dragon in its prime, in a lair that takes its side. It has heard of you, or will say so.
ancient dragon|Centuries of cunning in a body like a cathedral. Kings pay it to stay asleep.
dragon turtle|An island that breathes steam. It sinks ships for the cargo and likes to be paid in advance.
drider|A dark elf from the waist up and a giant spider below. Its goddess was not pleased with it, and it takes that out on you.
dryad|The spirit of one tree. Charming, in every sense, and very clear on the subject of axes.
duergar|Grey dwarves from the deep who grow to twice their size, vanish, and never forget a debt.
air elemental|A storm with a will. It picks you up, spins you round and puts you down somewhere hard.
earth elemental|A walking landslide. It comes through the wall without making a hole in it.
fire elemental|A flame that wants to be a bigger flame. You look flammable.
water elemental|A wave that stands up. It drowns people on dry land.
drow|Elves of the lightless deep. Poisoned bolts, spiders on the banner, and a dislike of daylight.
ettercap|A hunched thing that herds spiders and spins webs of its own. The forest around it is very quiet.
ettin|A giant with two heads that do not get along. One of them is always awake.
shrieker|A mushroom as tall as you are that screams when somebody comes near. It means no harm. What it wakes does.
violet fungus|It looks like the harmless screaming mushroom next to it. It is the other one.
gargoyle|A stone horror that perches on the roof for years. The guidebook says it is decoration.
djinni|A noble of the air, generous to flatterers and quick to storm off as an actual storm.
efreeti|A lord of fire who keeps servants and a very long list of insults to be avenged.
ghost|Somebody who died with business unfinished. It may take your body to finish it.
ghast|A ghoul with brains, and a smell that empties a room. It leads the others to dinner.
ghoul|It eats the dead and is not strict about it. One scratch of the claws and you cannot move.
cloud giant|A giant with taste, a castle and a purse full of rocks to throw.
fire giant|A smith the size of a tower. Disciplined, armoured and proud of the sword.
frost giant|A raider from the ice who respects strength and nothing else.
hill giant|Big, hungry and not bright. It eats what fits in its mouth.
stone giant|Calm, grey and fond of art. It throws boulders the way others throw a ball.
storm giant|A hermit who reads the weather and writes some of it.
gibbering mouther|A puddle of eyes and mouths that all talk at once. Listening costs you your wits, standing near it your feet.
gnoll|A hyena that walks upright and is never full. One kill sends it straight on to the next.
gnome, deep|A small, careful miner of the deep who has seen you long before you have seen it.
goblin|Small, mean and cowardly alone. They come in numbers, shoot from cover and slip away before you can answer.
goblin commando|A goblin that has been promoted for surviving. It carries more blades than sense.
goblin dog|A mangy, hairless rat of a hound that goblins ride. You will itch afterwards.
clay golem|A figure of clay that obeys to the letter, until it stops obeying. Its blows do not heal easily.
flesh golem|Parts of several people, sewn together with great care and poor judgement. Lightning does it good.
iron golem|A knight-shaped furnace. It breathes poison, and most spells slide off.
stone golem|A statue with orders. It slows you down, then catches up.
gorgon|An iron bull that breathes a green cloud. Those who breathe it in are garden ornaments.
grick|A worm with a beak, the colour of the rock it waits on. Ordinary blades hardly mark it.
griffon|Half lion, half eagle, fond of horses. Not in the way you hope.
grimlock|Blind people of the deep who hunt by smell and sound. Your lamp only helps you.
green hag|An old woman in the swamp who offers help. The price comes later, and it is the thing you love.
night hag|She rides your dreams until you are too tired to live, then keeps your soul in a bag.
sea hag|So ugly that looking at her can kill. She works on it.
half--red dragon veteran|An old soldier with a dragon in the family. The breath is real, the temper too.
harpy|She sings and you walk towards her, off the cliff if necessary. Stop your ears.
hell hound|A black dog with coals for eyes and fire in its belly. It hunts in packs and never lets go of a scent.
hippogriff|Front of an eagle, back of a horse. It can be ridden by whoever raised it.
hobgoblin|A goblin with discipline: polished armour, shields locked, and much more dangerous next to a comrade.
homunculus|A wizard's little errand-runner. What it sees, the wizard knows.
hydra|Cut off a head and two grow back. Bring fire.
invisible stalker|A hunter made of air that was called to do one job. Today it is you.
kobold|A little dragon-worshipper with a big opinion of traps. Harmless one by one, so they never come one by one.
kraken|The reason the charts end there. It pulls down fleets and the weather with them.
lamia|A lion's body, a charmer's face, and a ruined palace full of people who thought it a good idea to stay.
lich|A wizard who found dying inconvenient. The body can be broken; the soul is in a box somewhere else.
lizardfolk|Patient hunters of the swamp without malice. You are meat, and that is nothing personal.
werebear|A gruff loner who turns into a bear and mostly wants to be left in peace. Ordinary weapons do nothing.
wereboar|A bully with tusks and no patience. Ordinary weapons do nothing; silver does.
wererat|A sneak from the sewers who whispers, steals and bites. Ordinary weapons do nothing; silver does.
weretiger|A proud hunter who changes shape as others change coats. Ordinary weapons do nothing; silver does.
werewolf|By day a neighbour, by moon a wolf. Bring silver, and do not get bitten.
magmin|A small, cheerful lump of lava that sets things alight and pops when it dies.
manticore|A lion with a man's face, bat wings and a tail full of spikes to throw. It talks while it circles.
medusa|Snakes for hair and a look that turns you to stone. Fight with your eyes shut, or bring a mirror.
dust mephit|A spiteful little wind of grit. It bursts in your face when it dies.
ice mephit|A spiteful little icicle with wings. It bursts into shards when it dies.
magma mephit|A spiteful little drip of lava. It bursts when it dies, so do not stand close.
steam mephit|A spiteful little puff of steam. It bursts when it dies, so do not stand close.
merfolk|People of the water with spears and little interest in the dry.
merrow|What becomes of merfolk who found the wrong idol. They fish for swimmers, with a harpoon on a rope.
mimic|It looks like a chest. It is sticky, it has teeth, and it is delighted that you like chests.
minotaur|A bull on two legs in a maze it knows by heart. It charges straight, so do not be straight ahead.
minotaur skeleton|The bones of a minotaur. It has forgotten the maze, not the charge.
mummy|A king's servant who was told to stay. Its touch rots, its look freezes, and it burns very well.
mummy lord|The king in person. The curse on the door was his own wording.
guardian naga|A wise serpent with a holy charge. Leave what it guards, and you may leave as well.
spirit naga|A bitter serpent that hoards spells and grudges. It always comes back.
nightmare|A black horse with a burning mane. Its rider is worse.
ogre|As tall as a door and as clever as one. It hits very hard with whatever was lying around.
ogre glutton|An ogre that never stops eating. It has started to look at the cutlery holders.
oni|A shape-changing ogre with magic and manners. The kindly stranger who asked about your children.
black pudding|A heap of black slime that eats wood, metal and you. Cut it and you have two.
gelatinous cube|A clear jelly as wide as the corridor. The skeleton floating towards you is inside it.
gray ooze|It looks like wet stone. It eats armour first.
ochre jelly|A yellow slime that slides under doors. Blades and lightning only make more of it.
orc|Strong, loud and always running towards you. When hurt, more so.
orc commander|The orc the other orcs listen to. It got the job by asking nobody.
otyugh|It lives in the rubbish and eats it. You smelled it one room ago.
owlbear|A bear with the head of an owl and the character of neither. It is always angry.
pegasus|A white winged horse. Shy, wild, and a fine judge of character.
pseudodragon|A dragon the size of a cat, with a cat's opinion of you.
purple worm|The tunnel you are in was made by one. It may come back for you.
rakshasa|A tiger in silk with its hands on backwards. It lives well, lies well and laughs at weak spells.
remorhaz|A centipede of the ice so hot inside that weapons melt on it.
roc|A bird that carries off elephants. You would be a snack for the young.
roper|It looks like a pillar of rock in a cave, until six ropes come out of it.
rust monster|It means you no harm. It only wants your sword, your shield and your armour, to eat.
sahuagin|Sharks that walk and pray. Blood in the water makes them mad.
salamander|A snake of fire with a spear. It forges fine weapons, and tests them.
satyr|Horns, hooves, wine and a pipe. The party goes on until you drop.
shadow|A dark shape without a body that drains your strength. If it kills you, there are two.
shambling mound|A heap of rotting plants that eats what it rolls over. Lightning makes it stronger.
shield guardian|A big metal bodyguard bound to an amulet. Find who wears the amulet.
warhorse skeleton|A dead horse that was not allowed to stop.
skeletal champion|A dead warrior that kept its skill and its spite, if not its skin.
skeletal giant|A giant's bones, up again. Blunt things help; arrows whistle through.
skeleton|Bones in old armour that do as they were told long ago. Blunt weapons break them best.
specter|What is left when even the ghost has gone wrong. It hates the living and the light.
androsphinx|A lion with a man's face and a riddle for each of your faults. It roars three times.
gynosphinx|A lion with a woman's face, guarding knowledge. Answer the riddle or be the footnote.
sprite|A finger-long forest guard with tiny poisoned arrows. It can tell your heart by touching you.
stirge|A mosquito the size of a cat. It hangs on and drinks until it is full or you are empty.
succubus|A charming visitor who is no such thing. The kiss is the problem.
tarrasque|There is one. It eats cities. Nobody has the second half of a plan.
treant|A tree that has decided to do something about it. It wakes its neighbours.
troll|Long arms, bad breath, and wounds that close as you watch. Only fire or acid keeps it down.
forest troll|A troll of root and moss whose wounds close as you watch. Fire is still the answer.
unicorn|The forest's conscience, with a horn. It heals the good and runs through the rest.
vampire|A count with excellent manners and no reflection. Do not invite him in.
vampire spawn|Made by a vampire and owned by one. It is hungry, quick up walls, and afraid of the sun.
wight|A dead warlord who struck a bargain. It takes your life, and then your service.
will--o|A pretty light over the marsh. It leads you where people drown, then dines.
wraith|A hole in the shape of a person. What it kills gets up and follows.
wyvern|A dragon's stupid cousin with a poisoned sting. No talking, only diving.
xorn|A three-armed mouth that swims through rock and eats gold. It can smell your purse.
zombie|A corpse that did not get the message. Slow, dim, and it sometimes gets up from a blow that should have settled it.
plague zombie|A corpse with something catching. Slow and dim, so stay out of its arms.
zombie brute|A very large corpse. Slow and dim, but what it hits stays hit.
ogre zombie|An ogre that has died and not noticed. It has not become cleverer.
ape|Strong, curious and better at climbing than you. It throws things when upset.
giant ape|An ape as tall as a tower. It throws bigger things.
awakened shrub|A bush that somebody taught to think. Its first thought was about hedge clippers.
awakened tree|A tree that somebody taught to walk. It has old scores to settle.
axe beak|A tall running bird with a beak like an axe and brains like the handle.
baboon|Loud, toothy and never alone.
badger|Small, stubborn and at home in the dark. Do not corner it.
giant badger|A badger the size of a calf, and just as stubborn. It comes up through the floor.
bat|A flutter in the dark. It hears you perfectly well.
giant bat|A bat as big as a horse that hunts by sound. Your torch does not trouble it.
black bear|Shy unless hungry, hurt or near its cubs. It is usually one of those.
brown bear|Bigger than the black one, and climbing a tree only makes you the topping.
polar bear|White, silent and really very large. Nothing else on the ice makes tracks like that.
grizzly bear|A wall of fur and claws. When it rises up it is not to see better.
blink dog|A clever dog that is here, then there. It dislikes displacing cats and liars.
blood hawk|A red hawk that hunts in flocks and goes for the face.
boar|A pig with tusks and a grudge. It keeps coming after it should have dropped.
giant boar|A pig the size of a cart, with tusks and a grudge.
camel|It spits, it bites, it carries the water.
cat|It has seen the monster. It did not say anything.
constrictor snake|It hugs, and does not stop.
giant constrictor snake|Thirty feet of hug.
crab|Sideways, armoured, delicious.
giant crab|Sideways, armoured, and thinks you are delicious.
crocodile|A log with teeth. It holds on and rolls.
giant crocodile|A log with teeth, as long as the ferry. It was waiting for the ferry.
death dog|A two-headed hound of the wastes. Its bite festers.
deer|It would like to leave.
dire wolf|A wolf as high as your shoulder that never hunts alone. The one you see is not the one that bites.
horse|A horse. It is braver than most of the party.
warhorse|A horse that was taught to kick first. It wears armour better than you do.
orc veteran|An orc that has got old, which among orcs is the warning.
kobold scout|The kobold that knows where the traps are, because it put them there.
skeleton guard|Bones in old armour, still on duty. Blunt weapons break them best.
pony|A small horse with a large will.
mule|It goes where it likes, and carries a great deal when that is where you are going.
eagle|Sharp eyes, sharper talons.
giant eagle|A noble bird that talks, judges and sometimes carries.
elephant|Gentle until it is not. Then stand somewhere else.
elk|Antlers, dignity, and a short temper in autumn.
giant elk|A stag as tall as the trees it walks among. Few see one, fewer twice.
flying snake|A bright winged ribbon with a poisonous bite.
frog|It croaks. That is all.
giant frog|A frog that swallows halflings. Halflings know.
giant toad|A toad that swallows people, with poison for flavour.
giant centipede|As long as an arm, with far too many legs and a bite that leaves you limp.
giant fire beetle|A beetle with two glowing lumps. Miners use them as lamps.
giant fly|A fly to saddle.
giant ant|An ant as big as a dog. The others are behind it.
goat|It eats the map.
giant goat|It eats the map and butts the map-maker.
hyena|It laughs, circles, and waits until you stumble.
giant hyena|A hyena that need not wait.
jackal|Small, clever, and there for the leftovers.
lion|It lies in the grass, and its family lies in the rest of the grass.
lizard|It suns itself. It loses its tail and not its calm.
giant lizard|A lizard to ride or pull a cart. Below ground it walks on the ceiling.
mammoth|A hill of wool with tusks. It does not stop for things that are not hills.
mastiff|A big loyal dog with a better nose than yours. It knocks burglars over.
guard dog|Loyal, loud and between you and the door.
octopus|Eight arms, three hearts, no patience for divers.
giant octopus|Eight arms, each longer than you, and a cloud of ink when it has had enough.
owl|It turns its head all the way round to go on ignoring you.
giant owl|A wise, watchful bird as big as a horse. It hears your thoughts creak.
panther|A black shape on a branch. It lands before you look up.
leopard|Spots, silence and a leap. It drags its dinner up a tree.
phase spider|A spider that steps out of the world, walks round you and steps back in.
poisonous snake|Small, quiet and worth looking for before you sit down.
giant poisonous snake|Ten feet of patience with poison at the front.
viper|Small, quiet and worth looking for before you sit down.
giant viper|A viper as thick as your leg. The poison has grown with it.
quipper|A little fish with a lot of teeth. It has friends.
rat|It lives here. You do not.
giant rat|A rat as big as a terrier, usually with family. Its bite may bring a fever.
raven|It says one word, and it is about you.
rhinoceros|Two tons, one horn, bad eyes. It charges to find out what you were.
saber--toothed tiger|A cat with two daggers in its mouth. The pounce is the part to avoid.
tiger|Stripes in the grass. It leaps, and you are under it.
scorpion|Shake out your boots.
giant scorpion|Two claws to hold you, one sting to finish. It waits under the sand.
sea horse|Upright, shy and no use in battle.
giant sea horse|A mount for people who live under water.
reef shark|A small shark with a large circle of friends.
hunter shark|It smells one drop of blood from very far away. Do not bleed.
giant shark|Thirty feet of appetite.
killer whale|Clever, playful, and you are the ball.
spider|Small. Probably on you.
giant spider|A web across the way, and its owner above you. The poison does the rest.
giant wolf spider|A spider that does not bother with a web. It runs you down.
hunting spider|A spider as big as a dog. It throws its web first and hurries after it.
swarm of bats|A cloud of leather and squeaks. It puts out lamps and nerves.
swarm of insects|It crawls, it bites, and a sword only stirs it.
swarm of poisonous snakes|The floor is moving. Those are snakes.
swarm of quippers|The river boils. Do not wade.
swarm of rats|A carpet with teeth.
swarm of ravens|They have come for the eyes.
vulture|It circles. Take the hint.
giant vulture|It circles, and it understands what you say about it.
giant wasp|A wasp as big as a horse. Yes, with a sting.
weasel|Slim, quick and into your pack already.
giant weasel|Slim, quick and into you.
winter wolf|A clever white wolf that breathes frost and talks, mostly about eating you.
wolf|It hunts with its pack and pulls you down by the leg. Stand back to back.
worg|A big, spiteful wolf that carries goblins and has its own opinions.
hawk|A speck, then a scream, then talons.
acolyte|A junior priest with a mace, a few prayers and a great deal of faith.
archmage|A lifetime of study and nobody left to say no. The robe is more dangerous than the armour next to it.
assassin|You will not meet one. You will have met one.
bandit|A person with a crossbow who would like your purse and prefers not to die for it.
bandit captain|The one who takes half. Quick with two blades, and better dressed than the rest.
berserker|Runs at you howling and forgets to defend itself. So remind it.
commoner|A neighbour with a club and a bad day.
cultist|An ordinary person with a robe, a knife and a very bad idea.
cult fanatic|The one who had the idea. Has spells, and followers to stand behind.
druid|Speaks for the forest. The forest is cross.
gladiator|Kills people for applause. You may clap.
guard|Paid by the day to stand here. Would rather it stayed quiet.
knight|Armour, oath and horse. Will not run, and will not let the others.
mage|Fireball at a distance, a shield when you get close. Get close anyway.
noble|A rapier for show and people for the rest.
priest|Has the ear of a god, and the god has a temper.
scout|Saw you an hour ago. Two arrows and gone.
spy|The one at the next table who was not listening.
thug|Hired muscle. Braver in twos.
tribal warrior|Fights for home and kin with a spear and no fear of you.
veteran|Has done this for years and is still here. Think about why.
cyclops|One eye, one very large weapon, no guests. Clever people have got out by hiding under the sheep.
yeti|A white shape in the snow, as heavy as a horse. The cold is not the worst thing on the pass.
`;
const ALL = LORE.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)]; });
const words = s => ' ' + String(s).toLowerCase().replace(/^(ancient|adult|young) \w+ dragon$/, '$1 dragon').replace(/[^a-z]+/g, ' ').trim() + ' ';
/** What the game says of the monster `name`, or ''. */
export function loreOf(name) { const n = words(String(name).replace(/^(.+), (drow)$/i, '$2')); let best = ['', '']; for (const e of ALL) if (n.includes(words(e[0])) && e[0].length > best[0].length) best = e; return best[1]; }
