// PD-463: questions in one place (docs/design/table-panel-mobile.md, sections 1, 4 and 8): one at a time, stops first and oldest first, Later for the rest.
import { test, expect } from './helpers/app.mjs';
import { twoPlayers, until, createMap, openSheet, closeSheet, sheetBody } from './helpers/table.mjs';

test('the queue: stops first and oldest first, a card with rows asks row by row, put off stays listed, a note is no question', async ({ app, page }) => {
  await app.open({ query: 'seed=3' });
  const r = await page.evaluate(async () => {
    const m = await import('/src/table/questions.js');
    const node = html => { const d = document.createElement('div'); d.innerHTML = html; return d.firstChild; };
    const later = () => node('<div class="card" data-qk="vote" data-nonstop><h2>Vote</h2><button>Yes</button></div>');
    const rows = () => node('<div class="card" data-split data-x="1"><h2>Saves</h2><div class="prow" data-qk="a"><span class="nm">A saves</span><button>Roll</button></div><div class="prow" data-qk="b" data-nonstop><span class="nm">B waits</span><button>OK</button></div></div>');
    const note = () => node('<div>Just so you know</div>'), newest = () => node('<div data-qk="c"><span>C</span><button>Go</button></div>');
    const names = x => x.map(q => q.key), one = m.sortQuestions([later(), rows(), note()]), two = m.sortQuestions([newest(), later(), rows()]);
    m.putOff('vote'); m.putOff('a'); const three = m.sortQuestions([later(), rows()]);
    const counted = m.sortQuestions([rows(), newest()], 'c');
    return { one: names(one.queue), notes: one.notes.length, two: names(two.queue), queue: names(three.queue), later: names(three.later), first: names(counted.queue)[0], split: two.queue[0].node.dataset.x };
  });
  expect(r).toEqual({ one: ['a', 'vote', 'b'], notes: 1, two: ['a', 'c', 'vote', 'b'], queue: ['a', 'b'], later: ['vote'], first: 'c', split: '1' });
});

