import earcut from 'earcut';
import { MeshBuilder, type Mesh } from '../mesh.ts';
import type { P3 } from '../math.ts';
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
export function roofFaceMesh(face: RoofFace, thickness: number, topOf?: (p: P3, n: P3) => P3): Mesh {
  const b = new MeshBuilder();
  const pts = face.outline;
  if (pts.length < 3 || face.vertical) return b.build();
  const n = faceNormal(pts);
  // in-plane basis for triangulation
  const e1 = norm3(sub3(pts[1]!, pts[0]!));
  const e2 = cross3(n, e1);
  const uv = pts.map((p) => ({ x: dot3(sub3(p, pts[0]!), e1), y: dot3(sub3(p, pts[0]!), e2) }));
  const flat = uv.flatMap((p) => [p.x, p.y]);
  const tris = earcut(flat, [], 2);
  const top = pts.map((p) => topOf?.(p, n) ?? { x: p.x + n.x * thickness, y: p.y + n.y * thickness, z: p.z + n.z * thickness });
  const neg = { x: -n.x, y: -n.y, z: -n.z };
  for (let i = 0; i < tris.length; i += 3) {
    b.tri(top[tris[i]!]!, top[tris[i + 1]!]!, top[tris[i + 2]!]!, n);
    b.tri(pts[tris[i]!]!, pts[tris[i + 1]!]!, pts[tris[i + 2]!]!, neg);
  }
  // outward side of each boundary edge from the polygon orientation (robust for non-convex faces)
  let area2 = 0;
  for (let i = 0; i < uv.length; i++) area2 += uv[i]!.x * uv[(i + 1) % uv.length]!.y - uv[(i + 1) % uv.length]!.x * uv[i]!.y;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, c = pts[(i + 1) % pts.length]!;
    const edge = sub3(c, a);
    const side = area2 > 0 ? cross3(edge, n) : cross3(n, edge);
    b.convex([a, c, top[(i + 1) % pts.length]!, top[i]!], side);
  }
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
export function roofMeshes(roof: RoofResult, thickness: number): { faceIndex: number; mesh: Mesh }[] {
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
    .map((f, i) => ({ faceIndex: i, mesh: roofFaceMesh(f, thickness, topOf) }))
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
