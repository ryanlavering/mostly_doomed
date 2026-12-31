/* MD-50: spells and features that change somebody's rolls for a while (Bless, Bane, Guidance, a paladin's Sacred Weapon: `self`, only on its owner, over when they fall). Rules and the tick; no DOM.
   g.boons[key].spells = {bless: {by, until?}}: public. A character's own sheet has the switch and rolls the d4 with everything else; the device that holds the sheet follows the table (tickBoons).
   Monsters and allies have no sheet: spellDie gives their d4 where they roll. The spell ends with its caster's concentration, the fight, ten rounds, or its one use (Guidance). */
import { tell } from './events.js';
import { gap, distOf } from './range.js';
import { mayReact } from './offturn.js';
import { roundOf } from './encounter.js';
import { out, nameOf, boonsOf, give, without } from './powers.js';
import { GROUND, mires, inMire, endMire, turnMire, keepsMire, raiseMire } from './mire.js';   // MD-209

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
/** What each does: `fight` = over when the fight is, `once` = used up by one roll, `sign` for attacks and saves, `foe` = only by a failed save, `free` = no concentration. The ids are the sheet's switches (effects.js). */
export const BOONS = {bless: {name: 'Bless', word: 'blessed', sign: 1, fight: true}, bane: {name: 'Bane', word: 'under Bane', sign: -1, fight: true, foe: true}, guidance: {name: 'Guidance', word: 'guided', sign: 0, once: true}, turned: {name: 'Turning', word: 'turned: it flees', sign: 0, fight: true, foe: true, free: true}, 'sacred-weapon': {name: 'Sacred Weapon', word: 'sacred weapon', sign: 0, fight: true, free: true, self: true},
  // MD-203: `ac` for whoever has it, `dice` more with every weapon hit (on the marked one only, with `mark`), all added by the table; `mark` = on one foe, without a save, and it moves on when that one falls
  'shield-of-faith': {name: 'Shield of Faith', word: 'shielded by faith, +2 AC', sign: 0, fight: true, table: true, ac: 2}, 'divine-favor': {name: 'Divine Favor', word: 'divine favor, +1d4 with weapons', sign: 0, fight: true, table: true, self: true, dice: '1d4', type: 'radiant', says: 'calls on divine favor'},
  shield: {name: 'Shield', word: 'behind a Shield, +5 AC', sign: 0, fight: true, free: true, table: true, self: true, ac: 5, brief: true, stops: 'Magic Missile', says: 'throws up a Shield'},   // MD-217: with the reaction, until its next turn begins (`brief`)
  'hunters-mark': {name: "Hunter's Mark", word: 'marked by a hunter', sign: 0, fight: true, table: true, mark: true, dice: '1d6'},
  // MD-206: on whoever an area caught. `conds` come with it (conds.js namesOn), `esc` = a Strength check against its DC ends it, `glows` = attacks on it have advantage and it cannot be unseen, `wakes` = damage or a shake ends it, `pool` = no save: the DM's device says whom the dice reach
  entangle: {name: 'Entangle', word: 'held by vines', sign: 0, fight: true, foe: true, table: true, conds: ['restrained'], esc: true, says: 'is caught in the vines: restrained'}, 'faerie-fire': {name: 'Faerie Fire', word: 'outlined in light', sign: 0, fight: true, foe: true, table: true, glows: true, says: 'is outlined in light: attacks on it have advantage'},
  sleep: {name: 'Sleep', word: 'asleep', sign: 0, fight: true, foe: true, free: true, table: true, conds: ['unconscious'], wakes: true, pool: true, says: 'falls asleep'},
  // MD-207: `again` = a new save (that ability) at the end of each of its turns; `sore` = another, with advantage, whenever it is hurt; `falls` = it lies down; `turn` = its conditions hold only during its next turn, which begins with it lying down, and then it is over
  'hold-person': {name: 'Hold Person', word: 'held by magic', sign: 0, fight: true, foe: true, table: true, conds: ['paralyzed'], again: 'wis', says: 'is paralyzed'}, 'hold-monster': {name: 'Hold Monster', word: 'held by magic', sign: 0, fight: true, foe: true, table: true, conds: ['paralyzed'], again: 'wis', says: 'is paralyzed'},
  laughter: {name: 'Hideous Laughter', word: 'laughing helplessly', sign: 0, fight: true, foe: true, table: true, conds: ['incapacitated'], again: 'wis', sore: true, falls: true, says: 'falls over laughing'}, blindness: {name: 'Blindness/Deafness', word: 'blinded by magic', sign: 0, fight: true, foe: true, free: true, table: true, conds: ['blinded'], again: 'con', says: 'is blinded'},
  command: {name: 'Command', word: 'under a command', sign: 0, fight: true, foe: true, free: true, table: true, conds: ['incapacitated'], turn: true, says: 'must grovel on its next turn'}, web: {name: 'Web', word: 'stuck in webs', sign: 0, fight: true, foe: true, table: true, conds: ['restrained'], esc: true, says: 'is stuck in the webs: restrained'},
  'spirit-guardians': {name: 'Spirit Guardians', word: 'among guardian spirits', sign: 0, fight: true, table: true, self: true, says: 'calls up guardian spirits'},   // MD-234: the ground around them is mire.js's
  blessing: {name: 'Bless', word: 'blessing all within 15 ft', sign: 0, fight: true, free: true, self: true, table: true, says: 'blesses everybody near'}};   // `table`: no switch on the sheet, the table adds it (auraPlus)
