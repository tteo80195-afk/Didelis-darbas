/**
 * Roof generator (plan 7.4, 8.6, H.2): RoofSpec presets -> per-edge slope profiles ->
 * weighted straight skeleton on the eave outline -> planar faces, classified lines,
 * areas and a height field used by walls (gable tops follow the roof underside).
 */
import type { RoofSpec } from '@hc/schema';
import {
  EPS, cross, dist, dot, norm, offsetPolygonPerEdge, rad, signedArea, sub, type P2, type P3,
} from '../math.ts';
import { weightedStraightSkeleton, type Fragment, type SkeletonEdgeSpec } from './skeleton.ts';

export interface RoofEdgeProfile { profile: { fromHeight: number; slopeDeg: number }[]; overhang: number }

export interface RoofFace {
  edge: number;
  step: number;
  slopeDeg: number;
  /** Planar outline (absolute z), counter-clockwise seen from outside of the roof. */
  outline: P3[];
  /** The skeleton trapezoids that make up the face (absolute z). */
  fragments: P3[][];
  /** True sloped area, m². */
  areaM2: number;
  /** Plan-projected area, m². */
  planAreaM2: number;
  vertical: boolean;
}

export type RoofLineKind = 'eave' | 'ridge' | 'hip' | 'valley' | 'verge' | 'break' | 'gable-base';
export interface RoofLine { kind: RoofLineKind; a: P3; b: P3; lengthMm: number; faces: number[] }

export interface RoofResult {
  shape: RoofSpec['shape'];
  footprint: P2[];
  eaveOutline: P2[];
  edges: RoofEdgeProfile[];
  faces: RoofFace[];
  lines: RoofLine[];
  /** z of the eave line (lowest roof edge) */
  eaveZ: number;
  /** z where the roof plane passes over the footprint line of the main eave (wall plate) */
  wallPlateZ: number;
  ridgeZ: number;
  heightAt: (x: number, y: number) => number | null;
  /** Total sloped area of non-vertical faces, m² (for a roof running into a higher one: the visible part) */
  areaM2: number;
  /** Area hidden under a higher roof of the same building, m² (composite roofs only). */
  buriedAreaM2?: number;
}

