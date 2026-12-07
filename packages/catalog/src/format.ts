import { z } from 'zod';

/** Period tags from plan 2.5: the first filter for templates and AI import. */
export const PERIODS = ['pre1940', '1940-1959', '1960-1992', '1993-2009', '2010+'] as const;
export const PeriodTag = z.enum([...PERIODS, 'all']);
export const RegionTag = z.enum(['LT', 'DE', 'US', 'GENERIC']);

export const ID_RE = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/;
export const CatalogId = z.string().regex(ID_RE, 'id must be lowercase dotted: "domain.element.component"');

export const I18n = z.object({ lt: z.string().min(1), en: z.string().min(1), de: z.string().min(1).optional() });

/** Accepted source prefixes. At least one *standard or evidence* source is mandatory (CLAUDE.md). */
export const SOURCE_PREFIXES = ['aruodas', 'din276', 'masterformat', 'uniclass', 'ifc', 'plan', 'nahb', 'irc', 'str'] as const;
export const REQUIRED_SOURCE_PREFIXES = ['aruodas', 'din276', 'masterformat', 'uniclass'] as const;
export const SourceRef = z.string().regex(
  new RegExp(`^(${SOURCE_PREFIXES.join('|')})(:.+)?$`),
  `source must start with one of: ${SOURCE_PREFIXES.join(', ')}`,
);

const EnumValueObj = z.object({
  id: z.string().min(1),
  label: I18n.partial().optional(),
  periods: z.array(PeriodTag).optional(),
  regions: z.array(RegionTag).optional(),
  material: CatalogId.optional(),
  sources: z.array(SourceRef).optional(),
  deprecated: z.boolean().optional(),
}).strict();
export const EnumValue = z.union([z.string().min(1), z.number(), EnumValueObj]);
export type EnumValue = z.infer<typeof EnumValue>;

export function enumValueId(v: EnumValue): string {
  return typeof v === 'object' ? v.id : String(v);
}

const propBase = {
  label: I18n.partial().optional(),
  visibleIf: z.string().optional(),
  regionDefaults: z.partialRecord(RegionTag, z.unknown()).optional(),
  periodDefaults: z.partialRecord(PeriodTag, z.unknown()).optional(),
  deprecated: z.boolean().optional(),
  unit: z.string().optional(),
};
export const PropDef = z.discriminatedUnion('type', [
  z.object({ type: z.literal('enum'), values: z.array(EnumValue).min(1), default: z.union([z.string(), z.number()]).optional(), multi: z.boolean().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('mm'), min: z.number(), max: z.number(), default: z.number().optional(), step: z.number().positive().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('deg'), min: z.number(), max: z.number(), default: z.number().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('int'), min: z.number().int(), max: z.number().int(), default: z.number().int().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('number'), min: z.number(), max: z.number(), default: z.number().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('bool'), default: z.boolean().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('color'), default: z.string().optional(), systems: z.array(z.enum(['RAL', 'NCS', 'RGB', 'MANUFACTURER', 'WOOD_STAIN'])).optional(), ...propBase }).strict(),
  z.object({ type: z.literal('material'), category: z.string().optional(), default: CatalogId.optional(), ...propBase }).strict(),
  z.object({ type: z.literal('ref'), classPrefix: CatalogId, default: z.string().optional(), ...propBase }).strict(),
  z.object({ type: z.literal('string'), default: z.string().optional(), ...propBase }).strict(),
]);
export type PropDef = z.infer<typeof PropDef>;

const RuleMessage = I18n.partial().refine((m) => Object.keys(m).length > 0, 'message needs at least one language');
export const RuleDef = z.object({
  id: CatalogId.optional(),
  scope: z.string().optional(),
  kind: z.enum(['visibleIf', 'allowedIf', 'defaultIf', 'derive', 'requires', 'codeCheck', 'physics', 'styleHint']).optional(),
  when: z.string().optional(),
  assert: z.string().optional(),
  severity: z.enum(['error', 'warning', 'info']).optional(),
  message: RuleMessage.optional(),
  derive: z.record(z.string(), z.string()).optional(),
  defaults: z.record(z.string(), z.unknown()).optional(),
  /** 6.6 short form: when X, the listed props may only take these values. */
  set: z.record(z.string(), z.array(z.union([z.string(), z.number()]))).optional(),
  codeSet: z.string().optional(),
  deprecated: z.boolean().optional(),
}).strict();
export type RuleDef = z.infer<typeof RuleDef>;

export const ClassDef = z.object({
  id: CatalogId,
  version: z.number().int().positive(),
  level: z.enum(['system', 'element', 'component', 'property', 'variant']),
  parentClass: CatalogId.optional(),
  ifc: z.string().optional(),
  elementKind: z.string().optional(),
  label: I18n,
  description: I18n.partial().optional(),
  priority: z.enum(['P0', 'P1', 'P2']).optional(),
  periods: z.array(PeriodTag).min(1),
  regions: z.array(RegionTag).optional(),
  props: z.record(z.string().regex(/^[a-z][a-zA-Z0-9]*$/, 'prop names are lowerCamelCase'), PropDef).default({}),
  rules: z.array(RuleDef).default([]),
  sources: z.array(SourceRef).min(1),
  deprecated: z.boolean().optional(),
  replacedBy: CatalogId.optional(),
  planSection: z.string().optional(),
}).strict();
export type ClassDef = z.infer<typeof ClassDef>;

