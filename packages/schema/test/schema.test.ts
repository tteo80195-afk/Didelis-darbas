import { describe, expect, it } from 'vitest';
import {
  CatalogRef, ColorValue, Condition, Element, Polygon, Project, RoofSpec, Zone, ZoneShape,
  SCHEMA_VERSION, migrateProject, validateProject, projectJsonSchema, MigrationError,
} from '../src/index.ts';
import { makeProject } from './fixtures.ts';

const clone = <T>(v: T): T => structuredClone(v);

describe('primitives', () => {
  it('accepts valid catalog refs', () => {
    for (const r of ['window.frame.pvc@3', 'roof.covering.tile.clay.s@1', 'a@0', 'site.water-nearby.lake@12']) {
      expect(CatalogRef.safeParse(r).success, r).toBe(true);
    }
  });
  it('rejects malformed catalog refs', () => {
    for (const r of ['window.frame', 'Window.Frame@1', '@1', 'a..b@1', 'a.b@x', 'a b@1']) {
      expect(CatalogRef.safeParse(r).success, r).toBe(false);
    }
  });
  it('requires at least 3 polygon points', () => {
    expect(Polygon.safeParse([{ x: 0, y: 0 }, { x: 1, y: 0 }]).success).toBe(false);
    expect(Polygon.safeParse([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]).success).toBe(true);
  });
  it('validates colour systems', () => {
    expect(ColorValue.safeParse({ system: 'RAL', code: '7016', finish: 'matte' }).success).toBe(true);
    expect(ColorValue.safeParse({ system: 'PANTONE', code: '1' }).success).toBe(false);
  });
  it('bounds condition effects to 0..1', () => {
    const base = { age: 'new', maintenance: 'pristine', completion: 'finished' };
    expect(Condition.safeParse({ ...base, effects: { moss: 0.4 } }).success).toBe(true);
    expect(Condition.safeParse({ ...base, effects: { moss: 1.4 } }).success).toBe(false);
  });
});

describe('zones', () => {
  it('parses every zone shape kind', () => {
    const shapes = [
      { kind: 'whole' }, { kind: 'storey-band', storeyId: 'S0' }, { kind: 'height-band', from: 0, to: 600 },
      { kind: 'gable' }, { kind: 'polygon', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] },
      { kind: 'around-openings', margin: 120 }, { kind: 'element-face', elementId: 'W1', face: 'ext' },
    ];
    for (const s of shapes) expect(ZoneShape.safeParse(s).success, s.kind).toBe(true);
  });
  it('rejects unknown zone kinds', () => {
    expect(ZoneShape.safeParse({ kind: 'circle', r: 5 }).success).toBe(false);
  });
  it('defaults finish props to an empty object', () => {
    const z = Zone.parse({ id: 'Z1', shape: { kind: 'whole' }, finish: { finishClass: 'facade.finish.render@1' }, priority: 0 });
    expect(z.finish.props).toEqual({});
  });
  it('accepts a brick pattern with mixed colours', () => {
    const z = Zone.safeParse({
      id: 'Z2', priority: 1, shape: { kind: 'height-band', from: 0, to: 600 },
      finish: {
        finishClass: 'facade.finish.brick@1', props: { variant: 'clinker' },
        pattern: { patternId: 'pattern.brick.flemish@1', unitSize: { w: 250, h: 65, d: 120 },
          joint: { width: 10, colorRef: { system: 'RAL', code: '7016' }, profile: 'facade.brick.joint-profile@1' },
          mixRatio: { red: 0.7, brown: 0.3 } },
      },
    });
    expect(z.success).toBe(true);
  });
});

describe('elements and roofs', () => {
  it('parses a wall element with defaults', () => {
    const el = Element.parse(makeProject().variants[0]!.buildings[0]!.elements[0]);
    expect(el.geometry.type).toBe('wall');
    if (el.geometry.type === 'wall') expect(el.geometry.axisRef).toBe('core-center');
    expect(el.components).toEqual({});
  });
  it('rejects unknown element kinds', () => {
    const el = clone(makeProject().variants[0]!.buildings[0]!.elements[0]) as Record<string, unknown>;
    el.kind = 'spaceship';
    expect(Element.safeParse(el).success).toBe(false);
  });
  it('rejects negative opening sizes', () => {
    const el = clone(makeProject().variants[0]!.buildings[0]!.elements[1]) as { geometry: { width: number } };
    el.geometry.width = -10;
    expect(Element.safeParse(el).success).toBe(false);
  });
  it('fills roof defaults', () => {
    const r = RoofSpec.parse({ shape: 'hip', pitchDeg: 30 });
    expect(r.eaveOverhang).toBe(400);
    expect(r.vergeOverhang).toBe(300);
    expect(r.thickness).toBe(300);
  });
  it('rejects roof pitch above 75 degrees', () => {
    expect(RoofSpec.safeParse({ shape: 'gable', pitchDeg: 80 }).success).toBe(false);
  });
  it('accepts mansard parameters', () => {
    expect(RoofSpec.safeParse({ shape: 'mansard', pitchDeg: 65, mansard: { breakHeight: 2200, upperSlopeDeg: 25 } }).success).toBe(true);
  });
  it('accepts per-edge slope profiles (half-hip)', () => {
    const r = RoofSpec.safeParse({
      shape: 'custom', pitchDeg: 45,
      edges: [
        { profile: [{ fromHeight: 0, slopeDeg: 45 }] },
        { profile: [{ fromHeight: 0, slopeDeg: 90 }, { fromHeight: 2500, slopeDeg: 45 }] },
      ],
    });
    expect(r.success).toBe(true);
  });
});

