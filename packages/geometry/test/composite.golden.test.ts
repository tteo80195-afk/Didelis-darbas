import { describe, expect, it } from 'vitest';
import type { RoofSpec } from '@hc/schema';
import { generateVolumeRoofs, sharesLine, meshStats, roofFaceMesh, r3, type P2, type RoofResult } from '../src/index.ts';
import { golden } from './golden.ts';

const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const spec = (s: Partial<RoofSpec>): RoofSpec => ({ shape: 'gable', pitchDeg: 40, eaveOverhang: 400, vergeOverhang: 300, ridgeEdge: 0, thickness: 250, components: {}, ...s }) as RoofSpec;

function summary(r: RoofResult) {
  return {
    eaveZ: r3(r.eaveZ, 1), ridgeZ: r3(r.ridgeZ, 1), areaM2: r3(r.areaM2, 3),
    eaveOutline: r.eaveOutline.map((p) => [r3(p.x, 1), r3(p.y, 1)]),
    faces: r.faces.map((f) => `${f.edge}/${f.step} ${f.vertical ? 'vertical' : r3(f.slopeDeg, 2)}`),
  };
}

function ok(res: ReturnType<typeof generateVolumeRoofs>) {
  for (const r of res) {
    expect('roof' in r, 'error' in r ? r.error : '').toBe(true);
    if ('roof' in r) for (const f of r.roof.faces) {
      const m = roofFaceMesh(f, 250);
      if (m.indices.length) expect(meshStats(m).closed).toBe(true);
    }
  }
  return res as Extract<(typeof res)[number], { roof: RoofResult }>[];
}

describe('sharesLine', () => {
  it('detects collinear overlap and ignores touching corners', () => {
    expect(sharesLine({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 500, y: 0 }, { x: 2000, y: 0 })).toBe(true);
    expect(sharesLine({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 0 }, { x: 2000, y: 0 })).toBe(false);
    expect(sharesLine({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 500, y: 5 }, { x: 2000, y: 5 })).toBe(false);
    expect(sharesLine({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 900, y: 0 }, { x: 0, y: 0 })).toBe(true);
  });
});

describe('composite roofs', () => {
  it('single volume is unchanged', () => {
    const [r] = ok(generateVolumeRoofs([{ id: 'main', footprint: rect(0, 0, 10000, 8000), spec: spec({}), wallPlateZ: 3000 }]));
    expect(r!.abutting).toEqual([]);
    expect(r!.roof.ridgeZ - 3000).toBeCloseTo(4000 * Math.tan((40 * Math.PI) / 180), 3);
  });

  it('low garage annex at the gable end stops at the wall', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 10000, 8000), spec: spec({}), wallPlateZ: 5500 },
      { id: 'garage', footprint: rect(10000, 0, 14000, 6000), spec: spec({ pitchDeg: 25, ridgeEdge: 1 }), wallPlateZ: 2600 },
    ]));
    const g = res[1]!;
    expect(g.abutting).toEqual(['main']);
    // the garage roof's shared edge is vertical with no overhang: the eave outline touches x = 10000
    expect(Math.min(...g.roof.eaveOutline.map((p) => p.x))).toBeCloseTo(10000, 3);
    golden('composite-garage-annex', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });

  it('lean-to (mono-pitch) against the long wall', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 10000, 8000), spec: spec({ pitchDeg: 45 }), wallPlateZ: 3000 },
      { id: 'shed', footprint: rect(2000, -3000, 8000, 0), spec: spec({ shape: 'mono-pitch', pitchDeg: 15, ridgeEdge: 0 }), wallPlateZ: 1800 },
    ]));
    const shed = res[1]!;
    expect(shed.abutting).toEqual(['main']);
    expect(Math.max(...shed.roof.eaveOutline.map((p) => p.y))).toBeCloseTo(0, 3);
    golden('composite-lean-to', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });

  it('cross gable: the wing roof runs into the main roof until buried', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 12000, 8000), spec: spec({ pitchDeg: 45 }), wallPlateZ: 3000 },
      { id: 'wing', footprint: rect(3000, -5000, 8000, 0), spec: spec({ pitchDeg: 45, ridgeEdge: 1 }), wallPlateZ: 3000 },
    ]));
    const [main, wing] = res;
    expect(wing!.abutting).toEqual(['main']);
    // wing ridge = 3000 + 2500; main surface reaches it 2500 mm inside the main wall (+ roof thickness margin)
    const reach = Math.max(...wing!.roof.eaveOutline.map((p) => p.y));
    expect(reach).toBeGreaterThan(2500);
    expect(reach).toBeLessThan(2500 + 250 / Math.sin(Math.PI / 4) + 200);
    expect(main!.roof.ridgeZ).toBeGreaterThan(wing!.roof.ridgeZ);
    golden('composite-cross-gable', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });

  it('two-storey main with one-storey hip wing', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 9000, 9000), spec: spec({ shape: 'hip', pitchDeg: 30 }), wallPlateZ: 6000 },
      { id: 'wing', footprint: rect(9000, 2000, 15000, 7000), spec: spec({ shape: 'hip', pitchDeg: 30 }), wallPlateZ: 3000 },
    ]));
    expect(res[1]!.abutting).toEqual(['main']);
    golden('composite-hip-wing', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });

  it('flat-roofed annex next to a gable house', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 10000, 8000), spec: spec({ pitchDeg: 35 }), wallPlateZ: 3000 },
      { id: 'annex', footprint: rect(-4000, 1000, 0, 7000), spec: spec({ shape: 'flat', pitchDeg: 0 }), wallPlateZ: 3000 },
    ]));
    expect(res[1]!.abutting).toEqual(['main']);
    expect(Math.max(...res[1]!.roof.eaveOutline.map((p) => p.x))).toBeCloseTo(0, 3);
    golden('composite-flat-annex', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });

  it('separate volumes do not interact', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'house', footprint: rect(0, 0, 10000, 8000), spec: spec({}), wallPlateZ: 3000 },
      { id: 'barn', footprint: rect(15000, 0, 25000, 6000), spec: spec({}), wallPlateZ: 3000 },
    ]));
    expect(res.map((r) => r.abutting)).toEqual([[], []]);
  });

  it('T: wings on both sides of a long main house', () => {
    const res = ok(generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 16000, 8000), spec: spec({ pitchDeg: 40 }), wallPlateZ: 3000 },
      { id: 'front', footprint: rect(5000, -4000, 10000, 0), spec: spec({ pitchDeg: 40, ridgeEdge: 1 }), wallPlateZ: 3000 },
      { id: 'back', footprint: rect(9000, 8000, 13000, 12000), spec: spec({ pitchDeg: 40, ridgeEdge: 1 }), wallPlateZ: 3000 },
    ]));
    expect(res.slice(1).map((r) => r.abutting)).toEqual([['main'], ['main']]);
    golden('composite-t-wings', res.map((r) => ({ id: r.id, ...summary(r.roof) })));
  });
});

