// Solid export, slice 1 (docs/design/stl-3mf-export-design.md): watertight solid with numerals cut in as true relief, binary STL, print orientation.
import { test, expect } from './helpers/app.mjs';

const SHAPES = ['d6', 'd20', 'd7'];   // d7 = the default oddball (~barrel)
const build = async (app, shape, o = {}) => {
  await app.run(async (pd, [shape, radius]) => {
    const s = pd.state; s.shape = shape; s.radius = radius; s.panel = 0; s.numRaised = false; s.filigree = 'none'; s.numSize = .65; s.numRot = 0; s.d6Style = 'numbers'; s.sizeMm = null;
    await pd.buildDice();
  }, [shape, o.radius ?? 0]);
};
const planeVolume = app => app.run(pd => {   // independent body volume: sum of (1/3) * plane distance * face area, in object units
  const d = pd.dice[0]; let v = 0;
  for (const f of d.faces) { const P = f.idx.map(i => d.verts[i]); let ax = 0, ay = 0, az = 0;
    for (let k = 1; k < P.length - 1; k++) { const u = [P[k].x - P[0].x, P[k].y - P[0].y, P[k].z - P[0].z], w = [P[k + 1].x - P[0].x, P[k + 1].y - P[0].y, P[k + 1].z - P[0].z];
      ax += u[1] * w[2] - u[2] * w[1]; ay += u[2] * w[0] - u[0] * w[2]; az += u[0] * w[1] - u[1] * w[0]; }
    v += f.d * Math.hypot(ax, ay, az) / 2 / 3; }
  return v;
});

for (const shape of SHAPES) {
  test(`export ${shape}: watertight, body volume analytic, numerals cut, bbox = size_mm, STL parses`, async ({ shared: app }) => {
    await app.reset(1); await build(app, shape);
    const base = await planeVolume(app);
    const r = await app.run(pd => pd.exportSolid({ stl: true }));
    const s = r.stats;
    expect(s.watertight).toBe(true); expect(s.volume).toBeGreaterThan(0);
    // body volume = (size/restHeight)^3 * the independent plane-volume (radius 0: the hull is the plain polyhedron)
    expect(Math.abs(s.bodyVolume / (base * s.k ** 3) - 1)).toBeLessThan(.03);
    expect(s.cutVolume).toBeGreaterThan(0); expect(s.cutVolume / s.bodyVolume).toBeLessThan(.05); expect(s.volume).toBeCloseTo(s.bodyVolume - s.cutVolume, 0);
    expect(s.minZ).toBeCloseTo(0, 3);
    if (shape === 'd6') expect(s.dims.map(v => +v.toFixed(2))).toEqual([16, 16, 16]);   // default 16 mm face to face
    if (shape === 'd20') expect(s.dims[2]).toBeCloseTo(22, 1);                         // across flats, flat face down
    if (shape === 'd7') { expect(s.autoSize).toBe(true); expect(s.sizeMm).toBeGreaterThanOrEqual(16); expect(s.sizeMm).toBeLessThanOrEqual(50); }
    const u8 = Buffer.from(r.stl, 'base64'), n = u8.readUInt32LE(80);
    expect(u8.length).toBe(84 + n * 50); expect(n).toBe(s.triangles);
    let bad = 0; for (let t = 0; t < n; t++) for (let q = 0; q < 12; q++) if (!Number.isFinite(u8.readFloatLE(84 + t * 50 + q * 4))) bad++;
    expect(bad).toBe(0);
    expect(u8.subarray(0, 11).toString()).toBe('Pretty Dice');
  });
}

