// PD-307: the hooks the 5.1 table and map call (docs in src/hooks.js).
import { test, expect } from './helpers/app.mjs';
import { walkSpeed, speedsOf, monsterInfo, attacksOf, resistancesOf, damageTaken, spellAreaOf } from '../src/hooks.js';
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
  expect(by('Glaive').reach).toBe(10); expect(by('Glaive').ranged).toBe(false); expect(by('Longbow')).toBeUndefined();   // PD-365: a glaive takes both hands, so the bow is carried and cannot attack
  const b = attacksOf({ ...ch, items: [ch.items[1]] }, ref); expect(b.find(x => x.label.startsWith('Longbow')).ranged).toBe(true); expect(b.find(x => x.label.startsWith('Longbow')).reach).toBe(5);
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

test('P22-1: a critical the table knows of doubles the damage dice once, also after a natural 20 has armed it, and only for that roll', async ({ app }) => {
  await app.open({ seed: 7 });
  const r = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Critty'); o.edit(id, { class: 'Fighter', level: 3, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true });
    const k = pd.attacksOf(id).find(a => a.label.startsWith('Longsword')).damageKey, dice = o => { const r = pd.rollAttack(id, k, o); return r.ok && pd.bag.log.at(-1).notation; };
    const plain = dice({}), crit = dice({ crit: true }), after = dice({}); const c = pd.charOps.list()[0]; o.edit(id, { active: { ...(c.active || {}), ['crit:' + k]: true } }); return { plain, crit, after, both: dice({ crit: true }), last: dice({}) }; });
  const n = x => +/(\d*)d/.exec(x)[1] || 1; expect(n(r.crit)).toBe(2 * n(r.plain)); expect(r.after).toBe(r.plain); expect(r.both).toBe(r.crit); expect(r.last).toBe(r.plain);
});

test('@quick H6/H7 helpers: resistance by type (Rage, Dwarf, vulnerability cancels), spell areas read from the text', () => {
  const rage = resistancesOf({ species: 'Hill Dwarf', active: { rage: true } });
  expect(damageTaken(9, 'slashing', rage)).toEqual({ applied: 4, why: 'resistant' }); expect(damageTaken(9, 'poison', rage).applied).toBe(4); expect(damageTaken(9, 'fire', rage)).toEqual({ applied: 9, why: '' });
  expect(damageTaken(9, 'fire', resistancesOf({ immune: ['Fire'] }))).toEqual({ applied: 0, why: 'immune' }); expect(damageTaken(5, 'cold', resistancesOf({ vulnerable: ['cold'] })).applied).toBe(10);
  expect(damageTaken(8, 'cold', resistancesOf({ resist: ['cold'], vulnerable: ['cold'] })).applied).toBe(8); expect(damageTaken(7, '', rage).applied).toBe(7); expect(damageTaken(-3, 'fire', null).applied).toBe(0);
  const sp = n => PACK_SRD51.spells.find(x => x.name === n), wiz = { class: 'Wizard', level: 5, stats: { int: { base: 16 } } };
  expect(spellAreaOf(sp('Fireball'), wiz)).toEqual({ shape: 'sphere', size: 20, save: 'dex', dc: 8 + 3 + 3, damage: { dice: '8d6', type: 'fire' } });
  expect(spellAreaOf(sp('Burning Hands'), wiz)).toMatchObject({ shape: 'cone', size: 15, save: 'dex' }); expect(spellAreaOf(sp('Lightning Bolt'), wiz)).toMatchObject({ shape: 'line', size: 100, save: 'dex' });
  expect(spellAreaOf(sp('Magic Missile'), wiz)).toBeNull(); expect(spellAreaOf(null, wiz)).toBeNull();
});

test('H6 applyDamage: several targets, resistance by type, one Undo step, bad target reported, rest applied; H7 spellArea through the page', async ({ app, page }) => {
  await app.open({ seed: 9 });
  const cid = await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Brun'); o.edit(id, { class: 'Barbarian', level: 3, species: 'Human', hp: { max: 30, cur: 30 }, active: { rage: true } }); return id; });
  await app.run((pd, id) => { pd.bag.init = { rows: [{ name: 'Goblin', total: 12, kind: 'npc', hp: { cur: 7, max: 7 }, ac: 15 }, { name: 'Pit Fiend', total: 5, kind: 'npc' }], turn: 0, round: 1 }; pd.bag.init.rows.push({ name: 'Brun', total: 9, kind: 'pc', cid: id }); }, cid);
  const r = await app.run((pd, id) => pd.applyDamage([{ target: { cid: id }, amount: 10, type: 'slashing' }, { target: { row: 'Goblin' }, amount: 4, type: 'fire' }, { target: { row: 'Pit Fiend' }, amount: 3, type: 'fire' }, { target: { row: 'Nobody' }, amount: 3, type: 'fire' }], { label: 'Fireball' }), cid);
  expect(r.ok).toBe(false); expect(r.results.map(x => x.ok)).toEqual([true, true, false, false]);
  expect(r.results[0]).toMatchObject({ applied: 5, why: 'resistant', hpAfter: 25, downed: false, dead: false, concentrationCheck: null }); expect(r.results[1]).toMatchObject({ applied: 4, hpAfter: 3 });
  const hp = () => app.run((pd, id) => [pd.charOps.find(id).hp.cur, pd.bag.init.rows[0].hp.cur], cid); expect(await hp()).toEqual([25, 3]);
  await page.click('#undotoastbtn'); expect(await hp()).toEqual([30, 7]);   // one Undo restores both
  const kill = await app.run(pd => pd.applyDamage([{ target: { row: 0 }, amount: 99, type: 'fire' }])); expect(kill.results[0]).toMatchObject({ downed: true, hpAfter: 0 });
  await app.run((pd, id) => { pd.charOps.edit(id, { items: [{ id: 'i9', name: 'Scroll of Fireball', type: 'generic', equipped: false }], class: 'Wizard', stats: { int: { base: 16 } }, level: 5 }); }, cid);
  expect(await app.run((pd, id) => pd.spellArea(id, 'Fireball'), cid)).toMatchObject({ shape: 'sphere', size: 20, save: 'dex', damage: { dice: '8d6', type: 'fire' } });
  expect(await app.run((pd, id) => pd.spellArea(id, 'Cone of Cold'), cid)).toBeNull();   // the sheet does not have it
});
test('a full roll log: saves, attacks and damage still give their result (owner, 2026-12-24: "the roll doesn\'t work")', async ({ app }) => {
  await app.open({ seed: 7 });
  const r = await app.run(async pd => { const { LOG_MAX } = await import('/src/bagcore.js'), o = pd.charOps, id = o.create('Fuller'); o.edit(id, { class: 'Fighter', level: 3, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true });
    pd.bag.log = Array.from({ length: LOG_MAX }, (_, i) => ({ ts: i, set: 'old', notation: 'd6', total: 1, detail: 'd6: 1' })); const a = pd.attacksOf(id).find(x => x.label.startsWith('Longsword'));
    return { max: LOG_MAX, save: await pd.rollSave(id, 'con', { dc: 1 }), hit: pd.rollAttack(id, a.key), dmg: pd.rollAttack(id, a.damageKey), len: pd.bag.log.length, none: pd.rollAttack(id, 'atk:x') }; });
  expect(r.len).toBe(r.max); expect(r.save).toMatchObject({ ok: true, pass: true }); expect(r.hit.ok).toBe(true); expect(r.dmg.ok).toBe(true); expect(r.dmg.total).toBeGreaterThanOrEqual(4); expect(r.none.ok).toBe(false);
});
