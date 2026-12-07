import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateProject, type Project } from '@hc/schema';
import { compileCatalog, createResolver, refId } from '@hc/catalog';
import { deriveModel, meshStats } from '@hc/geometry';
import { ARCHETYPES } from '../src/index.ts';

const catalogRoot = fileURLToPath(new URL('../../catalog', import.meta.url));
const catalog = compileCatalog(catalogRoot).catalog;
const resolver = createResolver(catalog);
const update = process.env.UPDATE_GOLDEN === '1';
const r = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

export function snapshotFile(name: string, value: unknown) {
  const path = fileURLToPath(new URL(`./__snapshots__/${name}.json`, import.meta.url));
  const text = JSON.stringify(value, null, 2) + '\n';
  if (update || (!existsSync(path) && !process.env.CI)) { writeFileSync(path, text); return; }
  expect(existsSync(path), `snapshot ${name} missing (run pnpm golden:update)`).toBe(true);
  expect(JSON.parse(text)).toEqual(JSON.parse(readFileSync(path, 'utf8')));
}

const has = (ref: string) => Boolean(catalog.classes[refId(ref)] ?? catalog.assemblies[refId(ref)] ?? catalog.materials[refId(ref)]);

/** Enum values set in the project must exist in the catalog class they belong to. */
function badEnumValues(classRef: string, props: Record<string, unknown>): string[] {
  const c = catalog.classes[refId(classRef)];
  if (!c) return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(props)) {
    const p = c.props[k];
    if (!p || p.type !== 'enum') continue;
    const ids = p.values.map((x) => (typeof x === 'object' ? x.id : String(x)));
    if (!ids.includes(String(v))) out.push(`${classRef}.${k}=${String(v)}`);
  }
  return out;
}

