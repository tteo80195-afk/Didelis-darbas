/**
 * Roofs of buildings made of several volumes (plan 7.4 "sudėtiniai planai").
 *
 * Volumes are roofed independently, highest ridge first. Where a lower volume shares a wall line with a
 * higher one, that edge of the lower roof becomes a vertical end. If the lower ridge rises above the higher
 * roof at the shared line (a cross gable), the lower roof is extended into the higher one until it is buried
 * under it, so the visible intersection forms the valleys; otherwise (a lean-to or a low annex) it stops at
 * the wall.
 */
import type { RoofSpec } from '@hc/schema';
import earcut from 'earcut';
import { ensureCCW, simplifyPolygon, signedArea, sub, norm, cross, dot, dist, type P2, type P3 } from '../math.ts';
import { generateRoof, type RoofEdgeProfile, type RoofLine, type RoofResult } from './roof.ts';

export interface VolumeRoofInput { id: string; footprint: readonly P2[]; spec: RoofSpec; wallPlateZ: number }
export type VolumeRoofOutput = { id: string; roof: RoofResult; abutting: string[] } | { id: string; error: string };

const MIN_SHARED = 100; // mm of common wall line before two volumes count as joined

/** Does segment a-b run along segment c-d (collinear, overlapping by more than MIN_SHARED)? */
export function sharesLine(a: P2, b: P2, c: P2, d: P2): boolean {
  const u = norm(sub(b, a));
  const off = (p: P2) => Math.abs(cross(u, sub(p, a)));
  if (off(c) > 1 || off(d) > 1) return false;
  const t = (p: P2) => dot(u, sub(p, a));
  const lo = Math.max(0, Math.min(t(c), t(d)));
  const hi = Math.min(dist(a, b), Math.max(t(c), t(d)));
  return hi - lo > MIN_SHARED;
}

export function generateVolumeRoofs(inputs: readonly VolumeRoofInput[]): VolumeRoofOutput[] {
  const independent = new Map<string, RoofResult | string>();
  for (const v of inputs) {
    try { independent.set(v.id, generateRoof(v.footprint, v.spec, v.wallPlateZ)); } catch (e) { independent.set(v.id, (e as Error).message); }
  }
  if (inputs.length === 1) {
    const r = independent.get(inputs[0]!.id)!;
    return [typeof r === 'string' ? { id: inputs[0]!.id, error: r } : { id: inputs[0]!.id, roof: r, abutting: [] }];
  }
  const ridge = (id: string) => { const r = independent.get(id); return typeof r === 'string' || !r ? -Infinity : r.ridgeZ; };
  const order = [...inputs].sort((x, y) => ridge(y.id) - ridge(x.id) || x.id.localeCompare(y.id));
  const done: { id: string; fp: P2[]; roof: RoofResult }[] = [];
  const out = new Map<string, VolumeRoofOutput>();

  for (const v of order) {
    const first = independent.get(v.id)!;
    if (typeof first === 'string') { out.set(v.id, { id: v.id, error: first }); continue; }
    const fp = simplifyPolygon(ensureCCW(v.footprint));
    const abutting = new Set<string>();
    const override = (a: P2, b: P2): RoofEdgeProfile | undefined => {
      for (const h of done) {
        const n = h.fp.length;
        if (!h.fp.some((c, j) => sharesLine(a, b, c, h.fp[(j + 1) % n]!))) continue;
        abutting.add(h.id);
        // outward normal of a CCW edge points into the neighbouring (higher) volume
        const d = norm(sub(b, a));
        const outN = { x: d.y, y: -d.x };
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const need = first.ridgeZ + (v.spec.thickness ?? 300);
        let extend = 0;
        const h0 = h.roof.heightAt(mid.x + outN.x * 10, mid.y + outN.y * 10);
        if (h0 === null || h0 < need) {
          for (let s = 50; s <= 40000; s += 50) {
            const z = h.roof.heightAt(mid.x + outN.x * s, mid.y + outN.y * s);
            if (z !== null && z >= need) { extend = s + 100; break; }
          }
        }
        return { profile: [{ fromHeight: 0, slopeDeg: 90 }], overhang: extend };
      }
      return undefined;
    };
    let roof: RoofResult;
    try {
      roof = generateRoof(v.footprint, v.spec, v.wallPlateZ, override);
    } catch (e) {
      out.set(v.id, { id: v.id, error: (e as Error).message });
      continue;
    }
    const higher = done.filter((h) => abutting.has(h.id)).map((h) => h.roof);
    if (higher.length) roof = intersectRoofs(roof, higher);
    out.set(v.id, { id: v.id, roof, abutting: [...abutting] });
    done.push({ id: v.id, fp, roof });
  }
  return inputs.map((v) => out.get(v.id)!);
}

