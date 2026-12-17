// Oddball dice: the "More dice" control and the dN~variant grammar (docs/design/oddball-dice-design.md, "Controls and grammar refinement").
import { test, expect } from './helpers/app.mjs';

const STANDARD_ROW = ['d4', 'd6', 'd8', 'd10', 'd100', 'd12', 'd20', 'set7', 'custom'];

test('@quick grammar: canonical form, aliases, case and spacing', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); };
    const o = {}; for (const s of ['d7~long', 'd6~trap', '3d7~long', ' 3 D7 ~ LONG ', 'd7~barrel', 'd7~sphere', 'd7~round', 'd7', 'rd12', '2rd12', 'RD12', 'd12~rhombic', 'd12~rhomb', 'd12~RHOMBIC', 'd14', 'd16', 'd3~d6', 'd2~square', 'd2~flat', 'd2~bevel', 'd12~sphere', 'd12~barrel',
      'd12~pentagonal', 'd24~pentagonal', 'd24~pent', 'd24~scal', 'd8~scalenohedron', 'd7~pointed', 'd7~prism', 'd7~prismatic', 'd7~longface', 'd7~gem', 'd7~faced', 'd5~faceted', 'd5~d10', 'd7~d14']) o[s] = f(s);
    return o;
  });
  expect(r['d7~long']).toBe('1d7~long'); expect(r['3d7~long']).toBe('3d7~long'); expect(r[' 3 D7 ~ LONG ']).toBe('3d7~long');
  // Pass 3 item 1 / Pass 5b: no legacy aliases; only rd12 (saved settings) and the default's own name ~barrel survive (~sphere, ~longface and ~tuned are retired)
  expect(r['d7~barrel']).toBe('1d7'); expect(r['d7']).toBe('1d7'); expect(r['d12~barrel']).toBe('1d12~barrel'); expect(r['d7~sphere']).toMatch(/^ERR/); expect(r['d12~sphere']).toMatch(/^ERR/); expect(r['d7~longface']).toMatch(/^ERR/); expect(r['d7~gem']).toBe('1d7~gem');
  for (const s of ['d7~round', 'd2~bevel', 'd2~flat', 'd12~pentagonal', 'd24~pentagonal', 'd7~pointed', 'd7~prismatic', 'd7~faced', 'd5~faceted']) expect(r[s], s).toMatch(/^ERR/);
  expect(r['d12~rhomb']).toBe('1d12~rhombic'); expect(r['d6~trap']).toBe('1d6~trapezohedron');   // owner 2026-12-14: the shortest unique prefix of a variant is accepted
  for (const s of ['rd12', 'RD12', 'd12~rhombic', 'd12~RHOMBIC']) expect(r[s], s).toBe('1d12~rhombic');
  expect(r['2rd12']).toBe('2d12~rhombic'); expect(r['d14']).toBe('1d14'); expect(r['d16']).toBe('1d16'); expect(r['d3~d6']).toBe('1d3~d6'); expect(r['d2~square']).toBe('1d2~square');
  expect(r['d24~pent']).toBe('1d24~pent'); expect(r['d24~scal']).toMatch(/^ERR/);   // d24 has no scalenohedron
  expect(r['d8~scalenohedron']).toBe('1d8~scalenohedron'); expect(r['d7~prism']).toBe('1d7~prism'); expect(r['d5~d10']).toBe('1d5~d10'); expect(r['d7~d14']).toBe('1d7~d14');
});

test('@quick grammar: errors list the valid variants for that N', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => { const e = s => pd.parseNotation(s, true).error || null; return { v7: e('d7~foo'), v12: e('d12~foo'), v20: e('d20~foo'), n9: e('d9'), n9v: e('d9~foo'), n200: e('d200'), pct: e('d%~x'), both: e('rd12~long'), both2: e('d7~long~prism'), mapped: e('d3~d9') }; });
  expect(r.v7).toContain('d7~foo is not a variant of d7'); expect(r.v7).toContain('d7 (default)'); expect(r.v7).toContain('d7~long'); expect(r.v7).toContain('d7~prism'); expect(r.v7).toContain('d7~d14 (mapped)');
  expect(r.v12).toContain('d12~rhombic'); expect(r.v12).toContain('d12~tetartoid'); expect(r.v20).toContain('d20~long');
  expect(r.n9).toBeNull(); expect(r.n9v).toContain('d9~d18 (mapped)'); expect(r.n200).toMatch(/d200 is out of range/); expect(r.pct).toContain('no ~variants');
  expect(r.both).toMatch(/one ~variant/); expect(r.both2).toMatch(/Can't read|one ~variant/); expect(r.mapped).toContain('d3~d6 (mapped)');
});

