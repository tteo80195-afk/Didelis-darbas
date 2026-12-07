import { evaluate, freeVariables, parseExpr, truthy, type Scope, type Value } from './expr.ts';

export type Severity = 'error' | 'warning' | 'info';
export type I18nText = Partial<Record<'lt' | 'en' | 'de', string>>;

/** Declarative rule as written in catalog YAML (plan 17.1-17.2). */
export interface Rule {
  id: string;
  scope: string;
  kind?: 'visibleIf' | 'allowedIf' | 'defaultIf' | 'derive' | 'requires' | 'codeCheck' | 'physics' | 'styleHint';
  when?: string;
  assert?: string;
  severity?: Severity;
  message?: I18nText;
  /** target path -> expression */
  derive?: Record<string, string>;
  /** target path -> literal value applied only when the user has not chosen one */
  defaults?: Record<string, Value>;
  /** For allowedIf rules: property -> allowed values when `when` holds */
  allow?: Record<string, Value[]>;
  codeSet?: string;
  deprecated?: boolean;
}

export interface RuleFinding {
  ruleId: string;
  severity: Severity;
  message: I18nText;
}

export interface RuleResult {
  findings: RuleFinding[];
  derived: Record<string, Value>;
  defaults: Record<string, Value>;
  allowed: Record<string, Value[]>;
}

/** Path segments that must never be read or written (prototype pollution). */
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

/** A dotted target path is valid when every segment is a plain identifier that is not a prototype key. */
export function isSafePath(path: string): boolean {
  return path.split('.').every((k) => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(k) && !FORBIDDEN.has(k));
}

function getPath(obj: Scope, path: string): unknown {
  let cur: unknown = obj;
  for (const k of path.split('.')) {
    if (FORBIDDEN.has(k) || !cur || typeof cur !== 'object' || !Object.hasOwn(cur, k)) return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

/**
 * Evaluate rules against a scope. Rules never block: violations become findings
 * (old houses must remain reproducible even if they break current codes — plan 17).
 * User-chosen values (`userSet`) always win over defaults (17.3).
 */
export function evaluateRules(rules: Rule[], scope: Scope, opts: { userSet?: Set<string>; codeSets?: string[] } = {}): RuleResult {
  const res: RuleResult = { findings: [], derived: {}, defaults: {}, allowed: {} };
  const ordered = orderDeriveRules(rules);
  const working: Scope = structuredClone(scope);
  for (const rule of ordered) {
    if (rule.deprecated) continue;
    if (rule.codeSet && opts.codeSets && !opts.codeSets.includes(rule.codeSet)) continue;
    if (rule.when && !truthy(evaluate(rule.when, working))) continue;
    if (rule.assert !== undefined && !truthy(evaluate(rule.assert, working))) {
      res.findings.push({ ruleId: rule.id, severity: rule.severity ?? 'warning', message: rule.message ?? { en: rule.id } });
    }
    if (rule.derive) {
      for (const [target, expr] of Object.entries(rule.derive)) {
        const v = evaluate(expr, working);
        res.derived[target] = v;
        setPath(working, target, v);
      }
    }
    if (rule.defaults) {
      for (const [target, v] of Object.entries(rule.defaults)) {
        if (opts.userSet?.has(target)) continue;
        if (getPath(working, target) !== undefined && opts.userSet === undefined) continue;
        res.defaults[target] = v;
      }
    }
    if (rule.allow) {
      for (const [prop, values] of Object.entries(rule.allow)) res.allowed[prop] = values;
    }
  }
  return res;
}

function setPath(obj: Scope, path: string, v: unknown): void {
  if (!isSafePath(path)) return; // checkRuleSyntax reports these; never write through a prototype
  const keys = path.split('.');
  let cur = obj as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) {
    if (!Object.hasOwn(cur, k) || typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]!] = v;
}

export class RuleCycleError extends Error {
  readonly cycle: string[];
  constructor(cycle: string[]) {
    super(`Derive rules form a cycle: ${cycle.join(' -> ')}`);
    this.cycle = cycle;
  }
}

/** Topologically order derive rules so that inputs are derived before they are read; detects cycles. */
export function orderDeriveRules(rules: Rule[]): Rule[] {
  const producers = new Map<string, Rule>();
  for (const r of rules) for (const t of Object.keys(r.derive ?? {})) producers.set(t, r);
  const deps = new Map<Rule, Set<Rule>>();
  for (const r of rules) {
    const set = new Set<Rule>();
    for (const expr of Object.values(r.derive ?? {})) {
      for (const v of freeVariables(expr)) {
        for (const [target, p] of producers) {
          if (p !== r && (v === target || v.startsWith(target + '.') || target.startsWith(v + '.'))) set.add(p);
        }
        const self = producers.get(v);
        if (self === r) throw new RuleCycleError([r.id, r.id]);
      }
    }
    deps.set(r, set);
  }
  const out: Rule[] = [];
  const state = new Map<Rule, 1 | 2>();
  const visit = (r: Rule, stack: Rule[]): void => {
    const s = state.get(r);
    if (s === 2) return;
    if (s === 1) {
      const idx = stack.indexOf(r);
      throw new RuleCycleError([...stack.slice(idx), r].map((x) => x.id));
    }
    state.set(r, 1);
    for (const d of deps.get(r) ?? []) visit(d, [...stack, r]);
    state.set(r, 2);
    out.push(r);
  };
  for (const r of rules) visit(r, []);
  return out;
}

/** Static checks used by the catalog validator. Returns error messages (empty = ok). */
export function checkRuleSyntax(rule: Rule): string[] {
  const errs: string[] = [];
  const tryParse = (label: string, src: string | undefined) => {
    if (src === undefined) return;
    try { parseExpr(src); } catch (e) { errs.push(`${label}: ${(e as Error).message}`); }
  };
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(rule.id)) errs.push(`id "${rule.id}" must be lowercase dotted`);
  tryParse('when', rule.when);
  tryParse('assert', rule.assert);
  for (const [k, v] of Object.entries(rule.derive ?? {})) {
    if (!isSafePath(k)) errs.push(`derive target "${k}" is not a valid property path`);
    tryParse(`derive.${k}`, v);
  }
  for (const k of Object.keys(rule.defaults ?? {})) if (!isSafePath(k)) errs.push(`defaults target "${k}" is not a valid property path`);
  if (!rule.assert && !rule.derive && !rule.defaults && !rule.allow) errs.push('rule needs one of assert / derive / defaults / allow');
  if (rule.assert && !rule.message) errs.push('assert rules need a message');
  return errs;
}