test('export: given size_mm sets the size; the design JSON carries it and old designs backfill', async ({ shared: app }) => {
  await app.reset(1); await build(app, 'd6');
  const r = await app.run(async pd => {
    const a = pd.designToJSON(); pd.state.sizeMm = 20; const b = pd.designToJSON(); const e = await pd.exportSolid({});
    await pd.loadDesign({ ...a, print: undefined }); const back = pd.state.sizeMm; await pd.loadDesign({ ...b }); return { a: a.print ?? null, b: b.print, dims: e.stats.dims, back, again: pd.state.sizeMm };
  });
  expect(r.a).toBeNull(); expect(r.b).toEqual({ size_mm: 20 }); expect(r.dims.map(v => +v.toFixed(1))).toEqual([20, 20, 20]); expect(r.back).toBeNull(); expect(r.again).toBe(20);
});

test('export d20: tip down has min z 0, one lowest point, the same volume as flat down; flat down has a flat bottom', async ({ shared: app }) => {
  await app.reset(1); await build(app, 'd20', { radius: .04 });
  const [flat, tip, tipFlat] = await app.run(async pd => [await pd.exportSolid({}), await pd.exportSolid({ orient: 'tip' }), await pd.exportSolid({ orient: 'tip', tipFlat: true })]);
  expect(flat.stats.bottomArea).toBeGreaterThan(50); expect(flat.stats.minZ).toBeCloseTo(0, 3);
  expect(tip.stats.minZ).toBeCloseTo(0, 3); expect(tip.stats.bottomArea).toBeLessThan(.01); expect(tip.stats.lowestVertexCount).toBeLessThanOrEqual(2);
  expect(Math.abs(tip.stats.volume / flat.stats.volume - 1)).toBeLessThan(.001);
  expect(tip.stats.orient).toBe('tip'); expect(tip.note).toMatch(/supports/);
  expect(tipFlat.stats.minZ).toBeCloseTo(0, 3); expect(tipFlat.stats.bottomArea).toBeGreaterThan(.3); expect(tipFlat.stats.bottomArea).toBeLessThan(2); expect(tipFlat.stats.volume).toBeLessThan(tip.stats.volume);
  expect(tipFlat.stats.tipFlatDia).toBeGreaterThan(.7); expect(tipFlat.stats.tipFlatDia).toBeLessThan(1.3);
});

test('export: numerals still cut with face panels on and a tuned look (no crash); depth is capped on small faces', async ({ shared: app }) => {
  await app.reset(1); await build(app, 'd20', { radius: .04 });
  const r = await app.run(async pd => { pd.state.panel = .1; await pd.buildDice(); return pd.exportSolid({ depth: 2 }); });
  expect(r.stats.watertight).toBe(true); expect(r.warnings.join(' ')).toMatch(/panels are not in this export/); expect(r.warnings.join(' ')).toMatch(/Depth was reduced/);
});