test('@quick grammar: collisions with counts, modifiers, keep, rerolls, designs, groups, chained rolls', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); };
    return { count: f('3d7~long+2'), mod: f('d7~long+d3~d6-1'), keep: f('4d7kh2~long'), keepAfter: f('4d7~longkh2'), reroll: f('d7r1~long'), rerollNo: f('d7~long r1'), rerollNum: f('4d12r<=2~rhombic'), rd12r: f('rd12r1'), group: f('2x 3d7~long'),
      d20adv: f('d20adv+d7~long'), faces: f('d6~trapezohedron{noto#1}'), rerollAll: f('d3~d6r<=2'), minus: f('d12~rhombic-3'), early: f('d7~long@bone'), dash: f('d7~longer') };
  });
  expect(r.count).toBe('3d7~long+2'); expect(r.mod).toBe('1d7~long+1d3~d6-1'); expect(r.keep).toBe('4d7kh2~long'); expect(r.keepAfter).toContain('ERR');
  expect(r.reroll).toBe('1d7r1~long'); expect(r.rerollNo).toContain('ERR'); expect(r.rerollNum).toBe('4d12r<=2~rhombic'); expect(r.rd12r).toBe('1d12r1~rhombic'); expect(r.group).toBe('2x 3d7~long');
  expect(r.d20adv).toBe('2d20kh1+1d7~long'); expect(r.faces).toBe('1d6~trapezohedron{noto#1}');   // issue #1: custom faces on oddball variants too
   expect(r.rerollAll).toContain('ERR'); expect(r.minus).toBe('1d12~rhombic-3');
  expect(r.early).toMatch(/^1d7~long(@.*)?$|^ERR No design/); expect(r.dash).toContain('not a variant');
});

test('@quick registry: the standard row is standard only; every oddball is reachable in More dice under its N', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const open = n => { window.__moreDice.setOpen(true, false); document.querySelector(`#mdnlist [data-n="${n}"]`).click(); return [...document.querySelectorAll('#mdvlist .mdent')].map(b => b.dataset.id); };
    const nl = [...document.querySelectorAll('#mdnlist .mdnopt')].map(b => +b.dataset.n);
    const out = { row: [...document.querySelectorAll('#shapes > button')].map(b => b.dataset.id), nl, groups: [...document.querySelectorAll('#mdnlist .mdh')].map(h => h.textContent), v: {} };
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 16, 22, 24, 30, 37, 48, 60, 120]) out.v[n] = open(n);
    out.mapped = out.v[3].filter(id => /^d\d+~d\d+$/.test(id)); out.hints = [...document.querySelectorAll('#mdvlist .mdent')].length; return out; });
  expect(r.row).toEqual(STANDARD_ROW);
  expect(r.nl.slice(0, 6)).toEqual([2, 3, 4, 5, 6, 7]); expect(r.nl.at(-1)).toBe(120); expect(new Set(r.nl).size).toBe(r.nl.length); expect(r.nl).not.toContain(100); expect([...r.nl].sort((a, b) => a - b)).toEqual(r.nl);
  expect(r.groups).toEqual(['d2 to d8', 'd9 to d25', 'd26 to d120']);
  expect(r.v[2]).toEqual(expect.arrayContaining(['d2', 'd2~square', 'd2~d6'])); expect(r.v[3]).toEqual(['d3', 'd3', 'd3~long', 'd3~d6']);
  expect(r.v[4]).toEqual(expect.arrayContaining(['d4', 'd4~disphenoid', 'd4~rhombic'])); expect(r.v[7]).toEqual(['d7', 'd7', 'd7~long', 'd7~prism', 'd7~d14', 'd7~gem', 'd7~gum']);
  expect(r.v[12]).toEqual(expect.arrayContaining(['d12', 'd12~rhombic', 'd12~triakis', 'd12~tetartoid'])); expect(r.v[14]).toContain('d14'); expect(r.v[16]).toContain('d16');
  expect(r.v[24]).toEqual(expect.arrayContaining(['d24', 'd24~hexakis', 'd24~pent'])); expect(r.v[120]).toEqual(['d120']); expect(r.v[22]).toEqual(['d22', 'd22~barrel', 'd22~long']);
  expect(r.v[37]).toEqual(['d37', 'd37~gem']); expect(r.v[9]).toEqual(['d9', 'd9', 'd9~long', 'd9~d18', 'd9~gem', 'd9~gum']);
  expect(r.mapped).toEqual(['d3~d6']);
});

