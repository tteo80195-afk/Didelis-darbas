import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileCatalog } from '@hc/catalog';
import { computeCoverage, loadAllStandards, loadUniclassTable, renderMarkdown, type SourceUse } from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const catalogRoot = join(here, '..', '..', '..', 'packages', 'catalog');
const { catalog, diagnostics } = compileCatalog(catalogRoot);
const errors = diagnostics.filter((d) => d.severity === 'error');
if (errors.length) console.warn(`catalog has ${errors.length} error(s); coverage uses the valid entries only`);

const uses: SourceUse[] = [];
for (const c of Object.values(catalog.classes)) for (const s of c.sources) uses.push({ classId: c.id, source: s });
for (const a of Object.values(catalog.assemblies)) for (const s of a.sources) uses.push({ classId: a.id, source: s });
const known = new Set([...loadUniclassTable('Ss'), ...loadUniclassTable('Pr'), ...loadUniclassTable('EF')].map((r) => r.code));
const report = computeCoverage(loadAllStandards(), uses, known);

const outDir = join(here, '..', 'reports');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'coverage-a.md'), renderMarkdown(report));
writeFileSync(join(outDir, 'coverage-a.json'), JSON.stringify(report, null, 2) + '\n');
for (const [k, s] of Object.entries(report.systems)) console.log(`${k.padEnd(14)} ${String(s.covered).padStart(4)} / ${String(s.total).padEnd(4)} ${s.pct}%`);
if (report.unknownCodes.length) {
  console.error(`${report.unknownCodes.length} cited Uniclass code(s) do not exist:`);
  for (const u of report.unknownCodes) console.error(`  ${u.source} (${u.classId})`);
  process.exit(1);
}
console.log('report: tools/standards/reports/coverage-a.md');