const ROUNDS = 10;   // a minute
export const spellsOn = (g, k) => boonsOf(g, k).spells || {};
export const boonWords = (g, k) => Object.keys(spellsOn(g, k)).map(n => BOONS[n].word);
export const lay = (g, k, name, by, dc = 0) => give(g, k, {spells: {...spellsOn(g, k), [name]: {by, ...((BOONS[name].esc || BOONS[name].again) && dc ? {dc} : {}), ...(g.enc && g.enc.phase === 'combat' ? {until: g.enc.round + ROUNDS} : {})}}});
export const lift = (g, k, name) => { const {[name]: _x, ...left} = spellsOn(g, k); return Object.keys(left).length ? give(g, k, {spells: left}) : without(g, k, 'spells'); };

/** MD-206: the conditions that come with the spells on somebody. */
export const spellConds = (g, k) => Object.entries(spellsOn(g, k)).flatMap(([n, x]) => (BOONS[n] || {}).turn && !x.on ? [] : (BOONS[n] || {}).conds || []);
/** The spell that lights somebody up for every attack, or ''. */
export const glowOn = (g, k) => (BOONS[Object.keys(spellsOn(g, k)).find(n => (BOONS[n] || {}).glows)] || {}).name || '';
/** What damage ends: the names of the spells on `k` that go with the first blow. */
export const wakesOn = (g, k) => Object.keys(spellsOn(g, k)).filter(n => n === 'turned' || (BOONS[n] || {}).wakes);
/** MD-207: the spell on `k` that it can tear itself out of with a Strength check: {name, dc}, or null. */
export const tearable = (g, k) => { const e = Object.entries(spellsOn(g, k)).find(([n, x]) => (BOONS[n] || {}).esc && x.dc); return e ? {name: e[0], dc: e[1].dc} : null; };
/** A turn begins, `k`'s: the saves repeated at the end of a turn are due for whoever just had one, and a command is obeyed. */
export function turnBoons(g, k) {
  g = turnMire(g, k); for (const n of Object.keys(spellsOn(g, k))) if ((BOONS[n] || {}).brief) g = lift(g, k, n);
  const set = (g, o, n, x) => give(g, o, {spells: {...spellsOn(g, o), [n]: x}});
  for (const o of Object.keys(g.boons || {})) for (const [n, x] of Object.entries(spellsOn(g, o))) {
    const B = BOONS[n] || {}, {on, due: _d, ...rest} = x; if (!(B.again || B.turn)) continue;
    if (o === k) { g = set(g, o, n, {...x, on: true}); if (B.turn && !out(g, o)) g = tell(lieDown(g, o), `${nameOf(g, o)} obeys, and grovels.`, {k: 'cond', t: o, w: 'obeys, and grovels'}); }
    else if (on) g = B.turn ? lift(g, o, n) : set(g, o, n, {...rest, due: true});
  }
  return g;
}
const markOf = (n, x) => ({by: x.by, src: BOONS[n].name, save: BOONS[n].again, dc: x.dc});
/** Those saves, as stance.js savesDue lists them; and the ones a blow gives (with advantage). */
export const boonsDue = g => Object.keys(g.boons || {}).flatMap(k => out(g, k) || !g.pos[k] ? [] : Object.entries(spellsOn(g, k)).filter(([n, x]) => x.due && x.dc && (BOONS[n] || {}).again).map(([n, x]) => ({key: k, name: n, boon: true, mark: markOf(n, x)})));
export const soreOn = (g, k) => Object.entries(spellsOn(g, k)).filter(([n, x]) => (BOONS[n] || {}).sore && x.dc).map(([n, x]) => ({key: k, name: n, boon: true, mark: markOf(n, x)}));
/** The card for a repeated save is there. */
export const boonLaid = (g, k, n) => { const {due, ...x} = spellsOn(g, k)[n] || {}; return due ? give(g, k, {spells: {...spellsOn(g, k), [n]: x}}) : g; };
/** Friends asleep within 5 ft that `key` can shake awake. */
export const sleepersBy = (g, key) => g.pos[key] ? Object.keys(g.pos).filter(k => k !== key && (k[0] === 'm') === (key[0] === 'm') && !out(g, k) && spellsOn(g, k).sleep && gap(g.pos[key], g.pos[k], distOf(g)) <= 5) : [];
/** Whom a pool of `n` hit points puts to sleep, the weakest first: `list` = [{k, hp}] of those it can work on. */
export function drowsy(list, n) { const on = []; for (const x of [...list].sort((a, b) => a.hp - b.hp || (a.k < b.k ? -1 : 1))) { if (x.hp > n) break; n -= x.hp; on.push(x.k); } return on; }
const lieDown = (g, k) => ({...g, enc: {...g.enc, stance: {...g.enc.stance, [k]: {...((g.enc.stance || {})[k] || {}), prone: true}}}});

