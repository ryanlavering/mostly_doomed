/* PD-336: browse the monster tables (packs) by challenge band and kind, then add with one tap. Pure; the tracker form draws it. */
export const crValue = cr => { const s = String(cr == null ? '' : cr).trim(); if (s.includes('/')) { const [a, b] = s.split('/'); return (+a / +b) || 0; } return Number.isFinite(+s) && s !== '' ? +s : 0; };
/** Challenge bands, easy to deadly for a typical low-level party. */
export const BANDS = [
  { id: 'all', label: 'Any CR', min: 0, max: 99 },
  { id: 'minion', label: 'Minions (CR 0 to 1/2)', min: 0, max: 0.5 },
  { id: 'low', label: 'Low (CR 1 to 4)', min: 1, max: 4 },
  { id: 'mid', label: 'Mid (CR 5 to 10)', min: 5, max: 10 },
  { id: 'high', label: 'High (CR 11 to 16)', min: 11, max: 16 },
  { id: 'epic', label: 'Epic (CR 17+)', min: 17, max: 99 },
];
/** The family of a monster type: "humanoid (goblinoid)" is humanoid, "swarm of Tiny beasts" is swarm. */
export const family = t => { const s = String(t || '').toLowerCase().trim(); return s.startsWith('swarm') ? 'swarm' : (s.split(/[ (]/)[0] || 'other'); };
export const kinds = packs => [...new Set(packs.flatMap(p => (p.monsters || []).map(m => family(m.type))))].sort();
/** Monsters matching a band, a family ('' = any) and a name fragment, easiest first, at most `limit`. */
export function browse(packs, { band = 'all', kind = '', q = '', limit = 40 } = {}) {
  const b = BANDS.find(x => x.id === band) || BANDS[0], needle = String(q).trim().toLowerCase(), out = [];
  for (const p of packs) for (const m of p.monsters || []) { const v = crValue(m.cr); if (v < b.min || v > b.max) continue; if (kind && family(m.type) !== kind) continue; if (needle && !m.name.toLowerCase().includes(needle)) continue; out.push({ pack: p.id, monster: m, cr: v }); }
  out.sort((a, c) => a.cr - c.cr || a.monster.name.localeCompare(c.monster.name));
  return out.slice(0, limit);
}
