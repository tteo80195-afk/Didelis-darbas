import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileCatalog, createResolver, formatDiagnostic, getClass, visibleProps, allowedValues, propDefault } from '../src/index.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

function fixture(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'hc-catalog-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const baseClass = `id: thing
version: 1
level: element
label: { lt: Daiktas, en: Thing }
priority: P0
periods: [all]
props:
  kind:
    type: enum
    values: [a, b, c]
    default: a
  size: { type: mm, min: 100, max: 1000, default: 500 }
  extra: { type: bool, default: false, visibleIf: "kind == 'b'" }
rules:
  - when: "kind == 'c'"
    set: { kind: [c] }
sources: [aruodas, din276:334]
`;

const errorsOf = (dir: string, lock?: Record<string, number>) => compileCatalog(dir, { lock }).diagnostics.filter((d) => d.severity === 'error');

describe('the real catalog', () => {
  const lock = JSON.parse(readFileSync(join(root, 'catalog.lock.json'), 'utf8')) as Record<string, number>;
  const res = compileCatalog(root, { lock });

  it('compiles without errors and never loses a locked entry', () => {
    expect(res.diagnostics.filter((d) => d.severity === 'error').map(formatDiagnostic)).toEqual([]);
  });

  it('meets the stage-0 size targets', () => {
    expect(res.catalog.stats.classes).toBeGreaterThanOrEqual(20);
    expect(res.catalog.stats.materials).toBeGreaterThanOrEqual(100);
    expect(res.catalog.stats.assemblies).toBeGreaterThanOrEqual(30);
  });

  it('every class has a mandatory source and a period tag', () => {
    for (const c of Object.values(res.catalog.classes)) {
      expect(c.sources.some((s) => /^(aruodas|din276|masterformat|uniclass)/.test(s)), c.id).toBe(true);
      expect(c.periods.length, c.id).toBeGreaterThan(0);
    }
  });

  it('every wall assembly has exactly one core layer and known materials', () => {
    for (const a of Object.values(res.catalog.assemblies)) {
      if (a.appliesTo.some((k) => k.startsWith('wall'))) expect(a.layers.filter((l) => l.isCore).length, a.id).toBe(1);
      for (const l of a.layers) expect(res.catalog.materials[l.material], `${a.id}: ${l.material}`).toBeDefined();
    }
  });

  it('resolver returns assembly layers and enum materials', () => {
    const r = createResolver(res.catalog);
    const layers = r.assemblyLayers('assembly.wall.silicate-brick-510@1')!;
    expect(layers.map((l) => [l.role, l.thickness])).toEqual([['structure', 510], ['finish-int', 20]]);
    expect(layers[0]!.isCore).toBe(true);
    expect(r.assemblyLayers('assembly.wall.nope@1')).toBeUndefined();
    expect(r.enumMaterial('roof.covering@1', 'type', 'asbestos-corrugated')).toBe('material.roof.asbestos-slate-grey');
    expect(r.enumMaterial('roof.covering@1', 'type', 'nope')).toBeUndefined();
  });

  it('build output is deterministic', () => {
    expect(JSON.stringify(compileCatalog(root).catalog)).toBe(JSON.stringify(compileCatalog(root).catalog));
  });
});

describe('validator diagnostics point at the right line', () => {
  it('accepts a minimal valid class', () => {
    expect(errorsOf(fixture({ 'classes/thing.yaml': baseClass }))).toEqual([]);
  });

  it('missing mandatory source', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('sources: [aruodas, din276:334]', 'sources: [plan:1]') }));
    expect(errs).toHaveLength(1);
    expect(errs[0]!.message).toMatch(/aruodas|din276|masterformat|uniclass/);
    expect(errs[0]!.line).toBe(17);
  });

  it('enum default not among values', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('default: a', 'default: z') }));
    expect(errs).toHaveLength(1);
    expect(errs[0]!.line).toBe(11);
    expect(errs[0]!.file).toBe('classes/thing.yaml');
  });

  it('number default outside range', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('default: 500', 'default: 5000') }));
    expect(errs).toHaveLength(1);
    expect(errs[0]!.line).toBe(12);
  });

  it('schema error (unknown key) is located', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('priority: P0', 'priority: P0\ncolour: red') }));
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.line === 1 || e.line === 6)).toBe(true);
  });

  it('YAML syntax error has a line', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('periods: [all]', 'periods: [all') }));
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]!.line).toBeGreaterThan(1);
  });

  it('unknown parent class', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace('level: element', 'level: element\nparentClass: nothing') }));
    expect(errs).toHaveLength(1);
    expect(errs[0]!.line).toBe(4);
    expect(errs[0]!.message).toMatch(/nothing/);
  });

  it('duplicate id', () => {
    const errs = errorsOf(fixture({ 'classes/a.yaml': baseClass, 'classes/b.yaml': baseClass }));
    expect(errs.some((e) => /duplicate/.test(e.message) && e.file === 'classes/b.yaml' && e.line === 1)).toBe(true);
  });

  it('bad rule expression', () => {
    const errs = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace(`when: "kind == 'c'"`, `when: "kind == == 'c'"`) }));
    expect(errs).toHaveLength(1);
    expect(errs[0]!.line).toBe(15);
  });

  it('assembly with unknown material and two cores', () => {
    const errs = errorsOf(fixture({
      'materials/m.yaml': `materials:
  - id: material.x.a
    version: 1
    label: { lt: A, en: A }
    category: x
    periods: [all]
    pbr: { baseColor: "#aaaaaa", roughness: 0.5 }
`,
      'assemblies/a.yaml': `id: assembly.wall.test
version: 1
label: { lt: T, en: T }
appliesTo: [wall-ext]
periods: [all]
layers:
  - { role: structure, material: material.x.a, thickness: 200, isCore: true }
  - { role: structure, material: material.x.missing, thickness: 100, isCore: true }
sources: [aruodas]
`,
    }));
    expect(errs.map((e) => `${e.line}: ${e.message}`)).toEqual(['7: at most one layer may be isCore', '8: unknown material "material.x.missing"']);
  });

  it('lock: deleting or downgrading an entry is an error', () => {
    const dir = fixture({ 'classes/thing.yaml': baseClass });
    expect(errorsOf(dir, { thing: 1 })).toEqual([]);
    expect(errorsOf(dir, { thing: 2 })[0]!.message).toMatch(/went down/);
    expect(errorsOf(dir, { thing: 1, gone: 1 })[0]!.message).toMatch(/removed/);
  });

  it('rule tests run and failing expectations are reported', () => {
    const rules = `rules:
  - id: r.min
    scope: x
    kind: codeCheck
    assert: "v >= 10"
    severity: warning
    message: { en: too small }
`;
    const ok = fixture({ 'rules/r.yaml': rules, 'rules/r.test.yaml': `tests:
  - { name: big, rule: r.min, input: { v: 20 }, expect: { pass: true } }
  - { name: small, rule: r.min, input: { v: 2 }, expect: { pass: false } }
` });
    expect(errorsOf(ok)).toEqual([]);
    const bad = fixture({ 'rules/r.yaml': rules, 'rules/r.test.yaml': `tests:
  - { name: big, rule: r.min, input: { v: 20 }, expect: { pass: true } }
  - { name: small, rule: r.min, input: { v: 2 }, expect: { pass: true } }
` });
    const errs = errorsOf(bad);
    const failed = errs.find((e) => e.file === 'rules/r.test.yaml')!;
    expect(failed.line).toBe(3);
    expect(failed.message).toMatch(/small/);
    const untested = fixture({ 'rules/r.yaml': rules });
    expect(errorsOf(untested).length + compileCatalog(untested).diagnostics.filter((d) => d.severity === 'warning').length).toBeGreaterThan(0);
  });
});

describe('review regressions: values the compiler used to accept silently', () => {
  it('rule `set` values must be enum values of an enum prop', () => {
    const bad = baseClass.replace("    set: { kind: [c] }", "    set: { kind: [a, zz] }");
    const errs = errorsOf(fixture({ 'classes/thing.yaml': bad }));
    expect(errs.map((e) => e.message)).toEqual(['"zz" is not a value of "kind"']);
    const onNumber = errorsOf(fixture({ 'classes/thing.yaml': baseClass }));
    expect(onNumber.map((e) => e.message)).toEqual([]);
    const nonEnum = errorsOf(fixture({ 'classes/thing.yaml': baseClass.replace("    set: { kind: [c] }", "    set: { size: [100] }") }));
    expect(nonEnum[0]!.message).toMatch(/only works on enum props/);
  });
  it('region and period defaults are range- and value-checked', () => {
    const num = baseClass.replace('default: 500 }', 'default: 500, regionDefaults: { LT: 1999 }, periodDefaults: { 2010+: 50 } }');
    expect(errorsOf(fixture({ 'classes/thing.yaml': num })).map((e) => e.message)).toEqual(['region default 1999 outside [100, 1000]', 'period default 50 outside [100, 1000]']);
    const en = baseClass.replace('    default: a', '    default: a\n    periodDefaults: { pre1940: q }');
    expect(errorsOf(fixture({ 'classes/thing.yaml': en })).map((e) => e.message)).toEqual(['period default "q" is not one of the values']);
  });
});

describe('queries', () => {
  const cat = compileCatalog(fixture({ 'classes/thing.yaml': baseClass })).catalog;
  const c = getClass(cat, 'thing@1')!;
  it('visibleIf hides props', () => {
    expect(visibleProps(c, { kind: 'a' }).map(([k]) => k).sort()).toEqual(['kind', 'size']);
    expect(visibleProps(c, { kind: 'b' }).map(([k]) => k).sort()).toEqual(['extra', 'kind', 'size']);
  });
  it('set rules narrow allowed values', () => {
    expect(allowedValues(c, 'kind', {})).toEqual(['a', 'b', 'c']);
  });
  it('region defaults win over plain defaults', () => {
    const real = compileCatalog(root).catalog;
    const op = getClass(real, 'window@1')!.props.operation!;
    expect(propDefault(op, 'US')).toBe('double-hung');
    expect(propDefault(op, 'LT')).toBe('tilt-turn');
    expect(propDefault(op)).toBe('tilt-turn');
  });
});