const marksBy = (g, key, name = 'hunters-mark') => Object.keys(g.boons || {}).filter(k => (spellsOn(g, k)[name] || {}).by === key);
/** MD-203: the one it marked has fallen: the mark goes on to another foe for a bonus action, without a slot. */
export const markMoves = (g, key) => { const on = marksBy(g, key); return on.length > 0 && on.every(k => out(g, k) || !g.pos[k]); };
/** What spells add to somebody's AC. Two of the same do not add up. */
export const spellAc = (g, k) => Object.keys(spellsOn(g, k)).reduce((n, s) => n + (BOONS[s].ac || 0), 0);
/** What spells add to a weapon hit by `key` on `target`: [{damage, type, why}]. */
export const spellPlus = (g, key, target, at) => at.spell || at.slot ? [] : [...Object.keys(spellsOn(g, key)).filter(n => BOONS[n].self && BOONS[n].dice), ...Object.keys(spellsOn(g, target)).filter(n => BOONS[n].mark && spellsOn(g, target)[n].by === key)].map(n => ({damage: BOONS[n].dice, type: BOONS[n].type || at.type, why: BOONS[n].name}));

/** g/boon {key: the caster, name, on: [keys]}: laid (the cast itself is g/cast); {name, on: [keys], end: true}: over. */
export function reduceBoons(g, op, ctx, h) {   // h: {dm, owns}
  switch (op.k) { case 'g/boon': return setBoon(g, op, h); default: return undefined; }
}
function setBoon(g, op, h) {
  const d = isObj(op.d) ? op.d : {}, b = Object.hasOwn(BOONS, d.name) && BOONS[d.name], isDM = op.a === h.dm, on = Array.isArray(d.on) ? [...new Set(d.on.filter(k => typeof k === 'string'))].slice(0, 12) : [];
  if (b && d.end === true && typeof d.area === 'string') { const a = mires(g).find(a => a.id === d.area && a.boon === d.name); return a && (isDM || h.owns(g, op.a, a.by)) ? endMire(g, a.id) : g; }   // MD-209
  if (!b || !on.length) return g;
  if (d.end === true) {
    const hit = on.filter(k => spellsOn(g, k)[d.name] && (isDM || h.owns(g, op.a, k) || h.owns(g, op.a, spellsOn(g, k)[d.name].by))); if (!hit.length) return g; if (hit.every(k => out(g, k))) return hit.reduce((x, k) => lift(x, k, d.name), g);   // MD-207: nobody needs to hear it of the fallen
   
    const who = hit.map(k => nameOf(g, k)).join(', '); return tell(hit.reduce((x, k) => lift(x, k, d.name), g), `${b.name} ends for ${who}.`, {k: 'power', a: hit[0], w: `${b.name} ends`, x: who});
  }
  if (b.pool) {   // MD-206: the DM's device has counted hit points; asleep, they lie on the ground
    const to = on.filter(k => g.pos[k] && !out(g, k) && !spellsOn(g, k)[d.name]); if (!isDM || !to.length || !g.enc || g.enc.phase !== 'combat') return g;
    return to.reduce((x, k) => tell(lieDown(lay(x, k, d.name, typeof d.by === 'string' ? d.by.slice(0, 40) : ''), k), `${nameOf(g, k)} ${b.says}.`, {k: 'cond', t: k, w: b.says}), g);
  }
  if (b.foe || !g.enc || !g.pos[d.key] || out(g, d.key) || !(isDM || h.owns(g, op.a, d.key)) || (g.enc.phase !== 'combat' && !(g.enc.phase === 'free' && !b.fight))) return g;   // Bane is laid by a failed save (failedBoon)
  if (b.self && on.join() !== d.key) return g;
  if (b.brief) return !isDM || d.key[0] !== 'm' || spellsOn(g, d.key)[d.name] || !mayReact(g, d.key) ? g : tell({...lay(g, d.key, d.name, d.key), reacted: {...g.reacted, [d.key]: roundOf(g)}}, `${nameOf(g, d.key)} ${b.says}.`, {k: 'power', a: d.key, w: b.says, x: '+5 AC until its next turn'});
  if (b.mark) {
    const k = on[0]; if (on.length !== 1 || !g.pos[k] || (k[0] === 'm') === (d.key[0] === 'm') || out(g, k)) return g;
    return tell(lay(marksBy(g, d.key, d.name).reduce((x, o) => lift(x, o, d.name), g), k, d.name, d.key), `${nameOf(g, d.key)} marks ${nameOf(g, k)}: ${b.name}.`, {k: 'power', a: d.key, w: `marks ${nameOf(g, k)}`});
  }
  const to = on.filter(k => g.pos[k] && (k[0] === 'm') === (d.key[0] === 'm') && !out(g, k)); if (!to.length) return g;
  const hurts = GROUND[d.name] && GROUND[d.name].r; if (hurts && !(isDM && Number.isInteger(d.dc) && d.dc > 0 && d.dc <= 30 && /^\d{1,2}d\d{1,2}$/.test(d.dmg) && /^[a-z]{3,20}$/.test(d.type))) return g;
  if (b.self) return tell(lay(hurts ? raiseMire(g, d.key, d.name, op.a + ':' + op.s, d) : g, d.key, d.name, d.key), b.says ? `${nameOf(g, d.key)} ${b.says}.` : `${nameOf(g, d.key)}'s weapon shines: ${b.name}.`, {k: 'power', a: d.key, w: b.says || `takes up ${b.name}`});
  return tell(to.reduce((x, k) => lay(x, k, d.name, d.key), g), `${b.name} is on ${to.map(k => nameOf(g, k)).join(', ')}.`, {k: 'power', a: d.key, w: `puts ${b.name} on ${to.map(k => nameOf(g, k)).join(', ')}`});
}
/** The save against a spell on the table (g/tpl with `boon`): a failure lays it, a corrected result takes it back. */
export function failedBoon(g, k, e, ok, was) {
  if (!e.boon || was === ok || !g.pos[k]) return g; const mine = (spellsOn(g, k)[e.boon] || {}).by === e.by;
  if (e.ends) return ok && mine ? tell(lift(g, k, e.boon), `${nameOf(g, k)} shakes off ${BOONS[e.boon].name}.`, {k: 'cond', t: k, w: `shakes off ${BOONS[e.boon].name}`}) : g;   // MD-207: a repeated save
  return ok ? (mine ? lift(g, k, e.boon) : g) : out(g, k) ? g : (o => BOONS[e.boon].falls && g.enc && g.enc.phase === 'combat' ? lieDown(o, k) : o)((o => BOONS[e.boon].says && !mine ? tell(o, `${nameOf(g, k)} ${BOONS[e.boon].says}.`, {k: 'cond', t: k, w: BOONS[e.boon].says}) : o)(lay(g, k, e.boon, e.by || '', e.dc)));
}
/** MD-141: the +1 of the second edition's Bless on an attack: for its caster and every friend within 15 ft of them, wherever they stand now. Two do not add up. */
export function auraPlus(g, k) {
  const p = g.pos[k]; return p && Object.keys(g.boons || {}).some(o => spellsOn(g, o).blessing && !out(g, o) && g.pos[o] && (o[0] === 'm') === (k[0] === 'm') && (o === k || gap(p, g.pos[o], distOf(g)) <= 15)) ? 1 : 0;
}
/** What a monster or an ally adds to (or takes from) an attack or a save; 0 for a character, whose sheet rolls it. */
export function spellDie(g, k, rng = Math.random) {
  return k[0] === 'c' && !boonsOf(g, k).form ? 0 : Object.keys(spellsOn(g, k)).reduce((n, s) => BOONS[s].sign ? n + BOONS[s].sign * (1 + Math.floor(rng() * 4)) : n, 0);
}

