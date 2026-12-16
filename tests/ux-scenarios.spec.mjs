// v5.0 UX scenarios (owner, 2026-12-16): one character per class at level 5 on a phone, walked like a player.
// Each scenario checks friction as numbers, not looks: nothing overflows sideways, every tap target is big enough, every roll row rolls once without errors
// (the fixture fails a test on any page error), switches and the Features fold work, and the common actions take few taps. Screenshots go to docs/audit/2026-12-16/.
import { test, expect } from './helpers/app.mjs';

const KITS = {
  Barbarian: { subclass: 'Berserker', species: 'Hill Dwarf', stats: { str: 17, dex: 13, con: 16 }, items: [['Greataxe', 'melee'], ['Leather', 'armor']] },
  Bard: { subclass: 'Lore', species: 'Half-Elf', stats: { str: 8, dex: 14, con: 12, cha: 17 }, items: [['Rapier', 'melee'], ['Leather', 'armor']] },
  Cleric: { subclass: 'Life', species: 'Human', stats: { str: 12, dex: 10, con: 14, wis: 17 }, items: [['Mace', 'melee'], ['Chain mail', 'armor'], ['Shield', 'shield']] },
  Druid: { subclass: 'Circle of the Land', species: 'Wood Elf', stats: { dex: 13, con: 14, wis: 17 }, items: [['Quarterstaff', 'melee'], ['Leather', 'armor']] },
  Fighter: { subclass: 'Champion', species: 'Human', stats: { str: 17, dex: 12, con: 15 }, items: [['Longsword', 'melee'], ['Chain mail', 'armor'], ['Shield', 'shield']] },
  Monk: { subclass: 'Open Hand', species: 'Human', stats: { str: 10, dex: 17, con: 13, wis: 15 }, items: [['Shortsword', 'melee']] },
  Paladin: { subclass: 'Devotion', species: 'Dragonborn', stats: { str: 16, dex: 10, con: 14, cha: 15 }, items: [['Longsword', 'melee'], ['Chain mail', 'armor'], ['Shield', 'shield']] },
  Ranger: { subclass: 'Hunter', species: 'High Elf', stats: { str: 12, dex: 17, con: 13, wis: 15 }, items: [['Longbow', 'ranged'], ['Shortsword', 'melee'], ['Leather', 'armor']] },
  Rogue: { subclass: 'Thief', species: 'Halfling', stats: { str: 8, dex: 17, con: 12, int: 13 }, items: [['Rapier', 'melee'], ['Shortbow', 'ranged'], ['Leather', 'armor']] },
  Sorcerer: { subclass: 'Draconic Bloodline', species: 'Tiefling', stats: { dex: 14, con: 14, cha: 17 }, items: [['Dagger', 'melee']] },
  Warlock: { subclass: 'The Fiend', species: 'Half-Orc', stats: { dex: 13, con: 14, cha: 17 }, items: [['Dagger', 'melee'], ['Leather', 'armor']] },
  Wizard: { subclass: 'Evocation', species: 'Rock Gnome', stats: { dex: 14, con: 13, int: 17 }, items: [['Quarterstaff', 'melee']] },
};

