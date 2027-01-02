// v5.0 slice 8: class resources (pools). Pure: maxima come from the class table and level, `ch.pools` holds what is spent (never derived values).
// Recharge: 'long' comes back on a long rest, 'short' on a short or long rest. SRD 5.1.
import { levelOf, modOf } from './sheetmath.js';
import { SHEETS, hasSlots, slotMax, slotsLeft, hitDiceLeft, casterKind, rulesOf, DEFAULT_RULES } from './characters.js';
import { innatePools } from './spellgrants.js';

const step = (level, table) => { let v = 0; for (const [at, n] of table) if (level >= at) v = n; return v; };   // [[levelFrom, value], ...] ascending
/* each: { id, name, unit?, max(ch), recharge(ch), summary } ; max 0 hides the pool */
const POOLS = {
  barbarian: [{ id: 'rage', name: 'Rages', max: ch => step(levelOf(ch), [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]), recharge: () => 'long', summary: 'Rages per long rest (unlimited at level 20: keep it switched on as you like).' }],
  bard: [{ id: 'inspiration', name: 'Bardic Inspiration', max: ch => Math.max(1, modOf(ch, 'cha')), recharge: ch => levelOf(ch) >= 5 ? 'short' : 'long', summary: 'Uses of Bardic Inspiration: a creature adds the die to one roll.' }],
  cleric: [{ id: 'channel', name: 'Channel Divinity', max: ch => step(levelOf(ch), [[2, 1], [6, 2], [18, 3]]), recharge: () => 'short', summary: 'Channel Divinity uses.' }],
  druid: [{ id: 'wildshape', name: 'Wild Shape', max: ch => levelOf(ch) >= 2 ? 2 : 0, recharge: () => 'short', summary: 'Wild Shape uses.' }],
  fighter: [
    { id: 'secondwind', name: 'Second Wind', max: () => 1, recharge: () => 'short', summary: 'Bonus action: regain 1d10 + your fighter level hit points.' },
    { id: 'actionsurge', name: 'Action Surge', max: ch => levelOf(ch) >= 17 ? 2 : levelOf(ch) >= 2 ? 1 : 0, recharge: () => 'short', summary: 'Take one additional action on your turn.' },
    { id: 'indomitable', name: 'Indomitable', max: ch => step(levelOf(ch), [[9, 1], [13, 2], [17, 3]]), recharge: () => 'long', summary: 'Reroll a failed saving throw.' }],
  monk: [{ id: 'ki', name: 'Ki points', max: ch => levelOf(ch) >= 2 ? levelOf(ch) : 0, recharge: () => 'short', summary: 'Ki points (Flurry of Blows, Patient Defense, Step of the Wind).' }],
  paladin: [
    { id: 'layonhands', name: 'Lay on Hands', unit: 'HP', max: ch => 5 * levelOf(ch), recharge: () => 'long', summary: 'A pool of healing: hit points you can restore by touch.' },
    { id: 'channel', name: 'Channel Divinity', max: ch => levelOf(ch) >= 3 ? 1 : 0, recharge: () => 'short', summary: 'Channel Divinity use (Sacred Oath).' }],
  sorcerer: [{ id: 'sorcery', name: 'Sorcery Points', max: ch => levelOf(ch) >= 2 ? levelOf(ch) : 0, recharge: () => 'long', summary: 'Sorcery points (Flexible Casting, Metamagic).' }],
  wizard: [{ id: 'arcanerecovery', name: 'Arcane Recovery', max: () => 1, recharge: () => 'long', summary: 'Once per day after a short rest: recover spell slots of combined level up to half your wizard level (rounded up).' }],
};
/* racial: by species, whatever the class */
const RACIAL = [{ id: 'relentless', species: /half-?\s?orc/i, name: 'Relentless Endurance', summary: 'Damage that would drop you to 0 HP, but not kill you outright, leaves you at 1 HP instead. Applied by itself, once per long rest.' }];
const cls = ch => String((ch && ch.class) || '').trim().toLowerCase();

