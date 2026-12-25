// Lane C (docs/design/first-settling.md, rule-sets.md): what a character card shows, what a public card must not, the sheet, and a second rule set.
import { test, expect } from './helpers/app.mjs';
import { until } from './helpers/table.mjs';

const PLAY = '/index.html?tablenet=loopback&libs=local';
const ready = p => p.waitForFunction(() => window.__ready === true && window.__pdTable, null, { timeout: 30000 });
const open = async (page, q = '&seed=3') => { await page.setViewportSize({ width: 390, height: 780 }); await page.goto(PLAY + q); await ready(page); };
const toList = page => page.locator('#tabledrawer .startscreen').getByRole('button', { name: /Characters/ }).click();
/** The five hard cases; resolves with their ids. */
const five = page => page.evaluate(async () => {
  const pd = window.__pd, mk = async (cls, level, species, patch) => { const id = await pd.randomCharacter({ class: cls, level }); pd.charOps.edit(id, { species, ...patch }); return id; };
  const long = await mk('Cleric', 3, 'Halfling', { name: 'Bartholomew Thistlewood-Featherstonehaugh', xp: 900 });
  const four = await mk('Barbarian', 5, 'Half-Orc', { name: 'Grum', conditions: ['Prone', 'Poisoned', 'Frightened', 'Grappled'], xp: 14000 });
  pd.charOps.hp(four, 'damage', 30);
  const fighter = await mk('Fighter', 1, 'Dwarf', { name: 'Brannoch', xp: 0 });
  const wizard = await mk('Wizard', 9, 'High Elf', { name: 'Ysolde Vane', xp: 48000 });
  pd.charOps.setSlotsUsed(wizard, 1, 2);
  const dead = await mk('Rogue', 4, 'Human', { name: 'Sable' }); pd.charOps.edit(dead, { hp: { max: 30, cur: 0 }, death: { s: 0, f: 3 } });
  pd.save(); return { long, four, fighter, wizard, dead };
});
/** Nothing sideways, and on `sel`: text of 14 px or more, buttons of 44 px or more. */
async function tidy(page, sel, name, widths = [320, 390, 1280]) {
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 780 }); await page.waitForTimeout(250);
    await page.screenshot({ path: `test-results/shots/cards-${name}-${w}.png` });
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#tabledrawer, #charlist, .chc, .shd, .sbody')].filter(n => n.offsetParent).map(n => n.scrollWidth - n.clientWidth))), `${name} ${w} sideways`).toBeLessThanOrEqual(1);
    expect(await page.evaluate(sel => {
      const bad = [];
      for (const root of document.querySelectorAll(sel)) for (const n of [root, ...root.querySelectorAll('*')]) {
        if (!n.getClientRects().length || n.closest('svg, [hidden]')) continue;
        if ([...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 14) bad.push(`text ${n.className} ${n.textContent.slice(0, 20)}`);
        if (n.tagName === 'BUTTON' && n.getBoundingClientRect().height < 43.5) bad.push(`target ${n.className} ${n.textContent.slice(0, 20)}`);
      }
      return bad.slice(0, 10);
    }, sel), `${name} ${w}`).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 780 });
}

