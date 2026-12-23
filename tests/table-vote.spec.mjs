// PD-362: a yes/no question any member can ask; one vote each, changeable until closed; the asker or the DM closes it; it triggers nothing.
import { test, expect } from './helpers/app.mjs';
import { game } from '../src/table/pd-game.js';
import { tally } from '../src/table/vote.js';
import { twoPlayers, until, openSheet, closeSheet } from './helpers/table.mjs';

const members = new Set(['dm', 'p1', 'p2']);
const ctx = { host: 'dm', isActive: u => members.has(u) };
let S = 0;
const op = (k, d, a = 'dm') => ({ k, d, a, s: ++S }), red = (g, o) => game.reduce(g, o, ctx);
const base = () => ({ ...game.init(), dm: 'dm', cards: { p1: { card: { cid: 'a', name: 'Rook' } }, p2: { card: { cid: 'b', name: 'Vex' } }, 'bot:c': { card: { cid: 'c', name: 'Sera' }, seat: true, bot: true } } });
const asked = (who = 'p1') => red(base(), op('g/ask', { q: 'Rest here tonight?' }, who));

test('@quick any member asks; the question is plain, trimmed text of limited length; one open question at a time', () => {
  const g = asked();
  expect(g.vote).toEqual({ id: expect.any(String), q: 'Rest here tonight?', by: 'p1', open: true, votes: {} });
  const b = base();
  for (const q of ['', '   ', null, 5, undefined, {}]) expect(red(b, op('g/ask', { q }, 'p1'))).toBe(b);
  expect(red(b, op('g/ask', { q: 'Hi' }, 'stranger'))).toBe(b);   // not a member
  expect(red(b, op('g/ask', { q: 'x'.repeat(500) }, 'p1')).vote.q).toHaveLength(140);
  expect(red(b, op('g/ask', { q: 'a\n\n  b\u0000c' }, 'p1')).vote.q).toBe('a b c');
  expect(red(g, op('g/ask', { q: 'Another?' }, 'p2'))).toBe(g);   // one is already open
  expect(red(g, op('g/ask', { q: 'Another?' })).vote.q).toBe('Rest here tonight?');
});

test('@quick one vote per member, changeable until closed; the live tally follows', () => {
  let g = asked();
  const id = g.vote.id;
  g = red(g, op('g/vote', { id, v: 'yes' }, 'p1'));
  g = red(g, op('g/vote', { id, v: 'no' }, 'p2'));
  g = red(g, op('g/vote', { id, v: 'yes' }));
  expect(tally(g, ctx)).toMatchObject({ yes: 2, no: 1 });
  g = red(g, op('g/vote', { id, v: 'no' }, 'p1'));   // changed mind
  expect(tally(g, ctx)).toMatchObject({ yes: 1, no: 2 });
  expect(Object.keys(g.vote.votes)).toHaveLength(3);
  expect(red(g, op('g/vote', { id, v: 'no' }, 'p1'))).toBe(g);
  for (const v of ['maybe', '', null, 1]) expect(red(g, op('g/vote', { id, v }, 'p1'))).toBe(g);
  expect(red(g, op('g/vote', { id: 'old', v: 'yes' }, 'p1'))).toBe(g);
  expect(red(g, op('g/vote', { id, v: 'yes' }, 'stranger'))).toBe(g);
});

test('@quick bots do not ask or vote, and a vote from someone who became a bot or left does not count', () => {
  const b = { ...base(), cards: { ...base().cards, p2: { card: { cid: 'b', name: 'Vex' }, bot: true } } };
  expect(red(b, op('g/ask', { q: 'Go?' }, 'p2'))).toBe(b);
  let g = red(b, op('g/ask', { q: 'Go?' }, 'p1'));
  expect(red(g, op('g/vote', { id: g.vote.id, v: 'yes' }, 'p2'))).toBe(g);
  g = red(g, op('g/vote', { id: g.vote.id, v: 'yes' }, 'p1'));
  expect(tally(g, ctx).yes).toBe(1);
  expect(tally(g, { isActive: u => u !== 'p1' }).yes).toBe(0);
});

