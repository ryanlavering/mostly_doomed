// Characters brought over from Pretty Dice's storage on the same address (src/game/bring.js). Theirs is only ever read.
import { test, expect } from './helpers/app.mjs';

const vex = { id: 'vex', name: 'Vex', system: '5e', species: 'Halfling', class: 'Rogue', level: 3, hp: { max: 21, cur: 17 }, design: 'd-1', items: [{ id: 'i1', name: 'Dagger', type: 'weapon' }] };
const bag = (characters, ts) => JSON.stringify({ format: 'pretty-dice-bag', version: 2, name: 'My bag', designs: [{ id: 'd-1' }], sets: [], characters, log: ts ? [{ ts }] : [] });
const THEIRS = {
  'prettydice.bag.v1': bag([vex, { id: 'orla', name: 'Orla', class: 'Cleric', species: 'Dwarf' }, { nope: true }], 1000),
  'pd@v5.1-e2e:prettydice.bag.v1': bag([{ ...vex, level: 5, xp: 6500 }, { id: 'orla', name: 'Orla', class: 'Wizard', species: 'Elf', level: 2 }], 5000),
  'pd@main:prettydice.bag.v1': 'not json',
  'prettydice.v1': '{"filigree":"none"}',
};
const theirs = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => /prettydice/.test(k)).map(k => [k, localStorage.getItem(k)])));
const run = (p, fn, arg) => p.evaluate(([src, arg]) => import('/src/game/bring.js').then(m => (0, eval)(`(${src})`)(m, arg)), [fn.toString(), arg]);

test('@quick found() lists Pretty Dice characters not here, from every copy on this address; bring() copies them and writes nothing of theirs', async ({ app, page }) => {
  await app.open({ storage: THEIRS });
  const found = await run(page, m => m.found());
  expect(found).toEqual([
    { id: 'vex', name: 'Vex', species: 'Halfling', cls: 'Rogue', level: 5, system: '5e', from: 'Pretty Dice v5.1-e2e' },   // the copy played most recently wins
    { id: 'orla', name: 'Orla', species: 'Elf', cls: 'Wizard', level: 2, system: '5e', from: 'Pretty Dice v5.1-e2e' },
    { id: 'orla@', name: 'Orla', species: 'Dwarf', cls: 'Cleric', level: 1, system: '5e', from: 'Pretty Dice' },   // another character under the same id
  ]);
  expect(await run(page, (m, ids) => m.bring(ids), ['vex', 'orla', 'orla@', 'nobody'])).toEqual(['vex', 'orla', 'orla-2']);
  expect(await run(page, m => m.found())).toEqual([]);
  expect(await theirs(page)).toEqual(THEIRS);
  await page.reload(); await app.ready();
  const here = await page.evaluate(() => window.__pd.bag.characters.map(c => [c.id, c.name, c.level, c.class, c.design, (c.items || []).length]));
  expect(here).toEqual([['vex', 'Vex', 5, 'Rogue', 'd-1', 1], ['orla', 'Orla', 2, 'Wizard', undefined, 0], ['orla-2', 'Orla 2', undefined, 'Cleric', undefined, 0]]);
  /* renamed and levelled here, it is still not offered again; deleted here, it is */
  await page.evaluate(() => { window.__pd.charOps.edit('vex', { name: 'Vex the Bold', level: 6 }); window.__pd.save(); });
  expect(await run(page, m => m.found())).toEqual([]);
  await page.evaluate(() => { window.__pd.charOps.remove('orla-2'); window.__pd.save(); });
  expect((await run(page, m => m.found())).map(c => c.id)).toEqual(['orla@']);
  expect(await theirs(page)).toEqual(THEIRS);
});

test('@quick a save of the game leaves Pretty Dice as it was; an unreadable bag of ours is left alone', async ({ app, page }) => {
  await app.open({ storage: THEIRS });
  await page.evaluate(() => { window.__pd.charOps.create('New here'); window.__pd.save(); });
  expect(await theirs(page)).toEqual(THEIRS);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mostlydoomed.bag.v1')))).then(k => k.includes('characters'))).toBe(true);
  await page.evaluate(() => localStorage.setItem('mostlydoomed.bag.v1', '{broken'));
  expect(await run(page, m => [m.found({ host: null }), m.bring(['vex'], { host: null }), localStorage.getItem('mostlydoomed.bag.v1')])).toEqual([[], [], '{broken']);
  expect(await theirs(page)).toEqual(THEIRS);
});

/* docs/design/rule-sets.md, rule 4: rules this version does not know are kept as written */
const strange = { id: 'ash', name: 'Ash', system: 'pf2', class: 'Kineticist', species: 'Kitsune', level: 27, xp: 800, hp: { max: 40, cur: 31, temp: 4 }, ac: 'trained', stats: { per: 'expert' }, conditions: [{ name: 'frightened', value: 2 }], proficient: 'see sheet', items: [{ bulk: 'L' }], focus: 2 };

test('@quick a character of rules this version does not know survives bring, load and save unchanged', async ({ app, page }) => {
  await app.open({ storage: { 'prettydice.bag.v1': bag([strange]) } });
  expect(await run(page, m => m.found())).toEqual([{ id: 'ash', name: 'Ash', species: 'Kitsune', cls: 'Kineticist', level: 27, system: 'pf2', from: 'Pretty Dice' }]);
  expect(await run(page, m => m.bring(['ash']))).toEqual(['ash']);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('mostlydoomed.bag.v1')).characters);
  const kept = [{ ...strange, broughtFrom: 'ash|pf2|ash|kitsune|kineticist' }];
  expect(await stored()).toEqual(kept);
  await page.reload(); await app.ready();
  expect(await page.evaluate(() => window.__pd.bag.characters)).toEqual(kept);
  await app.nav.openChars(); await expect(page.locator('#charlist .ch-card')).toContainText(['Ash']);
  await page.evaluate(() => { window.__pd.charOps.create('Other'); window.__pd.save(); });
  expect((await stored()).filter(c => c.id === 'ash')).toEqual(kept);
});
