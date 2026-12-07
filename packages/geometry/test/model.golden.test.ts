/** Derived model (plan 5.1): storeys, slabs, roof-following walls, openings, quantities, warnings. */
import { describe, expect, it } from 'vitest';
import { validateProject, type Project, type ProjectInput } from '@hc/schema';
import { deriveModel, layoutWalls, meshStats, openingParts, extrudePolygon, r3, type CatalogResolver, type LayerIn, type OpeningFill } from '../src/index.ts';
import { golden } from './golden.ts';

const L = (role: LayerIn['role'], materialId: string, thickness: number, isCore = false): LayerIn => ({ role, materialId, thickness, isCore });
const ASM: Record<string, LayerIn[]> = {
  'assembly.wall.brick-500': [L('structure', 'material.brick', 500, true)],
  'assembly.wall.etics': [L('finish-ext', 'material.render', 10), L('insulation', 'material.eps', 150), L('structure', 'material.block', 300, true), L('finish-int', 'material.plaster', 15)],
  'assembly.wall.partition': [L('structure', 'material.brick', 120, true)],
  'assembly.slab.rc': [L('covering', 'material.floor', 20), L('structure', 'material.concrete', 200, true)],
};
const resolver: CatalogResolver = {
  assemblyLayers: (ref) => ASM[ref.replace(/@\d+$/, '')],
  enumMaterial: (_c, _p, v) => (v === 'steel' ? 'material.roof.steel' : undefined),
};

const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
type El = ProjectInput['variants'][number]['buildings'][number]['elements'][number];
const wall = (id: string, storeyId: string, a: { x: number; y: number }, b: { x: number; y: number }, asm: string, height: number | 'roof'): El =>
  ({ id, kind: 'wall', classRef: 'wall.system@1', geometry: { type: 'wall', start: a, end: b, storeyId, height }, assembly: { assemblyId: `${asm}@1` } }) as El;
const ring = (prefix: string, storeyId: string, w: number, d: number, asm: string, heights: (number | 'roof' | null)[]): El[] =>
  rect(0, 0, w, d).flatMap((a, i, r) => (heights[i] === null ? [] : [wall(`${prefix}${i + 1}`, storeyId, a, r[(i + 1) % 4]!, asm, heights[i]!)]));

function house(opts: { elements: El[]; storeys?: object[]; volumes?: object[] }): Project {
  const input = {
    id: 'T', schemaVersion: 1, catalogVersion: 't', region: 'LT', units: 'metric',
    variants: [{
      id: 'A', name: 'A', site: { boundary: rect(-20000, -20000, 40000, 40000), northAngle: 0, terrain: { kind: 'flat' } },
      condition: { age: 'new', maintenance: 'maintained', completion: 'finished' },
      buildings: [{
        id: 'B', use: 'building.use@1', placement: { origin: { x: 0, y: 0 }, rotationDeg: 0, baseElevation: 0 },
        storeys: opts.storeys ?? [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }],
        volumes: opts.volumes ?? [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0'], roof: { shape: 'flat', pitchDeg: 0, eaveOverhang: 0 } }],
        elements: opts.elements,
      }],
    }],
    activeVariantId: 'A', meta: { title: 't', createdAt: '2026-01-01' },
  };
  const r = validateProject(input);
  expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
  return r.project as Project;
}

const zRange = (positions: number[]) => {
  let lo = Infinity, hi = -Infinity;
  for (let i = 2; i < positions.length; i += 3) { lo = Math.min(lo, positions[i]!); hi = Math.max(hi, positions[i]!); }
  return [lo, hi];
};

