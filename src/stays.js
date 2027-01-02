/* MD-258 (docs/design/lent-characters.md): a hero lent to another table is played there as a copy. What comes home is the difference, added to the hero as they are now.
   Pure: no page, no storage. Lines: {id, kind: 'level' | 'xp' | 'coins' | 'found' | 'used' | 'learned', text, …}; the owner ticks them. */
import { levelOf, SHEETS, rulesOf, deathOf } from './characters.js';
import { COINS, cleanPurse, purseCopper, purseEmpty, addCoins, spend, coinsFor, formatCopper } from './economy.js';

const copy = x => JSON.parse(JSON.stringify(x)), n0 = v => Number.isInteger(v) ? v : 0;
const byId = l => new Map((l || []).map(i => [i.id, i]));
const baseOf = v => typeof v === 'number' ? v : v && typeof v === 'object' ? n0(v.base) : 0;
const charges = i => Number.isInteger(i.uses) && !i.recharge;   // used up for good, not until the next rest
const spellName = s => typeof s === 'string' ? s : (s && s.name) || '', traitName = x => String(x);
/** What `list` has by name and `had` has not. */
const added = (list, had, name) => { const h = new Set((had || []).map(x => name(x).toLowerCase())); return (list || []).filter(x => name(x) && !h.has(name(x).toLowerCase())); };
/** Names of things as words: "2 potions" stay two of a name: "potion of healing ×2". */
function named(l) { const c = new Map(); for (const [name, n] of l) c.set(name, (c.get(name) || 0) + n); return [...c].map(([name, n]) => n > 1 ? `${name} ×${n}` : name).join(', '); }
const some = x => x && Object.keys(x).length > 0;

/** Was it a dream? Who is dead there when the stay ends brings nothing home (owner, 2027-01-01). */
export const dreamt = (now, dead = false) => dead || deathOf(now).dead;

/** The lines for what happened to the copy between `start` and `now`. `had`: {xp, ids} already brought home, given only for a copy from an older save of the table: that much is taken off, and losses are left out. */
export function differenceOf(start, now, had = null) {
  const out = [], a = start || {}, b = now || {}, la = levelOf(a), lb = levelOf(b), gone = !!had, ids = new Set((had && had.ids) || []);
  const xp = n0(b.xp) - n0(a.xp) - (had ? n0(had.xp) : 0), spells = added(b.spells, a.spells, spellName), traits = added(b.traits, a.traits, traitName);
  if (xp > 0) out.push({ id: 'xp', kind: 'xp', n: xp, text: `${xp.toLocaleString('en-US')} XP` });
  if (lb > la && !gone) {
    const stats = {}; for (const k of Object.keys(b.stats || {})) { const d = baseOf(b.stats[k]) - baseOf((a.stats || {})[k]); if (d > 0) stats[k] = d; }
    const skills = {}; for (const [k, v] of Object.entries((b.proficient || {}).skills || {})) if (v > n0(((a.proficient || {}).skills || {})[k])) skills[k] = v;
    const hp = n0((b.hp || {}).max) - n0((a.hp || {}).max), subclass = b.subclass && b.subclass !== a.subclass ? b.subclass : '', saves = added((b.proficient || {}).saves, (a.proficient || {}).saves, String);
    const words = [hp > 0 ? `+${hp} HP` : '', ...Object.entries(stats).map(([k, d]) => `${k.toUpperCase()} +${d}`), subclass, ...Object.keys(skills), ...spells.map(spellName)].filter(Boolean);
    out.push({ id: 'level', kind: 'level', from: la, to: lb, hp: Math.max(0, hp), ...(some(stats) ? { stats } : {}), ...(some(skills) ? { skills } : {}), ...(saves.length ? { saves: copy(saves) } : {}), ...(subclass ? { subclass } : {}), ...(spells.length ? { spells: copy(spells) } : {}), ...(traits.length ? { traits: copy(traits) } : {}), text: `Level ${la} → ${lb}${words.length ? ': ' + words.join(', ') : ''}` });
  } else if ((spells.length || traits.length) && !gone) out.push({ id: 'learned', kind: 'learned', spells: copy(spells), traits: copy(traits), text: `Learned: ${[...spells.map(spellName), ...traits.map(traitName)].join(', ')}` });
  const pa = cleanPurse(a.purse), pb = cleanPurse(b.purse), cp = purseCopper(pb) - purseCopper(pa);
  if (cp && !gone) { const by = Object.fromEntries(COINS.map(c => [c, pb[c] - pa[c]]).filter(([, n]) => n)); out.push({ id: 'coins', kind: 'coins', cp, ...(cp > 0 && Object.values(by).every(n => n > 0) ? { by } : {}), text: cp > 0 ? `${formatCopper(cp)} earned` : `${formatCopper(-cp)} spent` }); }
  const ia = byId(a.items), ib = byId(b.items), found = [], used = [];
  for (const i of b.items || []) {
    const was = ia.get(i.id); if (!was) { if (!ids.has(i.id)) found.push({ item: { ...copy(i), equipped: false } }); continue; }
    if (!charges(i) || !charges(was) || gone) continue; const d = i.uses - was.uses;
    if (d > 0) found.push({ item: { ...copy(i), uses: d, equipped: false }, more: i.id }); else if (d < 0) used.push({ id: i.id, name: i.name, n: -d });
  }
  if (!gone) for (const i of a.items || []) if (!ib.has(i.id)) used.push({ id: i.id, name: i.name, ...(charges(i) && i.uses > 0 ? { n: i.uses } : {}) });
  for (const f of found) delete f.item.attuned;
  const count = i => charges(i) ? Math.max(1, i.uses) : 1;
  if (found.length) out.push({ id: 'found', kind: 'found', items: found, text: `Found: ${named(found.map(f => [f.item.name, count(f.item)]))}` });
  if (used.length) out.push({ id: 'used', kind: 'used', items: used, text: `Used up or gone: ${named(used.map(u => [u.name, u.n || 1]))}` });
  return out;
}