/** The pools this character has: [{id, name, unit, max, used, left, recharge, summary}], hidden when the maximum is 0. */
export function poolsOf(ch) {
  const out = []; if (rulesOf(ch) !== DEFAULT_RULES) {   // these are 5e's: another set's fighter has no Second Wind (MD-117); its sheet may bring pools of its own (MD-140)
    const S = SHEETS[rulesOf(ch)]; return ((S && S.pools && S.pools(ch)) || []).map(p => { const used = Math.max(0, Math.min(p.max, Number.isInteger(ch.pools && ch.pools[p.id]) ? ch.pools[p.id] : 0)); return { unit: '', ...p, used, left: p.max - used }; });
  }
  for (const p of POOLS[cls(ch)] || []) {
    const max = p.max(ch); if (!(max > 0)) continue;
    const used = Math.max(0, Math.min(max, Number.isInteger(ch.pools && ch.pools[p.id]) ? ch.pools[p.id] : 0));
    out.push({ id: p.id, name: p.name, unit: p.unit || '', max, used, left: max - used, recharge: p.recharge(ch), summary: p.summary });
  }
  for (const p of RACIAL) if (p.species.test(String((ch && ch.species) || ''))) { const used = ch.pools && ch.pools[p.id] > 0 ? 1 : 0; out.push({ id: p.id, name: p.name, unit: '', max: 1, used, left: 1 - used, recharge: 'long', summary: p.summary }); }
  for (const p of innatePools(ch)) { const used = Math.max(0, Math.min(1, Number.isInteger(ch.pools && ch.pools[p.id]) ? ch.pools[p.id] : 0)); out.push({ id: p.id, name: p.name, unit: '', max: 1, used, left: 1 - used, recharge: 'long', summary: p.summary }); }   // innate spells: one use per long rest
  return out;
}
/** Is this character spent, so that only a long rest helps (owner, 2026-12-23)? The words why, or ''. Pact slots and the pools a short rest brings back do not count, nor do hit points to hand out (Lay on Hands: five of them at level 1, gone in nearly every fight) or a single use of something (a species spell, Second Wind). */
export function spentOf(ch) {
  if (!ch) return ''; const hp = ch.hp && ch.hp.max ? ch.hp.cur ?? ch.hp.max : null;
  if (hp !== null && hp <= 0) return 'out of hit points';
  if (hasSlots(ch) && casterKind(ch) !== 'pact' && !slotsLeft(ch).some(n => n > 0)) return 'out of spell slots';
  if (hp !== null && ch.hitDie && hp * 2 < ch.hp.max && hitDiceLeft(ch) < 1) return 'hurt and out of Hit Dice';
  const p = poolsOf(ch).find(x => x.recharge === 'long' && x.unit !== 'HP' && x.max > 1 && x.left < 1); return p ? `out of ${p.name}` : '';
}
/** MD-220: how worn is this character: {down: beyond what a short rest mends (no hit points, or under half with no Hit Dice), tired: a night would do good (under half, half its spell slots gone, or spent), slots: the share of its spell slots left (1 without any), pact: true for a Warlock, whose slots are back after a short rest}. */
export function wornOf(ch) {
  if (!ch) return { down: false, tired: false, slots: 1 }; const hp = ch.hp && ch.hp.max ? (ch.hp.cur ?? ch.hp.max) / ch.hp.max : 1, sum = l => l.reduce((a, b) => a + b, 0), max = hasSlots(ch) && casterKind(ch) !== 'pact' ? sum(slotMax(ch)) : 0, slots = max ? sum(slotsLeft(ch)) / max : 1;
  return { down: hp <= 0 || (hp < .5 && !!ch.hitDie && hitDiceLeft(ch) < 1), tired: hp < .5 || slots <= .5 || !!spentOf(ch), slots, ...(hasSlots(ch) && casterKind(ch) === 'pact' ? { pact: true } : {}) };
}
/** The `pools` patch for a rest: 'short' restores the short-rest pools, 'long' restores everything. Returns {pools, restored:[names]} or null when nothing changes. */
export function restPools(ch, kind) {
  const keep = { ...(ch.pools || {}) }, restored = [];
  for (const p of poolsOf(ch)) if (p.used > 0 && (kind === 'long' || p.recharge === 'short')) { delete keep[p.id]; restored.push(p.name); }
  return restored.length ? { pools: keep, restored } : null;
}
