// MD-63: stories of one's own: the checks, the draw, the file (pure), then writing one on the phone and using it from the Journal.
import fs from 'node:fs';
import { test, expect } from './helpers/app.mjs';
import { justMe, randomIntoParty } from './helpers/table.mjs';
import { STORIES, makeStory, cleanStory } from '../src/map/stories.js';
import * as S from '../src/map/ownstories.js';
import { PLACES } from '../src/map/scenetables.js';
import { mulberry32 } from '../src/rand.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const filled = (over = {}) => ({ ...S.blankForm(), title: 'The Stale Crown', foe: 'the Miller King', end: 'The mill stops.', clues: [
  [{ how: 'note', name: 'a floury note', look: 'Still warm.', text: 'Grind them all.' }], [{ how: 'who', name: 'a miller', look: '', text: 'He took my stones.' }], [{ how: 'who', name: 'a baker', look: 'White to the elbows.', text: 'Look where it is dry.' }]], ...over });

test('@quick a filled form is a story; what is missing is said by field; stored rubbish never reaches the draw', () => {
  const bad = S.recordOf({ ...S.blankForm(), title: 'The Quiet King' }, { taken: STORIES.map(s => s.title) });
  expect(Object.keys(bad.errors)).toEqual(expect.arrayContaining(['title', 'foe', 'end', 'c.0.0.name', 'c.0.0.look', 'c.0.0.text', 'c.2.0.text'])); expect(bad.story).toBeUndefined();
  const { story, errors } = S.recordOf(filled({ lair: ['mine', 'nowhere'], title: 'T'.repeat(90) }));
  expect(errors).toEqual({}); expect(story.title).toHaveLength(60); expect(story.lair).toEqual(['mine']); expect(S.cleanTemplate(JSON.parse(JSON.stringify(story)))).toEqual(story); expect(S.recordOf(S.formOf(story), { id: story.id }).story).toEqual(story);
  const s = store(); for (const raw of ['nonsense', '{"a":1}', JSON.stringify([null, 5, {}, { ...story, clues: [] }, { ...story, end: '' }, { ...story, clues: [[['poem', 'x', 'y', 'z']], story.clues[1], story.clues[2]] }, { ...story, id: '<x>' }])]) { s.setItem(S.KEY, raw); expect(S.loadStories(s), raw).toEqual([]); }
  s.setItem(S.KEY, JSON.stringify([{ id: 'u1' }, story, story])); expect(S.loadStories(s)).toEqual([story]);
});

test('@quick own stories join the draw unless only picked; a story in play is a copy; no places given means any place', () => {
  const { story } = S.recordOf(filled({ thanks: 'My stones are back.' })), had = STORIES.map(x => x.id), draw = (own, pick = '') => makeStory(mulberry32(3), { had, own, pick, newName: () => 'Agnes' });
  const made = draw([story]); expect(made).toMatchObject({ tpl: story.id, title: 'The Stale Crown', foe: 'the Miller King', end: 'The mill stops.', thanks: 'My stones are back.' }); expect(made.lair).toEqual(PLACES.map(p => p.id));
  expect(made.clues[1]).toMatchObject({ how: 'who', name: 'Agnes, a miller', text: 'He took my stones.' }); expect(made.clues[1].look).toBeTruthy(); expect(made.clues[2].look).toBe('White to the elbows.'); expect(cleanStory(JSON.parse(JSON.stringify(made)))).toEqual(made);
  story.clues[0][0][3] = 'Changed.'; expect(made.clues[0].text).toBe('Grind them all.');
  const only = { ...story, only: true }; expect(STORIES.map(x => x.id)).toContain(draw([only]).tpl); expect(draw([only], only.id).tpl).toBe(only.id); expect(draw([], STORIES[2].id).tpl).toBe(STORIES[2].id);
  expect(makeStory(mulberry32(9)).tpl).toBe(makeStory(mulberry32(9), { own: [], pick: 'gone' }).tpl);
});

test('@quick a file of stories: added beside, never written over; the same is left out; one of ours copied keeps one way per clue', () => {
  const s = store(), { story } = S.recordOf(filled()), file = JSON.stringify(S.fileOf([story, { id: 'u2' }]));
  expect(S.mergeStories(s, file)).toEqual({ added: ['The Stale Crown'], bad: 1 }); expect(S.mergeStories(s, file)).toEqual({ added: [], bad: 1 });
  expect(S.mergeStories(s, JSON.stringify(S.fileOf([{ ...story, end: 'Another end.' }]))).added).toEqual(['The Stale Crown copy']);
  const [a, b] = S.loadStories(s); expect(a).toEqual(story); expect(b.id).not.toBe(a.id);
  for (const t of ['x', '{}', JSON.stringify({ format: S.FORMAT, version: 2, stories: [] }), JSON.stringify(S.fileOf([{}]))]) expect(S.mergeStories(s, t).error, t).toBeTruthy();
  const copy = S.copyForm(STORIES[0], STORIES.map(x => x.title)); expect(copy.title).toBe('The Quiet King copy'); expect(copy.clues.map(l => l.length)).toEqual([1, 1, 1]); expect(S.recordOf(copy).errors).toEqual({});
});

