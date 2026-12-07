// Re-import Uniclass CSVs from a buildig/uniclass-2015 checkout: pnpm import:uniclass <path-to-uniclass2015-dir>
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/csv.ts';
import { readFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('usage: import-uniclass <dir-with-Uniclass2015_*.csv>'); process.exit(2); }
const dest = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'uniclass');
for (const t of ['Ss', 'Pr', 'EF']) {
  const f = join(src, `Uniclass2015_${t}.csv`);
  if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(1); }
  const rows = parseCsv(readFileSync(f, 'utf8'));
  if (!rows.length || !('Code' in rows[0]!) || !('Title' in rows[0]!)) { console.error(`${f}: unexpected header`); process.exit(1); }
  copyFileSync(f, join(dest, `Uniclass2015_${t}.csv`));
  console.log(`${t}: ${rows.length} rows`);
}