/** Translate a RoofSpec preset into per-edge profiles for a CCW footprint. */
export function roofEdgeProfiles(footprintIn: readonly P2[], spec: RoofSpec): RoofEdgeProfile[] {
  const fp = footprintIn;
  const n = fp.length;
  if (spec.edges) {
    return spec.edges.map((e) => ({ profile: e.profile.map((s) => ({ ...s })), overhang: e.overhang ?? 0 }));
  }
  const pitch = spec.pitchDeg;
  const dirs = fp.map((p, i) => norm(sub(fp[(i + 1) % n]!, p)));
  const lens = fp.map((p, i) => dist(p, fp[(i + 1) % n]!));
  const r = Math.min(spec.ridgeEdge ?? 0, n - 1);
  const parallelToRidge = (i: number) => Math.abs(cross(dirs[i]!, dirs[r]!)) < 0.05;
  const convex = (i: number) => cross(dirs[(i - 1 + n) % n]!, dirs[i]!) > 1e-9;
  /** Gable ends: for rectangles the edges across the ridge edge; otherwise short wing ends. */
  const isGableEnd = (i: number): boolean => {
    if (n === 4) return !parallelToRidge(i);
    const prev = (i - 1 + n) % n, next = (i + 1) % n;
    const wingEnd = convex(i) && convex(next) && dot(dirs[prev]!, dirs[next]!) < -0.95; // neighbours run back
    const shortest = Math.min(lens[prev]!, lens[next]!), longest = Math.max(lens[prev]!, lens[next]!);
    return wingEnd && (lens[i]! <= shortest + EPS || lens[i]! <= 0.6 * longest);
  };
  const eave = spec.eaveOverhang ?? 400;
  const verge = spec.vergeOverhang ?? 300;
  const sloped = (slope: number) => ({ profile: [{ fromHeight: 0, slopeDeg: slope }], overhang: eave });
  const gable = () => ({ profile: [{ fromHeight: 0, slopeDeg: 90 }], overhang: verge });

  switch (spec.shape) {
    case 'flat':
      return fp.map(() => ({ profile: [{ fromHeight: 0, slopeDeg: 0 }], overhang: eave }));
    case 'hip':
    case 'pyramid':
      return fp.map(() => sloped(pitch));
    case 'gable':
      return fp.map((_, i) => (isGableEnd(i) ? gable() : sloped(pitch)));
    case 'half-hip': {
      const width = Math.min(...lens.filter((_, i) => isGableEnd(i)));
      const ridgeH = (width / 2 + eave) * Math.tan(rad(pitch));
      const hh = spec.halfHipHeight ?? ridgeH * 0.62;
      return fp.map((_, i) => (isGableEnd(i)
        ? { profile: [{ fromHeight: 0, slopeDeg: 90 }, { fromHeight: hh, slopeDeg: Math.min(pitch + 10, 75) }], overhang: verge }
        : sloped(pitch)));
    }
    case 'mansard': {
      const upper = spec.mansard?.upperSlopeDeg ?? 30;
      const brk = spec.mansard?.breakHeight ?? 2400;
      return fp.map((_, i) => (isGableEnd(i) ? gable() : { profile: [{ fromHeight: 0, slopeDeg: pitch }, { fromHeight: brk, slopeDeg: upper }], overhang: eave }));
    }
    case 'gable-kick-eave': {
      const kick = spec.mansard?.breakHeight ?? Math.max(300, eave * Math.tan(rad(pitch)));
      const lower = spec.mansard?.upperSlopeDeg ?? Math.max(pitch - 15, 10);
      return fp.map((_, i) => (isGableEnd(i) ? gable() : { profile: [{ fromHeight: 0, slopeDeg: lower }, { fromHeight: kick, slopeDeg: pitch }], overhang: eave }));
    }
    case 'mono-pitch':
      return fp.map((_, i) => (i === r ? sloped(pitch) : gable()));
    case 'saltbox': {
      const opposite = fp.findIndex((_, i) => i !== r && parallelToRidge(i));
      return fp.map((_, i) => (i === r ? sloped(pitch) : i === opposite ? sloped(Math.min(pitch + 15, 75)) : gable()));
    }
    case 'butterfly':
      // Inward-falling roofs cannot come from a rising skeleton; approximate as low mono-pitch.
      return fp.map((_, i) => (i === r ? sloped(Math.max(pitch, 3)) : gable()));
    case 'custom':
      throw new Error('custom roof needs explicit edges');
  }
}

/**
 * Generate the roof for a volume footprint.
 * @param wallPlateZ absolute z of the roof underside above the footprint line (top of the wall plate)
 */
export function generateRoof(
  footprintIn: readonly P2[],
  spec: RoofSpec,
  wallPlateZ: number,
  /** Replace the profile of individual edges (given in the CCW, simplified footprint), e.g. where a volume abuts a higher one. */
  edgeOverride?: (a: P2, b: P2) => RoofEdgeProfile | undefined,
): RoofResult {
  // Edge indices in the spec (ridgeEdge, custom edges) refer to the footprint AS ENTERED; the skeleton works on
  // the counter-clockwise, simplified polygon, so map them through the reversal and the removed vertices.
  const { footprint, origEdges } = normalizeFootprint(footprintIn);
  if (spec.edges && spec.edges.length !== footprintIn.length) throw new Error(`custom roof needs ${footprintIn.length} edge specs, got ${spec.edges.length}`);
  const mapped: RoofSpec = {
    ...spec,
    ridgeEdge: Math.max(0, origEdges.findIndex((l) => l.includes(spec.ridgeEdge ?? 0))),
    edges: spec.edges ? origEdges.map((l) => spec.edges![l[0]!]!) : undefined,
  };
  let edges = roofEdgeProfiles(footprint, mapped);
  if (edgeOverride) edges = edges.map((e, i) => edgeOverride(footprint[i]!, footprint[(i + 1) % footprint.length]!) ?? e);
  const eaveOutline = offsetPolygonPerEdge(footprint, edges.map((e) => e.overhang));
  // The roof plane over the footprint line of a sloped eave sits at the wall plate height:
  // the eave line is lower by overhang * tan(slope) of the main (steepest-first) eave.
  const mainEave = edges.find((e) => e.profile[0]!.slopeDeg > 0 && e.profile[0]!.slopeDeg < 90);
  const drop = mainEave ? mainEave.overhang * Math.tan(rad(mainEave.profile[0]!.slopeDeg)) : 0;
  const eaveZ = wallPlateZ - drop;

  const allFlat = edges.every((e) => e.profile.every((s) => s.slopeDeg <= 0.01));
  let fragments: Fragment[];
  if (allFlat) {
    fragments = [{ edge: 0, step: 0, pts: eaveOutline.map((p) => ({ ...p, z: 0 })) }];
  } else {
    const specs: SkeletonEdgeSpec[] = edges.map((e) => ({ profile: e.profile }));
    fragments = weightedStraightSkeleton(eaveOutline, specs).fragments;
  }
  const lifted = fragments.map((f) => ({ ...f, pts: f.pts.map((p) => ({ ...p, z: p.z + eaveZ })) }));
  const faces = buildFaces(lifted, edges);
  const lines = classifyLines(faces, eaveZ);
  const ridgeZ = Math.max(eaveZ, ...faces.flatMap((f) => f.outline.map((p) => p.z)));
  const sloped = faces.filter((f) => !f.vertical);
  const heightAt = makeHeightField(sloped);
  return {
    shape: spec.shape, footprint, eaveOutline, edges, faces, lines, eaveZ, wallPlateZ, ridgeZ, heightAt,
    areaM2: sloped.reduce((s, f) => s + f.areaM2, 0),
  };
}