describe('derived model', () => {
  it('box house: wall volume equals the analytic ring volume', () => {
    const m = deriveModel(house({ elements: ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]) }), resolver);
    expect(m.warnings).toEqual([]);
    const vol = m.buildings[0]!.walls.reduce((s, w) => s + w.pieces.reduce((t, p) => t + p.volumeM3, 0), 0);
    expect(vol).toBeCloseTo(((10500 * 8500 - 9500 * 7500) * 3000) / 1e9, 6);
    expect(m.quantities.filter((q) => q.source === 'wall')).toEqual([{ materialId: 'material.brick', unit: 'm3', net: r3(vol, 3), source: 'wall' }]);
    expect(m.quantities.find((q) => q.source === 'roof')!.net).toBeCloseTo((10500 * 8500) / 1e6, 3);
  });

  it('a window removes exactly its volume and adds closed parts', () => {
    const els = ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]);
    const base = deriveModel(house({ elements: els }), resolver);
    const withWin = deriveModel(house({ elements: [...els, { id: 'O', kind: 'window', classRef: 'window@1', host: 'W1', geometry: { type: 'opening', offset: 5000, width: 1500, height: 1400, sillHeight: 900 } } as El] }), resolver);
    const v = (m: typeof base) => m.buildings[0]!.walls.reduce((s, w) => s + w.pieces.reduce((t, p) => t + p.volumeM3, 0), 0);
    expect(v(base) - v(withWin)).toBeCloseTo(1.5 * 1.4 * 0.5, 6);
    const o = withWin.buildings[0]!.openings[0]!;
    expect(o.parts.length).toBeGreaterThan(5);
    for (const p of o.parts) expect(meshStats(p.mesh).closed, p.name).toBe(true);
    golden('model-window-parts', o.parts.map((p) => `${p.name}:${r3(meshStats(p.mesh).volumeM3 * 1000, 3)}dm3`));
  });

  it('storeys stack: walls start at the storey elevation, slabs end at it', () => {
    const p = house({
      storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }, { id: 'S1', kind: 'upper', elevation: 3000, height: 2800 }],
      volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0', 'S1'], roof: { shape: 'flat', pitchDeg: 0 } }],
      elements: [
        ...ring('A', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]),
        ...ring('B', 'S1', 10000, 8000, 'assembly.wall.brick-500', [2800, 2800, 2800, 2800]),
        { id: 'SL', kind: 'slab', classRef: 'slab@1', geometry: { type: 'slab', storeyId: 'S1', outline: rect(0, 0, 10000, 8000) }, assembly: { assemblyId: 'assembly.slab.rc@1' } } as El,
      ],
    });
    const b = deriveModel(p, resolver).buildings[0]!;
    expect(zRange(b.walls.find((w) => w.elementId === 'B1')!.pieces[0]!.mesh.positions)).toEqual([3000, 5800]);
    expect(zRange(b.slabs[0]!.mesh.positions)).toEqual([2780, 3000]);
    expect(b.slabs[0]!.areaM2).toBeCloseTo(80, 6);
    expect(meshStats(b.slabs[0]!.mesh).closed).toBe(true);
  });

  it('gable walls follow the roof up to the ridge', () => {
    const p = house({
      storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }, { id: 'S1', kind: 'attic-habitable', elevation: 3000, height: 3000, kneeWall: 1000 }],
      volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0', 'S1'], roof: { shape: 'gable', pitchDeg: 45, ridgeEdge: 0, eaveOverhang: 0, vergeOverhang: 0 } }],
      elements: ring('G', 'S1', 10000, 8000, 'assembly.wall.brick-500', [1000, 'roof', 1000, 'roof']),
    });
    const b = deriveModel(p, resolver).buildings[0]!;
    const roof = b.roofs[0]!.roof;
    expect(roof.wallPlateZ).toBe(4000);
    expect(roof.ridgeZ).toBeCloseTo(4000 + 4250, 6);
    const [, top] = zRange(b.walls.find((w) => w.elementId === 'G2')!.pieces[0]!.mesh.positions);
    expect(top).toBeCloseTo(roof.ridgeZ, 3);
    const [, eaveTop] = zRange(b.walls.find((w) => w.elementId === 'G1')!.pieces[0]!.mesh.positions);
    expect(eaveTop).toBe(4000);
  });

  it('roof covering material comes from the catalog enum value', () => {
    const p = house({
      elements: ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]),
      volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0'], roof: { shape: 'hip', pitchDeg: 30, covering: { classRef: 'roof.covering@1', props: { type: 'steel' } } } }],
    });
    const m = deriveModel(p, resolver);
    expect(m.buildings[0]!.roofs[0]!.coveringMaterial).toBe('material.roof.steel');
    expect(m.quantities.find((q) => q.source === 'roof')!.net).toBeCloseTo(m.buildings[0]!.roofs[0]!.roof.areaM2, 3);
  });

  it('warns about unknown assemblies and clipped openings, never throws', () => {
    const els = ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]);
    els[1] = { ...els[1]!, assembly: { assemblyId: 'assembly.wall.nope@1' } } as El;
    els.push({ id: 'O', kind: 'window', classRef: 'window@1', host: 'W1', geometry: { type: 'opening', offset: 650, width: 1200, height: 1200, sillHeight: 900 } } as El);
    const m = deriveModel(house({ elements: els }), resolver);
    expect(m.warnings).toEqual(expect.arrayContaining([expect.stringMatching(/W2: unknown assembly/), expect.stringMatching(/opening O was clipped/)]));
  });

  it('composite: porch walls follow the porch roof, not the main roof', () => {
    const p = house({
      storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }],
      volumes: [
        { id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0'], roof: { shape: 'gable', pitchDeg: 45, ridgeEdge: 0 } },
        { id: 'P', role: 'porch', footprint: rect(3940, -2560, 6560, -250), storeyIds: ['S0'], roof: { shape: 'gable', pitchDeg: 35, ridgeEdge: 1, eaveElevation: 2400, eaveOverhang: 200, vergeOverhang: 200 } },
      ],
      elements: [
        ...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]),
        wall('P1', 'S0', { x: 4000, y: -2500 }, { x: 6500, y: -2500 }, 'assembly.wall.partition', 'roof'),
        wall('P2', 'S0', { x: 6500, y: -2500 }, { x: 6500, y: 0 }, 'assembly.wall.partition', 'roof'),
        wall('P3', 'S0', { x: 4000, y: 0 }, { x: 4000, y: -2500 }, 'assembly.wall.partition', 'roof'),
      ],
    });
    const m = deriveModel(p, resolver);
    expect(m.warnings).toEqual([]);
    const b = m.buildings[0]!;
    const porch = b.roofs.find((r) => r.volumeId === 'P')!;
    expect(porch.abutting).toEqual(['V']);
    const [, sideTop] = zRange(b.walls.find((w) => w.elementId === 'P2')!.pieces[0]!.mesh.positions);
    // the outer face sits on the eave line (2400); the inner face 120 mm further in follows the rising underside
    expect(sideTop).toBeCloseTo(2400 + 120 * Math.tan((35 * Math.PI) / 180), 0);
    const [, frontTop] = zRange(b.walls.find((w) => w.elementId === 'P1')!.pieces[0]!.mesh.positions);
    // the gable-end wall rises to the porch ridge: 2400 + half the porch width x tan(35°)
    expect(frontTop).toBeCloseTo(porch.roof.ridgeZ, 0);
    expect(porch.roof.ridgeZ).toBeCloseTo(2400 + 1310 * Math.tan((35 * Math.PI) / 180), 0);
  });
});

