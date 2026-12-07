import { describe, expect, it } from 'vitest';
import { layoutWalls, wallPieceMesh, meshStats, signedArea, r3, type LayerIn, type WallIn, type WallOpeningCut, type TopProfile, type P2 } from '../src/index.ts';
import { golden } from './golden.ts';

const L = (role: LayerIn['role'], thickness: number, isCore = false): LayerIn => ({ role, materialId: `m.${role}`, thickness, isCore });
const A: Record<string, LayerIn[]> = {
  etics: [L('finish-ext', 20), L('insulation', 150), L('structure', 300, true), L('finish-int', 15)],
  brick510: [L('structure', 510, true), L('finish-int', 20)],
  frame: [L('cladding', 22), L('ventilation-gap', 25), L('wind-barrier', 15), L('structure', 195, true), L('vapor-barrier', 1), L('service-cavity', 45), L('board', 13)],
  cavity: [L('cladding', 115), L('ventilation-gap', 40), L('insulation', 150), L('structure', 240, true), L('finish-int', 15)],
  log: [L('structure', 250, true)],
  partition: [L('finish-int', 10), L('structure', 120, true), L('finish-int', 10)],
  plasterboard: [L('board', 13), L('structure', 75, true), L('board', 13)],
};
const P = (x: number, y: number): P2 => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
const W = (id: string, a: P2, b: P2, layers: LayerIn[], axisRef?: WallIn['axisRef']): WallIn => ({ id, start: a, end: b, layers, axisRef });
const rad = (d: number) => (d * Math.PI) / 180;

function lCorner(angleDeg: number, la: LayerIn[], lb: LayerIn[] = la, axisRef?: WallIn['axisRef']): WallIn[] {
  // A runs +x and ends at the corner; B leaves the corner turning left by (180 - angle)
  const turn = rad(180 - angleDeg);
  return [W('A', P(0, 0), P(5000, 0), la, axisRef), W('B', P(5000, 0), P(5000 + 4000 * Math.cos(turn), 4000 * Math.sin(turn)), lb, axisRef)];
}
function ring(pts: P2[], layers: LayerIn[]): WallIn[] {
  return pts.map((p, i) => W(`W${i}`, p, pts[(i + 1) % pts.length]!, layers));
}
const rect = (w: number, d: number) => [P(0, 0), P(w, 0), P(w, d), P(0, d)];

// ---------- geometry checks ----------
function clip(subject: P2[], clipPoly: P2[]): P2[] {
  let out = subject;
  const ccw = signedArea(clipPoly) > 0;
  for (let i = 0; i < clipPoly.length && out.length; i++) {
    const a = clipPoly[i]!, b = clipPoly[(i + 1) % clipPoly.length]!;
    const inside = (p: P2) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) * (ccw ? 1 : -1) >= -1e-9;
    const input = out; out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!, q = input[(j + 1) % input.length]!;
      const ip = inside(p), iq = inside(q);
      if (ip) out.push(p);
      if (ip !== iq) {
        const d1 = { x: q.x - p.x, y: q.y - p.y }, d2 = { x: b.x - a.x, y: b.y - a.y };
        const t = ((a.x - p.x) * d2.y - (a.y - p.y) * d2.x) / (d1.x * d2.y - d1.y * d2.x);
        out.push({ x: p.x + d1.x * t, y: p.y + d1.y * t });
      }
    }
  }
  return out;
}
function convex(poly: P2[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!, c = poly[(i + 2) % poly.length]!;
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) < 1e-6) continue;
    if (sign === 0) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) return false;
  }
  return true;
}

interface Opts { openings?: Record<string, WallOpeningCut[]>; top?: number | TopProfile; noOverlap?: boolean; area?: number }

