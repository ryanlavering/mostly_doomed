/* MD-52: Wild Shape at the table (SRD 5.1). The design:
   - The form is kept on the druid's own sheet (`form`), beside the druid's numbers, which are never touched. So everything that already changes a sheet's HP (bot hits, a player's Take and Heal,
     the sheet's own buttons) goes to the beast first, what is left over carries on to the druid, and Undo, Rewind and the DM's handover have nothing of their own to keep in step.
   - The table only mirrors it: g.boons[key].form = {name, hp, max, ac, speed, atk}, public, written by the device that holds the sheet (g/power, `sync`).
   - In a fight only: an action to take, a bonus action to leave. It ends by itself when the form's HP are gone, when the druid is down, and when the fight is over (so a rest, a new map and the next fight find the druid).
   - While it lasts: the beast's AC, speed and attacks; its Str, Dex and Con (sheetmath modOf); no spells, weapons or potions (hostapi). Which beasts: src/rulesets/5e/shape.js. */
import { out, nameOf, powerWhy, formOn, cleanForm } from './powers.js';
import { activeKey } from './encounter.js';
import { isMine } from './owners.js';

/** What of a sheet's form the table is told. */
export const shownForm = f => f ? cleanForm({ ...f, atk: (f.atk || []).map(a => `${a.name} +${a.toHit}, ${a.damage}`) }) : null;
/** Take a form (`form` = its name; without one the best for a fight) or leave it. Returns why not, or ''. */
export function doShape(t, g, key, p, { pd, form }) {
  const why = powerWhy(g, key, p) || (activeKey(g) !== key ? 'On your turn.' : ''); if (why) return why; const cid = key.slice(2);
  if (p.kind === 'unshape') { if (!pd.unshape(cid)) return 'That cannot be done now.'; t.submit('g/power', { key, kind: 'unshape', name: p.name }); return ''; }
  const list = pd.formsOf(cid), f = list.find(x => x.name === form) || (form === undefined || form === key ? list[0] : null); if (!f) return `${nameOf(g, key)} knows no such beast.`;
  if (!(pd.usePower(cid, p.id, 1) || {}).ok || !pd.shape(cid, f.name)) return 'That cannot be used now.';
  t.submit('g/power', { key, kind: 'shape', name: p.name, form: shownForm(f) });
  return '';
}
/** Every tick, on every device: a form that is over is taken off the sheet here, and the table is told what the sheet says. */
export function tickShape(t, g, me, isDM, pd) {
  if (g.halt || !pd || !pd.formOf) return;
  const fight = !!g.enc && g.enc.phase === 'combat';
  for (const c of Object.values(g.cards || {})) {
    if (c.away) continue; const cid = c.card.cid, key = 'c:' + cid, held = (c.seat ? isDM : isMine(g, me, c)) && ((pd.bag && pd.bag.characters) || []).some(x => x.id === cid);
    let f = pd.formOf(cid);
    if (f && (!fight || !g.pos[key] || out(g, key))) { pd.unshape(cid); f = null; }
    const was = formOn(g, key), now = held ? shownForm(f) : isDM && !fight ? null : was;
    if (JSON.stringify(now) !== JSON.stringify(was)) t.submit('g/power', { key, kind: 'shape', sync: true, form: now });
  }
}
