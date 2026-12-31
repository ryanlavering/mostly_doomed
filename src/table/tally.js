/* MD-95 (owner, 2026-12-25): "list somewhere how many maps/encounters have been completed, and when the game wraps up (everyone dies) I want a score sheet". Pure (no DOM), the same on every device.
   g.events keeps only the last 60, so what the score sheet needs is added up as it happens:
   g.tally = {maps: places left alive, won: fights that ended with somebody standing, ran: fights fled, foes, big: the hardest blow {nm, n, foe}, from: the first place, t0: the clock at the start, back: brought back from the dead, neu: newcomers,
              lost: [{cid, nm, by, at, lv?: their level, t?: the clock when they died}] the dead who stayed dead, who: {cid: {nm, foes, dmg, crit, miss, down}},
              first: {cid: nm} who set out (nobody who came after the first fight was won, the first map left or the first hero lost), end: {nm, maps} the last of them, and how far they came (MD-116),
              saved: {n, cid, nm} how often a 20 on a death save got somebody up when the whole party was down, and who did it last (MD-118)}
   Only what the table was told is counted: events never name a creature nobody has seen. */
import { tell } from './events.js';

const LOST_MAX = 24, WHO_MAX = 40, BLOWS = new Set(['hit', 'shot', 'crit', 'burn', 'save', 'hurt']);
export const emptyTally = () => ({maps: 0, won: 0, ran: 0, foes: 0, back: 0, neu: 0, lost: [], who: {}});
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, num = v => Number.isInteger(v) && v > 0 ? Math.min(v, 1e6) : 0, str = (v, n = 40) => typeof v === 'string' ? v.slice(0, n) : '';
/** As it comes back in a snapshot, checked. */
export function cleanTally(v) {
  if (!v || typeof v !== 'object') return null;
  const o = emptyTally(); for (const k of ['maps', 'won', 'ran', 'foes', 'back', 'neu']) o[k] = num(v[k]);
  if (str(v.from)) o.from = str(v.from); if (Number.isFinite(v.t0)) o.t0 = v.t0;
  if (Object.keys(obj(v.first)).length) o.first = Object.fromEntries(Object.entries(v.first).slice(0, WHO_MAX).map(([k, nm]) => [k.slice(0, 40), str(nm)])); if (str(obj(v.end).nm)) o.end = {nm: str(v.end.nm), maps: num(v.end.maps)};
  if (num(obj(v.saved).n)) o.saved = {n: num(v.saved.n), cid: str(v.saved.cid), nm: str(v.saved.nm)};
  const b = obj(v.big); if (num(b.n)) o.big = {nm: str(b.nm), n: num(b.n), foe: str(b.foe)};
  o.lost = (Array.isArray(v.lost) ? v.lost : []).slice(-LOST_MAX).map(x => ({cid: str(obj(x).cid), nm: str(obj(x).nm), by: str(obj(x).by), at: str(obj(x).at), ...(num(obj(x).lv) ? {lv: num(x.lv)} : {}), ...(Number.isFinite(obj(x).t) && x.t >= 0 ? {t: x.t} : {})}));
  for (const [cid, w] of Object.entries(obj(v.who)).slice(0, WHO_MAX)) o.who[cid.slice(0, 40)] = {nm: str(obj(w).nm), ...Object.fromEntries(['foes', 'dmg', 'crit', 'miss', 'down'].map(k => [k, num(obj(w)[k])]))};
  return o;
}
/** 'm:Dire Wolf 2' is a Dire Wolf. */
export const kindOf = key => String(key).slice(2).replace(/ \d+$/, '');
export const placeOf = g => String((g.map && g.map.label) || '').split(',')[0].trim();
const cardOf = (g, key) => (Object.values(g.cards || {}).find(c => 'c:' + c.card.cid === key) || {}).card;
export const standing = g => Object.values(g.cards || {}).some(c => !c.away && (g.pos || {})['c:' + c.card.cid] && !(g.dying || {})['c:' + c.card.cid]);
const onMap = g => Object.values(g.cards || {}).filter(c => !c.away && (g.pos || {})['c:' + c.card.cid]);
/** Those who set out: known until the first fight is won, the first map left or the first hero lost. The same object when nothing changed. */
function setOut(n) {
  const t = n.tally || {}; if (t.maps || t.won || (t.lost || []).length) return t.first;
  const now = Object.fromEntries(onMap(n).slice(0, WHO_MAX).map(c => [c.card.cid, str(c.card.name) || 'Somebody'])), keys = Object.keys(now);
  return !keys.length || (t.first && keys.length === Object.keys(t.first).length && keys.every(k => t.first[k] === now[k])) ? t.first : now;
}
/** Is one of those who set out still alive and at the table? */
const firstUp = (n, t) => Object.values(n.cards || {}).some(c => !c.away && t.first[c.card.cid] !== undefined && !t.lost.some(x => x.cid === c.card.cid));
/** Those of the party who live on when the first heroes are gone. */
export const heirs = g => onMap(g).filter(c => ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').map(c => c.card);
const SKIP = new Set(['g/restore', 'g/unstep', 'g/undo']);

/** What `op` adds: `g` before, `n` after. */
export function runTally(g, n, op) {
  if (n === g || SKIP.has(op.k)) return n;
  let o = null; const T = () => o || (o = {...emptyTally(), ...(n.tally || {})});
  const one = (key, add) => { const c = cardOf(n, key) || cardOf(g, key); if (!c) return; const t = T(), cid = key.slice(2), was = t.who[cid] || {nm: str(c.name) || 'Somebody', foes: 0, dmg: 0, crit: 0, miss: 0, down: 0}; if (!t.who[cid] && Object.keys(t.who).length >= WHO_MAX) return; const w = {...was}; for (const k in add) w[k] += add[k]; o = {...t, who: {...t.who, [cid]: w}}; };
  if (n.events !== g.events) {
    const mine = `${op.a}:${op.s}.`, all = n.events || [];
    for (const [i, e] of all.entries()) {
      if (!String(e.id).startsWith(mine)) continue;
      const hero = e.a && e.a[0] === 'c' ? e.a : '', foe = e.t && e.t[0] === 'm' ? e.t : '';
      if (hero && e.k === 'miss') one(hero, {miss: 1});
      if (hero && foe && BLOWS.has(e.k) && e.n) {
        one(hero, {dmg: e.n, crit: e.k === 'crit' ? 1 : 0});
        if (!T().big || e.n > T().big.n) o = {...T(), big: {nm: T().who[hero.slice(2)] ? T().who[hero.slice(2)].nm : '', n: e.n, foe: str(kindOf(foe))}};
      }
      if (e.k === 'down' && foe) {
        o = {...T(), foes: T().foes + 1};
        const last = all.slice(0, i).reverse().find(x => x.t === foe && x.a && BLOWS.has(x.k)); if (last && last.a[0] === 'c') one(last.a, {foes: 1});
      }
    }
  }
  { const f = n.cards !== g.cards || n.pos !== g.pos ? setOut(n) : undefined; if (f && f !== (n.tally || {}).first) o = {...T(), first: f}; }
  if (n.dying !== g.dying) for (const [key, x] of Object.entries(n.dying || {})) {
    const was = (g.dying || {})[key]; if (key[0] !== 'c' || !x) continue;
    if (!was) one(key, {down: 1});
    if (x.st === 'dead' && !(was && was.st === 'dead')) {
      const c = cardOf(n, key), hit = [...(n.events || [])].reverse().find(e => e.t === key && e.a && e.a[0] === 'm' && BLOWS.has(e.k));
      o = {...T(), lost: [...T().lost, {cid: key.slice(2), nm: str(c && c.name) || 'Somebody', by: hit ? str(kindOf(hit.a)) : '', at: str(placeOf(n) || placeOf(g)), ...(num(c && c.level) ? {lv: num(c.level)} : {}), ...(n.clock ? {t: n.clock.t} : {})}].slice(-LOST_MAX)};
      if (o.first && !o.end && o.first[key.slice(2)] !== undefined && !firstUp(n, o)) o = {...o, end: {nm: o.first[key.slice(2)] || 'Somebody', maps: o.maps}};
    }
  }
  if (g.enc && g.enc.phase === 'combat' && !(n.enc && (n.enc.phase === 'combat' || n.enc.defeat)) && op.k !== 'g/leave' && !g.enc.defeat && standing(n)) o = {...T(), won: T().won + 1};
  if (n.flight && n.flight.st === 'gone' && !n.flight.quiet && !(g.flight && g.flight.st === 'gone')) o = {...T(), ran: T().ran + 1};
  if (op.k === 'g/leave' && g.map && standing(g)) o = {...T(), maps: T().maps + 1};
  if (op.k === 'g/deus' && op.d && op.d.cid) o = {...T(), back: T().back + 1, lost: T().lost.filter(x => x.cid !== op.d.cid), ...((T().first || {})[op.d.cid] !== undefined ? {end: undefined} : {})};
  if (op.k === 'g/dsave' && !standing(g) && standing(n)) { const c = cardOf(n, op.d.key); o = {...T(), saved: {n: ((T().saved || {}).n || 0) + 1, cid: op.d.key.slice(2), nm: str(c && c.name) || 'Somebody'}}; }
  if (op.k === 'g/recruit') o = {...T(), neu: T().neu + 1};
  if (n.map && !(n.tally && n.tally.from) && placeOf(n) && standing(n)) o = {...T(), from: str(placeOf(n))};
  if (n.clock && !(n.tally && n.tally.t0 !== undefined)) o = {...T(), t0: n.clock.t};
  if (!o) return n;
  const r = {...n, tally: o}; if (!o.end || (g.tally && g.tally.end) || !heirs(n).length) return r;   // with nobody left it is Game over, which says enough
  const w = `was the last of those who set out. ${heirs(n).length > 1 ? 'The others go' : `${heirs(n)[0].name} goes`} on without them`, said = tell(r, `${o.end.nm} ${w}.`, {k: 'talk', a: 'c:' + Object.keys(o.first).find(k => o.first[k] === o.end.nm), w});
  return {...said, events: said.events.map(e => e.id ? e : {id: `${op.a}:${op.s}.last`, ...e})};
}
/** How long it took, in words: the game's own time. */
export function lasted(g) {
  const t = g.tally || {}, s = g.clock && t.t0 !== undefined ? g.clock.t - t.t0 : 0; if (!(s >= 60)) return s > 0 ? 'less than a minute' : '';
  const w = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`, d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? w(d, 'day') + (h ? ` ${w(h, 'hour')}` : '') : h ? w(h, 'hour') + (m ? ` ${w(m, 'minute')}` : '') : w(m, 'minute');
}
/** The numbers of the score sheet: [[label, value]]; what never happened is left out. */
export function totals(g) {
  const t = {...emptyTally(), ...(g.tally || {})}, who = Object.values(t.who), sum = k => who.reduce((a, w) => a + w[k], 0), top = Math.max(1, ...Object.values(g.cards || {}).filter(c => !c.away).map(c => c.card.level || 1));
  const told = ((g.story || {}).list || []).filter(s => s.end).length;
  return [['Maps finished', t.maps], ['Fights won', t.won], t.ran && ['Fights fled', t.ran], ['Enemies beaten', t.foes], ['Damage dealt', sum('dmg')], sum('crit') && ['Critical hits', sum('crit')], sum('miss') && ['Swings at thin air', sum('miss')],
    ['Highest level', top], ['Heroes lost', t.lost.length], t.back && ['Back from the dead', t.back], t.saved && ['Saved by a 20 with everyone down', t.saved.n], t.neu && ['Newcomers', t.neu], t.neu && t.end && ['Maps the first heroes saw', t.end.maps], told && ['Stories finished', told], lasted(g) && ['Time in the world', lasted(g)]].filter(Boolean);
}
export const tallied = g => { const t = g.tally; return !!t && (t.maps + t.won + t.foes + t.lost.length > 0); };