/**
 * Counter-clockwise, simplified footprint plus, for each of its edges, the input edges it is made of
 * (input edge i runs from point i to point i+1).
 */
export function normalizeFootprint(fpIn: readonly P2[]): { footprint: P2[]; origEdges: number[][] } {
  const n = fpIn.length;
  const ccw = signedArea(fpIn) > 0;
  let items = ccw
    ? fpIn.map((p, i) => ({ p, edges: [i] }))
    : fpIn.map((_, j) => ({ p: fpIn[n - 1 - j]!, edges: [(n - 2 - j + n) % n] })); // reversed: edge j is input edge n-2-j
  let changed = true;
  while (changed && items.length > 3) {
    changed = false;
    for (let i = 0; i < items.length; i++) {
      const prev = (i - 1 + items.length) % items.length;
      const a = items[prev]!.p, b = items[i]!.p, c = items[(i + 1) % items.length]!.p;
      if (dist(a, b) < EPS || Math.abs(cross(sub(b, a), sub(c, b))) / Math.max(dist(a, c), EPS) < EPS) {
        items[prev] = { p: a, edges: [...items[prev]!.edges, ...items[i]!.edges] };
        items = items.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return { footprint: items.map((x) => x.p), origEdges: items.map((x) => x.edges) };
}

function polyArea3(pts: readonly P3[]): number {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    x += (a.y - b.y) * (a.z + b.z);
    y += (a.z - b.z) * (a.x + b.x);
    z += (a.x - b.x) * (a.y + b.y);
  }
  return Math.hypot(x, y, z) / 2;
}

function buildFaces(fragments: Fragment[], edges: RoofEdgeProfile[]): RoofFace[] {
  const groups = new Map<string, Fragment[]>();
  for (const f of fragments) {
    const key = `${f.edge}:${f.step}`;
    const g = groups.get(key) ?? [];
    g.push(f);
    groups.set(key, g);
  }
  const faces: RoofFace[] = [];
  for (const [key, frags] of [...groups].sort((a, b) => cmpKey(a[0], b[0]))) {
    const [edge, step] = key.split(':').map(Number) as [number, number];
    const slopeDeg = edges[edge]!.profile[step]!.slopeDeg;
    const vertical = slopeDeg >= 90 - 1e-9;
    const outline = mergeOutline(frags.map((f) => f.pts));
    const areaM2 = frags.reduce((s, f) => s + polyArea3(f.pts), 0) / 1e6;
    const planAreaM2 = vertical ? 0 : frags.reduce((s, f) => s + Math.abs(signedArea(f.pts)), 0) / 1e6;
    faces.push({ edge, step, slopeDeg, outline, fragments: frags.map((f) => f.pts), areaM2, planAreaM2, vertical });
  }
  return faces;
}

function cmpKey(a: string, b: string): number {
  const [ea, sa] = a.split(':').map(Number) as [number, number];
  const [eb, sb] = b.split(':').map(Number) as [number, number];
  return ea - eb || sa - sb;
}

const same3 = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3;

/** Union of coplanar fragments -> boundary loop (cancel shared edges after T-junction splits). */
function mergeOutline(polys: P3[][]): P3[] {
  const verts: P3[] = polys.flat();
  type Seg = [P3, P3];
  let segs: Seg[] = [];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) segs.push([poly[i]!, poly[(i + 1) % poly.length]!]);
  }
  // split segments at vertices lying on them
  const split: Seg[] = [];
  for (const [a, b] of segs) {
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const L2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    if (L2 < 1e-12) continue;
    const ts: number[] = [];
    for (const v of verts) {
      const t = ((v.x - a.x) * ab.x + (v.y - a.y) * ab.y + (v.z - a.z) * ab.z) / L2;
      if (t <= 1e-9 || t >= 1 - 1e-9) continue;
      const q = { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t };
      if (same3(q, v)) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    let prev = a;
    for (const t of ts) {
      const q = { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t };
      if (!same3(prev, q)) split.push([prev, q]);
      prev = q;
    }
    if (!same3(prev, b)) split.push([prev, b]);
  }
  // cancel opposite pairs
  const used = new Array(split.length).fill(false);
  for (let i = 0; i < split.length; i++) {
    if (used[i]) continue;
    for (let j = i + 1; j < split.length; j++) {
      if (used[j]) continue;
      if (same3(split[i]![0], split[j]![1]) && same3(split[i]![1], split[j]![0])) { used[i] = used[j] = true; break; }
    }
  }
  segs = split.filter((_, i) => !used[i]);
  if (!segs.length) return polys[0] ?? [];
  // chain into loops, keep the longest
  const loops: P3[][] = [];
  const remaining = [...segs];
  while (remaining.length) {
    const loop: P3[] = [remaining[0]![0]];
    let cur = remaining.shift()!;
    for (let guard = 0; guard < 10000; guard++) {
      loop.push(cur[1]);
      if (same3(cur[1], loop[0]!)) { loop.pop(); break; }
      const idx = remaining.findIndex((s) => same3(s[0], cur[1]));
      if (idx < 0) break;
      cur = remaining.splice(idx, 1)[0]!;
    }
    loops.push(loop);
  }
  loops.sort((a, b) => b.length - a.length || polyArea3(b) - polyArea3(a));
  return removeCollinear3(loops[0]!);
}

function removeCollinear3(pts: P3[]): P3[] {
  const out = [...pts];
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length]!;
      const b = out[i]!;
      const c = out[(i + 1) % out.length]!;
      const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const bc = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
      const cx = ab.y * bc.z - ab.z * bc.y, cy = ab.z * bc.x - ab.x * bc.z, cz = ab.x * bc.y - ab.y * bc.x;
      const l = Math.hypot(bc.x, bc.y, bc.z) * Math.hypot(ab.x, ab.y, ab.z);
      if (l < 1e-9 || Math.hypot(cx, cy, cz) / l < 1e-7) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}