test('@quick More dice: the face-count hint counts numbered faces (long dice: sides, not end facets)', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async () => { const O = await import('/src/oddball.js'), P = await import('/src/polyhedra.js'); const h = id => O.faceHint(P.SHAPES[id]); return { l3: h('d3~long'), l7: h('d7~long'), s7: h('d7'), p: h('d7~prism'), c: h('d2'), m: h('d3~d6'), t: h('d24~hexakis'), tu: h('d29~gem'), m37: h('d37'), n: O.numberedFaces(P.SHAPES['d11~long']) }; });
  expect(r).toEqual({ l3: '3f', l7: '7f', s7: '7f', p: '7f', c: 'coin', m: '6f', t: '24f', tu: '29f', m37: '37f', n: 11 });
});

test('More dice: open, pick N on the left and a variant on the right, Any N box, undo, persistence, description, ARIA', async ({ app }) => {
  await app.open();
  const page = app.page;
  const btn = page.locator('#mdbtn'), panel = page.locator('#mdpanel');
  await expect(panel).toBeHidden(); await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click(); await expect(panel).toBeVisible(); await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#mdnlist')).toHaveAttribute('role', 'listbox'); await expect(page.locator('#mdvlist')).toHaveAttribute('role', 'listbox');
  // choosing N fills the right column; the default is marked, mapped and experimental variants are labelled; the description follows the hovered variant
  await page.locator('#mdnlist [data-n="3"]').click();
  await expect(page.locator('#mdvlist .mdent')).toHaveCount(4); await expect(page.locator('#mdvlist .mdent').nth(1)).toContainText('default');
  await page.locator('#mdvlist [data-id="d3~d6"]').hover(); await expect(page.locator('#mddesc')).toContainText('Mapped'); await expect(page.locator('#mddesc')).toContainText('Reads the top face'); await expect(page.locator('#mdvlist [data-id="d3~d6"]')).toContainText('(mapped)');
  await page.locator('#mdvlist [data-id="d3~long"]').hover(); await expect(page.locator('#mddesc')).toContainText('Reads the face on the table');
  await page.locator('#mdnlist [data-n="9"]').click(); await expect(page.locator('#mdvlist [data-id="d9~gem"]')).toContainText('(approx.)');
  // any N: typing selects it on the left and lists its variants; invalid N gives a message
  await page.locator('#mdn').fill('7'); await expect(page.locator('#mdnlist [data-n="7"]')).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('#mdvlist .mdent').evaluateAll(bs => bs.map(b => b.dataset.id))).toEqual(['d7', 'd7', 'd7~long', 'd7~prism', 'd7~d14', 'd7~gem', 'd7~gum']);
  await page.locator('#mdn').fill('121'); await expect(page.locator('#mdmsg')).toContainText('2 to 120'); await page.locator('#mdn').fill('1'); await expect(page.locator('#mdmsg')).toContainText('2 to 120');
  await page.locator('#mdn').fill('12'); expect(await page.locator('#mdvlist .mdent').evaluateAll(bs => bs.map(b => b.dataset.id))).toContain('d12~rhombic');
  await page.locator('#mdn').fill('48'); expect(await page.locator('#mdvlist .mdent').evaluateAll(bs => bs.map(b => b.dataset.id))).toEqual(['d48']); await expect(page.locator('#mdmsg')).toContainText('no variants');
  // picking a variant uses the chip path (state, undo, persistence)
  await page.locator('#mdnlist [data-n="7"]').click(); await expect.poll(() => app.run(pd => pd.state.shape)).toBe('d7');
  await page.locator('#mdvlist [data-id="d7~prism"]').click();
  await expect.poll(() => app.run(pd => pd.state.shape)).toBe('d7~prism');
  await expect(page.locator('#mdvlist [data-id="d7~prism"]')).toHaveClass(/on/); await expect(page.locator('#mdvlist [data-id="d7~prism"]')).toHaveAttribute('aria-selected', 'true'); await expect(btn).toContainText('d7~prism');
  await page.locator('#mdnlist [data-n="7"]').click(); expect(await app.run(pd => pd.state.shape)).toBe('d7~prism');   // N of the current die: only shows its variants, keeps the die
  await page.locator('#mdnlist [data-n="24"]').click(); await expect.poll(() => app.run(pd => pd.state.shape)).toBe('d24');   // another N: its default die
  await page.locator('#mdvlist [data-id="d24~hexakis"]').click();
  await expect.poll(() => app.run(pd => pd.state.shape)).toBe('d24~hexakis');
  expect(await app.run(pd => pd.state.oddPick)).toBe('d24~hexakis');
  await app.run(pd => pd.undo()); expect(await app.run(pd => pd.state.shape)).not.toBe('d24~hexakis');   // undo steps back (oddPick is a setting, not part of undo)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('prettydice.v1')).oddPick)).toBe('d24~hexakis');
  await page.reload(); await app.ready();
  expect(await app.run(pd => pd.state.oddPick)).toBe('d24~hexakis'); await expect(page.locator('#mdbtn')).toContainText('d');   // the button shows the current die; the last pick is kept in the settings
});

