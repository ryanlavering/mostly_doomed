// PD-307: the hooks the 5.1 table and map call (docs in src/hooks.js).
import { test, expect } from './helpers/app.mjs';
import { walkSpeed, speedsOf, monsterInfo, attacksOf } from '../src/hooks.js';
import { PACK_SRD51 } from '../src/pack-srd51.js';

test('@quick speeds and monster info are plain feet', () => {
  expect(walkSpeed('30 ft., swim 40 ft.')).toBe(30); expect(walkSpeed('fly 60 ft.')).toBe(0); expect(walkSpeed('')).toBe(0);
  expect(speedsOf('30 ft., swim 40 ft.')).toEqual({ walk: 30, swim: 40 }); expect(speedsOf('walk 20 ft., fly 60 ft.')).toEqual({ walk: 20, fly: 60 });
  const g = monsterInfo(PACK_SRD51.monsters.find(m => m.name === 'Goblin'));
  expect(g).toMatchObject({ size: 'Small', speed: 30, ac: 15, mods: { dex: 2, str: -1 } }); expect(g.attacks.map(a => [a.name, a.ranged, a.reach])).toEqual([['Scimitar', false, 5], ['Shortbow', true, 5]]);
  expect(monsterInfo(null)).toBeNull();
});

test('@quick attacksOf gives each weapon attack with its reach: a glaive 10, a longsword 5, a bow ranged', () => {
  const ref = { weapon: n => PACK_SRD51.weapons.find(w => w.name.toLowerCase() === String(n).toLowerCase()) || null, armor: () => null, spell: () => null };
  const ch = { id: 'c', name: 'C', class: 'Fighter', level: 3, stats: { str: { base: 16 }, dex: { base: 14 } }, proficient: { skills: {}, saves: [] }, traits: [], active: {},
    items: [{ id: 'i1', name: 'Glaive', type: 'twohand', equipped: true }, { id: 'i2', name: 'Longbow', type: 'ranged', equipped: true }] };
  const a = attacksOf(ch, ref), by = n => a.find(x => x.label.startsWith(n));
  expect(by('Glaive').reach).toBe(10); expect(by('Glaive').ranged).toBe(false); expect(by('Longbow').ranged).toBe(true); expect(by('Longbow').reach).toBe(5);
  expect(by('Glaive').damageKey).toBe('dmg:i1'); expect(typeof by('Glaive').bonus).toBe('number');
});

test('H1/H2/H5: rollAttack goes through the sheet and the log; rollSave works for a character and a monster; pd:turn fires; tracker rows carry size and speed', async ({ app, page }) => {
  await app.open({ seed: 7 });
  const cid = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Hooky'); o.edit(id, { class: 'Fighter', level: 3, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true }); return id; });
  const atks = await app.run((pd, cid) => pd.attacksOf(cid), cid); expect(atks.some(a => a.label.startsWith('Longsword'))).toBe(true);
  const key = atks.find(a => a.label.startsWith('Longsword')).key;
  const n0 = await app.run(pd => pd.bag.log.length);
  const r = await app.run((pd, a) => pd.rollAttack(a.cid, a.key), { cid, key });
  expect(r.ok).toBe(true); expect(Number.isFinite(r.total)).toBe(true); expect(r.detail).toMatch(/d20/); expect(await app.run(pd => pd.bag.log.length)).toBe(n0 + 1);
  expect((await app.run(pd => pd.rollAttack('nope', 'atk:x'))).ok).toBe(false);
  const s = await app.run((pd, id) => pd.rollSave(id, 'str', { dc: 1 }), cid); expect(s).toMatchObject({ ok: true, ability: 'str', dc: 1, pass: true });
  const m = await app.run(pd => pd.rollSave('Goblin', 'dex', { dc: 30 })); expect(m).toMatchObject({ ok: true, name: 'Goblin', mod: 2, pass: false }); expect(m.die).toBeGreaterThanOrEqual(1);
  const adv = await app.run(pd => pd.rollSave('Goblin', 'dex', { adv: true })); expect(adv.detail).toMatch(/adv/);
  expect((await app.run(pd => pd.rollSave('Nobody', 'dex'))).ok).toBe(false);
  await app.run(pd => { window.__turns = []; window.addEventListener('pd:turn', e => window.__turns.push(e.detail)); });
  await page.evaluate(() => { window.__initAdd = true; });
  const rows = await app.run(pd => { pd.bag.init = { rows: [{ name: 'Goblin', total: 12 }, { name: 'Hooky', total: 9, kind: 'pc', cid: pd.charOps.list()[0].id }], turn: 0, round: 1 }; return pd.trackerRows(); });
  expect(rows.rows[0]).toMatchObject({ name: 'Goblin', size: 'Small', speed: 30, ac: 15 }); expect(rows.rows[1]).toMatchObject({ kind: 'pc', size: null });
  const after = await app.run(pd => { const t = pd.nextTurn(); return { t, ev: window.__turns }; });
  expect(after.t.turn).toBe(1); expect(after.ev).toEqual([{ round: 1, turn: 1, name: 'Hooky', cid }]);
});
