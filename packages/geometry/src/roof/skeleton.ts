/**
 * Weighted straight skeleton for roofs (plan 7.4, H.2).
 *
 * Every polygon edge carries a slope profile: a list of (fromHeight, slopeDeg) steps.
 * slopeDeg = 90 means the edge does not move (gable / vertical wall), a step change in the
 * profile models half-hips (90° then pitched) and mansards (steep then shallow).
 *
 * The wavefront is simulated in height: at height h every edge line has moved inward by
 * ∫ cot(slope) dh. Between events all vertices move linearly. At each event (edge collapse,
 * split by a reflex vertex, or a profile step) the wavefront polygon is rebuilt from its
 * vertex positions with a tolerance-based topology clean-up (merge coincident vertices,
 * split at touching vertices, drop spikes and collapsed loops). Rebuilding from positions,
 * instead of patching an event queue, makes simultaneous events (very common in
 * symmetric house plans) robust.
 *
 * The output is the area swept by every wavefront edge: one planar trapezoid per edge per
 * step, tagged with the originating footprint edge and profile step. Their union is the roof
 * face; vertical trapezoids are gable ends.
 */
import {
  EPS, add, cross, dist, dot, leftNormal, mul, norm, pointSegment, rad, signedArea, sub, type P2, type P3,
} from '../math.ts';

export interface SlopeStep { fromHeight: number; slopeDeg: number }
export interface SkeletonEdgeSpec { profile: SlopeStep[] }

export interface Fragment {
  /** Index of the footprint edge this piece belongs to. */
  edge: number;
  /** Index into the edge's slope profile. */
  step: number;
  /** Planar polygon, counter-clockwise seen from above (from inside for vertical pieces). */
  pts: P3[];
}

export interface SkeletonResult {
  fragments: Fragment[];
  maxHeight: number;
  /** Number of wavefront steps taken (diagnostics). */
  steps: number;
}

interface Lav { pts: P2[]; edges: number[]; h: number }

const MAX_STEPS = 20000;
const AREA_EPS = 1e-2; // mm²

interface EdgeInfo { dir: P2; n: P2; profile: SlopeStep[] }

function stepIndexAt(profile: SlopeStep[], h: number): number {
  let idx = 0;
  for (let i = 0; i < profile.length; i++) if (profile[i]!.fromHeight <= h + 1e-7) idx = i;
  return idx;
}

function speedOf(e: EdgeInfo, h: number): number {
  const s = e.profile[stepIndexAt(e.profile, h)]!.slopeDeg;
  if (s >= 90 - 1e-9) return 0;
  return 1 / Math.tan(rad(Math.max(s, 0.05)));
}

function velocity(a: EdgeInfo, b: EdgeInfo, sa: number, sb: number): P2 {
  const det = a.n.x * b.n.y - a.n.y * b.n.x;
  if (Math.abs(det) < 1e-10) {
    // parallel neighbours: same direction -> move with the edge; antiparallel -> degenerate (collapsed)
    if (dot(a.n, b.n) > 0) return mul(a.n, Math.max(sa, sb));
    return { x: 0, y: 0 };
  }
  return { x: (sa * b.n.y - sb * a.n.y) / det, y: (a.n.x * sb - b.n.x * sa) / det };
}

