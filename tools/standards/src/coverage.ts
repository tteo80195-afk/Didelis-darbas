import type { StandardCode } from './standards.ts';

export interface SourceUse { classId: string; source: string }

export interface CoverageEntry extends StandardCode { covered: boolean; by: string[] }

export interface CoverageReport {
  systems: Record<string, { total: number; covered: number; pct: number }>;
  entries: CoverageEntry[];
  unknownCodes: SourceUse[];
}

function normalise(system: StandardCode['system'], code: string): string {
  if (system === 'masterformat') return code.replace(/\s+/g, ' ').trim();
  return code.trim();
}

/**
 * Coverage level A (plan 21.1): does every relevant standard code have a catalog counterpart?
 * - DIN 276: exact third-level code (din276:331).
 * - MasterFormat: same level-2 section (masterformat:07 31 00 or any 07 31 xx).
 * - Uniclass: the cited code equals the section or is more specific (uniclass:Ss_25_13_50 or Ss_25_13_50_15).
 */
export function computeCoverage(standards: StandardCode[], uses: SourceUse[], knownUniclass?: Set<string>): CoverageReport {
  const bySystem = new Map<string, SourceUse[]>();
  const unknownCodes: SourceUse[] = [];
  for (const u of uses) {
    const m = /^(din276|masterformat|uniclass):(.+)$/.exec(u.source);
    if (!m) continue;
    const list = bySystem.get(m[1]!) ?? [];
    list.push({ classId: u.classId, source: normalise(m[1] as StandardCode['system'], m[2]!) });
    bySystem.set(m[1]!, list);
    if (m[1] === 'uniclass' && knownUniclass && !knownUniclass.has(m[2]!.trim())) unknownCodes.push(u);
  }
  const entries: CoverageEntry[] = standards.map((s) => {
    const uses2 = bySystem.get(s.system) ?? [];
    const by = uses2.filter((u) => {
      if (s.system === 'din276') return u.source === s.code;
      if (s.system === 'masterformat') return u.source.slice(0, 5) === s.code.slice(0, 5);
      return u.source === s.code || u.source.startsWith(s.code + '_');
    }).map((u) => u.classId);
    return { ...s, covered: by.length > 0, by: [...new Set(by)].sort() };
  });
  const systems: CoverageReport['systems'] = {};
  for (const e of entries) {
    const key = e.system === 'uniclass' ? `uniclass-${e.code.slice(0, 2)}` : e.system;
    const s = (systems[key] ??= { total: 0, covered: 0, pct: 0 });
    s.total++;
    if (e.covered) s.covered++;
  }
  for (const s of Object.values(systems)) s.pct = s.total ? Math.round((1000 * s.covered) / s.total) / 10 : 0;
  return { systems, entries, unknownCodes };
}

export function renderMarkdown(r: CoverageReport, title = 'Standards coverage (level A)'): string {
  const lines = [`# ${title}`, '', '| System | Covered | Total | % |', '| --- | --- | --- | --- |'];
  for (const [k, s] of Object.entries(r.systems)) lines.push(`| ${k} | ${s.covered} | ${s.total} | ${s.pct} |`);
  if (r.unknownCodes.length) {
    lines.push('', '## Unknown Uniclass codes cited by the catalog', '');
    for (const u of r.unknownCodes) lines.push(`- \`${u.source}\` in \`${u.classId}\``);
  }
  for (const sys of ['din276', 'masterformat', 'uniclass'] as const) {
    const missing = r.entries.filter((e) => e.system === sys && !e.covered);
    lines.push('', `## Missing: ${sys} (${missing.length})`, '');
    for (const m of missing) lines.push(`- \`${m.code}\` ${m.title}`);
  }
  return lines.join('\n') + '\n';
}
