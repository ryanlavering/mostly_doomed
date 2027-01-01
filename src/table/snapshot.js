/* PD-348.10 S1: encounter snapshots. Pure (no DOM, no storage): capture the public layer of the table, the party's HP, and carry the DM-local pieces the caller hands in.
   Design: docs/design/encounter-snapshots.md. A snapshot is {kind: 'initial'|'snap'|'final', label, at, round, pub, party, local, tracker, rules}. */
import { encode } from '../map/grid.js';
import { later } from './later.js';

export const SNAP_MAX = 12, AUTO_MAX = 3;
const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));

/** The public layer: everything every device rebuilds from the op log that a restore has to put back. */
export function pubOf(g) {
  const m = g.map;
  return copy({
    map: m ? {enc: encode({w: m.w, h: m.h, cells: m.cells}), label: m.label || '', ...(m.bg ? {bg: m.bg} : {}), ...(m.mire ? {mire: m.mire} : {})} : null,
    pos: g.pos || {}, enc: g.enc || null, loot: g.loot || [], found: g.found || [], bodies: (g.bodies || []).map(({ask: _a, ...b}) => b), feats: (g.feats || []).map(({ask: _a, ...f}) => f), dying: g.dying || {}, npcs: g.npcs || {}, tpl: g.tpl || [], oa: g.oa || [], reacted: g.reacted || {}, use: g.use || {}, conc: g.conc || [], boons: g.boons || {}, flight: g.flight || null, carry: g.carry || {}, ...(g.taken ? {taken: g.taken} : {}), mode: g.mode, clock: g.clock || null, tally: g.tally || null, lamps: g.lamps || {}, ...(g.keys ? { keys: g.keys } : {}), ...(g.pets ? { pets: g.pets } : {}),
  });
}
/** Each seated character's HP and conditions as the table sees them (the public card mirrors the sheet). */
export function partyOf(g) {
  const out = {};
  for (const c of Object.values(g.cards || {})) if (c && !c.away && c.card && c.card.cid) out[c.card.cid] = copy({hp: c.card.hp || null, conds: c.card.conds || []});
  return out;
}
/** "Round 2, Thorn's turn" while fighting; "Before the fight" / "Exploring" otherwise. */
export function labelOf(g, nameOf = k => String(k).slice(2)) {
  const e = g.enc;
  if (!e) return 'Before the encounter';
  if (e.phase === 'combat') return `Round ${e.round}, ${nameOf(e.order[e.turn] || '?')}'s turn`;
  return e.phase === 'rolling' ? 'Rolling initiative' : 'Exploring';
}
/** `local` (the DM's private map record, as the string the device stores), `tracker` (bag.init) and `rules` ({key: value}) are the caller's, kept opaque. */
export function capture(g, {kind = 'snap', label, local = null, tracker = null, rules = {}, now = later(), nameOf, auto = false} = {}) {
  return {...(auto ? {auto: true} : {}), kind, label: String(label || labelOf(g, nameOf)).slice(0, 60), at: now, round: g.enc && g.enc.round || 0, pub: pubOf(g), party: partyOf(g), local, tracker: copy(tracker), rules: copy(rules)};
}
/** The store is {initial, final, snaps[]}. initial and final replace; snaps keep the newest SNAP_MAX. */
export function addSnap(store, snap) {
  const s = {initial: null, final: null, snaps: [], ...(store || {})};
  if (snap.kind === 'initial') return {...s, initial: snap};
  if (snap.kind === 'final') return {...s, final: snap};
  let snaps = [...s.snaps, snap];
  if (snap.auto) { let n = 0; snaps = snaps.slice().reverse().filter(x => !x.auto || ++n <= AUTO_MAX).reverse(); }   // automatic round-start snapshots keep the newest few so they do not crowd out the DM's own
  return {...s, snaps: snaps.slice(-SNAP_MAX)};
}
export const dropSnap = (store, at) => ({...store, snaps: (store.snaps || []).filter(x => x.at !== at)});
/** The payload for the DM-only g/restore op: the public layer only, so no secret ever travels. */
export const restoreOp = snap => ({pub: snap.pub, label: snap.label});
/** What to apply to each character to bring the table's HP back to the snapshot: [{cid, heal} | {cid, dmg}], only where it differs. */
export function hpDeltas(g, snap) {
  const now = partyOf(g), out = [];
  for (const [cid, p] of Object.entries(snap.party || {})) {
    const c = now[cid]; if (!c || !c.hp || !p.hp) continue;
    const d = p.hp.cur - c.hp.cur;
    if (d > 0) out.push({cid, heal: d}); else if (d < 0) out.push({cid, dmg: -d});
  }
  return out;
}
/** Those that other phones must be asked to put right: not the sheets on this device (`here(cid)`), nor the character `owner` ('c:' + id), whose own phone takes its step back by itself. */
export const remoteDeltas = (g, snap, here, owner = null) => hpDeltas(g, snap).filter(d => !here(d.cid) && 'c:' + d.cid !== owner);

/* What play uses up on a character sheet (run 10 friction 004: a restore gave the HP back but not the spell slots). Kept with the snapshot on the device that holds the sheet; never sent to anyone. */
const SPENT = ['slots', 'pools', 'hdUsed', 'conditions', 'exhaustion', 'death', 'active', 'conc', 'xp', 'form'];
export const sheetOf = c => copy({level: c.level || 1, hp: c.hp ? c.hp.cur ?? c.hp.max : null, ...Object.fromEntries(SPENT.filter(k => c[k] !== undefined).map(k => [k, c[k]])), items: c.items || []});
/** The patch that takes a sheet back: everything spent since, what was in hand, and items used up since. What the character gained or had edited since (new items, a new level with its HP and XP) stays: a rewind must not eat somebody's work. */
export function sheetPatch(c, was) {
  const same = (c.level || 1) === was.level, out = {};
  for (const k of SPENT) if ((k !== 'xp' || same) && JSON.stringify(c[k]) !== JSON.stringify(was[k])) out[k] = copy(was[k]);
  if (c.hp && was.hp !== null && (c.hp.cur ?? c.hp.max) !== was.hp) out.hp = {...c.hp, cur: Math.min(c.hp.max, was.hp)};
  const old = new Map((was.items || []).map(i => [i.id, i])), have = new Set((c.items || []).map(i => i.id));
  const items = [...(c.items || []).map(i => { const o = old.get(i.id); if (!o) return i; const n = {...i}; for (const k of ['equipped', 'qty', 'uses']) if (o[k] === undefined) delete n[k]; else n[k] = o[k]; return n; }), ...(was.items || []).filter(i => !have.has(i.id))];
  if (JSON.stringify(items) !== JSON.stringify(c.items || [])) out.items = copy(items);
  return out;
}