for (const [id, a] of Object.entries(ARCHETYPES)) {
  describe(`archetype ${id}`, () => {
    const res = validateProject(a.build());
    const project = res.project as Project;

    it('is a valid project without issues', () => {
      expect(res.issues).toEqual([]);
      expect(res.ok).toBe(true);
      expect(project.meta.archetype).toBe(id);
    });

    it('checked-in JSON equals the builder output (pnpm --filter @hc/archetypes write-json)', () => {
      const path = fileURLToPath(new URL(`../data/${id}.json`, import.meta.url));
      if (update || !existsSync(path)) writeFileSync(path, JSON.stringify(res.project, null, 2) + '\n');
      expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(JSON.parse(JSON.stringify(res.project)));
    });

    it('references only catalog entries and enum values that exist', () => {
      const missing: string[] = [];
      for (const v of project.variants) for (const b of v.buildings) {
        if (!has(b.use)) missing.push(b.use);
        for (const vol of b.volumes) {
          if (vol.roof.assembly && !has(vol.roof.assembly.assemblyId)) missing.push(vol.roof.assembly.assemblyId);
          if (vol.roof.covering) {
            if (!has(vol.roof.covering.classRef)) missing.push(vol.roof.covering.classRef);
            missing.push(...badEnumValues(vol.roof.covering.classRef, vol.roof.covering.props));
          }
        }
        for (const z of b.facade.zones) {
          if (!has(z.finish.finishClass)) missing.push(z.finish.finishClass);
          missing.push(...badEnumValues(z.finish.finishClass, z.finish.props));
          if (z.finish.pattern && !catalog.patterns[refId(z.finish.pattern.patternId)]) missing.push(z.finish.pattern.patternId);
        }
        for (const e of b.elements) {
          if (!has(e.classRef)) missing.push(e.classRef);
          if (e.assembly && !has(e.assembly.assemblyId)) missing.push(e.assembly.assemblyId);
          for (const o of e.assembly?.overrides ?? []) if (o.materialId && !has(o.materialId)) missing.push(o.materialId);
          for (const c of Object.values(e.components)) {
            if (!has(c.classRef)) missing.push(c.classRef);
            missing.push(...badEnumValues(c.classRef, c.props));
          }
          if (e.geometry.type === 'generic' && typeof e.geometry.params.material === 'string' && !has(e.geometry.params.material)) missing.push(e.geometry.params.material);
        }
      }
      expect([...new Set(missing)]).toEqual([]);
    });

    it('derives a complete, watertight model (snapshot)', () => {
      const model = deriveModel(project, resolver);
      expect(model.warnings).toEqual([]);
      const b = model.buildings[0]!;
      for (const w of b.walls) for (const p of w.pieces) expect(meshStats(p.mesh).closed, `${w.elementId}/${p.piece.layer}`).toBe(true);
      for (const rf of b.roofs) for (const m of rf.meshes) expect(meshStats(m.mesh).closed, `roof ${rf.volumeId}/${m.faceIndex}`).toBe(true);
      for (const s of b.slabs) expect(meshStats(s.mesh).closed).toBe(true);
      for (const o of b.openings) for (const p of o.parts) expect(meshStats(p.mesh).closed, `${o.elementId}/${p.name}`).toBe(true);
      // every accessory part is a closed solid except the soffit, which is a single board surface
      for (const x of b.extras) for (const p of x.parts) if (p.name !== 'soffit') expect(meshStats(p.mesh).closed, `${x.kind}/${p.name}`).toBe(true);
      expect(b.roofs.every((x) => x.coveringMaterial !== 'material.roof.default')).toBe(true);
      snapshotFile(`${id.toLowerCase()}-model`, {
        meta: id,
        walls: b.walls.map((w) => ({ id: w.elementId, storey: w.storeyId, pieces: w.pieces.length, volumeM3: r(w.pieces.reduce((s, p) => s + p.volumeM3, 0)) })),
        openings: b.openings.map((o) => ({ id: o.elementId, host: o.hostId, parts: o.parts.length, u: [r(o.u0, 1), r(o.u1, 1)], z: [r(o.z0, 1), r(o.z1, 1)] })),
        slabs: b.slabs.map((s) => ({ id: s.elementId, areaM2: r(s.areaM2), thickness: s.thickness })),
        roofs: b.roofs.map((x) => ({
          volume: x.volumeId, abutting: x.abutting, shape: x.roof.shape, eaveZ: r(x.roof.eaveZ, 1), wallPlateZ: r(x.roof.wallPlateZ, 1), ridgeZ: r(x.roof.ridgeZ, 1),
          areaM2: r(x.roof.areaM2), faces: x.roof.faces.length, lines: x.roof.lines.map((l) => l.kind).sort(), covering: x.coveringMaterial,
        })),
        boxes: b.boxes.map((x) => ({ id: x.elementId, kind: x.kind, volumeM3: r(x.volumeM3) })),
        extras: b.extras.map((x) => ({ kind: x.kind, owner: x.owner, parts: Object.entries(x.parts.reduce<Record<string, number>>((acc, p) => { const k = p.name.replace(/-\d+$/, ''); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {})).sort() })),
        facade: Object.entries(b.facade.reduce<Record<string, number>>((acc, f) => { const k = f.zoneId ?? '(wall finish)'; acc[k] = (acc[k] ?? 0) + f.areaM2; return acc; }, {})).map(([zone, a]) => ({ zone, areaM2: r(a) })).sort((x, y) => x.zone.localeCompare(y.zone)),
        quantities: model.quantities,
      });
    });

    it('every numeric parameter range end still derives without warnings', () => {
      for (const [k, [lo, hi]] of Object.entries(a.meta.ranges) as [string, [number, number]][]) {
        for (const v of [lo, hi]) {
          const p = validateProject(a.build({ [k]: v }));
          expect(p.ok, `${k}=${v}`).toBe(true);
          const m = deriveModel(p.project as Project, resolver);
          expect(m.warnings, `${k}=${v}`).toEqual([]);
        }
      }
    });
  });
}

describe('archetype-specific checks', () => {
  const derive = (id: string, params?: Record<string, unknown>) => deriveModel(validateProject(ARCHETYPES[id]!.build(params)).project as Project, resolver).buildings[0]!;

  it('LT-08: 42° gable rises half the depth x tan(42°) above the wall plate', () => {
    const roof = derive('LT-08').roofs[0]!.roof;
    expect(roof.ridgeZ - roof.wallPlateZ).toBeCloseTo((9510 / 2) * Math.tan((42 * Math.PI) / 180), 0);
    expect(roof.faces.filter((f) => f.vertical)).toHaveLength(2);
  });

  it('LT-08: red-brick variant changes the footprint', () => {
    const roof = derive('LT-08', { width: 12000, pitchDeg: 45, wallAssembly: 'assembly.wall.red-brick-380@1', wallCore: 380 }).roofs[0]!.roof;
    expect(roof.ridgeZ - roof.wallPlateZ).toBeCloseTo(9380 / 2, 0);
  });

  it('LT-08: a hip roof warns about the gable windows', () => {
    const p = validateProject(ARCHETYPES['LT-08']!.build()).project as Project;
    p.variants[0]!.buildings[0]!.volumes[0]!.roof.shape = 'hip';
    const m = deriveModel(p, resolver);
    expect(m.warnings).toEqual(expect.arrayContaining([expect.stringMatching(/opening O1-1 reaches above/), expect.stringMatching(/opening O1-2 reaches above/)]));
  });

  it('LT-07: the porch roof abuts the main roof and stops at the front wall', () => {
    const b = derive('LT-07');
    const porch = b.roofs.find((x) => x.volumeId === 'porch')!;
    expect(porch.abutting).toEqual(['main']);
    // the porch ridge rises above the main eave, so its roof runs on into the main roof (cross gable)
    expect(Math.max(...porch.roof.eaveOutline.map((p) => p.y))).toBeGreaterThan(-255);
    expect(derive('LT-07', { porch: false }).roofs).toHaveLength(1);
  });

  it('LT-17: no overhangs — the eave outline is the wall outer face', () => {
    const roof = derive('LT-17').roofs[0]!.roof;
    const xs = roof.eaveOutline.map((p) => p.x), ys = roof.eaveOutline.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(-171.5, 3);
    expect(Math.max(...ys)).toBeCloseTo(7171.5, 3);
    expect(roof.eaveZ).toBeCloseTo(roof.wallPlateZ, 6);
  });

  it('LT-16: the sliding terrace door opens onto the terrace deck', () => {
    const b = derive('LT-16');
    const door = b.openings.find((o) => o.elementId === 'D0-2')!;
    const w = b.walls.find((x) => x.elementId === door.hostId)!.frame;
    const x0 = w.origin.x + w.u.x * door.u0, x1 = w.origin.x + w.u.x * door.u1;
    const deck = b.boxes[0]!.mesh.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(x0, x1)).toBeGreaterThanOrEqual(Math.min(...deck));
    expect(Math.max(x0, x1)).toBeLessThanOrEqual(Math.max(...deck));
  });

  it('LT-16: terrace deck can be switched off', () => {
    expect(derive('LT-16').boxes).toHaveLength(1);
    expect(derive('LT-16', { terrace: false }).boxes).toHaveLength(0);
  });
});