/* ---- in the browser ---- */
const SHOTS = 'test-results/shots/md63-';
const box = page => page.locator('.monbox');
const field = (page, k) => box(page).locator(`[data-f="${k}"]`);
const fits = page => box(page).evaluate(b => { const body = b.querySelector('.monbody'); return { wide: body.scrollWidth - body.clientWidth > 0, low: [...b.querySelectorAll('button, select, input[type=text], textarea, label.tick')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent || e.dataset.f), small: [...b.querySelectorAll('*')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(e => e.textContent) }; });
const OK = { wide: false, low: [], small: [] };
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('mostlydoomed.stories') || '[]'));

for (const [width, height] of [[390, 844], [320, 640]]) test(`at ${width} px: write a story, see what is missing, a half-written one comes back after a reload; copy, delete and Undo; to a file and back`, async ({ app, page }) => {
  page.setDefaultTimeout(15000); await page.setViewportSize({ width, height }); await app.open();
  const about = async () => { await page.locator('.startscreen').getByRole('button', { name: 'About' }).click(); await page.locator('.gflow [data-stories]').click(); await expect(box(page)).toBeVisible(); };
  await about(); await expect(box(page)).toContainText('None yet'); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `empty-${width}.png` });
  await box(page).getByRole('button', { name: 'New story' }).click(); await box(page).locator('[data-save]').click(); await expect(box(page).locator('[data-err="title"]')).toContainText('title'); await page.screenshot({ path: SHOTS + `errors-${width}.png` });
  await field(page, 'title').fill('The Stale Crown'); await expect(box(page).locator('[data-err="title"]')).toBeHidden();
  await field(page, 'c.0.0.name').fill('a floury note'); await field(page, 'c.0.0.look').fill('Still warm.'); await field(page, 'c.0.0.text').fill('Grind them all.');
  await field(page, 'c.1.0.how').selectOption('who'); await field(page, 'c.1.0.name').fill('a miller'); await field(page, 'c.1.0.text').fill('He took my stones.');
  await box(page).getByRole('button', { name: 'Add a clue' }).click(); await expect(box(page).locator('fieldset:not(.chips)')).toHaveCount(4); await box(page).getByRole('button', { name: 'Remove clue 4' }).click(); await expect(box(page).locator('fieldset:not(.chips)')).toHaveCount(3);
  await field(page, 'c.2.0.name').fill('a last bill');

  /* half written, the page goes away, it is still there */
  await page.reload(); await app.ready(); await about(); await expect(box(page).locator('.draft')).toContainText('The Stale Crown'); await page.screenshot({ path: SHOTS + `draft-${width}.png` });
  await box(page).getByRole('button', { name: 'Go on with The Stale Crown' }).click(); await expect(field(page, 'c.1.0.name')).toHaveValue('a miller'); await expect(field(page, 'c.2.0.name')).toHaveValue('a last bill'); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `form-${width}.png` });
  await field(page, 'c.2.0.look').fill('Very long.'); await field(page, 'c.2.0.text').fill('Look where it is dry.'); await field(page, 'foe').fill('the Miller King');
  await box(page).getByRole('group', { name: 'Where the villain can be' }).getByRole('button', { name: 'Old mine' }).or(box(page).getByRole('group', { name: 'Where the villain can be' }).getByRole('button', { name: 'Mine', exact: true })).click();
  await field(page, 'end').fill('The mill stops.'); await box(page).getByRole('checkbox', { name: 'Only when I pick it' }).check(); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `end-${width}.png` });
  await box(page).locator('[data-save]').click(); await expect(box(page).getByRole('status')).toHaveText('The Stale Crown is saved.'); await expect(box(page).locator('.draft')).toHaveCount(0);
  expect((await stored(page))[0]).toMatchObject({ title: 'The Stale Crown', foe: 'the Miller King', lair: ['mine'], only: true, thanks: '' });

  await box(page).getByLabel('Start from one of ours').selectOption('quiet'); await expect(field(page, 'title')).toHaveValue('The Quiet King copy'); await box(page).locator('[data-save]').click(); expect(await stored(page)).toHaveLength(2); expect(await fits(page)).toEqual(OK); await page.screenshot({ path: SHOTS + `list-${width}.png` });
  await box(page).getByRole('button', { name: 'Delete The Stale Crown' }).click(); expect((await stored(page)).map(s => s.title)).toEqual(['The Quiet King copy']); await box(page).getByRole('button', { name: 'Undo' }).click(); expect(await stored(page)).toHaveLength(2);

  const [dl] = await Promise.all([page.waitForEvent('download'), box(page).getByRole('button', { name: 'Save to a file' }).click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8'); expect(JSON.parse(text).stories).toHaveLength(2);
  for (const n of ['The Stale Crown', 'The Quiet King copy']) await box(page).getByRole('button', { name: `Delete ${n}` }).click();
  await box(page).getByLabel('Story file').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await expect(box(page).getByRole('status')).toContainText('Added: '); expect(await stored(page)).toHaveLength(2);
  await box(page).getByRole('button', { name: '‹ Back' }).click(); await expect(box(page)).toHaveCount(0); await expect(page.locator('.gflow [data-stories]')).toHaveText('Your stories (2)');
});

