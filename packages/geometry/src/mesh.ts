import earcut from 'earcut';
import type { P2, P3 } from './math.ts';

/** Indexed triangle mesh in millimetres, z up. Triangles wind counter-clockwise seen from outside. */
export interface Mesh { positions: number[]; indices: number[] }

export const emptyMesh = (): Mesh => ({ positions: [], indices: [] });

export class MeshBuilder {
  readonly positions: number[] = [];
  readonly indices: number[] = [];

  vertex(p: P3): number {
    this.positions.push(p.x, p.y, p.z);
    return this.positions.length / 3 - 1;
  }

  /** Add a triangle, flipped if necessary so that its normal agrees with `outward`. */
  tri(a: P3, b: P3, c: P3, outward?: P3): void {
    const n = triNormal(a, b, c);
    if (Math.hypot(n.x, n.y, n.z) < 1e-9) return; // degenerate
    if (outward && n.x * outward.x + n.y * outward.y + n.z * outward.z < 0) [b, c] = [c, b];
    this.indices.push(this.vertex(a), this.vertex(b), this.vertex(c));
  }

  /**
   * Planar polygon with optional holes. `uv` are 2D coordinates of the same points in the polygon
   * plane (used for triangulation); `outward` orients the result.
   */
  polygon(outer: { p: P3; uv: P2 }[], holes: { p: P3; uv: P2 }[][], outward: P3): void {
    if (outer.length < 3) return;
    const all = [...outer, ...holes.flat()];
    const flat: number[] = [];
    for (const v of all) flat.push(v.uv.x, v.uv.y);
    const holeIdx: number[] = [];
    let k = outer.length;
    for (const h of holes) { holeIdx.push(k); k += h.length; }
    const tris = earcut(flat, holeIdx, 2);
    for (let i = 0; i < tris.length; i += 3) {
      const t = [all[tris[i]!]!, all[tris[i + 1]!]!, all[tris[i + 2]!]!];
      // Earcut may bridge holes through vertices lying exactly on a triangle edge (aligned window heads):
      // such T-junctions leave the mesh open, so split those triangles from their centroid.
      const loop: { p: P3; uv: P2 }[] = [];
      for (let e = 0; e < 3; e++) {
        const a = t[e]!, b = t[(e + 1) % 3]!;
        loop.push(a);
        const onEdge = all.filter((v) => v !== a && v !== b && between(v.uv, a.uv, b.uv));
        onEdge.sort((x, y) => dist2(x.uv, a.uv) - dist2(y.uv, a.uv));
        loop.push(...onEdge);
      }
      if (loop.length === 3) { this.tri(t[0]!.p, t[1]!.p, t[2]!.p, outward); continue; }
      const c = { x: (t[0]!.p.x + t[1]!.p.x + t[2]!.p.x) / 3, y: (t[0]!.p.y + t[1]!.p.y + t[2]!.p.y) / 3, z: (t[0]!.p.z + t[1]!.p.z + t[2]!.p.z) / 3 };
      for (let k = 0; k < loop.length; k++) this.tri(c, loop[k]!.p, loop[(k + 1) % loop.length]!.p, outward);
    }
  }

  /** Planar quad / polygon without holes, fan-triangulated (must be convex). */
  convex(pts: P3[], outward: P3): void {
    for (let i = 1; i + 1 < pts.length; i++) this.tri(pts[0]!, pts[i]!, pts[i + 1]!, outward);
  }

  append(m: Mesh): void {
    const base = this.positions.length / 3;
    this.positions.push(...m.positions);
    for (const i of m.indices) this.indices.push(i + base);
  }

  build(): Mesh {
    return { positions: [...this.positions], indices: [...this.indices] };
  }
}

const dist2 = (a: P2, b: P2) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
/** Is p strictly inside segment a-b (collinear within a tolerance)? */
function between(p: P2, a: P2, b: P2): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return false;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  if (t <= 1e-9 || t >= 1 - 1e-9) return false;
  const cross = (p.x - a.x) * dy - (p.y - a.y) * dx;
  return Math.abs(cross) / Math.sqrt(l2) < 1e-6;
}

export function triNormal(a: P3, b: P3, c: P3): P3 {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
  return { x: uy * vz - uz * vy, y: uz * vx - ux * vz, z: ux * vy - uy * vx };
}

export interface MeshStats {
  vertices: number;
  triangles: number;
  /** Signed volume in m³ (positive for closed outward-wound meshes). */
  volumeM3: number;
  /** Surface area in m². */
  areaM2: number;
  /** Closed 2-manifold with consistent winding. */
  closed: boolean;
  bbox: { min: P3; max: P3 };
}

