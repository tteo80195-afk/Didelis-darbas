/**
 * Adapter from the compiled catalog to what the geometry kernel needs (assembly layers, enum materials).
 * Structurally typed so @hc/catalog does not depend on @hc/geometry.
 */
import type { CompiledCatalog } from './compile.ts';
import type { AssemblyDef } from './format.ts';
import { refId } from './query.ts';

export interface ResolvedLayer { role: AssemblyDef['layers'][number]['role']; materialId: string; thickness: number; isCore?: boolean }

export interface CatalogResolverImpl {
  assemblyLayers(assemblyRef: string): ResolvedLayer[] | undefined;
  enumMaterial(classRef: string, prop: string, value: string): string | undefined;
}

export function createResolver(cat: CompiledCatalog): CatalogResolverImpl {
  return {
    assemblyLayers(ref) {
      const a = cat.assemblies[refId(ref)];
      return a?.layers.map((l) => ({ role: l.role, materialId: l.material, thickness: l.thickness, ...(l.isCore ? { isCore: true } : {}) }));
    },
    enumMaterial(classRef, prop, value) {
      const p = cat.classes[refId(classRef)]?.props[prop];
      if (!p || p.type !== 'enum') return undefined;
      for (const v of p.values) if (typeof v === 'object' && v.id === value && v.material) return v.material;
      return undefined;
    },
  };
}
