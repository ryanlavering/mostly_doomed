/* MD-25: people the party meets. Pure (no DOM): the caller gives the dice (`rng`) and the name (names.js is on the other side of the host).
   A person = {name, role, fights, about, wants, knows}. `about` is what anybody sees and hears: public. `wants` and `knows` stay in the DM's record of the map (m.people, by the id of the captive) until the person tells.
   knows = 'door' | 'prize' | 'foes' | 'talk': what they tell is worked out from the DM's record at the moment they tell it (tells), so it is true and never old news. */
const pick = (rng, l) => l[Math.floor(rng() * l.length)];
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '';
/** Who gets into trouble in each place (the ids of scenetables.js): [role, can they fight]. */
export const ROLES = {
  warehouse: [['a night guard', true], ['a customs clerk'], ['a dock hand', true], ['a tally keeper']],
  tavern: [['a cook'], ['a retired sergeant', true], ['a travelling fiddler'], ['a pot washer']],
  'street-market': [['a cheese seller'], ['a town guard', true], ['a fortune teller'], ['a cobbler']],
  sewer: [['a rat catcher', true], ['a city engineer'], ['a very lost courier'], ['a tosher', true]],
  crypt: [['a gravedigger', true], ['a junior priest'], ['a mourner'], ['a scholar of old bones']],
  cave: [['a shepherd'], ['a hermit'], ['a caver', true], ['a mushroom picker']],
  mine: [['a miner', true], ['a surveyor'], ['a mule driver'], ['a pit boss', true]],
  farm: [['a farmer', true], ['a milkmaid'], ['a goose girl'], ['a hired hand', true]],
  forest: [['a woodcutter', true], ['a charcoal burner'], ['a herbalist'], ['a poacher', true]],
  desert: [['a caravan guard', true], ['a well digger'], ['a salt trader'], ['a map maker']],
  swamp: [['an eel fisher'], ['a peat cutter', true], ['a leech gatherer'], ['a ferry hand', true]],
  coast: [['a lighthouse keeper'], ['a shipwrecked sailor', true], ['a net mender'], ['a smuggler', true]],
  'ruined-keep': [['a squire', true], ['a stonemason'], ['a deserter', true], ['a historian']],
  cellar: [['a wine merchant'], ['a scullion'], ['a bailiff', true], ['a cooper']],
  'upper-floor': [['a chambermaid'], ['a minor noble'], ['a bodyguard', true], ['a tutor']],
};
const ANY = [['a pedlar'], ['a pilgrim'], ['a farm hand', true], ['a tax collector'], ['a map maker'], ['a hired sword', true]];
const LOOKS = ['ink up to the elbows', 'one boot missing', 'a splendid moustache, slightly singed', 'a coat with far too many pockets', 'straw in every fold', 'a black eye, two days old', 'spectacles with one lens', 'a scarf knitted by somebody angry', 'hands like shovels', 'a hat that has seen better heads',
  'mud to the waist', 'three rings, all of them brass', 'a tattoo of a misspelt name', 'hair that has given up', 'somebody else’s trousers', 'a scar with a story to it', 'sleeves full of crumbs', 'a very clean collar, considering', 'a limp that changes sides', 'a wooden spoon, held like a sword'];
const MANNERS = ['Whispers, even when it is safe.', 'Talks too fast and thanks everyone twice.', 'Calls everybody “captain”.', 'Laughs at the wrong moments.', 'Apologises to the furniture.', 'Counts things under the breath.', 'Answers questions with proverbs, mostly wrong ones.', 'Complains about the service.', 'Stares at the ceiling while thinking.', 'Hums when frightened. Is humming now.',
  'Insists that this was the plan.', 'Never finishes a.', 'Is certain you have met before.', 'Asks what day it is, then doubts the answer.', 'Speaks of “the incident” and says no more.', 'Is terribly polite about all this.', 'Sniffs before every sentence.', 'Haggles, out of habit.', 'Is pining for the fjords.', 'Takes everything literally.'];
