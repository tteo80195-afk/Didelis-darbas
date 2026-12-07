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

describe('facade zones (plan 9.1)', () => {
  const fin = (type: string) => ({ finishClass: 'facade.finish@1', props: { type } });
  const two = (zones: object[], extra: El[] = []) => house({
    storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }, { id: 'S1', kind: 'attic-habitable', elevation: 3000, height: 3000, kneeWall: 0 }],
    volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0', 'S1'], roof: { shape: 'gable', pitchDeg: 45, ridgeEdge: 0, eaveOverhang: 0, vergeOverhang: 0 } }],
    elements: [
      ...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]),
      ...ring('G', 'S1', 10000, 8000, 'assembly.wall.brick-500', [null, 'roof', null, 'roof']),
      { id: 'SL', kind: 'slab', classRef: 'slab@1', geometry: { type: 'slab', storeyId: 'S0', outline: rect(0, 0, 10000, 8000) }, assembly: { assemblyId: 'assembly.slab.rc@1' } } as El,
      ...extra,
    ],
  });
  const withZones = (zones: object[], extra: El[] = []) => {
    const p = two(zones, extra);
    p.variants[0]!.buildings[0]!.facade = { zones: zones as never };
    return deriveModel(p, resolver).buildings[0]!;
  };
  const area = (b: ReturnType<typeof withZones>, zoneId: string | null) => b.facade.filter((f) => f.zoneId === zoneId).reduce((s, f) => s + f.areaM2, 0);
  const win = { id: 'O', kind: 'window', classRef: 'window@1', host: 'W1', geometry: { type: 'opening', offset: 5000, width: 1500, height: 1400, sillHeight: 900 } } as El;
  // two 45° gable triangles over the 8.5 m outer width; the attic gable walls end free at the axis (no eave walls
  // to join), so each triangle misses its two 250 mm corner tips (2 x 250²/2)
  const GABLES = 2 * ((8500 * 4250) / 2 - 250 * 250) / 1e6;
  const GROUND = (2 * 10500 + 2 * 8500) * 3000 / 1e6;

  it('no zones: the whole facade is unclaimed, partitions and inner faces are not facade', () => {
    const b = withZones([]);
    expect(area(b, null)).toBeCloseTo(GROUND + GABLES, 3);
    expect(b.facade.every((f) => f.wallId.startsWith('W') || f.wallId.startsWith('G'))).toBe(true);
  });

  it('whole facade minus a window', () => {
    const b = withZones([{ id: 'all', priority: 0, shape: { kind: 'whole' }, finish: fin('render.silicone') }], [win]);
    expect(area(b, 'all')).toBeCloseTo(GROUND + GABLES - 1.5 * 1.4, 3);
    expect(area(b, null)).toBeCloseTo(0, 6);
    for (const f of b.facade.filter((x) => x.zoneId)) {
      expect(f.mesh.indices.length).toBeGreaterThan(0);
      expect(f.mesh.uvs.length / 2).toBe(f.mesh.positions.length / 3);
    }
  });

  it('plinth band covers the render below 600 mm; gable zone takes the triangles', () => {
    const b = withZones([
      { id: 'render', priority: 0, shape: { kind: 'whole' }, finish: fin('render.silicone') },
      { id: 'plinth', priority: 10, shape: { kind: 'height-band', from: 0, to: 600 }, finish: fin('stone.granite') },
      { id: 'gable', priority: 5, shape: { kind: 'gable' }, finish: fin('wood.painted-red') },
    ]);
    expect(area(b, 'plinth')).toBeCloseTo((2 * 10500 + 2 * 8500) * 600 / 1e6, 3);
    expect(area(b, 'gable')).toBeCloseTo(GABLES, 3);
    expect(area(b, 'render')).toBeCloseTo(GROUND - (2 * 10500 + 2 * 8500) * 600 / 1e6, 3);
  });

  it('priority decides who covers whom', () => {
    const z = (p1: number, p2: number) => withZones([
      { id: 'a', priority: p1, shape: { kind: 'storey-band', storeyId: 'S0' }, finish: fin('render.silicone') },
      { id: 'b', priority: p2, shape: { kind: 'height-band', from: 2000, to: 4000 }, finish: fin('wood.painted-red') },
    ]);
    const lowB = z(10, 0), highB = z(0, 10);
    expect(area(lowB, 'a')).toBeCloseTo(GROUND, 3);
    expect(area(highB, 'a')).toBeCloseTo(GROUND * 2 / 3, 3);
  });

  it('a band around openings, a single side and a free polygon', () => {
    const b = withZones([
      { id: 'all', priority: 0, shape: { kind: 'whole' }, finish: fin('render.silicone') },
      { id: 'side', priority: 1, shape: { kind: 'walls', wallIds: ['W3'] }, finish: fin('brick.clinker-red') },
      { id: 'frame', priority: 5, shape: { kind: 'around-openings', margin: 150 }, finish: fin('wood.painted-red') },
      { id: 'box', priority: 3, shape: { kind: 'polygon', wallId: 'W1', points: [{ x: 1000, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 3000 }, { x: 1000, y: 3000 }] }, finish: fin('wood.painted-red') },
    ], [win]);
    expect(area(b, 'frame')).toBeCloseTo((1.8 * 1.7) - 1.5 * 1.4, 6);
    expect(area(b, 'side')).toBeCloseTo(10.5 * 3, 3);
    expect(area(b, 'box')).toBeCloseTo(3, 6);
  });

  it('the facade is cut at the ground and a raised ground floor gets its plinth band down to it', () => {
    const p = house({
      storeys: [{ id: 'B', kind: 'basement', elevation: -1800, height: 2400 }, { id: 'S0', kind: 'ground', elevation: 600, height: 3000 }],
      volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['B', 'S0'], roof: { shape: 'flat', pitchDeg: 0 } }],
      elements: [...ring('B', 'B', 10000, 8000, 'assembly.wall.brick-500', [2400, 2400, 2400, 2400]), ...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000])],
    });
    p.variants[0]!.buildings[0]!.facade = { zones: [{ id: 'plinth', priority: 1, shape: { kind: 'height-band', from: -5000, to: 600 }, finish: fin('render.cement') }] as never };
    const b = deriveModel(p, resolver).buildings[0]!;
    // only the 600 mm of basement wall above the ground is facade
    expect(area(b as never, 'plinth')).toBeCloseTo(38 * 0.6, 3);
    const q = house({
      storeys: [{ id: 'S0', kind: 'ground', elevation: 450, height: 3000 }],
      elements: ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]),
    });
    q.variants[0]!.buildings[0]!.facade = { zones: [{ id: 'plinth', priority: 1, shape: { kind: 'height-band', from: 0, to: 450 }, finish: fin('render.cement') }] as never };
    // no basement: the foundation band between the ground and the raised floor is the plinth
    expect(area(deriveModel(q, resolver).buildings[0]! as never, 'plinth')).toBeCloseTo(38 * 0.45, 3);
  });

  it('zone joints: a metal profile along the top of the plinth band only (not along the ground or openings)', () => {
    const b = withZones([
      { id: 'render', priority: 0, shape: { kind: 'whole' }, finish: fin('render.silicone') },
      { id: 'plinth', priority: 10, joint: 'metal-l', shape: { kind: 'height-band', from: 0, to: 600 }, finish: fin('render.cement') },
      { id: 'frame', priority: 5, joint: 'shadow-gap', shape: { kind: 'around-openings', margin: 150 }, finish: fin('wood.painted-red') },
    ], [win]);
    const j = b.extras.filter((x) => x.kind === 'facade-joint');
    const len = (type: string) => j.flatMap((x) => x.parts).filter((p) => p.name === `joint-${type}`).reduce((s, p) => s + p.lengthMm!, 0);
    expect(len('metal-l')).toBeCloseTo(2 * 10500 + 2 * 8500, 3);
    // the shadow gap runs round the outer edge of the 150 mm frame band, not along the window itself
    expect(len('shadow-gap')).toBeCloseTo(2 * (1800 + 1700), 3);
    for (const x of j) for (const p of x.parts) expect(meshStats(p.mesh).volumeM3).toBeGreaterThan(0);
  });

  it('quantities list facade finishes by material', () => {
    const p = two([]);
    p.variants[0]!.buildings[0]!.facade = { zones: [{ id: 'all', priority: 0, shape: { kind: 'whole' }, finish: fin('steel') }] as never };
    const m = deriveModel(p, resolver);
    expect(m.quantities.find((q) => q.source === 'facade')).toMatchObject({ materialId: 'material.roof.steel', unit: 'm2' });
  });
});