function planeOf(f: RoofFace): { n: { x: number; y: number; z: number }; d: number } {
  const pts = f.fragments[0]!;
  // Newell normal
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    x += (a.y - b.y) * (a.z + b.z);
    y += (a.z - b.z) * (a.x + b.x);
    z += (a.x - b.x) * (a.y + b.y);
  }
  const l = Math.hypot(x, y, z) || 1;
  const n = { x: x / l, y: y / l, z: z / l };
  return { n, d: n.x * pts[0]!.x + n.y * pts[0]!.y + n.z * pts[0]!.z };
}

function zOnPlane(f: RoofFace, x: number, y: number): number {
  const { n, d } = planeOf(f);
  return Math.abs(n.z) < 1e-9 ? NaN : (d - n.x * x - n.y * y) / n.z;
}

function classifyLines(faces: RoofFace[], eaveZ: number): RoofLine[] {
  const lines: RoofLine[] = [];
  type S = { a: P3; b: P3; face: number };
  const segs: S[] = [];
  faces.forEach((f, fi) => f.outline.forEach((a, i) => segs.push({ a, b: f.outline[(i + 1) % f.outline.length]!, face: fi })));
  const onSeg = (p: P3, s: S) => {
    const ab = { x: s.b.x - s.a.x, y: s.b.y - s.a.y, z: s.b.z - s.a.z };
    const L2 = ab.x ** 2 + ab.y ** 2 + ab.z ** 2;
    const t = ((p.x - s.a.x) * ab.x + (p.y - s.a.y) * ab.y + (p.z - s.a.z) * ab.z) / L2;
    if (t < -1e-6 || t > 1 + 1e-6) return false;
    return Math.hypot(s.a.x + ab.x * t - p.x, s.a.y + ab.y * t - p.y, s.a.z + ab.z * t - p.z) < 1e-2;
  };
  const done = new Set<number>();
  segs.forEach((s, si) => {
    if (done.has(si)) return;
    const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z);
    if (L < 1) return;
    const fa = faces[s.face]!;
    const partnerIdx = segs.findIndex((o, oi) => oi !== si && o.face !== s.face && !done.has(oi)
      && ((onSeg(o.a, s) && onSeg(o.b, s)) || (onSeg(s.a, o) && onSeg(s.b, o))));
    if (partnerIdx < 0) {
      const flat = Math.abs(s.a.z - eaveZ) < 1 && Math.abs(s.b.z - eaveZ) < 1;
      if (flat) lines.push({ kind: fa.vertical ? 'gable-base' : 'eave', a: s.a, b: s.b, lengthMm: L, faces: [s.face] });
      else if (!fa.vertical) lines.push({ kind: 'verge', a: s.a, b: s.b, lengthMm: L, faces: [s.face] });
      done.add(si);
      return;
    }
    done.add(si);
    done.add(partnerIdx);
    const o = segs[partnerIdx]!;
    const fb = faces[o.face]!;
    let kind: RoofLineKind;
    if (fa.vertical && fb.vertical) return; // wall corner, not a roof line
    if (fa.vertical || fb.vertical) kind = 'verge';
    else if (fa.edge === fb.edge) kind = 'break';
    else if (Math.abs(s.a.z - s.b.z) < 1) kind = 'ridge';
    else {
      // convex (hip) when face B's surface lies below the extension of plane A beyond the line
      const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      const cb = centroid2(fb.outline);
      const toB = norm(sub(cb, mid));
      const q = { x: mid.x + toB.x * 50, y: mid.y + toB.y * 50 };
      kind = zOnPlane(fa, q.x, q.y) > zOnPlane(fb, q.x, q.y) + 1e-6 ? 'hip' : 'valley';
    }
    lines.push({ kind, a: s.a, b: s.b, lengthMm: L, faces: [s.face, o.face] });
  });
  return lines;
}

