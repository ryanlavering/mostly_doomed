// Face-block tokenizer (PD-294.1): the block {...} is set aside before the notation is lower-cased and split, so quoted labels survive.
// Part 1 is pure node (splitBlocks); part 2 is the golden list: every string below parsed to exactly this before the tokenizer existed.
import { test, expect } from './helpers/app.mjs';
import { splitBlocks } from '../src/notation-split.js';

test('splitBlocks sets blocks aside and keeps their case, spaces and quotes @quick', () => {
  expect(splitBlocks('d6{memes}+2')).toEqual({ text: 'd6{0}+2', blocks: ['memes'] });
  expect(splitBlocks('3d6{ Noto #1 }@bone+2d12{memes}')).toEqual({ text: '3d6{0}@bone+2d12{1}', blocks: [' Noto #1 ', 'memes'] });
  expect(splitBlocks('2d6+3')).toEqual({ text: '2d6+3', blocks: [] });
});

test('splitBlocks: quotes protect + - , { } and spaces inside a block @quick', () => {
  expect(splitBlocks('d6{"a+b","c-d","Later, maybe","x}y","p{q"}')).toEqual({ text: 'd6{0}', blocks: ['"a+b","c-d","Later, maybe","x}y","p{q"'] });
  expect(splitBlocks('d6{"Blue sky"}+1').blocks).toEqual(['"Blue sky"']);
});

test('splitBlocks: curly quotes from a phone keyboard read as straight quotes @quick', () => {
  expect(splitBlocks('d6{\u201cRed\u201d,\u201cBlue sky\u201d}').blocks).toEqual(['"Red","Blue sky"']);
});

test('splitBlocks: an unclosed quote is an error; unbalanced or nested braces pass through for the old error @quick', () => {
  expect(splitBlocks('d6{"Red}').error).toMatch(/quote/);
  expect(splitBlocks('d6{noto')).toEqual({ text: 'd6{noto', blocks: [] });
  expect(splitBlocks('d6{a{b}}')).toEqual({ text: 'd6{a{b}}', blocks: [] });
  expect(splitBlocks('d6}').text).toBe('d6}');
});

const GOLDEN = [
  ["2d6+3", "2d6+3"],
  ["d20+5 adv", "2d20kh1+5"],
  ["4d6dl", "4d6kh3"],
  ["3x 4d6dl", "3x 4d6kh3"],
  ["4d6kh3+2", "4d6kh3+2"],
  ["d20r1", "1d20r1"],
  ["2d20r<=2kh1", "2d20r<=2kh1"],
  ["d7~long", "1d7~long"],
  ["d48~round=90", "1d48~round=90"],
  ["d12~rhombic", "1d12~rhombic"],
  ["5d12{noto#1}", "5d12{noto#1}"],
  ["5d12{ Noto #1 }", "5d12{noto#1}"],
  ["5d12{noto;same}", "5d12{noto;same}"],
  ["4d6kh2{noto#1; same}", "4d6kh2{noto#1;same}"],
  ["3d6{noto&memes#2}@bone+2", "3d6{memes&noto#2}+2"],
  ["3d6{noto#4}+3d6{memes#4}", "3d6{noto#4}+3d6{memes#4}"],
  ["2x 5d12{noto#1}", "2x 5d12{noto#1}"],
  ["d6{noto}", "1d6{noto}"],
  ["d6{xyz#1}", "ERR No glyph pack \"xyz\""],
  ["d6{", "ERR Can't read \"d6{\""],
  ["d6}", "ERR Can't read \"d6}\""],
  ["d6{noto#1}}", "ERR Can't read \"d6{noto#1}}\""],
  ["d6{}", "ERR The face block is empty; write {noto#1} or {\"a\",\"b\"}"],
  ["d%{noto#1}", "ERR Custom faces don't work on d% (two dice); use d10"],
  ["d20{noto#1}", "1d20{noto#1}"],
  ["4d6+-3", "4d6-3"],
  ["d6 + d8 - 2", "1d6+1d8-2"],
  ["2d6{noto#1}+{memes}", "ERR Can't read \"{memes}\""],
  ["d6{a{b}}", "ERR Can't read \"d6{a{b}}\""],
  ["", "ERR Enter some dice, e.g. 4d6+2d10+3"],
  ["abc", "ERR Can't read \"abc\""],
  ["5d12{noto#1}@nobody", "5d12{noto#1}"]
];

test('golden: every notation string parses exactly as before the tokenizer @quick', async ({ shared: app }) => {
  await app.reset(1);
  const got = await app.run((pd, list) => list.map(([s]) => { const p = pd.parseNotation(s); return [s, p.error ? 'ERR ' + p.error : pd.fmtNotation(p.terms, p.mod, p.group)]; }), GOLDEN);
  expect(got).toEqual(GOLDEN);
});

test('quoted labels reach the parser intact and print back; a block keeps its case through parseNotation @quick', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(pd => ({ q: (() => { const p = pd.parseNotation('d6{"Red","Blue sky"}'); return p.error ? p.error : pd.fmtNotation(p.terms, p.mod, p.group); })(), open: pd.parseNotation('d6{"Red}').error, mixed: (() => { const p = pd.parseNotation('5d12{ NOTO #1 }+2'); return p.error ? p.error : pd.fmtNotation(p.terms, p.mod); })() }));
  expect(r.q).toBe('1d6{"Red","Blue sky"}'); expect(r.open).toMatch(/quote/); expect(r.mixed).toBe('5d12{noto#1}+2');
});