describe('project validation', () => {
  it('accepts the fixture project', () => {
    const r = validateProject(makeProject());
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it('round-trips through JSON unchanged', () => {
    const r1 = validateProject(makeProject());
    const r2 = validateProject(JSON.parse(JSON.stringify(r1.project)));
    expect(r2.project).toEqual(r1.project);
  });
  it('reports structural errors with paths', () => {
    const p = clone(makeProject()) as unknown as { region: string };
    p.region = 'FR';
    const r = validateProject(p);
    expect(r.ok).toBe(false);
    expect(r.issues[0]!.path).toBe('region');
  });
  it('detects unknown active variant', () => {
    const p = makeProject();
    p.activeVariantId = 'Z';
    expect(validateProject(p).issues.some((i) => i.path === 'activeVariantId')).toBe(true);
  });
  it('detects duplicate element ids', () => {
    const p = makeProject();
    const els = p.variants[0]!.buildings[0]!.elements;
    els.push(clone(els[0]!));
    expect(validateProject(p).issues.some((i) => i.message.includes('Duplicate element id'))).toBe(true);
  });
  it('detects openings without a valid host', () => {
    const p = makeProject();
    p.variants[0]!.buildings[0]!.elements[1]!.host = 'NOPE';
    expect(validateProject(p).ok).toBe(false);
  });
  it('detects openings that exceed the host wall', () => {
    const p = makeProject();
    const g = p.variants[0]!.buildings[0]!.elements[1]!.geometry as { offset: number };
    g.offset = 9800;
    expect(validateProject(p).issues.some((i) => i.message.includes('exceeds host wall'))).toBe(true);
  });
  it('detects walls on unknown storeys', () => {
    const p = makeProject();
    (p.variants[0]!.buildings[0]!.elements[0]!.geometry as { storeyId: string }).storeyId = 'S9';
    expect(validateProject(p).ok).toBe(false);
  });
  it('detects walls without an assembly', () => {
    const p = makeProject();
    delete p.variants[0]!.buildings[0]!.elements[0]!.assembly;
    expect(validateProject(p).issues.some((i) => i.message === 'Wall needs an assembly')).toBe(true);
  });
  it('warns (not errors) about storey gaps', () => {
    const p = makeProject();
    p.variants[0]!.buildings[0]!.storeys[1]!.elevation = 3100;
    const r = validateProject(p);
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.severity === 'warning')).toBe(true);
  });
  it('requires per-edge specs for custom roofs', () => {
    const p = makeProject();
    p.variants[0]!.buildings[0]!.volumes[0]!.roof = { shape: 'custom', pitchDeg: 30 };
    expect(validateProject(p).ok).toBe(false);
  });
  it('validates variant parent links', () => {
    const p = makeProject();
    p.variants.push({ ...clone(p.variants[0]!), id: 'B', name: 'Renovacija', parentId: 'A' });
    expect(validateProject(p).ok).toBe(true);
    p.variants[1]!.parentId = 'X';
    expect(validateProject(p).ok).toBe(false);
  });
  it('rejects a non-object document', () => {
    expect(validateProject('hello').ok).toBe(false);
    expect(validateProject([]).ok).toBe(false);
  });
});

describe('versioning', () => {
  it('current schema version is 1', () => {
    expect(SCHEMA_VERSION).toBe(1);
  });
  it('migrates a v0 draft with a single `variant`', () => {
    const v1 = makeProject();
    const { variants, activeVariantId: _a, ...rest } = v1;
    const v0 = { ...rest, schemaVersion: 0, variant: variants[0] };
    const migrated = migrateProject(v0);
    expect(migrated.schemaVersion).toBe(1);
    expect(validateProject(migrated).ok).toBe(true);
  });
  it('refuses projects from the future', () => {
    expect(() => migrateProject({ ...makeProject(), schemaVersion: 99 })).toThrow(MigrationError);
  });
  it('treats a missing schemaVersion as v0', () => {
    const { schemaVersion: _s, ...rest } = makeProject();
    expect(migrateProject(rest).schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('JSON Schema', () => {
  const schema = projectJsonSchema();
  it('is draft 2020-12 with a versioned $id', () => {
    expect(String(schema.$schema)).toContain('2020-12');
    expect(schema.$id).toContain(`v${SCHEMA_VERSION}`);
  });
  it('lists the required root properties', () => {
    expect(schema.required).toEqual(expect.arrayContaining(['id', 'schemaVersion', 'region', 'variants', 'activeVariantId']));
  });
  it('encodes the region enum', () => {
    const props = schema.properties as Record<string, { enum?: string[] }>;
    expect(props.region!.enum).toEqual(['LT', 'DE', 'US', 'GENERIC']);
  });
  it('is serialisable', () => {
    expect(() => JSON.stringify(schema)).not.toThrow();
    expect(JSON.stringify(schema).length).toBeGreaterThan(5000);
  });
  it('Project parse equals schema-valid fixture', () => {
    expect(Project.safeParse(makeProject()).success).toBe(true);
  });
});

describe('review regressions', () => {
  it('a variant needs a building and a building needs a storey', () => {
    const noBuildings = makeProject();
    noBuildings.variants[0]!.buildings = [];
    expect(validateProject(noBuildings).ok).toBe(false);
    const noStoreys = makeProject();
    noStoreys.variants[0]!.buildings[0]!.storeys = [];
    expect(validateProject(noStoreys).ok).toBe(false);
  });
});
