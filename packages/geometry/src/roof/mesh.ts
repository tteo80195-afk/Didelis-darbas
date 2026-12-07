import earcut from 'earcut';
import { MeshBuilder, type Mesh } from '../mesh.ts';
import type { P3 } from '../math.ts';
import type { RoofFace } from './roof.ts';

/** Solid slab for a sloped roof face: the outline is the underside, extruded along the face normal. */
export function roofFaceMesh(face: RoofFace, thickness: number): Mesh {
  const b = new MeshBuilder();
  const pts = face.outline;
  if (pts.length < 3 || face.vertical) return b.build();
  // Newell normal (points up for CCW-from-above outlines)
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, c = pts[(i + 1) % pts.length]!;
    nx += (a.y - c.y) * (a.z + c.z); ny += (a.z - c.z) * (a.x + c.x); nz += (a.x - c.x) * (a.y + c.y);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  let n: P3 = { x: nx / l, y: ny / l, z: nz / l };
  if (n.z < 0) n = { x: -n.x, y: -n.y, z: -n.z };
  // in-plane basis for triangulation
  const e1 = norm3(sub3(pts[1]!, pts[0]!));
  const e2 = cross3(n, e1);
  const uv = pts.map((p) => ({ x: dot3(sub3(p, pts[0]!), e1), y: dot3(sub3(p, pts[0]!), e2) }));
  const flat = uv.flatMap((p) => [p.x, p.y]);
  const tris = earcut(flat, [], 2);
  const top = pts.map((p) => ({ x: p.x + n.x * thickness, y: p.y + n.y * thickness, z: p.z + n.z * thickness }));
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
