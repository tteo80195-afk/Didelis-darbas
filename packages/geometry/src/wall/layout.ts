/**
 * Wall layer layout with joins (plan 7.2, H.1).
 *
 * A wall is an axis (start -> end) plus a layer set listed from exterior to interior.
 * The exterior is on the RIGHT of the axis direction, so walls drawn counter-clockwise
 * around a footprint face outwards. Offsets `o` are measured along the left normal N
 * (o < 0 exterior side, o > 0 interior side).
 *
 * Joins:
 *  - L (two ends meet): every layer is mitred with the same-role layer of the other wall
 *    (structure with structure, insulation with insulation, finish wraps the corner);
 *    layers without a partner follow the whole-wall mitre.
 *  - collinear: square cut.
 *  - T (an end touches another wall's axis): the attached wall's structure runs to the host's
 *    structure face, its other layers stop at the host surface, and the host's layers between
 *    its structure and surface on that side are interrupted ("interior finish stops at the partition").
 *  - X (axes cross): the weaker wall is split into two T-joins.
 *  - 3+ ends at one node: the straightest pair runs through, the others T-join into it.
 *  - free ends: square cut.
 */
import { EPS, add, cross, dist, dot, leftNormal, lineIntersect, mul, norm, sub, type P2 } from '../math.ts';

export type LayerRole = 'finish-ext' | 'cladding' | 'ventilation-gap' | 'wind-barrier' | 'insulation' | 'structure'
  | 'vapor-barrier' | 'service-cavity' | 'board' | 'finish-int' | 'screed' | 'underfloor-heating' | 'damp-proof'
  | 'base' | 'covering' | 'membrane';

export interface LayerIn { role: LayerRole; materialId: string; thickness: number; isCore?: boolean }
export interface WallIn {
  id: string;
  start: P2;
  end: P2;
  layers: LayerIn[];
  axisRef?: 'core-center' | 'exterior-face' | 'interior-face' | 'center';
}

/** A world-space line used to cut a layer band. */
export interface Cut { p: P2; d: P2 }

export interface LayerPiece {
  wallId: string;
  layer: number;
  role: LayerRole;
  materialId: string;
  /** Offsets of the two side lines (o1 = exterior side, o2 = interior side). */
  o1: number;
  o2: number;
  /** Parameters along the axis where the piece starts/ends on line o1 and on line o2. */
  u1: [number, number];
  u2: [number, number];
  /** Plan polygon, counter-clockwise: (u1s,o1) (u1e,o1) (u2e,o2) (u2s,o2). */
  polygon: P2[];
}

export interface WallFrame {
  id: string;
  origin: P2;
  u: P2;
  n: P2;
  length: number;
  /** Offsets of the exterior and interior faces. */
  extFace: number;
  intFace: number;
  layers: { role: LayerRole; materialId: string; o1: number; o2: number }[];
}

export type JoinKind = 'L' | 'T' | 'X' | 'collinear' | 'free' | 'multi';
export interface JoinInfo { kind: JoinKind; at: P2; walls: string[] }

export interface WallLayout {
  frames: Record<string, WallFrame>;
  pieces: LayerPiece[];
  joins: JoinInfo[];
}

const TOL = 2; // mm, join detection tolerance (H.1)
const FINISH_ROLES: ReadonlySet<LayerRole> = new Set(['finish-int', 'finish-ext', 'board', 'service-cavity', 'vapor-barrier', 'cladding', 'ventilation-gap', 'wind-barrier', 'insulation', 'membrane']);

interface W {
  id: string; // unique segment id
  wallId: string;
  start: P2;
  end: P2;
  frame: WallFrame;
  startCuts: (Cut | null)[];
  endCuts: (Cut | null)[];
  splits: { layer: number; a: Cut; b: Cut }[];
  thickness: number;
}

export function makeFrame(id: string, start: P2, end: P2, layers: LayerIn[], axisRef: WallIn['axisRef'] = 'core-center'): WallFrame {
  const d = sub(end, start);
  const length = Math.hypot(d.x, d.y);
  const u = norm(d);
  const n = leftNormal(u);
  const total = layers.reduce((s, l) => s + l.thickness, 0);
  let a = total / 2;
  if (axisRef === 'exterior-face') a = 0;
  else if (axisRef === 'interior-face') a = total;
  else if (axisRef === 'core-center') {
    let depth = 0;
    let core = layers.findIndex((l) => l.isCore);
    if (core < 0) core = layers.findIndex((l) => l.role === 'structure');
    if (core >= 0) {
      for (let i = 0; i < core; i++) depth += layers[i]!.thickness;
      a = depth + layers[core]!.thickness / 2;
    }
  }
  let depth = 0;
  const out = layers.map((l) => {
    const o1 = depth - a;
    depth += l.thickness;
    return { role: l.role, materialId: l.materialId, o1, o2: depth - a };
  });
  return { id, origin: start, u, n, length, extFace: -a, intFace: total - a, layers: out };
}

