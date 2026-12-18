// Characters spike, stage 8 (pure part): starting scores, leanings, random picks. Node only.
import { test, expect } from '@playwright/test';
import * as K from '../src/creator.js';
import * as C from '../src/characters.js';
const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;

test('@quick point buy costs follow the 5e table and stop at 27', async () => {
  expect(K.pointBuyCost({ a: 8, b: 8, c: 8 })).toBe(0); expect(K.pointBuyCost({ a: 15, b: 15, c: 15 })).toBe(27); expect(K.pointBuyOk({ a: 15, b: 15, c: 15, d: 8 })).toBe(true); expect(K.pointBuyOk({ a: 15, b: 15, c: 15, d: 9 })).toBe(false);
  expect(K.pointBuyCost({ a: 16 })).toBeNull(); expect(K.pointBuyCost({ a: 7 })).toBeNull();
  expect(K.pointBuyOk(Object.fromEntries(C.ABILITIES.map((a, i) => [a, [15, 15, 15, 8, 8, 8][i]])))).toBe(true);
});

test('@quick the dice rule follows the leaning, and a roll keeps the best three', async () => {
  const lean = K.LEANINGS.brute;
  expect(K.diceRule(lean, 'str').notation).toBe('5d6kh3'); expect(K.diceRule(lean, 'dex').notation).toBe('4d6kh3'); expect(K.diceRule(lean, 'int').notation).toBe('3d6');
  const r = K.rollScore(() => 0.99, { count: 5, keep: 3 }); expect(r.dice).toEqual([6, 6, 6, 6, 6]); expect(r.total).toBe(18);
  const seq = [0, .2, .4, .6, .8], k = (() => { let i = 0; return () => seq[i++ % 5]; })(); const s = K.rollScore(k, { count: 5, keep: 3 }); expect(s.dice).toEqual([1, 2, 3, 4, 5]); expect(s.kept).toEqual([5, 4, 3]); expect(s.total).toBe(12);
  // favoured abilities average higher than against ones
  const avg = (rule, n = 400) => { const r = seeded(11); let t = 0; for (let i = 0; i < n; i++) t += K.rollScore(r, rule).total; return t / n; };
  expect(avg(K.diceRule(lean, 'str'))).toBeGreaterThan(avg(K.diceRule(lean, 'dex'))); expect(avg(K.diceRule(lean, 'dex'))).toBeGreaterThan(avg(K.diceRule(lean, 'int')));
});

test('@quick the alignment pick leans but never excludes; the standard array follows the leaning', async () => {
  const count = lean => { const r = seeded(3), n = {}; for (let i = 0; i < 3000; i++) { const a = K.pickAlignment(r, lean); n[a] = (n[a] || 0) + 1; } return n; };
  const pal = count(K.LEANINGS.paladin), sneak = count(K.LEANINGS.sneak);
  expect(pal.lg).toBeGreaterThan(pal.ce * 3); expect(sneak.ce).toBeGreaterThan(sneak.lg); for (const a of C.ALIGNMENTS) { expect(pal[a]).toBeGreaterThan(0); expect(sneak[a]).toBeGreaterThan(0); }
  const arr = K.arrayByLeaning(K.LEANINGS.brute, C.ABILITIES); expect(arr.str).toBe(15); expect(arr.con).toBe(14); expect(arr.int).toBe(8); expect(Object.values(arr).sort((a, b) => b - a)).toEqual(K.STANDARD_ARRAY);
});

test('@quick a quick character is whole, follows the class rules, and is reproducible from a seed', async () => {
  const a = K.quickCharacter(seeded(21), { leaning: 'sneak' }), b = K.quickCharacter(seeded(21), { leaning: 'sneak' });
  expect(a.patch).toEqual(b.patch);
  for (let s = 1; s < 40; s++) {
    const { patch } = K.quickCharacter(seeded(s), { leaning: 'scholar' }), rules = C.classRules(patch.class);
    expect(rules).toBeTruthy(); expect(patch.hitDie).toBe(rules.die); expect(patch.proficient.saves).toEqual(rules.saves);
    const skills = Object.keys(patch.proficient.skills); expect(skills.length).toBe(rules.pick); if (rules.skills) for (const k of skills) expect(rules.skills).toContain(k);
    const ch = { ...C.newCharacter('t'), ...patch, id: 't' }; expect(C.normalizeCharacter(ch).dropped).toEqual([]); expect(patch.hp.max).toBe(Math.max(1, rules.die + C.modOf(ch, 'con')));
    expect(C.proficiencyReport(rules, patch.proficient.skills, patch.proficient.saves).problems).toEqual([]);
  }
  const fixed = K.quickCharacter(seeded(2), { scores: Object.fromEntries(C.ABILITIES.map((x, i) => [x, K.STANDARD_ARRAY[i]])), name: 'Fixed' }); expect(fixed.patch.name).toBe('Fixed'); expect(fixed.patch.stats.str.base).toBe(15); expect(fixed.rolled).toBeNull();
});

