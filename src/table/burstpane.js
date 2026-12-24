/* PD-371: the DM's card when a monster with a death effect dies: what it does, the area on the map, the saves (the usual area card), then the damage. Nothing is rolled or applied without a tap. Rules: src/table/burst.js. */
import { deathOf, sentence, areaFor, newDeaths, takes } from './burst.js';
import { changeHp } from './hppane.js';
import { rollDice } from './botrun.js';
import { nameOf } from './now.js';
import { targets } from '../map/template.js';
import { plainName } from './npc.js';

const seen = {}, stood = {}; let open = [], told = [], tid = '', back0 = '';   // open: [{name, label, tpl}] on the DM's device only
/** The saves card of a death effect: its damage is rolled on the card above it, not in the tracker. */
export const isBurst = x => open.some(b => b.label === x.spell);
const areaOf = (g, b) => b.placed ? (g.tpl || []).find(x => x.spell === b.label) : null;

/** Captives in the area. They have no HP on the board until they are freed, so the DM is told and decides (run 11 friction 020). */
export const captivesIn = (g, a) => { const at = Object.fromEntries((g.loot || []).filter(l => l.kind === 'npc').map(l => [plainName(l.label), { x: l.x, y: l.y, sz: 1 }])); return targets(a, at); };

export function tickBurst(t, g, isDM, pd) {
  const id = String((t.meta && t.meta.roomId) || ''); if (id !== tid) { tid = id; open = []; told = []; for (const o of [seen, stood]) for (const k of Object.keys(o)) delete o[k]; }
  if (!isDM || !pd || !pd.bag) return;
  const rows = (pd.bag.init || {}).rows || [], rs = g.restored ? String(g.restored.at) : '';
  if (rs !== back0) { back0 = rs; open = []; told = []; for (const k of Object.keys(seen)) delete seen[k]; }   // the table went back to an earlier state: only the deaths kept with it still count (run 12 friction 027)
  open = open.filter(o => !rows.some(r => r.name === o.name && r.hp && r.hp.cur > 0));   // up again
  for (const r of rows) if (g.pos['m:' + r.name]) stood[r.name] = { ...g.pos['m:' + r.name] };   // the last foe's token leaves the map in the same op as its death, before this poll: remember where it stood
  const kept = (g.enc && g.enc.burst) || [], card = (name, pos) => { const label = `${deathOf(name).name} (${name})`.slice(0, 40); return { name, pos, label, placed: (g.tpl || []).some(x => x.spell === label) }; };
  told = told.filter(n => kept.some(b => b.name === n));   // dealt with here, the table has yet to hear it
  const back = kept.filter(b => !told.includes(b.name) && !open.some(o => o.name === b.name)); if (back.length) { open = [...open, ...back.map(b => card(b.name, b))]; setTimeout(() => t.emit('state'), 0); }   // kept with the fight: a reload does not lose it
  const fresh = newDeaths(rows, seen).filter(n => stood[n] && !open.some(o => o.name === n) && !told.includes(n));
  if (fresh.length) { open = [...open, ...fresh.map(name => card(name, stood[name]))].slice(-6); setTimeout(() => t.emit('state'), 0); }
}

function apply(t, g, b, e, a, pd) {
  const n = rollDice(e.dmg), parts = [], name = `${b.name}'s ${e.name}`;
  for (const k of a.hits) {
    let dmg = takes(e, n, a.saves[k] === true), why = '';
    if (dmg && pd.damageFor && k[0] !== 'n') { const r = pd.damageFor(k[0] === 'm' ? { monster: k.slice(2).replace(/\s+\d+$/, '') } : { cid: k.slice(2) }, dmg, e.type, {}); if (r) { dmg = r.applied; why = r.why ? ` (${r.why})` : ''; } }
    t.submit('g/elog', { text: '', ev: { k: e.save && a.saves[k] === true ? 'save' : 'burn', t: k, n: dmg, d: (a.rolls || {})[k], ...(e.save && a.saves[k] === true && dmg ? { w: 'half' } : {}), x: `${name}: ${n} ${e.type}${why}` } });   // PD-459: told before it falls
    if (dmg) changeHp(t, t.view().game, k, 'damage', dmg, pd, true);
    parts.push(`${nameOf(g, k)} ${dmg}${why}`);
  }
  t.submit('g/roll', { roll: { label: `${b.name}: ${e.name}`.slice(0, 60), notation: e.dmg, total: n, faces: [], detail: `${n} ${e.type} damage` } });
  if (g.enc) t.submit('g/elog', { text: `${b.name}'s ${e.name}: ${n} ${e.type}. ${parts.join(', ')}.`.slice(0, 240), ev: false });
}

/** The DM's cards, one for each death still to be dealt with. */
export function renderBurst({ table: t, g, isDM, pd, $ }) {
  if (!isDM || !g.map) return null;
  const cards = open.map(b => {
    const e = deathOf(b.name), a = areaOf(g, b), done = () => { open = open.filter(x => x !== b); if (((t.view().game.enc || {}).burst || []).some(x => x.name === b.name)) { told.push(b.name); t.submit('g/burst', { name: b.name }); } const x = areaOf(t.view().game, b); if (x) t.submit('g/tplclose', { id: x.id }); t.emit('state'); };
    const left = a && e.save ? a.hits.filter(k => a.saves[k] === undefined).length : 0;
    return $('div', { class: 'card', 'data-pending': '', 'data-burst': b.name }, $('h2', {}, `${b.name} dies: ${e.name}`), $('p', {}, sentence(e)),
      a ? $('p', { class: 'muted' }, !a.hits.length ? captivesIn(g, a).length ? 'Nobody else is close enough.' : 'Nobody is close enough.' : left ? `Roll the saves below first: ${left} to go.` : 'All saves are in.') : null,
      a && captivesIn(g, a).length ? $('p', { class: 'warn' }, `Also in the area: ${captivesIn(g, a).join(', ')} (captive). Captives are not hurt until they are rescued.`) : null,
      $('div', { class: 'row' },
        !a ? $('button', { class: 'primary', onclick: () => { b.placed = true; t.submit('g/tpl', { ...areaFor(b.pos, e), spell: b.label, save: e.save, dc: e.dc, burst: b.name }); } }, 'Show who is hit')
          : e.dmg && a.hits.length ? $('button', Object.assign({ class: 'primary', onclick: () => { apply(t, t.view().game, b, e, a, pd); done(); } }, left ? { disabled: '' } : {}), `Roll ${e.dmg} and apply`) : null,
        $('button', { class: 'small', onclick: done }, a ? 'Close' : 'Skip')));
  });
  return cards.length ? cards : null;
}