describe('opening fillers', () => {
  const lay = layoutWalls([{ id: 'A', start: { x: 0, y: 0 }, end: { x: 6000, y: 0 }, layers: ASM['assembly.wall.etics']! }]);
  const f = lay.frames.A!;
  const fill = (o: Partial<OpeningFill>): OpeningFill => ({
    kind: 'window', u0: 2000, u1: 3500, z0: 900, z1: 2300, depth: 160, frameDepth: 82, frameWidth: 70, sections: 2,
    colorOutside: 'RAL7016', colorInside: 'RAL9016', sillOutside: true, sillInside: true, ...o,
  });
  const cases: [string, Partial<OpeningFill>][] = [
    ['window-1-section', { sections: 1 }],
    ['window-2-sections', { sections: 2 }],
    ['window-3-sections', { sections: 3, u1: 4400 }],
    ['window-4-sections', { sections: 4, u0: 1000, u1: 5000 }],
    ['window-no-sills', { sillOutside: false, sillInside: false }],
    ['window-flush-outside', { depth: 0 }],
    ['door', { kind: 'door', z0: 0, z1: 2100, u1: 3000 }],
    ['garage-door', { kind: 'garage-door', z0: 0, z1: 2200, u0: 500, u1: 3000 }],
  ];
  for (const [name, o] of cases) {
    it(name, () => {
      const parts = openingParts(f, fill(o));
      for (const p of parts) {
        const s = meshStats(p.mesh);
        expect(s.closed, p.name).toBe(true);
        expect(s.volumeM3, p.name).toBeGreaterThan(0);
        // every part stays within the opening (sills may project 20 mm sideways)
        expect(s.bbox.min.x).toBeGreaterThanOrEqual(fill(o).u0 - 21);
        expect(s.bbox.max.x).toBeLessThanOrEqual(fill(o).u1 + 21);
      }
      const glass = parts.filter((p) => p.material.kind === 'glass').length;
      expect(glass).toBe(o.kind === 'door' || o.kind === 'garage-door' ? 0 : (o.sections ?? 2));
      golden(`opening-${name}`, parts.map((p) => `${p.name}:${r3(meshStats(p.mesh).volumeM3 * 1000, 3)}dm3`));
    });
  }
});