function run(name: string, walls: WallIn[], opts: Opts = {}) {
  const lay = layoutWalls(walls);
  const top = opts.top ?? 2800;
  let total = 0;
  const perWall: Record<string, number> = {};
  for (const p of lay.pieces) {
    const { mesh } = wallPieceMesh(lay.frames[p.wallId]!, p, 0, top, opts.openings?.[p.wallId] ?? []);
    const s = meshStats(mesh);
    expect(s.closed, `${name}: ${p.wallId}/${p.layer} closed`).toBe(true);
    expect(s.volumeM3, `${name}: ${p.wallId}/${p.layer} volume`).toBeGreaterThan(0);
    total += s.volumeM3;
    perWall[p.wallId] = (perWall[p.wallId] ?? 0) + s.volumeM3;
    expect(signedArea(p.polygon), `${name}: piece polygon orientation`).toBeGreaterThan(0);
  }
  if (opts.noOverlap !== false) {
    const polys = lay.pieces.map((p) => p.polygon);
    for (let i = 0; i < polys.length; i++) {
      for (let j = i + 1; j < polys.length; j++) {
        if (!convex(polys[j]!)) continue;
        const inter = clip(polys[i]!, polys[j]!);
        const a = inter.length >= 3 ? Math.abs(signedArea(inter)) : 0;
        expect(a, `${name}: overlap ${lay.pieces[i]!.wallId}/${lay.pieces[i]!.layer} x ${lay.pieces[j]!.wallId}/${lay.pieces[j]!.layer}`).toBeLessThan(1);
      }
    }
  }
  if (opts.area !== undefined) {
    const planArea = lay.pieces.reduce((s, p) => s + signedArea(p.polygon), 0);
    expect(planArea / 1e6).toBeCloseTo(opts.area, 4);
  }
  golden(`wall-${name}`, {
    joins: lay.joins.map((j) => `${j.kind}:${j.walls.join(',')}`),
    volumeM3: r3(total, 4),
    perWall: Object.fromEntries(Object.entries(perWall).map(([k, v]) => [k, r3(v, 4)])),
    pieces: lay.pieces.map((p) => `${p.wallId}/${p.layer}/${p.role} o[${r3(p.o1, 1)},${r3(p.o2, 1)}] u1[${r3(p.u1[0], 1)},${r3(p.u1[1], 1)}] u2[${r3(p.u2[0], 1)},${r3(p.u2[1], 1)}]`),
  });
  return lay;
}

describe('L corners at 90° per assembly', () => {
  for (const name of Object.keys(A)) it(`L90 ${name}`, () => { run(`L90-${name}`, lCorner(90, A[name]!)); });
  it('L90 etics x brick510 (mixed assemblies)', () => { run('L90-etics-brick', lCorner(90, A.etics!, A.brick510), { noOverlap: false }); });
  it('L90 frame x etics (mixed assemblies)', () => { run('L90-frame-etics', lCorner(90, A.frame!, A.etics), { noOverlap: false }); });
});

describe('L corners at other angles', () => {
  for (const ang of [45, 60, 75, 105, 120, 135, 150]) it(`L${ang} etics`, () => { run(`L${ang}-etics`, lCorner(ang, A.etics!)); });
});

describe('axis reference', () => {
  for (const ref of ['core-center', 'exterior-face', 'interior-face', 'center'] as const) {
    it(`axis ${ref}`, () => {
      const lay = run(`axis-${ref}`, lCorner(90, A.etics!, A.etics, ref));
      const f = lay.frames.A!;
      const expected = { 'core-center': -320, 'exterior-face': 0, 'interior-face': -485, center: -242.5 }[ref];
      expect(f.extFace).toBeCloseTo(expected, 6);
    });
  }
});

describe('T joins', () => {
  it('partition into etics wall (inside)', () => {
    const lay = run('T-etics-partition', [W('H', P(0, 0), P(8000, 0), A.etics!), W('P', P(3000, 0), P(3000, 4000), A.partition!)]);
    // interior plaster of the host is interrupted where the partition structure passes
    const plaster = lay.pieces.filter((p) => p.wallId === 'H' && p.role === 'finish-int');
    expect(plaster).toHaveLength(2);
    const pStruct = lay.pieces.find((p) => p.wallId === 'P' && p.role === 'structure')!;
    expect(pStruct.u1[0]).toBeCloseTo(150, 6); // reaches the host structure face
  });
  it('partition into brick wall', () => { run('T-brick-partition', [W('H', P(0, 0), P(8000, 0), A.brick510!), W('P', P(4000, 0), P(4000, 5000), A.partition!)]); });
  it('plasterboard into partition', () => { run('T-partition-plasterboard', [W('H', P(0, 0), P(6000, 0), A.partition!), W('P', P(2500, 0), P(2500, 3000), A.plasterboard!)]); });
  it('partition ending at the start of its host from the other side', () => { run('T-partition-reverse', [W('H', P(8000, 0), P(0, 0), A.etics!), W('P', P(4000, 0), P(4000, -4000), A.partition!)]); });
  it('oblique partition (60°)', () => { run('T-oblique', [W('H', P(0, 0), P(8000, 0), A.etics!), W('P', P(3000, 0), P(3000 + 4000 * Math.cos(rad(60)), 4000 * Math.sin(rad(60))), A.partition!)]); });
  it('garden wall attached outside', () => { run('T-outside', [W('H', P(0, 0), P(8000, 0), A.etics!), W('P', P(4000, 0), P(4000, -3000), A.log!)]); });
});

