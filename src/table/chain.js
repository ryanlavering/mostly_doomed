/* MD-35: what follows from what just happened, as lines (docs/design/dm-checklist.md). Pure: no screen, no dice. Worked out from the table's state and nothing else, so it is right after a reload too.
   chainOf(g, x) -> [{id, from, kind, key, who, does, needs: 'nothing'|'roll'|'ruling', state: 'due'|'waiting'|'would'|'done', result, why}]
   x is what only the DM's device knows: hp {key: left}, conc {key: spell}, bursts [{name}] (deaths seen, area not laid), xp {total, unknown}, takes(key, n, type) after resistance, local(key) (is the sheet here). Never sent to players. */
import { deathOf, takes, sentence, SAVES } from './burst.js';
import { resText } from './result.js';
import { isMonsterKey } from './encounter.js';
import { share, sharers } from './xp.js';
import { nameOf } from './now.js';
import { coverWords } from './castrun.js';

export const WHY = {
  res: 'What the dice gave, held for you. Apply takes the damage from the target\'s hit points, or gives the healing (SRD: Damage and Healing).',
  down: 'At 0 hit points a monster dies; a character falls unconscious and makes death saves (SRD: Dropping to 0 Hit Points).',
  fight: 'With no foe left the fight is over, and those who fought share the experience.',
  save: 'Each creature in an area makes its own saving throw: a d20 plus its modifier, against the DC (SRD: Saving Throws).',
  hit: 'A failed save takes the damage; a success takes half or none, as the effect says. Resistance halves it, immunity takes it all away (SRD: Damage Resistance and Vulnerability).',
  conc: 'Damage while concentrating asks for a Constitution save: DC 10, or half the damage if that is higher. On a failure the spell ends (SRD: Concentration).',
  xp: 'The experience of the foes beaten is split evenly between the characters (SRD: Experience Points).',
};
const entry = (g, k) => Object.values(g.cards || {}).find(c => !c.away && 'c:' + c.card.cid === k);
/** A character somebody plays by hand: its own save is theirs. */
export const byPerson = (g, k) => { const c = k[0] === 'c' && entry(g, k); return !!c && !c.bot; };
export const isOpen = l => l.state === 'due' || l.state === 'waiting';
const concDc = n => Math.max(10, Math.floor(n / 2));

