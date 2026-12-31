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
/** Cover (SRD 5.1): half +2 AC, three-quarters +5 AC, total cover means it cannot be targeted directly. Set per tracker row (cover is about where the target stands, not who it is). */
export const COVER = [{ pct: 50, label: 'Half', name: 'Half cover', ac: 2 }, { pct: 75, label: '¾', name: 'Three-quarters cover', ac: 5 }, { pct: 100, label: 'Full', name: 'Full cover', ac: null }];
export const coverOf = row => COVER.find(c => c.pct === (row && row.cover)) || null;
export function cleanRow(r) {
  if (!r || typeof r.name !== 'string' || !Number.isFinite(+r.total)) return null;
  const out = { name: r.name.slice(0, LIMITS.name), total: +r.total };
  if (r.ts) out.ts = r.ts;
  if (r.kind === 'monster' || r.kind === 'pc') out.kind = r.kind;
  if (r.hp && isInt(+r.hp.max, 1, 9999)) { const max = +r.hp.max, cur = r.hp.cur === undefined ? max : Math.max(-9999, Math.min(max, Math.floor(+r.hp.cur))); out.hp = { max, cur: Number.isFinite(cur) ? cur : max }; }
  if (r.ac !== undefined && isInt(+r.ac, 0, 40)) out.ac = +r.ac;
  const conds = cleanConds(r.conds); if (conds.length) out.conds = conds;
  if (COVER.some(c => c.pct === +r.cover)) out.cover = +r.cover;
  if (r.dead) out.dead = true;
  if (isInt(r.small, 1, 5)) out.small = r.small; if (r.part === true) out.part = true;   // MD-149: an ooze that was split
  if (Number.isInteger(r.run) && r.run > 0) out.run = r.run;   // MD-132: it lost heart in that fight
  if (r.grit && typeof r.grit === 'object') { const x = r.grit, o = { ...(x.spent === true ? { spent: true } : {}), ...(x.quelled === true ? { quelled: true } : {}), ...(typeof x.at === 'string' && /^\d+\|\d+$/.test(x.at) ? { at: x.at } : {}), ...Object.fromEntries(['heads', 'lost'].filter(k => isInt(x[k], 1, 99)).map(k => [k, x[k]])), ...(x.burnt === true ? { burnt: true } : {}), ...(x.mine === true ? { mine: true } : {}), ...(x.cut && typeof x.cut.at === 'string' && /^\d+\|\d+$/.test(x.cut.at) && isInt(x.cut.n, 1, 9999) ? { cut: { at: x.cut.at, n: x.cut.n } } : {}) }; if (Object.keys(o).length) out.grit = o; }   // MD-155: what is left of its toughness (hardy.js)
  if (isInt(r.sure, 1, 9)) out.sure = r.sure;   // MD-162: failed saves it has shrugged off
  if (r.used && typeof r.used === 'object') { const u = Object.fromEntries(Object.entries(r.used).slice(0, 4).filter(([k, v]) => k.length <= 40 && typeof v === 'string' && /^\d+\|\d+$/.test(v))); if (Object.keys(u).length) out.used = u; }   // MD-150: a breath weapon that has not come back yet
  if (r.cast && typeof r.cast === 'object') { const u = Object.fromEntries(Object.entries(r.cast).slice(0, 12).filter(([k, v]) => k.length <= 40 && isInt(v, 1, 20))); if (Object.keys(u).length) out.cast = u; }   // MD-167: spell slots and daily spells it has used
  if (r.holds && typeof r.holds === 'object' && ['spell', 'cond', 'on'].every(k => typeof r.holds[k] === 'string' && r.holds[k].length <= 60) && isInt(r.holds.hp, 0, 9999)) out.holds = { spell: r.holds.spell, cond: r.holds.cond, ...(/^[a-z-]{3,20}$/.test(r.holds.boon || '') ? { boon: r.holds.boon } : {}), on: r.holds.on, hp: r.holds.hp };   // and the one it concentrates on
  if (r.blade && typeof r.blade === 'object') { const b = r.blade; if (typeof b.name === 'string' && b.name.length <= 40 && /^\d{1,2}d\d{1,2}([+-]\d{1,2})?$/.test(b.dmg) && /^[a-z]{3,20}$/.test(b.type) && isInt(b.bonus, -5, 20) && ['x', 'y', 'fly', 'fight', 'end'].every(k => isInt(b[k], 0, 99999))) out.blade = { name: b.name, dmg: b.dmg, type: b.type, bonus: b.bonus, fly: b.fly, fight: b.fight, end: b.end, x: b.x, y: b.y }; }   // MD-196: its weapon of force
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

/** Advisory notes for a roll made by a character who has conditions (PD-142.14.40). Nothing is changed in the roll: the player and DM decide.
 *  tags: the roll's tags ('attack' | 'check' | 'save' ...). Rules paraphrase the SRD 5.1 (CC-BY-4.0). Returns a list of short sentences. */
/** What the character's conditions do to movement, as plain advisory lines (never changes the speed shown). */
export function speedAdvice(conds, exhaustion = 0) {
  const has = n => (conds || []).some(c => String(c.name || c).toLowerCase() === n.toLowerCase()), out = [];
  const zero = ['Grappled', 'Restrained', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'].filter(has);
  if (zero.length) out.push(`${zero.join(', ')}: speed is 0.`);
  if (has('Prone')) out.push('Prone: crawling costs 1 extra foot per foot; standing up costs half your movement.');
  if (has('Exhausted')) { const lv = Math.max(1, exhaustion | 0); out.push(`Exhausted level ${lv}: ` + [lv >= 2 ? 'speed halved' : '', lv >= 4 ? 'hit point maximum halved' : '', lv >= 5 ? 'speed 0' : '', lv >= 6 ? 'death' : ''].filter(Boolean).join(', ').replace(/^$/, 'disadvantage on ability checks') + '.'); }
  return out;
}
export function conditionAdvice(conds, tags = []) {
  const has = new Set(cleanConds(conds || [])), atk = tags.includes('attack'), chk = tags.includes('check'), sv = tags.includes('save'), out = [];
  const dis = (c, what) => { if (has.has(c)) out.push(`${c}: disadvantage on ${what} (advisory)`); };
  if (atk) { dis('Blinded', 'attack rolls'); dis('Poisoned', 'attack rolls'); dis('Prone', 'attack rolls'); dis('Restrained', 'attack rolls'); dis('Frightened', 'attack rolls while the source of fear is in sight'); }
  if (chk) { dis('Poisoned', 'ability checks'); dis('Frightened', 'ability checks while the source of fear is in sight'); dis('Exhausted', 'ability checks'); }
  if (sv) { if (has.has('Restrained')) out.push('Restrained: disadvantage on Dexterity saves (advisory)'); for (const c of ['Paralyzed', 'Stunned', 'Unconscious']) if (has.has(c)) out.push(`${c}: automatically fails Strength and Dexterity saves (advisory)`); }
  if (atk || chk) for (const c of ['Incapacitated', 'Paralyzed', 'Stunned', 'Unconscious']) if (has.has(c)) out.push(`${c}: cannot take actions or reactions (advisory)`);
  return out;
}

/** Conditions that change the d20 itself (SRD 5.1), applied automatically since v5.0: { adv: [names], dis: [names] } for a roll with these tags.
 *  tags: 'attack' | 'check' | 'save' ('death' = a death save, which is no ability save). ability: the roll's ability key ('dex'...) or null.
 *  Frightened is applied as if the source of fear is in sight; the player cancels it with the Advantage toggle (they cancel each other). */
export function conditionDice(conds, tags = [], ability = null, exhaustion = 0) {
  const has = new Set(cleanConds(conds || [])), atk = tags.includes('attack'), chk = tags.includes('check'), sv = tags.includes('save') && !tags.includes('death'), adv = [], dis = [];
  const d = (c, on) => { if (on && has.has(c)) dis.push(c); };
  d('Blinded', atk); d('Poisoned', atk || chk); d('Prone', atk); d('Restrained', atk || (sv && ability === 'dex')); d('Frightened', atk || chk);
  { const lv = has.has('Exhausted') ? Math.max(1, exhaustion | 0) : 0; if (lv >= 1 && chk) dis.push(lv > 1 || exhaustion ? `Exhausted ${lv}` : 'Exhausted'); if (lv >= 3 && (atk || sv)) dis.push(`Exhausted ${lv}`); }   /* SRD 5.1: level 1 checks, level 3 attacks and saves; a bare Exhausted chip counts as level 1 */
  if (atk && has.has('Invisible')) adv.push('Invisible');
  return { adv, dis };
}
/** The condition lines that stay advice after conditionDice has taken the d20 effects (auto-fails and lost actions). */
export function conditionNotes(conds, tags = []) {
  return conditionAdvice(conds, tags).filter(t => /automatically fails|cannot take actions/.test(t));
}

/** One-line rule reminders for each condition (paraphrasing SRD 5.1, CC-BY-4.0), shown as the chip tooltip in the tracker (PD-142.14.19). */
export const CONDITION_TEXT = {
  Blinded: "Can't see; fails sight checks. Attacks against it have advantage, its attacks have disadvantage.",
  Charmed: "Can't attack the charmer or target it with harmful effects; the charmer has advantage on social checks against it.",
  Deafened: "Can't hear; fails checks that need hearing.",
  Exhausted: 'Levels 1-6: disadvantage on checks, speed halved, disadvantage on attacks and saves, HP maximum halved, speed 0, death.',
  Frightened: 'Disadvantage on checks and attacks while the source of fear is in sight; cannot move closer to it.',
  Grappled: 'Speed 0. Ends if the grappler is incapacitated or it is moved out of reach.',
  Incapacitated: "Can't take actions or reactions.",
  Invisible: "Can't be seen without magic. Its attacks have advantage, attacks against it have disadvantage.",
  Paralyzed: "Incapacitated, can't move or speak. Fails Str and Dex saves; attacks against it have advantage, and hits within 5 ft are critical.",
  Petrified: 'Turned to stone: incapacitated, unaware, resistant to all damage, fails Str and Dex saves, attacks against it have advantage.',
  Poisoned: 'Disadvantage on attack rolls and ability checks.',
  Prone: 'Can only crawl. Disadvantage on its attacks; attacks against it have advantage within 5 ft, disadvantage from farther.',
  Restrained: 'Speed 0. Its attacks and Dex saves have disadvantage; attacks against it have advantage.',
  Stunned: "Incapacitated, can't move, speaks falteringly. Fails Str and Dex saves; attacks against it have advantage.",
  Unconscious: 'Incapacitated, drops what it holds, falls prone. Fails Str and Dex saves; attacks against it have advantage, and hits within 5 ft are critical.',
  Concentrating: 'Holding a spell. Taking damage needs a Constitution save (DC 10 or half the damage, whichever is higher) or the spell ends.',
};