const WANTS = ['to be home before anybody notices', 'to get even with whoever sold them out', 'to find a sister who came this way first', 'to pay off a debt that is due at the new moon', 'to keep the party from asking about the letter', 'to be paid for the lost time, by anyone at all', 'to recover a box, unopened', 'to warn the next village', 'to be thought braver than this', 'to be anywhere with a roof and soup',
  'to join a band of heroes, any band', 'to keep a promise to a dead friend', 'to hide having helped the enemy, once', 'to finish the map', 'to see the sea', 'to get a very old dog back', 'to clear the family name', 'to leave this trade for good', 'to learn who paid for all this', 'to never hear the word “adventure” again'];
const TALK = ['The bridge on the old road is watched. Take the ford.', 'There is a price on somebody’s head, and the drawing looks a little like one of you.', 'The well in the next village tastes of iron since the last new moon.', 'Somebody has been buying every lantern for miles.', 'They were waiting for a guest who never came. I think that was you.', 'The bells at the abbey ring at the wrong hours now.', 'Whoever leads them has never been seen without gloves.', 'They argued every night about how to share it.', 'They are more afraid of what is below than of you.', 'The road north is closed. The wolves closed it.', 'A stranger pays in very old coins, and never haggles.', 'I heard them say it was only a rehearsal.'];
const KNOWS = ['door', 'door', 'prize', 'foes', 'talk'];

/** Somebody made up for `place`. */
export function person(rng, {place = '', name = 'A stranger'} = {}) {
  const [role, fights = false] = pick(rng, rng() < 0.8 && ROLES[place] || ANY), look = pick(rng, LOOKS), manner = pick(rng, MANNERS);
  return {name: str(name, 36) || 'A stranger', role, fights, about: aboutOf(role, look, manner), wants: pick(rng, WANTS), knows: pick(rng, KNOWS), talk: pick(rng, TALK)};
}
const aboutOf = (role, look, manner) => `${role.charAt(0).toUpperCase()}${role.slice(1)}: ${look}. ${manner}`;
/** The part of a person that only the DM's device keeps, under the id of the captive. */
export const secretOf = p => ({name: p.name, wants: p.wants, knows: p.knows, talk: p.talk});
/** That part of a stored or handed-over record, checked; nothing when there is nobody. */
export function peoplePart(j) {
  const src = j && j.people && typeof j.people === 'object' && !Array.isArray(j.people) ? j.people : {}, out = {};
  for (const [id, p] of Object.entries(src).slice(0, 20)) if (/^[\w-]{1,20}$/.test(id) && p && typeof p === 'object' && str(p.name, 36)) out[id] = {name: str(p.name, 36), wants: str(p.wants, 120), knows: KNOWS.includes(p.knows) ? p.knows : 'talk', talk: str(p.talk, 160), ...(p.told === true ? {told: true} : {})};
  return Object.keys(out).length ? {people: out} : {};
}
/** 'in the cave', 'on the coast', 'at the street market': a place by its name. */
export const inThe = name => { const n = String(name || 'dark').toLowerCase().replace(/^the /, ''); return `${/coast|floor|road/.test(n) ? 'on' : /market/.test(n) ? 'at' : 'in'} the ${n}`; };
/** Whereabouts on a map, in words. */
export function whereabouts(m, x, y) {
  const third = (v, n) => Math.min(2, Math.floor(v * 3 / n)), ns = ['north', '', 'south'][third(y, m.h)], ew = ['west', '', 'east'][third(x, m.w)];
  return ns || ew ? `in the ${ns}${ns && ew ? '-' : ''}${ew}` : 'in the middle';
}
/** What `p` tells now, from the DM's record `m`: {text, door?}. What they knew may be known by now; then they tell the next best thing. */
export function tells(p, m) {
  const doors = m.secret || [], prize = (m.loot || []).find(l => l.kind !== 'npc'), foes = Object.keys(m.staged || {}).filter(k => k[0] === 'm').length;
  const say = {
    door: () => { if (!doors.length) return null; const [x, y] = doors[0].split(',').map(Number); return {text: `There is a hidden door ${whereabouts(m, x, y)} of this place. Look, there.`, door: doors[0]}; },
    prize: () => prize ? {text: `What they are guarding is ${whereabouts(m, prize.x, prize.y)} of this place.`} : null,
    foes: () => foes ? {text: foes === 1 ? 'There is one more of them about.' : `There are more of them about. I counted ${foes}.`} : null,
    talk: () => ({text: p.talk || TALK[0]}),
  };
  return (say[p.knows] || say.talk)() || say.talk();
}
