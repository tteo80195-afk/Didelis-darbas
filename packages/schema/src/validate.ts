import type { z } from 'zod';
import { Project } from './project.ts';
import { migrateProject } from './version.ts';

export interface ValidationIssue {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  ok: boolean;
  project?: z.infer<typeof Project>;
  issues: ValidationIssue[];
}

function pathToString(path: readonly PropertyKey[]): string {
  return path.reduce<string>((acc, p) => (typeof p === 'number' ? `${acc}[${p}]` : acc ? `${acc}.${String(p)}` : String(p)), '');
}

/** Parse, migrate and cross-check a project document. */
export function validateProject(input: unknown): ValidationResult {
  let doc: unknown;
  try {
    doc = migrateProject(input);
  } catch (e) {
    return { ok: false, issues: [{ path: '', message: (e as Error).message, severity: 'error' }] };
  }
  const parsed = Project.safeParse(doc);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: pathToString(i.path), message: i.message, severity: 'error' as const })),
    };
  }
  const project = parsed.data;
  const issues = crossCheck(project);
  return { ok: !issues.some((i) => i.severity === 'error'), project, issues };
}

/** Referential integrity checks that a structural schema cannot express. */
export function crossCheck(project: z.infer<typeof Project>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (path: string, message: string) => issues.push({ path, message, severity: 'error' });
  const warn = (path: string, message: string) => issues.push({ path, message, severity: 'warning' });

  const variantIds = new Set<string>();
  project.variants.forEach((v, vi) => {
    if (variantIds.has(v.id)) err(`variants[${vi}].id`, `Duplicate variant id "${v.id}"`);
    variantIds.add(v.id);
  });
  if (!variantIds.has(project.activeVariantId)) err('activeVariantId', `Unknown variant "${project.activeVariantId}"`);
  project.variants.forEach((v, vi) => {
    if (v.parentId && !variantIds.has(v.parentId)) err(`variants[${vi}].parentId`, `Unknown parent variant "${v.parentId}"`);

    v.buildings.forEach((b, bi) => {
      const base = `variants[${vi}].buildings[${bi}]`;
      const storeyIds = new Set<string>();
      b.storeys.forEach((s, si) => {
        if (storeyIds.has(s.id)) err(`${base}.storeys[${si}].id`, `Duplicate storey id "${s.id}"`);
        storeyIds.add(s.id);
      });
      const sorted = [...b.storeys].sort((a, c) => a.elevation - c.elevation);
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1]!;
        const cur = sorted[i]!;
        if (Math.abs(prev.elevation + prev.height - cur.elevation) > 1) {
          warn(`${base}.storeys`, `Storey "${prev.id}" top (${prev.elevation + prev.height}) does not meet "${cur.id}" (${cur.elevation})`);
        }
      }
      b.volumes.forEach((vol, vli) => {
        vol.storeyIds.forEach((sid) => {
          if (!storeyIds.has(sid)) err(`${base}.volumes[${vli}].storeyIds`, `Unknown storey "${sid}"`);
        });
        if (vol.roof.shape === 'custom' && (!vol.roof.edges || vol.roof.edges.length !== vol.footprint.length)) {
          err(`${base}.volumes[${vli}].roof.edges`, 'Custom roof needs one edge spec per footprint edge');
        }
        if (vol.roof.edges && vol.roof.edges.length !== vol.footprint.length) {
          err(`${base}.volumes[${vli}].roof.edges`, `Expected ${vol.footprint.length} edge specs, got ${vol.roof.edges.length}`);
        }
      });
      const elementIds = new Map<string, (typeof b.elements)[number]>();
      b.elements.forEach((el, ei) => {
        if (elementIds.has(el.id)) err(`${base}.elements[${ei}].id`, `Duplicate element id "${el.id}"`);
        elementIds.set(el.id, el);
      });
      b.elements.forEach((el, ei) => {
        const p = `${base}.elements[${ei}]`;
        const g = el.geometry;
        if ((g.type === 'wall' || g.type === 'slab') && !storeyIds.has(g.storeyId)) err(`${p}.geometry.storeyId`, `Unknown storey "${g.storeyId}"`);
        if (g.type === 'wall') {
          const len = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
          if (len < 1) err(`${p}.geometry`, 'Wall axis has zero length');
          if (!el.assembly) err(`${p}.assembly`, 'Wall needs an assembly');
        }
        if (g.type === 'opening') {
          if (!el.host) { err(`${p}.host`, 'Opening needs a host wall'); return; }
          const host = elementIds.get(el.host);
          if (!host) { err(`${p}.host`, `Unknown host "${el.host}"`); return; }
          if (host.geometry.type !== 'wall') { err(`${p}.host`, `Host "${el.host}" is not a wall`); return; }
          const hg = host.geometry;
          const len = Math.hypot(hg.end.x - hg.start.x, hg.end.y - hg.start.y);
          if (g.offset - g.width / 2 < 0 || g.offset + g.width / 2 > len) {
            err(`${p}.geometry.offset`, `Opening (${g.offset}±${g.width / 2}) exceeds host wall length ${Math.round(len)}`);
          }
        }
        if (el.host && g.type !== 'opening' && !elementIds.has(el.host)) err(`${p}.host`, `Unknown host "${el.host}"`);
      });
    });
  });
  return issues;
}
