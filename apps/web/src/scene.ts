/**
 * Turns the derived building into a few merged batches (one per material look) for fast rendering,
 * keeping a triangle → selection map for picking. Pure data, no Three.js, so it can be unit-tested.
 * Every vertex gets texture coordinates in millimetres so procedural patterns keep their real size.
 */
import type { DerivedBuilding, DerivedFacadePiece, Mesh, PartMaterial } from '@hc/geometry';
import type { Selection } from './store.ts';
import { catalog, materialColor, refId } from './catalog.ts';
import { colorHex } from './colors.ts';

/** A procedural pattern drawn into a texture (plan 16, H.3). Sizes in mm. */
export interface PatternLook { patternId: string; unitW: number; unitH: number; joint: number; jointColor: string; variation: number }
export interface Look { color: string; roughness: number; metalness: number; opacity: number; pattern?: PatternLook }
export interface Owner { firstTri: number; sel: Exclude<Selection, null> }
export type Category = 'wall' | 'opening' | 'slab' | 'roof' | 'box' | 'facade' | 'extra';
export interface Batch { key: string; look: Look; category: Category; positions: Float32Array; uvs: Float32Array; indices: Uint32Array; owners: Owner[] }

const patternKey = (p?: PatternLook) => (p ? `${p.patternId}|${p.unitW}x${p.unitH}|${p.joint}|${p.jointColor}|${p.variation}` : '');
const lookKey = (l: Look) => `${l.color}|${l.roughness}|${l.metalness}|${l.opacity}|${patternKey(l.pattern)}`;

export function partLook(m: PartMaterial): Look {
  if (m.kind === 'glass') return { color: '#9cc3d5', roughness: 0.05, metalness: 0.1, opacity: 0.35 };
  if (m.kind === 'color') return { color: colorHex(m.code, '#eeeeee'), roughness: 0.5, metalness: 0, opacity: 1 };
  return look(m.id);
}

/** Look of a catalog material, with its procedural pattern when the catalog defines one. */
export function look(materialId: string, role?: string): Look {
  const m = materialColor(materialId, role);
  const def = catalog.materials[refId(materialId)];
  const pp = def?.proceduralParams;
  const pattern: PatternLook | undefined = pp?.pattern && pp.unit && catalog.patterns[pp.pattern]
    ? { patternId: pp.pattern, unitW: pp.unit.w, unitH: pp.unit.h, joint: pp.jointMm ?? 0, jointColor: pp.jointColor ?? '#d0ccc4', variation: pp.colorVariation ?? 0 }
    : undefined;
  return { color: m.color, roughness: m.roughness, metalness: m.metalness, opacity: m.opacity ?? 1, ...(pattern ? { pattern } : {}) };
}

/** Hex colour of a schema ColorValue ({ system, code }) or a plain "RAL9016" / "#rrggbb" string. */
export function colorOf(c: unknown, fallback: string): string {
  if (typeof c === 'string') return colorHex(c, fallback);
  if (c && typeof c === 'object' && 'code' in c) {
    const { system, code } = c as { system?: string; code: string };
    return colorHex(system === 'RAL' ? `RAL${code}` : code, fallback);
  }
  return fallback;
}

/** Facade zone look: the finish material, its colour override and the zone's own pattern spec. */
export function facadeLook(f: DerivedFacadePiece): Look {
  const base = look(f.materialId);
  const color = f.color ? colorOf(f.color, base.color) : base.color;
  const ps = f.finish?.pattern;
  const cond = typeof f.finish?.props?.condition === 'string' ? f.finish.props.condition : 'new';
  const aged = (l: Look): Look => withCondition(l, cond);
  if (ps && catalog.patterns[refId(ps.patternId)]) {
    const joint = ps.joint;
    const jointColor = joint ? colorOf(joint.colorRef, base.pattern?.jointColor ?? '#d0ccc4') : base.pattern?.jointColor ?? '#d0ccc4';
    return aged({ ...base, color, pattern: { patternId: refId(ps.patternId), unitW: ps.unitSize.w, unitH: ps.unitSize.h, joint: joint?.width ?? base.pattern?.joint ?? 10, jointColor, variation: base.pattern?.variation ?? 0.08 } });
  }
  return aged({ ...base, color });
}

