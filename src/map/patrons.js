/* MD-242 (owner, 2026-12-31): "Let's let most tavern scenes be populated with 'monsters' that are neutral until provoked (some more prickly than others)." Pure (no DOM): the caller gives the dice and the names.
   Until then a guest is one of the people of a place (`who`, features.js): no initiative, no red ring, no health bar, and one can talk to them. Public besides that: `kind` = the creature they are, `wary` = they have told somebody to keep away.
   For the DM's device alone: `foe` = {crew, temper, pal?, mad?}. A crew sticks together: who angers one has them all; who wins one over has peace from all (`pal`). `mad` = who angered them, 'c:..': the brawl is about to start (table/brawl.js). */
import { bandOf } from './bands.js';
import { person } from './people.js';

/** dc: to win one over; near: within so many squares they feel crowded; brawl: how likely the next one who comes that close after a warning has a fight on their hands. */
export const TEMPERS = [{ id: 'easy', dc: 9, near: 0, brawl: 0 }, { id: 'touchy', dc: 11, near: 1, brawl: .15 }, { id: 'surly', dc: 14, near: 2, brawl: .35 }];
/** How often a tavern that is no safe stop is a peaceful one until somebody spoils it. */
export const PEACE = .85;
/** Somebody to sit in a tavern: a person of ordinary size. */
export const sociable = m => /humanoid/i.test(m.type || '') && /^(small|medium)$/i.test(m.size || '');

const AXES = { outlaws: [-1, -1], cult: [0, -1], tribe: [-1, 0], watch: [1, 1], temple: [1, 1] };   // [law 1, chaos -1; good 1, evil -1], where the book leaves it open
const axis = (s, up, down) => new RegExp(`non-${up}`).test(s) ? -1 : new RegExp(`non-${down}`).test(s) ? 1 : new RegExp(up).test(s) ? 1 : new RegExp(down).test(s) ? -1 : 0;
/** What a kind of guest holds with: [law, good]. `m` = its record: {name, alignment}. */
export function leanOf(m) { const s = String((m && m.alignment) || '').toLowerCase(), by = AXES[bandOf(m)] || [0, 0]; return [axis(s, 'lawful', 'chaotic') || by[0], axis(s, 'good', 'evil') || by[1]]; }
/** Whoever talks to one brings their alignment, for the op: {al} or {}. */
export const alOf = (f, key, pd) => { const al = f.kind && pd && pd.alignment ? pd.alignment(key.slice(2)) : ''; return al ? { al } : {}; };
const LAW = { l: 1, c: -1 }, GOOD = { g: 1, e: -1 };
/** How an alignment ('lg' .. 'ce', '' = none) goes down with them, on the d20: -4 to 4. */
export const rapport = (al, lean) => { const a = String(al || ''); return 2 * (LAW[a[0]] || 0) * lean[0] + 2 * ((a.length > 1 && GOOD[a[1]]) || 0) * lean[1]; };
/** What a word with them comes to: 'pal', 'cold' (they turn away) or 'insult'. The chaotic say the wrong thing sooner. */
export function talkTo(foe, total, al, lean) {
  const by = total + rapport(al, lean) - TEMPERS[foe.temper].dc; return by >= 0 ? 'pal' : by <= (String(al || '')[0] === 'c' ? -6 : -9) ? 'insult' : 'cold';
}
/** Whether a bot walks up for a chat: more likely the better they would get on; never after a warning. `x` = 0..1, the same each time it is asked about this pair. */
export const dares = (al, lean, x) => x < Math.max(.05, Math.min(.8, .35 + .1 * rapport(al, lean)));

const WARN = [[], ['That is close enough.', 'Do you mind?', 'This table is taken.', 'You are standing in my light.'], ['One more step. Go on.', 'Back off. I only say it once.', 'Did I say you could come near me?', 'You are breathing my air.']];
const COLD = ['Not interested.', 'I am drinking. Look.', 'Ask somebody who cares.', 'Do I know you? Good. Let us keep it so.', 'Hm.'], INSULT = ['What did you just call me?', 'Say that again. Slowly.', 'My mother is a WHAT?', 'You have a very hittable face.'];
const DRINK = ['Sit down! This round is on me.', 'You are all right. Here, finish mine.', 'Ha! Have a drink. Have two.'], BRAWL = ['That does it!', 'Hold my drink.', 'Right. Outside. No: here!', 'You had to do it, had you not?'];
const pick = (rng, l) => l[Math.floor(rng() * l.length)];
export const warnWords = (temper, rng) => pick(rng, WARN[temper] && WARN[temper].length ? WARN[temper] : WARN[1]);
export const coldWords = rng => pick(rng, COLD), insultWords = rng => pick(rng, INSULT), brawlWords = rng => pick(rng, BRAWL);

const temperOf = (m, rng) => { const l = leanOf(m), n = rng() + (l[0] < 0 ? .15 : 0) + (l[1] < 0 ? .1 : 0) - (l[1] > 0 ? .15 : 0); return n < .5 ? 0 : n < .85 ? 1 : 2; };
/** The guests as people for the DM's record: `picks` = the monsters they are, `spots` = where (null: no room). */
export function patronsFor({ picks, spots, place = 'tavern', rng = Math.random, newName = () => 'A stranger' }) {
  const crews = new Map(), out = [];
  picks.forEach((m, i) => { const s = spots[i]; if (!s) return; const band = bandOf(m); if (!crews.has(band)) crews.set(band, { crew: crews.size + 1, temper: temperOf(m, rng) });
    const foe = { ...crews.get(band) }, p = person(rng, { place }), look = p.about.slice(p.about.indexOf(': ') + 2);
    out.push({ id: 'g' + (out.length + 1), x: s.x, y: s.y, who: true, kind: m.name, name: `${newName()} the ${m.name.toLowerCase()}`.slice(0, 40), text: look.charAt(0).toUpperCase() + look.slice(1), dc: TEMPERS[foe.temper].dc, wants: p.wants, hides: { text: rng() < .3 ? pick(rng, DRINK) : p.talk }, foe }); });
  return out;
}
/** `foe` of a stored record, checked; nothing when there is none. */
export function foePart(v) {
  const n = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  return v && typeof v === 'object' && n(v.crew, 1, 30) && n(v.temper, 0, 2) ? { foe: { crew: v.crew, temper: v.temper, ...(v.pal === true ? { pal: true } : {}), ...(typeof v.mad === 'string' && /^c:.{1,38}$/.test(v.mad) ? { mad: v.mad } : {}) } } : {};
}
