import { describe, expect, it } from 'vitest';
import { generateRoof, rad, signedArea, type RoofResult } from '../src/index.ts';
import { checkInvariants, summary } from './roofcheck.ts';
import type { RoofSpec } from '@hc/schema';
import { CONTOURS } from './contours.ts';
import { golden } from './golden.ts';

const base = { thickness: 300, ridgeEdge: 0, eaveOverhang: 500, vergeOverhang: 300 } as const;
const spec = (s: Partial<RoofSpec>): RoofSpec => ({ ...base, shape: 'hip', pitchDeg: 35, components: {}, ...s }) as RoofSpec;

describe('roof golden contours: hip (every edge sloped)', () => {
  for (const [name, contour] of Object.entries(CONTOURS)) {
    it(`hip ${name}`, () => {
      const r = generateRoof(contour, spec({ shape: 'hip', pitchDeg: 35 }), 3000);
      checkInvariants(r, true);
      golden(`roof-hip-${name}`, summary(r));
    });
  }
});

describe('roof golden contours: gable', () => {
  const names = ['rect-10x8', 'rect-12x6', 'rect-long-20x7', 'small-garden-house-5x4', 'L-12x12-6', 'L-unequal', 'T-plan', 'U-plan', 'Z-plan', 'cross-plan', 'H-plan', 'stepped', 'pentagon-house', 'semi-detached-pair'];
  for (const name of names) {
    it(`gable ${name}`, () => {
      const r = generateRoof(CONTOURS[name]!, spec({ shape: 'gable', pitchDeg: 42 }), 3000);
      checkInvariants(r, true);
      golden(`roof-gable-${name}`, summary(r));
    });
  }
});

describe('roof shapes on standard plans', () => {
  const cases: [string, string, Partial<RoofSpec>][] = [
    ['flat', 'rect-10x8', { shape: 'flat', pitchDeg: 0 }],
    ['mono-pitch', 'rect-12x6', { shape: 'mono-pitch', pitchDeg: 8 }],
    ['pyramid', 'square-9', { shape: 'pyramid', pitchDeg: 30 }],
    ['half-hip', 'rect-10x8', { shape: 'half-hip', pitchDeg: 45 }],
    ['half-hip-L', 'L-12x12-6', { shape: 'half-hip', pitchDeg: 45 }],
    ['mansard', 'rect-10x8', { shape: 'mansard', pitchDeg: 65, mansard: { breakHeight: 2400, upperSlopeDeg: 25 } }],
    ['mansard-L', 'L-unequal', { shape: 'mansard', pitchDeg: 60, mansard: { breakHeight: 2200, upperSlopeDeg: 30 } }],
    ['kick-eave', 'rect-10x8', { shape: 'gable-kick-eave', pitchDeg: 45 }],
    ['saltbox', 'rect-12x6', { shape: 'saltbox', pitchDeg: 30 }],
    ['barnhouse-no-overhang', 'rect-12x6', { shape: 'gable', pitchDeg: 40, eaveOverhang: 0, vergeOverhang: 0 }],
    ['soviet-steep-gable', 'rect-10x8', { shape: 'gable', pitchDeg: 50, eaveOverhang: 400, vergeOverhang: 200 }],
    ['us-low-hip', 'L-unequal', { shape: 'hip', pitchDeg: 22.6 }],
    ['a-frame', 'small-garden-house-5x4', { shape: 'gable', pitchDeg: 65, ridgeEdge: 1 }],
    ['custom-asymmetric', 'rect-10x8', { shape: 'custom', pitchDeg: 30, edges: [
      { profile: [{ fromHeight: 0, slopeDeg: 30 }], overhang: 600 },
      { profile: [{ fromHeight: 0, slopeDeg: 90 }], overhang: 300 },
      { profile: [{ fromHeight: 0, slopeDeg: 50 }], overhang: 200 },
      { profile: [{ fromHeight: 0, slopeDeg: 90 }], overhang: 300 },
    ] }],
  ];
  for (const [name, contour, s] of cases) {
    it(name, () => {
      const r = generateRoof(CONTOURS[contour]!, spec(s), 3000);
      const multiStep = r.edges.some((e) => e.profile.length > 1);
      checkInvariants(r, !multiStep && s.shape !== 'flat');
      golden(`roof-shape-${name}`, summary(r));
    });
  }
});

