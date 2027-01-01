/* MD-95: the party's adventure in a few sentences, for the score sheet. Short and cheeky (the owner on the words for the dead: shorter is better, go further, and parrots are always welcome).
   Pure: made from g.tally alone, and the same words on every device (the pick comes from the names and the numbers, not from a die). */
import { emptyTally, heirs } from './tally.js';
import { momentOf } from './clock.js';

const list = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '';
export const an = w => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`, first = nm => String(nm || 'Somebody').split(' ')[0], low = s => s ? s[0].toLowerCase() + s.slice(1) : s;
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`, many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const START = [
  (p, at) => `${p} walked into the ${at} with a plan. The plan did not survive.`,
  (p, at) => `It began in the ${at}, where ${p} agreed that nothing could go wrong.`,
  (p, at) => `${p} set out from the ${at} in search of fame, gold and, as it turned out, the exit.`,
  (p, at) => `Nobody asked ${p} to go into the ${at}. This was mentioned at the time.`];
const SHORT = [() => 'They finished no maps, which does save on ink.', () => 'The adventure was brief. So were they.', () => 'Historians will need one page, and most of it will be margin.'];
const FAR = [
  t => `They put ${many(t.maps, 'map')} behind them and ${many(t.foes, 'enemy', 'enemies')} under them.`,
  t => `${many(t.maps, 'map')} later they had beaten ${many(t.foes, 'enemy', 'enemies')} and learned almost nothing.`,
  t => `They got through ${many(t.maps, 'map')} and ${many(t.won, 'fight')}, mostly by accident.`];
const NOFIGHT = [t => `They saw ${many(t.maps, 'map')} and won no fight worth writing down.`];
const BIG = [
  b => `${first(b.nm)} once hit ${an(b.foe)} for ${b.n} and never stopped talking about it.`,
  b => `The high point: ${first(b.nm)}, ${an(b.foe)}, and ${b.n} damage in one go.`,
  b => `Somewhere ${an(b.foe)} is still surprised by the ${b.n} damage ${first(b.nm)} did.`];
const MISS = [
  w => `${first(w.nm)} missed ${times(w.miss)}. The air has filed a complaint.`,
  w => `${first(w.nm)} swung and missed ${times(w.miss)}, bravely, at nothing.`,
  w => `Thanks to ${first(w.nm)}, ${many(w.miss, 'patch', 'patches')} of empty air will not trouble anyone again.`];
const RAN = [t => `They ran away ${times(t.ran)}, and it was their best idea.`, t => `They fled ${times(t.ran)}. Courage is knowing where the door is.`];
const BACK = [() => 'Death was tried and, for a while, returned as faulty.', () => 'Somebody came back from the dead and was asked to pay for the round.'];
const SAVED = [s => `Once they were all on the floor, until ${first(s.nm)} rolled a 20 and got up to complain.`, s => `${first(s.nm)} got up when nobody else could. It was only a flesh wound.`];
const HEIRS = [() => 'By the end nobody was left of those who set out. The new ones had kept the name, and the debts.', e => `${first(e.nm)} was the last of the first heroes. The others only came to ask for directions.`];
const END = [
  (who, by) => `Then ${who} met ${by}. This is now an ex-party.`,
  (who, by) => `In the end it was ${by}. ${who} is not resting, nor pining for the fjords.`,
  (who, by) => `${by[0].toUpperCase() + by.slice(1)} had the last word, and ${who} had it coming.`,
  (who, by) => `${who} thought ${by} looked friendly. It did not.`];
const PLAIN = ['Then their luck ran out. They have ceased to be.', 'What got them in the end is unclear. Nobody is left to ask.', 'They have joined the choir invisible, and are already out of tune.'];

/** [sentence]: three to five. `names`: who was there at the end. */
export function epitaph(g, names = []) {
  const t = {...emptyTally(), ...(g.tally || {})}, who = Object.values(t.who), all = [...new Set(names.length ? names : t.lost.map(x => x.nm))].map(first);
  let h = 7; for (const ch of all.join() + t.maps + '|' + t.foes + '|' + t.won) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const pick = l => { h = (h * 1103515245 + 12345) >>> 0; return l[(h >>> 8) % l.length]; };
  const party = all.length > 3 ? `${all[0]} and company` : list(all) || 'The party', out = [pick(START)(party, low(String(t.from || 'dark').replace(/^(an?|the) /i, '')))];
  out.push(t.maps ? pick(t.won && t.foes ? FAR : NOFIGHT)(t) : pick(SHORT)(t));
  const clumsy = [...who].sort((a, b) => b.miss - a.miss)[0], more = [t.big && t.big.foe && t.big.nm && pick(BIG)(t.big), clumsy && clumsy.miss >= 3 && pick(MISS)(clumsy), t.saved && pick(SAVED)(t.saved), t.ran && pick(RAN)(t), t.back && pick(BACK)(t), t.neu && t.end && pick(HEIRS)(t.end)].filter(Boolean);
  while (more.length > 2) more.splice(h % more.length, 1); out.push(...more);
  const last = t.lost.at(-1); out.push(last && last.by ? pick(END)(first(last.nm), an(last.by)) : t.end && heirs(g).length ? `What got ${first(t.end.nm)} is unclear. The others say it was like that when they came.` : pick(PLAIN));
  return out;
}
/** A rank for how far they came. */
export const rank = g => { const n = ((g.tally || {}).maps) | 0; return ['Doomed at the door', 'Briefly brave', 'Briefly brave', 'Mostly doomed', 'Mostly doomed', 'Mostly doomed', 'Stubbornly alive', 'Stubbornly alive', 'Stubbornly alive', 'Stubbornly alive'][n] || (n < 20 ? 'Nearly heroes' : 'Heroes, technically'); };
/** One line for each hero: {nm, text, dead, lv?: the level now, or the one they died at, died?: when, in the game's time}. Also whoever did nothing yet, and the dead who left the table. */
export function heroLines(g) {
  const t = {...emptyTally(), ...(g.tally || {})}, cards = Object.values(g.cards || {}).filter(c => !c.away).map(c => c.card), none = nm => ({nm, foes: 0, dmg: 0});
  const all = {...t.who}; for (const [cid, nm] of [...Object.entries(t.first || {}), ...cards.map(c => [c.cid, c.name]), ...t.lost.map(x => [x.cid, x.nm])]) if (cid && nm && !Object.hasOwn(all, cid)) all[cid] = none(nm);
  return Object.entries(all).map(([cid, w]) => { const d = t.lost.findLast(x => x.cid === cid), lv = (d && d.lv) || (cards.find(c => c.cid === cid) || {}).level;
    return {nm: w.nm, dead: !!d, ...(lv ? {lv} : {}), ...(d && d.t !== undefined ? {died: momentOf(d.t)} : {}), text: [w.foes ? `beat ${w.foes}` : 'beat nobody', `${w.dmg} damage`, d ? `${d.by ? `felled by ${an(d.by)}` : 'died'}${d.at ? ` (${d.at})` : ''}` : ''].filter(Boolean).join(' · ')}; });
}
