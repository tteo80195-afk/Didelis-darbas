import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateProject, type Project } from '@hc/schema';
import { compileCatalog, createResolver, refId } from '@hc/catalog';
import { deriveModel, meshStats } from '@hc/geometry';
import { buildLT08, LT08_META } from '../src/index.ts';

const catalogRoot = fileURLToPath(new URL('../../catalog', import.meta.url));
const compiled = compileCatalog(catalogRoot);
const catalog = compiled.catalog;
const resolver = createResolver(catalog);
const update = process.env.UPDATE_GOLDEN === '1';

function snapshotFile(name: string, value: unknown) {
  const path = fileURLToPath(new URL(`./__snapshots__/${name}.json`, import.meta.url));
  const text = JSON.stringify(value, null, 2) + '\n';
  if (update || (!existsSync(path) && !process.env.CI)) {
    writeFileSync(path, text);
    return;
  }
  expect(existsSync(path), `snapshot ${name} missing (run pnpm golden:update)`).toBe(true);
  expect(JSON.parse(text)).toEqual(JSON.parse(readFileSync(path, 'utf8')));
}

const r = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

describe('archetype LT-08', () => {
  const res = validateProject(buildLT08());

  it('is a valid project without issues', () => {
    expect(res.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it('checked-in JSON equals the builder output (run `pnpm --filter @hc/archetypes write-json` after changes)', () => {
    const path = fileURLToPath(new URL('../data/LT-08.json', import.meta.url));
    if (update) writeFileSync(path, JSON.stringify(res.project, null, 2) + '\n');
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(JSON.parse(JSON.stringify(res.project)));
  });

  it('references only catalog entries that exist', () => {
    const p = res.project as Project;
    const missing: string[] = [];
    const has = (ref: string) => Boolean(catalog.classes[refId(ref)] ?? catalog.assemblies[refId(ref)] ?? catalog.materials[refId(ref)]);
    for (const v of p.variants) for (const b of v.buildings) {
      if (!has(b.use)) missing.push(b.use);
      for (const vol of b.volumes) {
        if (vol.roof.assembly && !has(vol.roof.assembly.assemblyId)) missing.push(vol.roof.assembly.assemblyId);
        if (vol.roof.covering && !has(vol.roof.covering.classRef)) missing.push(vol.roof.covering.classRef);
      }
      for (const e of b.elements) {
        if (!has(e.classRef)) missing.push(e.classRef);
        if (e.assembly && !has(e.assembly.assemblyId)) missing.push(e.assembly.assemblyId);
        for (const c of Object.values(e.components)) if (!has(c.classRef)) missing.push(c.classRef);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('derives a complete model (snapshot)', () => {
    const model = deriveModel(res.project as Project, resolver);
    expect(model.warnings).toEqual([]);
    const b = model.buildings[0]!;
    // every mesh is watertight
    for (const w of b.walls) for (const p of w.pieces) expect(meshStats(p.mesh).closed, `${w.elementId}/${p.piece.layer}`).toBe(true);
    for (const rf of b.roofs) for (const m of rf.meshes) expect(meshStats(m.mesh).closed).toBe(true);
    for (const s of b.slabs) expect(meshStats(s.mesh).closed).toBe(true);
    const roof = b.roofs[0]!.roof;
    // 42° gable over 10.51 m deep footprint: ridge rises half the depth * tan(42°) above the wall plate
    expect(roof.ridgeZ - roof.wallPlateZ).toBeCloseTo((9510 / 2) * Math.tan((42 * Math.PI) / 180), 0);
    expect(roof.faces.filter((f) => f.vertical)).toHaveLength(2);
    expect(b.roofs[0]!.coveringMaterial).toBe('material.roof.asbestos-slate-grey');
    snapshotFile('lt-08-model', {
      meta: LT08_META.id,
      walls: b.walls.map((w) => ({ id: w.elementId, storey: w.storeyId, pieces: w.pieces.length, volumeM3: r(w.pieces.reduce((s, p) => s + p.volumeM3, 0)) })),
      openings: b.openings.map((o) => ({ id: o.elementId, host: o.hostId, parts: o.parts.length, u: [r(o.u0, 1), r(o.u1, 1)], z: [r(o.z0, 1), r(o.z1, 1)] })),
      slabs: b.slabs.map((s) => ({ id: s.elementId, areaM2: r(s.areaM2), thickness: s.thickness })),
      roof: { shape: roof.shape, eaveZ: r(roof.eaveZ, 1), wallPlateZ: r(roof.wallPlateZ, 1), ridgeZ: r(roof.ridgeZ, 1), areaM2: r(roof.areaM2), faces: roof.faces.length, lines: roof.lines.map((l) => l.kind).sort(), covering: b.roofs[0]!.coveringMaterial },
      boxes: b.boxes.map((x) => ({ id: x.elementId, kind: x.kind, volumeM3: r(x.volumeM3) })),
      quantities: model.quantities,
    });
  });

  it('parameters change the derived house', () => {
    const big = deriveModel(validateProject(buildLT08({ width: 12000, pitchDeg: 45, wallAssembly: 'assembly.wall.red-brick-380@1', wallCore: 380 })).project as Project, resolver);
    expect(big.warnings).toEqual([]);
    const roof = big.buildings[0]!.roofs[0]!.roof;
    expect(roof.ridgeZ - roof.wallPlateZ).toBeCloseTo(9380 / 2, 0);
  });

  it('switching to a hip roof warns about gable windows that now reach above the wall', () => {
    const p = structuredClone(res.project) as Project;
    p.variants[0]!.buildings[0]!.volumes[0]!.roof.shape = 'hip';
    const m = deriveModel(p, resolver);
    expect(m.warnings).toEqual(expect.arrayContaining([expect.stringMatching(/opening O1-1 reaches above/), expect.stringMatching(/opening O1-2 reaches above/)]));
  });
});
