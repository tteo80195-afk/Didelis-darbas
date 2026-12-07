/**
 * Roof windows (plan 8.6 "stoglangiai"): a rectangle in the plane of one sloped roof face, given by its plan
 * centre, width along the eave and length up the slope. The roof slab gets a hole; the window is a frame,
 * a glass pane and flashing standing slightly proud of the roof.
 */
import { boxMesh } from '../mesh.ts';
import { pointInPolygon, type P2, type P3 } from '../math.ts';
import type { Part, PartMaterial } from '../openings.ts';
import { faceNormal } from './mesh.ts';
import type { RoofResult } from './roof.ts';

export interface SkylightIn { x: number; y: number; width: number; length: number; frameColor: string }
export interface PlacedSkylight { faceIndex: number; hole: P2[]; parts: Part[]; areaM2: number }

export function placeSkylight(roof: RoofResult, s: SkylightIn, roofThickness: number): PlacedSkylight | { error: string } {
  const c: P2 = { x: s.x, y: s.y };
  const fi = roof.faces.findIndex((f) => !f.vertical && f.outline.length >= 3 && pointInPolygon(c, f.outline));
  if (fi < 0) return { error: 'not on a sloped roof face' };
  const face = roof.faces[fi]!;
  const n = faceNormal(face.outline);
  if (n.z > 0.999) return { error: 'flat roof: use a flat-roof skylight' };
  const p0 = face.outline[0]!;
  const zAt = (x: number, y: number) => p0.z - (n.x * (x - p0.x) + n.y * (y - p0.y)) / n.z;
  // t: along the eave (horizontal), u: up the slope, both in the face plane
  const h = Math.hypot(n.x, n.y);
  const t: P3 = { x: -n.y / h, y: n.x / h, z: 0 };
  let u: P3 = { x: n.y * t.z - n.z * t.y, y: n.z * t.x - n.x * t.z, z: n.x * t.y - n.y * t.x };
  if (u.z < 0) u = { x: -u.x, y: -u.y, z: -u.z };
  const centre: P3 = { x: c.x, y: c.y, z: zAt(c.x, c.y) };
  const at = (a: number, b: number, off = 0): P3 => ({
    x: centre.x + t.x * a + u.x * b + n.x * off, y: centre.y + t.y * a + u.y * b + n.y * off, z: centre.z + t.z * a + u.z * b + n.z * off,
  });
  const W = s.width, L = s.length;
  const corners = [at(-W / 2, -L / 2), at(W / 2, -L / 2), at(W / 2, L / 2), at(-W / 2, L / 2)];
  const hole = corners.map((p) => ({ x: p.x, y: p.y }));
  // the whole window must sit inside its face
  if (!hole.every((p) => pointInPolygon(p, face.outline))) return { error: 'does not fit on its roof face' };
  const frame: PartMaterial = { kind: 'color', code: s.frameColor };
  const fw = 70, up = roofThickness + 60; // frame stands 60 mm above the roof surface
  const box = (a: number, b: number, sa: number, sb: number, off: number, sh: number) => boxMesh(at(a, b, off), t, u, n, sa, sb, sh);
  const parts: Part[] = [
    { name: 'frame-bottom', mesh: box(-W / 2, -L / 2, W, fw, 0, up), material: frame },
    { name: 'frame-top', mesh: box(-W / 2, L / 2 - fw, W, fw, 0, up), material: frame },
    { name: 'frame-left', mesh: box(-W / 2, -L / 2 + fw, fw, L - 2 * fw, 0, up), material: frame },
    { name: 'frame-right', mesh: box(W / 2 - fw, -L / 2 + fw, fw, L - 2 * fw, 0, up), material: frame },
    { name: 'glass', mesh: box(-W / 2 + fw, -L / 2 + fw, W - 2 * fw, L - 2 * fw, up - 40, 24), material: { kind: 'glass' } },
    // flashing collar on the roof around the frame
    { name: 'flashing', mesh: box(-W / 2 - 60, -L / 2 - 80, W + 120, 80, roofThickness, 15), material: frame },
  ];
  return { faceIndex: fi, hole, parts, areaM2: (W * L) / 1e6 };
}
