// MD-27: monsters of your own, made on the phone. The numbers and checks (pure), then making, changing, reload and a fight in the browser.
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { test as pure } from '@playwright/test';
import * as M from '../src/monsters.js';
import { monsterInfo } from '../src/hooks.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const srd = JSON.parse(fs.readFileSync(new URL('../packs/srd-5.1.pack.json', import.meta.url)));
const goblin = () => srd.monsters.find(m => m.name === 'Goblin');

pure('@quick typical numbers only grow with the challenge rating, and XP is the SRD\'s', () => {
  const q = M.CRS.map(M.quick);
  for (let i = 1; i < q.length; i++) for (const k of ['ac', 'hp', 'toHit', 'dc']) expect(q[i][k], `${k} at CR ${M.CRS[i]}`).toBeGreaterThanOrEqual(q[i - 1][k]);
  for (let i = 1; i < q.length; i++) expect(M.average(q[i].damage), M.CRS[i]).toBeGreaterThanOrEqual(M.average(q[i - 1].damage));
  for (const m of srd.monsters) if (m.cr && m.cr !== '0' && m.xp) expect(M.CR_XP[m.cr], m.name).toBe(m.xp);
  expect(M.average('4d8+4')).toBe(22); expect(M.average('2d6')).toBe(7); expect(M.average('d6')).toBeNull();
});

pure('@quick a blank form filled in is a monster the game reads; what is wrong is said by field', () => {
  const bad = M.recordOf({ ...M.blankForm(), name: 'Goblin', ac: 'x', hp: '4d', attacks: [{ ...M.newAttack(), damage: 'lots', mode: 'ranged', range: '30', long: '10', save: true, dc: '40' }] }, { taken: ['goblin'] });
  expect(Object.keys(bad.errors).sort()).toEqual(['ac', 'atk.0.damage', 'atk.0.dc', 'atk.0.long', 'hp', 'name']); expect(bad.monster).toBeUndefined();
  expect(M.recordOf({ ...M.blankForm(), name: 'Imp 2' }).errors.name).toContain('number');
  const f = { ...M.blankForm(), name: 'Bog Lurker', hp: '4d8+4', cr: '2', speed: { walk: '20', swim: '40' }, resist: ['poison'], traits: 'Waits in reeds.\nHates fire.', random: false, attacks: [{ ...M.newAttack('2'), save: true, ability: 'str', dc: '12', sdamage: '2d6', stype: 'cold', half: true }] };
  const { monster: m, errors } = M.recordOf(f);
  expect(errors).toEqual({}); expect(m).toMatchObject({ name: 'Bog Lurker', hp: 22, hpDice: '4d8+4', xp: 450, cr: '2', speed: '20 ft., swim 40 ft.', resist: ['poison'], traits: 'Waits in reeds.\nHates fire.', random: false, initMod: 1, passive: 10 });
  expect(m.attacks[0].save).toEqual({ ability: 'str', dc: 12, damage: '2d6', type: 'cold', half: true });
  expect(monsterInfo(m).attacks[0]).toMatchObject({ reach: 5, save: { dc: 12 } });
  expect(M.recordOf(M.formOf(m), { base: m }).monster).toEqual(m);
});

pure('@quick a copy of a built-in monster keeps what the form does not show', () => {
  for (const name of ['Goblin', 'Wolf', 'Werewolf', 'Hobgoblin', 'Kobold', 'Ogre', 'Giant Spider']) {
    const g = srd.monsters.find(m => m.name === name), r = M.recordOf({ ...M.formOf(g, monsterInfo(g).attacks), name: name + ' copy' }, { base: g });
    expect(r.errors, name).toEqual({}); const { name: _, initMod: i, passive: p, xp, ...rest } = r.monster;
    for (const k of ['ac', 'hp', 'speed', 'tactics', 'resist', 'immune', 'hpDice']) expect(rest[k], `${name} ${k}`).toEqual(g[k]);
    expect(rest.attacks.map(a => [a.toHit, a.damage, a.plus, a.save, a.rider, a.kind]), name).toEqual(g.attacks.map(a => [a.toHit, a.damage, a.plus, a.save, a.rider, a.kind]));
  }
});

pure('@quick kept as a pack of one\'s own; a file or a hand-over never writes over one', () => {
  const s = store(), m = M.recordOf({ ...M.blankForm(), name: 'Bog Lurker' }).monster;
  expect(M.storeOwn(s, [m], 'credit').ok).toBe(true); expect(M.loadOwn(s)).toEqual([m]); expect(M.ownCredit(s)).toBe('credit');
  expect(M.mergeOwn(s, [m]).added).toEqual([]);
  expect(M.mergeOwn(s, [{ ...m, ac: 18 }]).added).toEqual(['Bog Lurker copy']);
  expect(M.mergeOwn(s, [{ ...m, ac: 19 }], { rename: false }).added).toEqual([]);
  expect(M.loadOwn(s)[0].ac).toBe(m.ac);
  M.storeOwn(s, []); expect(M.loadOwn(s)).toEqual([]);
});
