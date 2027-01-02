/* v5.1 projection (docs/design/v5.1-table.md): the only functions that turn private state into what the table may see.
   Allow-lists, not deny-lists: a new private field cannot leak because nothing copies it unless named here. */
import { rulesOf, DEFAULT_RULES } from '../characters.js';
export const BANDS = ['healthy', 'bloodied', 'critical', 'defeated'];
/** Fixed thresholds (sessions-and-table-state.md): healthy > 50%, bloodied <= 50%, critical <= 25%, 0 defeated. */
export function bandOf(hp, dead) {
  if (dead) return 'defeated';
  if (!hp || !(hp.max > 0)) return 'healthy';
  if (hp.cur <= 0) return 'defeated';
  const f = hp.cur / hp.max;
  return f <= 0.25 ? 'critical' : f <= 0.5 ? 'bloodied' : 'healthy';
}
const str = (s, n) => String(s == null ? '' : s).slice(0, n);
const int = (v, lo, hi, d = null) => Number.isInteger(+v) && v !== null && v !== '' && +v >= lo && +v <= hi ? +v : d;

/** Tracker rows (DM, private) to what players see. row.vis: 'hidden' | 'band' | 'exact' (default: pc exact, monster band). */
export function projectTracker({rows = [], round = 1, turn = 0} = {}) {
  const out = [];
  rows.forEach((r, i) => {
    if (!r || r.vis === 'hidden') return;
    const pc = r.kind === 'pc', vis = r.vis || (pc ? 'exact' : 'band');
    const o = {name: str(r.name, 30), total: int(r.total, -99, 999, 0), active: i === turn, band: bandOf(r.hp, r.dead), kind: pc ? 'pc' : 'monster'};
    if (vis === 'exact' && r.hp) o.hp = {cur: int(r.hp.cur, -9999, 9999, 0), max: int(r.hp.max, 1, 9999, 1)};
    if (Array.isArray(r.conds)) o.conds = r.conds.slice(0, 12).map(c => str(c, 24));
    if (r.dead) o.dead = true;
    if (typeof r.cid === 'string') o.cid = str(r.cid, 40);
    out.push(o);
  });
  return {round: int(round, 1, 9999, 1), rows: out};
}

/** A character sheet (private) to its public card. Names only the fields the table may see. */
/** MD-292: the spell slots of a character as [[level, left, of], …], only the levels it has; nothing for whoever casts none. */
function slotsPart(l) {
  const out = []; for (const s of Array.isArray(l) ? l.slice(0, 9) : []) { if (!Array.isArray(s)) continue; const lv = int(s[0], 1, 9, 0), of = int(s[2], 1, 9, 0); if (lv && of && !out.some(x => x[0] >= lv)) out.push([lv, int(s[1], 0, of, 0), of]); }
  return out.length ? {slots: out} : {};
}
export function publicCard(ch, derived = {}) {
  return {
    cid: str(ch && ch.id, 40), name: str(ch && ch.name, 40), species: str(ch && ch.species, 30), cls: str(ch && ch.class, 30), level: int(ch && ch.level, 1, 20, 1),
    ac: int(derived.ac, 0, 40), hp: derived.hp ? {cur: int(derived.hp.cur, -9999, 9999, 0), max: int(derived.hp.max, 1, 9999, 1)} : null,
    ...(rulesOf(ch) !== DEFAULT_RULES ? {rules: str(rulesOf(ch), 20)} : {}),   // said only when it is not the default, as g.rules
    conds: Array.isArray(derived.conds) ? derived.conds.slice(0, 12).map(c => str(c, 24)) : [], pp: int(derived.pp, 0, 40), speed: int(derived.speed, 0, 120, 30), init: int(derived.init, -10, 30, 0),
    ...(int(derived.exh, 1, 6, 0) && (derived.conds || []).some(c => /^exhausted/i.test(c)) ? {exh: int(derived.exh, 1, 6, 0)} : {}),   // MD-29: how exhausted: it slows and hinders
    ...(int(derived.dv, 0, 300, 0) ? {dv: int(derived.dv, 0, 300, 0)} : {}),   // MD-102: how far it sees in the dark, in feet
    ...(int(derived.med, 1, 60, 0) ? {med: int(derived.med, 1, 60, 0)} : {})   // MD-153: how good at treating wounds, only for somebody trained and in rules that ask
    , ...(derived.rope === true ? {rope: true} : {}), ...(derived.fly === true ? {fly: true} : {})   // MD-275: who can leave by a window
    , ...(slotsPart(derived.slots))   // MD-292
  };
}
/** The reducer's own allow-list for a published card (a client may send extra fields; they are never stored). */
export const cleanCard = c => publicCard({id: c.cid, name: c.name, species: c.species, class: c.cls, level: c.level, system: c.rules}, {ac: c.ac, hp: c.hp, conds: c.conds, pp: c.pp, speed: c.speed, init: c.init, exh: c.exh, dv: c.dv, med: c.med, rope: c.rope, fly: c.fly, slots: c.slots});
/** A long notation (a word die's list, magic8) is cut with an ellipsis, never silently mid-word (PD-294.11). */
const shortNotation = n => { const t = String(n == null ? '' : n); return t.length <= 40 ? t : t.slice(0, 39) + '…'; };
/** A roll log entry to a public roll event, or null when secret. */
export function publicRoll(e) {
  if (!e || e.secret || (!e.notation && !e.label && (e.total === undefined || e.total === ''))) return null;   // a rest or a note in the log is not a roll (run 7 friction 029: "Rolls · : 0")
  return {label: str(e.label, 60), notation: shortNotation(e.notation), faces: Array.isArray(e.faces) && e.faces.every(f => typeof f === 'number' && Number.isFinite(f)) ? e.faces.slice(0, 40).map(f => int(f, -999, 9999, 0)) : [], total: typeof e.total === 'string' ? str(e.total, 40) : int(e.total, -9999, 99999, 0), detail: str(e.detail, 120), notes: Array.isArray(e.notes) ? e.notes.slice(0, 6).map(n => str(n, 80)) : []};
}

