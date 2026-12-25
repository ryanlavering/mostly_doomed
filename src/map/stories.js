/* MD-33: stories (docs/design/stories.md). Pure: the dice come in as `rng`. A story = a few clues and a villain. A clue is a letter to read or a person to talk to, and lies in a room as a feature (features.js).
   A template: {id, title, foe: what the villain is called, whatever creature it turns out to be, lair: the places it can be found in (scenetables.js), clues: [[variant, …], …], end, thanks: what somebody the party met on the way says when they meet again}. The last clue says where to look, in words that fit every lair.
   A variant: ['note', what lies there, what anybody sees, what it says] or ['who', a trade, what they say]. All of it but the title is for the DM's device alone until it is found. */
import { spotsFor } from './features.js';
import { person } from './people.js';
import { PLACES } from './scenetables.js';

const UNDER = ['crypt', 'cellar', 'sewer', 'cave', 'mine'], ROOF = ['tavern', 'cellar', 'upper-floor', 'warehouse', 'ruined-keep'], WET = ['coast', 'swamp', 'sewer', 'cave'], WILD = ['forest', 'desert', 'ruined-keep', 'mine', 'cave'];
export const STORIES = [
  { id: 'quiet', title: 'The Quiet King', foe: 'the Quiet King', lair: UNDER,
    clues: [
      [['note', 'a crumpled order', 'Dropped in a hurry. Very tidy handwriting.', '“Take every bell in the valley. The King must not be woken before we are paid. Burn this.” Nobody burnt it.'],
        ['who', 'a bell ringer', 'They stole my bell! It took nine of them, and they went on tiptoe. Who steals a bell?']],
      [['who', 'a carter', 'I carted eleven bells, all wrapped in wool. They went below, to somebody they call the Quiet King. He tips badly.'],
        ['note', 'a carter\'s bill', 'It has been folded very small.', '“Eleven bells, in wool, taken below to the Quiet King. No humming on the job. Extra for Old Bertha, who is heavy.”']],
      [['note', 'a page in an old hand', 'The ink is new. The spelling is three centuries old.', '“I am awake, and I will have silence. The bells first. Then the village. I wait below, and I can hear you reading.”'],
        ['who', 'a runaway servant', 'He is awake, and he wants it quiet: the bells first, then the people. He sits somewhere below ground. Do not sneeze.']],
    ], end: 'The Quiet King is quiet at last. Somewhere above, a bell rings: badly, and with joy.', thanks: 'You got my bell back! It is cracked and it is flat, and I cried all through noon. Here, take this.' },
  { id: 'debt', title: 'The Long Invoice', foe: 'the Tallyman', lair: ROOF,
    clues: [
      [['note', 'an unpaid bill', 'It has your names on it.', '“For the use of one childhood: 400 gp. Payable to the Tallyman. The dead may pay in instalments.”'],
        ['who', 'a widow', 'My husband died owing two coppers. Last night somebody came to collect. From him. He went along.']],
      [['who', 'a sacked clerk', 'I kept the books for the Tallyman. Nobody ever borrowed a thing. The debts are made up. The collecting is real.'],
        ['note', 'a torn ledger page', 'Neat columns, and one brown thumbprint.', '“Income: 31 graves. Costs: shovels.” Below that, in another hand: “None of these people owed us anything!”']],
      [['note', 'a last reminder', 'The wax is still soft.', '“You have been asking about my books. Do come in and see them: I am indoors, at my desk, as always. Bring everything you own.”'],
        ['who', 'a nervous locksmith', 'I fitted the lock. The Tallyman works indoors, under a good roof, with the ledger always at hand. No ledger, no debts. Think about it.']],
    ], end: 'The ledger burns nicely. All over the land the dead lie down again, paid in full.', thanks: 'The dead sleep, and the living owe nobody a copper. I owe you one, though. Take it, quick, before I count it.' },
  { id: 'tide', title: 'The Drowned Wedding', foe: 'the Tide Bride', lair: WET,
    clues: [
      [['note', 'a soaked invitation', 'It drips. It has been dripping for a while.', '“You are invited to a wedding. Bring a gift and a deep breath.” The date is a hundred years ago, crossed out, and then today.'],
        ['who', 'a wet fiddler', 'I played at a wedding last night. Lovely people, all blue in the face. They paid me in pearls and asked for a slow one.']],
      [['who', 'a ferry hand', 'Three grooms are missing since spring. Each had a wet ribbon on the door that morning. The Tide Bride does not like to be kept waiting.'],
        ['note', 'a wet ribbon', 'White once. It is tied to nothing.', 'Stitched on it, very small: “Groom the fourth. Do stop struggling.”']],
      [['note', 'a seating plan', 'Written on sailcloth, in squid ink.', 'Forty guests, all of them lost at sea. The last chair has your name on it. “Near the water, when you are ready. She is.”'],
        ['who', 'a groom, escaped', 'I said “I do not”. Nobody ever had! She is close to the water, wherever there is water. Do not eat the cake.']],
    ], end: 'The music stops. Forty guests look at each other, remember that they are dead, and go home.', thanks: 'The dead have stopped dancing, and my boots are dry. Do you know what that is worth? This much. I counted.' },
  { id: 'map', title: 'The Map That Lies', foe: 'the Mapmaker', lair: WILD,
    clues: [
      [['note', 'a beautiful map', 'Fine work. The paint is wet.', 'It shows this place, and you in it. In the corner: “Not final.”'],
        ['who', 'a lost pedlar', 'There was a village here on Tuesday. I had a room there. Now there is a hill, and it looks smug.']],
      [['who', 'a surveyor', 'I measured the river twice. Then somebody rubbed it out. What the Mapmaker draws comes true, and what is erased was never there.'],
        ['note', 'a scraped parchment', 'Somebody has rubbed at it for hours.', 'You can just read the names: nine villages, all gone. “Too crowded”, says a note, signed “the Mapmaker”.']],
      [['who', 'a mule driver', 'My mule will not go near the wild places now. I saw a desk there, far from anywhere, and somebody inking in a cliff.'],
        ['note', 'a pen, still warm', 'It twitches a little.', 'A label on it says: “Property of the Mapmaker. If found, return to the wild. The wild is wherever I say it is.”']],
    ], end: 'The ink runs. Nine villages are back, a little crooked, and very surprised about the hill.', thanks: 'My room is back! It leans, and the window shows a different sea, but I am not one to complain. This is for you.' },
  { id: 'guest', title: 'The Ninth Guest', foe: 'the Host', lair: ROOF,
    clues: [
      [['note', 'an invitation with a black edge', 'Heavy paper. It smells of cloves.', '“Dinner for nine. Eight have accepted. Do not trouble to refuse.” It is addressed to all of you, by weight.'],
        ['who', 'a coachman', 'I drove eight people to a dinner. I waited till morning. Eight coats came out. Just the coats.']],
      [['who', 'a cook who ran', 'I asked what was for dinner. The Host said: “They are upstairs, dressing.” I left by the window, with the good knives.'],
        ['note', 'a menu', 'Seven courses, in gold ink.', 'Soup: the Colonel. Fish: Miss Finch, who swam. The rest is worse. “Compliments of the Host.”']],
      [['note', 'a place card', 'It stood on its edge until you came.', 'It has your name on it, and “ninth” below. On the back: “Any roof will do. I shall have the table laid when you come in.”'],
        ['who', 'the seventh guest', 'I hid in the gravy boat. Never mind how. The Host lays a table under any roof that will do, and one chair is still free. Yours.']],
    ], end: 'The Host is off the menu. Eight coats are sent home, with a note, and nobody orders the soup.', thanks: 'I eat at home now, and I count the guests twice. You saved my skin, and I mean that as a cook would. Please, have this.' },
  { id: 'moon', title: 'Somebody Sold the Moon', foe: 'the Moonmonger', lair: ['ruined-keep', 'forest', 'coast', 'desert', 'upper-floor'],
    clues: [
      [['note', 'a receipt', 'Silver ink. It glows when nobody looks.', '“Sold: one moon, used. Buyer collects.” The buyer has signed with a claw.'],
        ['who', 'a night watchman', 'The moon came up late on Monday. It had a rope around it. I wrote that down, and they sent me on leave.']],
      [['who', 'a wolf hunter', 'The wolves do not howl any more. They queue. Somebody called the Moonmonger sells them moonlight by the pint.'],
        ['note', 'an empty bottle', 'The label says “Shake well”.', '“Moonlight, first pressing. Bottled by the Moonmonger. Keep away from wolves, tides and poets.”']],
      [['who', 'a tide clerk', 'No moon, no tides. No tides, no fish. I have done the sums, and we have until the new moon. After that it stays new.'],
        ['note', 'a tide table', 'All the numbers get smaller.', 'The last line reads “none”. Somebody has written “ha!” beside it.']],
      [['note', 'a rope, very long', 'One end is cold and shines a little.', 'A tag on it: “Pull at midnight. High ground or open sky, it is all one to me. M.”'],
        ['who', 'a poet', 'I sold my last sonnet for a sip. The Moonmonger stands where the sky is wide or the windows are high, and pulls. Stop it, or I shall write about it!']],
    ], end: 'The rope is cut. The moon goes up like a cork, and the wolves give it a standing ovation.', thanks: 'I saw it go up again, right on time! I have written it down, and they gave me my job back. This is from all of us.' },
];
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', any = (rng, l) => l[Math.floor(rng() * l.length)];
/** A story ready to be told: {id, tpl, title, foe, lair, clues: [{how: 'note' | 'who', name, look, text}], end, thanks}. `had`: the templates told already; `newName()`: a name for a person;
    `own`: the player's templates (ownstories.js), drawn with ours unless `only`; `pick`: the id of the one wanted. */
