// Words on faces (PD-294.3/.4): a label list puts words on any die, mapped dice included; the word is the result; a face's own value feeds the total.
import { test, expect } from './helpers/app.mjs';

const EIGHT = ['It is certain', 'Without a doubt', 'Yes definitely', 'You may rely on it', 'As I see it, yes', 'Most likely', 'Outlook good', 'Yes', 'Signs point to yes', 'Reply hazy', 'Ask again later', 'Better not tell', 'Cannot predict', 'Concentrate', 'Do not count on it', 'My reply is no', 'My sources say no', 'Outlook not so good', 'Very doubtful', 'Not a chance'];

test('a d3~d6 word cube and the d20 8-ball build, roll and read as words @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run((pd, eight) => {
    const out = {};
    const roll = n => { pd.state.notation = n; pd.state.shape = 'custom'; pd.buildDice(); const seen = new Set(); for (let i = 0; i < 40; i++) { pd.startRoll(false, false); pd.simRoll(); seen.add(document.querySelector('#result .tot').textContent); } return { n: pd.state.notation, glyphs: pd.dice.map(d => d.glyphs.map(g => g.name)), faces: pd.dice[0].labs.length, seen: [...seen].sort() }; };
    out.cube = roll('d3~d6{"Red","Green","Blue sky"}');
    out.ball = roll('d20{' + eight.map(w => `"${w}"`).join(',') + '}');
    return out;
  }, EIGHT);
  expect(r.cube.n).toBe('d3~d6{"Red","Green","Blue sky"}');
  expect(r.cube.glyphs).toEqual([['Red', 'Green', 'Blue sky']]); expect(r.cube.faces).toBe(6);   // 3 words on 6 faces
  expect(r.cube.seen).toEqual(['Blue sky', 'Green', 'Red']);
  expect(r.ball.glyphs[0]).toEqual(EIGHT); expect(r.ball.seen.every(w => EIGHT.includes(w))).toBe(true); expect(r.ball.seen.length).toBeGreaterThan(8);
});

test('list length is checked against the logical sides; face values reach the total @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const err = s => pd.parseNotation(s, true).error || null;
    const out = { tooMany: err('d3~d6{"a","b","c","d"}'), d6many: err('d6{"a"*7}'), ok: err('d3~d6{"a","b"*2}'), big: err('d20{' + Array.from({ length: 21 }, (_, i) => `"w${i}"`).join(',') + '}') };
    pd.state.notation = 'd6{"a"=10,"b"=20,"c"=30,"d"=40,"e"=50,"f"=60}'; pd.state.shape = 'custom'; pd.buildDice();
    out.rolls = []; for (let i = 0; i < 12; i++) { pd.startRoll(false, false); pd.simRoll(); const e = pd.bag.log.at(-1); out.rolls.push([e.total, e.detail]); }
    return out;
  });
  expect(r.tooMany).toBe('4 faces listed for a d3'); expect(r.d6many).toBe('7 faces listed for a d6'); expect(r.ok).toBeNull(); expect(r.big).toMatch(/at most 20/);
  for (const [total, detail] of r.rolls) { const m = /: ([a-f])=(\d+)$/.exec(detail); expect(m, detail).toBeTruthy(); expect(+m[2]).toBe('abcdef'.indexOf(m[1]) * 10 + 10); expect(+total).toBe(+m[2], detail); }
});

test('a word die saves as a bag set, reloads from its text and stays out of the Story editor @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    const text = 'd3~d6{"Red","Green","Blue sky"}';
    const p = pd.parseNotation(text, true), again = pd.parseNotation(pd.fmtNotation(p.terms, p.mod, p.group), true);
    return { same: JSON.stringify(p.terms) === JSON.stringify(again.terms), printed: pd.fmtNotation(p.terms, p.mod, p.group), faces: p.terms[0].faces.kind };
  });
  expect(r.same).toBe(true); expect(r.faces).toBe('list'); expect(r.printed).toContain('"Blue sky"');
  const { isStorySet } = await import('../src/storysets.js');
  expect(isStorySet({ terms: [{ count: 1, sides: 6, faces: { kind: 'list', items: [{ label: 'a', count: 1 }], dice: 'same' } }] })).toBe(false);
});

test('a saved word set rolls from the bag with a word in the log @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    const p = pd.parseNotation('d3~d6{"Red","Green","Blue sky"}+d6{"a"=10,"b"=20,"c"=30,"d"=40,"e"=50,"f"=60}', true);
    const id = pd.setOps.create({ name: 'Words', terms: p.terms, mod: p.mod }); pd.setOps.quick(id);
    const e = pd.bag.log.at(-1); return { id, detail: e.detail, total: e.total };
  });
  expect(r.detail).toMatch(/(Red|Green|Blue sky)=\d/); expect(r.detail).toMatch(/[a-f]=\d0/);
});

test('the variant prints before the face block, and both orders read @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => { const f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); }; return [f('d3~d6{"Red","Green","Blue sky"}'), f('d3{"Red","Green","Blue sky"}~d6'), f('d6~trapezohedron{noto#1}')]; });
  expect(r).toEqual(['1d3~d6{"Red","Green","Blue sky"}', '1d3~d6{"Red","Green","Blue sky"}', '1d6~trapezohedron{noto#1}']);
});

