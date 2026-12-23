/* PD-434: a dead character is marked wherever the name is printed. The word is drawn from the character's id, so every device says the same and it stays put. */
export const DEAD_WORDS = ['dead', 'deceased', 'croaked', 'toasted', 'gone', 'departed', 'kaput', 'worm food', 'pushing up daisies', 'bought the farm', 'kicked the bucket', 'late, lamented', 'joined the choir invisible', 'rolled their last die'];
export const isGone = (g, key) => !!(((g || {}).dying || {})[key] || {}).st && g.dying[key].st === 'dead';
/** ' (croaked)' for a dead character, else ''. `key` is 'c:<cid>'; `dead` says so when the table does not know it (a sheet with three failed death saves). */
export function deadTag(g, key, dead = false) {
  if (!dead && !isGone(g, key)) return '';
  let h = 0; for (const ch of String(key)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return ` (${DEAD_WORDS[h % DEAD_WORDS.length]})`;
}
