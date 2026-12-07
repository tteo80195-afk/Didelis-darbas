import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileCatalog, formatDiagnostic, readLock } from '../src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const lockPath = join(root, 'catalog.lock.json');
const pkg = (await import('../package.json', { with: { type: 'json' } })).default as { version: string };

const { catalog, diagnostics, lock } = compileCatalog(root, { version: pkg.version, lock: args.has('--update-lock') ? undefined : readLock(lockPath) });
for (const d of diagnostics) console.error(formatDiagnostic(d));
const errors = diagnostics.filter((d) => d.severity === 'error').length;
console.log(`catalog ${catalog.version}: ${Object.entries(catalog.stats).map(([k, v]) => `${v} ${k}`).join(', ')}`);
if (errors) {
  console.error(`\n${errors} error(s)`);
  process.exit(1);
}
if (!args.has('--check')) {
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist', 'catalog.json'), JSON.stringify(catalog));
  console.log('wrote dist/catalog.json');
}
// New entries are appended to the lock automatically; removals are caught above.
writeFileSync(lockPath, JSON.stringify({ ...(readLock(lockPath) ?? {}), ...lock }, Object.keys({ ...(readLock(lockPath) ?? {}), ...lock }).sort(), 2) + '\n');
