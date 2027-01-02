// MD-288: what magic costs and what things weigh in 5e. Pure, no imports. The open rules give no prices for magic: these are our own, by how rare a thing is, and traders pay a tenth (nobody has more at hand).
const PLUS = { arms: [400, 4000, 40000], shield: [400, 4000, 40000], armor: [4000, 40000, 0] }, POTIONS = { greater: 150, superior: 500, supreme: 1500 };
/** `std(name)` = the standard list's {name, type, cp, weight} or null. The same for magic, silvered weapons, better potions and scrolls; `sell` = what a trader gives, where that is not half. */
export function worthOf(name, std) {
  const n = String(name || '').trim(), m = /^\+([123]) (.+)$/.exec(n), s = /^silvered (.+)$/i.exec(n), p = /^potions? of (greater|superior|supreme) healing$/i.exec(n);
  if (m) { const b = std(m[2]), v = b && (PLUS[b.type] || PLUS.arms)[m[1] - 1]; return v ? { ...b, name: n, cp: b.cp + v * 100, sell: v * 10 } : null; }
  if (s) { const b = std(s[1]); return b && { ...b, name: n, cp: b.cp + 10000 }; }   // SRD: silvering a weapon costs 100 gp
  if (p) return { name: n, type: 'potion', cp: POTIONS[p[1].toLowerCase()] * 100, weight: '1/2 lb.' };
  return /^scroll of /i.test(n) ? { name: n, type: 'scroll', cp: 5000, weight: '' } : std(n);
}
/** "1/2 lb." -> .5 */
export const pounds = t => { const m = /^(?:(\d+) )?(\d+)(?:\/(\d+))?/.exec(String(t || '').trim()); return !m ? 0 : m[3] ? +(m[1] || 0) + m[2] / m[3] : +m[2]; };
const SKINS = [[/ hide$/i, 10], [/ horn$/i, 2], [/ (chalice|cup)\b/i, 1]];
/** What one line of a sheet weighs, its uses counted where each is a thing of its own. `std` as above, by any name a find has. */
export function weightOf(it, std) {
  const name = String(it.name || ''), w = worthOf(name, std), skin = it.type === 'generic' && !w ? SKINS.find(([re]) => re.test(name)) : null, one = w ? pounds(w.weight) : skin ? skin[1] : 0;
  return one * (Number.isInteger(it.uses) && it.uses > 1 && ['potion', 'scroll', 'food', 'tool'].includes(it.type) ? it.uses : 1);
}
/** SRD: fifteen pounds for each point of Strength. Coins are not counted: a house decision. */
export function loadOf(c, str, std) {
  const of = it => weightOf(it, std); return { has: Math.round((c.items || []).reduce((n, i) => n + of(i), 0) * 10) / 10, most: str * 15, of };
}
