/* PD-365: weapons in hand at the table. Two hands; in a fight, on your own turn, one draw or stow is free and the next uses the action (encounter.handCost, enforced by the g/hand op).
   The sheet and the table share the rule: the table registers a guard with the character ops (registerGuard) so ticking Equipped on the sheet during that character's fight goes through g/hand too.
   Works on what the host says is in hand (pd.handsOf), never on the sheet's own code. */
import { handCost } from './encounter.js';
import { host } from './host.js';
import { loadOf } from './npc.js';

/** Items this character dropped in the current fight (out of hand until it is over). */
export const droppedOf = (g, key) => g && g.enc && g.enc.phase === 'combat' ? (g.enc.dropped || {})[key] || [] : [];
const WORD = { none: 'free', free: 'free', action: 'uses your action' };
export const costWord = c => WORD[c.use] || 'free';
const inFight = (g, key) => !!(g && g.enc && g.enc.phase === 'combat' && g.enc.order.includes(key));

/** Carried-but-equipped things (more equipped than two hands hold) become plain carried when the person acts on their hands in a fight, so nothing slips into a free hand without a draw. */
function settle(pd, cid) {
  for (const x of (pd.handsOf(cid) || [])) if (x.state === 'carried' && pd.charOps && pd.charOps.editItem) pd.charOps.editItem(cid, x.id, { equipped: false });
}

/** The Weapons control's rows for a character in a fight: [{id, name, state, options: [{act, label, ok, why, use}]}]. */
export function handsPlan(g, key, pd) {
  if (!pd || !pd.handsOf || key[0] !== 'c') return [];
  const cid = key.slice(2);
  return (pd.handsOf(cid) || []).map(x => {
    const shield = x.kind === 'shield', opt = (act, label, extra = {}) => { const c = handCost(g, key, act, shield); return { act, label: `${label} (${c.ok ? costWord(c) : 'not now'})`, ok: c.ok && extra.ok !== false, why: c.ok ? extra.why || '' : c.why, use: c.use }; };
    const options = [];
    if (x.state === 'held') options.push(opt('stow', shield ? 'Take off' : 'Put away'), ...(shield ? [] : [opt('drop', 'Drop')]));
    else if (x.state === 'dropped') options.push(opt('draw', 'Pick up', roomFor(pd, cid, x, true)));
    else options.push(opt('draw', 'Draw', roomFor(pd, cid, x, false)));
    return { id: x.id, name: x.name, state: x.state, kind: x.kind, options };
  });
}
const roomFor = (pd, cid, x, undrop) => { const w = (pd.handsOf(cid, undrop ? { undrop: x.id } : { equip: x.id }) || []).find(y => y.id === x.id); return w && w.state === 'held' ? {} : { ok: false, why: 'Your hands are full: put something away first.' }; };