function centroid2(pts: readonly P2[]): P2 {
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
}

function makeHeightField(faces: RoofFace[]): (x: number, y: number) => number | null {
  const tris: { a: P3; b: P3; c: P3 }[] = [];
  for (const f of faces) for (const fr of f.fragments) for (let i = 1; i + 1 < fr.length; i++) tris.push({ a: fr[0]!, b: fr[i]!, c: fr[i + 1]! });
  return (x, y) => {
    let best: number | null = null;
    for (const t of tris) {
      const d = (t.b.y - t.c.y) * (t.a.x - t.c.x) + (t.c.x - t.b.x) * (t.a.y - t.c.y);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((t.b.y - t.c.y) * (x - t.c.x) + (t.c.x - t.b.x) * (y - t.c.y)) / d;
      const l2 = ((t.c.y - t.a.y) * (x - t.c.x) + (t.a.x - t.c.x) * (y - t.c.y)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const z = l1 * t.a.z + l2 * t.b.z + l3 * t.c.z;
      if (best === null || z > best) best = z;
    }
    return best;
  };
}

/** Plan-space breakpoints where a segment crosses roof fragment boundaries (for wall tops). */
export function roofBreakpoints(roof: RoofResult, a: P2, b: P2): number[] {
  const d = sub(b, a);
  const L = Math.hypot(d.x, d.y);
  const ts = new Set<number>([0, 1]);
  for (const f of roof.faces) {
    if (f.vertical) continue;
    for (const fr of f.fragments) {
      for (let i = 0; i < fr.length; i++) {
        const p = fr[i]!;
        const q = fr[(i + 1) % fr.length]!;
        const e = { x: q.x - p.x, y: q.y - p.y };
        const den = cross(d, e);
        if (Math.abs(den) < 1e-9) continue;
        const w = { x: p.x - a.x, y: p.y - a.y };
        const t = cross(w, e) / den;
        const s = cross(w, d) / den;
        if (t > 1e-6 && t < 1 - 1e-6 && s >= -1e-6 && s <= 1 + 1e-6) ts.add(Math.round(t * L * 1000) / (L * 1000));
      }
    }
  }
  return [...ts].sort((x, y) => x - y).filter((t, i, arr) => i === 0 || (t - arr[i - 1]!) * L > 0.5);
}

export { dot };