test('@quick the toy rules system gets its own random picks', async () => {
  C.enableDebugSystems();
  try { for (let s = 1; s < 10; s++) { const { patch } = K.quickCharacter(seeded(s), { system: 'toy' }); expect(patch.class).toBe('Tinker'); expect(['Gnome', 'Robot']).toContain(patch.species); expect(patch.hp.max).toBeGreaterThan(0); } } finally { delete C.SHEETS.toy; }
});

import { test as utest, expect as uexpect } from './helpers/app.mjs';
async function openCreator(page, app, seed = 6) {
  await app.open({ seed });
  await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); });
  await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]'); await page.click('#charlist .ch-top .btn.pri');
}
const chars = page => page.evaluate(() => window.__pd.charOps.list().map(c => ({ ...c })));

utest('+ Add character opens the creator; Fill it all in rolls scores and names; Create makes a whole character with a creation line in its log', async ({ app, page }) => {
  await openCreator(page, app);
  await page.selectOption('#chcrlean', 'brute'); await page.click('#chcrall-in');
  await uexpect(page.locator('#chcrscores .ch-scorerow')).toHaveCount(6); await uexpect(page.locator('.ch-scorerow[data-ab="str"] .ch-rule')).toHaveText('5d6, keep the best 3'); await uexpect(page.locator('.ch-scorerow[data-ab="int"] .ch-rule')).toHaveText('3d6');
  await page.click('#chcrfinish');
  const [c] = await chars(page); uexpect(c.name.length).toBeGreaterThan(1); uexpect(c.class).toBeTruthy(); uexpect(c.hitDie).toBeGreaterThan(3); uexpect(c.hp.max).toBeGreaterThan(0); uexpect(Object.keys(c.proficient.skills).length).toBeGreaterThan(0); uexpect(c.alignment).toBeTruthy();
  uexpect(c.log.at(-1).text).toMatch(/^Created: .*STR \d+ \(5d6kh3\)/); await uexpect(page.locator('#chhppill')).toBeVisible();
});

utest('a quick roll fills one score by the leaning rule and swap exchanges neighbours; Cancel removes the draft', async ({ app, page }) => {
  await openCreator(page, app);
  await page.selectOption('#chcrlean', 'sneak');
  await page.locator('.ch-scorerow[data-ab="dex"] [data-act="quick"]').click(); await page.locator('.ch-scorerow[data-ab="str"] [data-act="quick"]').click();
  const dex = await page.locator('.ch-scorerow[data-ab="dex"] .ch-sval').textContent(), str = await page.locator('.ch-scorerow[data-ab="str"] .ch-sval').textContent();
  await page.locator('.ch-scorerow[data-ab="str"] [title="Swap with the next ability"]').click();
  await uexpect(page.locator('.ch-scorerow[data-ab="dex"] .ch-sval')).toHaveText(str); await uexpect(page.locator('.ch-scorerow[data-ab="str"] .ch-sval')).toHaveText(dex);
  await page.click('#chcrfinish'); await uexpect(page.locator('#chcrscores')).toContainText('–'); await uexpect(page.locator('#charlist .ch-errs')).toContainText('a value');
  uexpect((await chars(page)).length).toBe(1);
  await page.click('.ch-bar .ch-back'); uexpect((await chars(page)).length).toBe(0); uexpect(Number(dex)).toBeGreaterThan(2);
});

utest('standard array: fill by leaning gives each value once; point buy stops at 27 points', async ({ app, page }) => {
  await openCreator(page, app);
  await page.selectOption('#chcrlean', 'scholar'); await page.click('#chcrmethods [data-m="array"]'); await page.click('#chcrarray');
  uexpect(await page.locator('.ch-scorerow select').evaluateAll(s => s.map(x => +x.value).sort((a, b) => b - a))).toEqual([15, 14, 13, 12, 10, 8]);
  await uexpect(page.locator('.ch-scorerow[data-ab="int"] select')).toHaveValue('15');
  await page.click('#chcrmethods [data-m="buy"]'); await uexpect(page.locator('#chcrscores')).toContainText('27 of 27 points left');
  for (let i = 0; i < 4; i++) await page.locator('.ch-scorerow[data-ab="str"] [data-act="plus"]').click();   // 8 to 12 costs 4... keep going to 15 (9)
  for (let i = 0; i < 3; i++) await page.locator('.ch-scorerow[data-ab="str"] [data-act="plus"]').click();
  await uexpect(page.locator('.ch-scorerow[data-ab="str"] .ch-sval')).toHaveText('15'); await uexpect(page.locator('#chcrscores')).toContainText('18 of 27 points left');
  for (const a of ['dex', 'con']) for (let i = 0; i < 7; i++) { const p = page.locator(`.ch-scorerow[data-ab="${a}"] [data-act="plus"]`); if (await p.isEnabled()) await p.click(); }
  await uexpect(page.locator('#chcrscores')).toContainText('0 of 27 points left'); await uexpect(page.locator('.ch-scorerow[data-ab="wis"] [data-act="plus"]')).toBeDisabled();
  await page.fill('#chcrname', 'Budget Bob'); await page.fill('#chcrclass', 'Fighter'); await page.click('#chcrfinish');
  const [c] = await chars(page); uexpect(c.name).toBe('Budget Bob'); uexpect(c.class).toBe('Fighter'); uexpect(c.hitDie).toBe(10); uexpect(c.stats.str.base).toBe(15);
});