const CARRYING = 'You are carrying somebody: put them down first.';
/** MD-53: hands that carry somebody hold nothing else. */
const busyHands = (g, key, pd, it) => { const n = loadOf(g, key); return n > 0 && n + handsUsed(pd, key) + (it.need || 1) > 2; };
/** How many hands are full of weapons and shields. */
export const handsUsed = (pd, key) => ((pd && pd.handsOf && pd.handsOf(key.slice(2))) || []).filter(x => x.state === 'held').reduce((n, x) => n + (x.need || 1), 0);
/** How many more somebody could carry: now, and with the weapons put away (a shield is strapped on). */
export const handsFor = (g, key, pd) => { const l = loadOf(g, key), hs = ((pd && pd.handsOf && pd.handsOf(key.slice(2))) || []).filter(x => x.state === 'held' && x.kind === 'shield').length; return { now: Math.max(0, 2 - handsUsed(pd, key) - l), most: Math.max(0, 2 - hs - l) }; };
/** Do one change of hands for `key` (a person's tap or a bot's step). Returns {ok, why, use}. Draw and stow go through the sheet's own Equipped switch (and so through the guard); drop and pick-up are table-only. */
let known = false;   // the table has already accepted and paid for the change: the sheet only follows
export const follow = (pd, cid, id, equipped) => { known = true; try { return pd.charOps.editItem(cid, id, { equipped }); } finally { known = false; } };
let hush = false;   // a bot tells the table in its own words
export function doHand(t, key, act, id, pd = host(), quiet = false) { hush = quiet; try { return doHandNow(t, key, act, id, pd); } finally { hush = false; } }
function doHandNow(t, key, act, id, pd) {
  const g = t.view().game, cid = key.slice(2), it = ((pd && pd.handsOf && pd.handsOf(cid)) || []).find(x => x.id === id);
  if (!it) return { ok: false, why: 'That is not on the sheet.' };
  const shield = it.kind === 'shield', c = handCost(g, key, act, shield);
  if (!c.ok) return c;
  if (act === 'drop') { if (it.state !== 'held') return { ok: false, why: 'It is not in your hand.' }; if (inFight(g, key)) settle(pd, cid); if (!t.submit('g/hand', { key, act, item: id, shield, ...(hush ? {} : { name: it.name }) })) return { ok: false, why: 'The table refused it.' }; follow(pd, cid, id, false);   // unticked on the sheet too, or it jumps back into the hand when the fight ends (run 9)
    return { ok: true, use: 'none' }; }
  if (act === 'stow') { if (it.state !== 'held') return { ok: false, why: 'It is not in your hand.' }; const r = pd.charOps.editItem(cid, id, { equipped: false }); return r.ok ? { ok: true, use: c.use } : { ok: false, why: (r.errors || []).join(' ') }; }
  // draw
  if (inFight(g, key)) settle(pd, cid);
  const room = roomFor(pd, cid, it, it.state === 'dropped'); if (room.ok === false) return room;
  if (busyHands(g, key, pd, it)) return { ok: false, why: CARRYING };
  if (it.state === 'dropped') { if (!t.submit('g/hand', { key, act, item: id, shield, ...(hush ? {} : { name: it.name }) })) return { ok: false, why: 'The table refused it.' }; follow(pd, cid, id, true); return { ok: true, use: c.use }; }
  const r = pd.charOps.editItem(cid, id, { equipped: true });
  return r.ok ? { ok: true, use: c.use } : { ok: false, why: (r.errors || []).join(' ') };
}

/** Register the table's rule with the character ops, once per table: a weapon drawn or put away on the sheet during that character's own fight spends the free change or the action, or is refused with a plain reason. */
export function registerGuard(t, pd = host()) {
  const ops = pd && pd.charOps; if (!ops || !ops.setHandGuard || ops.handGuard && ops.handGuard.table === t) return;
  ops.setHandGuard({
    table: t,
    rules: () => { try { return (t.active && t.view().game.rules) || ''; } catch { return ''; } },   // whose monsters the host looks up
    as: () => { try { return (t.active && (t.view().game.saga || {}).as) || null; } catch { return null; } },   // MD-285: and which of them go by another name (kinds.js)
    dropped: id => { try { return t.active ? droppedOf(t.view().game, 'c:' + id) : []; } catch { return []; } },
    check(c, it, patch) {
      if (known) return { ok: true };
      let g; try { g = t.active && t.view().game; } catch { g = null; }
      const key = 'c:' + c.id; if (!g || !inFight(g, key) || !['melee', 'ranged', 'twohand', 'shield'].includes(it.type)) return { ok: true };
      const hv = pd.handsOf(c.id) || [], me = hv.find(x => x.id === it.id); if (!me) return { ok: true };
      const draw = !!patch.equipped;
      if (!draw && me.state !== 'held') return { ok: true };   // putting away what is not in hand costs nothing
      const cost = handCost(g, key, draw ? 'draw' : 'stow', me.kind === 'shield'); if (!cost.ok) return { ok: false, why: cost.why };
      if (draw && me.state === 'stowed') { settle(pd, c.id); const w = (pd.handsOf(c.id, { equip: it.id }) || []).find(x => x.id === it.id); if (!w || w.state !== 'held') return { ok: false, why: 'Your hands are full: put something away first.' }; if (busyHands(g, key, pd, me)) return { ok: false, why: CARRYING }; }
      const quiet = hush;
      return { ok: true, commit: () => { t.submit('g/hand', { key, act: draw ? 'draw' : 'stow', item: it.id, shield: me.kind === 'shield', ...(quiet ? {} : { name: it.name }) }); } };
    },
  });
}