/** Line of the wall at offset o (world). */
const lineAt = (f: WallFrame, o: number): Cut => ({ p: add(f.origin, mul(f.n, o)), d: f.u });

/** Axis parameter where the wall line at offset o meets a cut line. */
function uAt(f: WallFrame, o: number, cut: Cut): number | null {
  const L = lineAt(f, o);
  const x = lineIntersect(L.p, L.d, cut.p, cut.d);
  if (!x) return null;
  return dot(sub(x, f.origin), f.u);
}

function pointOn(f: WallFrame, u: number, o: number): P2 {
  return add(add(f.origin, mul(f.u, u)), mul(f.n, o));
}

export function layoutWalls(input: readonly WallIn[]): WallLayout {
  // ---- segments (X-joins split the weaker wall) ----
  let segs: W[] = input.filter((w) => dist(w.start, w.end) > EPS).map((w) => makeSeg(w.id, w.id, w.start, w.end, w.layers, w.axisRef));
  const joins: JoinInfo[] = [];
  segs = splitCrossings(segs, input, joins);

  // ---- nodes ----
  type End = { seg: W; which: 'start' | 'end'; p: P2 };
  const ends: End[] = segs.flatMap((s) => [{ seg: s, which: 'start' as const, p: s.start }, { seg: s, which: 'end' as const, p: s.end }]);
  const nodes: End[][] = [];
  for (const e of ends) {
    const node = nodes.find((nd) => dist(nd[0]!.p, e.p) < TOL);
    if (node) node.push(e); else nodes.push([e]);
  }

  for (const node of nodes) {
    const at = node[0]!.p;
    if (node.length === 1) {
      const e = node[0]!;
      const host = segs.find((s) => s !== e.seg && onInterior(s, e.p));
      if (host) { tJoin(e.seg, e.which, [host]); joins.push({ kind: 'T', at, walls: [e.seg.wallId, host.wallId] }); }
      else joins.push({ kind: 'free', at, walls: [e.seg.wallId] });
      continue;
    }
    if (node.length === 2) {
      const [a, b] = node as [End, End];
      if (Math.abs(cross(awayDir(a), awayDir(b))) < 1e-3 && dot(awayDir(a), awayDir(b)) < 0) {
        // two halves of a wall split by an X-join, or a wall drawn in two pieces
        const host = segs.find((s) => s !== a.seg && s !== b.seg && onInterior(s, at));
        if (host) { tJoin(a.seg, a.which, [host]); tJoin(b.seg, b.which, [host]); }
        joins.push({ kind: host ? 'T' : 'collinear', at, walls: [a.seg.wallId, b.seg.wallId] });
      } else {
        lJoin(a, b);
        joins.push({ kind: 'L', at, walls: [a.seg.wallId, b.seg.wallId] });
      }
      continue;
    }
    // 3+ ends: the straightest pair runs through, the rest T-join into it
    let best: [End, End] | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < node.length; i++) {
      for (let j = i + 1; j < node.length; j++) {
        const s = dot(awayDir(node[i]!), awayDir(node[j]!));
        if (s < bestScore) { bestScore = s; best = [node[i]!, node[j]!]; }
      }
    }
    const [t1, t2] = best!;
    for (const e of node) if (e !== t1 && e !== t2) tJoin(e.seg, e.which, [t1.seg, t2.seg]);
    joins.push({ kind: 'multi', at, walls: node.map((e) => e.seg.wallId) });
  }

  // ---- pieces ----
  const pieces: LayerPiece[] = [];
  const frames: Record<string, WallFrame> = {};
  for (const s of segs) {
    if (!frames[s.wallId]) frames[s.wallId] = makeFrameForWall(input.find((w) => w.id === s.wallId)!);
    const f = s.frame;
    f.layers.forEach((L, k) => {
      const startCut = s.startCuts[k] ?? { p: s.start, d: f.n };
      const endCut = s.endCuts[k] ?? { p: s.end, d: f.n };
      const bounds: [Cut, Cut][] = [];
      let cur = startCut;
      const splits = s.splits.filter((sp) => sp.layer === k)
        .map((sp) => ({ ...sp, u: uAt(f, (L.o1 + L.o2) / 2, sp.a) ?? 0 }))
        .sort((x, y) => x.u - y.u);
      for (const sp of splits) {
        // make `a` the cut nearer the wall start
        const ua = uAt(f, (L.o1 + L.o2) / 2, sp.a) ?? 0;
        const ub = uAt(f, (L.o1 + L.o2) / 2, sp.b) ?? 0;
        const [c1, c2] = ua <= ub ? [sp.a, sp.b] : [sp.b, sp.a];
        bounds.push([cur, c1]);
        cur = c2;
      }
      bounds.push([cur, endCut]);
      for (const [cs, ce] of bounds) {
        const u1s = uAt(f, L.o1, cs), u1e = uAt(f, L.o1, ce), u2s = uAt(f, L.o2, cs), u2e = uAt(f, L.o2, ce);
        if (u1s === null || u1e === null || u2s === null || u2e === null) continue;
        if (u1e - u1s < 0.5 || u2e - u2s < 0.5) continue; // fully consumed by a join
        const g = frames[s.wallId]!;
        // express in the frame of the original wall (segments of split walls share its frame line)
        const shift = dot(sub(s.start, g.origin), g.u);
        const piece: LayerPiece = {
          wallId: s.wallId, layer: k, role: L.role, materialId: L.materialId, o1: L.o1, o2: L.o2,
          u1: [u1s + shift, u1e + shift], u2: [u2s + shift, u2e + shift],
          polygon: [pointOn(f, u1s, L.o1), pointOn(f, u1e, L.o1), pointOn(f, u2e, L.o2), pointOn(f, u2s, L.o2)],
        };
        pieces.push(piece);
      }
    });
  }
  return { frames, pieces, joins };
}