/** YAML rule test case (plan 17.4): input scope -> expected outcome. */
export interface RuleTestCase {
  name: string;
  rule: string;
  input: Scope;
  expect: { pass?: boolean; derived?: Record<string, Value>; defaults?: Record<string, Value>; allowed?: Record<string, Value[]> };
}

export function runRuleTest(rules: Rule[], tc: RuleTestCase): string | null {
  const rule = rules.find((r) => r.id === tc.rule);
  if (!rule) return `${tc.name}: unknown rule ${tc.rule}`;
  const r = evaluateRules([rule], tc.input);
  if (tc.expect.pass !== undefined) {
    const passed = r.findings.length === 0;
    if (passed !== tc.expect.pass) return `${tc.name}: expected ${tc.expect.pass ? 'pass' : 'finding'}, got ${passed ? 'pass' : 'finding'}`;
  }
  for (const [k, v] of Object.entries(tc.expect.derived ?? {})) {
    const got = r.derived[k];
    if (typeof v === 'number' && typeof got === 'number' ? Math.abs(v - got) > 1e-6 : JSON.stringify(got) !== JSON.stringify(v)) {
      return `${tc.name}: derived ${k} expected ${JSON.stringify(v)}, got ${JSON.stringify(got)}`;
    }
  }
  for (const [k, v] of Object.entries(tc.expect.defaults ?? {})) {
    if (JSON.stringify(r.defaults[k]) !== JSON.stringify(v)) return `${tc.name}: default ${k} expected ${JSON.stringify(v)}, got ${JSON.stringify(r.defaults[k])}`;
  }
  for (const [k, v] of Object.entries(tc.expect.allowed ?? {})) {
    if (JSON.stringify(r.allowed[k]) !== JSON.stringify(v)) return `${tc.name}: allowed ${k} mismatch`;
  }
  return null;
}
