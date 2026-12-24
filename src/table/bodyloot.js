/* PD-469: what is found on a body, by kind of monster and challenge rating. Pure; the caller gives the dice (rng). Rolled on the DM's device at the moment of the search, never before.
   bodyLoot(monster record, rng, {leader}) -> {found: [words loot.js turns into coins and items], line: said when there is nothing}. */
import { crNum } from '../map/scene.js';

export const NOTHING = [
  'nothing of use.', 'lint, and not much of it.', 'nothing but regrets.', 'empty pockets. Retirement was not going well.', 'a half-eaten something. It can stay.',
  'nothing worth the washing afterwards.', 'fleas. Generous ones.', 'no coin, no note, no luck.', 'only what a body usually carries: itself.', 'nothing. Somebody got here first, or nobody ever did.',
];
const TOOLS = ['a set of thieves\' tools', 'a tinderbox', 'a whetstone', 'a coil of rope', 'a pair of bone dice', 'a waterskin', 'an iron key', 'a hunting horn'];
const ODDS = ['a bent copper ring', 'a tarnished locket', 'a cracked glass eye', 'a scrap of an old map', 'a smooth black stone'];
const TROPHY = { beast: ['hide', 'tooth', 'claw'], monstrosity: ['horn', 'fang', 'claw'], dragon: ['scale', 'tooth'], plant: ['seed pod'], other: ['token'] };
const GEMS = ['a garnet worth 50 gp', 'a silver chalice worth 75 gp', 'an amber brooch worth 100 gp'];
const WEAPONS = /(sword|scimitar|rapier|dagger|axe|mace|club|hammer|maul|flail|morningstar|spear|javelin|trident|halberd|glaive|pike|staff|whip|sickle|lance|bow|sling|dart)s?$/i;

/** 'humanoid', 'beast', 'undead', 'construct', 'ooze', 'dragon', 'fiend', … from "humanoid (orc)" or "swarm of Tiny beasts". */
export const kindOf = m => { const t = String((m && m.type) || '').toLowerCase(); return /swarm/.test(t) ? 'beast' : t.replace(/\s*\(.*$/, '').trim(); };

/** The armor and shield a creature wears, from the note at its armor class: "chain shirt, shield". */
const wears = m => { const s = String((m && m.acNote) || '').toLowerCase(), a = /studded leather|leather armor|hide armor|scale mail|chain shirt|chain mail|breastplate|splint|\bplate\b/.exec(s); return [...(a ? [{ 'studded leather': 'studded leather armor', splint: 'splint armor', plate: 'plate armor' }[a[0]] || a[0]] : []), ...(/\bshield\b/.test(s) ? ['shield'] : [])]; };
const roll = (rng, n, sides) => { let s = 0; for (let i = 0; i < n; i++) s += 1 + Math.floor(rng() * sides); return s; };
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
/** Coins of one body, on the scale of the 2014 individual treasure by challenge rating, in rounded figures of our own. */
function coins(rng, cr) {
  const d = rng();
  if (cr <= 4) return d < .4 ? `${roll(rng, 5, 6)} cp` : d < .7 ? `${roll(rng, 4, 6)} sp` : d < .95 ? `${roll(rng, 3, 6)} gp` : `${roll(rng, 1, 6)} pp`;
  if (cr <= 10) return d < .3 ? `${roll(rng, 6, 6) * 10} sp` : d < .9 ? `${roll(rng, 2, 6) * 10} gp` : `${roll(rng, 3, 6)} pp`;
  if (cr <= 16) return d < .7 ? `${roll(rng, 1, 6) * 100} gp` : `${roll(rng, 1, 6) * 10} pp`;
  return d < .5 ? `${roll(rng, 2, 6) * 500} gp` : `${roll(rng, 1, 6) * 100} pp`;
}

export function bodyLoot(mon, rng = Math.random, { leader = false } = {}) {
  const kind = kindOf(mon), cr = crNum(mon && mon.cr), found = [], p = x => rng() < x;
  const used = [...new Set(((mon && mon.attacks) || []).map(a => String(a.name || '').trim()).filter(n => WEAPONS.test(n)))];
  const weapon = () => found.push(`a ${pick(rng, used).toLowerCase()}`);
  const trophy = () => { const n = String((mon && mon.name) || 'beast').toLowerCase(); found.push(`${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n} ${pick(rng, TROPHY[kind] || TROPHY.other)}`); };
  if (kind === 'dragon' || kind === 'fiend' || leader) {   // something better, always
    if (kind === 'beast' || kind === 'monstrosity' || kind === 'dragon') trophy();
    if (kind !== 'beast') found.push(coins(rng, kind === 'dragon' ? Math.max(cr, 17) : Math.max(cr, 5)));
    found.push(pick(rng, [cr >= 5 ? 'a potion of greater healing' : 'a potion of healing', 'a scroll of Bless', ...GEMS]));
    if (used.length && p(.5)) weapon();
  } else if (kind === 'humanoid' || kind === 'giant') {
    if (p(.75)) found.push(coins(rng, cr));
    if (p(.12)) found.push('a potion of healing');
    if (p(.12)) found.push(pick(rng, TOOLS));
    if (used.length && p(.35)) weapon();
    for (const w of wears(mon)) if (p(.2)) found.push(`a ${w}`);   // what still serves after the fight
  } else if (kind === 'beast' || kind === 'monstrosity') {
    if (p(.35)) trophy();
  } else if (kind === 'plant') {
    if (p(.2)) trophy();
  } else if (p(kind === 'elemental' ? .1 : .25)) found.push(p(.5) ? `${roll(rng, 2, 6)} sp` : pick(rng, ODDS));   // undead, constructs, oozes and the rest: little
  return { found, line: found.length ? '' : pick(rng, NOTHING) };
}
