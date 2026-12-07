import { describe, expect, it } from 'vitest';
import { evaluateRules, orderDeriveRules, RuleCycleError, checkRuleSyntax, runRuleTest, type Rule } from '../src/index.ts';

const thatch: Rule = {
  id: 'roof.thatch.min-pitch', scope: 'roof',
  when: "startsWith(covering, 'roof.covering.thatch')", assert: 'slopeDeg >= 40', severity: 'warning',
  message: { lt: 'Šiaudų / nendrių stogui reikia ≥ 40° nuolydžio', en: 'Thatch needs ≥ 40° pitch' },
};
const eraDefaults: Rule = {
  id: 'era.1960-1992.lt.defaults', scope: 'project',
  when: "region == 'LT' and building.yearBuilt between 1960 and 1992 and building.structure == 'masonry'",
  defaults: { 'wall.ext.finish': 'facade.finish.brick.silicate', 'roof.covering': 'roof.covering.asbestos-corrugated' },
};

describe('rules', () => {
  it('codeCheck rules warn but never block', () => {
    const r = evaluateRules([thatch], { covering: 'roof.covering.thatch.reed@1', slopeDeg: 30 });
    expect(r.findings).toEqual([{ ruleId: thatch.id, severity: 'warning', message: thatch.message }]);
    expect(evaluateRules([thatch], { covering: 'roof.covering.thatch.reed@1', slopeDeg: 45 }).findings).toEqual([]);
    expect(evaluateRules([thatch], { covering: 'roof.covering.steel-tile.classic@1', slopeDeg: 10 }).findings).toEqual([]);
  });
  it('defaults apply only where the user has not chosen', () => {
    const scope = { region: 'LT', building: { yearBuilt: 1975, structure: 'masonry' } };
    const r = evaluateRules([eraDefaults], scope, { userSet: new Set(['roof.covering']) });
    expect(r.defaults).toEqual({ 'wall.ext.finish': 'facade.finish.brick.silicate' });
  });
  it('orders derive chains and detects cycles', () => {
    const a: Rule = { id: 'a', scope: 'x', derive: { 'b.v': 'a.v * 2' } };
    const b: Rule = { id: 'b', scope: 'x', derive: { 'c.v': 'b.v + 1' } };
    expect(orderDeriveRules([b, a]).map((r) => r.id)).toEqual(['a', 'b']);
    const r = evaluateRules([b, a], { a: { v: 5 } });
    expect(r.derived).toEqual({ 'b.v': 10, 'c.v': 11 });
    const c: Rule = { id: 'c', scope: 'x', derive: { 'a.v': 'c.v' } };
    expect(() => orderDeriveRules([a, b, c])).toThrow(RuleCycleError);
  });
  it('validates rule syntax', () => {
    expect(checkRuleSyntax(thatch)).toEqual([]);
    expect(checkRuleSyntax({ id: 'x', scope: 'y', assert: 'a >=' , message: { en: 'm' } })[0]).toMatch(/assert/);
    expect(checkRuleSyntax({ id: 'x', scope: 'y', assert: 'a > 1' })).toContain('assert rules need a message');
  });
  it('runs YAML-style rule test cases', () => {
    expect(runRuleTest([thatch], { name: 'neg', rule: thatch.id, input: { covering: 'roof.covering.thatch.straw', slopeDeg: 20 }, expect: { pass: false } })).toBeNull();
    expect(runRuleTest([thatch], { name: 'bad', rule: thatch.id, input: { covering: 'roof.covering.thatch.straw', slopeDeg: 50 }, expect: { pass: false } })).toMatch(/expected finding/);
  });
});