test('a card for each hard case: a long name, four conditions, a fighter with no spells, a wizard, a dead rogue', async ({ app, page }) => {
  await open(page); const ids = await five(page); await toList(page);
  const card = id => page.locator(`#charlist .chc[data-cid="${id}"]`), fact = (id, f) => card(id).locator(`[data-fact="${f}"] dd`);
  await expect(card(ids.long).locator('.chc-name')).toHaveText('Bartholomew Thistlewood-Featherstonehaugh');
  await expect(card(ids.long).locator('.chc-sub')).toHaveText('Level 3 Halfling Cleric');
  await expect(card(ids.long).locator('.chc-slot i')).toHaveCount(6);
  await expect(card(ids.long).locator('.chc-xp')).toHaveText('1800 XP to level 4');
  await expect(card(ids.four).locator('.chc-conds span')).toHaveText(['Prone', 'Poisoned', 'Frightened', 'Grappled']);
  await expect(card(ids.four).locator('.chc-tag')).toContainText(['Level up']);
  await expect(card(ids.four).locator('.chc-xp')).toHaveCount(0);
  await expect(card(ids.four).locator('.chc-hp')).toHaveAttribute('data-tone', 'half');
  await expect(card(ids.fighter).locator('.chc-slots, .chc-conds')).toHaveCount(0);
  await expect(card(ids.fighter).locator('.chc-atk')).toHaveText(/^\S.* \+\d+, \d+d\d+/);
  await expect(card(ids.fighter).locator('.chc-tags')).toHaveText('1 choice to make');
  await expect(card(ids.wizard).locator('.chc-slot')).toHaveCount(5); await expect(card(ids.wizard).locator('.chc-slot i:not(.on)')).toHaveCount(2);
  await expect(card(ids.wizard).locator('.chc-atk')).toContainText('Fire Bolt');
  // the numbers are the rules' own
  const want = await page.evaluate(async id => { const c = window.__pd.charOps.find(id), { passivePerception, initiativeBonus, signed } = await import('./src/characters.js'); return { ...window.__pd.defenseOf(id), pp: passivePerception(c), init: signed(initiativeBonus(c)) }; }, ids.wizard);
  await expect(fact(ids.wizard, 'ac')).toHaveText(String(want.ac)); await expect(fact(ids.wizard, 'speed')).toHaveText(String(want.speed)); await expect(fact(ids.wizard, 'init')).toHaveText(want.init); await expect(fact(ids.wizard, 'passive')).toHaveText(String(want.pp));
  // the dead come last, keep their tag and show nothing to play with
  await expect(page.locator('#charlist .chc').last()).toHaveAttribute('data-cid', ids.dead);
  await expect(card(ids.dead).locator('.chc-name')).toHaveText(/^Sable \(.+\)$/); await expect(card(ids.dead)).toHaveClass(/fallen/);
  await expect(card(ids.dead).locator('.chc-hp, .chc-stats, .chc-atk, .chc-tags')).toHaveCount(0);
  await tidy(page, '#charlist .chc', 'list');
  // a tap on the card opens the sheet; a temporary character is not in the list
  await card(ids.wizard).click(); await expect(page.locator('#charpaneltitle')).toHaveText('Ysolde Vane');
  await page.evaluate(async () => { const id = await window.__pd.randomCharacter({ class: 'Bard', level: 1, temporary: { room: 'x', at: Date.now(), since: 0 } }); window.__temp = id; });
  await page.locator('#charlist .ch-back').click(); await expect(page.locator('#charlist .chc')).toHaveCount(5);
  // more than four living: one line and a bar each
  await page.evaluate(async () => { await window.__pd.randomCharacter({ class: 'Bard', level: 2 }); });
  await page.locator('#charback').click(); await toList(page);
  await expect(page.locator('#charlist .chc.small')).toHaveCount(6); await expect(card(ids.four).locator('.chc-hpn')).toHaveText('20/50'); await expect(card(ids.four).locator('.chc-conds span')).toHaveCount(4);
  await tidy(page, '#charlist .chc', 'small');
});

test('a public card shows what it was given and nothing else; actions say why they are off', async ({ app, page }) => {
  await open(page); const ids = await five(page);
  const got = await page.evaluate(async id => {
    const { publicCard } = await import('./src/game/charcard.js');
    const bare = publicCard({ cid: id, name: 'Ysolde Vane', species: 'High Elf', cls: 'Wizard', level: 9, ac: null, hp: null, conds: [], pp: null, speed: null, init: null });
    const full = publicCard({ cid: id, name: 'Ysolde Vane', species: 'High Elf', cls: 'Wizard', level: 9, ac: 11, hp: { cur: 5, max: 56 }, conds: ['Prone'], pp: 15, speed: 30, init: 1 }, { actions: [{ label: 'Swap', disabled: true, why: 'Not during a fight' }] });
    document.body.append(bare, full);
    const of = n => ({ text: n.textContent, extra: n.querySelectorAll('.chc-atk, .chc-slots, .chc-xp, .chc-tags').length, facts: [...n.querySelectorAll('[data-fact]')].map(x => x.textContent), off: [...n.querySelectorAll('.chc-acts button')].map(b => b.disabled), why: n.querySelector('.chc-why')?.textContent });
    const r = [of(bare), of(full)]; bare.remove(); full.remove(); return r;
  }, ids.wizard);
  expect(got[0]).toEqual({ text: 'Ysolde VaneLevel 9 High Elf Wizard', extra: 0, facts: [], off: [], why: undefined });
  expect(got[1].extra).toBe(0); expect(got[1].facts).toEqual(['11AC', '30Speed', '+1Init', '15Passive']); expect(got[1].off).toEqual([true]); expect(got[1].why).toBe('Not during a fight');
});