for (const [width, height] of [[390, 844], [320, 640]]) test(`at ${width} px: the DM picks an own story among the stories to come; nothing to come is sent; thanks is said after the template is gone`, async ({ app, page }) => {
  test.setTimeout(80000); await page.setViewportSize({ width, height }); await app.open({ query: 'tablenet=loopback&seed=11' }); await justMe(page); await page.waitForFunction(() => window.__pdTable.view().ready);
  await randomIntoParty(page); await page.waitForFunction(() => Object.keys(window.__pdTable.view().game.cards).length === 1);
  const { story } = S.recordOf(filled({ thanks: 'My stones are back.', only: true }));
  await page.evaluate(async story => { localStorage.setItem('mostlydoomed.stories', JSON.stringify([story, { id: 'ubad' }])); (await import('/src/table/sheets.js')).openSheet('tales'); }, story);
  const sh = page.locator('[data-sheet="tales"]'); await sh.getByText('What is still to come').click(); await sh.getByLabel('The next story').selectOption({ label: 'The Stale Crown' }); await page.screenshot({ path: SHOTS + `journal-${width}.png` });
  await sh.getByRole('button', { name: 'Start a story' }).click(); await expect(sh).toContainText('The Stale Crown, part 1 of 3: a floury note.'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const n of ['Another story', 'Your stories', 'Tell the party now']) await expect.poll(async () => ((await sh.getByRole('button', { name: n }).boundingBox()) || { height: 0 }).height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: SHOTS + `picked-${width}.png` });
  const sent = () => page.evaluate(() => JSON.stringify([...window.__pdTable.ops.values()].map(o => o.d)));
  for (const t of ['The Stale Crown', 'Grind them all', 'My stones are back', 'The mill stops']) expect(await sent()).not.toContain(t);
  await sh.getByRole('button', { name: 'Your stories' }).click(); await box(page).getByRole('button', { name: 'Delete The Stale Crown' }).click(); await box(page).getByRole('button', { name: '‹ Back' }).click();
  for (let i = 1; i <= 3; i++) { await sh.getByRole('button', { name: 'Tell the party now' }).click(); await expect.poll(() => page.evaluate(() => window.__pdTable.view().game.story.list.at(-1).notes.length)).toBe(i); }
  expect(await sent()).not.toContain('My stones are back'); expect(await sent()).not.toContain('The mill stops');
  const thanks = await page.evaluate(async () => { const T = await import('/src/table/story.js'), { makeMap } = await import('/src/map/grid.js'), t = window.__pdTable, g = () => t.view().game, id = T.storyNow(g()).id, map = { ...makeMap(20, 16), entries: [{ x: 0, y: 5, dir: 'west' }], secret: [] };
    /* somebody the party talked to, and the story ends well */
    t.submit('g/story', { id: 'x1', title: 'The Long Invoice', of: 3, n: 0, note: { how: 'who', from: 'Agnes, a miller', at: 'Mine', text: 'Hello.' } }); t.submit('g/story', { id: 'x1', end: 'Done.' });
    const rec = JSON.parse(localStorage.getItem('md.table.story.' + t.meta.roomId)); rec.owe.x1 = ''; localStorage.setItem('md.table.story.' + t.meta.roomId, JSON.stringify(rec));
    const none = T.thanksAt(t, g(), { map });   // empty thanks: nobody says it, even under one of our titles
    rec.owe.x1 = rec.owe[id]; localStorage.setItem('md.table.story.' + t.meta.roomId, JSON.stringify(rec)); const f = T.thanksAt(t, g(), { map }); return [none, f && f.hides.text]; });
  expect(thanks).toEqual([null, 'My stones are back.']);
});