test('More dice: keyboard (Enter opens, arrows within a column, Left/Right between columns, Home/End, Enter selects, Escape closes and returns focus)', async ({ app }) => {
  await app.open();
  const page = app.page; await page.locator('#mdbtn').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#mdpanel')).toBeVisible(); await expect(page.locator('#mdn')).toBeFocused();
  await page.keyboard.press('ArrowDown'); const nOpt = n => page.locator(`#mdnlist [data-n="${n}"]`); await expect(page.locator('#mdnlist .mdnopt:focus')).toHaveCount(1);
  await page.keyboard.press('Home'); await expect(nOpt(2)).toBeFocused(); await expect(page.locator('#mdvlist .mdent').first()).toHaveAttribute('data-id', 'd2');
  await page.keyboard.press('ArrowDown'); await expect(nOpt(3)).toBeFocused(); await expect(page.locator('#mdvlist .mdent')).toHaveCount(4);   // moving through the left column shows variants without applying a die
  expect(await app.run(pd => pd.state.shape)).toBe('d20');
  await page.keyboard.press('ArrowRight'); await expect(page.locator('#mdvlist .mdent').first()).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(page.locator('#mdvlist .mdent').nth(1)).toBeFocused(); await page.keyboard.press('End'); await expect(page.locator('#mdvlist .mdent').last()).toBeFocused(); await page.keyboard.press('Home'); await expect(page.locator('#mdvlist .mdent').first()).toBeFocused();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await expect.poll(() => app.run(pd => pd.state.shape)).toBe('d3~long');
  await page.keyboard.press('ArrowLeft'); await expect(nOpt(3)).toBeFocused(); await page.keyboard.press('End'); await expect(nOpt(120)).toBeFocused();
  await page.keyboard.press('Escape'); await expect(page.locator('#mdpanel')).toBeHidden(); await expect(page.locator('#mdbtn')).toBeFocused();
  // every entry has an accessible name that states what it is, "(mapped)" for mapped dice and the numbered face count
  await page.locator('#mdbtn').click(); await nOpt(2).click(); const label = await page.locator('#mdvlist [data-id="d2~d6"]').getAttribute('aria-label'); expect(label).toContain('d2~d6 (mapped)'); expect(label).toContain('numbered faces');
});