test('the sheet: one HP, tabs early and staying in view, damage and heal', async ({ app, page }) => {
  await open(page); const ids = await five(page); await toList(page);
  for (const id of [ids.four, ids.wizard, ids.long]) {
    await page.evaluate(id => window.__pd.showSheet(id), id);
    const tabs = page.locator('#charlist .ch-subtabs'); await expect(tabs).toBeVisible();
    await page.evaluate(() => { document.getElementById('charlist').scrollTop = 0; });
    expect((await tabs.boundingBox()).y + (await tabs.boundingBox()).height, 'tabs within the first 60%').toBeLessThanOrEqual(0.6 * 780);
    await expect(page.locator('#chhppill')).toBeVisible(); await expect(page.locator('#charlist .ch-q.hp, #charlist .chc-hp')).toHaveCount(0); await expect(page.locator('#charlist .shp')).toHaveCount(1);
    await page.evaluate(() => { const n = document.getElementById('charlist'); n.scrollTop = n.scrollHeight; });
    await expect(tabs).toBeInViewport(); expect((await tabs.boundingBox()).y).toBeLessThan(80);
  }
  await page.evaluate(id => window.__pd.showSheet(id), ids.four);
  const hp = page.locator('#chhppill'), amount = page.locator('#chamt');
  await expect(hp).toContainText('HP 20 / 50');
  await hp.click(); await amount.fill('7'); await page.getByRole('button', { name: 'Damage', exact: true }).click(); await expect(hp).toContainText('HP 13 / 50');
  await amount.fill('4'); await page.getByRole('button', { name: 'Heal', exact: true }).click(); await expect(hp).toContainText('HP 17 / 50');
  await page.locator('#chhpundo button').click(); await expect(hp).toContainText('HP 13 / 50');
  await tidy(page, '#charpanel .cphead, #charpanel .shd', 'sheet');
});

