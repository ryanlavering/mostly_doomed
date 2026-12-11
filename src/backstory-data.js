/* The backstory corpus: plain data, meant to be edited and extended. Each entry is a string, or {t, species:[...], class:[...], align:[...]} to limit it to those
   (names are matched case-blind against the character's species and class, and alignment codes lg..ce). Use {name} for the character's name.
   A line starts lower-case (it is joined into a sentence by backstory.js). Silly by default, with a few straight-faced ones mixed in. */
export const ORIGINS = [
  'was born in a village that was moved twice, once by mistake', 'grew up above a failing bakery, which explains the bread opinions', 'was raised by a travelling puppet troupe that never once put on a show',
  'was found in a hat on a doorstep and has kept the hat', 'grew up in a lighthouse in a country with no sea', 'was born during a storm that the local priest still claims credit for',
  'was raised in a monastery that took a vow of silence and then lost the key', 'grew up in a family of tax collectors, and is no longer invited home', 'was born in a caravan somewhere between two arguments',
  'grew up on a goat farm and respects goats more than most people', 'was apprenticed to a clockmaker who turned out to be three gnomes in a coat', 'grew up in a town whose only landmark was a very large rock',
  'was raised by a retired adventurer who only ever talked about knees', 'was born into minor nobility and an enormous debt', 'grew up in the back of a tavern, listening to bad songs get worse',
  'was raised on a ship that never seemed to reach anywhere', 'grew up in a city of canals and has never trusted a dry road', 'was born the seventh child of a seventh child, and the family never stopped counting',
  { t: 'grew up in a hill-clan that counted its wealth in stories', species: ['dwarf', 'goliath', 'half-orc'] },
  { t: 'was raised among the old trees, where the quiet was loud', species: ['elf', 'half-elf'] },
  { t: 'grew up in a burrow with a sign reading "No Adventures"', species: ['halfling', 'gnome'] },
  { t: 'was born under a dragon\'s shadow and has felt looked at ever since', species: ['dragonborn', 'tiefling'] },
  { t: 'came up through the thieves\' guild and left over a disagreement about the dues', class: ['rogue', 'bard'] },
  { t: 'trained at a temple that was very strict about breakfast', class: ['cleric', 'paladin', 'monk'] },
  { t: 'learned magic from a book found in a swamp, which was wet', class: ['wizard', 'sorcerer', 'warlock'] },
  { t: 'was drilled by a sergeant with one eyebrow and strong opinions', class: ['fighter', 'barbarian', 'ranger'] }
];
export const EVENTS = [
  'accidentally became the mayor of a small town for eleven days', 'won a goose in a card game and still has it', 'lost a duel to a very polite chicken', 'spent a winter in a cave after being told it was only a short walk',
  'was mistaken for a famous bard and had to perform', 'was mistaken for a famous bandit and had to flee', 'survived a shipwreck by sitting very still', 'befriended a ghost who then would not stop talking',
  'was hired to guard a door and never learned what was behind it', 'carried a letter for three years without finding who it was for', 'was banned from a city for something they insist was a misunderstanding',
  'once talked their way out of a dungeon and has regretted not taking the treasure', 'found a map to a treasure that turned out to be a map to a sandwich', 'was swallowed by something large and politely returned',
  'ran a tavern for a week, accidentally, and it did well', 'saved a merchant from bandits and was paid in turnips', 'took part in a very long and very pointless war', 'got lost in a market and found something better',
  'adopted a stray that turned out to be a minor god', 'spent a year as a hermit and found it overcrowded', 'was cursed by a witch over a parking dispute between two broomsticks', 'befriended a dragon and has not been able to shake the relationship',
  'owes a lot of money to a very patient wizard', 'once stood guard for a king who was a very good actor', 'learned to read from the labels on potion bottles', 'was struck by lightning twice and now expects it',
  'broke an ancient seal by sitting on it', 'carried a stranger across a river and was never thanked', 'won a medal for a feat nobody can quite describe', 'discovered a family secret and was asked to forget it',
  { t: 'fell out with an old mentor over a very small spell', class: ['wizard', 'sorcerer', 'warlock', 'cleric'] },
  { t: 'was knighted by mistake and had to keep the armour', class: ['fighter', 'paladin'] },
  { t: 'lifted a king\'s purse and returned it out of embarrassment at how little it held', class: ['rogue'] },
  { t: 'wrote a ballad about a battle they did not attend and it became the official account', class: ['bard'] },
  { t: 'tracked a beast for a month and then could not bring themselves to hit it', class: ['ranger', 'druid'] }
];
export const MOTIVATIONS = [
  'wants to be remembered, ideally for something flattering', 'is looking for a place that feels like home and keeps getting lost on the way', 'needs money, and not in the glamorous way', 'wants to find out what is behind that door',
  'has promised an old friend to finish a job nobody else remembers', 'wants to prove an uncle wrong about something unimportant', 'is searching for the last member of a family recipe', 'hopes to find a mentor, or at least a good chair',
  'is running from a debt, a duel and a bad review', 'wants to see every tavern in the realm before closing time', 'is chasing a rumour about a talking sword with poor manners', 'wants to protect the small and the strange',
  'believes the stars are trying to tell them something and is too polite to ask them to repeat it', 'wants to own a boat', 'is collecting a very specific kind of button', 'is trying to stay out of trouble and has been unlucky',
  'wants one honest night of sleep without a plot in it', 'seeks a cure for something that is mostly embarrassing', 'wants to make a name that sounds good when shouted', 'is looking for the person who stole a favourite hat',
  { t: 'follows a calling they cannot name, and the quiet in the room when it speaks', class: ['cleric', 'paladin', 'druid', 'monk'] },
  { t: 'wants a better story than the one the neighbours tell', class: ['bard', 'rogue'] },
  { t: 'is chasing power, with a plan, a ledger and a worrying amount of candles', align: ['le', 'ne', 'ce'] },
  { t: 'wants to set something right that was done in their name', align: ['lg', 'ng', 'cg'] }
];
export const QUIRKS = [
  'talks to their weapons and insists they answer', 'will not eat anything that was ever described as "interesting"', 'counts every stair out loud', 'names every horse "Gerald"', 'keeps a ledger of all the favours owed, in rhyme',
  'refuses to enter a room by the same door twice', 'hums when nervous, which is always', 'cannot lie, and has tried', 'collects interesting rocks and gives them very serious ranks', 'always carries one more rope than seems reasonable',
  'sleeps in a hammock even in a bed', 'bows to doorframes', 'is certain they are being followed by a small dog, and is correct', 'greets strangers with a firm and confusing handshake', 'writes letters to people they have only met once',
  'whistles at every bridge', 'tips generously and apologises for it', 'treats every tavern keeper as an old friend, and sometimes is right', 'asks "what is the worst that could happen" and means it as a question',
  'has strong opinions about soup', 'wears one boot of each pair for luck', 'never says goodbye, only "until the next chair"',
  { t: 'sharpens a blade whenever someone says "peace"', class: ['fighter', 'barbarian', 'rogue'] },
  { t: 'casts small spells for the pleasure of watching them go wrong', class: ['wizard', 'sorcerer', 'warlock'] }
];