// Mirror regression: numerals must read correctly viewed from outside (right = up x n, canvas y flipped). Samples points inside the atlas glyph (ink) and inside its left-right mirror only,
// maps them into the face frame, and ray-casts the exported mesh: glyph points must be cut away (void), mirror-only points must still be material.
for (const [shape, labs] of [['d6', [2, 3, 5, 6]], ['d20', [2, 3, 6, 9]]]) {
  test(`export ${shape}: numerals ${labs.join(',')} are not mirrored (asymmetric glyph samples are cut, mirror samples are material)`, async ({ shared: app }) => {
    await app.reset(1); await build(app, shape, { radius: .04 });
    const res = await app.run(async (pd, labs) => {
      const d = pd.dice[0], r = await pd.exportSolid({ depth: .4, stl: true }), { k, place } = r.stats, u8 = Uint8Array.from(atob(r.stl), c => c.charCodeAt(0)), dv = new DataView(u8.buffer), nt = dv.getUint32(80, true), pos = new Float32Array(nt * 9), tri = Uint32Array.from({ length: nt * 3 }, (_, q) => q);
      for (let q = 0; q < nt * 9; q++) pos[q] = dv.getFloat32(84 + Math.floor(q / 9) * 50 + 12 + (q % 9) * 4, true);
      const img = d.atlas.bump.image, cw = img.width / d.atlas.cols, ch = img.height / d.atlas.rows;
      const cx = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, ink = (x, y) => cx[(Math.round(y) * img.width + Math.round(x)) * 4] < 90;
      const m = place.rot, tp = (v, w) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + w * place.shift[0], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + w * place.shift[1], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + w * place.shift[2]];
      const hits = (o, dir) => { let c = 0; for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, cc = tri[t + 2] * 3; const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[cc] - pos[a], pos[cc + 1] - pos[a + 1], pos[cc + 2] - pos[a + 2]];
        const p = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) continue;
        const s = [o[0] - pos[a], o[1] - pos[a + 1], o[2] - pos[a + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
        if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 1e-6) c++; } return c; };
      const out = {};
      for (const lab of labs) { const i = d.labs.indexOf(lab), f = d.frames[i], col = i % d.atlas.cols, row = Math.floor(i / d.atlas.cols), px0 = (col + .5) * cw, py0 = (row + .5) * ch, sc = f.opx * k * cw / d.atlas.cell;   // mm per atlas pixel
        const nW = tp(f.n.toArray(), 0), at = (x, y, z) => { const C = f.C.toArray().map(v => v * k), q = [0, 1, 2].map(j => C[j] + f.right.getComponent(j) * x + f.up.getComponent(j) * y - f.n.getComponent(j) * z); return tp(q, 1); };
        let glyph = 0, gv = 0, mir = 0, mm = 0;
        for (let y = py0 - ch * .45; y < py0 + ch * .45; y += 1) for (let x = px0 - cw * .45; x < px0 + cw * .45; x += 1) { const mx = 2 * px0 - x, a = ink(x, y), b = ink(mx, y), P = at((x - px0) * sc, -(y - py0) * sc, .1);
          if (a && !b && ink(x - 3, y) && ink(x + 3, y) && ink(x, y - 3) && ink(x, y + 3)) { glyph++; if (hits(P, nW) === 0) gv++; } else if (!a && b && ![[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4], [-4, 4], [4, -4]].some(([dx, dy]) => ink(x + dx, y + dy))) { mir++; if (hits(P, nW) === 1) mm++; } }
        out[lab] = { glyph, voidFrac: gv / Math.max(1, glyph), mir, matFrac: mm / Math.max(1, mir) }; }
      return out; }, labs);
    for (const lab of labs) { const o = res[lab]; expect(o.glyph, `label ${lab} glyph samples`).toBeGreaterThan(20); expect(o.mir).toBeGreaterThan(20); expect(o.voidFrac, `label ${lab} glyph points cut`).toBeGreaterThan(.8); expect(o.matFrac, `label ${lab} mirror-only points material`).toBeGreaterThan(.6); }
  });
}

test('word die export: watertight, and the cut matches the on-screen ink (PD-294.5)', async ({ shared: app }) => {
  await app.reset(1);
  const r = await app.run(async pd => {
    pd.state.notation = 'd3~d6{"Red","Green","Blue sky"}'; pd.state.shape = 'custom'; pd.state.numRaised = false; pd.state.filigree = 'none'; pd.state.panel = 0; pd.state.radius = 0;
    await pd.buildDice();
    const d = pd.dice[0], a = d.atlas, g = a.mask.image.getContext('2d'), e = await pd.exportSolid({ stl: true, grow: 0, depth: 1 }), k = e.stats.k;
    let mm2 = 0;
    a.info.forEach((inf, i) => { if (!inf.items || !d.frames[i]) return; const id = g.getImageData((i % a.cols) * a.cell, Math.floor(i / a.cols) * a.cell, a.cell, a.cell).data; let cnt = 0; for (let q = 0; q < id.length; q += 4) if (id[q] > 127) cnt++; mm2 += cnt * (d.frames[i].opx * k) ** 2; });
    return { wt: e.stats.watertight, ratio: e.stats.cutVolume / mm2 };   // depth 1 mm, no grow: cut volume = ink area x depth
  });
  expect(r.wt).toBe(true); expect(r.ratio).toBeGreaterThan(.9); expect(r.ratio).toBeLessThan(1.1);
});
