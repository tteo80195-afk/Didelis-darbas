import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { parseCsv } from './csv.ts';

export interface StandardCode { system: 'uniclass' | 'din276' | 'masterformat'; code: string; title: string }

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

export function loadDin276(dataDir = DATA): StandardCode[] {
  return parseCsv(readFileSync(join(dataDir, 'din276.csv'), 'utf8'))
    // Third level only (e.g. 331), relevant to dwellings.
    .filter((r) => r.residential === '1' && /^[3-5]\d[1-9]$/.test(r.code!))
    .map((r) => ({ system: 'din276' as const, code: r.code!, title: `${r.title_de} / ${r.title_en}` }));
}

export function loadMasterFormat(dataDir = DATA): StandardCode[] {
  return parseCsv(readFileSync(join(dataDir, 'masterformat.csv'), 'utf8'))
    .filter((r) => r.residential === '1')
    .map((r) => ({ system: 'masterformat' as const, code: r.code!, title: r.title! }));
}

export interface UniclassRow { code: string; title: string }

export function loadUniclassTable(table: 'Ss' | 'Pr' | 'EF', dataDir = DATA): UniclassRow[] {
  return parseCsv(readFileSync(join(dataDir, 'uniclass', `Uniclass2015_${table}.csv`), 'utf8'))
    .map((r) => ({ code: r.Code!, title: r.Title! }));
}

/** Relevant Uniclass sections (Xx_00_00_00) inside the dwelling-relevant subgroups. */
export function loadUniclassRelevant(dataDir = DATA): StandardCode[] {
  const cfg = parseYaml(readFileSync(join(dataDir, 'uniclass-relevant.yaml'), 'utf8')) as { Ss: string[]; Pr: string[]; exclude: string[] };
  const out: StandardCode[] = [];
  for (const table of ['Ss', 'Pr'] as const) {
    const groups = cfg[table];
    for (const r of loadUniclassTable(table, dataDir)) {
      const parts = r.code.split('_');
      if (parts.length !== 4) continue; // section level only
      if (!groups.some((g) => r.code.startsWith(g + '_'))) continue;
      if (cfg.exclude.includes(r.code)) continue;
      out.push({ system: 'uniclass', code: r.code, title: r.title });
    }
  }
  return out;
}

export function loadAllStandards(dataDir = DATA): StandardCode[] {
  return [...loadDin276(dataDir), ...loadMasterFormat(dataDir), ...loadUniclassRelevant(dataDir)];
}