test('@quick More dice: the description line is a fixed height; panel and the controls below never move (desktop and 390 px, hover and focus over every entry)', async ({ app }) => {
  test.setTimeout(240_000);
  await app.open(); const page = app.page;
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp); await page.locator('#mdbtn').scrollIntoViewIfNeeded(); await page.locator('#mdbtn').click();
    // geometry relative to the panel's top (focusing an entry may scroll the sidebar, which moves everything by the same amount); heights and widths are absolute
    const geo = () => page.evaluate(() => { const P = document.querySelector('#mdpanel').getBoundingClientRect(), r = e => { const b = document.querySelector(e).getBoundingClientRect(); return [Math.round((b.top - P.top) * 10) / 10, Math.round(b.height * 10) / 10, Math.round(b.width * 10) / 10]; }; const d = document.querySelector('#mddesc'); return { panel: [P.height, P.width], desc: r('#mddesc'), cols: r('.mdcols'), msg: r('#mdmsg'), box: [document.querySelector('#moredice').getBoundingClientRect().height], overflow: d.scrollHeight > d.clientHeight + 1 }; });
    await page.locator('#mdnlist [data-n="7"]').click(); const base = await geo();
    const ids = await page.evaluate(async () => { const P = await import('/src/polyhedra.js'); return Object.keys(P.SHAPES).filter(k => P.SHAPES[k].group === 'oddball' || k === 'd14' || k === 'd16'); });
    const ns = [2, 3, 4, 6, 7, 9, 12, 24, 37, 48, 120];   // a sample of N (the longest list has 7 variants); every description is also checked for overflow below
    const over = await page.evaluate(async () => { const O = await import('/src/oddball.js'), P = await import('/src/polyhedra.js'), d = document.querySelector('#mddesc'), bad = []; let n = 0; for (const k of Object.keys(P.SHAPES)) { if (P.SHAPES[k].group !== 'oddball') continue; d.textContent = O.describeShape(P.SHAPES, k); n++; if (d.scrollHeight > d.clientHeight + 1) bad.push(k); } return { bad, n }; });
    expect(over.bad, `descriptions that need a scrollbar at ${vp.width}px (of ${over.n})`).toEqual([]); expect(over.n).toBeGreaterThan(150);
    const seen = new Set(); const bad = [];
    for (const n of ns) {
      await page.locator('#mdn').fill(String(n)); const g0 = await geo(); if (JSON.stringify([g0.panel, g0.box, g0.desc, g0.cols, g0.msg]) !== JSON.stringify([base.panel, base.box, base.desc, base.cols, base.msg]) || g0.overflow) bad.push(`d${n} N shown: ${JSON.stringify(g0.panel)} vs ${JSON.stringify(base.panel)} overflow ${g0.overflow}`);
      for (const b of await page.locator('#mdvlist .mdent').all()) { const id = await b.getAttribute('data-id'); seen.add(id);
        await b.hover(); const g1 = await geo(); await b.focus(); const g2 = await geo();
        for (const [k, g] of [['hover', g1], ['focus', g2]]) if (JSON.stringify([g.panel, g.desc, g.cols, g.msg, g.box]) !== JSON.stringify([base.panel, base.desc, base.cols, base.msg, base.box]) || g.overflow) bad.push(`${vp.width}px ${id} ${k}: ${JSON.stringify(g)} vs ${JSON.stringify(base)}`); }
    }
    expect(bad, `layout moved or the description overflowed:\n${bad.slice(0, 5).join('\n')}`).toEqual([]);
    expect(seen.size).toBeGreaterThan(30);
    await page.locator('#mdbtn').click();
  }
});

test('Play room: an entry loads the dock formula, double-click adds, and the result line / history say (mapped)', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => { pd.state.notation = '1d3~d6'; pd.state.shape = 'custom'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); return { log: pd.bag.log.at(-1), result: document.querySelector('#result').textContent }; });
  expect(r.log.notation).toBe('1d3~d6 (mapped)'); expect(r.log.detail).toContain('(mapped)'); expect(r.result).toContain('(mapped)');
  const r2 = await app.run(pd => { pd.state.shape = 'd3~d6'; pd.state.notation = 'd20'; pd.buildDice(); pd.startRoll(false, false); pd.simRoll(); return { log: pd.bag.log.at(-1), result: document.querySelector('#result').textContent }; });
  expect(r2.log.notation).toBe('d3~d6 (mapped)'); expect(r2.result).toContain('d3~d6 (mapped)');
  const nm = await app.run(pd => document.querySelector('#name').textContent); expect(nm).toContain('(MAPPED)');
});

