// PD-444: new characters start with their class's weapons, armor and spells; older ones without gear get a button for it.
import { test, expect } from './helpers/app.mjs';
import * as C from '../src/characters.js';
import { quickCharacter } from '../src/creator.js';
import { startItems, needsKit } from '../src/startkit.js';
import { PACK_SRD51 as P } from '../src/pack-srd51.js';
import { acOf } from '../src/armor.js';
import { handsOf } from '../src/weapons.js';

const by = l => { const m = new Map(l.map(x => [x.name.toLowerCase(), x])); return n => m.get(String(n).toLowerCase()) || null; };
const ref = { weapon: by(P.weapons), armor: by(P.armor), spell: by(P.spells) }, scores = { str: 14, dex: 13, con: 13, int: 15, wis: 15, cha: 15 };
const make = (cls, o = {}) => ({ ...C.newCharacter('x', '5e'), ...quickCharacter(() => .5, { class: cls, scores, species: 'Human', ...o }).patch });

test('@quick every class starts with a weapon in hand and armor it is trained in, all known to the rules pack', () => {
  for (const cls of Object.keys(C.CLASS_RULES)) {
    const c = make(cls), ac = acOf(c, ref), h = handsOf(c, ref);
    expect(h.held.some(x => x.kind === 'weapon'), cls).toBe(true); expect(h.carried, cls).toEqual([]); expect(ac.warnings, cls).toEqual([]);
    for (const i of c.items) expect(ref.weapon(i.name) || ref.armor(i.name), i.name).toBeTruthy();
    for (const s of c.spells || []) expect(ref.spell(s.name), s.name).toBeTruthy();
    expect(needsKit(c)).toBe(false); expect(needsKit({ ...c, items: [] })).toBe(true);
    const lim = C.spellLimits(c); if (lim && lim.cantrips) expect((c.spells || []).filter(s => ref.spell(s.name).level === 0).length, cls).toBe(lim.cantrips);
  }
  expect(acOf(make('Fighter'), ref).ac).toBe(18); expect(startItems({ class: 'Chef' })).toEqual([]);
  const nimble = make('Fighter', { scores: { ...scores, str: 10, dex: 16 } }); expect(nimble.items.filter(i => i.equipped).map(i => i.name)).toEqual(['Rapier', 'Shield', 'Leather']);
  const bare = make('Wizard', { gear: false, spells: false }); expect([bare.items, bare.spells].flat().filter(Boolean)).toEqual([]);
});

test('Random character can fight at once; a bare one gets its gear from the Items tab, with Undo', async ({ app, page }) => {
  await app.open();
  const got = await page.evaluate(async () => { const pd = window.__pd, id = await pd.randomCharacter(); return { at: pd.attacksOf(id).filter(a => !/unarmed/.test(a.key)).length, held: pd.handsOf(id).filter(h => h.state === 'held').length }; });
  expect(got.at).toBeGreaterThan(0); expect(got.held).toBeGreaterThan(0);
  const r = await page.evaluate(() => { const o = window.__pd.charOps, id = o.create('Old Hand'); o.edit(id, { class: 'Cleric', level: 1, hp: { max: 9, cur: 9 } }); window.__pd.showSheet(id); return id; });
  await page.locator('#charlist').getByRole('tab', { name: /Items/ }).or(page.locator('#charlist').getByRole('button', { name: /^Items/ })).first().click();
  const kit = page.locator('#chkit'); await expect(kit).toHaveText('Give Cleric starting gear'); await kit.click(); await expect(kit).toHaveCount(0);
  const items = () => page.evaluate(id => { const c = window.__pd.charOps.find(id); return [(c.items || []).filter(i => i.equipped).map(i => i.name), (c.spells || []).length]; }, r);
  const [worn, n] = await items(); expect(worn).toEqual(['Mace', 'Shield', 'Scale mail']); expect(n).toBeGreaterThan(3);
  await expect(page.locator('#chspelllim')).toContainText('Cantrips 3 of 3');   // the spell list counts, not only spells carried as items
  await page.screenshot({ path: 'test-results/shots/start-kit.png' });
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); expect(await items()).toEqual([[], 0]);
});
