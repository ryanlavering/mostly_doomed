/* MD-175: opening a chest. A character next to it asks (g/take marks it `opening`); the DM's device answers every time with g/chest, a mimic or not, so the wait tells nothing. */
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { host } from './host.js';
import { nextName, namesInUse, rowOf } from '../map/newmon.js';
import { chestOf, chestKeep, chestSpot, standUp } from '../map/mappane.js';
import { MIMIC } from '../map/chests.js';

const nameOf = (g, k) => (((Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === k) || {}).card) || {}).name || '';
const EDGE = 20;   // it waited for this: it acts before nearly everybody

export function reduceChests(g, { k, d, a, s }, ctx, h) {
  switch (k) { case 'g/chest': break; default: return undefined; }
  const l = (g.loot || []).find(q => q.id === d.id && q.chest); if (a !== h.dm || !l || !(l.opening || (d.seen === true && l.known))) return g;
  const key = l.opening && l.opening !== 'dm' ? l.opening : '', who = nameOf(g, key), rest = {...g, exams: (g.exams || []).filter(x => x.item !== l.id), loot: g.loot.filter(q => q !== l)}, by = who ? {a: key} : {};
  if (d.mimic === true) return tell(rest, null, {k: 'talk', ...by, w: d.seen === true ? 'The chest has teeth: it is a mimic!' : who ? 'opens a chest, and it bites: a mimic!' : 'The chest bites: a mimic!'});
  const label = typeof d.label === 'string' ? d.label.trim().slice(0, 60) : '';
  if (!label) return tell(rest, null, {k: 'loot', ...by, w: who ? 'opens a chest: it is empty' : 'The chest is empty'});
  return tell({...rest, found: [...g.found, {id: l.id, kind: 'loot', label, by: who}].slice(-20), ...(who ? {fx: [...g.fx, {id: a + ':' + s, key, kind: 'item', n: 1, label}].slice(-30)} : {})}, null, {k: 'loot', ...by, w: who ? `opens a chest: ${label}` : `The DM opens a chest: ${label}`});
}

/** Every tick on the DM's device: answer the chests being opened or seen through, and lay out what a dead mimic held. True when something was done. */
export function tickChests(t, g, pd) {
  let did = false;
  for (const l of g.loot || []) {
    if (!l.chest || !(l.opening || (l.known && !l.fact))) continue;
    const c = chestOf(t, l.id) || {holds: ''}, seen = !l.opening;
    if (c.mimic && spring(t, g, pd, l, seen)) return true;
    if (!seen) did = !!t.submit('g/chest', {id: l.id, label: c.holds}) || did;
    else { did = !!t.submit('g/know', {id: l.id, text: 'It is a chest and nothing else.'}) || did; const x = (t.view().game.exams || []).find(q => q.item === l.id && q.st === 'pass'); if (x) t.submit('g/exdone', {id: x.id}); }
  }
  for (const [, c] of Object.entries(chestOf(t) || {})) {
    if (!c.key || !c.holds || !g.map) continue; const b = (g.bodies || []).find(q => q.key === c.key), dead = b || (g.enc && g.enc.down && g.enc.down[c.key] && !g.pos[c.key]);
    if (!dead || (g.loot || []).some(q => q.id === c.tid) || (g.found || []).some(q => q.id === c.tid)) continue;
    did = !!t.submit('g/loot', {id: c.tid, x: b ? b.x : c.x, y: b ? b.y : c.y, kind: 'loot', label: c.holds}) || did;
  }
  return did;
}
/** It shows what it is: the chest is gone and a mimic stands there. False when it cannot (no such monster, no room): then it is a chest like any other. */
function spring(t, g, pd, l, seen) {
  const mon = houseRule(g, 'mimic') === 'on' && ((pd && pd.monsterPool && pd.monsterPool()) || []).find(m => m.name === MIMIC), at = mon && chestSpot(t, g, l); if (!at) return false;
  if (!t.submit('g/chest', {id: l.id, mimic: true, ...(seen ? {seen: true} : {})})) return false;
  const I = pd.bag.init || (pd.bag.init = {round: 1, turn: 0, rows: []}), name = nextName(MIMIC, namesInUse(g, I.rows)), fresh = !g.enc || g.enc.phase !== 'combat';
  I.rows = [...(I.rows || []), {...rowOf(mon, name, houseRule(g, 'mhp') === 'roll'), total: fresh && !seen ? EDGE + (mon.initMod || 0) : 0}]; try { pd.save(); } catch {}
  chestKeep(t, l.id, {key: 'm:' + name, x: at.x, y: at.y}); standUp(t, g, 'm:' + name, at); return true;
}