describe('stage 2: accessories, chimneys, railings, trims, shutters', () => {
  const base = (roof: object, extra: El[] = []) => house({
    storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }],
    volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0'], roof }],
    elements: [...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]), ...extra],
  });
  const roofComps = {
    gutter: { classRef: 'roof.gutter@1', props: { size: 125, color: 'RAL8017', downpipeDiameter: 90 } },
    eave: { classRef: 'roof.eave@1', props: { fascia: 'board', fasciaHeight: 200, fasciaColor: 'RAL8017' } },
    detail: { classRef: 'roof.eave.detail@1', props: { type: 'soffit.boards', soffitColor: 'RAL9010' } },
  };

  it('gable roof: fascia and gutters along both eaves, four downpipes to the ground, a soffit', () => {
    const b = deriveModel(base({ shape: 'gable', pitchDeg: 40, ridgeEdge: 0, eaveOverhang: 500, vergeOverhang: 300, components: roofComps }), resolver).buildings[0]!;
    const acc = b.extras.find((x) => x.kind === 'roof-accessories')!;
    const eaveLen = b.roofs[0]!.roof.lines.filter((l) => l.kind === 'eave').reduce((s, l) => s + l.lengthMm, 0);
    const len = (prefix: string) => acc.parts.filter((p) => p.name.startsWith(prefix)).reduce((s, p) => s + (p.lengthMm ?? 0), 0);
    expect(len('gutter')).toBeCloseTo(eaveLen, 3);
    expect(len('fascia')).toBeCloseTo(eaveLen, 3);
    const pipes = acc.parts.filter((p) => p.name.startsWith('downpipe'));
    expect(pipes).toHaveLength(4);
    for (const p of [...pipes, ...acc.parts.filter((x) => x.name !== 'soffit')]) expect(meshStats(p.mesh).closed, p.name).toBe(true);
    for (const p of pipes) expect(meshStats(p.mesh).bbox.min.z).toBeCloseTo(0, 6);
    const soffit = acc.parts.find((p) => p.name === 'soffit')!;
    // the two eave overhangs only: trapezoids 500 mm deep from the 10.5 m wall line to the 11.1 m eave (verges 300)
    expect(meshStats(soffit.mesh).areaM2).toBeCloseTo(2 * 0.5 * (10.5 + 11.1) / 2, 3);
  });

  it('hip roof: one downpipe per corner, gutters all round', () => {
    const b = deriveModel(base({ shape: 'hip', pitchDeg: 30, eaveOverhang: 500, components: { gutter: roofComps.gutter } }), resolver).buildings[0]!;
    const acc = b.extras.find((x) => x.kind === 'roof-accessories')!;
    expect(acc.parts.filter((p) => p.name.startsWith('downpipe'))).toHaveLength(4);
    expect(acc.parts.filter((p) => p.name.startsWith('gutter'))).toHaveLength(4);
    expect(acc.parts.some((p) => p.name === 'soffit' || p.name.startsWith('fascia'))).toBe(false);
  });

  it('no components, hidden gutters: nothing is added', () => {
    const b = deriveModel(base({ shape: 'gable', pitchDeg: 40, components: { gutter: { classRef: 'roof.gutter@1', props: { type: 'hidden' } } } }), resolver).buildings[0]!;
    expect(b.extras).toEqual([]);
  });

  it('chimney rises through the roof to 600 mm above it, with a cap', () => {
    const chimney = { id: 'CH', kind: 'chimney', classRef: 'roof.chimney@1', geometry: { type: 'generic', params: { x: 5000, y: 4000 } }, components: { chimney: { classRef: 'roof.chimney@1', props: { width: 520, depth: 520, heightAboveRidge: 600 } } } } as El;
    const m = deriveModel(base({ shape: 'gable', pitchDeg: 45, ridgeEdge: 0, eaveOverhang: 0, vergeOverhang: 0 }, [chimney]), resolver);
    const b = m.buildings[0]!;
    const ch = b.extras.find((x) => x.kind === 'chimney')!;
    const stack = meshStats(ch.parts.find((p) => p.name === 'stack')!.mesh);
    // the highest roof point over the 520 mm stack at the ridge is the ridge itself
    expect(stack.bbox.max.z).toBeCloseTo(b.roofs[0]!.roof.ridgeZ + 300 + 600, 3);
    expect(stack.bbox.min.z).toBe(0);
    expect(ch.parts.some((p) => p.name === 'cap')).toBe(true);
    expect(m.quantities.find((q) => q.source === 'chimney')!.net).toBeCloseTo(0.52 * 0.52 * (stack.bbox.max.z / 1000), 3);
  });

  it('terrace railing skips the edge against the house; glass infill is glass', () => {
    const deck = (type: string) => ({ id: 'T', kind: 'terrace', classRef: 'outdoor-space.decking@1', geometry: { type: 'generic', params: { x0: 0, y0: 8250, x1: 4000, y1: 11250, zTop: 600, thickness: 150, material: 'material.wood' } }, components: { railing: { classRef: 'outdoor-space.railing@1', props: { height: 1000, type, balusterGap: 100 } } } } as El);
    const b = deriveModel(base({ shape: 'flat', pitchDeg: 0 }, [deck('vertical-bars')]), resolver).buildings[0]!;
    const r = b.extras.find((x) => x.kind === 'railing')!;
    const rails = r.parts.filter((p) => p.name === 'handrail');
    expect(rails).toHaveLength(3); // the edge at y = 8250 lies on the house footprint
    expect(rails.reduce((s, p) => s + p.lengthMm!, 0)).toBeCloseTo(4000 + 3000 + 3000, 6);
    for (const p of r.parts) expect(meshStats(p.mesh).closed).toBe(true);
    const bars = r.parts.filter((p) => p.name === 'baluster');
    expect(bars.length).toBeGreaterThan(50);
    const g = deriveModel(base({ shape: 'flat', pitchDeg: 0 }, [deck('glass.channel')]), resolver).buildings[0]!;
    expect(g.extras[0]!.parts.filter((p) => p.material.kind === 'glass')).toHaveLength(3);
  });

  it('window surround and shutters stand in front of the facade, beside the opening', () => {
    const w = { id: 'O', kind: 'window', classRef: 'window@1', host: 'W1', geometry: { type: 'opening', offset: 5000, width: 1200, height: 1400, sillHeight: 900 }, components: {
      trim: { classRef: 'facade.trim@1', props: { type: 'window-surround.wood-flat', width: 120, color: 'RAL9010' } },
      shutters: { classRef: 'facade.shutter@1', props: { type: 'board-ledged', color: 'RAL6005' } },
    } } as El;
    const b = deriveModel(base({ shape: 'flat', pitchDeg: 0 }, [w]), resolver).buildings[0]!;
    const o = b.openings[0]!;
    const names = o.parts.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['trim-left', 'trim-right', 'trim-head', 'trim-apron', 'shutter-left', 'shutter-right']));
    // W1 runs along y = 0 with its exterior at y < -250: trims and shutters are outside the wall face
    for (const p of o.parts.filter((x) => x.name.startsWith('trim') || x.name.startsWith('shutter'))) {
      const s = meshStats(p.mesh);
      expect(s.closed).toBe(true);
      expect(s.bbox.max.y).toBeLessThanOrEqual(-250 + 1e-6);
    }
    const left = meshStats(o.parts.find((p) => p.name === 'shutter-left')!.mesh).bbox;
    expect(left.max.x).toBeCloseTo(5000 - 600 - 20, 6);
    expect(left.max.x - left.min.x).toBeCloseTo(600, 6);
  });
});