function key(x: number, y: number, z: number): string {
  return `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
}

/** Welded topology statistics: used by golden tests to prove watertightness. */
export function meshStats(m: Mesh): MeshStats {
  const P = m.positions;
  const ids = new Map<string, number>();
  const weld: number[] = [];
  for (let i = 0; i < P.length; i += 3) {
    const k = key(P[i]!, P[i + 1]!, P[i + 2]!);
    let id = ids.get(k);
    if (id === undefined) { id = ids.size; ids.set(k, id); }
    weld.push(id);
  }
  const directed = new Map<string, number>();
  let vol = 0;
  let area = 0;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i < P.length; i += 3) {
    min.x = Math.min(min.x, P[i]!); min.y = Math.min(min.y, P[i + 1]!); min.z = Math.min(min.z, P[i + 2]!);
    max.x = Math.max(max.x, P[i]!); max.y = Math.max(max.y, P[i + 1]!); max.z = Math.max(max.z, P[i + 2]!);
  }
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t]!, m.indices[t + 1]!, m.indices[t + 2]!];
    const pa = { x: P[a * 3]!, y: P[a * 3 + 1]!, z: P[a * 3 + 2]! };
    const pb = { x: P[b * 3]!, y: P[b * 3 + 1]!, z: P[b * 3 + 2]! };
    const pc = { x: P[c * 3]!, y: P[c * 3 + 1]!, z: P[c * 3 + 2]! };
    vol += (pa.x * (pb.y * pc.z - pb.z * pc.y) - pa.y * (pb.x * pc.z - pb.z * pc.x) + pa.z * (pb.x * pc.y - pb.y * pc.x)) / 6;
    const n = triNormal(pa, pb, pc);
    area += Math.hypot(n.x, n.y, n.z) / 2;
    const w = [weld[a]!, weld[b]!, weld[c]!];
    for (let e = 0; e < 3; e++) {
      const k = `${w[e]}>${w[(e + 1) % 3]}`;
      directed.set(k, (directed.get(k) ?? 0) + 1);
    }
  }
  let closed = directed.size > 0;
  for (const [k, count] of directed) {
    const [x, y] = k.split('>');
    if (count !== 1 || directed.get(`${y}>${x}`) !== 1) { closed = false; break; }
  }
  return {
    vertices: ids.size, triangles: m.indices.length / 3, volumeM3: vol / 1e9, areaM2: area / 1e6, closed,
    bbox: m.indices.length ? { min, max } : { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
  };
}

/** Closed prism from a plan polygon (CCW or CW) between z0 and z1, with optional holes. */
export function extrudePolygon(outline: readonly P2[], holes: readonly (readonly P2[])[], z0: number, z1: number): Mesh {
  const b = new MeshBuilder();
  const up = { x: 0, y: 0, z: 1 };
  const down = { x: 0, y: 0, z: -1 };
  const ring = (pts: readonly P2[], z: number) => pts.map((p) => ({ p: { x: p.x, y: p.y, z }, uv: p }));
  b.polygon(ring(outline, z1), holes.map((h) => ring(h, z1)), up);
  b.polygon(ring(outline, z0), holes.map((h) => ring(h, z0)), down);
  const sides = (pts: readonly P2[], isHole: boolean) => {
    const ccw = area2(pts) > 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[(i + 1) % pts.length]!;
      const dx = q.x - p.x, dy = q.y - p.y;
      // outward of the solid: right of the edge for CCW outer rings
      let out = { x: dy, y: -dx, z: 0 };
      if (!ccw) out = { x: -out.x, y: -out.y, z: 0 };
      if (isHole) out = { x: -out.x, y: -out.y, z: 0 };
      b.convex([{ x: p.x, y: p.y, z: z0 }, { x: q.x, y: q.y, z: z0 }, { x: q.x, y: q.y, z: z1 }, { x: p.x, y: p.y, z: z1 }], out);
    }
  };
  sides(outline, false);
  holes.forEach((h) => sides(h, true));
  return b.build();
}

function area2(pts: readonly P2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) a += pts[i]!.x * pts[(i + 1) % pts.length]!.y - pts[(i + 1) % pts.length]!.x * pts[i]!.y;
  return a;
}

/** Axis-aligned box in a local frame (origin, unit axes u, v, w). */
export function boxMesh(origin: P3, u: P3, v: P3, w: P3, su: number, sv: number, sw: number): Mesh {
  const b = new MeshBuilder();
  const at = (a: number, c: number, d: number): P3 => ({
    x: origin.x + u.x * a + v.x * c + w.x * d,
    y: origin.y + u.y * a + v.y * c + w.y * d,
    z: origin.z + u.z * a + v.z * c + w.z * d,
  });
  const neg = (p: P3): P3 => ({ x: -p.x, y: -p.y, z: -p.z });
  const c = [at(0, 0, 0), at(su, 0, 0), at(su, sv, 0), at(0, sv, 0), at(0, 0, sw), at(su, 0, sw), at(su, sv, sw), at(0, sv, sw)];
  b.convex([c[0]!, c[1]!, c[2]!, c[3]!], neg(w));
  b.convex([c[4]!, c[5]!, c[6]!, c[7]!], w);
  b.convex([c[0]!, c[1]!, c[5]!, c[4]!], neg(v));
  b.convex([c[3]!, c[2]!, c[6]!, c[7]!], v);
  b.convex([c[0]!, c[3]!, c[7]!, c[4]!], neg(u));
  b.convex([c[1]!, c[2]!, c[6]!, c[5]!], u);
  return b.build();
}