/** The hero at home with the ticked lines added: {sheet, notes: what turned out differently}. The input is not changed. HP now, slots, conditions, notes and looks stay as they are at home. */
export function applyTo(home, lines, ticked = lines.map(l => l.id)) {
  const c = copy(home), notes = [], on = new Set(ticked), take = k => on.has(k) && lines.find(l => l.id === k), learn = l => {
    const s = added(l.spells, c.spells, spellName), t = added(l.traits, c.traits, traitName); if (s.length) c.spells = [...(c.spells || []), ...copy(s)]; if (t.length) c.traits = [...(c.traits || []), ...t]; };
  const xp = take('xp'); if (xp) c.xp = n0(c.xp) + xp.n;
  const lv = take('level');
  if (lv) {
    if (levelOf(c) !== lv.from) notes.push(levelOf(c) >= lv.to ? `Level ${lv.to}: already chosen at home.` : 'The level is chosen at home.');
    else {
      c.level = lv.to; if (c.hp && lv.hp) c.hp = { ...c.hp, max: c.hp.max + lv.hp, cur: (c.hp.cur ?? c.hp.max) > 0 ? (c.hp.cur ?? c.hp.max) + lv.hp : c.hp.cur };
      for (const [k, d] of Object.entries(lv.stats || {})) { const v = (c.stats || {})[k], to = Math.max(baseOf(v), Math.min(20, baseOf(v) + d)); c.stats = { ...c.stats, [k]: v && typeof v === 'object' ? { ...v, base: to } : to }; }
      const p = c.proficient || {}; if (lv.skills || lv.saves) { const skills = { ...(p.skills || {}) }; for (const [k, v] of Object.entries(lv.skills || {})) skills[k] = Math.max(n0(skills[k]), v); c.proficient = { ...p, skills, saves: [...new Set([...(p.saves || []), ...(lv.saves || [])])] }; }
      if (lv.subclass && !c.subclass) c.subclass = lv.subclass; learn(lv);
      const need = ((SHEETS[rulesOf(c)] || {}).xp || [])[lv.to - 1]; if (Number.isInteger(need) && n0(c.xp) < need && (xp || !lines.some(l => l.id === 'xp'))) c.xp = need;   // a table that gives levels without XP
    }
  }
  const book = take('learned'); if (book) learn(book);
  const coins = take('coins');
  if (coins && coins.cp > 0) { for (const [k, n] of Object.entries(coins.by || coinsFor(coins.cp))) if (n) { const r = addCoins(c.purse, k, n); if (r.ok) c.purse = r.purse; } }
  else if (coins) { const have = purseCopper(cleanPurse(c.purse)), cost = Math.min(have, -coins.cp); if (cost < -coins.cp) notes.push(have ? 'There were fewer coins at home than were spent.' : 'There were no coins left at home.'); if (cost) { const r = spend(c.purse, cost); if (r.ok) c.purse = r.purse; } if (purseEmpty(c.purse)) delete c.purse; }
  const gone = take('used'), found = take('found');
  for (const u of (gone && gone.items) || []) {
    const i = (c.items || []).find(x => x.id === u.id), have = i && charges(i) ? i.uses : 0;
    if (!i) { notes.push(`${u.name}: already gone.`); continue; }
    if (u.n && charges(i) && have > u.n) i.uses = have - u.n; else { c.items = c.items.filter(x => x !== i); if (u.n && charges(i) && have < u.n) notes.push(`${u.name}: only ${have} left at home.`); }
  }
  for (const { item, more } of (found && found.items) || []) {
    const same = more && (c.items || []).find(x => x.id === more); if (same && charges(same)) { same.uses = Math.min(999, same.uses + item.uses); continue; }
    const taken = new Set((c.items || []).map(x => x.id)); let id = item.id; for (let n = 2; taken.has(id); n++) id = `${item.id.slice(0, 36)}-${n}`; c.items = [...(c.items || []), { ...copy(item), id }];
  }
  return { sheet: c, notes };
}