describe('X joins', () => {
  it('partition x partition', () => { run('X-partitions', [W('A', P(0, 2000), P(6000, 2000), A.partition!), W('B', P(3000, 0), P(3000, 5000), A.partition!)]); });
  it('plasterboard crosses partition (weaker is split)', () => {
    const lay = run('X-pb-partition', [W('A', P(0, 2000), P(6000, 2000), A.plasterboard!), W('B', P(3000, 0), P(3000, 5000), A.partition!)]);
    expect(lay.pieces.filter((p) => p.wallId === 'A' && p.role === 'structure')).toHaveLength(2);
  });
  it('oblique crossing', () => { run('X-oblique', [W('A', P(0, 0), P(6000, 3000), A.partition!), W('B', P(0, 3000), P(6000, 0), A.partition!)]); });
});

describe('collinear, free ends, multi-way nodes', () => {
  it('collinear same assembly', () => { run('collinear', [W('A', P(0, 0), P(4000, 0), A.etics!), W('B', P(4000, 0), P(9000, 0), A.etics!)], { area: 9 * 0.485 }); });
  it('collinear different thickness', () => { run('collinear-mixed', [W('A', P(0, 0), P(4000, 0), A.etics!), W('B', P(4000, 0), P(9000, 0), A.brick510!)], { noOverlap: false }); });
  it('single free wall', () => { run('free', [W('A', P(0, 0), P(6000, 0), A.brick510!)], { area: 6 * 0.53 }); });
  it('three ends at one node', () => { run('node-3', [W('A', P(0, 0), P(4000, 0), A.partition!), W('B', P(4000, 0), P(8000, 0), A.partition!), W('C', P(4000, 0), P(4000, 3000), A.partition!)]); });
  it('four ends at one node', () => { run('node-4', [W('A', P(0, 0), P(4000, 0), A.partition!), W('B', P(4000, 0), P(8000, 0), A.partition!), W('C', P(4000, 0), P(4000, 3000), A.partition!), W('D', P(4000, 0), P(4000, -3000), A.partition!)]); });
  it('very short wall between two corners', () => { run('short-wall', [W('A', P(0, 0), P(5000, 0), A.brick510!), W('B', P(5000, 0), P(5000, 400), A.brick510!), W('C', P(5000, 400), P(9000, 400), A.brick510!)], { noOverlap: false }); });
});

describe('closed rings and plans', () => {
  it('rectangle etics: plan area = outer - inner', () => {
    run('ring-rect-etics', ring(rect(10000, 8000), A.etics!), { area: ((10000 + 640) * (8000 + 640) - (10000 - 330) * (8000 - 330)) / 1e6 });
  });
  it('rectangle brick510', () => { run('ring-rect-brick', ring(rect(9000, 7000), A.brick510!), { area: ((9000 + 510) * (7000 + 510) - (9000 - 550) * (7000 - 550)) / 1e6 }); });
  it('rectangle timber frame', () => { run('ring-rect-frame', ring(rect(12000, 6000), A.frame!)); });
  it('rectangle cavity wall', () => { run('ring-rect-cavity', ring(rect(8000, 8000), A.cavity!)); });
  it('L-shaped house ring with re-entrant corner', () => { run('ring-L', ring([P(0, 0), P(12000, 0), P(12000, 6000), P(6000, 6000), P(6000, 11000), P(0, 11000)], A.etics!)); });
  it('hexagon ring', () => { run('ring-hexagon', ring(Array.from({ length: 6 }, (_, i) => P(6000 * Math.cos((i * Math.PI) / 3), 6000 * Math.sin((i * Math.PI) / 3))), A.brick510!)); });
  it('clockwise ring still closes', () => { run('ring-cw', ring([...rect(8000, 6000)].reverse(), A.brick510!)); });
  it('house with two crossing partitions', () => {
    run('plan-partitions', [...ring(rect(10000, 8000), A.etics!), W('E', P(4000, 0), P(4000, 8000), A.partition!), W('F', P(0, 4000), P(10000, 4000), A.partition!)]);
  });
});

