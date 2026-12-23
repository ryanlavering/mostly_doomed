// PD-348 F11 in the drawer: the DM's own character examines a captive; the DM calls for a check, rolls, and tells what it shows.
import { test, expect } from './helpers/app.mjs';
import { randomIntoParty, createMap, openSheet, closeSheet } from './helpers/table.mjs';

test('Examine on a captive leads to a check, a result, and a fact the table can read', async ({ app, page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open({ query: 'tablenet=loopback&seed=11' });
  await page.evaluate(() => localStorage.setItem('pd.table.newbot', '0'));   // a person plays the character: a bot would roll its own check before the DM's button shows
  await app.nav.toPlay(); await page.click('#partybtn');
  await page.locator('#tabledrawer .startmenu').getByRole('button', { name: /Just me/ }).click();
  await page.waitForFunction(() => window.__pdTable.view().ready, null, { timeout: 8000 });
  await randomIntoParty(page);
  await createMap(page);
  await page.waitForFunction(() => !!window.__pdTable.view().game.map);
  await page.evaluate(() => {
    const t = window.__pdTable, g = t.view().game, c = Object.values(g.cards).find(x => !x.away);
    t.submit('g/place', { key: 'c:' + c.card.cid, x: 1, y: 1 });
    t.submit('g/loot', { id: 'cap', x: 2, y: 1, kind: 'npc', label: 'Odalys' });
    t.submit('g/enc', {});
  });
  await page.waitForFunction(() => { const g = window.__pdTable.view().game; return g.enc && g.loot.length === 1; });
  await openSheet(page, 'turns'); await page.locator('#tabledrawer [data-loot="cap"]').getByRole('button', { name: 'Examine' }).click(); await closeSheet(page);
  await expect(page.locator('#tabledrawer [data-exams] [data-exam="ask"]')).toContainText('looks over the captive Odalys');
  const lay = await page.evaluate(() => {   // run 7 friction 008: on a phone the menus lay over the sentence, cut to "Pe" and "DC"
    const row = document.querySelector('#tabledrawer [data-exam="ask"]'), box = e => e.getBoundingClientRect(), nm = box(row.querySelector('.nm')), card = box(row);
    const cx = document.createElement('canvas').getContext('2d');
    return { sels: [...row.querySelectorAll('select')].map(e => { const cs = getComputedStyle(e); cx.font = cs.font; const longest = Math.max(...[...e.options].map(o => cx.measureText(o.textContent).width)); return { below: box(e).top >= nm.bottom - 1, fits: box(e).width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) >= longest, inside: box(e).right <= card.right + 1 }; }),
      dcs: [...row.querySelector('select[aria-label="Check DC"]').options].map(o => +o.value) };
  });
  expect(lay.sels).toEqual([{ below: true, fits: true, inside: true }, { below: true, fits: true, inside: true }]);
  expect(await page.evaluate(() => { const c = s => getComputedStyle(document.querySelector(s)).color; return c('#tabledrawer [data-exam="ask"] .nm') === c('#tabledrawer'); })).toBe(true);   // table text is full strength: the dice picker's .card colour used to leak in and dim it
  expect(lay.dcs).toEqual([5, 8, 10, 12, 15, 18, 20, 25, 30]);
  await page.screenshot({ path: 'test-results/shots/exam-ask-390.png' });
  // what the DM picked survives a redraw caused by anyone else at the table (the drawer is rebuilt on every op; it used to fall back to Perception DC 12)
  await page.getByLabel('Check skill').selectOption('medicine'); await page.getByLabel('Check DC').selectOption('15');
  await page.evaluate(() => { const old = document.querySelector('#tabledrawer [data-exams]'); window.__pdTable.submit('g/elog', { text: 'someone else did something' }); window.__rebuilt = old !== document.querySelector('#tabledrawer [data-exams]'); });
  expect(await page.evaluate(() => window.__rebuilt)).toBe(true);
  expect(await page.getByLabel('Check skill').inputValue()).toBe('medicine'); expect(await page.getByLabel('Check DC').inputValue()).toBe('15');
  await page.locator('#tabledrawer [data-exams]').getByRole('button', { name: 'Call for check' }).click();
  await expect(page.locator('#tabledrawer [data-exams] [data-exam="roll"]')).toContainText('Medicine (DC 15)');
  await page.locator('#tabledrawer [data-exams]').getByRole('button', { name: 'Roll for them' }).click({ timeout: 1500 }).catch(() => {});   // a bot-played character rolls its own check, so the button may already be gone
  await page.waitForFunction(() => window.__pdTable.view().game.exams.some(x => x.st === 'pass' || x.st === 'fail'));
  const st = await page.evaluate(() => window.__pdTable.view().game.exams[0].st);
  if (st === 'pass') {
    await page.getByLabel('What they learn').fill('Wounded but alive');
    await page.locator('#tabledrawer [data-exams]').getByRole('button', { name: 'Tell them' }).click();
    await expect(page.locator('#tabledrawer [data-loot="cap"]')).toContainText('Wounded but alive');
  } else {
    await page.locator('#tabledrawer [data-exams]').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.locator('#tabledrawer [data-loot="cap"]')).toContainText('not looked over yet');
  }
});
