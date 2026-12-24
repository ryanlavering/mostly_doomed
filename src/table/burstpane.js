/* PD-371: a monster with a death effect dies: the DM's device lays the area by itself and it resolves like a spell's (castrun.js, PD-465): bots, monsters and allies roll at once, a person is asked for their own save, then each takes its share.
   It used to be a card of its own above the saves card; with one question at a time (PD-463) that one was never in view, and nobody could roll (owner, 2026-12-23: a Steam Mephit). Rules: src/table/burst.js. */
import { deathOf, areaFor, newDeaths } from './burst.js';
import { castTemplate } from './castrun.js';
import { stripNote } from './nowpane.js';
import { targets } from '../map/template.js';
import { plainName } from './npc.js';
import { manual } from './decide.js';

const seen = {}, stood = {}; let open = [], told = [], tid = '', back0 = '';   // open: [{name, pos, at, laid}] on the DM's device only

/** Captives in the area. They have no HP on the board until they are freed, so the area does nothing to them and the DM is told (run 11 friction 020). */
export const captivesIn = (g, a) => { const at = Object.fromEntries((g.loot || []).filter(l => l.kind === 'npc').map(l => [plainName(l.label), { x: l.x, y: l.y, sz: 1 }])); return targets(a, at); };

export function tickBurst(t, g, isDM, pd) {
  const id = String((t.meta && t.meta.roomId) || ''); if (id !== tid) { tid = id; open = []; told = []; for (const o of [seen, stood]) for (const k of Object.keys(o)) delete o[k]; }
  if (!isDM || !pd || !pd.bag) return;
  const rows = (pd.bag.init || {}).rows || [], rs = g.restored ? String(g.restored.at) : '';
  if (rs !== back0) { back0 = rs; open = []; told = []; for (const k of Object.keys(seen)) delete seen[k]; }   // the table went back to an earlier state: only the deaths kept with it still count (run 12 friction 027)
  open = open.filter(o => !rows.some(r => r.name === o.name && r.hp && r.hp.cur > 0));   // up again
  for (const r of rows) if (g.pos['m:' + r.name]) stood[r.name] = { ...g.pos['m:' + r.name] };   // the last foe's token leaves the map in the same op as its death, before this poll: remember where it stood
  const kept = (g.enc && g.enc.burst) || [], card = (name, pos) => ({ name, pos, at: Date.now() });
  told = told.filter(n => kept.some(b => b.name === n));   // dealt with here, the table has yet to hear it
  const back = kept.filter(b => !told.includes(b.name) && !open.some(o => o.name === b.name)); if (back.length) { open = [...open, ...back.map(b => card(b.name, b))]; setTimeout(() => t.emit('state'), 0); }   // kept with the fight: a reload does not lose it
  const fresh = newDeaths(rows, seen).filter(n => stood[n] && !open.some(o => o.name === n) && !told.includes(n));
  if (fresh.length) { open = [...open, ...fresh.map(name => card(name, stood[name]))].slice(-6); setTimeout(() => t.emit('state'), 0); }
  for (const b of open.slice()) resolve(t, g, b, kept.find(x => x.name === b.name));
}
/** MD-35: deaths seen whose area is not laid yet, and laying one by hand. */
export const openBursts = t => String((t.meta && t.meta.roomId) || '') === tid ? open.filter(o => !o.laid && !o.seen).map(o => ({ name: o.name })) : [];
export function layBurst(t, name) {
  const g = t.view().game, kept = ((g.enc && g.enc.burst) || []).find(x => x.name === name);
  let b = open.find(o => o.name === name); if (!b) { if (!kept) return false; b = { name, pos: kept, at: Date.now() }; open.push(b); }
  if (b.laid) return false;
  b.go = true; resolve(t, g, b, kept); return !!b.laid;
}
const WAIT = 1500, LOST = 8000;   // a death is in the tracker a moment before it is in the fight; an area sent and never seen again
/** One death effect, a step at a time: lay it once, let it resolve, then the table hears that it is dealt with. `kept`: the death as the fight keeps it; its `laid` outlives a reload, so nobody is hurt twice. */
function resolve(t, g, b, kept) {
  if (!g.map) return;
  if ((g.tpl || []).some(x => x.burst === b.name)) { b.seen = true; return; }
  if (b.seen || (kept && kept.laid) || (b.laid && Date.now() - b.laid > LOST)) {
    open = open.filter(x => x !== b); if (kept) { told.push(b.name); t.submit('g/burst', { name: b.name }); } return;
  }
  if (b.laid || (!b.go && !kept && g.enc && Date.now() - b.at < WAIT)) return;
  if (!b.go && manual(t)) return;   // MD-35: a line of the DM's list
  const e = deathOf(b.name); b.laid = Date.now();
  t.submit('g/elog', { text: `${b.name} bursts as it dies.`, ev: { k: 'talk', w: `${b.name} bursts as it dies` } });
  castTemplate(t, { ...areaFor(b.pos, e), spell: `${e.name} (${b.name})`.slice(0, 40), save: e.save, dc: e.dc, burst: b.name, ...(e.dmg ? { dmg: e.dmg, type: e.type, half: !!e.half } : {}), ...(e.mark ? { cond: e.mark, again: true } : {}) });
  const x = (t.view().game.tpl || []).find(y => y.burst === b.name), held = x ? captivesIn(g, x) : [];
  if (held.length) stripNote(t, `Also in the area: ${held.join(', ')} (captive). Captives are not hurt until they are rescued.`);
}
