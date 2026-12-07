import { expect } from 'vitest';
import { signedArea, rad, r3, roofFaceMesh, roofMeshes, meshStats, type RoofResult } from '../src/index.ts';

export function summary(r: RoofResult) {
  const kinds: Record<string, number> = {};
  for (const l of r.lines) kinds[l.kind] = (kinds[l.kind] ?? 0) + 1;
  return {
    faces: r.faces.length,
    verticalFaces: r.faces.filter((f) => f.vertical).length,
    eaveZ: r3(r.eaveZ, 1),
    ridgeZ: r3(r.ridgeZ, 1),
    areaM2: r3(r.areaM2, 3),
    lines: Object.fromEntries(Object.entries(kinds).sort()),
    lineLengths: Object.fromEntries(Object.entries(groupLen(r)).map(([k, v]) => [k, r3(v / 1000, 3)]).sort()),
  };
}
function groupLen(r: RoofResult) {
  const out: Record<string, number> = {};
  for (const l of r.lines) out[l.kind] = (out[l.kind] ?? 0) + l.lengthMm;
  return out;
}

/** Invariants that every roof must satisfy, whatever its shape. */
export function checkInvariants(r: RoofResult, singlePlanePerEdge: boolean) {
  // 1. the sloped faces tile the eave outline exactly (no gaps, no overlaps)
  const planArea = r.faces.filter((f) => !f.vertical).reduce((s, f) => s + f.planAreaM2, 0);
  expect(planArea).toBeCloseTo(Math.abs(signedArea(r.eaveOutline)) / 1e6, 3);
  // 2. every fragment point sits on its edge plane: z = eaveZ + dist(eave line) * tan(slope)
  if (singlePlanePerEdge) {
    for (const f of r.faces) {
      if (f.vertical) continue;
      const i = f.edge;
      const a = r.eaveOutline[i]!, b = r.eaveOutline[(i + 1) % r.eaveOutline.length]!;
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
      for (const fr of f.fragments) for (const p of fr) {
        const d = (p.x - a.x) * nx + (p.y - a.y) * ny;
        expect(p.z - r.eaveZ).toBeCloseTo(d * Math.tan(rad(f.slopeDeg)), 1);
      }
    }
  }
  // 3. the eave corners are at eave height, nothing below it
  // (corners between two vertical edges — gable apex, mono-pitch high side — are not at eave height)
  const n = r.eaveOutline.length;
  r.eaveOutline.forEach((p, i) => {
    const sloped = (e: number) => r.edges[e]!.profile[0]!.slopeDeg < 90;
    if (sloped(i) || sloped((i - 1 + n) % n)) expect(r.heightAt(p.x, p.y)).toBeCloseTo(r.eaveZ, 1);
  });
  for (const f of r.faces) for (const p of f.outline) expect(p.z).toBeGreaterThanOrEqual(r.eaveZ - 1e-6);
  // 4. every sloped face mesh is a closed solid
  for (const f of r.faces) {
    if (f.vertical) continue;
    const s = meshStats(roofFaceMesh(f, 300));
    expect(s.closed).toBe(true);
    expect(s.volumeM3).toBeGreaterThan(0);
  }
}

/** Mitred slabs of the whole roof are closed solids too. */
export function checkMitred(r: RoofResult, thickness = 300) {
  for (const m of roofMeshes(r, thickness)) expect(meshStats(m.mesh).closed).toBe(true);
}