export function makeStory(rng = Math.random, { had = [], newName = () => 'A stranger', own = [], pick = '' } = {}) {
  const pool = [...STORIES, ...own.filter(x => !x.only)], left = pool.filter(s => !had.includes(s.id)), s = [...STORIES, ...own].find(x => x.id === pick) || any(rng, left.length ? left : pool.filter(x => x.id !== had.at(-1))), names = new Set();
  const name = () => { let n = 'A stranger'; for (let i = 0; i < 5; i++) { n = str(newName(), 18) || n; if (!names.has(n)) break; } names.add(n); return n; };
  const clues = s.clues.map(l => { const v = any(rng, l); if (v[0] === 'note') return { how: 'note', name: v[1], look: v[2], text: v[3] };
    const p = person(rng, { name: 'x' }), seen = v[3] || p.about.slice(p.about.indexOf(': ') + 2); return { how: 'who', name: `${name()}, ${v[1]}`.slice(0, 40), look: seen.charAt(0).toUpperCase() + seen.slice(1), text: v[2] }; });
  return { id: Math.floor(rng() * 36 ** 6).toString(36).padStart(6, '0'), tpl: s.id, title: s.title, foe: s.foe, lair: s.lair.length ? [...s.lair] : PLACES.map(p => p.id), clues, end: s.end, thanks: s.thanks || '' };
}
/** One that was stored or handed over, checked; null when it is none. */
export function cleanStory(j) {
  if (!j || typeof j !== 'object' || !/^\w{1,12}$/.test(j.id) || !str(j.title, 60) || !str(j.foe, 40) || !Array.isArray(j.clues)) return null;
  const clues = j.clues.slice(0, 8).map(c => c && str(c.name, 40) && str(c.text, 160) ? { how: c.how === 'who' ? 'who' : 'note', name: str(c.name, 40), look: str(c.look, 140), text: str(c.text, 160) } : null);
  return clues.length && clues.every(Boolean) ? { id: j.id, tpl: str(j.tpl, 20), title: str(j.title, 60), foe: str(j.foe, 40), lair: (Array.isArray(j.lair) ? j.lair : []).filter(x => typeof x === 'string').slice(0, 14), clues, end: str(j.end, 160), thanks: str(j.thanks, 160) } : null;
}
/** What they say who are met again after the end of our story called `title`; '' for one that is not ours. Only for a story begun before the DM's record kept the words (story.js, `owe`). */
export const thanksFor = title => (STORIES.find(s => s.title === title) || {}).thanks || '';
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The clue as a feature for the DM's record of the map `m`, not beside the way in; null when there is no room. `loot`: what they hand over with it. */
export function clueAt({ map: m, clue, rng = Math.random, taken = [], loot = '' }) {
  if (!m.entries || !m.entries[0]) return null;
  const free = spotsFor(m).filter(s => taken.every(u => apart(u, s) >= 1)), far = free.filter(s => m.entries.every(e => apart(e, s) >= 4)), s = any(rng, far.length ? far : free); if (!s) return null;
  return { id: 'f0', x: s.x, y: s.y, ...(clue.how === 'who' ? { who: true } : {}), name: clue.name, text: clue.look, dc: 5, hides: { text: clue.text, ...(loot ? { loot } : {}) } };
}