function mix(hex: string, to: string, k: number): string {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Condition layer outside (plan 14.2) at LOD 200: faded finishes wash out towards grey, stained and weathered
 * ones darken and become patchier, damaged ones get strong patch variation.
 */
export function withCondition(l: Look, condition: string): Look {
  const v = (extra: number) => (l.pattern ? { pattern: { ...l.pattern, variation: Math.min(0.6, l.pattern.variation + extra) } } : {});
  switch (condition) {
    case 'faded': return { ...l, color: mix(l.color, '#c9c6bf', 0.35), roughness: Math.min(1, l.roughness + 0.1), ...v(0.05) };
    case 'stained': return { ...l, color: mix(l.color, '#5a5348', 0.15), ...v(0.12) };
    case 'weathered': return { ...l, color: mix(l.color, '#6b6458', 0.28), roughness: 1, ...v(0.2) };
    case 'damaged': return { ...l, color: mix(l.color, '#7a7266', 0.2), roughness: 1, ...v(0.35) };
    default: return l;
  }
}

/**
 * Per-vertex (u, v) in mm by planar projection of each triangle: horizontal faces use plan x/y; all others
 * use the horizontal direction along the face and the height / slope distance.
 */
export function projectUVs(positions: ArrayLike<number>, indices: ArrayLike<number>): Float32Array {
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t]!, ib = indices[t + 1]!, ic = indices[t + 2]!;
    const P = (i: number) => [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!] as const;
    const a = P(ia), b = P(ib), c = P(ic);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const i of [ia, ib, ic]) {
      const p = P(i);
      if (Math.abs(nz) > 0.95) { uv[i * 2] = p[0]; uv[i * 2 + 1] = p[1]; continue; }
      const h = Math.hypot(nx, ny) || 1;
      const tx = -ny / h, ty = nx / h; // horizontal tangent
      // bitangent b = n x t: up the face for walls, up the slope for roofs
      const bx = ny * 0 - nz * ty, by = nz * tx - nx * 0, bz = nx * ty - ny * tx;
      const s = bz < 0 ? -1 : 1;
      uv[i * 2] = p[0] * tx + p[1] * ty;
      uv[i * 2 + 1] = s * (p[0] * bx + p[1] * by + p[2] * bz);
    }
  }
  return uv;
}

interface Acc { look: Look; category: Category; pos: number[]; uv: number[]; idx: number[]; owners: Owner[] }

export function buildBatches(b: DerivedBuilding, opts: { showRoof: boolean }): Batch[] {
  const acc = new Map<string, Acc>();
  const add = (category: Category, l: Look, mesh: Mesh & { uvs?: number[] }, sel: Exclude<Selection, null>) => {
    if (!mesh.indices.length) return;
    const key = `${category}|${lookKey(l)}`;
    let a = acc.get(key);
    if (!a) { a = { look: l, category, pos: [], uv: [], idx: [], owners: [] }; acc.set(key, a); }
    const base = a.pos.length / 3;
    const last = a.owners[a.owners.length - 1];
    const firstTri = a.idx.length / 3;
    if (!last || JSON.stringify(last.sel) !== JSON.stringify(sel)) a.owners.push({ firstTri, sel });
    for (const v of mesh.positions) a.pos.push(v);
    const uvs = mesh.uvs ?? projectUVs(mesh.positions, mesh.indices);
    for (const v of uvs) a.uv.push(v);
    for (const i of mesh.indices) a.idx.push(i + base);
  };
  for (const w of b.walls) for (const p of w.pieces) add('wall', look(p.piece.materialId, p.piece.role), p.mesh, { kind: 'element', id: w.elementId });
  for (const f of b.facade) if (f.finish) add('facade', facadeLook(f), f.mesh, { kind: 'element', id: f.wallId });
  for (const o of b.openings) for (const p of o.parts) add('opening', partLook(p.material), p.mesh, { kind: 'element', id: o.elementId });
  for (const s of b.slabs) add('slab', look(s.materialId), s.mesh, { kind: 'element', id: s.elementId });
  for (const x of b.boxes) add('box', look(x.materialId), x.mesh, { kind: 'element', id: x.elementId });
  if (opts.showRoof) for (const r of b.roofs) for (const m of r.meshes) add('roof', look(r.coveringMaterial, 'covering'), m.mesh, { kind: 'roof', volumeId: r.volumeId });
  for (const x of b.extras) {
    if (x.kind === 'roof-accessories' && !opts.showRoof) continue;
    for (const p of x.parts) add('extra', partLook(p.material), p.mesh, x.owner);
  }
  return [...acc.entries()].map(([key, a]) => ({
    key, look: a.look, category: a.category,
    positions: new Float32Array(a.pos), uvs: new Float32Array(a.uv), indices: new Uint32Array(a.idx), owners: a.owners,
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
  const extras = b.extras.filter((x) => (sel.kind === 'roof' ? x.owner.kind === 'roof' && x.owner.volumeId === sel.volumeId : x.owner.kind === 'element' && x.owner.id === sel.id)).flatMap((x) => x.parts.map((p) => p.mesh));
  if (sel.kind === 'roof') return [...b.roofs.filter((r) => r.volumeId === sel.volumeId).flatMap((r) => r.meshes.map((m) => m.mesh)), ...extras];
  return [
    ...extras,
    ...b.walls.filter((w) => w.elementId === sel.id).flatMap((w) => w.pieces.map((p) => p.mesh)),
    ...b.openings.filter((o) => o.elementId === sel.id).flatMap((o) => o.parts.map((p) => p.mesh)),
    ...b.slabs.filter((s) => s.elementId === sel.id).map((s) => s.mesh),
    ...b.boxes.filter((x) => x.elementId === sel.id).map((x) => x.mesh),
  ];
}
