import { describe, expect, it } from 'vitest';
import { computeCoverage, loadDin276, loadMasterFormat, loadUniclassRelevant, parseCsv, renderMarkdown } from '../src/index.ts';

describe('csv', () => {
  it('parses quoted fields with commas and quotes', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\r\n1,2\n')).toEqual([{ a: 'x, y', b: 'say "hi"' }, { a: '1', b: '2' }]);
  });
});

describe('standards data', () => {
  it('loads DIN 276 third-level groups of KG 300-500', () => {
    const din = loadDin276();
    expect(din.find((d) => d.code === '331')).toBeTruthy();
    expect(din.find((d) => d.code === '363')).toBeTruthy();
    expect(din.every((d) => !d.code.endsWith('0'))).toBe(true);
    expect(din.find((d) => d.code === '447')).toBeUndefined(); // not residential
  });
  it('loads MasterFormat residential sections', () => {
    expect(loadMasterFormat().map((m) => m.code)).toContain('08 50 00');
  });
  it('loads Uniclass sections inside relevant subgroups', () => {
    const uc = loadUniclassRelevant();
    expect(uc.length).toBeGreaterThan(300);
    expect(uc.every((u) => u.code.split('_').length === 4)).toBe(true);
    expect(uc.some((u) => u.code.startsWith('Ss_25_13_'))).toBe(true);
  });
});

describe('coverage', () => {
  const standards = [
    { system: 'din276' as const, code: '331', title: 'walls' },
    { system: 'din276' as const, code: '363', title: 'roof coverings' },
    { system: 'masterformat' as const, code: '07 31 00', title: 'Shingles' },
    { system: 'uniclass' as const, code: 'Ss_30_40_30', title: 'Pitched roof covering systems' },
  ];
  it('matches exact, section and descendant codes', () => {
    const r = computeCoverage(standards, [
      { classId: 'wall.system', source: 'din276:331' },
      { classId: 'roof.covering', source: 'masterformat:07 31 13' },
      { classId: 'roof.covering', source: 'uniclass:Ss_30_40_30_25' },
    ]);
    expect(r.entries.map((e) => e.covered)).toEqual([true, false, true, true]);
    expect(r.systems.din276).toEqual({ total: 2, covered: 1, pct: 50 });
    expect(renderMarkdown(r)).toContain('`363` roof coverings');
  });
  it('flags citations of non-existent Uniclass codes', () => {
    const r = computeCoverage(standards, [{ classId: 'x', source: 'uniclass:Ss_99_99' }], new Set(['Ss_30_40_30']));
    expect(r.unknownCodes).toHaveLength(1);
  });
});