describe('slab extrusion', () => {
  it('rectangle with a stair hole', () => {
    const m = extrudePolygon(rect(0, 0, 10000, 8000), [rect(2000, 2000, 3000, 5000)], -220, 0);
    const s = meshStats(m);
    expect(s.closed).toBe(true);
    expect(s.volumeM3).toBeCloseTo((80 - 3) * 0.22, 6);
  });
  it('L-shaped slab with two holes', () => {
    const L = [{ x: 0, y: 0 }, { x: 12000, y: 0 }, { x: 12000, y: 6000 }, { x: 6000, y: 6000 }, { x: 6000, y: 12000 }, { x: 0, y: 12000 }];
    const s = meshStats(extrudePolygon(L, [rect(1000, 1000, 2000, 4000), rect(8000, 2000, 9000, 3000)], 0, 250));
    expect(s.closed).toBe(true);
    expect(s.volumeM3).toBeCloseTo((108 - 3 - 1) * 0.25, 6);
  });
});

describe('review regressions: deriveModel never throws', () => {
  it('unknown variant id falls back to the active variant with a warning', () => {
    const m = deriveModel(house({ elements: ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]) }), resolver, 'nope');
    expect(m.variantId).toBe('A');
    expect(m.warnings).toEqual([expect.stringMatching(/unknown variant nope/)]);
  });
  it('a non-numeric number of sections falls back and warns instead of dropping the glass', () => {
    const els = ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]);
    els.push({ id: 'O', kind: 'window', classRef: 'window@1', host: 'W1', geometry: { type: 'opening', offset: 5000, width: 1500, height: 1400, sillHeight: 900 }, components: { frame: { classRef: 'window.frame@4', props: { sections: 'two' } } } } as El);
    const m = deriveModel(house({ elements: els }), resolver);
    expect(m.warnings).toEqual([expect.stringMatching(/sections "two" is not a number, using 2/)]);
    expect(m.buildings[0]!.openings[0]!.parts.filter((p) => p.material.kind === 'glass')).toHaveLength(2);
  });
});