utest('To the mat: the score dice rest on the mat, and the rolled total returns to the creator', async ({ app, page }) => {
  await openCreator(page, app, 8);
  await page.selectOption('#chcrlean', 'brute');
  await page.locator('.ch-scorerow[data-ab="str"] [data-act="mat"]').click();
  const r = await page.evaluate(() => { const pd = window.__pd; const n = pd.state.notation; pd.startRoll(false, false); pd.simRoll(); pd.settleRoll(); return n; });
  uexpect(r).toBe('5d6kh3');
  await uexpect(page.locator('.ch-scorerow[data-ab="str"] .ch-sval')).not.toHaveText('–', { timeout: 5000 });
  const v = +(await page.locator('.ch-scorerow[data-ab="str"] .ch-sval').textContent()); uexpect(v).toBeGreaterThanOrEqual(3); uexpect(v).toBeLessThanOrEqual(18);
});

utest('every option has a dice button: Edit fields and the alignment square', async ({ app, page }) => {
  await app.open({ seed: 12 });
  const id = await page.evaluate(() => { for (const c of [...window.__pd.charOps.list()]) window.__pd.charOps.remove(c.id); return window.__pd.charOps.create('Temp'); });
  await page.evaluate(i => window.__pd.chars.go('edit', i), id); await page.click('#bagbtn'); await page.click('#sheettabs button[data-tab="characters"]');
  for (const f of ['chname', 'chspecies', 'chclass', 'chbackground']) await page.click(`#${f}-dice`);
  for (const f of ['chname', 'chspecies', 'chclass', 'chbackground']) uexpect((await page.inputValue('#' + f)).length).toBeGreaterThan(1);
  await uexpect(page.locator('#chhd')).not.toHaveValue('');   // a random standard class set the hit die
  await page.evaluate(i => window.__pd.chars.go('sheet', i), id); await page.click('.ch-subtab[data-sub="log"]'); await page.click('#chnotesbox > summary'); await page.click('#chalignrnd');
  uexpect(await page.evaluate(i => window.__pd.charOps.find(i).alignment, id)).toMatch(/^(lg|ng|cg|ln|n|cn|le|ne|ce)$/);
});

utest('the creator asks for Armor class and has a Standard rules switch (PD-142.14.5.1.12)', async ({ app, page }) => {
  await openCreator(page, app);
  await page.click('#chcrall-in'); await page.fill('#chcrac', '16'); await page.uncheck('#chcrrules'); await page.click('#chcrfinish');
  const [c] = await chars(page); uexpect(c.ac).toBe(16); uexpect(c.freeform).toBe(true);
});

utest('each score method explains itself in the creator (PD-142.14.49)', async ({ app, page }) => {
  await openCreator(page, app);
  const hint = page.locator('#chcrmethods + .ch-hint');
  await uexpect(hint).toContainText('4d6');
  await page.click('#chcrmethods [data-m="array"]'); await uexpect(hint).toContainText('15, 14, 13, 12, 10, 8');
  await page.click('#chcrmethods [data-m="buy"]'); await uexpect(hint).toContainText('27 points');
  await page.click('#chcrmethods [data-m="type"]'); await uexpect(hint).toContainText('Edit');
});

import * as D from '../src/dmkit.js';
test('@quick conditions give advisory lines for the matching roll tags only (.40)', async () => {
  expect(D.conditionAdvice(['Poisoned'], ['attack'])).toEqual(['Poisoned: disadvantage on attack rolls (advisory)']);
  expect(D.conditionAdvice(['Frightened'], ['check'])[0]).toMatch(/ability checks while the source of fear/);
  expect(D.conditionAdvice(['Prone'], ['check'])).toEqual([]); expect(D.conditionAdvice([], ['attack'])).toEqual([]);
  expect(D.conditionAdvice(['Paralyzed'], ['save'])[0]).toMatch(/fails Strength and Dexterity/);
});
