/* The letters on a token (PD-414, owner 2026-12-21): the initials of the first two words that carry the name. "Larry the Brave" is LB, "Giant Owl 2" is GO; one word gives its first two letters ("Orc 1" is OR). */
const SMALL = new Set(['the', 'of', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'to', 'from', 'with', 'von', 'van', 'de', 'der', 'da', 'di', 'du', 'la', 'le', 'el', 'al']);
export function initials(name) {
  const words = String(name || '').replace(/\s*\([^)]*\)\s*$/, '').normalize('NFC').split(/[\s\-_/]+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  const letters = words.filter(w => !/^\d+$/.test(w)), main = letters.filter(w => !SMALL.has(w.toLowerCase())), use = main.length ? main : letters.length ? letters : words;
  if (!use.length) return '?';
  return (use.length > 1 ? [...use[0]][0] + [...use[1]][0] : [...use[0]].slice(0, 2).join('')).toUpperCase();
}
const old = n => (String(n || '?').trim().match(/\b\w/g) || ['?']).slice(0, 2).join('').toUpperCase();
/** The letters to draw: what was chosen for the token, else the initials. Tables saved before 2026-12-21 carry letters made the old way (LT for Larry the Brave): those are worked out again. */
export const lettersFor = (name, given) => given && given !== old(name) ? given : initials(name);
