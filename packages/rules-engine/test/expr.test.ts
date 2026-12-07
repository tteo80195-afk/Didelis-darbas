import { describe, expect, it } from 'vitest';
import { evaluate, parseExpr, freeVariables, ExprError } from '../src/index.ts';

describe('expression language', () => {
  const scope = {
    material: 'pvc', slopeDeg: 42, region: 'LT',
    building: { yearBuilt: 1975, structure: 'masonry' },
    covering: { classRef: 'roof.covering.thatch.reed@1' },
    host: { wall: { thickness: 510 } }, position: { offsetFromExterior: 120 }, frame: { depth: 82 },
    sillInside: { overhang: 20 },
  };
  it.each([
    ["material in [pvc]", true],
    ["material in [wood, wood-alu]", false],
    ["material not in [wood, wood-alu]", true],
    ['slopeDeg >= 40', true],
    ['slopeDeg >= 40 and region == "DE"', false],
    ["region == 'LT' and building.yearBuilt between 1960 and 1992 and building.structure == 'masonry'", true],
    ["covering == 'roof.covering.thatch.reed'", true],
    ['not (slopeDeg < 10)', true],
    ['missing.value == null', true],
    ['missing.value > 3', false],
    ['max(1, 5, 3) == 5', true],
    ["startsWith(covering, 'roof.covering.thatch')", true],
    ['round(tan(45), 3) == 1', true],
  ])('%s', (src, want) => {
    expect(evaluate(src, scope)).toBe(want);
  });
  it('computes the window sill depth derive rule from the plan', () => {
    expect(evaluate('host.wall.thickness - position.offsetFromExterior - frame.depth + sillInside.overhang', scope)).toBe(328);
  });
  it('respects precedence', () => {
    expect(evaluate('2 + 3 * 4', {})).toBe(14);
    expect(evaluate('(2 + 3) * 4', {})).toBe(20);
    expect(evaluate('-2 * -3', {})).toBe(6);
  });
  it('reports the column of syntax errors', () => {
    try { parseExpr('slopeDeg >= '); expect.fail(); } catch (e) {
      expect(e).toBeInstanceOf(ExprError);
      expect((e as ExprError).pos).toBe(12);
    }
    expect(() => parseExpr('alert(1)')).toThrow(/Unknown function/);
    expect(() => parseExpr('a ; b')).toThrow(/Unexpected character/);
  });
  it('cannot reach JavaScript globals', () => {
    expect(evaluate('constructor', {})).toBe(null);
    expect(evaluate('__proto__.polluted', {})).toBe(null);
  });
  it('lists free variables', () => {
    expect(freeVariables('a.b + c > 3 and d in [x, y]').sort()).toEqual(['a.b', 'c', 'd']);
  });
});

describe('prototype safety (review findings)', async () => {
  const { evaluateRules, checkRuleSyntax, isSafePath } = await import('../src/rules.ts');
  const { parseExpr, evaluate } = await import('../src/expr.ts');
  it('derive targets can never write through __proto__', () => {
    evaluateRules([{ id: 'x.y', scope: 'x', derive: { '__proto__.polluted': '"yes"' } }], {});
    evaluateRules([{ id: 'x.z', scope: 'x', derive: { 'a.constructor.prototype.polluted': '"yes"' } }], { a: {} });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(isSafePath('a.b-c.d_1')).toBe(true);
    expect(isSafePath('__proto__.x')).toBe(false);
  });
  it('checkRuleSyntax rejects unsafe derive and defaults targets', () => {
    expect(checkRuleSyntax({ id: 'x.y', scope: 'x', derive: { '__proto__.a': '1' } })).toEqual([expect.stringMatching(/not a valid property path/)]);
    expect(checkRuleSyntax({ id: 'x.y', scope: 'x', defaults: { constructor: 1 } })).toEqual([expect.stringMatching(/not a valid property path/)]);
  });
  it('functions inherited from Object.prototype are unknown', () => {
    for (const f of ['constructor', 'valueOf', '__proto__', 'toString', 'hasOwnProperty']) expect(() => parseExpr(`${f}(1)`)).toThrow(/Unknown function/);
  });
  it('defaults named like prototype members are still applied', () => {
    const r = evaluateRules([{ id: 'x.d', scope: 'x', defaults: { toString: 'x', valueOf: 1 } }], {}, { userSet: new Set() });
    expect(r.defaults).toEqual({ toString: 'x', valueOf: 1 });
    void evaluate;
  });
});
