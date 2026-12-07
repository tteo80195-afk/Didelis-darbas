/** Roof shape × contour matrix (plan 7.4): every preset on the plans it is meant for. */
import { describe, expect, it } from 'vitest';
import type { RoofSpec } from '@hc/schema';
import { generateRoof, signedArea } from '../src/index.ts';
import { CONTOURS } from './contours.ts';
import { golden } from './golden.ts';
import { checkInvariants, checkMitred, summary } from './roofcheck.ts';

const spec = (s: Partial<RoofSpec>): RoofSpec => ({ thickness: 300, ridgeEdge: 0, eaveOverhang: 500, vergeOverhang: 300, shape: 'hip', pitchDeg: 35, components: {}, ...s }) as RoofSpec;
const RECTS = ['rect-10x8', 'rect-12x6', 'rect-long-20x7', 'square-9', 'small-garden-house-5x4'];

function run(name: string, contour: string, s: RoofSpec, singlePlane: boolean) {
  const r = generateRoof(CONTOURS[contour]!, s, 3000);
  checkInvariants(r, singlePlane);
  checkMitred(r);
  golden(`roof-${name}-${contour}`, summary(r));
  return r;
}

describe('flat roofs on every contour', () => {
  for (const name of Object.keys(CONTOURS)) {
    it(`flat ${name}`, () => {
      const r = run('flat', name, spec({ shape: 'flat', pitchDeg: 0, eaveOverhang: 200 }), true);
      expect(r.ridgeZ).toBeCloseTo(r.eaveZ, 6);
      expect(r.areaM2).toBeCloseTo(Math.abs(signedArea(r.eaveOutline)) / 1e6, 3);
    });
  }
});

describe('mono-pitch', () => {
  for (const name of [...RECTS, 'trapezoid', 'irregular-quad', 'parallelogram']) {
    it(`mono-pitch ${name}`, () => {
      const r = run('mono', name, spec({ shape: 'mono-pitch', pitchDeg: 12 }), true);
      expect(r.faces.filter((f) => !f.vertical)).toHaveLength(1);
    });
  }
});

describe('pyramid on convex plans', () => {
  for (const name of ['square-9', 'rect-10x8', 'hexagon', 'octagon', 'pentagon-house']) {
    it(`pyramid ${name}`, () => {
      const r = run('pyramid', name, spec({ shape: 'pyramid', pitchDeg: 30 }), true);
      expect(r.faces.every((f) => !f.vertical)).toBe(true);
    });
  }
});

describe('multi-step profiles', () => {
  for (const name of RECTS) {
    it(`half-hip ${name}`, () => {
      const r = run('half-hip', name, spec({ shape: 'half-hip', pitchDeg: 40, halfHipHeight: 1200 }), false);
      expect(r.faces.some((f) => f.vertical)).toBe(true);
      expect(r.faces.filter((f) => !f.vertical).length).toBeGreaterThanOrEqual(4);
    });
  }
  for (const name of [...RECTS.slice(0, 4), 'L-12x12-6', 'T-plan']) {
    it(`mansard ${name}`, () => {
      const r = run('mansard', name, spec({ shape: 'mansard', pitchDeg: 60, mansard: { breakHeight: 2200, upperSlopeDeg: 25 } }), false);
      expect(r.lines.some((l) => l.kind === 'break')).toBe(true);
    });
  }
  for (const name of RECTS.slice(0, 4)) {
    it(`gable with kick eave ${name}`, () => {
      const r = run('kick', name, spec({ shape: 'gable-kick-eave', pitchDeg: 45 }), false);
      expect(r.lines.some((l) => l.kind === 'break')).toBe(true);
    });
  }
  for (const name of RECTS.slice(0, 3)) {
    it(`saltbox ${name}`, () => {
      run('saltbox', name, spec({ shape: 'saltbox', pitchDeg: 30 }), true);
    });
  }
});

describe('custom per-edge slopes', () => {
  const custom = (slopes: number[], overhang = 400): RoofSpec => spec({ shape: 'custom', edges: slopes.map((s) => ({ profile: [{ fromHeight: 0, slopeDeg: s }], overhang: s === 90 ? 250 : overhang })) });
  it('rect: steep front, shallow back, gables', () => { run('custom-steep-front', 'rect-10x8', custom([55, 90, 25, 90]), true); });
  it('rect: hip with one steep end', () => { run('custom-hip-steep-end', 'rect-12x6', custom([35, 60, 35, 35]), true); });
  it('square: four different pitches', () => { run('custom-four-pitches', 'square-9', custom([20, 30, 40, 50]), true); });
  it('L: both wing ends gabled', () => {
    const n = CONTOURS['L-12x12-6']!.length;
    // edges 1 and 4 are the two wing ends of the L
    run('custom-L-gable-wing', 'L-12x12-6', custom(Array.from({ length: n }, (_, i) => (i === 1 || i === 4 ? 90 : 35))), true);
  });
});