function makeFrameForWall(w: WallIn): WallFrame {
  return makeFrame(w.id, w.start, w.end, w.layers, w.axisRef);
}

function makeSeg(id: string, wallId: string, start: P2, end: P2, layers: LayerIn[], axisRef: WallIn['axisRef']): W {
  const frame = makeFrame(id, start, end, layers, axisRef);
  return {
    id, wallId, start, end, frame,
    startCuts: layers.map(() => null), endCuts: layers.map(() => null), splits: [],
    thickness: layers.reduce((s, l) => s + l.thickness, 0),
  };
}

function awayDir(e: { seg: W; which: 'start' | 'end' }): P2 {
  return e.which === 'start' ? e.seg.frame.u : mul(e.seg.frame.u, -1);
}

function farPoint(e: { seg: W; which: 'start' | 'end' }): P2 {
  return e.which === 'start' ? e.seg.end : e.seg.start;
}

function onInterior(s: W, p: P2): boolean {
  const t = dot(sub(p, s.start), s.frame.u);
  if (t < TOL || t > s.frame.length - TOL) return false;
  return Math.abs(dot(sub(p, s.start), s.frame.n)) < TOL;
}

function setCut(seg: W, which: 'start' | 'end', layer: number, cut: Cut): void {
  (which === 'start' ? seg.startCuts : seg.endCuts)[layer] = cut;
}

/** Choose the parallelogram diagonal that separates the two walls (orientation independent). */
function mitre(a: { seg: W; which: 'start' | 'end' }, oa: [number, number], b: { seg: W; which: 'start' | 'end' }, ob: [number, number]): Cut | null {
  const fa = a.seg.frame, fb = b.seg.frame;
  const A1 = lineAt(fa, oa[0]), A2 = lineAt(fa, oa[1]), B1 = lineAt(fb, ob[0]), B2 = lineAt(fb, ob[1]);
  const c11 = lineIntersect(A1.p, A1.d, B1.p, B1.d), c22 = lineIntersect(A2.p, A2.d, B2.p, B2.d);
  const c12 = lineIntersect(A1.p, A1.d, B2.p, B2.d), c21 = lineIntersect(A2.p, A2.d, B1.p, B1.d);
  if (!c11 || !c22 || !c12 || !c21) return null;
  const farA = farPoint(a), farB = farPoint(b);
  const side = (p: P2, q: P2, x: P2) => cross(sub(q, p), sub(x, p));
  const ok = (p: P2, q: P2) => dist(p, q) > EPS && side(p, q, farA) * side(p, q, farB) < 0;
  if (ok(c11, c22)) return { p: c11, d: norm(sub(c22, c11)) };
  if (ok(c12, c21)) return { p: c12, d: norm(sub(c21, c12)) };
  return null;
}

function lJoin(a: { seg: W; which: 'start' | 'end' }, b: { seg: W; which: 'start' | 'end' }): void {
  const fa = a.seg.frame, fb = b.seg.frame;
  const whole = mitre(a, [fa.extFace, fa.intFace], b, [fb.extFace, fb.intFace]);
  const roleIndex = (f: WallFrame, k: number) => f.layers.slice(0, k).filter((l) => l.role === f.layers[k]!.role).length;
  const partner = (from: WallFrame, k: number, to: WallFrame): number => {
    const role = from.layers[k]!.role;
    const occ = roleIndex(from, k);
    const same = to.layers.map((l, i) => (l.role === role ? i : -1)).filter((i) => i >= 0);
    return same[Math.min(occ, same.length - 1)] ?? -1;
  };
  const apply = (x: typeof a, y: typeof b) => {
    const fx = x.seg.frame, fy = y.seg.frame;
    fx.layers.forEach((L, k) => {
      const m = partner(fx, k, fy);
      let cut: Cut | null = null;
      if (m >= 0) cut = mitre(x, [L.o1, L.o2], y, [fy.layers[m]!.o1, fy.layers[m]!.o2]);
      cut = cut ?? whole;
      if (cut) setCut(x.seg, x.which, k, cut);
    });
  };
  apply(a, b);
  apply(b, a);
}

