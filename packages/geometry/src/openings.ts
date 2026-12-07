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

export interface Part { name: string; mesh: Mesh; material: PartMaterial; /** Running length for linear parts (gutters, rails), mm. */ lengthMm?: number }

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
  /** Fixed fanlight above a transom bar, mm (window.layout transom). */
  transomHeight?: number;
  /** Glazing bars (window.grilles): pattern, bar width, colour. */
  grille?: { pattern: string; bar: number; color: string };
  /** External shading (window.shading): type and box colour. */
  shading?: { type: string; color: string };
  /** Handles (window.hardware / door leaf): colour; windows get handles only when set. */
  handleColor?: string;
}

/** Columns x rows of lites per glass pane for the common grille patterns. */
const GRILLES: Record<string, [number, number]> = {
  cross: [2, 2], '6-lite': [2, 3], '8-lite': [2, 4], '9-lite': [3, 3], georgian: [3, 4], t: [1, 2], prairie: [3, 3],
};

/** Glazing bars across one glass pane (u0..u1, z0..z1). */
function grilleBars(parts: Part[], box: (u: number, depth: number, z: number, su: number, sv: number, sw: number) => Mesh, o: OpeningFill, u0: number, u1: number, z0: number, z1: number, depth: number): void {
  if (!o.grille || o.grille.pattern === 'none') return;
  const [cols, rows] = GRILLES[o.grille.pattern] ?? [2, 2];
  const b = o.grille.bar, W = u1 - u0, H = z1 - z0;
  const mat: PartMaterial = { kind: 'color', code: o.grille.color };
  if (o.grille.pattern === 'prairie') {
    // bars near the edges only
    const inset = Math.min(W, H) * 0.18;
    for (const u of [u0 + inset, u1 - inset - b]) parts.push({ name: 'grille', mesh: box(u, depth - 4, z0, b, 32, H), material: mat });
    for (const z of [z0 + inset, z1 - inset - b]) parts.push({ name: 'grille', mesh: box(u0, depth - 4, z, W, 32, b), material: mat });
    return;
  }
  for (let c = 1; c < cols; c++) parts.push({ name: 'grille', mesh: box(u0 + (W * c) / cols - b / 2, depth - 4, z0, b, 32, H), material: mat });
  for (let r = 1; r < rows; r++) parts.push({ name: 'grille', mesh: box(u0, depth - 4, z0 + (H * r) / rows - b / 2, W, 32, b), material: mat });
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
  const innerZ0 = door ? o.z0 : o.z0 + fw;
  let innerZ1 = o.z1 - fw;
  // a fixed fanlight above a transom bar (window.layout transom)
  const tH = o.transomHeight && !door && o.transomHeight < (innerZ1 - innerZ0) * 0.6 ? o.transomHeight : 0;
  if (tH) {
    const tz = innerZ1 - tH;
    parts.push({ name: 'transom', mesh: box(innerU0, d, tz - 60, innerU1 - innerU0, fd, 60), material: frame });
    parts.push({ name: 'glass-fanlight', mesh: box(innerU0, d + fd / 2 - 12, tz, innerU1 - innerU0, 24, innerZ1 - tz), material: { kind: 'glass' } });
    grilleBars(parts, box, o, innerU0, innerU1, tz, innerZ1, d + fd / 2 - 12);
    innerZ1 = tz - 60;
  }
  if (door) {
    const leafT = o.kind === 'garage-door' ? 45 : 60;
    const leafD = d + (fd - leafT) / 2;
    parts.push({ name: 'leaf', mesh: box(innerU0, leafD, innerZ0, innerU1 - innerU0, leafT, innerZ1 - innerZ0), material: frame });
    if (o.kind === 'garage-door') {
      // sectional door: a dark groove at every panel joint (~500 mm sections)
      const n = Math.max(2, Math.round((innerZ1 - innerZ0) / 520));
      for (let k = 1; k < n; k++) parts.push({ name: `section-joint-${k}`, mesh: box(innerU0, leafD - 3, innerZ0 + ((innerZ1 - innerZ0) * k) / n - 8, innerU1 - innerU0, 3, 16), material: { kind: 'color', code: 'RAL7021' } });
    } else {
      // lever handle on the outside, lock side
      parts.push({ name: 'handle', mesh: box(innerU1 - 110, leafD - 45, o.z0 + 1000, 130, 45, 25), material: { kind: 'color', code: o.handleColor ?? 'RAL9006' } });
    }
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
      grilleBars(parts, box, o, su + sw, su + clear - sw, innerZ0 + sw, innerZ1 - sw, d + fd / 2 - 12);
      if (i < n - 1) parts.push({ name: `mullion-${i}`, mesh: box(su + clear, d, innerZ0, mull, fd, innerZ1 - innerZ0), material: frame });
      // handle on the inside face of every opening sash (the middle of its free side)
      if (o.handleColor) parts.push({ name: `handle-${i}`, mesh: box(i % 2 ? su + sw / 2 - 12 : su + clear - sw / 2 - 12, d + fd, innerZ0 + (innerZ1 - innerZ0) / 2 - 60, 24, 35, 120), material: { kind: 'color', code: o.handleColor } });
    }
  }
  // roller-shutter box above the opening (window.shading)
  if (o.shading && o.shading.type !== 'none' && o.shading.type !== 'roller.recessed' && o.shading.type !== 'shutter') {
    const h = o.shading.type === 'raffstore' ? 150 : 200;
    parts.push({ name: 'shading-box', mesh: box(o.u0 - 20, -170, o.z1, W + 40, 170 + Math.max(0, d), h), material: { kind: 'color', code: o.shading.color } });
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

/** Window / door surround on the facade (plan 9.3 "apvadai"): jambs and a head, standing proud of the wall face. */
export interface TrimSpec {
  type: string;
  /** Board / band width, mm. */
  width: number;
  /** Projection from the facade face, mm. */
  projection: number;
  /** Head height (a carved crown is taller than the jambs), mm. */
  headHeight: number;
  color: string;
  /** Catalog material instead of a paint colour (brick or stone surrounds). */
  materialId?: string;
}

export function trimParts(f: WallFrame, o: { u0: number; u1: number; z0: number; z1: number; door: boolean }, t: TrimSpec): Part[] {
  const U: P3 = { x: f.u.x, y: f.u.y, z: 0 };
  const N: P3 = { x: f.n.x, y: f.n.y, z: 0 };
  const Z: P3 = { x: 0, y: 0, z: 1 };
  // outside the facade skin (2 mm) the trim projects towards the exterior (smaller offsets)
  const o0 = f.extFace - 2 - t.projection;
  const box = (u: number, z: number, su: number, sw: number) => {
    const p: P2 = add(add(f.origin, mul(f.u, u)), mul(f.n, o0));
    return boxMesh({ x: p.x, y: p.y, z }, U, N, Z, su, t.projection, sw);
  };
  const mat: PartMaterial = t.materialId ? { kind: 'catalog', id: t.materialId } : { kind: 'color', code: t.color };
  const w = t.width, W = o.u1 - o.u0;
  const parts: Part[] = [
    { name: 'trim-left', mesh: box(o.u0 - w, o.z0, w, o.z1 - o.z0), material: mat },
    { name: 'trim-right', mesh: box(o.u1, o.z0, w, o.z1 - o.z0), material: mat },
    { name: 'trim-head', mesh: box(o.u0 - w, o.z1, W + 2 * w, t.headHeight), material: mat },
  ];
  if (!o.door) parts.push({ name: 'trim-apron', mesh: box(o.u0 - w, o.z0 - 30 - w * 0.6, W + 2 * w, w * 0.6), material: mat });
  return parts;
}

/** A pair of shutters folded open beside a window (plan 9.3 "langinės"). */
export function shutterParts(f: WallFrame, o: { u0: number; u1: number; z0: number; z1: number }, color: string, type: string): Part[] {
  const U: P3 = { x: f.u.x, y: f.u.y, z: 0 };
  const N: P3 = { x: f.n.x, y: f.n.y, z: 0 };
  const Z: P3 = { x: 0, y: 0, z: 1 };
  const T = 30, gap = 4;
  const o0 = f.extFace - 2 - gap - T;
  const W = (o.u1 - o.u0) / 2, H = o.z1 - o.z0;
  const box = (u: number, z: number, su: number, sv: number, sw: number, off = 0) => {
    const p: P2 = add(add(f.origin, mul(f.u, u)), mul(f.n, o0 - off));
    return boxMesh({ x: p.x, y: p.y, z }, U, N, Z, su, sv, sw);
  };
  const mat: PartMaterial = { kind: 'color', code: color };
  const parts: Part[] = [];
  for (const [side, u] of [['left', o.u0 - W - 20], ['right', o.u1 + 20]] as const) {
    parts.push({ name: `shutter-${side}`, mesh: box(u, o.z0, W, T, H), material: mat });
    if (type === 'board-ledged') {
      // ledges on the face of a ledged board shutter
      for (const zz of [o.z0 + H * 0.15, o.z0 + H * 0.78]) parts.push({ name: `shutter-${side}-ledge`, mesh: box(u + 20, zz, W - 40, 20, 90, 20), material: mat });
    }
  }
  return parts;
}
