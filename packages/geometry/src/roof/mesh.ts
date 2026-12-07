import { MeshBuilder, type Mesh } from '../mesh.ts';
import type { P2, P3 } from '../math.ts';
import type { RoofFace, RoofResult } from './roof.ts';

/** Upward unit normal of a planar face outline (Newell's method). */
export function faceNormal(pts: readonly P3[]): P3 {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, c = pts[(i + 1) % pts.length]!;
    nx += (a.y - c.y) * (a.z + c.z); ny += (a.z - c.z) * (a.x + c.x); nz += (a.x - c.x) * (a.y + c.y);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  const n: P3 = { x: nx / l, y: ny / l, z: nz / l };
  return n.z < 0 ? { x: -n.x, y: -n.y, z: -n.z } : n;
}

/**
 * Solid slab for a sloped roof face: the outline is the underside, extruded along the face normal.
 * `topOf` may move individual top vertices (mitred joints with neighbouring faces); by default every
 * vertex is offset along the face normal.
 */
export function roofFaceMesh(face: RoofFace, thickness: number, topOf?: (p: P3, n: P3) => P3, holes: readonly (readonly P2[])[] = []): Mesh {
  const b = new MeshBuilder();
  const pts = face.outline;
  if (pts.length < 3 || face.vertical) return b.build();
  const n = faceNormal(pts);
  // holes (skylights) are given in plan: lift them onto the face plane
  const p0 = pts[0]!;
  const zAt = (x: number, y: number) => p0.z - (n.x * (x - p0.x) + n.y * (y - p0.y)) / n.z;
  const holes3 = holes.filter((h) => h.length >= 3).map((h) => h.map((q) => ({ x: q.x, y: q.y, z: zAt(q.x, q.y) })));
  // in-plane basis for triangulation
  const e1 = norm3(sub3(pts[1]!, p0));
  const e2 = cross3(n, e1);
  const toUV = (p: P3) => ({ x: dot3(sub3(p, p0), e1), y: dot3(sub3(p, p0), e2) });
  const all = [...pts, ...holes3.flat()];
  const uv = all.map(toUV);
  const plain = (p: P3) => ({ x: p.x + n.x * thickness, y: p.y + n.y * thickness, z: p.z + n.z * thickness });
  const top = all.map((p, i) => (i < pts.length ? topOf?.(p, n) ?? plain(p) : plain(p)));
  const neg = { x: -n.x, y: -n.y, z: -n.z };
  // MeshBuilder.polygon resolves the T-junctions earcut makes when holes line up (two roof windows side by side)
  const rings = (src: P3[]) => {
    const outer = pts.map((_, i) => ({ p: src[i]!, uv: uv[i]! }));
    const hs: { p: P3; uv: { x: number; y: number } }[][] = [];
    let k0 = pts.length;
    for (const h of holes3) { hs.push(h.map((_, j) => ({ p: src[k0 + j]!, uv: uv[k0 + j]! }))); k0 += h.length; }
    return { outer, hs };
  };
  const bot = rings(all), tp = rings(top);
  b.polygon(tp.outer, tp.hs, n);
  b.polygon(bot.outer, bot.hs, neg);
  // outward side of each boundary edge from the ring orientation (robust for non-convex faces);
  // for holes the solid lies outside the ring, so the side faces point into the hole
  const ring = (start: number, count: number, isHole: boolean) => {
    let area2 = 0;
    for (let i = 0; i < count; i++) { const a = uv[start + i]!, c = uv[start + (i + 1) % count]!; area2 += a.x * c.y - c.x * a.y; }
    const outerRule = (area2 > 0) !== isHole;
    for (let i = 0; i < count; i++) {
      const ia = start + i, ic = start + (i + 1) % count;
      const edge = sub3(all[ic]!, all[ia]!);
      const side = outerRule ? cross3(edge, n) : cross3(n, edge);
      b.convex([all[ia]!, all[ic]!, top[ic]!, top[ia]!], side);
    }
  };
  ring(0, pts.length, false);
  let start = pts.length;
  for (const h of holes3) { ring(start, h.length, true); start += h.length; }
  return b.build();
}

const sub3 = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot3 = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross3 = (a: P3, b: P3): P3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm3 = (a: P3): P3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

/**
 * Meshes for all sloped faces of a roof with mitred ridges, hips and valleys: a top vertex shared by
 * several faces is placed where all their offset planes meet, so the slabs close without grooves or overlaps.
 */
/** `holes`: plan polygons to cut out of individual faces (skylights), by face index. */
export function roofMeshes(roof: RoofResult, thickness: number, holes: ReadonlyMap<number, readonly (readonly P2[])[]> = new Map()): { faceIndex: number; mesh: Mesh }[] {
  const key = (p: P3) => `${Math.round(p.x)}|${Math.round(p.y)}|${Math.round(p.z)}`;
  const normalsAt = new Map<string, P3[]>();
  roof.faces.forEach((f) => {
    if (f.vertical || f.outline.length < 3) return;
    const n = faceNormal(f.outline);
    for (const p of f.outline) {
      const list = normalsAt.get(key(p)) ?? [];
      if (!list.some((m) => dot3(m, n) > 0.9999)) list.push(n);
      normalsAt.set(key(p), list);
    }
  });
  const topOf = (p: P3, n: P3): P3 => {
    const ns = normalsAt.get(key(p)) ?? [n];
    const off = mitreOffset(ns.length ? ns : [n], thickness);
    return { x: p.x + off.x, y: p.y + off.y, z: p.z + off.z };
  };
  return roof.faces
    .map((f, i) => ({ faceIndex: i, mesh: roofFaceMesh(f, thickness, topOf, holes.get(i) ?? []) }))
    .filter((m) => m.mesh.indices.length > 0);
}

/** Offset x with n_k . x = t for every normal: exact for one or two planes, least squares for more. */
export function mitreOffset(ns: readonly P3[], t: number): P3 {
  if (ns.length === 1) return { x: ns[0]!.x * t, y: ns[0]!.y * t, z: ns[0]!.z * t };
  if (ns.length === 2) {
    const [a, b] = ns as [P3, P3];
    const k = t / (1 + dot3(a, b));
    return { x: (a.x + b.x) * k, y: (a.y + b.y) * k, z: (a.z + b.z) * k };
  }
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const r = [0, 0, 0];
  for (const n of ns) {
    const v = [n.x, n.y, n.z];
    for (let i = 0; i < 3; i++) {
      r[i] = r[i]! + t * v[i]!;
      for (let j = 0; j < 3; j++) m[i * 3 + j] = m[i * 3 + j]! + v[i]! * v[j]!;
    }
  }
  const det = (q: number[]) => q[0]! * (q[4]! * q[8]! - q[5]! * q[7]!) - q[1]! * (q[3]! * q[8]! - q[5]! * q[6]!) + q[2]! * (q[3]! * q[7]! - q[4]! * q[6]!);
  const d = det(m);
  if (Math.abs(d) < 1e-9) return mitreOffset(ns.slice(0, 2), t);
  const col = (i: number) => { const q = [...m]; q[i] = r[0]!; q[3 + i] = r[1]!; q[6 + i] = r[2]!; return det(q) / d; };
  const x = { x: col(0), y: col(1), z: col(2) };
  // guard against huge offsets where planes are nearly parallel
  return Math.hypot(x.x, x.y, x.z) > 4 * t ? mitreOffset(ns.slice(0, 2), t) : x;
}