function tJoin(seg: W, which: 'start' | 'end', hosts: W[]): void {
  const host = hosts[0]!;
  const fh = host.frame;
  const fs = seg.frame;
  const far = which === 'start' ? seg.end : seg.start;
  const side = Math.sign(dot(sub(far, host.start), fh.n)) || 1;
  // host faces on the attached side
  const structure = fh.layers.filter((l) => !FINISH_ROLES.has(l.role));
  const surface = side > 0 ? fh.intFace : fh.extFace;
  const structFace = structure.length
    ? (side > 0 ? Math.max(...structure.map((l) => l.o2)) : Math.min(...structure.map((l) => l.o1)))
    : surface;
  const structCut: Cut = lineAt(fh, structFace);
  const surfaceCut: Cut = lineAt(fh, surface);
  fs.layers.forEach((L, k) => setCut(seg, which, k, FINISH_ROLES.has(L.role) ? surfaceCut : structCut));
  // interrupt the host layers between its structure face and surface on that side
  const sStruct = fs.layers.filter((l) => !FINISH_ROLES.has(l.role));
  if (!sStruct.length) return;
  const lo = Math.min(...sStruct.map((l) => l.o1));
  const hi = Math.max(...sStruct.map((l) => l.o2));
  const a = lineAt(fs, lo), b = lineAt(fs, hi);
  for (const h of hosts) {
    // side and structure face in THIS host's frame: collinear hosts may run in opposite directions
    const hSide = Math.sign(dot(sub(far, h.start), h.frame.n)) || 1;
    const hStruct = h.frame.layers.filter((l) => !FINISH_ROLES.has(l.role));
    const hFace = hStruct.length
      ? (hSide > 0 ? Math.max(...hStruct.map((l) => l.o2)) : Math.min(...hStruct.map((l) => l.o1)))
      : (hSide > 0 ? h.frame.intFace : h.frame.extFace);
    h.frame.layers.forEach((L, k) => {
      const inZone = hSide > 0 ? L.o1 >= hFace - EPS : L.o2 <= hFace + EPS;
      if (!inZone) return;
      // only split if the attached wall actually overlaps this host segment
      const ua = uAt(h.frame, (L.o1 + L.o2) / 2, a), ub = uAt(h.frame, (L.o1 + L.o2) / 2, b);
      if (ua === null || ub === null) return;
      if (Math.max(ua, ub) < 0 || Math.min(ua, ub) > h.frame.length) return;
      h.splits.push({ layer: k, a, b });
    });
  }
}

function splitCrossings(segs: W[], input: readonly WallIn[], joins: JoinInfo[]): W[] {
  for (let guard = 0; guard < 1000; guard++) {
    let found = false;
    outer: for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const a = segs[i]!, b = segs[j]!;
        const x = lineIntersect(a.start, a.frame.u, b.start, b.frame.u);
        if (!x) continue;
        const ta = dot(sub(x, a.start), a.frame.u), tb = dot(sub(x, b.start), b.frame.u);
        if (ta < TOL || ta > a.frame.length - TOL || tb < TOL || tb > b.frame.length - TOL) continue;
        const weak = a.thickness < b.thickness || (a.thickness === b.thickness && input.findIndex((w) => w.id === a.wallId) > input.findIndex((w) => w.id === b.wallId)) ? a : b;
        const strong = weak === a ? b : a;
        const src = input.find((w) => w.id === weak.wallId)!;
        const s1 = makeSeg(`${weak.id}/1`, weak.wallId, weak.start, x, src.layers, src.axisRef);
        const s2 = makeSeg(`${weak.id}/2`, weak.wallId, x, weak.end, src.layers, src.axisRef);
        // keep the parent frame offsets (same axis line)
        s1.frame = { ...makeFrame(s1.id, weak.start, x, src.layers, src.axisRef) };
        s2.frame = { ...makeFrame(s2.id, x, weak.end, src.layers, src.axisRef) };
        segs = segs.filter((s) => s !== weak).concat([s1, s2]);
        joins.push({ kind: 'X', at: x, walls: [strong.wallId, weak.wallId] });
        found = true;
        break outer;
      }
    }
    if (!found) break;
  }
  return segs;
}