export function weightedStraightSkeleton(outline: readonly P2[], specs: readonly SkeletonEdgeSpec[], maxHeightLimit = 1e6): SkeletonResult {
  if (outline.length < 3) throw new Error('skeleton: polygon needs 3+ points');
  if (specs.length !== outline.length) throw new Error('skeleton: one edge spec per edge required');
  if (signedArea(outline) <= 0) throw new Error('skeleton: polygon must be counter-clockwise');
  const info: EdgeInfo[] = outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    const dir = norm(sub(q, p));
    const profile = [...specs[i]!.profile].sort((x, y) => x.fromHeight - y.fromHeight);
    return { dir, n: leftNormal(dir), profile };
  });
  const breaks = [...new Set(info.flatMap((e) => e.profile.map((s) => s.fromHeight)).filter((h) => h > 0))].sort((a, b) => a - b);

  const fragments: Fragment[] = [];
  let maxHeight = 0;
  let steps = 0;
  const work: Lav[] = clean({ pts: outline.map((p) => ({ ...p })), edges: outline.map((_, i) => i), h: 0 }, info);

  while (work.length) {
    if (++steps > MAX_STEPS) throw new Error('skeleton: did not converge');
    const lav = work.pop()!;
    const n = lav.pts.length;
    const speeds = lav.edges.map((e) => speedOf(info[e]!, lav.h));
    const vel = lav.pts.map((_, k) => {
      const ea = lav.edges[(k - 1 + n) % n]!;
      const eb = lav.edges[k]!;
      return velocity(info[ea]!, info[eb]!, speeds[(k - 1 + n) % n]!, speeds[k]!);
    });

    let dt = Infinity;
    // 1. edge collapse
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const u = info[lav.edges[k]!]!.dir;
      const L0 = dot(sub(lav.pts[k2]!, lav.pts[k]!), u);
      const dL = dot(sub(vel[k2]!, vel[k]!), u);
      if (dL < -1e-12) {
        const t = -L0 / dL;
        if (t > -1e-9 && t < dt) dt = Math.max(t, 0);
      }
    }
    // 2. split: reflex vertex reaches a non-adjacent edge
    for (let k = 0; k < n; k++) {
      const ea = info[lav.edges[(k - 1 + n) % n]!]!;
      const eb = info[lav.edges[k]!]!;
      if (cross(ea.dir, eb.dir) >= -1e-12) continue; // convex
      const p = lav.pts[k]!;
      const v = vel[k]!;
      for (let j = 0; j < n; j++) {
        if (j === k || j === (k - 1 + n) % n) continue;
        const ej = info[lav.edges[j]!]!;
        const a0 = lav.pts[j]!;
        const d0 = dot(ej.n, sub(p, a0));
        const closing = speeds[j]! - dot(ej.n, v);
        if (closing <= 1e-12 || d0 < -EPS) continue;
        const t = Math.max(d0, 0) / closing;
        if (t >= dt) continue;
        const q = add(p, mul(v, t));
        const a = add(a0, mul(vel[j]!, t));
        const b = add(lav.pts[(j + 1) % n]!, mul(vel[(j + 1) % n]!, t));
        const segLen = dot(sub(b, a), ej.dir);
        if (segLen <= EPS) continue;
        const along = dot(sub(q, a), ej.dir);
        if (along < -EPS || along > segLen + EPS) continue;
        dt = t;
      }
    }
    // 3. profile breakpoints
    for (const bh of breaks) if (bh > lav.h + 1e-7 && bh - lav.h < dt) dt = bh - lav.h;

    if (!Number.isFinite(dt)) {
      // Nothing moves any more (all remaining edges vertical): close the loop as a flat cap.
      if (lav.h < maxHeightLimit) {
        fragments.push(...capFragments(lav));
      }
      continue;
    }
    const h2 = lav.h + dt;
    const next = lav.pts.map((p, k) => add(p, mul(vel[k]!, dt)));
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const e = lav.edges[k]!;
      const pts = dedupe([
        { ...lav.pts[k]!, z: lav.h }, { ...lav.pts[k2]!, z: lav.h },
        { ...next[k2]!, z: h2 }, { ...next[k]!, z: h2 },
      ]);
      if (pts.length >= 3) fragments.push({ edge: e, step: stepIndexAt(info[e]!.profile, lav.h), pts });
    }
    maxHeight = Math.max(maxHeight, h2);
    work.push(...clean({ pts: next, edges: [...lav.edges], h: h2 }, info));
  }
  return { fragments, maxHeight, steps };
}

function capFragments(lav: Lav): Fragment[] {
  // A loop whose remaining edges are all vertical never closes; this only happens for
  // degenerate input (e.g. every edge a gable). Represent it as a flat lid on the first edge.
  return [{ edge: lav.edges[0]!, step: 0, pts: lav.pts.map((p) => ({ ...p, z: lav.h })) }];
}

function dedupe(pts: P3[]): P3[] {
  const out: P3[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > EPS) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0]!.x - out[out.length - 1]!.x, out[0]!.y - out[out.length - 1]!.y, out[0]!.z - out[out.length - 1]!.z) <= EPS) out.pop();
  return out;
}