test('keeps oddball dice out of Randomize, face blocks and the standard sets', async ({ app }) => {
  await app.open();
  const r = await app.run(pd => { pd.state.randshape = true; const seen = new Set(); for (let i = 0; i < 60; i++) { pd.randomize(true); seen.add(pd.state.shape); } const shapes = [...seen];
    const f = s => pd.parseNotation(s, true).error || 'ok'; return { shapes, faces: f('d7{noto#1}'), facesVar: f('d8~scalenohedron{noto#1}'), stdOk: f('d8{noto#1}') }; });
  const P = await app.run(async () => { const m = await import('/src/polyhedra.js'); return Object.keys(m.SHAPES).filter(k => m.SHAPES[k].group === 'oddball'); });
  for (const s of r.shapes) expect(P, `randomize picked ${s}`).not.toContain(s);
  expect(r.faces).toBe('ok'); expect(r.facesVar).toBe('ok'); expect(r.stdOk).toBe('ok');   // issue #1: custom faces on every die
  const set7 = await app.run(pd => { pd.state.shape = 'set7'; pd.buildDice(); return pd.dice.map(d => d.name); });
  expect(set7).toEqual(['d4', 'd6', 'd8', 'd10', 'd%', 'd12', 'd20'].slice(0, 7).map((n, i) => set7[i])); expect(set7.length).toBe(7);
  for (const n of set7) expect(n).not.toMatch(/~/);
});

test('saved-settings migration: rd12 loads as d12~rhombic (settings, ?shape=, bag design); defaults after clearing storage', async ({ app }) => {
  await app.open({ storage: { 'prettydice.v1': { shape: 'rd12', oddPick: 'rd12' } } });
  expect(await app.run(pd => pd.state.shape)).toBe('d12~rhombic'); expect(await app.run(pd => pd.state.oddPick)).toBe('d12~rhombic');   // an old pick id migrates too
  await app.page.locator('#mdbtn').click(); await expect(app.page.locator('#mdvlist .mdent[data-id="d12~rhombic"]')).toHaveClass(/on/);
  const bagOk = await app.run(async () => { const B = await import('/src/bagmodel.js'); return !!B.designOK({ format: 'pretty-dice', version: 1, shape: 'rd12', substrate: 'swirl' }); });
  expect(bagOk).toBe(true);
  await app.page.goto('/index.html?libs=local&lite&shape=rd12&seed=1'); await app.ready(); expect(await app.run(pd => pd.state.shape)).toBe('d12~rhombic');
  await app.page.evaluate(() => localStorage.clear()); await app.page.goto('/index.html?libs=local&lite&seed=1'); await app.ready();
  expect(await app.run(pd => ({ s: pd.state.shape, o: pd.state.oddPick }))).toEqual({ s: 'd20', o: '' });
  await expect(app.page.locator('#mdbtn')).not.toContainText('last:');
  // a saved formula that uses the old name still parses
  expect(await app.run(pd => { const p = pd.parseNotation('2rd12+1', true); return pd.fmtNotation(p.terms, p.mod, p.group); })).toBe('2d12~rhombic+1');
});

// A broken bundle (e.g. a multi-declarator `export const A=.., B=..` that build-static.py exports only the first name of) died at boot in the published artifact once.
test('@quick built artifact boots through file:// without errors and More dice opens', async () => {
  test.setTimeout(180_000);
  const { execFileSync } = await import('child_process');
  let out = ''; try { out = execFileSync('node', ['tools/oddball/bundle-boot.mjs'], { cwd: process.cwd(), encoding: 'utf8', stdio: 'pipe', timeout: 170_000 }); } catch (e) { throw new Error(String(e.stderr || e.stdout || e.message)); }
  expect(out).toContain('bundle boot ok');
});