describe('stage 2: roof windows', () => {
  const sky = (id: string, x: number, y: number, width = 780, length = 1180) => ({ id, kind: 'skylight', classRef: 'window@1', geometry: { type: 'generic', params: { x, y, width, length } } }) as El;
  const gable = (extra: El[]) => house({
    storeys: [{ id: 'S0', kind: 'ground', elevation: 0, height: 3000 }],
    volumes: [{ id: 'V', role: 'main', footprint: rect(-250, -250, 10250, 8250), storeyIds: ['S0'], roof: { shape: 'gable', pitchDeg: 45, ridgeEdge: 0, eaveOverhang: 0, vergeOverhang: 0 } }],
    elements: [...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]), ...extra],
  });

  it('cuts a closed hole in the slab and takes the window area off the covering', () => {
    const plain = deriveModel(gable([]), resolver).buildings[0]!;
    const m = deriveModel(gable([sky('S1', 3000, 1500), sky('S2', 7000, 6500)]), resolver);
    expect(m.warnings).toEqual([]);
    const b = m.buildings[0]!;
    expect(b.roofs[0]!.roof.areaM2).toBeCloseTo(plain.roofs[0]!.roof.areaM2 - 2 * 0.78 * 1.18, 6);
    for (const r of b.roofs[0]!.meshes) expect(meshStats(r.mesh).closed).toBe(true);
    // slab volume shrinks by window area x thickness
    const vol = (x: typeof b) => x.roofs[0]!.meshes.reduce((s, r) => s + meshStats(r.mesh).volumeM3, 0);
    expect(vol(plain) - vol(b)).toBeCloseTo(2 * 0.78 * 1.18 * 0.3, 3);
    const parts = b.extras.filter((x) => x.kind === 'skylight');
    expect(parts).toHaveLength(2);
    for (const x of parts) for (const p of x.parts) expect(meshStats(p.mesh).closed, p.name).toBe(true);
    expect(m.quantities.find((q) => q.materialId === 'accessory.roof-window')).toMatchObject({ unit: 'pcs', net: 2 });
  });

  it('the window lies in the roof plane: its glass follows the 45° slope', () => {
    const b = deriveModel(gable([sky('S1', 5000, 1500)]), resolver).buildings[0]!;
    const g = meshStats(b.extras[0]!.parts.find((p) => p.name === 'glass')!.mesh).bbox;
    expect((g.max.z - g.min.z) / (g.max.y - g.min.y)).toBeCloseTo(1, 1);
  });

  it('two windows side by side at the same height keep the slab closed (no T-junctions)', () => {
    const b = deriveModel(gable([sky('S1', 2500, 1500), sky('S2', 4500, 1500), sky('S3', 6500, 1500)]), resolver).buildings[0]!;
    for (const r of b.roofs[0]!.meshes) expect(meshStats(r.mesh).closed).toBe(true);
  });

  it('a window that does not fit on its face is refused with a warning', () => {
    const m = deriveModel(gable([sky('S1', 5000, 3900, 780, 1800)]), resolver);
    expect(m.warnings).toEqual([expect.stringMatching(/skylight S1: does not fit/)]);
    expect(m.buildings[0]!.roofs[0]!.meshes.every((r) => meshStats(r.mesh).closed)).toBe(true);
  });
});

