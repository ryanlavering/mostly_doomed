/* The sheets that go along when the DM role changes hands (P29-3): the characters the DM's device plays (bots and held seats) live in that device's bag, so the next DM's device needs them, or a bot fights with nothing in its hands and damage to it waits for nobody.
   A character's id is made from its name, so two people can each have a "rook": a sheet that was not lent is never written over. */
import { normalizeCharacter } from '../characters.js';
import { sheetOf, sheetPatch } from './snapshot.js';

const KEY = t => 'pd.table.lent.' + ((t.meta && t.meta.roomId) || 'x') + '.' + ((t.view() || {}).me || '');   // by member too: two tabs of one browser share the storage
/** {here: ids of sheets that visit this device, out: ids this device lent, dm: this device has been the DM since they came} */
export function lentOf(t) { try { const j = JSON.parse(localStorage.getItem(KEY(t))) || {}; return { here: Array.isArray(j.here) ? j.here : [], out: Array.isArray(j.out) ? j.out : [], dm: !!j.dm }; } catch { return { here: [], out: [], dm: false }; } }
const keep = (t, l) => { try { localStorage.setItem(KEY(t), JSON.stringify(l)); } catch {} };
const seats = g => Object.values(g.cards || {}).filter(c => c.seat && !c.away && c.card && c.card.cid);

/** The sheets of everybody this device plays for the table; noted as lent. */
export function packSheets(t, g, pd) {
  const ids = new Set(seats(g).map(c => c.card.cid)), list = ((pd && pd.bag && pd.bag.characters) || []).filter(c => ids.has(c.id)), l = lentOf(t);
  keep(t, { ...l, out: [...new Set([...l.out, ...list.map(c => c.id).filter(id => !l.here.includes(id))])] }); return JSON.parse(JSON.stringify(list));
}
/** The new DM's device takes them in. One that is new here visits; one of our own that comes back gets what play changed; anything else with that id is somebody else and stays as it is. HP is what the table shows now: the offer may have waited. */
export function takeSheets(t, g, sheets, pd) {
  const seated = new Map(seats(g).map(c => [c.card.cid, c.card])), l = lentOf(t), bag = pd && pd.bag; if (!bag || !Array.isArray(bag.characters)) return [];
  const took = [];
  for (const raw of (Array.isArray(sheets) ? sheets : []).slice(0, 20)) {
    const r = normalizeCharacter(raw), c = r && r.character, card = c && seated.get(c.id); if (!card) continue;
    if (c.hp && card.hp && Number.isFinite(card.hp.cur)) c.hp = { ...c.hp, cur: Math.max(0, Math.min(c.hp.max, card.hp.cur)) };
    const k = bag.characters.findIndex(x => x.id === c.id);
    if (k < 0) { bag.characters.push(c); if (!l.here.includes(c.id)) l.here.push(c.id); }
    else if (l.here.includes(c.id) || l.out.includes(c.id)) bag.characters[k] = { ...bag.characters[k], ...sheetPatch(bag.characters[k], sheetOf(c)) };
    else continue;
    took.push(c.id);
  }
  keep(t, { ...l, dm: false }); try { pd.save(); } catch {} return took;
}
/** Called from the poll: the visitors leave this device once the role has gone on. */
export function sendHome(t, isDM, pd) {
  const l = lentOf(t); if (!l.here.length) return false;
  if (isDM) { if (!l.dm) keep(t, { ...l, dm: true }); return false; }
  if (!l.dm) return false;   // accepted, and the role is still on its way
  const bag = pd && pd.bag; if (!bag || !Array.isArray(bag.characters)) return false;
  bag.characters = bag.characters.filter(c => !l.here.includes(c.id)); keep(t, { here: [], out: l.out, dm: false }); try { pd.save(); } catch {} return true;
}