test('everything Pretty Dice\'s sheet does is reachable in the game', async ({ app, page }) => {
  test.setTimeout(150000);
  await open(page); const ids = await five(page); await toList(page);
  const show = id => page.evaluate(id => window.__pd.showSheet(id), id), of = id => page.evaluate(id => window.__pd.charOps.find(id), id);
  const list = page.locator('#charlist'), tab = k => list.locator(`.ch-subtab[data-sub="${k}"]`), back = () => list.locator('.ch-bar .ch-back').click();
  await show(ids.wizard);
  // Sheet tab: attacks roll, initiative and skills roll, what gets used up
  await list.locator('.atk button').first().click(); await expect(page.locator('#playroll .tot')).toHaveText(/^\d+$/);
  await page.locator('#playroll').click();
  await list.locator('.ch-row[data-key="init"]').click(); await expect(page.locator('#playroll')).toBeVisible(); await page.locator('#playroll').click();
  await list.locator('#chjump [data-jump="skill"]').click(); await expect(list.locator('.ch-row[data-key="skill:stealth"]')).toBeVisible();
  await list.locator('.ch-pip[aria-label^="Level 2 slot 1"]').click(); expect((await of(ids.wizard)).slots.used['2']).toBe(1);
  await list.locator('[data-pool="arcanerecovery"] .ch-pip').click(); expect((await of(ids.wizard)).pools.arcanerecovery).toBe(1);
  // situation, features, conditions
  await list.locator('[data-sit="adv"]').click(); expect((await of(ids.wizard)).active.adv).toBe(true);
  await list.locator('#chfeatures summary').click(); await expect(list.locator('#chfeatures .ch-feat').first()).toBeVisible();
  await list.locator('#chcondmore').click(); await list.locator('#chcondpal [data-cond="Blinded"]').click(); expect((await of(ids.wizard)).conditions).toEqual(['Blinded']);
  await list.locator('#chconds [data-cond="Blinded"]').click(); expect((await of(ids.wizard)).conditions || []).toEqual([]);
  // rests
  await list.locator('#chshort').click(); await list.getByRole('button', { name: 'Take a short rest' }).click();
  await list.locator('#chlong').click(); await list.getByRole('button', { name: 'Take a long rest' }).click(); expect((await of(ids.wizard)).slots?.used?.['2'] || 0).toBe(0);
  // spells: the list, a description, a cast
  await tab('spells').click(); await expect(list.locator('.ch-spell').first()).toBeVisible(); await list.locator('.ch-spellname').first().click(); await expect(list.locator('.ch-spelltext').first()).toBeVisible();
  await list.locator('#chspelladd').click(); await expect(list.locator('#chspellq')).toBeVisible();
  // items: one is added, the purse is there
  await tab('items').click(); const had = (await of(ids.wizard)).items.length;
  await list.locator('#chitemadd').click(); await list.locator('.ch-iform input[type=text]').first().fill('Rope'); await list.locator('.ch-iform').getByRole('button', { name: 'Save' }).click(); expect((await of(ids.wizard)).items.length).toBe(had + 1);
  await expect(list.locator('#chpurse')).toBeVisible();
  // notes and log
  await tab('log').click(); await list.locator('#chevtext').fill('Met a ferryman'); await list.locator('#chevadd').click(); await expect(list.locator('#chloglist')).toContainText('Met a ferryman');
  await list.locator('#chnotesbox summary').click(); await list.locator('#chnotes').fill('Owes him a coin'); await list.locator('#chnotes').blur(); expect((await of(ids.wizard)).notes).toBe('Owes him a coin');
  // edit
  await list.locator('.ch-bar .btn', { hasText: 'Edit' }).click(); await list.locator('#chname').fill('Ysolde the Grey'); await list.locator('.ch-acts').last().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#charpaneltitle')).toHaveText('Ysolde the Grey');
  // level up, from the XP tile
  await show(ids.four); await list.locator('#chxppill').click(); await list.getByRole('button', { name: 'Level up…' }).click(); await list.locator('#chlvavg').click(); await list.getByRole('button', { name: 'Apply level 6' }).click();
  await expect.poll(async () => (await of(ids.four)).level).toBe(6);
  // switch character
  await page.locator('#chchooser').selectOption(ids.long); await expect(page.locator('#charpaneltitle')).toHaveText(/^Bartholomew/);
  await page.locator('#chchooser').selectOption('__bag'); await expect(list.locator('.chc').first()).toBeVisible();
  // death saves
  await show(ids.fighter); await list.locator('#chhppill').click(); await page.locator('#chamt').fill('0'); await list.getByRole('button', { name: 'Set', exact: true }).click();
  await expect(list.locator('#chdeath')).toBeVisible(); await list.locator('#chdeath .ch-dpips[data-k="s"] .ch-dpip[data-n="1"]').click(); expect((await of(ids.fighter)).death.s).toBe(1);
  await expect(list.locator('.shpnote')).toHaveText('1 success, 0 failures');
  await list.locator('#chdeath .ch-row[data-key="death"] .ch-zap').click(); await expect(page.locator('#playroll')).toBeVisible(); await page.locator('#playroll').click();
  // delete, with a way back
  await show(ids.long); await list.locator('.ch-bar .btn', { hasText: 'Edit' }).click(); await list.locator('.ch-acts-top .danger').click(); await list.locator('#chdelgo').click();
  expect(await of(ids.long)).toBeFalsy(); await page.locator('#undotoast button', { hasText: 'Undo' }).click(); await expect.poll(async () => !!(await of(ids.long))).toBe(true);
  await back(); await expect(list.locator('.chc').first()).toBeVisible();
});

