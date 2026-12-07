/**
 * Roof accessories (plan 8.6–8.8, 9.x): fascia boards and boxed soffits under the overhang, gutters along the
 * eaves and downpipes from the eave corners to the ground. LOD 200 boxes; lengths feed the quantities.
 */
import { boxMesh, MeshBuilder, type Mesh } from '../mesh.ts';
import { pointInPolygon, type P2, type P3 } from '../math.ts';
import type { PartMaterial } from '../openings.ts';
import type { RoofResult } from './roof.ts';

export interface AccessoryPart { name: string; mesh: Mesh; material: PartMaterial; lengthMm?: number }

export interface RoofAccessoryOptions {
  /** Fascia board height (mm) and colour; omit for none. */
  fascia?: { height: number; color: string };
  /** Boxed soffit under sloped overhangs; omit for none (exposed rafter tails). */
  soffit?: { color: string };
  /** Gutter width (mm), colour and downpipe size; omit for none (hidden or no gutters). */
  gutter?: { size: number; color: string; downpipe: number };
  /** Ground level the downpipes reach. */
  terrainZ: number;
}

const FASCIA_T = 25;

export function roofAccessories(roof: RoofResult, o: RoofAccessoryOptions): AccessoryPart[] {
  const parts: AccessoryPart[] = [];
  const Z: P3 = { x: 0, y: 0, z: 1 };
  const eaves = roof.lines.filter((l) => l.kind === 'eave' && l.lengthMm > 50);
  const corners: { p: P2; out: P2; along: P2 }[] = [];
  eaves.forEach((l, i) => {
    const L = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
    if (L < 1) return;
    const U: P3 = { x: (l.b.x - l.a.x) / L, y: (l.b.y - l.a.y) / L, z: 0 };
    let N: P3 = { x: U.y, y: -U.x, z: 0 };
    const mid = { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 };
    if (pointInPolygon({ x: mid.x + N.x * 20, y: mid.y + N.y * 20 }, roof.eaveOutline)) N = { x: -N.x, y: -N.y, z: 0 };
    const z = Math.min(l.a.z, l.b.z);
    const at = (s: number, off: number, zz: number): P3 => ({ x: l.a.x + U.x * s + N.x * off, y: l.a.y + U.y * s + N.y * off, z: zz });
    let front = 0; // how far out the next accessory starts
    if (o.fascia) {
      const h = o.fascia.height;
      parts.push({ name: `fascia-${i}`, mesh: boxMesh(at(0, 0, z - h * 0.6), U, N, Z, L, FASCIA_T, h), material: { kind: 'color', code: o.fascia.color }, lengthMm: L });
      front = FASCIA_T;
    }
    if (o.gutter) {
      const g = o.gutter.size;
      parts.push({ name: `gutter-${i}`, mesh: boxMesh(at(0, front, z - g * 0.75), U, N, Z, L, g, g * 0.65), material: { kind: 'color', code: o.gutter.color }, lengthMm: L });
      for (const [p, sgn] of [[l.a, 1], [l.b, -1]] as const) {
        corners.push({ p: { x: p.x + N.x * (front + g / 2), y: p.y + N.y * (front + g / 2) }, out: N, along: { x: U.x * sgn, y: U.y * sgn } });
      }
    }
  });
  // one downpipe per eave corner (two eave lines meeting at a hip corner share it): from the gutter outlet a
  // swan neck runs back to the wall, then the pipe goes down the wall face to the ground
  if (o.gutter) {
    const d = o.gutter.downpipe;
    const kept: P2[] = [];
    const top = roof.eaveZ - o.gutter.size * 0.75;
    for (const c of corners) {
      // the wall corner under this eave end: nearest footprint vertex
      let wc = roof.footprint[0]!, best = Infinity;
      for (const f of roof.footprint) { const dd = Math.hypot(f.x - c.p.x, f.y - c.p.y); if (dd < best) { best = dd; wc = f; } }
      // pipe centre: just off the wall face, a little in from the corner
      const pipe = { x: wc.x + c.out.x * (d / 2 + 30) + c.along.x * (d + 150), y: wc.y + c.out.y * (d / 2 + 30) + c.along.y * (d + 150) };
      if (kept.some((k) => Math.hypot(k.x - pipe.x, k.y - pipe.y) < 1500)) continue;
      kept.push(pipe);
      const outlet = { x: c.p.x + c.along.x * (d + 150), y: c.p.y + c.along.y * (d + 150) };
      const neckZ = top - 2.5 * d;
      const h = neckZ - o.terrainZ;
      if (h <= 0) continue;
      const mat: PartMaterial = { kind: 'color', code: o.gutter.color };
      parts.push({ name: `downpipe-${kept.length}`, mesh: boxMesh({ x: pipe.x - d / 2, y: pipe.y - d / 2, z: o.terrainZ }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, Z, d, d, h), material: mat, lengthMm: h + (top - neckZ) });
      // outlet stub under the gutter and the swan neck back to the wall
      parts.push({ name: `outlet-${kept.length}`, mesh: boxMesh({ x: outlet.x - d / 2, y: outlet.y - d / 2, z: neckZ }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, Z, d, d, top - neckZ), material: mat });
      const L = Math.hypot(pipe.x - outlet.x, pipe.y - outlet.y);
      if (L > 1) {
        const u: P3 = { x: (pipe.x - outlet.x) / L, y: (pipe.y - outlet.y) / L, z: 0 };
        const v: P3 = { x: -u.y, y: u.x, z: 0 };
        parts.push({ name: `swan-neck-${kept.length}`, mesh: boxMesh({ x: outlet.x - v.x * d / 2 - u.x * d / 2, y: outlet.y - v.y * d / 2 - u.y * d / 2, z: neckZ - d }, u, v, Z, L + d, d, d), material: mat });
      }
    }
  }
  // boxed soffits: horizontal boards from the wall line out to the fascia under every sloped overhang
  if (o.soffit) {
    const fp = roof.footprint, eo = roof.eaveOutline;
    const b = new MeshBuilder();
    const n = Math.min(fp.length, eo.length);
    for (let i = 0; i < n; i++) {
      const e = roof.edges[i];
      if (!e || e.overhang <= 1 || e.profile[0]!.slopeDeg >= 89.9) continue;
      const z = roof.eaveZ - 1;
      const q = [fp[i]!, fp[(i + 1) % n]!, eo[(i + 1) % n]!, eo[i]!].map((p) => ({ x: p.x, y: p.y, z }));
      b.convex(q, { x: 0, y: 0, z: -1 });
    }
    const mesh = b.build();
    if (mesh.indices.length) parts.push({ name: 'soffit', mesh, material: { kind: 'color', code: o.soffit.color } });
  }
  return parts;
}
