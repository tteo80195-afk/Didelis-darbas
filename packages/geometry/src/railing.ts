/**
 * Railings along the free edges of terraces, balconies and porches (plan 9.6): posts, handrail, bottom rail
 * and an infill of bars or glass. Edges that lie against the house are left open.
 */
import { boxMesh, type Mesh } from './mesh.ts';
import { pointSegment, type P2, type P3 } from './math.ts';
import type { Part, PartMaterial } from './openings.ts';

export interface RailingSpec { height: number; type: string; gap: number; color: string }

/** Is the edge a-b lying along any footprint edge (against the wall)? */
function againstHouse(a: P2, b: P2, footprints: readonly P2[][]): boolean {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return footprints.some((fp) => fp.some((p, i) => pointSegment(mid, p, fp[(i + 1) % fp.length]!).d < 60));
}

export function railingParts(outline: readonly P2[], zFloor: number, footprints: readonly P2[][], s: RailingSpec): Part[] {
  const parts: Part[] = [];
  const mat: PartMaterial = { kind: 'color', code: s.color };
  const glass = s.type.startsWith('glass');
  const Z: P3 = { x: 0, y: 0, z: 1 };
  const P = 60, rail = 50;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    if (againstHouse(a, b, footprints)) return;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 2 * P) return;
    const U: P3 = { x: (b.x - a.x) / L, y: (b.y - a.y) / L, z: 0 };
    const N: P3 = { x: -U.y, y: U.x, z: 0 }; // towards the inside of a CCW outline
    const at = (u: number, z: number): P3 => ({ x: a.x + U.x * u + N.x * 20, y: a.y + U.y * u + N.y * 20, z });
    const box = (u: number, z: number, su: number, sv: number, sw: number): Mesh => boxMesh(at(u, z), U, N, Z, su, sv, sw);
    // posts at both ends and at most every 1.5 m
    const n = Math.max(1, Math.ceil(L / 1500));
    for (let k = 0; k <= n; k++) parts.push({ name: 'post', mesh: box(Math.min(k * (L / n), L - P), zFloor, P, P, s.height), material: mat });
    parts.push({ name: 'handrail', mesh: box(0, zFloor + s.height - 40, L, P, 40), material: mat, lengthMm: L });
    parts.push({ name: 'bottom-rail', mesh: box(0, zFloor + 80, L, rail * 0.6, rail * 0.6), material: mat });
    if (glass) {
      parts.push({ name: 'glass', mesh: box(P, zFloor + 110, L - 2 * P, 12, s.height - 170), material: { kind: 'glass' } });
    } else {
      const bar = 20, step = Math.max(bar + 20, s.gap + bar);
      for (let u = P + s.gap / 2; u + bar < L - P; u += step) parts.push({ name: 'baluster', mesh: box(u, zFloor + 110, bar, bar, s.height - 150), material: mat });
    }
  });
  return parts;
}
