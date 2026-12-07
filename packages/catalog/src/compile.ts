import { existsSync, readFileSync } from 'node:fs';
import type { z } from 'zod';
import { checkRuleSyntax, orderDeriveRules, runRuleTest, RuleCycleError, type Rule, type RuleTestCase } from '@hc/rules-engine';
import {
  AssemblyDef, ClassDef, MaterialDef, PatternDef, RegionDef, RuleFileDef, RuleTestFileDef, REQUIRED_SOURCE_PREFIXES,
  enumValueId,
} from './format.ts';
import { loadCatalogSources, type Diagnostic, type SourceItem } from './load.ts';

export const CATALOG_FORMAT = 1;

export interface CompiledCatalog {
  format: number;
  version: string;
  classes: Record<string, z.infer<typeof ClassDef>>;
  materials: Record<string, z.infer<typeof MaterialDef>>;
  assemblies: Record<string, z.infer<typeof AssemblyDef>>;
  patterns: Record<string, z.infer<typeof PatternDef>>;
  regions: Record<string, z.infer<typeof RegionDef>>;
  rules: Rule[];
  archetypes: Record<string, unknown>;
  stats: Record<string, number>;
}

export interface CompileResult {
  catalog: CompiledCatalog;
  diagnostics: Diagnostic[];
  lock: Record<string, number>;
}

export { enumValueId } from './format.ts';

export interface CompileOptions {
  version?: string;
  /** Previous lock: id -> version. Entries may never disappear or go down in version. */
  lock?: Record<string, number>;
}

