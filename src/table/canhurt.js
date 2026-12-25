/* MD-74: a rolled scene holds no monster the party has no way to hurt. (Playtest: 57 rounds against a wererat, immune to every weapon the party had.) Pure: the host says what a hit does. */
/** What a character can do again and again: weapon attacks and damaging cantrips, [{type, how}]. What costs a slot runs out, and does not count. */
export function tirelessOf(pd, cid) {
  const out = (pd.attacksOf ? pd.attacksOf(cid) || [] : []).filter(a => !a.slot).map(a => ({ type: a.type, how: a.how || {} }));
  for (const s of pd.spellsOf ? pd.spellsOf(cid) || [] : []) if (s.level === 0 && s.dmg && s.type) out.push({ type: s.type, how: {} });
  return out;
}
/** Which monsters may turn up: (monster) => at least half of the party can hurt it. A character whose sheet is on another device is not known here, and is not counted; with nobody known everything may come. */
export function hurtable(pd, cids) {
  if (!pd.damageFor) return () => true;
  const known = cids.map(c => tirelessOf(pd, c)).filter(l => l.length);
  return m => !known.length || !(m.immune || []).length || known.filter(l => l.some(a => pd.damageFor({ monster: m.name }, 10, a.type, a.how).applied > 0)).length * 2 >= known.length;
}