export function chainOf(g, x = {}) {
  const out = [], name = k => nameOf(g, k), hp = x.hp || {}, conc = x.conc || {}, local = x.local || (() => true);
  const line = o => { const l = { needs: 'nothing', from: '', result: '', key: '', who: '', ...o }; out.push(l); return l; };
  /* what `n` damage to `k` would bring */
  const would = (k, n, from) => {
    if (!(n > 0)) return;
    const left = hp[k];
    if (left > 0 && n >= left) {
      const down = line({ id: from + ':down', from, kind: 'down', key: k, who: name(k), does: isMonsterKey(k) ? 'may drop to 0 HP' : 'may fall to 0 HP', state: 'would', why: WHY.down });
      const e = isMonsterKey(k) && deathOf(k.slice(2));
      if (e) line({ id: down.id + ':burst', from: down.id, kind: 'burst', key: k, does: `${e.name}: everyone within ${e.r} ft`, state: 'would', why: `${sentence(e)} (SRD stat block)` });
      const fight = g.enc && g.enc.phase === 'combat';
      if (fight && isMonsterKey(k) && !Object.keys(g.enc.lost || {}).length && !Object.keys(g.pos).some(m => m !== k && isMonsterKey(m) && !(g.enc.down || {})[m])) line({ id: down.id + ':over', from: down.id, kind: 'fight', does: 'No foe left: the fight ends, XP for the living', state: 'would', why: WHY.fight });
    } else if (conc[k]) line({ id: from + ':conc', from, kind: 'conc', key: k, who: name(k), does: `Constitution save, DC ${concDc(n)}, or ${conc[k]} ends`, state: 'would', why: WHY.conc });
  };
  for (const r of g.res || []) if (r.st !== 'sent') {
    const l = line({ id: 'res:' + r.id, kind: 'res', key: r.target, does: resText(r, name).replace(/\.$/, ''), state: 'due', why: WHY.res });
    if (r.kind === 'attack' && r.hit) would(r.target, r.n, l.id);
  }
  for (const c of g.conc || []) {
    const done = c.ok !== undefined;
    line({ id: 'conc:' + c.id, kind: 'conc', key: c.key, who: name(c.key), does: `Constitution save, DC ${c.dc}, or ${conc[c.key] || 'concentration'} ends`, needs: 'roll', state: done ? 'done' : byPerson(g, c.key) ? 'waiting' : 'due', result: done ? `${c.total === undefined ? '' : `rolled ${c.total}: `}${c.ok ? 'kept' : 'lost'}` : '', why: WHY.conc, local: local(c.key) });
  }
  const seen = new Set((g.tpl || []).map(a => a.burst).filter(Boolean)), laid = new Set(((g.enc && g.enc.burst) || []).filter(b => b.laid).map(b => b.name));
  for (const b of [...((g.enc && g.enc.burst) || []), ...(x.bursts || [])]) {
    const e = deathOf(b.name); if (!e || seen.has(b.name) || laid.has(b.name)) continue; seen.add(b.name);
    const l = line({ id: 'burst:' + b.name, kind: 'burst', who: b.name, does: `${e.name}: everyone within ${e.r} ft`, state: 'due', why: `${sentence(e)} (SRD stat block)` });
    line({ id: l.id + ':saves', from: l.id, kind: 'save', does: `each one there: ${SAVES[e.save]} save, DC ${e.dc}`, state: 'would', why: WHY.save });
  }
  for (const a of g.tpl || []) {
    if (!a.auto && !a.save) continue;
    const e = a.burst && deathOf(a.burst), area = 'area:' + a.id;
    line({ id: area, kind: 'area', who: e ? a.burst : a.by ? name(a.by) : '', does: e ? `${e.name}: everyone within ${e.r} ft` : a.spell || 'Spell area', state: 'done', result: a.hits.length ? '' : 'nobody there', why: e ? `${sentence(e)} (SRD stat block)` : WHY.save });
    for (const k of a.hits) {
      const st = (a.saves || {})[k], known = !a.save || st !== undefined, saved = !!a.save && st === true, save = `save:${a.id}|${k}`, done = (a.done || []).includes(k), rolled = (a.rolls || {})[k];
      if (a.save) line({ id: save, from: area, kind: 'save', key: k, who: name(k), does: `${SAVES[a.save] || a.save} save, DC ${a.dc}${coverWords(g, a, k)}`, needs: 'roll', state: st !== undefined ? 'done' : byPerson(g, k) ? 'waiting' : 'due', result: st === undefined ? '' : `${rolled === undefined ? '' : `rolled ${rolled}: `}${st ? 'safe' : 'fails'}`, why: WHY.save, local: local(k) });
      if (!a.auto) continue;   // a hand-made area: its damage is applied on its own card
      const id = `hit:${a.id}|${k}`, from = a.save ? save : area;
      if (!known) { line({ id, from, kind: 'hit', key: k, who: name(k), does: `if it fails: ${a.dmg ? `${a.dmg} ${a.type} damage` : a.cond || 'the effect'}`, state: 'would', why: WHY.hit }); would(k, a.n === undefined ? 0 : takes(a, a.n, false, g, undefined, k), id); continue; }
      const raw = a.dmg && a.n !== undefined ? takes(a, a.n, saved, g, (a.degs || {})[k], k) : undefined, n = raw && x.takes ? x.takes(k, raw, a.type) : raw;
      line({ id, from, kind: 'hit', key: k, who: name(k), does: a.dmg ? n === 0 ? 'takes no damage' : `takes ${n === undefined ? a.dmg : n} ${a.type} damage` : saved ? 'is not affected' : `is ${a.cond || 'affected'}`, state: done ? 'done' : a.dmg && a.n === undefined ? 'would' : 'due', zero: a.dmg ? n === 0 : saved, why: WHY.hit });
      if (!done) would(k, n, id);
    }
  }
  const w = g.award, e = g.enc;
  if (w && x.xp && !(e && (e.phase !== 'free' || e.defeat)) && !out.some(l => l.kind === 'burst' || l.kind === 'area')) {
    const { total, unknown } = x.xp;
    line({ id: 'xp:' + w.id, kind: 'xp', does: `XP for the fight: ${total}, ${share(total, sharers(g, w).length, g)} each${unknown.length ? ` (none known for ${unknown.slice(0, 3).join(', ')})` : ''}`, needs: unknown.length ? 'ruling' : 'nothing', state: 'due', why: WHY.xp });
  }
  return out;
}