/** DM rebuild (JC-109/JC-123): a tracker seeded from the last projection when the old DM device is gone. Exact HP survives only for rows that were shown exactly;
    a monster known only by its band gets a '≈band' condition and no HP, never a made-up number. */
export function rebuildTracker(proj) {
  const rows = ((proj && proj.rows) || []).map(r => {
    const o = {name: r.name, total: r.total, kind: r.kind === 'pc' ? 'pc' : 'npc'};
    if (r.hp) o.hp = {cur: r.hp.cur, max: r.hp.max};
    const conds = [...(r.conds || [])];
    if (!r.hp && r.band && r.band !== 'healthy') conds.push('≈' + r.band);
    if (conds.length) o.conds = conds;
    if (r.dead || r.band === 'defeated') o.dead = true;
    if (r.cid) o.cid = r.cid;
    return o;
  });
  const turn = Math.max(0, ((proj && proj.rows) || []).findIndex(r => r.active));
  return {round: (proj && proj.round) || 1, turn, rows};
}

/** The DM's full map to what players may see (JC-133): unrevealed cells read as unknown ('u'), secret doors as solid ('s'), traps and notes are not copied.
    full = {w, h, cells[], unrevealed?: ['x,y'...], secret?: ['x,y'...], label?}. Allow-list: only w, h, cells, the label, time and weather (PD-450), and the ways in and out on squares they have seen (MD-82) leave. */
import { encode } from '../map/grid.js';
import { moodPart } from '../map/scenetables.js';
import { shownLay } from '../map/floors.js';
import { seenWays } from '../map/entries.js';
export function projectMap(full) {
  const cells = full.cells.slice(), at = s => { const [x, y] = String(s).split(',').map(Number); return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < full.w && y < full.h ? y * full.w + x : -1; };
  for (const s of full.secret || []) { const i = at(s); if (i >= 0) cells[i] = 's'; }
  for (const s of full.unrevealed || []) { const i = at(s); if (i >= 0) cells[i] = 'u'; }
  const bg = full.bg && /^[0-9a-f]{32}$/.test(full.bg.hash) ? {hash: full.bg.hash, w: int(full.bg.w, 1, 4000, 1), h: int(full.bg.h, 1, 4000, 1)} : null;
  const mood = moodPart(full); if (mood.mood && mood.mood.lay) { const lay = shownLay(mood.mood.lay, cells), { lay: _l, ...rest } = mood.mood; mood.mood = { ...rest, ...(lay ? { lay } : {}) }; }   // MD-277: the ground of a square nobody has seen is not told
  return {enc: encode({w: full.w, h: full.h, cells}), label: str(full.label, 40), ...(bg ? {bg} : {}), ...(full.sight ? {sight: true} : {}), ...mood, ...seenWays({w: full.w, h: full.h, cells}, full.entries)};
}

/** The character a tracker row stands for: its cid, or (a row typed by hand in the tracker has none) the one table character with the same name (playtest run 6 P1: turn-gated moves were unusable for hand-typed PC rows). */
export const rowCid = (cardList, r) => {
  if (!r) return undefined; if (r.cid) return r.cid;
  const nm = String(r.name || '').trim().toLowerCase(); if (!nm) return undefined;
  const m = cardList.filter(c => c && c.card && c.card.cid && String(c.card.name || '').trim().toLowerCase() === nm);
  return m.length === 1 ? m[0].card.cid : undefined;
};