test('a variant can be a unique prefix, and # works like ~ and prints as ~ @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => { const f = s => { const p = pd.parseNotation(s, true); return p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group); }; return [f('d6~tr'), f('d6#tr'), f('d6#tr{noto#1}'), f('d3#d6{"a","b"}'), f('d6~trapezohedron'), f('d7#lon'), f('d6~zzz'), f('d12~r')]; });
  expect(r.slice(0, 6)).toEqual(['1d6~trapezohedron', '1d6~trapezohedron', '1d6~trapezohedron{noto#1}', '1d3~d6{"a","b"}', '1d6~trapezohedron', '1d7~long']);
  expect(r[6]).toMatch(/^ERR/); console.log(r[7]);
});

test('words on a long-axis die run along the long axis and fill the face (PD-294.5) @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => {
    pd.state.notation = 'd7~long{"Red","Green","Blue sky","Yellow","Orange","Pink","Teal"}'; pd.state.shape = 'custom'; pd.buildDice();
    const a = pd.dice[0].atlas, px = a.info.filter(i => i.items).map(i => i.items[0].px);
    return { n: px.length, min: Math.min(...px), max: Math.max(...px) };
  });
  expect(r.n).toBe(7);
  expect(r.min).toBeGreaterThan(50);   // was 22-27 px in a 512 px cell when the text was set on the diagonal frame with a full corner-rounding margin
});

test('word atlases stay within ~4 M px per texture, and the Size slider enlarges words (PD-294.5) @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    const out = {}; pd.state.shape = 'custom';
    pd.state.notation = 'd20{"It is certain","Yes","Reply hazy","Ask again later"}'; await pd.buildDice(); const a = pd.dice[0].atlas; out.px = a.cols * a.cell * a.rows * a.cell;
    const px = () => Math.max(...pd.dice[0].atlas.info.filter(i => i.items).map(i => i.items[0].px));
    pd.state.notation = 'd3~d6{"Red","Green","Blue sky"}';
    pd.state.numSize = .65; await pd.buildDice(); out.def = px();
    pd.state.numSize = .95; await pd.buildDice(); out.big = px();
    pd.state.numSize = .4; await pd.buildDice(); out.small = px();
    return out;
  });
  expect(r.px).toBeLessThanOrEqual(2048 * 2048);
  expect(r.big).toBeGreaterThan(r.def * 1.1); expect(r.small).toBeLessThan(r.def * .8);
});

test(';fixed sizes every word like the smallest, ;variable is the default, and it round-trips (PD-294.9) @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    const out = {}; pd.state.shape = 'custom';
    const px = () => pd.dice[0].atlas.info.filter(i => i.items).map(i => i.items[0].px);
    pd.state.notation = 'd3~d6{"Red","Green","Blue sky"}'; await pd.buildDice(); out.fit = px();
    pd.state.notation = 'd3~d6{"Red","Green","Blue sky";fixed}'; await pd.buildDice(); out.fixed = px();
    out.same = JSON.stringify(pd.parseNotation('d3~d6{"Red","Green","Blue sky";variable}').terms[0].faces) === JSON.stringify(pd.parseNotation('d3~d6{"Red","Green","Blue sky"}').terms[0].faces); out.both = pd.parseNotation('d3~d6{"a","b","c";fixed;variable}').error; out.parsed = pd.parseNotation('d3~d6{"Red","Green","Blue sky";fixed}'); out.bad = pd.parseNotation('d6{noto#1;fixed}').error;
    return out;
  });
  expect(Math.max(...r.fit) - Math.min(...r.fit)).toBeGreaterThan(2);       // default: each word fits its own face
  expect(Math.max(...r.fixed) - Math.min(...r.fixed)).toBeLessThanOrEqual(1);  // fixed: one size for the die
  expect(Math.min(...r.fixed)).toBeGreaterThan(Math.min(...r.fit) * .8);      // and it is the smallest fit, not smaller
  expect(r.parsed.error).toBeUndefined(); expect(r.parsed.terms[0].faces.fixed).toBe(true);
  expect(r.same).toBe(true); expect(r.both).toMatch(/either fixed or variable/); expect(r.bad).toMatch(/fixed and variable go with a label list/);
});

test('non-Latin labels: quotes keep case and script, long unspaced text wraps between words, length counts characters (PD-294.5) @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    const out = {}; pd.state.shape = 'custom';
    const lines = async n => { pd.state.notation = n; await pd.buildDice(); return pd.dice[0].atlas.info.filter(i => i.items).map(i => i.items.map(x => x.txt)); };
    out.cjk = await lines('d3~d6{"日本語のテキストです","Привет мир","שלום עולם"}');
    out.parsed = pd.parseNotation('d6{"Привет","Ελληνικά","שלום","مرحبا","你好","😀 Yes"}');
    out.emoji32 = pd.parseNotation('d3~d6{"' + '😀'.repeat(32) + '","a","b"}').error; out.emoji33 = pd.parseNotation('d3~d6{"' + '😀'.repeat(33) + '","a","b"}').error;
    out.round = pd.fmtNotation(out.parsed.terms, 0, 1);
    return out;
  });
  expect(r.cjk[0].length).toBeGreaterThanOrEqual(2);              // the long unspaced phrase breaks into lines (it was one tiny line)
  expect(r.cjk[0].join('')).toBe('日本語のテキストです');           // and loses nothing
  expect(r.cjk[1]).toEqual(['Привет', 'мир']); expect(r.cjk[2]).toEqual(['שלום', 'עולם']);
  expect(r.parsed.error).toBeUndefined(); expect(r.round).toBe('1d6{"Привет","Ελληνικά","שלום","مرحبا","你好","😀 Yes"}');
  expect(r.emoji32).toBeUndefined(); expect(r.emoji33).toMatch(/33 characters/);
});