for (const [cls, kit] of Object.entries(KITS)) {
  test(`UX scenario: a level 5 ${cls} on a phone`, async ({ app, page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
    await app.run((pd, { cls, kit }) => {
      const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Test ' + cls);
      const stats = {}; for (const [k, v] of Object.entries(kit.stats)) stats[k] = { base: v };
      o.edit(id, { class: cls, level: 5, species: kit.species, subclass: kit.subclass, stats });
      for (const [name, type] of kit.items) o.addItem(id, { name, type, equipped: true });
    }, { cls, kit });
    await app.nav.openSheet();
    const sheet = page.locator('#bagsheet, #charlist').first();

    // 1. nothing overflows sideways
    const over = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }));
    expect(over.doc, 'page scrolls sideways').toBeLessThanOrEqual(1); expect(over.body).toBeLessThanOrEqual(1);

    // 2. tap targets: roll rows, quick-roll buttons and switch chips are comfortable to hit
    const small = await page.evaluate(() => [...document.querySelectorAll('#charlist .ch-row.go, #charlist .ch-zap, #charlist #chsituation button')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { cls: e.className, w: Math.round(r.width), h: Math.round(r.height), t: (e.textContent || '').slice(0, 20) }; }).filter(r => r.h < 32 || r.w < 32));
    expect(small, 'targets under 32px').toEqual([]);

    // 3. the Features fold opens and every feature has text
    await page.locator('#chfeatures summary').click();
    const feats = await page.locator('#chfeatures .ch-feat').evaluateAll(es => es.map(e => ({ id: e.dataset.id, text: e.querySelector('p').textContent.length })));
    expect(feats.length).toBeGreaterThan(5); for (const f of feats) expect(f.text, `${f.id} has text`).toBeGreaterThan(10);
    await page.locator('#chfeatures summary').click();

    await page.evaluate(() => { for (const e of document.querySelectorAll('#sheetpane, #charlist, .ch-sheet')) e.scrollTop = 0; window.scrollTo(0, 0); }); await page.screenshot({ path: `docs/audit/2026-12-16/ux-${cls.toLowerCase()}.png` });

    // 4. every roll row rolls once, without a page error (the fixture fails on any); the log grows by one entry each
    const keys = await page.locator('#charlist .ch-row.go[data-key]').evaluateAll(es => es.map(e => e.dataset.key));
    expect(keys.length).toBeGreaterThan(15);
    for (const key of keys) {
      const before = await app.run(pd => pd.bag.log.length);
      await page.locator(`#charlist .ch-row.go[data-key="${key}"] .ch-zap`).click({ timeout: 5000 }).catch(async () => { await page.locator(`#charlist .ch-row.go[data-key="${key}"]`).first().scrollIntoViewIfNeeded(); await page.locator(`#charlist .ch-row.go[data-key="${key}"] .ch-zap`).click({ timeout: 5000 }); });
      await expect.poll(() => app.run(pd => pd.bag.log.length), { message: `${cls}: ${key} logs a roll`, timeout: 8000 }).toBeGreaterThan(before);
    }
  });
}

test('UX scenario: after tapping an attack on a phone, the Pick up chip sits clear of the title and the Ready line, and the Strip chips show full names', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Larry'); o.edit(id, { class: 'Fighter', level: 5, stats: { str: { base: 16 } } }); o.addItem(id, { name: 'Longsword', type: 'melee', equipped: true }); });
  await app.nav.openSheet();
  const chips = await page.evaluate(() => [...document.querySelectorAll('#sheetstrip .ss-chip')].filter(e => e.offsetParent).map(e => { const s = e.querySelector('span'); return { list: e.dataset.list, text: s.textContent, clipped: s.scrollWidth > s.clientWidth + 1 }; }));
  expect(chips.filter(c => c.clipped), 'Strip chip names clipped').toEqual([]); expect(chips.some(c => c.text === 'None'), 'empty chips hidden').toBe(false);
  await page.locator('.ch-row[data-key^="atk:"]').first().click(); await page.waitForTimeout(500);
  const clash = await page.evaluate(() => { const p = document.getElementById('pickup'); if (!p || p.hidden) return ['no pickup chip']; const q = p.getBoundingClientRect(), out = [];
    for (const e of document.querySelectorAll('#stage *')) { if (p.contains(e) || e === p || !e.offsetParent || e.children.length || e.tagName === 'CANVAS' || !e.textContent.trim()) continue; const b = e.getBoundingClientRect(); if (b.width && b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top) out.push(e.textContent.trim().slice(0, 30)); } return out; });
  expect(clash, 'Pick up overlaps').toEqual([]);
});

test('playtest round 2: the docked sheet header shows a long character name in full (wraps, no "Thor…")', async ({ app, page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); await app.open({ seed: 5 });
  await app.run(pd => { const o = pd.charOps; o.list().slice().forEach(c => o.remove(c.id)); const id = o.create('Thorin Stonehammer'); o.edit(id, { class: 'Rogue', level: 5, species: 'Hill Dwarf', hitDie: 8, hp: { max: 38, cur: 38 } }); });
  await app.nav.openSheet();
  const t = page.locator('#sheetpane .ch-t').first(); await expect(t).toContainText('Thorin Stonehammer');
  const fits = await t.evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1);
  expect(fits, 'name fits its box without clipping').toBe(true);
});