export function compileCatalog(root: string, opts: CompileOptions = {}): CompileResult {
  const { items, diagnostics } = loadCatalogSources(root);
  const out: CompiledCatalog = {
    format: CATALOG_FORMAT, version: opts.version ?? '0.0.0',
    classes: {}, materials: {}, assemblies: {}, patterns: {}, regions: {}, rules: [], archetypes: {}, stats: {},
  };
  const where = new Map<string, { item: SourceItem }>();
  const diag = (item: SourceItem, path: readonly PropertyKey[], message: string, severity: 'error' | 'warning' = 'error') => {
    const p = item.locate(path);
    diagnostics.push({ file: item.file, line: p.line, col: p.col, message, severity });
  };
  const register = (item: SourceItem, id: string) => {
    const prev = where.get(id);
    if (prev) { diag(item, ['id'], `duplicate id "${id}" (first defined in ${prev.item.file})`); return false; }
    where.set(id, { item });
    return true;
  };
  const ruleTests: { item: SourceItem; tests: RuleTestCase[] }[] = [];
  const ruleOrigins = new Map<string, SourceItem>();

  for (const item of items) {
    const schema = { class: ClassDef, material: MaterialDef, assembly: AssemblyDef, pattern: PatternDef, region: RegionDef, rules: RuleFileDef, 'rule-tests': RuleTestFileDef, archetype: null }[item.kind];
    if (schema === null) {
      const d = item.data as { id?: string };
      if (typeof d?.id === 'string' && register(item, `archetype.${d.id}`)) out.archetypes[d.id] = item.data;
      continue;
    }
    const parsed = schema.safeParse(item.data);
    if (!parsed.success) {
      for (const iss of parsed.error.issues) diag(item, iss.path, `${iss.path.join('.') || '(root)'}: ${iss.message}`);
      continue;
    }
    const data = parsed.data as Record<string, unknown>;
    switch (item.kind) {
      case 'class': {
        const c = data as z.infer<typeof ClassDef>;
        if (register(item, c.id)) out.classes[c.id] = c;
        break;
      }
      case 'material': { const m = data as z.infer<typeof MaterialDef>; if (register(item, m.id)) out.materials[m.id] = m; break; }
      case 'assembly': { const a = data as z.infer<typeof AssemblyDef>; if (register(item, a.id)) out.assemblies[a.id] = a; break; }
      case 'pattern': { const p = data as z.infer<typeof PatternDef>; if (register(item, p.id)) out.patterns[p.id] = p; break; }
      case 'region': { const r = data as z.infer<typeof RegionDef>; if (register(item, `region.${r.id}`)) out.regions[r.id] = r; break; }
      case 'rules': {
        (data as z.infer<typeof RuleFileDef>).rules.forEach((r, i) => {
          if (ruleOrigins.has(r.id)) { diag(item, ['rules', i, 'id'], `duplicate rule id "${r.id}"`); return; }
          ruleOrigins.set(r.id, item);
          const rule = toRule(r);
          for (const e of checkRuleSyntax(rule)) diag(item, ['rules', i], `rule ${r.id}: ${e}`);
          out.rules.push(rule);
        });
        break;
      }
      case 'rule-tests': ruleTests.push({ item, tests: (data as z.infer<typeof RuleTestFileDef>).tests as RuleTestCase[] }); break;
    }
  }

  // ---- class-level semantic checks ----
  const classIds = Object.keys(out.classes);
  for (const c of Object.values(out.classes)) {
    const item = where.get(c.id)!.item;
    if (c.parentClass && !out.classes[c.parentClass]) diag(item, ['parentClass'], `unknown parentClass "${c.parentClass}"`);
    if (c.replacedBy && !out.classes[c.replacedBy]) diag(item, ['replacedBy'], `unknown replacedBy "${c.replacedBy}"`);
    if (!c.sources.some((s) => REQUIRED_SOURCE_PREFIXES.some((p) => s === p || s.startsWith(p + ':')))) {
      diag(item, ['sources'], `class needs at least one source from ${REQUIRED_SOURCE_PREFIXES.join(' / ')}`);
    }
    for (const [name, p] of Object.entries(c.props)) {
      const at = ['props', name];
      if (p.visibleIf) {
        const errs = checkRuleSyntax({ id: 'x', scope: 'x', assert: p.visibleIf, message: { en: 'x' } });
        for (const e of errs) diag(item, [...at, 'visibleIf'], `visibleIf: ${e.replace(/^assert: /, '')}`);
      }
      if (p.type === 'enum') {
        const ids = p.values.map(enumValueId);
        const dup = ids.find((v, i) => ids.indexOf(v) !== i);
        if (dup !== undefined) diag(item, [...at, 'values'], `duplicate enum value "${dup}"`);
        if (p.default !== undefined && !ids.includes(String(p.default))) diag(item, [...at, 'default'], `default "${p.default}" is not one of the values`);
        for (const kind of ['regionDefaults', 'periodDefaults'] as const) {
          for (const [key, v] of Object.entries(p[kind] ?? {})) {
            if (!ids.includes(String(v))) diag(item, [...at, kind, key], `${kind === 'regionDefaults' ? 'region' : 'period'} default "${String(v)}" is not one of the values`);
          }
        }
        p.values.forEach((v, vi) => {
          if (typeof v === 'object' && v.material && !out.materials[v.material]) diag(item, [...at, 'values', vi, 'material'], `unknown material "${v.material}"`);
        });
      }
      if (p.type === 'mm' || p.type === 'deg' || p.type === 'int' || p.type === 'number') {
        if (p.min > p.max) diag(item, [...at, 'min'], `min ${p.min} > max ${p.max}`);
        if (p.default !== undefined && (p.default < p.min || p.default > p.max)) diag(item, [...at, 'default'], `default ${p.default} outside [${p.min}, ${p.max}]`);
        for (const kind of ['regionDefaults', 'periodDefaults'] as const) {
          for (const [key, v] of Object.entries(p[kind] ?? {})) {
            if (typeof v !== 'number' || v < p.min || v > p.max) diag(item, [...at, kind, key], `${kind === 'regionDefaults' ? 'region' : 'period'} default ${String(v)} outside [${p.min}, ${p.max}]`);
          }
        }
      }
      if (p.type === 'ref' && !classIds.some((id) => id === p.classPrefix || id.startsWith(p.classPrefix + '.'))) {
        diag(item, [...at, 'classPrefix'], `no class matches prefix "${p.classPrefix}"`);
      }
      if (p.type === 'material' && p.default && !out.materials[p.default]) diag(item, [...at, 'default'], `unknown material "${p.default}"`);
    }
    c.rules.forEach((r, i) => {
      const rule = toRule({ ...r, id: r.id ?? `${c.id}.rule-${i}`, scope: r.scope ?? c.id });
      for (const e of checkRuleSyntax(rule)) diag(item, ['rules', i], e);
      for (const [prop, values] of Object.entries(r.set ?? {})) {
        const def = c.props[prop];
        if (!def) { diag(item, ['rules', i, 'set', prop], `rule sets unknown prop "${prop}"`); continue; }
        if (def.type !== 'enum') { diag(item, ['rules', i, 'set', prop], `"set" only works on enum props; "${prop}" is ${def.type}`); continue; }
        const ids = def.values.map(enumValueId);
        values.forEach((v, vi) => { if (!ids.includes(String(v))) diag(item, ['rules', i, 'set', prop, vi], `"${String(v)}" is not a value of "${prop}"`); });
      }
      out.rules.push(rule);
    });
  }

  // ---- assemblies ----
  for (const a of Object.values(out.assemblies)) {
    const item = where.get(a.id)!.item;
    a.layers.forEach((l, i) => { if (!out.materials[l.material]) diag(item, ['layers', i, 'material'], `unknown material "${l.material}"`); });
    if (a.layers.filter((l) => l.isCore).length > 1) diag(item, ['layers'], 'at most one layer may be isCore');
    if (a.layers.reduce((s, l) => s + l.thickness, 0) <= 0) diag(item, ['layers'], 'assembly has zero total thickness');
    if (a.system && !out.classes[a.system] && !classIds.some((id) => id.startsWith(a.system + '.'))) diag(item, ['system'], `unknown system class "${a.system}"`);
  }

  // ---- rules: cycles and tests (17.3, 17.4) ----
  try { orderDeriveRules(out.rules); } catch (e) {
    if (e instanceof RuleCycleError) {
      const origin = ruleOrigins.get(e.cycle[0]!) ?? items[0]!;
      diag(origin, [], e.message);
    } else throw e;
  }
  const covered = new Map<string, { pos: number; neg: number; other: number }>();
  for (const { item, tests } of ruleTests) {
    tests.forEach((tc, i) => {
      const err = runRuleTest(out.rules, tc);
      if (err) diag(item, ['tests', i], `rule test failed: ${err}`);
      const c = covered.get(tc.rule) ?? { pos: 0, neg: 0, other: 0 };
      if (tc.expect.pass === true) c.pos++; else if (tc.expect.pass === false) c.neg++; else c.other++;
      covered.set(tc.rule, c);
    });
  }
  for (const [id, item] of ruleOrigins) {
    const rule = out.rules.find((r) => r.id === id)!;
    const c = covered.get(id);
    if (rule.assert !== undefined) {
      if (!c || c.pos < 1 || c.neg < 1) diag(item, [], `rule ${id} needs at least one passing and one failing test case`);
    } else if (!c) diag(item, [], `rule ${id} needs at least one test case`);
  }

  // ---- regions ----
  for (const r of Object.values(out.regions)) {
    const item = where.get(`region.${r.id}`)!.item;
    r.archetypes.forEach((a, i) => { if (!out.archetypes[a]) diag(item, ['archetypes', i], `unknown archetype "${a}"`, 'warning'); });
  }

  // ---- lock: catalog entries are never deleted, only deprecated ----
  const lock: Record<string, number> = {};
  for (const [id, v] of Object.entries({ ...out.classes, ...out.materials, ...out.assemblies, ...out.patterns })) lock[id] = (v as { version: number }).version;
  for (const [id, ver] of Object.entries(opts.lock ?? {})) {
    if (!(id in lock)) diagnostics.push({ file: 'catalog.lock.json', line: 1, col: 1, severity: 'error', message: `"${id}" was removed; catalog entries must be marked deprecated, never deleted` });
    else if (lock[id]! < ver) diagnostics.push({ file: 'catalog.lock.json', line: 1, col: 1, severity: 'error', message: `"${id}" version went down from ${ver} to ${lock[id]}` });
  }

  out.rules.sort((a, b) => a.id.localeCompare(b.id));
  out.stats = {
    classes: Object.keys(out.classes).length,
    enumValues: Object.values(out.classes).reduce((s, c) => s + Object.values(c.props).reduce((t, p) => t + (p.type === 'enum' ? p.values.length : 0), 0), 0),
    materials: Object.keys(out.materials).length,
    assemblies: Object.keys(out.assemblies).length,
    patterns: Object.keys(out.patterns).length,
    rules: out.rules.length,
    archetypes: Object.keys(out.archetypes).length,
  };
  diagnostics.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.col - b.col);
  return { catalog: sortKeys(out) as CompiledCatalog, diagnostics, lock: sortKeys(lock) as Record<string, number> };
}

function toRule(r: { id: string; scope: string } & Record<string, unknown>): Rule {
  const { set, ...rest } = r as Record<string, unknown> & { set?: Record<string, (string | number)[]> };
  const rule = { ...rest } as unknown as Rule;
  if (set) { rule.allow = set; rule.kind = rule.kind ?? 'allowedIf'; }
  return rule;
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  }
  return v;
}

export function readLock(path: string): Record<string, number> | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, number>) : undefined;
}
