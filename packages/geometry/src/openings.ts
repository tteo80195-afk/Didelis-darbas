/**
 * Parametric window / door fillers at LOD 200 (plan 7.3, 7.8): frame, sashes / leaf, glass and
 * sills positioned in the wall depth. Profiles and hardware come at LOD 300.
 */
import { boxMesh, type Mesh } from './mesh.ts';
import { add, mul, type P2, type P3 } from './math.ts';
import type { WallFrame } from './wall/layout.ts';

export type PartMaterial =
  | { kind: 'color'; code: string }
  | { kind: 'catalog'; id: string }
  | { kind: 'glass' };

export interface Part { name: string; mesh: Mesh; material: PartMaterial }

export interface OpeningFill {
  kind: 'window' | 'door' | 'garage-door' | 'skylight';
  u0: number; u1: number; z0: number; z1: number;
  /** Distance of the frame exterior face from the wall exterior face. */
  depth: number;
  frameDepth: number;
  frameWidth: number;
  sections: number;
  colorOutside: string;
  colorInside: string;
  sillOutside: boolean;
  sillInside: boolean;
}

/** Thickness of the reveal lining (render / board returned into the opening), mm. */
export const REVEAL_LINING = 10;
const LINED_OUTSIDE = new Set(['finish-ext', 'cladding']);
const LINED_INSIDE = new Set(['finish-int', 'board']);

export function openingParts(f: WallFrame, o: OpeningFill): Part[] {
  const U: P3 = { x: f.u.x, y: f.u.y, z: 0 };
  const N: P3 = { x: f.n.x, y: f.n.y, z: 0 };
  const Z: P3 = { x: 0, y: 0, z: 1 };
  const base = (u: number, o2: number, z: number): P3 => { const p: P2 = add(add(f.origin, mul(f.u, u)), mul(f.n, o2)); return { x: p.x, y: p.y, z }; };
  const box = (u: number, depthFromExt: number, z: number, su: number, sv: number, sw: number) =>
    boxMesh(base(u, f.extFace + depthFromExt, z), U, N, Z, su, sv, sw);
  const parts: Part[] = [];
  const W = o.u1 - o.u0;
  const H = o.z1 - o.z0;
  const fw = Math.min(o.frameWidth, W / 4, H / 4);
  const fd = o.frameDepth;
  const d = o.depth;
  const frame: PartMaterial = { kind: 'color', code: o.colorOutside };
  const door = o.kind === 'door' || o.kind === 'garage-door';

  parts.push({ name: 'frame-left', mesh: box(o.u0, d, o.z0, fw, fd, H), material: frame });
  parts.push({ name: 'frame-right', mesh: box(o.u1 - fw, d, o.z0, fw, fd, H), material: frame });
  parts.push({ name: 'frame-head', mesh: box(o.u0 + fw, d, o.z1 - fw, W - 2 * fw, fd, fw), material: frame });
  if (!door) parts.push({ name: 'frame-sill', mesh: box(o.u0 + fw, d, o.z0, W - 2 * fw, fd, fw), material: frame });

  const innerU0 = o.u0 + fw, innerU1 = o.u1 - fw;
  const innerZ0 = door ? o.z0 : o.z0 + fw, innerZ1 = o.z1 - fw;
  if (door) {
    const leafT = o.kind === 'garage-door' ? 45 : 60;
    parts.push({ name: 'leaf', mesh: box(innerU0, d + (fd - leafT) / 2, innerZ0, innerU1 - innerU0, leafT, innerZ1 - innerZ0), material: frame });
  } else {
    const n = Math.max(1, Math.round(o.sections));
    const mull = 80;
    const clear = (innerU1 - innerU0 - (n - 1) * mull) / n;
    for (let i = 0; i < n; i++) {
      const su = innerU0 + i * (clear + mull);
      // sash ring (narrow) + glazing
      const sw = Math.min(55, clear / 5, (innerZ1 - innerZ0) / 5);
      const sashD = fd - 10;
      parts.push({ name: `sash-${i}-l`, mesh: box(su, d + 5, innerZ0, sw, sashD, innerZ1 - innerZ0), material: frame });
      parts.push({ name: `sash-${i}-r`, mesh: box(su + clear - sw, d + 5, innerZ0, sw, sashD, innerZ1 - innerZ0), material: frame });
      parts.push({ name: `sash-${i}-t`, mesh: box(su + sw, d + 5, innerZ1 - sw, clear - 2 * sw, sashD, sw), material: frame });
      parts.push({ name: `sash-${i}-b`, mesh: box(su + sw, d + 5, innerZ0, clear - 2 * sw, sashD, sw), material: frame });
      parts.push({ name: `glass-${i}`, mesh: box(su + sw, d + fd / 2 - 12, innerZ0 + sw, clear - 2 * sw, 24, innerZ1 - innerZ0 - 2 * sw), material: { kind: 'glass' } });
      if (i < n - 1) parts.push({ name: `mullion-${i}`, mesh: box(su + clear, d, innerZ0, mull, fd, innerZ1 - innerZ0), material: frame });
    }
  }
  const thickness = f.intFace - f.extFace;
  if (o.sillOutside && !door && d > 1) {
    parts.push({ name: 'sill-outside', mesh: box(o.u0 - 20, -40, o.z0 - 30, W + 40, d + 40 + 10, 30), material: { kind: 'color', code: 'RAL7016' } });
  }
  const innerDepth = thickness - (d + fd);
  if (o.sillInside && !door && innerDepth > 1) {
    parts.push({ name: 'sill-inside', mesh: box(o.u0 - 20, d + fd - 10, o.z0 - 20, W + 40, innerDepth + 10 + 20, 20), material: { kind: 'color', code: 'RAL9016' } });
  }
  // Reveal linings: the facade finish returns into the opening up to the frame, the interior finish behind
  // it, so the insulation and the raw structure never show in a reveal (plan 7.3, 9.1 "angokraščiai").
  const t = REVEAL_LINING;
  const first = f.layers[0], last = f.layers[f.layers.length - 1];
  const lining = (side: 'ext' | 'int', from: number, depth: number, material: PartMaterial, withBottom: boolean) => {
    if (depth <= 1 || W <= 2 * t || H <= 2 * t) return;
    parts.push({ name: `reveal-${side}-left`, mesh: box(o.u0, from, o.z0, t, depth, H), material });
    parts.push({ name: `reveal-${side}-right`, mesh: box(o.u1 - t, from, o.z0, t, depth, H), material });
    parts.push({ name: `reveal-${side}-head`, mesh: box(o.u0 + t, from, o.z1 - t, W - 2 * t, depth, t), material });
    if (withBottom) parts.push({ name: `reveal-${side}-bottom`, mesh: box(o.u0 + t, from, o.z0, W - 2 * t, depth, t), material });
  };
  if (first && LINED_OUTSIDE.has(first.role)) lining('ext', 0, d, { kind: 'catalog', id: first.materialId }, !door && !o.sillOutside);
  if (last && LINED_INSIDE.has(last.role)) lining('int', d + fd, innerDepth, { kind: 'catalog', id: last.materialId }, !door && !o.sillInside);
  return parts;
}
