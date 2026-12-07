/** Variants (plan 6.3: "Esama būklė" / "Po renovacijos" …) and saved versions of a project. */
import type { Project } from '@hc/schema';

export function duplicateVariant(p: Project, sourceId: string, name: string): string {
  const src = p.variants.find((v) => v.id === sourceId) ?? p.variants[0]!;
  const used = new Set(p.variants.map((v) => v.id));
  let n = p.variants.length + 1;
  while (used.has(`variant-${n}`)) n++;
  const id = `variant-${n}`;
  p.variants.push({ ...structuredClone(src), id, name, parentId: src.id });
  p.activeVariantId = id;
  return id;
}

export function deleteVariant(p: Project, id: string): boolean {
  if (p.variants.length <= 1) return false;
  p.variants = p.variants.filter((v) => v.id !== id);
  for (const v of p.variants) if (v.parentId === id) delete v.parentId;
  if (p.activeVariantId === id) p.activeVariantId = p.variants[0]!.id;
  return true;
}

export interface SavedVersion { id: string; name: string; savedAt: string; projectId: string; project: Project }

const KEY = 'hc.versions.v1';
const MAX = 50;

export function listVersions(projectId?: string): SavedVersion[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedVersion[];
    return projectId ? all.filter((v) => v.projectId === projectId) : all;
  } catch {
    return [];
  }
}

export function saveVersion(p: Project, name: string): SavedVersion {
  const v: SavedVersion = { id: `${Date.now().toString(36)}`, name, savedAt: new Date().toISOString(), projectId: p.id, project: structuredClone(p) };
  const all = [v, ...listVersions()].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(all));
  return v;
}

export function removeVersion(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(listVersions().filter((v) => v.id !== id)));
}
