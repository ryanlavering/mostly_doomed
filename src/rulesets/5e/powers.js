// MD-28: what a class can do at the table with its own uses (SRD 5.1). Pure. The table knows only the kinds:
//   die: an ally gets a die for a roll that fails; touch: healing out of a pool; heal: healing for oneself; rage; again: one more action.
import { poolsOf } from '../../resources.js';
import { levelOf } from '../../sheetmath.js';

const DIE = l => l >= 15 ? 12 : l >= 10 ? 10 : l >= 5 ? 8 : 6;
const POWERS = {
  inspiration: ch => ({ kind: 'die', name: 'Bardic Inspiration', time: 'bonus', range: 60, die: DIE(levelOf(ch)), hint: `An ally within 60 ft gets a d${DIE(levelOf(ch))} for an attack or save that would fail` }),
  layonhands: () => ({ kind: 'touch', name: 'Lay on Hands', time: 'action', range: 5, hint: 'Heals you or someone next to you' }),
  secondwind: ch => ({ kind: 'heal', name: 'Second Wind', time: 'bonus', dice: `1d10+${levelOf(ch)}`, hint: `You regain 1d10+${levelOf(ch)} HP` }),
  rage: ch => ({ kind: 'rage', name: 'Rage', time: 'bonus', on: !!(ch.active && ch.active.rage), hint: 'Half damage from weapons, more damage with Strength, until the fight is over' }),
  actionsurge: () => ({ kind: 'again', name: 'Action Surge', time: 'free', hint: 'One more action this turn' }),
};
/** [{id, kind, name, time: 'action'|'bonus'|'free', left, max, unit, hint, range?, die?, dice?, on?}] */
export const powersOf = ch => poolsOf(ch).filter(p => Object.hasOwn(POWERS, p.id)).map(p => ({ id: p.id, left: p.left, max: p.max, unit: p.unit, ...POWERS[p.id](ch) }));