/* What this device has switched on, kept over a reload: 'cid|bless' = the switch on the sheet, 'cid>bless' = this caster's spell is on somebody. */
const KEY = 'md.table.boons';
const readLaid = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } };
const saveLaid = s => { try { localStorage.setItem(KEY, JSON.stringify([...s].slice(-60))); } catch { /* private mode */ } };
/** Every tick, on every device: end what is over, and make the sheets here follow the table. */
export function tickBoons(t, g, me, isDM, pd, laid = readLaid(), keep = saveLaid) {
  const all = Object.keys(g.boons || {}).flatMap(k => Object.entries(spellsOn(g, k)).map(([name, x]) => ({k, name, ...x})));
  if (g.halt || !pd || !pd.charOps || (!all.length && !laid.size && !mires(g).length)) return;
  const sheet = cid => ((pd.bag && pd.bag.characters) || []).find(c => c.id === cid), conc = ch => (Object.keys((ch && ch.active) || {}).find(k => k.startsWith('conc:')) || '').slice(5).toLowerCase().replace(/’/g, "'"), called = n => BOONS[n].name.toLowerCase(), was = [...laid].join();
  const fight = !!g.enc && g.enc.phase === 'combat', done = x => t.submit('g/boon', {name: x.name, on: [x.k], end: true}), flip = (cid, name, on) => { const a = {...(sheet(cid).active || {})}; if (!!a[name] === on) return; if (on) a[name] = true; else delete a[name]; pd.charOps.edit(cid, {active: a}); pd.save(); try { pd.refreshSheet && pd.refreshSheet(); } catch { /* no sheet open */ } };
  for (const a of mires(g)) {   // MD-209: the ground goes with the spell
    const by = a.by.slice(2), caster = sheet(by); if (caster) laid.add(`${by}>${a.boon}`);
    if ((caster && conc(caster) !== called(a.boon)) || (isDM && (!fight || g.enc.round >= a.until || (GROUND[a.boon].r && !spellsOn(g, a.by)[a.boon])))) t.submit('g/boon', {name: a.boon, area: a.id, end: true});
    else if (isDM && GROUND[a.boon].catches && !GROUND[a.boon].r) for (const x of all) if (x.name === a.boon && x.by === a.by && g.pos[x.k] && !inMire(a, g.pos[x.k])) done(x);   // pushed out of the webs
  }
  for (const x of all) {
    const by = String(x.by).slice(2), caster = sheet(by), cid = x.k.slice(2), mine = x.k[0] === 'c' && sheet(cid), tag = `${cid}|${x.name}`;
    if (caster && !BOONS[x.name].free) laid.add(`${by}>${x.name}`);
    if ((caster && !BOONS[x.name].free && conc(caster) !== called(x.name)) || (isDM && ((x.until && fight && g.enc.round >= x.until) || !g.enc || (BOONS[x.name].fight && !fight) || (BOONS[x.name].self && out(g, x.k)) || (x.k[0] === 'm' && out(g, x.k))))) { done(x); continue; }
    if (!mine || BOONS[x.name].table) continue;
    if (!laid.has(tag)) { laid.add(tag); flip(cid, x.name, true); } else if (!(mine.active || {})[x.name]) { laid.delete(tag); done(x); }   // used up by a roll, or switched off by hand
  }
  const now = t.view().game;
  for (const tag of [...laid]) {
    const [cid, name] = tag.split(/[|>]/), cast = tag.includes('>');
    if (cast ? keepsMire(now, 'c:' + cid, name) || (now.tpl || []).some(x => x.boon === name && x.by === 'c:' + cid) || Object.keys(now.boons || {}).some(k => (spellsOn(now, k)[name] || {}).by === 'c:' + cid) : spellsOn(now, 'c:' + cid)[name]) continue;
    laid.delete(tag); const ch = sheet(cid); if (!ch) continue;
    if (!cast) flip(cid, name, false); else if (BOONS[name] && conc(ch) === called(name)) { pd.charOps.setConcentration(cid, ''); pd.save(); }
  }
  if ([...laid].join() !== was) keep(laid);
}
