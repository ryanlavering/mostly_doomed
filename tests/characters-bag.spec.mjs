// Characters spike, stage 1: bag file version 2 (parseBag, export, reload). Logic tier, no pixels.
import { test, expect } from './helpers/app.mjs';

/* app.run sends the function as source, so the design is built inline each time: ({ ...pd.designToJSON(), shape: 'd20', substrate: 'solid', name: 'Plain' }) */

test('@quick a version 1 bag with an older character loads unchanged and is written back as version 2', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => {
    const file = { format: 'pretty-dice-bag', version: 1, name: 'Old', designs: [{ id: 'plain', name: 'Plain', design: ({ ...pd.designToJSON(), shape: 'd20', substrate: 'solid', name: 'Plain' }) }],
      sets: [{ id: 'perc', name: 'Perception', character: 'vex', terms: [{ count: 1, sides: 20 }], mod: 0 }], characters: [{ id: 'vex', name: 'Vex', stats: { wis: 3 } }] };
    const { bag, dropped } = pd.parseBag(file);
    return { version: bag.version, characters: bag.characters, dropped, setChar: bag.sets[0].character };
  });
  expect(r.version).toBe(2); expect(r.characters).toEqual([{ id: 'vex', name: 'Vex', stats: { wis: 3 } }]); expect(r.dropped).toEqual([]); expect(r.setChar).toBe('vex');
});

test('@quick a version 2 bag keeps full characters; bad fields are dropped with reasons; duplicate ids and orphan set links are reported', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => {
    const vex = { id: 'vex', name: 'Vex', level: 3, xp: 1200, stats: { dex: { base: 14, bonus: 3 } }, items: [{ id: 'i1', name: 'Bow', type: 'ranged', uses: null, equipped: true }], alignment: 'cg' };
    const file = { format: 'pretty-dice-bag', version: 2, designs: [{ id: 'plain', name: 'Plain', design: ({ ...pd.designToJSON(), shape: 'd20', substrate: 'solid', name: 'Plain' }) }],
      sets: [{ id: 'a', name: 'A', character: 'ghost', terms: [{ count: 1, sides: 20 }], mod: 0 }],
      characters: [vex, { ...vex, name: 'Twin' }, { id: 'bad', name: 'Bad', level: 99, ac: 'x' }, { name: 'no id' }],
      itemLibrary: [{ name: 'Rope', type: 'tool', uses: 1 }, { name: 'rope' }] };
    const { bag, dropped } = pd.parseBag(file);
    return { vex: bag.characters[0], ids: bag.characters.map(c => c.id), bad: bag.characters[1], dropped, setChar: bag.sets[0].character, lib: bag.itemLibrary };
  });
  expect(r.ids).toEqual(['vex', 'bad']);
  expect(r.vex).toMatchObject({ level: 3, xp: 1200, alignment: 'cg', stats: { dex: { base: 14, bonus: 3 } } }); expect(r.vex.items).toHaveLength(1);
  expect(r.bad).toEqual({ id: 'bad', name: 'Bad' });
  expect(r.dropped.join('\n')).toMatch(/Twin: its id is used twice/); expect(r.dropped.join('\n')).toMatch(/a character without an id/); expect(r.dropped.join('\n')).toMatch(/level must be 1 to 20/);
  expect(r.dropped.join('\n')).toMatch(/set A: its character "ghost" is missing/); expect(r.setChar).toBeUndefined();
  expect(r.lib).toEqual([{ name: 'Rope', type: 'tool', uses: 1 }]);
});

test('@quick a bag with a version this build does not know is refused', async ({ app }) => {
  await app.open();
  const msg = await app.run(pd => { try { pd.parseBag({ format: 'pretty-dice-bag', version: 3, designs: [{ id: 'p', name: 'P', design: ({ ...pd.designToJSON(), shape: 'd20', substrate: 'solid', name: 'Plain' }) }] }); return 'ok'; } catch (e) { return e.message; } });
  expect(msg).toBe('Unsupported bag version 3');
});

test('characters survive an export, a reload and a re-import as version 2', async ({ app, page }) => {
  await app.open();
  await app.run(async pd => {
    const file = { format: 'pretty-dice-bag', version: 2, name: 'Party', designs: [{ id: 'plain', name: 'Plain', design: ({ ...pd.designToJSON(), shape: 'd20', substrate: 'solid', name: 'Plain' }) }],
      characters: [{ id: 'vex', name: 'Vex', level: 3, stats: { dex: { base: 14, bonus: 3 } }, traits: ['halfling-lucky'], log: [{ id: 'e1', t: 1, type: 'note', text: 'hello' }] }] };
    await pd.importBag(file, { replace: true });
  });
  await page.reload(); await app.ready();
  const after = await app.run(pd => pd.bagToJSON());
  expect(after.version).toBe(2);
  expect(after.characters).toEqual([{ id: 'vex', name: 'Vex', level: 3, stats: { dex: { base: 14, bonus: 3 } }, traits: ['halfling-lucky'], log: [{ id: 'e1', t: 1, type: 'note', text: 'hello' }] }]);
});
