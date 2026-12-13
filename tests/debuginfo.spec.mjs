// Debug info blob (replay design, step 1). Node only.
import { test, expect } from '@playwright/test';
import { anonymize, nameTable, buildBlob, encodeBlob, decodeBlob, absoluteTimes, FMT, SIZE_LIMIT } from '../src/debuginfo.js';
const bag = () => ({ format: 'pretty-dice-bag', name: 'Ryan Bag', roller: 'Ryan', designs: [{ id: 'd1', name: 'Mira Blue' }], sets: [{ id: 's1', name: 'Thorn Set' }],
  characters: [{ id: 'c1', name: 'Thorn', notes: 'thorn hates Mira. Mirage is not her.', log: [{ ts: 1_800_000_000_500, text: 'Thorn hit' }] }, { id: 'c2', name: 'Mira' }],
  init: { rows: [{ name: 'Goblin', cid: null }, { name: 'Thorn', cid: 'c1' }] }, log: [{ ts: 1_800_000_001_000, label: 'Longsword attack · Thorn', total: '15' }] });
test('@quick anonymize replaces whole words in every string, keeps ids and SRD names, and returns the table', () => {
  const { bag: a, table } = anonymize(bag());
  expect(table.map(t => t[1])).toEqual(expect.arrayContaining(['Bag', 'Character 1', 'Character 2', 'Set 1', 'Design 1', 'Roller']));
  expect(a.characters[0].name).toBe('Character 1'); expect(a.characters[0].id).toBe('c1');
  expect(a.characters[0].notes).toBe('Character 1 hates Character 2. Mirage is not her.');   // "Mirage" is not the name Mira
  expect(a.init.rows.map(r => r.name)).toEqual(['Goblin', 'Character 1']); expect(a.log[0].label).toBe('Longsword attack · Character 1');
  expect(JSON.stringify(a)).not.toMatch(/Thorn|Ryan/);
  expect(nameTable(bag()).length).toBe(table.length);
});
test('@quick the blob has no remap table, no wall-clock times, and a format stamp', () => {
  const created = 1_800_000_002_000, { blob, table } = buildBlob({ bag: bag(), ui: { room: 'play' }, seed: 5, viewport: { w: 390, h: 844 }, build: { app: '4.3.1', engine: 'e7', sha: 'abc' }, anon: true, created });
  expect(blob.fmt).toBe(FMT); expect(blob.anon).toBe(true); expect(table.length).toBeGreaterThan(3);
  const s = JSON.stringify(blob), sn = JSON.stringify(blob.snapshot); expect(s).not.toContain('Thorn'); expect(sn).not.toMatch(/18000000\d{5}/);
  expect(blob.snapshot.bag.log[0].ts).toBe(-1000); expect(blob.snapshot.ui.room).toBe('play');
  expect(buildBlob({ bag: bag(), ui: {}, viewport: {}, build: {}, anon: false, created }).blob.snapshot.bag.characters[0].name).toBe('Thorn');
});
test('@quick small blobs stay plain JSON, big ones round-trip through gzip, bad ones are refused', async () => {
  const small = buildBlob({ bag: bag(), ui: {}, viewport: {}, build: {}, anon: false }).blob, e1 = await encodeBlob(small);
  expect(e1.compressed).toBe(false); expect((await decodeBlob(e1.text)).snapshot.bag.name).toBe('Ryan Bag');
  const big = bag(); big.log = Array.from({ length: 3000 }, (_, i) => ({ label: 'roll ' + i + ' '.repeat(5), total: String(i) }));
  const bb = buildBlob({ bag: big, ui: {}, viewport: {}, build: {}, anon: false }).blob, e2 = await encodeBlob(bb);
  expect(JSON.stringify(bb).length).toBeGreaterThan(SIZE_LIMIT); expect(e2.compressed).toBe(true); expect(e2.text.startsWith('pd1z:')).toBe(true); expect(e2.bytes).toBeLessThan(JSON.stringify(bb).length);
  expect((await decodeBlob(e2.text)).snapshot.bag.log.length).toBe(3000);
  await expect(decodeBlob('{"fmt":"pd-replay/2"}')).rejects.toThrow(/format pd-replay\/2/); await expect(decodeBlob('nope')).rejects.toThrow(/not debug info/); await expect(decodeBlob('{"a":1}')).rejects.toThrow(/not Pretty Dice/);
});
test('@quick absoluteTimes puts the clock back', () => {
  const created = 1_800_000_002_000, { blob } = buildBlob({ bag: bag(), ui: {}, viewport: {}, build: {}, anon: false, created });
  expect(absoluteTimes(blob.snapshot.bag, created).log[0].ts).toBe(1_800_000_001_000);
});
