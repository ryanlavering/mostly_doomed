// MD-28: what a class can do at the table with its own uses (SRD 5.1). Pure. The table knows only the kinds:
//   quick: things that take the action, for the bonus action (acts: dash, disengage, dodge, hide); die: an ally gets a die for a roll that fails; touch: healing out of a pool; heal: healing for oneself; rage; again: one more action.
import { poolsOf } from '../../resources.js';
import { levelOf, profOf, modOf } from '../../sheetmath.js';

const DIE = l => l >= 15 ? 12 : l >= 10 ? 10 : l >= 5 ? 8 : 6;
const POWERS = {
  inspiration: ch => ({ kind: 'die', name: 'Bardic Inspiration', time: 'bonus', range: 60, die: DIE(levelOf(ch)), hint: `An ally within 60 ft gets a d${DIE(levelOf(ch))} for an attack or save that would fail` }),
  layonhands: () => ({ kind: 'touch', name: 'Lay on Hands', time: 'action', range: 5, hint: 'Heals you or someone next to you' }),
  secondwind: ch => ({ kind: 'heal', name: 'Second Wind', time: 'bonus', dice: `1d10+${levelOf(ch)}`, hint: `You regain 1d10+${levelOf(ch)} HP` }),
  rage: ch => ({ kind: 'rage', name: 'Rage', time: 'bonus', on: !!(ch.active && ch.active.rage), hint: 'Half damage from weapons, more damage with Strength. It ends when a turn of yours passes without an attack or a wound' }),
  actionsurge: () => ({ kind: 'again', name: 'Action Surge', time: 'free', hint: 'One more action this turn' }),
};
/* what takes the bonus action instead of the action; `pool` = what it costs one of */
const cls = ch => String((ch && ch.class) || '').trim().toLowerCase();
const QUICK = [{ id: 'cunning', of: 'rogue', name: 'Cunning Action', acts: ['dash', 'disengage', 'hide'] }, { id: 'ki', of: 'monk', pool: 'ki', name: 'Step of the Wind', acts: ['dash', 'disengage'] }, { id: 'ki', of: 'monk', pool: 'ki', name: 'Patient Defense', acts: ['dodge'] }];
const quickOf = (ch, pools) => QUICK.filter(q => q.of === cls(ch) && levelOf(ch) >= 2).map(({ of: _o, pool, ...q }) => { const p = pool && pools.find(x => x.id === pool); return { ...q, kind: 'quick', time: 'bonus', ...(p ? { left: p.left, max: p.max, unit: 'ki' } : {}), hint: p ? `${q.name}: 1 ki of ${p.left}` : q.name }; });
/* MD-50: a second way to spend a pool: Flurry of Blows (ki), Channel Divinity. Destroy Undead: the challenge rating that a failed save destroys, by level */
const destroyAt = l => l >= 17 ? 4 : l >= 14 ? 3 : l >= 11 ? 2 : l >= 8 ? 1 : l >= 5 ? .5 : 0;
const moreOf = (ch, pools) => {
  const l = levelOf(ch), ki = pools.find(p => p.id === 'ki'), cd = pools.find(p => p.id === 'channel'), from = (p, o) => ({ id: p.id, left: p.left, max: p.max, unit: p.unit, ...o }), d = destroyAt(l);
  const ws = pools.find(p => p.id === 'wildshape');   // MD-52
  return [...(cls(ch) === 'druid' && ch.form ? [{ id: 'unshape', kind: 'unshape', name: 'Leave beast form', time: 'bonus', hint: `You are yourself again (now: ${ch.form.name})` }] : cls(ch) === 'druid' && ws ? [from(ws, { kind: 'shape', name: 'Wild Shape', time: 'action', hint: 'Become a beast: its HP, AC, speed and attacks, and no spells. It lasts until the fight is over or it falls' })] : []),
    ...(cls(ch) === 'monk' && l >= 2 && ki ? [from(ki, { kind: 'flurry', name: 'Flurry of Blows', time: 'bonus', unit: 'ki', hint: 'After your attack: two strikes with the fist for 1 ki' })] : []),
    ...(cls(ch) === 'cleric' && l >= 2 && cd ? [from(cd, { kind: 'turn', name: 'Turn Undead', time: 'action', range: 30, foe: 'undead', save: 'wis', dc: 8 + profOf(ch) + modOf(ch, 'wis'), ...(d ? { destroy: d } : {}), hint: `Undead within 30 ft that fail a Wisdom save flee until they are hurt${d ? `; the weak ones (CR ${d === .5 ? '1/2' : d} or less) are destroyed` : ''}` })] : []),
    ...(cls(ch) === 'cleric' && l >= 2 && cd && /life/i.test(String(ch.subclass || '')) ? [from(cd, { kind: 'share', name: 'Preserve Life', time: 'action', range: 30, pool: 5 * l, hint: `${5 * l} HP shared among the worst hurt within 30 ft, up to half their HP` })] : []),
    ...(cls(ch) === 'paladin' && l >= 3 && cd && devoted(ch) ? [from(cd, { kind: 'sacred', name: 'Sacred Weapon', time: 'action', hint: `+${Math.max(1, modOf(ch, 'cha'))} to your weapon attack rolls for a minute` }),
      from(cd, { kind: 'turn', name: 'Turn the Unholy', time: 'action', range: 30, foe: ['fiend', 'undead'], save: 'wis', dc: 8 + profOf(ch) + modOf(ch, 'cha'), hint: 'Fiends and undead within 30 ft that fail a Wisdom save flee until they are hurt' })] : [])];
};
/* MD-52: the SRD has one oath, so a paladin who has not named one yet follows it (quick characters name none) */
const devoted = ch => !String(ch.subclass || '').trim() || /devotion/i.test(String(ch.subclass));
/** [{id, kind, name, time: 'action'|'bonus'|'free', left, max, unit, hint, range?, die?, dice?, on?, acts?}] */
export const powersOf = ch => { const pools = poolsOf(ch); return [...pools.filter(p => Object.hasOwn(POWERS, p.id)).map(p => ({ id: p.id, left: p.left, max: p.max, unit: p.unit, ...POWERS[p.id](ch) })), ...quickOf(ch, pools), ...moreOf(ch, pools)]; };