// ---------------------------------------------------------------------------------------------
// Where a lower roof runs into a higher one: valleys, buried area and buried line parts.

interface Plane { a: number; b: number; c: number } // z = a x + b y + c

function planeOf(pts: readonly P3[]): Plane | null {
  for (let i = 0; i + 2 < pts.length; i++) {
    const p = pts[0]!, q = pts[i + 1]!, r = pts[i + 2]!;
    const ux = q.x - p.x, uy = q.y - p.y, uz = q.z - p.z;
    const vx = r.x - p.x, vy = r.y - p.y, vz = r.z - p.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.abs(nz) > 1e-9 * Math.hypot(nx, ny, nz) && Math.hypot(nx, ny, nz) > 1e-6) return { a: -nx / nz, b: -ny / nz, c: p.z + (nx * p.x + ny * p.y) / nz };
  }
  return null;
}
const zOn = (pl: Plane, p: P2) => pl.a * p.x + pl.b * p.y + pl.c;

/** Sutherland–Hodgman clip of any polygon by a convex CCW polygon (areas stay exact for concave subjects). */
function clipConvex(subject: readonly P2[], clipPoly: readonly P2[]): P2[] {
  let out: P2[] = [...subject];
  for (let i = 0; i < clipPoly.length && out.length; i++) {
    const a = clipPoly[i]!, b = clipPoly[(i + 1) % clipPoly.length]!;
    out = clipHalf(out, (p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  }
  return out;
}
/** Keep the part of a polygon where f >= 0 (f affine). */
function clipHalf(poly: readonly P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let j = 0; j < poly.length; j++) {
    const p = poly[j]!, q = poly[(j + 1) % poly.length]!;
    const fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); }
  }
  return out;
}

interface Tri { pts: P2[]; plane: Plane; face: number }

function trianglesOf(roof: RoofResult): Tri[] {
  const out: Tri[] = [];
  roof.faces.forEach((f, fi) => {
    if (f.vertical || f.outline.length < 3) return;
    const plane = planeOf(f.outline);
    if (!plane) return;
    const flat = f.outline.flatMap((p) => [p.x, p.y]);
    const idx = earcut(flat, [], 2);
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i]!, idx[i + 1]!, idx[i + 2]!].map((k) => ({ x: f.outline[k]!.x, y: f.outline[k]!.y }));
      out.push({ pts: signedArea(t) < 0 ? t.reverse() : t, plane, face: fi });
    }
  });
  return out;
}

/** Height of the highest of the given roofs at a plan point (null outside all of them). */
function coverZ(tris: readonly Tri[], p: P2): number | null {
  let best: number | null = null;
  for (const t of tris) {
    if (!inTri(p, t.pts)) continue;
    const z = zOn(t.plane, p);
    if (best === null || z > best) best = z;
  }
  return best;
}
function inTri(p: P2, t: readonly P2[]): boolean {
  for (let i = 0; i < 3; i++) {
    const a = t[i]!, b = t[(i + 1) % 3]!;
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < -1e-6) return false;
  }
  return true;
}

/**
 * Valleys where a lower roof meets higher ones, its area that stays visible, and its lines trimmed to
 * the visible part (the buried verge / eave ends disappear).
 */
