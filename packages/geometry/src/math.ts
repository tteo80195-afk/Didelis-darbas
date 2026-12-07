/** 2D/3D math helpers. All lengths are millimetres. Pure functions, no dependencies. */
export interface P2 { x: number; y: number }
export interface P3 { x: number; y: number; z: number }

/** Positional tolerance for topology decisions (mm). */
export const EPS = 1e-4;

export const v2 = (x: number, y: number): P2 => ({ x, y });
export const add = (a: P2, b: P2): P2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: P2, b: P2): P2 => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: P2, s: number): P2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: P2, b: P2): number => a.x * b.x + a.y * b.y;
export const cross = (a: P2, b: P2): number => a.x * b.y - a.y * b.x;
export const len = (a: P2): number => Math.hypot(a.x, a.y);
export const dist = (a: P2, b: P2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: P2): P2 => { const l = len(a); return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }; };
/** Left normal (inward for counter-clockwise polygons). */
export const leftNormal = (d: P2): P2 => ({ x: -d.y, y: d.x });
export const lerp = (a: P2, b: P2, t: number): P2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const rad = (deg: number): number => (deg * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;

export function signedArea(poly: readonly P2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function ensureCCW<T extends P2>(poly: readonly T[]): T[] {
  return signedArea(poly) < 0 ? [...poly].reverse() : [...poly];
}

/** Intersection of two infinite lines p + t*d. Returns null when parallel. */
export function lineIntersect(p1: P2, d1: P2, p2: P2, d2: P2): P2 | null {
  const den = cross(d1, d2);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(p2, p1), d2) / den;
  return { x: p1.x + d1.x * t, y: p1.y + d1.y * t };
}

/** Distance from p to segment ab and the clamped parameter. */
export function pointSegment(p: P2, a: P2, b: P2): { d: number; t: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return { d: dist(p, lerp(a, b, t)), t };
}

export function pointInPolygon(p: P2, poly: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Remove consecutive duplicates and collinear points. */
export function simplifyPolygon<T extends P2>(poly: readonly T[], eps = EPS): T[] {
  const pts = [...poly];
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length]!;
      const b = pts[i]!;
      const c = pts[(i + 1) % pts.length]!;
      if (dist(a, b) < eps || Math.abs(cross(sub(b, a), sub(c, b))) / Math.max(dist(a, c), eps) < eps) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

/** Offset every edge of a CCW polygon outward by its own distance; vertices are the intersections. */
export function offsetPolygonPerEdge(poly: readonly P2[], distances: readonly number[]): P2[] {
  const n = poly.length;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n]!;
    const d = norm(sub(q, p));
    const out = mul(leftNormal(d), -(distances[i] ?? 0));
    return { p: add(p, out), d };
  });
  return poly.map((p, i) => {
    const prev = lines[(i - 1 + n) % n]!;
    const cur = lines[i]!;
    return lineIntersect(prev.p, prev.d, cur.p, cur.d) ?? cur.p;
  });
}

export const r3 = (v: number, digits = 3): number => {
  const f = 10 ** digits;
  const x = Math.round(v * f) / f;
  return Object.is(x, -0) ? 0 : x;
};