describe('roof analytic checks', () => {
  it('gable 10x8 m at 45° has ridge +4 m and 113.137 m² without overhangs', () => {
    const r = generateRoof(CONTOURS['rect-10x8']!, spec({ shape: 'gable', pitchDeg: 45, eaveOverhang: 0, vergeOverhang: 0 }), 3000);
    expect(r.ridgeZ).toBeCloseTo(7000, 6);
    expect(r.areaM2).toBeCloseTo(2 * 10 * 4 * Math.SQRT2, 6);
    expect(r.lines.filter((l) => l.kind === 'ridge')).toHaveLength(1);
    expect(r.lines.find((l) => l.kind === 'ridge')!.lengthMm).toBeCloseTo(10000, 6);
  });
  it('hip roof area equals plan area / cos(pitch)', () => {
    const r = generateRoof(CONTOURS['L-unequal']!, spec({ shape: 'hip', pitchDeg: 30, eaveOverhang: 0 }), 0);
    expect(r.areaM2).toBeCloseTo(Math.abs(signedArea(CONTOURS['L-unequal']!)) / 1e6 / Math.cos(rad(30)), 6);
  });
  it('overhang lowers the eave but keeps the wall plate height', () => {
    const r = generateRoof(CONTOURS['rect-10x8']!, spec({ shape: 'gable', pitchDeg: 45, eaveOverhang: 500 }), 3000);
    expect(r.eaveZ).toBeCloseTo(2500, 6);
    expect(r.heightAt(0, 4000)).toBeCloseTo(7000, 6); // gable wall top at the ridge
    expect(r.heightAt(5000, 0)).toBeCloseTo(3000, 6); // wall plate on the eave wall line
  });
  it('mansard breaks exactly at the break height', () => {
    const r = generateRoof(CONTOURS['rect-10x8']!, spec({ shape: 'mansard', pitchDeg: 65, eaveOverhang: 0, vergeOverhang: 0, mansard: { breakHeight: 2500, upperSlopeDeg: 25 } }), 0);
    const breaks = r.lines.filter((l) => l.kind === 'break');
    expect(breaks).toHaveLength(2);
    for (const b of breaks) expect(b.a.z).toBeCloseTo(2500, 6);
    const run = 2500 / Math.tan(rad(65));
    expect(r.ridgeZ).toBeCloseTo(2500 + (4000 - run) * Math.tan(rad(25)), 6);
  });
  it('L-shaped hip roof has exactly one valley over the re-entrant corner', () => {
    const r = generateRoof(CONTOURS['L-12x12-6']!, spec({ shape: 'hip', eaveOverhang: 0 }), 0);
    const valleys = r.lines.filter((l) => l.kind === 'valley');
    expect(valleys).toHaveLength(1);
    const low = valleys[0]!.a.z < valleys[0]!.b.z ? valleys[0]!.a : valleys[0]!.b;
    expect(low.x).toBeCloseTo(6000, 3);
    expect(low.y).toBeCloseTo(6000, 3);
  });
  it('is deterministic', () => {
    const a = generateRoof(CONTOURS['cross-plan']!, spec({}), 3000);
    const b = generateRoof(CONTOURS['cross-plan']!, spec({}), 3000);
    expect(JSON.stringify(a.faces)).toBe(JSON.stringify(b.faces));
  });
  it('accepts clockwise footprints', () => {
    const cw = [...CONTOURS['L-12x12-6']!].reverse();
    const r = generateRoof(cw, spec({ shape: 'hip' }), 3000);
    expect(r.areaM2).toBeCloseTo(generateRoof(CONTOURS['L-12x12-6']!, spec({ shape: 'hip' }), 3000).areaM2, 6);
  });
});

describe('edge indices refer to the footprint as entered (review regression)', () => {
  const cw = [{ x: 0, y: 0 }, { x: 0, y: 6000 }, { x: 10000, y: 6000 }, { x: 10000, y: 0 }]; // clockwise
  /** Which side the low eave of the (single) sloped face is on. */
  const slopedSide = (r: RoofResult) => {
    const f = r.faces.find((x) => !x.vertical)!;
    const low = f.outline.filter((p) => p.z < r.eaveZ + 1);
    const y = low.reduce((sum, p) => sum + p.y, 0) / low.length;
    return y < 0 ? 'south' : y > 6000 ? 'north' : 'other';
  };
  it('mono-pitch ridgeEdge on a clockwise footprint slopes that input edge', () => {
    const r = generateRoof(cw, spec({ shape: 'mono-pitch', pitchDeg: 15, ridgeEdge: 1 }), 3000); // input edge 1 = north side
    expect(slopedSide(r)).toBe('north');
  });
  it('a collinear vertex does not shift later edge indices', () => {
    const withMid = [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 6000 }, { x: 0, y: 6000 }];
    const r = generateRoof(withMid, spec({ shape: 'mono-pitch', pitchDeg: 15, ridgeEdge: 3 }), 3000); // edge 3 = north
    expect(slopedSide(r)).toBe('north');
    const r0 = generateRoof(withMid, spec({ shape: 'mono-pitch', pitchDeg: 15, ridgeEdge: 1 }), 3000); // edge 1 = second half of south
    expect(slopedSide(r0)).toBe('south');
  });
  it('custom edges on a clockwise footprint with a collinear vertex', () => {
    const cwMid = [{ x: 0, y: 0 }, { x: 0, y: 6000 }, { x: 5000, y: 6000 }, { x: 10000, y: 6000 }, { x: 10000, y: 0 }];
    const e = (slope: number) => ({ profile: [{ fromHeight: 0, slopeDeg: slope }], overhang: 300 });
    // edges 1 and 2 are the north side, 4 the south side: slope north only
    const r = generateRoof(cwMid, spec({ shape: 'custom', edges: [e(90), e(20), e(20), e(90), e(90)] }), 3000);
    expect(slopedSide(r)).toBe('north');
    expect(() => generateRoof(cwMid, spec({ shape: 'custom', edges: [e(90), e(20)] }), 3000)).toThrow(/5 edge specs/);
  });
});
