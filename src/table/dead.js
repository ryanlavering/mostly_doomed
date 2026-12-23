/* PD-434: a dead character is marked wherever the name is printed. The word is drawn from the character's id, so every device says the same and it stays put. */
export const DEAD_WORDS = ['dead', 'croaked', 'toasted', 'kaput', 'worm food', 'ex-hero', 'late', 'toe tag', 'deceased', 'is no more', 'has ceased to be', 'joined the choir', 'pining for the fjords', 'bereft of life', 'pushing daisies', 'bit the dust', 'cashed out',
  'out of order', 'expired', 'past it', 'checked out', 'kicked it', 'off the twig', 'curtains', 'very asleep', 'just resting', 'not better', 'flatlined', 'room temp', 'fertilizer', 'ghosted us', 'nat 1 at life', 'game over', 'moldering', 'snuffed it', 'bucket: kicked', 'no refunds'];   // short: it stands behind a name (owner: cheekier, and parrots)
export const isGone = (g, key) => !!(((g || {}).dying || {})[key] || {}).st && g.dying[key].st === 'dead';
/** ' (croaked)' for a dead character, else ''. `key` is 'c:<cid>'; `dead` says so when the table does not know it (a sheet with three failed death saves). */
export function deadTag(g, key, dead = false) {
  if (!dead && !isGone(g, key)) return '';
  let h = 0; for (const ch of String(key)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return ` (${DEAD_WORDS[h % DEAD_WORDS.length]})`;
}
