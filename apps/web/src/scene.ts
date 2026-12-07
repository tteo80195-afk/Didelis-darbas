/**
 * Turns the derived building into a few merged batches (one per material look) for fast rendering,
 * keeping a triangle → selection map for picking. Pure data, no Three.js, so it can be unit-tested.
 */
import type { DerivedBuilding, Mesh, PartMaterial } from '@hc/geometry';
import type { Selection } from './store.ts';
import { materialColor } from './catalog.ts';
import { colorHex } from './colors.ts';

export interface Look { color: string; roughness: number; metalness: number; opacity: number }
export interface Owner { firstTri: number; sel: Exclude<Selection, null> }
export interface Batch { key: string; look: Look; category: 'wall' | 'opening' | 'slab' | 'roof' | 'box'; positions: Float32Array; indices: Uint32Array; owners: Owner[] }

const lookKey = (l: Look) => `${l.color}|${l.roughness}|${l.metalness}|${l.opacity}`;

export function partLook(m: PartMaterial): Look {
  if (m.kind === 'glass') return { color: '#9cc3d5', roughness: 0.05, metalness: 0.1, opacity: 0.35 };
  if (m.kind === 'color') return { color: colorHex(m.code, '#eeeeee'), roughness: 0.5, metalness: 0, opacity: 1 };
  return look(m.id);
}

function look(materialId: string, role?: string): Look {
  const m = materialColor(materialId, role);
  return { color: m.color, roughness: m.roughness, metalness: m.metalness, opacity: m.opacity ?? 1 };
}

interface Acc { look: Look; category: Batch['category']; pos: number[]; idx: number[]; owners: Owner[] }

export function buildBatches(b: DerivedBuilding, opts: { showRoof: boolean }): Batch[] {
  const acc = new Map<string, Acc>();
  const add = (category: Batch['category'], l: Look, mesh: Mesh, sel: Exclude<Selection, null>) => {
    if (!mesh.indices.length) return;
    const key = `${category}|${lookKey(l)}`;
    let a = acc.get(key);
    if (!a) { a = { look: l, category, pos: [], idx: [], owners: [] }; acc.set(key, a); }
    const base = a.pos.length / 3;
    const last = a.owners[a.owners.length - 1];
    const firstTri = a.idx.length / 3;
    if (!last || JSON.stringify(last.sel) !== JSON.stringify(sel)) a.owners.push({ firstTri, sel });
    for (const v of mesh.positions) a.pos.push(v);
    for (const i of mesh.indices) a.idx.push(i + base);
  };
  for (const w of b.walls) for (const p of w.pieces) add('wall', look(p.piece.materialId, p.piece.role), p.mesh, { kind: 'element', id: w.elementId });
  for (const o of b.openings) for (const p of o.parts) add('opening', partLook(p.material), p.mesh, { kind: 'element', id: o.elementId });
  for (const s of b.slabs) add('slab', look(s.materialId), s.mesh, { kind: 'element', id: s.elementId });
  for (const x of b.boxes) add('box', look(x.materialId), x.mesh, { kind: 'element', id: x.elementId });
  if (opts.showRoof) for (const r of b.roofs) for (const m of r.meshes) add('roof', look(r.coveringMaterial, 'covering'), m.mesh, { kind: 'roof', volumeId: r.volumeId });
  return [...acc.entries()].map(([key, a]) => ({
    key, look: a.look, category: a.category,
    positions: new Float32Array(a.pos), indices: new Uint32Array(a.idx), owners: a.owners,
  }));
}

/** Selection owning triangle `tri` of a batch (owners are sorted by firstTri). */
export function ownerOf(batch: Batch, tri: number): Exclude<Selection, null> | undefined {
  let lo = 0, hi = batch.owners.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (batch.owners[mid]!.firstTri <= tri) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans >= 0 ? batch.owners[ans]!.sel : undefined;
}

/** Meshes of the selected element (drawn again as a highlight overlay). */
export function selectedMeshes(b: DerivedBuilding, sel: Selection): Mesh[] {
  if (!sel) return [];
  if (sel.kind === 'roof') return b.roofs.filter((r) => r.volumeId === sel.volumeId).flatMap((r) => r.meshes.map((m) => m.mesh));
  return [
    ...b.walls.filter((w) => w.elementId === sel.id).flatMap((w) => w.pieces.map((p) => p.mesh)),
    ...b.openings.filter((o) => o.elementId === sel.id).flatMap((o) => o.parts.map((p) => p.mesh)),
    ...b.slabs.filter((s) => s.elementId === sel.id).map((s) => s.mesh),
    ...b.boxes.filter((x) => x.elementId === sel.id).map((x) => x.mesh),
  ];
}
