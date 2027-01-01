/* MD-242: the guests of a tavern who are neutral until somebody provokes them (map/patrons.js has who they are and what they put up with; that part of the record is the DM's device's alone).
   g/provoke {id, key}: a character starts it: marked, and the DM's device answers. g/patron {act: 'warn' | 'brawl', ids, id, key, t}: the DM's device: the crew tells somebody to keep away, or gets up; then they are no people of the place any more but monsters on the board, and initiative follows as always. */
import { tell } from './events.js';
import { houseRule } from './allow.js';
import { isOut } from './encounter.js';
import { clear, distOf } from './range.js';
import { waits } from './decide.js';
import { nextName, namesInUse, rowOf } from '../map/newmon.js';
import { patronsOf, patronsKeep, hideInScene, chestSpot, standUp } from '../map/mappane.js';
import { TEMPERS, warnWords, brawlWords } from '../map/patrons.js';
import { BEASTS, beastWarns, theBeast } from '../map/beasts.js';

const first = f => f.beast ? theBeast(f).replace('t', 'T') : f.name.split(/,| the /)[0], apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), calm = g => !!g.map && (!g.enc || g.enc.phase === 'free');
/** Can `key` start a fight with this one now? */
export const mayProvoke = (g, f, key) => !!f && !!f.kind && !f.hit && !g.halt && !!g.enc && calm(g) && !!key && key[0] === 'c' && !!g.pos[key] && !isOut(g, key) && !(g.dying && g.dying[key]);

export function reduceBrawl(g, { k, d, a }, ctx, h) {
  const had = g.feats || [];
  switch (k) {
    case 'g/provoke': {
      const f = had.find(x => x.id === d.id), key = typeof d.key === 'string' ? d.key : ''; if (!(a === h.dm || h.owns(g, a, key)) || !mayProvoke(g, f, key)) return g;
      return { ...g, feats: had.map(x => x === f ? { ...f, hit: key } : x) };
    }
    case 'g/patron': {
      const f = had.find(x => x.id === d.id && x.kind), ids = Array.isArray(d.ids) ? d.ids : [], key = typeof d.key === 'string' && g.pos[d.key] ? d.key : '', t = typeof d.t === 'string' ? d.t.trim().slice(0, 120) : ''; if (a !== h.dm || !f || !ids.includes(f.id) || !t) return g;
      const mine = x => !!x.kind && ids.includes(x.id), say = { say: { x: f.x, y: f.y, by: first(f), t: f.beast ? BEASTS[f.beast].call : t } }, by = key ? { a: key } : {};
      if (d.act === 'warn') return tell({ ...g, feats: had.map(x => mine(x) ? { ...x, wary: true } : x) }, null, { k: 'talk', ...by, ...say, w: f.beast ? key ? `comes close to ${theBeast(f)}. ${t}` : t : key ? `comes close to ${f.name}, who says: “${t}”` : `${f.name}: “${t}”` });
      if (d.act !== 'brawl') return g;
      return tell({ ...g, feats: had.filter(x => !mine(x)) }, null, { k: 'talk', ...by, ...say, w: f.beast ? !key ? `${first(f)} ${t}` : d.hit === true ? `starts a fight with ${theBeast(f)}` : `has angered ${theBeast(f)}: ${t}` : key ? `${d.hit === true ? 'starts a fight with' : 'has angered'} ${f.name}: “${t}”` : `${f.name} wants a fight: “${t}”` });
    }
    default: return undefined;
  }
}

const near = { at: '', in: new Set() };   // who stood close at the last look, so that only coming close counts
/** Every tick on the DM's device: who was provoked gets up; who is crowded says so. True when something was done. */
export function tickPatrons(t, g, pd, rng = Math.random) {
  const here = (g.feats || []).filter(f => f.kind); if (!here.length || g.halt || !calm(g) || waits(t)) return false;
  const all = patronsOf(t), of = f => (all.find(x => x.id === f.id) || {}).foe, hit = here.find(f => f.hit && of(f)), mad = here.find(f => (of(f) || {}).mad);
  if (hit) return brawl(t, pd, hit, hit.hit, rng, true); if (mad) return brawl(t, pd, mad, of(mad).mad, rng);
  const at = ((t.meta && t.meta.roomId) || 'x') + '|' + (g.map.label || ''); if (near.at !== at) { near.at = at; near.in = new Set(); }
  const now = new Set(); let did = false;
  for (const f of here) { const foe = of(f), T = foe && !foe.pal && TEMPERS[foe.temper]; if (!T || !T.near || !g.enc) continue;
    for (const [key, p] of Object.entries(g.pos)) { if (key[0] !== 'c' || isOut(g, key) || apart(p, f) > T.near || !clear(g.map, p, { x: f.x, y: f.y, sz: 1 }, distOf(g))) continue;
      const tag = `${foe.crew}>${key}`, was = near.in.has(tag) || now.has(tag); now.add(tag); if (was || did) continue;
      if (!f.wary) did = !!t.submit('g/patron', { act: 'warn', id: f.id, ids: crewIds(all, foe.crew), key, t: f.beast ? beastWarns(f.beast, rng) : warnWords(foe.temper, rng) });
      else if (rng() < T.brawl) { brawl(t, pd, f, key, rng); did = true; } } }
  if (did) patronsKeep(t, f => (t.view().game.feats || []).some(x => x.id === f.id && x.wary) ? { ...f, wary: true } : f);
  near.in = now; return did;
}
const crewIds = (all, crew) => all.filter(f => f.foe.crew === crew).map(f => f.id);
/** The whole crew of `f` gets up: those the party has seen stand on the board, the others wait where they are, like any monster not seen yet. */
function brawl(t, pd, f, key, rng, hit = false) {
  const all = patronsOf(t), me = all.find(x => x.id === f.id), crew = me && all.filter(x => x.foe.crew === me.foe.crew), pool = (pd && pd.monsterPool && pd.monsterPool()) || []; if (!crew) return false;
  const seen = new Set((t.view().game.feats || []).map(x => x.id)); if (!t.submit('g/patron', { act: 'brawl', id: f.id, ids: crew.map(x => x.id), key, t: f.beast ? 'it charges' : brawlWords(rng), ...(hit ? { hit: true } : {}) })) return false;
  patronsKeep(t, x => crew.some(c => c.id === x.id) ? null : x); const I = pd.bag.init || (pd.bag.init = { round: 1, turn: 0, rows: [] });
  for (const c of crew) { const mon = pool.find(m => m.name === c.kind); if (!mon) continue;
    const g = t.view().game, name = nextName(mon.name, namesInUse(g, I.rows)), at = seen.has(c.id) && chestSpot(t, g, c); I.rows = [...(I.rows || []), rowOf(mon, name, houseRule(g, 'mhp') === 'roll')];
    if (at) standUp(t, g, 'm:' + name, at); else hideInScene(t, { monsters: [{ key: 'm:' + name, x: c.x, y: c.y, sz: 1 }] }); }
  try { pd.save(); } catch {} return true;
}
