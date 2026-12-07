import compiled from 'virtual:catalog';
import { createResolver, getClass as getClassIn, refId, visibleProps, allowedValues, enumValueId, type ClassDef, type PropDef, type EnumValue } from '@hc/catalog/browser';
import { ROLE_COLOR } from './colors.ts';

export const catalog = compiled;
export const resolver = createResolver(catalog);
export const getClass = (ref: string): ClassDef | undefined => getClassIn(catalog, ref);
export { refId, visibleProps, allowedValues, enumValueId };
export type { ClassDef, PropDef, EnumValue };

export function label(l: { lt?: string; en?: string; de?: string } | undefined, fallback: string): string {
  return l?.lt ?? l?.en ?? fallback;
}

/** Lithuanian fallbacks for common prop keys until every catalog prop carries its own label. */
const PROP_LABELS: Record<string, string> = {
  type: 'Tipas', color: 'Spalva', colorOutside: 'Spalva išorėje', colorInside: 'Spalva viduje', condition: 'Būklė',
  material: 'Medžiaga', sections: 'Sekcijos', panes: 'Stiklų skaičius', profileDepth: 'Profilio gylis', finish: 'Apdaila',
  woodSpecies: 'Medienos rūšis', aluType: 'Aliuminio tipas', gas: 'Dujos', coating: 'Danga', spacer: 'Distancinis rėmelis',
  uValue: 'U vertė', depth: 'Gylis', thickness: 'Storis', width: 'Plotis', height: 'Aukštis', shape: 'Forma', operation: 'Atidarymas',
};

export function propLabel(l: { lt?: string; en?: string } | undefined, key: string): string {
  return l?.lt ?? PROP_LABELS[key] ?? l?.en ?? key;
}

export function enumLabel(p: PropDef, id: string): string {
  if (p.type !== 'enum') return id;
  const v = p.values.find((x) => enumValueId(x) === id);
  if (typeof v !== 'object') return id;
  if (v.label && (v.label.lt ?? v.label.en)) return label(v.label, id);
  // values that only point at a material (facade finishes, roof coverings) are named after it
  const m = v.material ? catalog.materials[v.material] : undefined;
  return m ? label(m.label, id) : id;
}

export function materialColor(materialId: string, role?: string): { color: string; roughness: number; metalness: number; opacity?: number } {
  const m = catalog.materials[refId(materialId)];
  if (m) return { color: m.pbr.baseColor, roughness: m.pbr.roughness, metalness: m.pbr.metalness ?? 0, opacity: m.pbr.opacity };
  return { color: (role && ROLE_COLOR[role]) || '#cfcac0', roughness: 0.85, metalness: 0 };
}

export function materialLabel(materialId: string): string {
  const m = catalog.materials[refId(materialId)];
  return m ? label(m.label, materialId) : materialId;
}

export function assembliesFor(kind: 'wall-ext' | 'wall-int' | 'slab-ground' | 'slab-floor' | 'roof-pitched' | 'roof-flat') {
  return Object.values(catalog.assemblies).filter((a) => a.appliesTo.includes(kind) && !a.deprecated).sort((a, b) => label(a.label, a.id).localeCompare(label(b.label, b.id), 'lt'));
}