test('another rule set: its own facts, no AC, no slots; one this version does not know is shown and left alone', async ({ app, page }) => {
  await open(page);
  const stored = () => page.evaluate(async () => { const { BAG_KEY } = await import('./src/bagsync.js'); return (JSON.parse(localStorage.getItem(BAG_KEY)) || { characters: [] }).characters.find(c => c.id === 'kyra'); });
  const kyra = { id: 'kyra', name: 'Kyra', system: 'pathfinder', level: 25, hp: { max: 40, cur: 12 }, proficient: { skills: { occultism: 4 } } };
  await page.evaluate(async kyra => { const { enableDebugSystems } = await import('./src/characters.js'); enableDebugSystems(); const pd = window.__pd;
    const id = pd.charOps.create('Cog', 'toy'); pd.charOps.edit(id, { class: 'Tinker', species: 'Robot', hp: { max: 8, cur: 8 } }); window.__cog = id; pd.bag.characters.push(structuredClone(kyra)); pd.save(); }, kyra);
  await toList(page);
  const cog = page.locator('#charlist .chc').filter({ hasText: 'Cog' }), other = page.locator('#charlist .chc[data-cid="kyra"]');
  await expect(cog.locator('.chc-sub')).toHaveText('Rank 1 Robot Tinker'); await expect(cog.locator('[data-fact] dt')).toHaveText(['Init', 'Hauling', 'Hiding']);
  await expect(cog.locator('.chc-slots, .chc-atk')).toHaveCount(0); await expect(cog.locator('.chc-xp')).toHaveText('100 marks to rank 2');
  await expect(other).toContainText('Rules not known here'); await expect(other.locator('.chc-hpn, .chc-hp b')).toHaveText('12'); await expect(other.locator('.chc-stats, .chc-open, .chc-sub')).toHaveCount(0);
  await tidy(page, '#charlist .chc', 'rules');
  await cog.click(); await expect(page.locator('#charlist .shd .stile small')).toHaveText(['Init', 'Hauling', 'Hiding', 'of 100']); await expect(page.locator('#chf-ac, #chslots')).toHaveCount(0);
  await tidy(page, '#charpanel .shd', 'toy-sheet');
  await page.evaluate(() => window.__pd.showSheet('kyra')); await expect(page.locator('#charlist .chc')).toContainText('Rules not known here'); await expect(page.locator('#charlist .shd, #charlist .ch-subtab')).toHaveCount(0);
  await page.evaluate(() => window.__pd.save()); expect(await stored()).toEqual(kyra);
  await page.reload(); await ready(page); await page.evaluate(() => window.__pd.save()); expect(await stored()).toEqual(kyra);
  // many facts with long words still make rows
  const cols = await page.evaluate(async () => { const { factGrid } = await import('./src/game/charcard.js');
    const of = list => factGrid(list).style.getPropertyValue('--n'), f = short => ({ id: short, short, label: short, value: '1' });
    return [of([f('AC')]), of(Array.from({ length: 6 }, (_, i) => f('a' + i))), of(Array.from({ length: 9 }, (_, i) => f('b' + i))), of([f('Fortitude save'), f('Reflex'), f('Will')])]; });
  expect(cols).toEqual(['1', '3', '4', '2']);
});

test('the member\'s card at the table: the sheet where this device holds it, else only the public card', async ({ app, page }) => {
  test.setTimeout(120000); await open(page, '&seed=5');
  await page.locator('#tabledrawer .startscreen').getByRole('button', { name: /New game/ }).click(); await page.locator('.gflow').getByRole('button', { name: /Just me/ }).click();
  const crew = page.locator('#tabledrawer .pscreen'); await crew.locator('[data-fill]').click(); await until(page, () => Object.keys(window.__pdTable.view().game.cards).length === 4);
  await crew.getByRole('button', { name: 'Next: set the scene' }).click();
  const scene = page.locator('#tabledrawer [data-key="sceneroll"]');
  await scene.locator('[data-rollall]').click(); await scene.locator('[data-begin]').click(); await until(page, () => !!window.__pdTable.view().game.enc);
  const mem = await page.locator('#tabledrawer [data-partyrow] [data-mem]').first().getAttribute('data-mem'), cell = page.locator(`#tabledrawer [data-partyrow] [data-mem="${mem}"]`), member = page.locator('#tabledrawer [data-sheet="member"] [data-member]'), x = page.locator('#tabledrawer .hsheet .sx');
  const cid = mem.slice(2);   // the tiles change places when a fight begins (MD-58)
  await cell.click(); await cell.click(); await expect(member.locator('.chc-atk')).toBeVisible(); await expect(member.getByRole('button', { name: 'Open sheet' })).toHaveAttribute('data-sheet', cid);
  await expect(member.getByRole('button', { name: /Damage or heal|HP/ }).first()).toBeVisible(); await expect(member.getByRole('button', { name: /Take over|Give back/ })).toBeVisible();
  await tidy(page, '#tabledrawer [data-sheet="member"] [data-member]', 'member', [320, 390]);
  await x.click(); await page.evaluate(cid => { window.__pd.charOps.remove(cid); window.__pdTable.emit('state'); }, cid);
  await cell.click(); if (!await member.isVisible()) await cell.click();
  await expect(member.locator('.chc')).toBeVisible(); await expect(member.locator('[data-fact="ac"]')).toBeVisible(); await expect(member.locator('.chc-atk, .chc-slots, .chc-xp, .chc-acts')).toHaveCount(0);
});
