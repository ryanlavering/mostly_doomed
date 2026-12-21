// Run 7 friction 005: a Half-Orc dropped to 0 HP stays at 1 HP instead, once per long rest (SRD Relentless Endurance), whatever dealt the damage.
import { test, expect } from './helpers/app.mjs';
import { poolsOf } from '../src/resources.js';

test('the pool belongs to Half-Orcs of any class', () => {
  const ids = c => poolsOf(c).map(p => p.id);
  expect(ids({ species: 'Half-Orc', class: 'Wizard', level: 1 })).toContain('relentless');
  expect(ids({ species: 'Orc', class: 'Wizard', level: 1 })).not.toContain('relentless');
  expect(ids({ species: 'Human', class: 'Fighter', level: 1 })).not.toContain('relentless');
});

test('0 becomes 1 once, a long rest brings it back, and an outright kill is not stopped', async ({ app }) => {
  await app.open({ seed: 5 });
  const r = await app.run(pd => {
    const o = pd.charOps, id = o.create('Rook'); o.edit(id, { species: 'Half-Orc', class: 'Wizard', level: 1, hp: { max: 8, cur: 8 } });
    const cur = () => o.find(id).hp.cur, out = {};
    out.first = o.hp(id, 'damage', 8).relentless; out.at1 = cur();
    out.second = o.hp(id, 'damage', 3).relentless; out.at0 = cur();
    o.rest(id, 'long'); out.rested = cur(); out.again = o.hp(id, 'damage', 10).relentless; out.at1b = cur();
    o.rest(id, 'short'); out.shortRest = o.hp(id, 'damage', 5).relentless;
    o.rest(id, 'long'); out.outright = o.hp(id, 'damage', 16).relentless; out.dead0 = cur();
    return out;
  });
  expect(r).toEqual({ first: true, at1: 1, second: false, at0: 0, rested: 8, again: true, at1b: 1, shortRest: false, outright: false, dead0: 0 });
});