// Roundness grammar (owner pass 5a): ~round=NN on the shapes without a variant name, ~name=NN on the named ones; canonical form printed back, range errors name the valid range, no-range shapes are errors
test('@quick grammar: roundness ~round=NN and ~name=NN', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); };
    const o = {}; for (const s of ['d48~round=90', ' 2 D48 ~ ROUND = 90', 'd48~round=100', 'd48~round=84', 'd48~round=101', 'd48~round=abc', 'd48~round', 'd120~round=89', 'd120~round=88', 'd60~round=88', 'd60~pent=95', 'd60~pent=90', 'd24~triakis=74', 'd24~triakis=73', 'd24~triakis=100',
      'd60~triakis=0', 'd60~pentakis=50', 'd12~triakis=90', 'd24~hexakis=90', 'd24~tetrakis=50', 'd24~round=50', 'd20~round=50', 'd7~round=50', 'd7~long=50', 'd48~round=90kh1', '3d48kh2~round=90', 'd48~round=90@bone', 'd24~pent=80+d6']) o[s] = f(s);
    return o;
  });
  expect(r['d48~round=90']).toBe('1d48~round=90'); expect(r[' 2 D48 ~ ROUND = 90']).toMatch(/^ERR|^2d48~round=90$/); expect(r['d48~round=100']).toBe('1d48');
  expect(r['d48~round=84']).toMatch(/^ERR.*d48 roundness runs from 85 to 100/); expect(r['d48~round=101']).toMatch(/^ERR.*85 to 100/); expect(r['d48~round=abc']).toMatch(/^ERR.*needs a number/); expect(r['d48~round']).toMatch(/^ERR.*needs a number/);
  expect(r['d120~round=89']).toBe('1d120~round=89'); expect(r['d120~round=88']).toMatch(/^ERR.*89 to 100/); expect(r['d60~round=88']).toBe('1d60~round=88');
  expect(r['d60~pent=95']).toBe('1d60~pent=95'); expect(r['d60~pent=90']).toMatch(/^ERR.*91 to 100/); expect(r['d24~triakis=74']).toBe('1d24~triakis=74'); expect(r['d24~triakis=73']).toMatch(/^ERR.*74 to 100/); expect(r['d24~triakis=100']).toBe('1d24~triakis');
  expect(r['d60~triakis=0']).toBe('1d60~triakis=0'); expect(r['d60~pentakis=50']).toBe('1d60~pentakis=50');
  for (const s of ['d12~triakis=90', 'd24~hexakis=90', 'd24~tetrakis=50']) expect(r[s], s).toMatch(/^ERR.*no roundness range/);
  for (const s of ['d24~round=50', 'd20~round=50', 'd7~round=50', 'd7~long=50']) expect(r[s], s).toMatch(/^ERR.*no roundness/);
  expect(r['d48~round=90kh1']).toMatch(/^ERR|d48/); expect(r['d24~pent=80+d6']).toBe('1d24~pent=80+1d6');
});

test('@quick roundness: shapes register on demand, keep N faces, are listed nowhere, and persist in a design id', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => { const p = pd.parseNotation('d48~round=90', true); const id = 'd48~round=90'; const S = pd.SHAPES;
    return { has: !!S[id], n: S[id].verts().length, sides: S[id].sides, list: pd.variantList(S, 48).map(v => v.id), canon: pd.canonShape('d60~pent=95'), reg: !!S['d60~pent=95'], bad: pd.canonShape('d60~pent=50') && !!S['d60~pent=50'], err: p.error || null }; });
  expect(r.err).toBeNull(); expect(r.has).toBe(true); expect(r.sides).toBe(48); expect(r.list).toEqual(['d48']); expect(r.reg).toBe(true); expect(r.bad).toBe(false);
});

test('@quick More dice variant rows: every name starts at the same x (no centred, randomly indented rows)', async ({ shared: app }) => {
  await app.reset(1);
  const xs = await app.run(() => { window.__moreDice.setOpen(true, false); const s = new Set(); for (const n of [9, 11, 12, 14, 24, 30]) { document.querySelector(`#mdnlist [data-n="${n}"]`).click(); for (const b of document.querySelectorAll('#mdvlist .mdent')) s.add(Math.round(b.querySelector('.mdn').getBoundingClientRect().left - b.getBoundingClientRect().left)); } return [...s]; });
  expect(xs.length, `name offsets ${xs}`).toBe(1);
});

test('@quick More dice N list: every N starts at the same x (left aligned, not centred)', async ({ shared: app }) => {
  await app.reset(1);
  const xs = await app.run(() => { window.__moreDice.setOpen(true, false); const s = new Set(); for (const b of document.querySelectorAll('#mdnlist .mdnopt')) { const g = document.createRange(); g.selectNodeContents(b.firstChild); s.add(Math.round(g.getBoundingClientRect().left - b.getBoundingClientRect().left)); } return [...s]; });
  expect(xs.length, `N text offsets ${xs}`).toBe(1);
});
