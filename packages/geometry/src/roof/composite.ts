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
import { ensureCCW, simplifyPolygon, sub, norm, cross, dot, dist, type P2 } from '../math.ts';
import { generateRoof, type RoofEdgeProfile, type RoofResult } from './roof.ts';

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
      roof = generateRoof(fp, v.spec, v.wallPlateZ, override);
    } catch (e) {
      out.set(v.id, { id: v.id, error: (e as Error).message });
      continue;
    }
    out.set(v.id, { id: v.id, roof, abutting: [...abutting] });
    done.push({ id: v.id, fp, roof });
  }
  return inputs.map((v) => out.get(v.id)!);
}
