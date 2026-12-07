import { MeshBuilder, type Mesh } from '../mesh.ts';
import { add, mul, norm, sub, type P2, type P3 } from '../math.ts';
import type { LayerPiece, WallFrame } from './layout.ts';

/** Opening through a wall: axis range [u0, u1] and absolute heights [z0, z1]. */
export interface WallOpeningCut { id: string; u0: number; u1: number; z0: number; z1: number }

/** Top of a wall: fixed absolute z, or a height field (roof underside) with optional breakpoints. */
export interface TopProfile {
  at: (p: P2) => number;
  /** Parameters t in [0,1] along a->b where the profile has kinks (must include 0 and 1). */
  breaks?: (a: P2, b: P2) => number[];
}

const pointOn = (f: WallFrame, u: number, o: number): P2 => add(add(f.origin, mul(f.u, u)), mul(f.n, o));
const lift = (p: P2, z: number): P3 => ({ x: p.x, y: p.y, z });

export interface PieceMeshResult { mesh: Mesh; clippedOpenings: string[] }

/** Watertight mesh of one wall layer piece, cut by openings (plan 7.3: openings through all layers). */
export function wallPieceMesh(f: WallFrame, piece: LayerPiece, zBase: number, top: number | TopProfile, openings: readonly WallOpeningCut[]): PieceMeshResult {
  const b = new MeshBuilder();
  const { o1, o2 } = piece;
  const [u1s, u1e] = piece.u1;
  const [u2s, u2e] = piece.u2;
  const topAt = (p: P2) => (typeof top === 'number' ? top : top.at(p));
  const topLine = (o: number, us: number, ue: number): { u: number; z: number }[] => {
    const a = pointOn(f, us, o), c = pointOn(f, ue, o);
    const ts = typeof top === 'number' || !top.breaks ? [0, 1] : top.breaks(a, c);
    return ts.map((t) => { const u = us + (ue - us) * t; return { u, z: Math.max(topAt(pointOn(f, u, o)), zBase + 1) }; });
  };
  const t1 = topLine(o1, u1s, u1e);
  const t2 = topLine(o2, u2s, u2e);

  // clip openings to this piece
  const lo = Math.max(u1s, u2s) + 1, hi = Math.min(u1e, u2e) - 1;
  const clipped: string[] = [];
  const holes = openings
    .map((op) => {
      const u0 = Math.max(op.u0, lo), u1 = Math.min(op.u1, hi);
      if (u1 - u0 < 10) return null;
      if (u0 !== op.u0 || u1 !== op.u1) clipped.push(op.id);
      const minTop = Math.min(topAt(pointOn(f, u0, o1)), topAt(pointOn(f, u1, o1)), topAt(pointOn(f, u0, o2)), topAt(pointOn(f, u1, o2)));
      const z0 = Math.max(op.z0, zBase);
      const z1 = Math.min(op.z1, minTop - 20);
      if (z1 - z0 < 10) return null;
      return { id: op.id, u0, u1, z0, z1, door: z0 <= zBase + 0.5 };
    })
    .filter((h): h is NonNullable<typeof h> => h !== null)
    .sort((x, y) => x.u0 - y.u0);
  // drop overlapping openings (keep the first)
  const hs: typeof holes = [];
  for (const h of holes) if (!hs.length || h.u0 > hs[hs.length - 1]!.u1 + 1) hs.push(h);

  const sideFace = (o: number, us: number, ue: number, tl: { u: number; z: number }[], outward: P3) => {
    const outer: { p: P3; uv: P2 }[] = [];
    const v = (u: number, z: number) => outer.push({ p: lift(pointOn(f, u, o), z), uv: { x: u, y: z } });
    v(us, zBase);
    for (const h of hs) if (h.door) { v(h.u0, zBase); v(h.u0, h.z1); v(h.u1, h.z1); v(h.u1, zBase); }
    v(ue, zBase);
    for (let i = tl.length - 1; i >= 0; i--) v(tl[i]!.u, tl[i]!.z);
    const inner = hs.filter((h) => !h.door).map((h) => [
      { p: lift(pointOn(f, h.u0, o), h.z0), uv: { x: h.u0, y: h.z0 } },
      { p: lift(pointOn(f, h.u1, o), h.z0), uv: { x: h.u1, y: h.z0 } },
      { p: lift(pointOn(f, h.u1, o), h.z1), uv: { x: h.u1, y: h.z1 } },
      { p: lift(pointOn(f, h.u0, o), h.z1), uv: { x: h.u0, y: h.z1 } },
    ]);
    b.polygon(outer, inner, outward);
  };
  const N: P3 = { x: f.n.x, y: f.n.y, z: 0 };
  const U: P3 = { x: f.u.x, y: f.u.y, z: 0 };
  const neg = (p: P3): P3 => ({ x: -p.x, y: -p.y, z: -p.z });
  sideFace(o1, u1s, u1e, t1, neg(N));
  sideFace(o2, u2s, u2e, t2, N);

  // top (ruled surface between the two top lines), triangulated in plan
  const topRing = [
    ...t1.map((t) => ({ p: lift(pointOn(f, t.u, o1), t.z), uv: pointOn(f, t.u, o1) })),
    ...[...t2].reverse().map((t) => ({ p: lift(pointOn(f, t.u, o2), t.z), uv: pointOn(f, t.u, o2) })),
  ];
  b.polygon(topRing, [], { x: 0, y: 0, z: 1 });

  // bottom, split by doors
  const stops: [number, number][] = [];
  let s1 = u1s, s2 = u2s;
  for (const h of hs) if (h.door) { stops.push([s1, h.u0], [s2, h.u0]); s1 = h.u1; s2 = h.u1; }
  stops.push([s1, u1e], [s2, u2e]);
  for (let i = 0; i < stops.length; i += 2) {
    const [a1, b1] = stops[i]!;
    const [a2, b2] = stops[i + 1]!;
    b.convex([lift(pointOn(f, a1, o1), zBase), lift(pointOn(f, b1, o1), zBase), lift(pointOn(f, b2, o2), zBase), lift(pointOn(f, a2, o2), zBase)], { x: 0, y: 0, z: -1 });
  }

  // end caps (along the join cuts)
  const cap = (ua: number, ub: number, za: number, zb: number, away: P2) => {
    const pa = pointOn(f, ua, o1), pb = pointOn(f, ub, o2);
    const d = norm(sub(pb, pa));
    let nrm: P3 = { x: d.y, y: -d.x, z: 0 };
    if (nrm.x * away.x + nrm.y * away.y < 0) nrm = neg(nrm);
    b.convex([lift(pa, zBase), lift(pb, zBase), lift(pb, zb), lift(pa, za)], nrm);
  };
  cap(u1s, u2s, t1[0]!.z, t2[0]!.z, mul(f.u, -1));
  cap(u1e, u2e, t1[t1.length - 1]!.z, t2[t2.length - 1]!.z, f.u);

  // reveals
  for (const h of hs) {
    const q = (u: number, z: number, o: number) => lift(pointOn(f, u, o), z);
    const zb = h.door ? zBase : h.z0;
    b.convex([q(h.u0, zb, o1), q(h.u0, zb, o2), q(h.u0, h.z1, o2), q(h.u0, h.z1, o1)], U);
    b.convex([q(h.u1, zb, o1), q(h.u1, zb, o2), q(h.u1, h.z1, o2), q(h.u1, h.z1, o1)], neg(U));
    b.convex([q(h.u0, h.z1, o1), q(h.u1, h.z1, o1), q(h.u1, h.z1, o2), q(h.u0, h.z1, o2)], { x: 0, y: 0, z: -1 });
    if (!h.door) b.convex([q(h.u0, h.z0, o1), q(h.u1, h.z0, o1), q(h.u1, h.z0, o2), q(h.u0, h.z0, o2)], { x: 0, y: 0, z: 1 });
  }
  return { mesh: b.build(), clippedOpenings: clipped };
}
