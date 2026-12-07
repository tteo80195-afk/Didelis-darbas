import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'golden');

/**
 * Golden snapshot: written on first run or with UPDATE_GOLDEN=1 (`pnpm golden:update`, only
 * for intentional geometry changes — describe them in the PR). Otherwise must match exactly.
 */
export function golden(name: string, value: unknown): void {
  const file = join(DIR, `${name}.json`);
  const text = JSON.stringify(value, null, 1) + '\n';
  if (process.env.UPDATE_GOLDEN || !existsSync(file)) {
    if (process.env.CI && !process.env.UPDATE_GOLDEN) throw new Error(`golden file ${name}.json missing in CI`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return;
  }
  expect(JSON.parse(text)).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}
