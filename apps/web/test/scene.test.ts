import { describe, expect, it } from 'vitest';
import { validateProject, type Project } from '@hc/schema';
import { ARCHETYPES } from '@hc/archetypes';
import { deriveModel } from '@hc/geometry';
import { createResolver, type CompiledCatalog } from '@hc/catalog/browser';
import { compileCatalog } from '@hc/catalog';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';

const compiled: CompiledCatalog = compileCatalog(fileURLToPath(new URL('../../../packages/catalog', import.meta.url))).catalog;
vi.mock('virtual:catalog', () => ({ default: compiled }));

const { buildBatches, ownerOf, selectedMeshes } = await import('../src/scene.ts');

const derive = (id: string) => deriveModel(validateProject(ARCHETYPES[id]!.build()).project as Project, createResolver(compiled)).buildings[0]!;

describe('scene batches', () => {
  for (const id of Object.keys(ARCHETYPES)) {
    it(`${id}: few draw calls, every triangle kept and owned`, () => {
      const b = derive(id);
      const batches = buildBatches(b, { showRoof: true });
      const tris = (m: { indices: number[] }) => m.indices.length / 3;
      const expected = b.walls.reduce((s, w) => s + w.pieces.reduce((t, p) => t + tris(p.mesh), 0), 0)
        + b.openings.reduce((s, o) => s + o.parts.reduce((t, p) => t + tris(p.mesh), 0), 0)
        + b.slabs.reduce((s, x) => s + tris(x.mesh), 0) + b.boxes.reduce((s, x) => s + tris(x.mesh), 0)
        + b.roofs.reduce((s, r) => s + r.meshes.reduce((t, m) => t + tris(m.mesh), 0), 0)
        + b.facade.filter((f) => f.finish).reduce((s, f) => s + tris(f.mesh), 0)
        + b.extras.reduce((s, x) => s + x.parts.reduce((t, p) => t + tris(p.mesh), 0), 0);
      expect(batches.reduce((s, x) => s + x.indices.length / 3, 0)).toBe(expected);
      expect(batches.length).toBeLessThan(30);
      for (const x of batches) {
        expect(x.uvs.length / 2).toBe(x.positions.length / 3);
        expect(x.owners[0]!.firstTri).toBe(0);
        expect(Math.max(...x.indices)).toBeLessThan(x.positions.length / 3);
      }
      expect(buildBatches(b, { showRoof: false }).some((x) => x.category === 'roof')).toBe(false);
    });
  }

  it('condition layer: weathered finishes darken and get patchier, new ones are untouched', async () => {
    const { withCondition } = await import('../src/scene.ts');
    const l = { color: '#e0d8c8', roughness: 0.6, metalness: 0, opacity: 1, pattern: { patternId: 'p', unitW: 250, unitH: 65, joint: 10, jointColor: '#ccc', variation: 0.05 } };
    expect(withCondition(l, 'new')).toBe(l);
    const w = withCondition(l, 'weathered');
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
    expect(lum(w.color)).toBeLessThan(lum(l.color));
    expect(w.pattern!.variation).toBeGreaterThan(l.pattern.variation);
  });

  it('picking a triangle finds the element it came from', () => {
    const b = derive('LT-08');
    const batches = buildBatches(b, { showRoof: true });
    const roof = batches.find((x) => x.category === 'roof')!;
    expect(ownerOf(roof, 0)).toEqual({ kind: 'roof', volumeId: 'main' });
    const glass = batches.find((x) => x.look.opacity < 1)!;
    const last = ownerOf(glass, glass.indices.length / 3 - 1)!;
    expect(last.kind).toBe('element');
    expect(b.openings.some((o) => last.kind === 'element' && o.elementId === last.id)).toBe(true);
    expect(selectedMeshes(b, { kind: 'element', id: 'W01' }).length).toBe(b.walls.find((w) => w.elementId === 'W01')!.pieces.length);
  });
});