describe('openings', () => {
  const host = () => ring(rect(10000, 8000), A.etics!);
  const win = (id: string, u: number, w = 1500, sill = 850, h = 1500): WallOpeningCut => ({ id, u0: u - w / 2, u1: u + w / 2, z0: sill, z1: sill + h });
  it('one window', () => {
    run('open-window', host(), { openings: { W0: [win('w1', 5000)] } });
  });
  it('window volume is exactly removed', () => {
    const a = layoutWalls([W('A', P(0, 0), P(6000, 0), A.brick510!)]);
    const vol = (ops: WallOpeningCut[]) => a.pieces.reduce((s, p) => s + meshStats(wallPieceMesh(a.frames.A!, p, 0, 2800, ops).mesh).volumeM3, 0);
    expect(vol([]) - vol([win('w', 3000, 1200, 900, 1400)])).toBeCloseTo(1.2 * 1.4 * 0.53, 6);
  });
  it('door', () => { run('open-door', host(), { openings: { W0: [{ id: 'd', u0: 4000, u1: 5000, z0: 0, z1: 2100 }] } }); });
  it('two windows and a door', () => { run('open-multi', host(), { openings: { W0: [win('a', 2000), { id: 'd', u0: 4500, u1: 5500, z0: 0, z1: 2100 }, win('b', 8000)] } }); });
  it('window clipped at a corner', () => { run('open-clipped', host(), { openings: { W0: [win('c', 300, 1200)] } }); });
  it('French door (full height)', () => { run('open-french', host(), { openings: { W1: [{ id: 'f', u0: 2000, u1: 3800, z0: 0, z1: 2400 }] } }); });
  it('two windows with aligned heads and sills (no T-junctions)', () => {
    run('open-aligned', host(), { openings: { W1: [win('a', 2375, 1200), win('b', 7125, 1200)], W0: [win('c', 2000), win('d', 5000), win('e', 8000)] } });
  });
  it('basement window strip', () => { run('open-basement', host(), { openings: { W2: [win('b', 3000, 900, 2100, 500)] } }); });
});

describe('sloped tops (gable walls follow the roof)', () => {
  const gableTop: TopProfile = {
    at: (p) => 2800 + Math.max(0, 4000 - Math.abs(p.x - 4000)),
    breaks: (a, b) => {
      const t = (4000 - a.x) / (b.x - a.x);
      return t > 0 && t < 1 && Number.isFinite(t) ? [0, t, 1] : [0, 1];
    },
  };
  it('gable wall', () => { run('gable-top', [W('G', P(0, 0), P(8000, 0), A.brick510!)], { top: gableTop }); });
  it('gable wall with attic window', () => { run('gable-top-window', [W('G', P(0, 0), P(8000, 0), A.brick510!)], { top: gableTop, openings: { G: [{ id: 'a', u0: 3400, u1: 4600, z0: 3600, z1: 4800 }] } }); });
  it('gable walls in an L corner', () => { run('gable-top-corner', lCorner(90, A.etics!), { top: gableTop }); });
});

describe('joins at other angles', () => {
  for (const ang of [30, 45, 120, 150]) {
    it(`T at ${ang}°`, () => {
      run(`T-${ang}`, [W('H', P(0, 0), P(10000, 0), A.etics!), W('P', P(5000, 0), P(5000 + 4000 * Math.cos(rad(ang)), 4000 * Math.sin(rad(ang))), A.partition!)]);
    });
  }
  for (const ang of [30, 60]) {
    it(`X at ${ang}°`, () => {
      const c = Math.cos(rad(ang)) * 3000, s = Math.sin(rad(ang)) * 3000;
      run(`X-${ang}`, [W('A', P(-4000, 0), P(4000, 0), A.partition!), W('B', P(-c, -s), P(c, s), A.plasterboard!)]);
    });
  }
  for (const ang of [60, 120]) {
    it(`L ${ang}° with mixed assemblies`, () => { run(`L${ang}-etics-brick`, lCorner(ang, A.etics!, A.brick510), { noOverlap: false }); });
  }
});

describe('review regressions', () => {
  it('partition meeting two collinear walls that run in opposite directions splits the layers on its own side', () => {
    const lay = run('T-collinear-opposite', [
      W('H1', P(5000, 0), P(0, 0), A.etics!), W('H2', P(5000, 0), P(10000, 0), A.etics!), W('P', P(5000, 0), P(5000, 4000), A.partition!),
    ], { noOverlap: false });
    // both hosts start at the node (u = 0); the partition (core 120 mm) stands on +y
    for (const id of ['H1', 'H2']) {
      const f = lay.frames[id]!;
      const startU = (role: string) => Math.min(...lay.pieces.filter((p) => p.wallId === id && p.role === role).map((p) => Math.min(p.u1[0], p.u2[0])));
      const facing = f.n.y > 0 ? ['finish-int'] : ['finish-ext', 'insulation'];
      const away = f.n.y > 0 ? ['finish-ext', 'insulation'] : ['finish-int'];
      for (const r of facing) expect(startU(r), `${id} ${r} stops at the partition`).toBeGreaterThan(59);
      for (const r of away) expect(startU(r), `${id} ${r} runs to the node`).toBeLessThan(1);
    }
  });
});