const places = p => p.evaluate(() => Object.fromEntries(['.htop', '.hmap', '.hmid', '.hrowslot'].map(s => { const r = document.querySelector('#tabledrawer ' + s).getBoundingClientRect(); return [s, [r.left, r.top, r.width, r.height].map(Math.round)]; })));
/** One question, at most three answers and Later, each 40 px or more; nothing runs off sideways. */
async function fits(p, name) {
  const r = await p.evaluate(() => {
    const d = document.querySelector('#tabledrawer'), box = d.getBoundingClientRect(), a = d.querySelector('.ascroll'), q = [...d.querySelectorAll('[data-question]')];
    const all = q[0] ? [...q[0].querySelectorAll('button')] : [], small = [], out = [], hidden = [];
    for (const e of [...all, ...d.querySelectorAll('.htop button, .abtns button, .menulist button, .qwaiting, .hsheet button')]) {
      const r = e.getBoundingClientRect(); if (!r.width) continue;
      if (r.width < 39.5 || r.height < 39.5) small.push(`${e.textContent.slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (r.left < box.left - 1 || r.right > box.right + 1) out.push(e.textContent.slice(0, 30));
    }
    for (const e of all) if (e.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom + 1) hidden.push(e.textContent);
    return { count: q.length, answers: all.filter(e => !e.classList.contains('qlater')).length, small, out, hidden, side: [d, a, document.documentElement].map(e => e.scrollWidth - e.clientWidth) };
  });
  expect(r.count, name).toBeLessThanOrEqual(1); expect(r.answers, name).toBeLessThanOrEqual(3);
  expect(r.small, name + ' small targets').toEqual([]); expect(r.out, name + ' off the panel').toEqual([]); expect(r.hidden, name + ' answers out of view').toEqual([]);
  for (const x of r.side) expect(x, name + ' scrolls sideways').toBeLessThanOrEqual(1);
}

for (const [w, h] of [[390, 700], [320, 640], [1280, 800]]) {
  const size = `${w}x${h}`;
  test(`${size}: a ruling comes first, Deny acts at once and offers a reason; the rest wait behind Later and on the menu`, async ({ app, page, context }) => {
    test.setTimeout(120000); const errors = []; await page.setViewportSize({ width: w, height: h });
    const b = await twoPlayers(app, page, context); await b.setViewportSize({ width: w, height: h }); page.on('pageerror', e => errors.push(e.message)); b.on('pageerror', e => errors.push(e.message));
    const shot = (p, name) => p.screenshot({ path: `test-results/shots/pd463-${name}-${size}.png` });
    const cid = await b.evaluate(() => localStorage.getItem('md.table.cid'));
    await createMap(page); await until(page, id => !!window.__pdTable.view().game.map && Object.values(window.__pdTable.view().game.cards).some(c => c.card.cid === id), cid);
    await page.evaluate(id => { const t = window.__pdTable; localStorage.setItem('md.table.allow', JSON.stringify({ rules: { object: { free: 'wait' } } })); localStorage.setItem('md.table.automon', '0'); t.submit('g/place', { key: 'c:' + id, x: 1, y: 1 }); t.submit('g/enc', {}); t.emit('state'); }, cid);
    await until(b, id => !!window.__pdTable.view().game.pos['c:' + id] && !!window.__pdTable.view().game.enc && !!window.__pdTable.view().game.allow, cid);
    const title = page.locator('#tabledrawer .hturn b'), area = page.locator('#tabledrawer .hact'), q = area.locator('[data-question]'), badge = page.locator('#tabledrawer .qbadge');
    const at = await places(page), same = async name => { expect(await places(page), name).toEqual(at); await fits(page, name); };

    await b.evaluate(() => window.__pdTable.submit('g/req', { text: 'can we rest here?' }));
    await expect(q).toContainText('can we rest here?'); await expect(q.locator('.qlater')).toBeVisible(); await expect(title).not.toHaveText('Needs you'); await same('request'); await shot(page, 'dm-request');
    await b.evaluate(() => window.__pdTable.submit('g/ask', { q: 'Down to the cellar?' }));
    await b.evaluate(async id => { const m = await import('/src/table/allowpane.js'); m.askFirst(window.__pdTable, { type: 'object', key: 'c:' + id, text: 'Thorn: open the door' }, () => {}); }, cid);   // the player's page keeps what it asked
    await expect(q.locator('[data-allow]')).toBeVisible(); await expect(q).toContainText('(2 more)'); await expect(q).toHaveAttribute('data-stops', ''); await expect(q.locator('.qlater')).toHaveCount(0);
    await expect(title).toHaveText('Needs you'); await expect(q.locator('button')).toHaveText([/^Allow/, 'Deny']); await expect(area.locator('.abtns button')).toHaveCount(0); await same('ruling'); await shot(page, 'dm-ruling');   // no countdown, so no Wait

    await openSheet(page, 'people'); await expect(page.locator('#tabledrawer .swaits')).toContainText('Play waits'); await fits(page, 'sheet-open'); await shot(page, 'dm-sheet-waits');
    await page.locator('#tabledrawer .swaits').getByRole('button', { name: 'Show' }).click(); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden();

    await q.getByRole('button', { name: 'Deny' }).click();
    await expect(b.locator('#tabledrawer')).toContainText('The DM said no. Nothing is spent.');   // at once, no reason asked first
    const why = sheetBody(page, 'why'); await expect(why.getByLabel('Reason, if you like')).toBeVisible(); await fits(page, 'why'); await shot(page, 'dm-why');
    await why.locator('.why button').first().click(); await expect(page.locator('#tabledrawer .hsheet')).toBeHidden(); await expect(b.locator('#tabledrawer')).toContainText('The DM said no'); await shot(b, 'player-told');

    await expect(q.locator('.qlater')).toBeVisible(); await expect(q).toContainText('(1 more)'); await q.locator('.qlater').click(); await expect(badge).toHaveText('1'); await same('one-later');
    await q.locator('.qlater').click(); await expect(badge).toHaveText('2'); await expect(q).toHaveCount(0); await same('all-later'); await shot(page, 'dm-later');
    await openSheet(page, 'menu'); const waiting = sheetBody(page, 'menu').locator('[data-later]'); await expect(waiting).toHaveCount(2); await fits(page, 'menu'); await shot(page, 'dm-menu');
    await waiting.filter({ hasText: 'rest' }).click(); const sheet = sheetBody(page, 'q'); await expect(sheet).toContainText('can we rest here?'); await fits(page, 'q-sheet'); await shot(page, 'dm-q-sheet');
    await sheet.getByRole('button', { name: 'Done' }).click(); await until(page, () => window.__pdTable.view().game.reqs.length === 0); await expect(waiting).toHaveCount(1, { timeout: 8000 }); await closeSheet(page);   // back on the menu, with what still waits
    await expect(badge).toHaveText('1'); await same('after');
    expect(errors).toEqual([]);
  });
}