export function intersectRoofs(lower: RoofResult, higher: readonly RoofResult[]): RoofResult {
  const cover = higher.flatMap(trianglesOf);
  if (!cover.length) return lower;
  const own = trianglesOf(lower);
  // only what lies inside the higher volumes (within their walls) is buried; under an overhang it still exists
  const inside = higher.flatMap((h) => {
    const flat = h.footprint.flatMap((p) => [p.x, p.y]);
    const idx = earcut(flat, [], 2);
    const out: P2[][] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i]!, idx[i + 1]!, idx[i + 2]!].map((k) => h.footprint[k]!);
      out.push(signedArea(t) < 0 ? [...t].reverse() : t);
    }
    return out;
  });
  const isInside = (p: P2) => inside.some((t) => inTri(p, t));
  let buried = 0;
  const segs = new Map<string, { a: P3; b: P3; face: number; dir: P2; base: P2; t0: number; t1: number }[]>();
  for (const s of own) {
    for (const c of cover) {
      const q = clipConvex(s.pts, c.pts);
      if (q.length < 3) continue;
      const d = (p: P2) => zOn(c.plane, p) - zOn(s.plane, p); // > 0: the higher roof is above -> buried
      for (const ft of inside) {
        const under = clipHalf(clipConvex(q, ft), d);
        if (under.length >= 3) buried += Math.abs(signedArea(under)) * Math.hypot(s.plane.a, s.plane.b, 1);
      }
      // valley: where both planes meet inside the overlap
      const cross0: P2[] = [];
      for (let j = 0; j < q.length; j++) {
        const p = q[j]!, r = q[(j + 1) % q.length]!;
        const fp = d(p), fr = d(r);
        if (fp === 0) cross0.push(p);
        else if (fp * fr < 0) { const t = fp / (fp - fr); cross0.push({ x: p.x + (r.x - p.x) * t, y: p.y + (r.y - p.y) * t }); }
      }
      if (cross0.length < 2) continue;
      const dirRaw = { x: s.plane.b - c.plane.b, y: -(s.plane.a - c.plane.a) };
      const L = Math.hypot(dirRaw.x, dirRaw.y);
      if (L < 1e-12) continue;
      const dir = { x: dirRaw.x / L, y: dirRaw.y / L };
      const base = cross0[0]!;
      const ts = cross0.map((p) => (p.x - base.x) * dir.x + (p.y - base.y) * dir.y);
      const t0 = Math.min(...ts), t1 = Math.max(...ts);
      if (t1 - t0 < 1) continue;
      const key = `${s.face}|${c.face}|${c.plane.a.toFixed(6)},${c.plane.b.toFixed(6)},${c.plane.c.toFixed(1)}`;
      const list = segs.get(key) ?? [];
      const at = (t: number): P3 => { const p = { x: base.x + dir.x * t, y: base.y + dir.y * t }; return { ...p, z: zOn(s.plane, p) }; };
      list.push({ a: at(t0), b: at(t1), face: s.face, dir, base, t0, t1 });
      segs.set(key, list);
    }
  }
  // merge the pieces of each (face, face) pair into continuous valleys
  const valleys: RoofLine[] = [];
  for (const list of segs.values()) {
    const ref = list[0]!;
    const iv = list.map((x) => {
      const ta = (x.a.x - ref.base.x) * ref.dir.x + (x.a.y - ref.base.y) * ref.dir.y;
      const tb = (x.b.x - ref.base.x) * ref.dir.x + (x.b.y - ref.base.y) * ref.dir.y;
      return [Math.min(ta, tb), Math.max(ta, tb)] as [number, number];
    }).sort((p, q) => p[0] - q[0]);
    const merged: [number, number][] = [];
    for (const v of iv) { const m = merged[merged.length - 1]; if (m && v[0] <= m[1] + 1) m[1] = Math.max(m[1], v[1]); else merged.push([...v]); }
    for (const [t0, t1] of merged) {
      const at = (t: number): P3 => { const p = { x: ref.base.x + ref.dir.x * t, y: ref.base.y + ref.dir.y * t }; return { ...p, z: zOn(own.find((o) => o.face === ref.face)!.plane, p) }; };
      const a = at(t0), b = at(t1);
      valleys.push({ kind: 'valley', a, b, lengthMm: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), faces: [ref.face] });
    }
  }
  // lines of the lower roof: keep only the visible part
  const visible = (p: P3) => { if (!isInside(p)) return true; const z = coverZ(cover, p); return z === null || z <= p.z + 1e-6; };
  const lines: RoofLine[] = [];
  for (const l of lower.lines) {
    const N = 64;
    let best: [number, number] | null = null, run: number | null = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = { x: l.a.x + (l.b.x - l.a.x) * t, y: l.a.y + (l.b.y - l.a.y) * t, z: l.a.z + (l.b.z - l.a.z) * t };
      if (visible(p)) { if (run === null) run = t; if (!best || t - run > best[1] - best[0]) best = [run, t]; } else run = null;
    }
    if (!best || best[1] - best[0] < 1e-9) continue;
    if (best[0] === 0 && best[1] === 1) { lines.push(l); continue; }
    const P = (t: number): P3 => ({ x: l.a.x + (l.b.x - l.a.x) * t, y: l.a.y + (l.b.y - l.a.y) * t, z: l.a.z + (l.b.z - l.a.z) * t });
    const a = P(best[0]), b = P(best[1]);
    lines.push({ ...l, a, b, lengthMm: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) });
  }
  const buriedM2 = buried / 1e6;
  return { ...lower, lines: [...lines, ...valleys], areaM2: Math.max(0, lower.areaM2 - buriedM2), buriedAreaM2: buriedM2 };
}