test('@quick only the asker or the DM closes; a closed vote takes no more votes; the result stays until the asker or DM dismisses it or a new question replaces it', () => {
  let g = asked();
  const id = g.vote.id;
  g = red(g, op('g/vote', { id, v: 'yes' }, 'p1'));
  expect(red(g, op('g/vclose', { id }, 'p2'))).toBe(g);
  expect(red(g, op('g/vclose', { id: 'old' }))).toBe(g);
  const c = red(g, op('g/vclose', { id }, 'p1'));
  expect(c.vote.open).toBe(false); expect(c.vote.votes).toEqual({ p1: 'yes' });
  expect(red(c, op('g/vote', { id, v: 'no' }, 'p2'))).toBe(c);
  expect(red(c, op('g/vclose', { id }, 'p2'))).toBe(c);   // closing again changes nothing
  expect(red(c, op('g/vclose', { id, dismiss: true }, 'p2'))).toBe(c);
  expect(red(c, op('g/vclose', { id, dismiss: true })).vote).toBeNull();
  expect(red(g, op('g/vclose', { id, dismiss: true }, 'p1')).vote.open).toBe(false);   // dismiss on an open vote only closes it: the result is read first
  expect(red(c, op('g/ask', { q: 'Next?' }, 'p2')).vote.q).toBe('Next?');   // a new question replaces the closed one
  expect(red(g, op('g/vclose', { id }, 'dm')).vote.open).toBe(false);
});

test('@quick a vote changes nothing else, survives a restore, and an old state without it is fine', () => {
  let g = asked();
  const before = { ...g, vote: null };
  g = red(g, op('g/vote', { id: g.vote.id, v: 'yes' }, 'p1'));
  g = red(g, op('g/vclose', { id: g.vote.id }));
  expect({ ...g, vote: null }).toEqual({ ...before, elog: ['Vote: “Rest here tonight?” Yes 1, No 0.'], events: [expect.objectContaining({ k: 'vote' })] });   // only the line that keeps the result
  const { vote: _v, ...old } = game.init();
  expect(red({ ...old, dm: 'dm' }, op('g/vote', { id: 'x', v: 'yes' }, 'p1'))).toEqual({ ...old, dm: 'dm' });
  expect(red({ ...old, dm: 'dm' }, op('g/ask', { q: 'Hi?' }, 'p1')).vote.open).toBe(true);
  const pub = { map: null, enc: null, pos: {} };
  expect(red(g, op('g/restore', { pub, label: 'x' })).vote).toEqual(g.vote);
});

test('two devices: ask, vote, change a vote, close, read the result, dismiss', async ({ app, page, context }) => {
  test.setTimeout(120000);
  const b = await twoPlayers(app, page, context);
  await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 1);
  await b.setViewportSize({ width: 390, height: 844 });
  await page.setViewportSize({ width: 390, height: 844 });
  const shot = (loc, path) => expect(async () => { await loc.scrollIntoViewIfNeeded({ timeout: 1000 }); const clip = await loc.boundingBox(); await loc.page().screenshot({ path, clip }); }).toPass({ timeout: 10000 });   // the drawer may be redrawn between the steps
  const ask = b.locator('#tabledrawer [data-key="askvote"]');
  await openSheet(b, 'ask');
  await expect(ask).toBeVisible();
  await shot(ask, 'test-results/shots/vote-ask-player-390.png');
  await ask.locator('input').fill('Take the north door?');
  await ask.getByRole('button', { name: 'Ask the table' }).click(); await closeSheet(b);
  const dmCard = page.locator('#tabledrawer [data-key="vote"]'), bCard = b.locator('#tabledrawer [data-key="vote"]');
  await expect(dmCard.locator('[data-vote-q]')).toHaveText('Take the north door?');   // the whole question, not cut off
  await expect(page.locator('#tabledrawer [data-key="askvote"]')).toHaveCount(0);   // one open vote at a time
  await dmCard.getByRole('button', { name: 'Yes', exact: true }).click();
  await bCard.getByRole('button', { name: 'No', exact: true }).click();
  await expect(dmCard.locator('[data-vote-tally]')).toHaveText('Yes 1 · No 1 · 0 waiting');
  await bCard.getByRole('button', { name: 'Yes', exact: true }).click();   // changed their mind
  await expect(bCard.locator('[data-vote-tally]')).toHaveText('Yes 2 · No 0 · 0 waiting');
  await shot(dmCard, 'test-results/shots/vote-open-dm-390.png');
  await expect(bCard.getByRole('button', { name: 'Close vote' })).toBeVisible();   // the asker can close
  await dmCard.getByRole('button', { name: 'Close vote' }).click();
  await expect(bCard.locator('[data-vote-tally]')).toHaveText('Yes wins, 2 to 0');
  await expect(bCard.getByRole('button', { name: 'Yes', exact: true })).toHaveCount(0);
  await shot(bCard, 'test-results/shots/vote-closed-player-390.png');
  await bCard.getByRole('button', { name: 'Dismiss' }).click();
  await until(page, () => !window.__pdTable.view().game.vote);
  await openSheet(page, 'ask'); await expect(page.locator('#tabledrawer [data-key="askvote"]')).toBeVisible();
});
