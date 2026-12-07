import type { CompiledCatalog } from './compile.ts';
import type { ClassDef, PropDef } from './format.ts';
import { enumValueId } from './format.ts';
import { evaluate, truthy } from '@hc/rules-engine';

/** Strip the "@version" suffix of a catalog reference. */
export function refId(ref: string): string {
  return ref.replace(/@\d+$/, '');
}

export function getClass(cat: CompiledCatalog, ref: string): ClassDef | undefined {
  return cat.classes[refId(ref)];
}

/** Resolve a property default for a region (region default > plain default). */
export function propDefault(p: PropDef, region?: string): unknown {
  const rd = region ? (p.regionDefaults as Record<string, unknown> | undefined)?.[region] : undefined;
  return rd ?? p.default;
}

/** Visible props for given values, honouring visibleIf (plan 17.1). */
export function visibleProps(c: ClassDef, values: Record<string, unknown>): [string, PropDef][] {
  return Object.entries(c.props).filter(([, p]) => !p.deprecated && (!p.visibleIf || truthy(evaluate(p.visibleIf, values))));
}

/** Allowed enum values after class rules (`set` / allowedIf). */
export function allowedValues(c: ClassDef, prop: string, values: Record<string, unknown>): string[] {
  const p = c.props[prop];
  if (!p || p.type !== 'enum') return [];
  let ids = p.values.filter((v) => !(typeof v === 'object' && v.deprecated)).map(enumValueId);
  for (const r of c.rules) {
    if (r.set?.[prop] && (!r.when || truthy(evaluate(r.when, values)))) {
      const allow = r.set[prop]!.map(String);
      ids = ids.filter((v) => allow.includes(v));
    }
  }
  return ids;
}

export function classesByPrefix(cat: CompiledCatalog, prefix: string): ClassDef[] {
  return Object.values(cat.classes).filter((c) => c.id === prefix || c.id.startsWith(prefix + '.'));
}
