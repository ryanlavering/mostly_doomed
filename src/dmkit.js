/* DM kit, tier 1 (docs/design/dm-kit.md): the pure part. Tracker rows with HP, AC, conditions and a defeated flag; the 5e condition list
   (rules text, no monster data); group expansion ("Goblin x3"); damage and heal; Next that skips the defeated; tie moves; monster presets;
   secret rolls. DOM and storage are in main.js / charui.js. */

/** The 5e conditions (rules, not creature data). */
export const CONDITIONS = ['Blinded', 'Charmed', 'Deafened', 'Exhausted', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious', 'Concentrating'];
export const LIMITS = { name: 30, conds: 12, cond: 24, rows: 60, presets: 40, group: 20 };
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const clean = s => String(s || '').trim();

/** Conditions as a clean list: text, de-duplicated, capped. */
export function cleanConds(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const c of list) { if (typeof c !== 'string') continue; const t = clean(c).slice(0, LIMITS.cond), k = t.toLowerCase(); if (t && !seen.has(k)) { seen.add(k); out.push(t); } }
  return out.slice(0, LIMITS.conds);
}
export function toggleCond(list, name, on) {
  const cur = cleanConds(list), has = cur.some(c => c.toLowerCase() === clean(name).toLowerCase());
  const want = on === undefined ? !has : !!on;
  if (want && !has) return cleanConds([...cur, name]);
  if (!want && has) return cur.filter(c => c.toLowerCase() !== clean(name).toLowerCase());
  return cur;
}

/** A tracker row as stored: name and total always; kind, hp, ac, conds, dead, cid and ts when set. */
export function cleanRow(r) {
  if (!r || typeof r.name !== 'string' || !Number.isFinite(+r.total)) return null;
  const out = { name: r.name.slice(0, LIMITS.name), total: +r.total };
  if (r.ts) out.ts = r.ts;
  if (r.kind === 'monster' || r.kind === 'pc') out.kind = r.kind;
  if (r.hp && isInt(+r.hp.max, 1, 9999)) { const max = +r.hp.max, cur = r.hp.cur === undefined ? max : Math.max(-9999, Math.min(max, Math.floor(+r.hp.cur))); out.hp = { max, cur: Number.isFinite(cur) ? cur : max }; }
  if (r.ac !== undefined && isInt(+r.ac, 0, 40)) out.ac = +r.ac;
  const conds = cleanConds(r.conds); if (conds.length) out.conds = conds;
  if (r.dead) out.dead = true;
  if (typeof r.cid === 'string' && r.cid) out.cid = r.cid.slice(0, 40);
  if (r.pk && typeof r.pk.p === 'string' && typeof r.pk.n === 'string') out.pk = { p: r.pk.p.slice(0, 40), n: r.pk.n.slice(0, 60) };   // where a monster came from (pack id, name): its attacks can be rolled from the row
  return out;
}

/** Damage ('damage'), healing ('heal') or an exact value ('set') on a row's HP. A monster at 0 is marked defeated; healing above 0 clears it. Returns {ok,row,from} or {error}. */
export function rowHp(row, kind, n) {
  if (!row.hp) return { error: 'this row has no HP' };
  n = Math.floor(+n); if (!Number.isFinite(n) || n < 0 || n > 9999) return { error: 'enter a whole number of 0 or more' };
  const from = row.hp.cur, max = row.hp.max, next = kind === 'damage' ? from - n : kind === 'heal' ? from + n : kind === 'set' ? n : NaN;
  if (Number.isNaN(next)) return { error: 'kind must be damage, heal or set' };
  const cur = Math.max(0, Math.min(max, next)), r = { ...row, hp: { max, cur } };
  if (r.kind !== 'pc' && !r.cid) { if (cur === 0) r.dead = true; else if (row.dead && cur > 0) delete r.dead; }
  return { ok: true, row: r, from };
}

/** The next turn index, skipping defeated rows; wraps and counts a round. If everyone is defeated it just steps one. */
export function nextTurn(rows, turn, round) {
  const n = rows.length; if (!n) return { turn: 0, round };
  let t = turn, r = round;
  for (let k = 0; k < n; k++) { t++; if (t >= n) { t = 0; r++; } if (!rows[t].dead) return { turn: t, round: r }; }
  t = turn + 1; r = round; if (t >= n) { t = 0; r++; } return { turn: t, round: r };
}

/** Rows for a group add: "Goblin" x3 gives Goblin 1..3. A given score is shared; otherwise each rolls d20 + mod (rng is a 0..1 source). */
export function groupRows({ name, count = 1, score, mod = 0, hp, ac, kind, pk }, rng = Math.random) {
  const n = Math.max(1, Math.min(LIMITS.group, Math.floor(+count) || 1)), base = clean(name) || 'Entry', m = Math.floor(+mod) || 0;
  const hasScore = score !== undefined && score !== '' && Number.isFinite(+score), rows = [];
  for (let i = 0; i < n; i++) {
    const total = hasScore ? +score : 1 + Math.floor(rng() * 20) + m;
    const row = { name: (n > 1 ? `${base} ${i + 1}` : base).slice(0, LIMITS.name), total, ...(kind ? { kind } : (n > 1 || hp || ac) ? { kind: 'monster' } : {}) };
    if (pk) row.pk = pk; if (hp) row.hp = { max: +hp, cur: +hp }; if (ac !== undefined && ac !== '' && ac !== null) row.ac = +ac;
    const c = cleanRow(row); if (c) rows.push(c);
  }
  return rows;
}

/** Tie moves: swap a row with its neighbour only when both have the same score (a hand-set order for ties). Returns the new index or -1. */
export function moveTie(rows, i, dir) {
  const j = i + dir; if (!rows[i] || !rows[j] || rows[i].total !== rows[j].total) return -1;
  [rows[i], rows[j]] = [rows[j], rows[i]]; return j;
}
export const isTie = (rows, i) => !!rows[i] && !!((rows[i - 1] && rows[i - 1].total === rows[i].total) || (rows[i + 1] && rows[i + 1].total === rows[i].total));

/** Monster presets (name, HP, AC, initiative modifier): the DM's own, saved in the bag; nothing is shipped. */
export function cleanPresets(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const p of list) {
    if (!p || typeof p.name !== 'string' || !clean(p.name)) continue;
    const name = clean(p.name).slice(0, LIMITS.name), k = name.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    const o = { name }; if (isInt(+p.hp, 1, 9999)) o.hp = +p.hp; if (p.ac !== undefined && isInt(+p.ac, 0, 40)) o.ac = +p.ac; if (p.mod !== undefined && isInt(+p.mod, -20, 20)) o.mod = +p.mod; out.push(o);
  }
  return out.slice(0, LIMITS.presets);
}
export function savePreset(list, p) { const cur = cleanPresets(list), k = clean(p.name).toLowerCase(); return cleanPresets([...cur.filter(x => x.name.toLowerCase() !== k), p]); }

/** Secret rolls: one place decides what leaves the device (copy, bag file, a future share). A DM screen later can widen this (hide by default, reveal on tap). */
export const isSecret = e => !!(e && e.secret);
export const publicLog = log => (Array.isArray(log) ? log : []).filter(e => !isSecret(e));