/** Topology clean-up of a wavefront loop; returns zero or more valid loops. */
function clean(lav: Lav, info: EdgeInfo[]): Lav[] {
  const pts = [...lav.pts];
  const edges = [...lav.edges];
  for (let guard = 0; guard < 10000; guard++) {
    const n = pts.length;
    if (n < 3) return [];
    let changed = false;
    // a) zero-length edges
    for (let k = 0; k < n && !changed; k++) {
      const k2 = (k + 1) % n;
      if (dist(pts[k]!, pts[k2]!) < EPS) {
        pts[k] = { x: (pts[k]!.x + pts[k2]!.x) / 2, y: (pts[k]!.y + pts[k2]!.y) / 2 };
        removeVertex(pts, edges, k2, 'next');
        changed = true;
      }
    }
    if (changed) continue;
    // b) redundant vertex between two pieces of the same footprint edge
    for (let k = 0; k < n && !changed; k++) {
      const prev = (k - 1 + n) % n;
      if (edges[prev] === edges[k]) {
        removeVertex(pts, edges, k, 'prev');
        changed = true;
      }
    }
    if (changed) continue;
    // c) spikes: antiparallel neighbours
    for (let k = 0; k < n && !changed; k++) {
      const prev = (k - 1 + n) % n;
      const da = info[edges[prev]!]!.dir;
      const db = info[edges[k]!]!.dir;
      if (Math.abs(cross(da, db)) < 1e-9 && dot(da, db) < 0) {
        const a = pts[prev]!;
        const b = pts[(k + 1) % n]!;
        const tip = pts[k]!;
        // b lies on a->tip: keep edge prev (a->b); otherwise a lies on tip->b: keep edge k
        removeVertex(pts, edges, k, dist(a, tip) >= dist(b, tip) ? 'prev' : 'next');
        changed = true;
      }
    }
    if (changed) continue;
    // d) vertex touching a non-adjacent vertex or edge -> split the loop
    for (let k = 0; k < n && !changed; k++) {
      const p = pts[k]!;
      for (let m = 0; m < n && !changed; m++) {
        if (m === k || m === (k + 1) % n || m === (k - 1 + n) % n) continue;
        if (dist(p, pts[m]!) < EPS) {
          const [a, b] = splitAt(pts, edges, k, m, lav.h);
          return [...clean(a, info), ...clean(b, info)];
        }
      }
      for (let j = 0; j < n && !changed; j++) {
        if (j === k || j === (k - 1 + n) % n) continue;
        const j2 = (j + 1) % n;
        if (j2 === k) continue;
        const { d, t } = pointSegment(p, pts[j]!, pts[j2]!);
        if (d < EPS && t > 0 && t < 1) {
          // insert a vertex on edge j at p, then split there
          pts.splice(j + 1, 0, { ...p });
          edges.splice(j + 1, 0, edges[j]!);
          const kk = k > j ? k + 1 : k;
          const [a, b] = splitAt(pts, edges, kk, j + 1, lav.h);
          return [...clean(a, info), ...clean(b, info)];
        }
      }
    }
    break;
  }
  if (pts.length < 3) return [];
  const area = signedArea(pts);
  if (area < AREA_EPS) return [];
  return [{ pts, edges, h: lav.h }];
}

/**
 * Remove vertex r in place. Its predecessor's outgoing edge becomes either its own ('prev')
 * or r's outgoing edge ('next'). Arrays stay aligned: edges[i] always starts at pts[i].
 */
function removeVertex(pts: P2[], edges: number[], r: number, keep: 'prev' | 'next'): void {
  const n = pts.length;
  const prev = (r - 1 + n) % n;
  const np: P2[] = [];
  const ne: number[] = [];
  for (let s = 1; s < n; s++) {
    const i = (r + s) % n;
    np.push(pts[i]!);
    ne.push(i === prev && keep === 'next' ? edges[r]! : edges[i]!);
  }
  pts.length = 0; edges.length = 0;
  pts.push(...np); edges.push(...ne);
}

function splitAt(pts: P2[], edges: number[], k: number, m: number, h: number): [Lav, Lav] {
  const n = pts.length;
  const a: Lav = { pts: [], edges: [], h };
  const b: Lav = { pts: [], edges: [], h };
  for (let i = k; i !== m; i = (i + 1) % n) { a.pts.push({ ...pts[i]! }); a.edges.push(edges[i]!); }
  for (let i = m; i !== k; i = (i + 1) % n) { b.pts.push({ ...pts[i]! }); b.edges.push(edges[i]!); }
  return [a, b];
}