describe('stage 2: window components (plan 9.4)', () => {
  const win = (components: object, kind = 'window', geo: object = { offset: 5000, width: 1500, height: 1600, sillHeight: 800 }) => ({ id: 'O', kind, classRef: 'window@1', host: 'W1', geometry: { type: 'opening', ...geo }, components }) as El;
  const parts = (el: El) => deriveModel(house({ elements: [...ring('W', 'S0', 10000, 8000, 'assembly.wall.brick-500', [3000, 3000, 3000, 3000]), el] }), resolver).buildings[0]!.openings[0]!.parts;

  it('transom: a fixed fanlight above a bar', () => {
    const p = parts(win({ layout: { classRef: 'window.layout@1', props: { type: 'transom', transomHeight: 400 } } }));
    expect(p.map((x) => x.name)).toEqual(expect.arrayContaining(['transom', 'glass-fanlight']));
    expect(p.filter((x) => x.material.kind === 'glass')).toHaveLength(3); // fanlight + 2 sashes
  });
  it('grilles: a cross on every pane, georgian 3x4', () => {
    const cross = parts(win({ g: { classRef: 'window.grilles@1', props: { type: 'applied', pattern: 'cross' } } }));
    expect(cross.filter((x) => x.name === 'grille')).toHaveLength(2 * 2); // 2 sashes x (1 vertical + 1 horizontal)
    const geo = parts(win({ g: { classRef: 'window.grilles@1', props: { type: 'true-divided', pattern: 'georgian' } } }));
    expect(geo.filter((x) => x.name === 'grille')).toHaveLength(2 * (2 + 3));
  });
  it('roller shutter box above the window, handles inside, everything closed', () => {
    const p = parts(win({ s: { classRef: 'window.shading@1', props: { type: 'roller.top-box', color: 'RAL7016' } }, h: { classRef: 'window.hardware@1', props: { handleColor: 'silver' } } }));
    const box = meshStats(p.find((x) => x.name === 'shading-box')!.mesh).bbox;
    expect(box.min.z).toBeCloseTo(2400, 6);
    expect(p.filter((x) => x.name.startsWith('handle'))).toHaveLength(2);
    for (const x of p) expect(meshStats(x.mesh).closed, x.name).toBe(true);
  });
  it('sectional garage door shows its panel joints; an entrance door gets a handle', () => {
    const g = parts(win({}, 'garage-door', { offset: 5000, width: 2500, height: 2125, sillHeight: 0 }));
    expect(g.filter((x) => x.name.startsWith('section-joint'))).toHaveLength(3);
    const d = parts(win({}, 'door', { offset: 5000, width: 1000, height: 2100, sillHeight: 0 }));
    expect(d.some((x) => x.name === 'handle')).toBe(true);
  });
});