describe('mitred roof slabs', () => {
  it('ridge: both slab tops meet on the ridge plane, no groove', async () => {
    const { generateRoof, roofMeshes, meshStats: ms } = await import('../src/index.ts');
    const roof = generateRoof(rect(0, 0, 10000, 8000), spec({ pitchDeg: 45, vergeOverhang: 0 }), 3000);
    const meshes = roofMeshes(roof, 300);
    expect(meshes.length).toBe(2);
    for (const m of meshes) expect(ms(m.mesh).closed).toBe(true);
    // highest top vertex sits on the ridge line (y = 4000) at ridge + t / cos(45°)
    let top = { y: 0, z: -Infinity };
    for (const m of meshes) for (let i = 0; i < m.mesh.positions.length; i += 3) if (m.mesh.positions[i + 2]! > top.z) top = { y: m.mesh.positions[i + 1]!, z: m.mesh.positions[i + 2]! };
    expect(top.y).toBeCloseTo(4000, 3);
    expect(top.z - roof.ridgeZ).toBeCloseTo(300 / Math.cos(Math.PI / 4), 3);
  });

  it('hip roof: apex and hips mitred, slabs stay closed', async () => {
    const { generateRoof, roofMeshes, meshStats: ms } = await import('../src/index.ts');
    const roof = generateRoof(rect(0, 0, 9000, 9000), spec({ shape: 'pyramid', pitchDeg: 30 }), 3000);
    const meshes = roofMeshes(roof, 250);
    expect(meshes.length).toBe(4);
    for (const m of meshes) expect(ms(m.mesh).closed).toBe(true);
    let zMax = -Infinity;
    for (const m of meshes) for (let i = 2; i < m.mesh.positions.length; i += 3) zMax = Math.max(zMax, m.mesh.positions[i]!);
    expect(zMax - roof.ridgeZ).toBeCloseTo(250 / Math.cos(Math.PI / 6), 2);
  });
});

describe('valleys and buried area of composite roofs', () => {
  it('cross gable: two valleys meet the main roof, buried part is not counted', () => {
    const res = generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 12000, 8000), spec: spec({ pitchDeg: 45 }), wallPlateZ: 3000 },
      { id: 'wing', footprint: rect(3000, -5000, 8000, 0), spec: spec({ pitchDeg: 45, ridgeEdge: 1 }), wallPlateZ: 3000 },
    ]);
    const wing = res[1] as Extract<(typeof res)[number], { roof: RoofResult }>;
    const valleys = wing.roof.lines.filter((l) => l.kind === 'valley');
    expect(valleys).toHaveLength(2);
    // equal 45° pitches: each valley runs at 45° in plan from the wing eave (z 2600) to the wing ridge (z 5500)
    for (const v of valleys) {
      const [lo, hi] = v.a.z < v.b.z ? [v.a, v.b] : [v.b, v.a];
      expect(hi.z).toBeCloseTo(5500, 0);
      expect(lo.z).toBeLessThanOrEqual(3000 + 1);
      expect(Math.abs(hi.x - lo.x)).toBeCloseTo(Math.abs(hi.y - lo.y), 0);
      expect(hi.y).toBeCloseTo(2500, 0);
    }
    expect(wing.roof.buriedAreaM2!).toBeGreaterThan(0);
    // the buried verge at the far end of the extension is gone
    expect(wing.roof.lines.filter((l) => l.kind === 'verge').every((l) => Math.max(l.a.y, l.b.y) <= 2500 + 1)).toBe(true);
    golden('composite-cross-gable-valleys', {
      valleys: valleys.map((v) => r3(v.lengthMm, 0)).sort((x, y) => x - y),
      areaM2: r3(wing.roof.areaM2, 3), buriedAreaM2: r3(wing.roof.buriedAreaM2!, 3),
    });
  });

  it('annex under the main verge overhang: nothing is buried, no valley', () => {
    const res = generateVolumeRoofs([
      { id: 'main', footprint: rect(0, 0, 10000, 8000), spec: spec({}), wallPlateZ: 5500 },
      { id: 'garage', footprint: rect(10000, 0, 14000, 6000), spec: spec({ pitchDeg: 25, ridgeEdge: 1 }), wallPlateZ: 2600 },
    ]);
    const g = res[1] as Extract<(typeof res)[number], { roof: RoofResult }>;
    expect(g.roof.buriedAreaM2 ?? 0).toBeCloseTo(0, 6);
    expect(g.roof.lines.some((l) => l.kind === 'valley')).toBe(false);
  });
});