export const MaterialDef = z.object({
  id: CatalogId.refine((s) => s.startsWith('material.'), 'material ids start with "material."'),
  version: z.number().int().positive(),
  label: I18n,
  category: z.string().regex(/^[a-z-]+(\/[a-z0-9-]+)*$/),
  periods: z.array(PeriodTag).min(1),
  regions: z.array(RegionTag).default(['GENERIC']),
  pbr: z.object({
    baseColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    roughness: z.number().min(0).max(1),
    metalness: z.number().min(0).max(1).default(0),
    opacity: z.number().min(0).max(1).optional(),
    albedo: z.string().optional(), normal: z.string().optional(), roughnessMap: z.string().optional(),
    ao: z.string().optional(), height: z.string().optional(),
    tileSizeMm: z.object({ w: z.number().positive(), h: z.number().positive() }).optional(),
  }).strict(),
  proceduralParams: z.object({
    pattern: CatalogId.optional(),
    unit: z.object({ w: z.number().positive(), h: z.number().positive(), d: z.number().positive().optional() }).optional(),
    jointMm: z.number().nonnegative().optional(),
    jointColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    colorVariation: z.number().min(0).max(1).optional(),
    edgeWear: z.number().min(0).max(1).optional(),
    mixPalette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).optional(),
  }).strict().optional(),
  physical: z.object({
    densityKgM3: z.number().positive().optional(),
    lambdaWmK: z.number().positive().optional(),
    fireClass: z.string().optional(),
    /** Unit for quantities (H.6) */
    unit: z.enum(['m2', 'm3', 'm', 'pcs', 'kg']).optional(),
    wastePct: z.number().min(0).max(100).optional(),
  }).strict().optional(),
  sources: z.array(z.string()).default([]),
  deprecated: z.boolean().optional(),
}).strict();
export type MaterialDef = z.infer<typeof MaterialDef>;

export const AssemblyDef = z.object({
  id: CatalogId.refine((s) => s.startsWith('assembly.'), 'assembly ids start with "assembly."'),
  version: z.number().int().positive(),
  label: I18n,
  appliesTo: z.array(z.enum(['wall-ext', 'wall-int', 'slab-ground', 'slab-floor', 'roof-pitched', 'roof-flat', 'ceiling'])).min(1),
  system: CatalogId.optional(),
  periods: z.array(PeriodTag).min(1),
  regions: z.array(RegionTag).default(['GENERIC']),
  layers: z.array(z.object({
    role: z.enum(['finish-ext', 'cladding', 'ventilation-gap', 'wind-barrier', 'insulation', 'structure', 'vapor-barrier', 'service-cavity', 'board', 'finish-int', 'screed', 'underfloor-heating', 'damp-proof', 'base', 'covering', 'membrane']),
    material: CatalogId,
    thickness: z.number().nonnegative(),
    isCore: z.boolean().optional(),
  }).strict()).min(1),
  sources: z.array(SourceRef).min(1),
  deprecated: z.boolean().optional(),
}).strict();
export type AssemblyDef = z.infer<typeof AssemblyDef>;

export const PatternDef = z.object({
  id: CatalogId.refine((s) => s.startsWith('pattern.'), 'pattern ids start with "pattern."'),
  version: z.number().int().positive(),
  label: I18n,
  kind: z.enum(['brick-bond', 'board', 'tile', 'parquet', 'paver', 'roof-tile', 'stone']),
  /** Unit cells in a repeating tile, in multiples of the unit size. */
  repeat: z.object({ w: z.number().positive(), h: z.number().positive() }),
  cells: z.array(z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive(), rot: z.number().optional(), kind: z.string().optional() }).strict()).min(1),
  periods: z.array(PeriodTag).min(1),
  sources: z.array(SourceRef).min(1),
  deprecated: z.boolean().optional(),
}).strict();
export type PatternDef = z.infer<typeof PatternDef>;

export const RegionDef = z.object({
  id: RegionTag,
  version: z.number().int().positive(),
  label: I18n,
  units: z.object({ length: z.enum(['mm', 'in']), area: z.enum(['m2', 'sqft']), currency: z.string().length(3), plotArea: z.enum(['a', 'ha', 'm2', 'acre']) }).strict(),
  codeSets: z.array(z.string()),
  costStructure: z.enum(['lt-works', 'din276', 'masterformat']),
  defaults: z.record(z.string(), z.unknown()).default({}),
  priority: z.record(z.string(), z.array(z.string())).default({}),
  regionOnly: z.array(z.string()).default([]),
  archetypes: z.array(z.string()).default([]),
  terms: z.record(z.string(), z.string()).default({}),
}).strict();
export type RegionDef = z.infer<typeof RegionDef>;

export const RuleFileDef = z.object({ rules: z.array(RuleDef.extend({ id: CatalogId, scope: z.string() })).min(1) }).strict();
export const RuleTestFileDef = z.object({
  tests: z.array(z.object({
    name: z.string(), rule: CatalogId, input: z.record(z.string(), z.unknown()),
    expect: z.object({ pass: z.boolean().optional(), derived: z.record(z.string(), z.unknown()).optional(), defaults: z.record(z.string(), z.unknown()).optional(), allowed: z.record(z.string(), z.array(z.unknown())).optional() }).strict(),
  }).strict()).min(1),
}).strict();
